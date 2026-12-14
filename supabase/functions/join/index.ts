// 학생 입장: 학교 + 학번 + 이름을 명단과 대조해 익명 사용자(auth.uid)를 참가자에 연결한다.
// 같은 학생이 다른 기기로 들어오면 새 uid로 다시 연결된다(이전 uid는 끊김).
// 교사 연수(학교 short_name이 '연수'로 시작)는 명단 없이 소속 + 성함으로 들어오고,
// 처음 들어오면 그 선생님 혼자인 연수 팀(연수NN)을 새로 만든다. 소속·성함은 student_no에 "소속 / 성함"으로 둔다.
import { admin, getUser, handleOptions, json } from "../_shared/common.ts";

const norm = (s: string) => (s ?? "").replace(/\s+/g, "").trim();

type Db = ReturnType<typeof admin>;
type Hit = { id: string; team_id: string | null };

async function trainingParticipant(db: Db, school: { id: string; event_id: string }, affiliation: string, name: string): Promise<Hit> {
  const key = `${affiliation.trim()} / ${name.trim()}`;
  const findExisting = async () => {
    const { data } = await db.from("participants").select("id, team_id, student_no").eq("school_id", school.id);
    return (data ?? []).find((p) => norm(p.student_no) === norm(key));
  };
  const hit = await findExisting();
  if (hit) return hit;

  // 새 연수 팀 번호: 이 행사의 연수NN 중 가장 큰 번호 + 1. 동시에 들어와 번호가 겹치면 다음 번호로.
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: teams } = await db.from("teams").select("code").eq("event_id", school.event_id).like("code", "연수%");
    const max = Math.max(0, ...(teams ?? []).map((t) => Number(String(t.code).replace(/\D/g, "")) || 0));
    const code = `연수${String(max + 1 + attempt).padStart(2, "0")}`;
    const { data: team, error: te } = await db
      .from("teams")
      .insert({ event_id: school.event_id, code, name: `${name.trim()} 선생님`, school_id: school.id })
      .select("id")
      .single();
    if (te) {
      if (te.code === "23505") continue;
      throw te;
    }
    const { data: p, error: pe } = await db
      .from("participants")
      .insert({ event_id: school.event_id, school_id: school.id, team_id: team.id, student_no: key, name: name.trim(), role: "대표" })
      .select("id, team_id")
      .single();
    if (pe) {
      await db.from("teams").delete().eq("id", team.id);
      // 같은 선생님이 두 기기로 동시에 들어온 경우: 먼저 만들어진 쪽을 쓴다
      const again = pe.code === "23505" ? await findExisting() : undefined;
      if (again) return again;
      throw pe;
    }
    return p;
  }
  throw new Error("연수 팀 번호를 정하지 못했어요");
}

Deno.serve(async (req) => {
  const pre = handleOptions(req);
  if (pre) return pre;
  try {
    const user = await getUser(req);
    if (!user) return json({ error: "먼저 화면을 새로 고쳐 주세요." }, 401);
    const { school_id, student_no, name } = await req.json();

    const db = admin();
    const { data: school } = school_id
      ? await db.from("schools").select("id, event_id, short_name").eq("id", school_id).maybeSingle()
      : { data: null };
    const training = !!school?.short_name?.startsWith("연수");
    if (!school_id || !String(student_no ?? "").trim() || !String(name ?? "").trim())
      return json({ error: training ? "소속과 성함을 모두 적어 주세요." : "학교, 학번, 이름을 모두 적어 주세요." }, 400);

    let match: Hit | undefined;
    if (training && school) {
      match = await trainingParticipant(db, school, String(student_no), String(name));
    } else {
      const { data: candidates } = await db
        .from("participants")
        .select("id, name, student_no, team_id")
        .eq("school_id", school_id);
      match = (candidates ?? []).find((p) => norm(p.student_no) === norm(student_no) && norm(p.name) === norm(name));
    }
    if (!match) return json({ error: "명단에서 찾지 못했어요. 학교, 학번, 이름을 다시 확인해 주세요." }, 404);

    // 이 uid가 다른 참가자에 붙어 있었다면 먼저 끊는다
    await db.from("participants").update({ auth_uid: null }).eq("auth_uid", user.id);
    const { error } = await db
      .from("participants")
      .update({ auth_uid: user.id, last_active_at: new Date().toISOString() })
      .eq("id", match.id);
    if (error) throw error;

    return json({ ok: true, participant_id: match.id, team_id: match.team_id });
  } catch (e) {
    console.error(e);
    return json({ error: "입장 중에 문제가 생겼어요. 선생님께 알려 주세요." }, 500);
  }
});
