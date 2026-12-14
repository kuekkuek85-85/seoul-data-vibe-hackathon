// 학생 입장: 학교 + 학번 + 이름을 명단과 대조해 익명 사용자(auth.uid)를 참가자에 연결한다.
// 같은 학생이 다른 기기로 들어오면 새 uid로 다시 연결된다(이전 uid는 끊김).
//
// 교사 연수 행사(events.is_training)는 명단이 없다: 이름 + 팀만 받아 참가자를 만들거나 다시 연결한다.
import { admin, getUser, handleOptions, json } from "../_shared/common.ts";

const norm = (s: string) => (s ?? "").replace(/\s+/g, "").trim();

// deno-lint-ignore no-explicit-any
async function link(db: any, userId: string, participantId: string) {
  // 이 uid가 다른 참가자에 붙어 있었다면 먼저 끊는다
  await db.from("participants").update({ auth_uid: null }).eq("auth_uid", userId);
  const { error } = await db
    .from("participants")
    .update({ auth_uid: userId, last_active_at: new Date().toISOString() })
    .eq("id", participantId);
  if (error) throw error;
}

// deno-lint-ignore no-explicit-any
async function joinTraining(db: any, userId: string, body: { event_id?: string; name?: string; team_id?: string }) {
  const name = (body.name ?? "").trim();
  if (!body.event_id || !name || !body.team_id) return json({ error: "이름과 팀을 모두 골라 주세요." }, 400);
  if (name.length > 20) return json({ error: "이름은 20자 안으로 적어 주세요." }, 400);

  const { data: ev } = await db.from("events").select("id, is_training").eq("id", body.event_id).maybeSingle();
  if (!ev?.is_training) return json({ error: "연수 행사가 아니에요." }, 400);
  const { data: team } = await db.from("teams").select("id, school_id").eq("id", body.team_id).eq("event_id", ev.id).maybeSingle();
  if (!team) return json({ error: "팀을 다시 골라 주세요." }, 400);

  // 같은 이름이면 같은 사람으로 보고 다시 연결한다 (기기를 바꿔 들어와도 이어서 쓰게)
  const studentNo = `t-${norm(name)}`;
  const { data: existing } = await db
    .from("participants")
    .select("id, team_id")
    .eq("event_id", ev.id)
    .eq("student_no", studentNo)
    .maybeSingle();

  let pid = existing?.id as string | undefined;
  if (pid) {
    if (existing.team_id !== team.id) {
      await db.from("participants").update({ team_id: team.id }).eq("id", pid);
    }
  } else {
    const { count } = await db.from("participants").select("id", { count: "exact", head: true }).eq("team_id", team.id);
    const { data: created, error } = await db
      .from("participants")
      .insert({
        event_id: ev.id,
        team_id: team.id,
        school_id: team.school_id,
        student_no: studentNo,
        name,
        role: (count ?? 0) === 0 ? "대표" : "팀원",
      })
      .select("id")
      .single();
    if (error) throw error;
    pid = created.id;
  }
  await link(db, userId, pid!);
  return json({ ok: true, participant_id: pid, team_id: team.id });
}

Deno.serve(async (req) => {
  const pre = handleOptions(req);
  if (pre) return pre;
  try {
    const user = await getUser(req);
    if (!user) return json({ error: "먼저 화면을 새로 고쳐 주세요." }, 401);
    const body = await req.json();
    const db = admin();

    if (body.training) return await joinTraining(db, user.id, body);

    const { school_id, student_no, name } = body;
    if (!school_id || !student_no || !name) return json({ error: "학교, 학번, 이름을 모두 적어 주세요." }, 400);

    const { data: candidates } = await db
      .from("participants")
      .select("id, name, student_no, team_id")
      .eq("school_id", school_id);
    const match = (candidates ?? []).find((p) => norm(p.student_no) === norm(student_no) && norm(p.name) === norm(name));
    if (!match) return json({ error: "명단에서 찾지 못했어요. 학교, 학번, 이름을 다시 확인해 주세요." }, 404);

    await link(db, user.id, match.id);
    return json({ ok: true, participant_id: match.id, team_id: match.team_id });
  } catch (e) {
    console.error(e);
    return json({ error: "입장 중에 문제가 생겼어요. 선생님께 알려 주세요." }, 500);
  }
});
