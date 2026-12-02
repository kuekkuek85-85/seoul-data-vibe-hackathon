// 운영진(PIN) / 멘토(코드) / 심사위원(코드) 로그인.
// 확인되면 호출한 익명 사용자의 app_metadata에 역할을 넣는다. 클라이언트는 refreshSession()으로 새 JWT를 받는다.
import { admin, getUser, handleOptions, json } from "../_shared/common.ts";

Deno.serve(async (req) => {
  const pre = handleOptions(req);
  if (pre) return pre;
  try {
    const user = await getUser(req);
    if (!user) return json({ error: "먼저 화면을 새로 고쳐 주세요." }, 401);
    const { event_id, role, secret, name } = await req.json();
    if (!["admin", "mentor", "judge"].includes(role)) return json({ error: "잘못된 요청이에요." }, 400);

    const db = admin();
    const { data: ok, error } = await db.rpc("verify_staff_secret", { p_event: event_id, p_role: role, p_secret: String(secret ?? "") });
    if (error) throw error;
    if (!ok) return json({ error: role === "admin" ? "PIN이 맞지 않아요." : "링크 코드가 맞지 않아요." }, 403);

    let staffName = "운영진";
    if (role !== "admin") {
      const { data: member } = await db
        .from("staff_members")
        .select("name")
        .eq("event_id", event_id)
        .eq("kind", role)
        .eq("name", name ?? "")
        .maybeSingle();
      if (!member) return json({ error: "이름을 목록에서 골라 주세요." }, 400);
      staffName = member.name;
    }

    const { error: upErr } = await db.auth.admin.updateUserById(user.id, {
      app_metadata: { role, staff_name: staffName, event_id },
    });
    if (upErr) throw upErr;
    return json({ ok: true, role, staff_name: staffName });
  } catch (e) {
    console.error(e);
    return json({ error: "로그인 중에 문제가 생겼어요." }, 500);
  }
});
