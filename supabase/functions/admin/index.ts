// 운영진 전용 작업 중 서비스 키가 필요한 것만 여기서 한다.
// (단계 제어·명단·팀 관리 등은 RLS의 is_admin()으로 클라이언트에서 바로 처리)
import { admin, getUser, handleOptions, json, roleOf } from "../_shared/common.ts";

const rand = () => crypto.randomUUID().replace(/-/g, "").slice(0, 8);

Deno.serve(async (req) => {
  const pre = handleOptions(req);
  if (pre) return pre;
  try {
    const user = await getUser(req);
    if (roleOf(user) !== "admin") return json({ error: "운영진만 할 수 있어요." }, 403);
    const eventId = user!.app_metadata.event_id as string;
    const { action, ...args } = await req.json();
    const db = admin();

    switch (action) {
      case "get_codes": {
        const { data } = await db.from("event_secrets").select("mentor_code, judge_code").eq("event_id", eventId).single();
        return json(data);
      }
      case "reissue_code": {
        const role = args.role as "mentor" | "judge";
        if (!["mentor", "judge"].includes(role)) return json({ error: "잘못된 요청" }, 400);
        const code = rand();
        await db.rpc("set_staff_secret", { p_event: eventId, p_role: role, p_secret: code });
        return json({ ok: true, code });
      }
      case "set_admin_pin": {
        const pin = String(args.pin ?? "");
        if (pin.length < 4) return json({ error: "PIN은 4자 이상으로 해 주세요." }, 400);
        await db.rpc("set_staff_secret", { p_event: eventId, p_role: "admin", p_secret: pin });
        return json({ ok: true });
      }
      case "unlink_participant": {
        await db.from("participants").update({ auth_uid: null }).eq("id", args.participant_id);
        return json({ ok: true });
      }
      default:
        return json({ error: "알 수 없는 작업" }, 400);
    }
  } catch (e) {
    console.error(e);
    return json({ error: "처리 중에 문제가 생겼어요." }, 500);
  }
});
