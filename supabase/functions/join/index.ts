// 학생 입장: 학교 + 학번 + 이름을 명단과 대조해 익명 사용자(auth.uid)를 참가자에 연결한다.
// 같은 학생이 다른 기기로 들어오면 새 uid로 다시 연결된다(이전 uid는 끊김).
import { admin, getUser, handleOptions, json } from "../_shared/common.ts";

const norm = (s: string) => (s ?? "").replace(/\s+/g, "").trim();

Deno.serve(async (req) => {
  const pre = handleOptions(req);
  if (pre) return pre;
  try {
    const user = await getUser(req);
    if (!user) return json({ error: "먼저 화면을 새로 고쳐 주세요." }, 401);
    const { school_id, student_no, name } = await req.json();
    if (!school_id || !student_no || !name) return json({ error: "학교, 학번, 이름을 모두 적어 주세요." }, 400);

    const db = admin();
    const { data: candidates } = await db
      .from("participants")
      .select("id, name, student_no, team_id")
      .eq("school_id", school_id);
    const match = (candidates ?? []).find((p) => norm(p.student_no) === norm(student_no) && norm(p.name) === norm(name));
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
