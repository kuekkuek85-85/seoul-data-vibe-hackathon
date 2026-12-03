// 단계별 AI 피드백: 정답을 써 주지 않고 질문과 빠진 점만 최대 3개 돌려준다.
// 팀이 쓴 글은 서버가 DB에서 직접 읽는다(클라이언트가 보낸 글을 믿지 않음).
// 호출 순간 그 단계의 초안(draft)을 잠근다 -> 이후 고친 글은 수정본(current)으로만 남는다.
import {
  admin, AI_RESTING, callGemini, checkAiAllowed, getUser, handleOptions, json, lockStageForAi, logAi, scrubDeep, teamCtx,
  unlockEntries,
} from "../_shared/common.ts";

const STAGE_GUIDE: Record<string, string> = {
  idea: `학생들이 서울에서 불편했던 점과 해결하고 싶은 문제 후보, 후보별 데이터 질문을 썼어요.
확인할 것: 문제가 너무 넓지 않은지, 공공데이터로 확인할 수 있는 질문인지, 필요한 데이터 항목이 구체적인지, 고른 이유가 있는지.`,
  data: `학생들이 데이터 출처, 열 설명, 분석 질문, 인사이트 문장을 썼어요.
확인할 것: 인사이트가 정말 데이터에서 나오는지, 기간과 범위가 문제와 맞는지, 단위나 빈칸을 확인했는지.`,
  plan: `학생들이 앱 기획서(앱 이름, 한 줄 소개, 사용 장면, 화면, 꼭 필요한 기능, 데이터 사용 계획, 확인 기준, 지켜야 할 것)를 썼어요.
확인할 것: 사용 장면이 구체적인지(누가, 언제, 어떤 상황), 기능이 문제와 연결되는지, 데이터가 앱 어디에 쓰이는지,
확인 기준이 "○○하면 ○○가 보인다"처럼 직접 눌러 볼 수 있는 형태인지, 개인정보와 출처 표시를 챙겼는지.`,
  build_plan: `학생들이 구현 태스크와 Lovable 첫 프롬프트를 정리했어요.
확인할 것: 태스크가 한 번에 확인할 수 있을 만큼 작은지, 첫 프롬프트에 화면과 데이터가 분명히 들어 있는지.`,
  debug: `학생들이 버그 카드(증상, 다시 나타나게 하는 방법, 원인 추측)를 썼어요.
확인할 것: 증상이 구체적인지, 다시 나타나게 하는 방법이 순서대로 적혀 있는지, 원인 추측이 증상과 맞는지.`,
  wrapup: `학생이 회고를 썼어요. 확인할 것: 데이터와 AI를 쓰면서 겪은 일이 구체적으로 들어 있는지.`,
};

const SYSTEM = `너는 서울시 공공데이터로 문제를 해결하는 중학생 해커톤의 피드백 도우미야.
가장 중요한 규칙: 고쳐 쓴 글이나 정답, 예시 문장을 절대 주지 마. 학생이 스스로 생각하도록 질문과 빠진 점만 말해.
- 최대 3개. 가장 중요한 것부터.
- 각 항목은 한두 문장. 학생이 쓴 내용을 짚어서 구체적으로 물어.
- 잘한 점이 분명하면 good에 한 문장으로 적어. 없으면 빈 문자열.`;

const SCHEMA = `{"items":[{"type":"question"|"missing","text":"..."}],"good":"..."}`;

Deno.serve(async (req) => {
  const pre = handleOptions(req);
  if (pre) return pre;
  const user = await getUser(req);
  if (!user) return json({ error: "다시 입장해 주세요." }, 401);
  const ctx = await teamCtx(user);
  if (!ctx) return json({ error: "팀 정보를 찾지 못했어요." }, 403);

  const { stage } = await req.json();
  if (!STAGE_GUIDE[stage]) return json({ error: "이 단계는 AI 피드백이 없어요." }, 400);

  const blocked = await checkAiAllowed(ctx, stage);
  if (blocked) return json({ blocked: true, message: blocked });

  // 초안 잠금 + 그 순간의 글을 한 번에 가져온다 -> AI가 본 글 = 잠긴 초안
  const { newlyLocked, snapshot: entries } = await lockStageForAi(ctx.teamId, stage);
  const db = admin();
  let extra: Record<string, unknown> = {};
  if (stage === "data") {
    const { data: sources } = await db.from("data_sources").select("title, site, provider, period").eq("team_id", ctx.teamId);
    const { data: ds } = await db.from("datasets").select("columns, column_notes, row_count").eq("team_id", ctx.teamId);
    extra = { sources, datasets: (ds ?? []).map((d) => ({ row_count: d.row_count, column_notes: d.column_notes })) };
  }
  if (stage === "plan") {
    const { data: checks } = await db.from("acceptance_checks").select("text").eq("team_id", ctx.teamId);
    extra = { acceptance_checks: (checks ?? []).map((c) => c.text) };
  }
  if (stage === "debug") {
    const { data: bugs } = await db.from("bug_cards").select("symptom, repro, cause_guess").eq("team_id", ctx.teamId);
    extra = { bug_cards: bugs };
  }

  const input = scrubDeep({ stage, entries, ...extra }, ctx);

  try {
    const r = await callGemini(SYSTEM + "\n\n" + STAGE_GUIDE[stage], JSON.stringify(input, null, 2), SCHEMA);
    const data = r.data as { items?: { type: string; text: string }[]; good?: string };
    const output = { items: (data.items ?? []).slice(0, 3), good: data.good ?? "" };
    await logAi(ctx, stage, "ai-feedback", input, output, true, r);
    await db.from("reviews").insert({
      team_id: ctx.teamId, stage, reviewer_type: "ai", reviewer_name: "AI",
      comment: output.items.map((i) => `- ${i.text}`).join("\n"),
    });
    return json(output);
  } catch (e) {
    console.error(e);
    // AI가 실패하면 이번에 새로 잠근 칸만 다시 푼다 (이미 잠겨 있던 칸은 그대로)
    await unlockEntries(newlyLocked);
    await logAi(ctx, stage, "ai-feedback", input, { error: String(e) }, false);
    return json({ blocked: true, message: AI_RESTING });
  }
});
