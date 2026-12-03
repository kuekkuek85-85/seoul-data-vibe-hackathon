// 기획서를 바탕으로 구현 태스크 4-6개를 만든다. AI 원본은 tasks.ai_original에 남겨 수정 전후를 비교한다.
import {
  admin, AI_RESTING, callGemini, checkAiAllowed, getUser, handleOptions, json, logAi, scrubDeep, teamCtx, teamEntries,
} from "../_shared/common.ts";

const SYSTEM = `너는 중학생 팀이 Lovable(AI 웹앱 빌더)로 앱을 만들 수 있게 기획서를 구현 태스크로 나누는 도우미야.
- 태스크는 4-6개. 첫 태스크는 "기본 화면 뼈대와 데이터 넣기"처럼 바로 눈으로 확인할 수 있는 것.
- 태스크마다 title(15자 안팎), detail(Lovable에 무엇을 부탁할지 한두 문장), checks(눌러서 확인할 기준 1-2개, "○○하면 ○○가 보인다" 형식).
- 기획서의 확인 기준과 데이터 사용 계획을 꼭 반영해.
- 공공 API 키를 앱에 넣는 태스크는 만들지 마. 데이터는 정리한 CSV를 앱에 넣는 방식으로.`;

Deno.serve(async (req) => {
  const pre = handleOptions(req);
  if (pre) return pre;
  const user = await getUser(req);
  if (!user) return json({ error: "다시 입장해 주세요." }, 401);
  const ctx = await teamCtx(user);
  if (!ctx) return json({ error: "팀 정보를 찾지 못했어요." }, 403);

  const blocked = await checkAiAllowed(ctx, "build_plan");
  if (blocked) return json({ blocked: true, message: blocked });

  const db = admin();
  const all = await teamEntries(ctx.teamId, ["plan", "data"]);
  const { data: checks } = await db.from("acceptance_checks").select("text").eq("team_id", ctx.teamId).order("order");
  const input = scrubDeep({
    insight: all.data?.insight ?? "",
    plan: all.plan ?? {},
    acceptance_checks: (checks ?? []).map((c) => c.text),
  }, ctx);

  try {
    const r = await callGemini(SYSTEM, JSON.stringify(input, null, 2), `{"tasks":[{"title":"...","detail":"...","checks":["..."]}]}`);
    const tasks = ((r.data as { tasks?: { title: string; detail: string; checks: string[] }[] }).tasks ?? []).slice(0, 6);
    await logAi(ctx, "build_plan", "task-breakdown", input, { tasks }, true, r);

    // 기존 태스크는 지우고 새로 넣는다(클라이언트가 덮어쓰기 확인을 받은 뒤 호출)
    await db.from("tasks").delete().eq("team_id", ctx.teamId);
    const rows = tasks.map((t, i) => ({
      team_id: ctx.teamId, order: i, title: t.title, detail: t.detail, checks: t.checks ?? [], ai_original: t,
    }));
    if (rows.length) await db.from("tasks").insert(rows);
    return json({ tasks: rows });
  } catch (e) {
    console.error(e);
    await logAi(ctx, "build_plan", "task-breakdown", input, { error: String(e) }, false);
    return json({ blocked: true, message: AI_RESTING });
  }
});
