// 데이터 인사이트 피드백: 원본 CSV는 보내지 않는다. 열 이름, 요약 통계, 인사이트, 그래프 설명만 보낸다.
import {
  admin, AI_RESTING, callGemini, checkAiAllowed, getUser, handleOptions, json, logAi, scrubDeep, teamCtx, teamEntries,
} from "../_shared/common.ts";

const SYSTEM = `너는 중학생이 공공데이터에서 찾은 인사이트를 점검해 주는 도우미야.
정답이나 고쳐 쓴 문장을 주지 말고, 근거를 확인하게 만드는 질문만 최대 3개 해.
- 인사이트 문장이 요약 통계와 그래프 설명으로 뒷받침되는지
- 비교 기준(인구 대비, 기간 등)이 빠지지 않았는지
- 숫자를 원본에서 직접 확인했는지
학생이 쓴 열 이름과 숫자를 짚어서 구체적으로 물어.`;

Deno.serve(async (req) => {
  const pre = handleOptions(req);
  if (pre) return pre;
  const user = await getUser(req);
  if (!user) return json({ error: "다시 입장해 주세요." }, 401);
  const ctx = await teamCtx(user);
  if (!ctx) return json({ error: "팀 정보를 찾지 못했어요." }, 403);

  const blocked = await checkAiAllowed(ctx, "data");
  if (blocked) return json({ blocked: true, message: blocked });

  const db = admin();
  const entries = (await teamEntries(ctx.teamId, ["data"])).data ?? {};
  const { data: ds } = await db.from("datasets").select("columns, column_notes, summary, row_count").eq("team_id", ctx.teamId);
  const { data: charts } = await db.from("charts").select("caption").eq("team_id", ctx.teamId).eq("kind", "chart");
  const { data: ver } = await db.from("verifications").select("ai_claim, found_value, matched").eq("team_id", ctx.teamId);

  const input = scrubDeep({
    insight: entries.insight ?? "",
    analysis_questions: entries.analysis_questions ?? "",
    datasets: (ds ?? []).map((d) => ({
      row_count: d.row_count,
      columns: ((d.columns ?? []) as { name: string; blanks: number }[]).map((c) => ({ name: c.name, blanks: c.blanks })),
      column_notes: d.column_notes,
      summary: d.summary,
    })),
    chart_captions: (charts ?? []).map((c) => c.caption),
    verifications: ver,
  }, ctx);

  try {
    const r = await callGemini(SYSTEM, JSON.stringify(input, null, 2), `{"items":[{"type":"question","text":"..."}],"good":"..."}`);
    const data = r.data as { items?: { type: string; text: string }[]; good?: string };
    const output = { items: (data.items ?? []).slice(0, 3), good: data.good ?? "" };
    // AI 피드백을 실제로 받은 뒤에만 초안을 잠근다
    await db.from("entries").update({ draft_locked: true }).eq("team_id", ctx.teamId).eq("stage", "data");
    await logAi(ctx, "data", "data-summary-feedback", input, output, true, r);
    await db.from("reviews").insert({
      team_id: ctx.teamId, stage: "data", reviewer_type: "ai", reviewer_name: "AI",
      comment: output.items.map((i) => `- ${i.text}`).join("\n"),
    });
    return json(output);
  } catch (e) {
    console.error(e);
    await logAi(ctx, "data", "data-summary-feedback", input, { error: String(e) }, false);
    return json({ blocked: true, message: AI_RESTING });
  }
});
