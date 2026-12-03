// 발표 자료 자동 생성: AI는 템플릿의 텍스트 슬롯 문구만 채운다.
// 실명은 보내지 않는다. 발표자 이름은 __PRESENTER__ 자리표시자로 두고 서버에서 채운다.
import {
  admin, AI_RESTING, callGemini, checkAiAllowed, getUser, handleOptions, json, logAi, scrubDeep, teamCtx, teamEntries,
} from "../_shared/common.ts";

type Slot = { key: string; label: string; kind: string; max?: number; auto?: boolean; from?: string };
type SlideDef = { key: string; title: string; slots: Slot[] };

const SYSTEM = `너는 중학생 팀의 4분 발표 자료 문구를 다듬는 도우미야.
- 팀이 쓴 기록에 있는 내용만 쓴다. 없는 사실, 없는 숫자를 지어내지 마.
- 기록에 근거가 없는 슬롯은 빈 문자열("")로 둔다. "기록에 없어요" 같은 안내 문장도 쓰지 마. 팀이 직접 채울 거야.
- 슬롯마다 max 글자 수를 넘기지 마. 프로젝터에서 읽히게 짧게.
- list 종류 슬롯은 문자열 배열로.
- 발표자 이름이 필요하면 __PRESENTER__ 라고만 써.`;

Deno.serve(async (req) => {
  const pre = handleOptions(req);
  if (pre) return pre;
  const user = await getUser(req);
  if (!user) return json({ error: "다시 입장해 주세요." }, 401);
  const ctx = await teamCtx(user);
  if (!ctx) return json({ error: "팀 정보를 찾지 못했어요." }, 403);

  const blocked = await checkAiAllowed(ctx, "present");
  if (blocked) return json({ blocked: true, message: blocked });

  const db = admin();
  const { data: team } = await db.from("teams").select("name, code, result_url, slide_template_id").eq("id", ctx.teamId).single();
  let tplQ = db.from("slide_templates").select("id, slides").eq("event_id", ctx.eventId);
  tplQ = team?.slide_template_id ? tplQ.eq("id", team.slide_template_id) : tplQ.eq("is_default", true);
  const { data: tpl } = await tplQ.limit(1).single();
  if (!tpl) return json({ error: "발표 템플릿이 없어요. 운영진에게 알려 주세요." }, 400);

  const slides = tpl.slides as SlideDef[];
  const textSlots = slides.flatMap((s) => s.slots.filter((x) => !x.auto && (x.kind === "text" || x.kind === "list")))
    .map((x) => ({ key: x.key, label: x.label, kind: x.kind, max: x.max }));

  const entries = await teamEntries(ctx.teamId);
  const { data: sources } = await db.from("data_sources").select("title, provider, period").eq("team_id", ctx.teamId);
  const { data: ver } = await db.from("verifications").select("ai_claim, found_value, matched").eq("team_id", ctx.teamId);
  const { data: prompts } = await db.from("prompt_logs").select("result, review_note").eq("team_id", ctx.teamId);
  const input = scrubDeep({
    slots: textSlots,
    record: {
      idea: entries.idea ?? {},
      data: entries.data ?? {},
      plan: entries.plan ?? {},
      sources,
      verifications: ver,
      prompt_review_notes: (prompts ?? []).map((p) => p.review_note).filter(Boolean).slice(0, 10),
      debug: entries.debug ?? {},
      wrapup: entries.wrapup ?? {},
    },
  }, ctx);

  try {
    const r = await callGemini(SYSTEM, JSON.stringify(input, null, 2), `{"slots":{"<slot key>":"문구" 또는 ["항목"]}}`);
    const aiSlots = ((r.data as { slots?: Record<string, unknown> }).slots ?? {}) as Record<string, unknown>;

    // 자동 슬롯은 서버가 채운다 (실명은 여기서만 들어간다)
    // 대표가 먼저, 나머지는 이름 순 ('대표'/'팀원' 글자 순 정렬은 팀원이 먼저 와서 쓰지 않는다)
    const { data: rawMembers } = await db.from("participants").select("name, role").eq("team_id", ctx.teamId).order("name");
    const members = [...(rawMembers ?? [])].sort((a, b) => Number(b.role === "대표") - Number(a.role === "대표"));
    const filled: Record<string, unknown> = {
      ...aiSlots,
      team_name: `${team?.code ?? ""} ${team?.name ?? ""}`.trim(),
      presenters: (members ?? []).map((m) => m.name).join(", "),
      result_url: team?.result_url ?? "",
      prompt_count: (prompts ?? []).length,
    };
    for (const [k, v] of Object.entries(filled)) {
      if (typeof v === "string") filled[k] = v.replaceAll("__PRESENTER__", String(filled.presenters ?? ""));
    }

    await logAi(ctx, "present", "slides-gen", input, aiSlots, true, r);
    const { data: existing } = await db.from("team_slides").select("slots").eq("team_id", ctx.teamId).maybeSingle();
    // 이미지 선택(차트·캡처)은 학생이 고른 것을 유지
    const keep = Object.fromEntries(
      Object.entries((existing?.slots ?? {}) as Record<string, unknown>).filter(([k]) =>
        slides.some((s) => s.slots.some((x) => x.key === k && x.kind === "image"))),
    );
    const slots = { ...filled, ...keep };
    await db.from("team_slides").upsert(
      { team_id: ctx.teamId, template_id: tpl.id, slots, ai_slots: aiSlots, generated_at: new Date().toISOString() },
      { onConflict: "team_id" },
    );
    return json({ slots });
  } catch (e) {
    console.error(e);
    await logAi(ctx, "present", "slides-gen", input, { error: String(e) }, false);
    return json({ blocked: true, message: AI_RESTING });
  }
});
