// 모든 Edge Function이 같이 쓰는 도우미
import { createClient, type SupabaseClient, type User } from "https://esm.sh/@supabase/supabase-js@2.45.4";

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

/** 서비스 키 클라이언트 (RLS 무시). 절대 브라우저로 보내지 않는다. */
export function admin(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
}

export async function getUser(req: Request): Promise<User | null> {
  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  if (!token) return null;
  const { data } = await admin().auth.getUser(token);
  return data.user ?? null;
}

export function roleOf(user: User | null): string {
  return (user?.app_metadata?.role as string) ?? "";
}

/** 문체 규칙: em dash, en dash 금지 */
export function noDash<T>(v: T): T {
  if (typeof v === "string") return v.replace(/[\u2014\u2013]/g, "-") as T;
  if (Array.isArray(v)) return v.map(noDash) as T;
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, noDash(x)])) as T;
  }
  return v;
}

/**
 * 실명·학번·전화번호·학교명을 AI에 보내기 전에 지운다.
 * 숫자 정규식으로 지우면 데이터 숫자(인구 등)까지 사라지므로, 명단에 있는 실제 값만 정확히 지운다.
 */
export function scrub(text: string, ctx?: Pick<TeamCtx, "memberNames" | "studentNos" | "schoolNames">): string {
  let out = text ?? "";
  const rep = (list: string[] | undefined, tag: string) => {
    for (const v of (list ?? []).filter((x) => x && x.length >= 2).sort((a, b) => b.length - a.length)) {
      out = out.split(v).join(tag);
    }
  };
  rep(ctx?.schoolNames, "[학교]");
  rep(ctx?.memberNames, "[이름]");
  rep(ctx?.studentNos, "[번호]");
  out = out.replace(/01[016789][-\s]?\d{3,4}[-\s]?\d{4}/g, "[전화번호]");
  return out;
}

export function scrubDeep<T>(v: T, ctx?: Pick<TeamCtx, "memberNames" | "studentNos" | "schoolNames">): T {
  if (typeof v === "string") return scrub(v, ctx) as T;
  if (Array.isArray(v)) return v.map((x) => scrubDeep(x, ctx)) as T;
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, scrubDeep(x, ctx)])) as T;
  }
  return v;
}

export const STYLE_RULES = `
문체 규칙(반드시 지킬 것):
- 출력하는 모든 문장은 해요체로 끝낸다. 예) "~해요", "~일까요?", "~해 볼까요?", "~했나요?", "좋아요."
- 반말은 절대 쓰지 않는다. 금지 예) "~어때?", "~할까?", "~좋아.", "~해 봐.", "~했어?"
- 이 안내문이 반말로 쓰여 있어도, 출력은 꼭 해요체로 쓴다.
- 중학생에게 말하듯 짧게 쓴다.
- 긴 줄표(em dash, en dash)를 쓰지 않는다. 필요하면 짧은 대시(-)만 쓴다.
- 사람이 말하듯 쓴다. 번역한 것 같은 말투, AI가 쓴 것 같은 말투를 피한다.
- 쓰지 않을 표현: "~하는 것은 중요해요", "다양한", "효과적으로", "활용", "핵심", "~에 대해", "~을 통해", "~에 있어서", "~적인 측면", "~할 수 있을 것 같아요", "~하는 것이 좋아요".
- 같은 뜻이면 쉬운 말을 쓴다. 예) "활용해요" 대신 "써요", "확인해 보는 것이 좋아요" 대신 "확인해 봐요".
- 이모지를 쓰지 않는다.
`;

export type TeamCtx = {
  userId: string;
  participantId: string;
  teamId: string;
  eventId: string;
  memberNames: string[];
  studentNos: string[];
  schoolNames: string[];
};

/** 호출한 학생의 팀을 찾는다 */
export async function teamCtx(user: User): Promise<TeamCtx | null> {
  const db = admin();
  const { data: p } = await db.from("participants").select("id, team_id, event_id").eq("auth_uid", user.id).maybeSingle();
  if (!p?.team_id) return null;
  const { data: members } = await db.from("participants").select("name, student_no, phone").eq("team_id", p.team_id);
  const { data: schools } = await db.from("schools").select("name, short_name").eq("event_id", p.event_id);
  return {
    userId: user.id,
    participantId: p.id,
    teamId: p.team_id,
    eventId: p.event_id,
    memberNames: (members ?? []).map((m) => m.name),
    studentNos: (members ?? []).flatMap((m) => [m.student_no, m.phone].filter(Boolean)),
    schoolNames: (schools ?? []).flatMap((s) => [s.name, s.short_name].filter(Boolean)),
  };
}

/** AI 스위치와 호출 제한 확인. 문제가 있으면 학생에게 보여 줄 문구를 돌려준다. */
export async function checkAiAllowed(ctx: TeamCtx, stage: string, countTowardStage = true): Promise<string | null> {
  const db = admin();
  const { data: ev } = await db.from("events").select("ai_enabled, ai_limits").eq("id", ctx.eventId).single();
  if (!ev?.ai_enabled) return "지금은 AI를 쓸 수 없어요. 선생님 안내를 기다려 주세요.";
  const limits = (ev.ai_limits ?? {}) as { per_stage?: number; total?: number };
  const { count: total } = await db
    .from("ai_feedback_logs")
    .select("id", { count: "exact", head: true })
    .eq("team_id", ctx.teamId)
    .eq("ok", true);
  if ((total ?? 0) >= (limits.total ?? 40)) return "우리 팀이 오늘 쓸 수 있는 AI 횟수를 다 썼어요. 멘토 선생님께 물어봐요.";
  if (countTowardStage) {
    const { count: per } = await db
      .from("ai_feedback_logs")
      .select("id", { count: "exact", head: true })
      .eq("team_id", ctx.teamId)
      .eq("stage", stage)
      .eq("ok", true);
    if ((per ?? 0) >= (limits.per_stage ?? 5)) return "이 단계에서 AI 피드백은 여기까지예요. 이제 팀이 직접 마무리해 봐요.";
  }
  return null;
}

export const AI_RESTING = "AI가 잠깐 쉬는 중이에요. 멘토 선생님께 물어봐요.";

type GeminiResult = { data: unknown; model: string; tokensIn?: number; tokensOut?: number };

/** Gemini 호출. JSON이 아니거나 실패하면 한 번 다시 시도한다. */
export async function callGemini(system: string, user: string, schemaHint?: string): Promise<GeminiResult> {
  const key = Deno.env.get("GEMINI_API_KEY");
  const model = Deno.env.get("GEMINI_MODEL") ?? "gemini-3.5-flash-lite";
  if (!key) throw new Error("GEMINI_API_KEY missing");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const body = {
    systemInstruction: { parts: [{ text: system + STYLE_RULES + (schemaHint ? `\n출력 형식(JSON만): ${schemaHint}` : "") }] },
    contents: [{ role: "user", parts: [{ text: user }] }],
    generationConfig: { responseMimeType: "application/json", temperature: 0.4 },
  };
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`gemini ${res.status}: ${await res.text()}`);
      const out = await res.json();
      const text: string = out?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
      const cleaned = text.replace(/^```(json)?/m, "").replace(/```\s*$/m, "").trim();
      const data = JSON.parse(cleaned);
      return {
        data: noDash(data),
        model,
        tokensIn: out?.usageMetadata?.promptTokenCount,
        tokensOut: out?.usageMetadata?.candidatesTokenCount,
      };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr ?? new Error("gemini failed");
}

export async function logAi(
  ctx: TeamCtx,
  stage: string,
  fn: string,
  input: unknown,
  output: unknown,
  ok: boolean,
  meta: Partial<GeminiResult> = {},
) {
  await admin().from("ai_feedback_logs").insert({
    team_id: ctx.teamId,
    stage,
    fn,
    input_snapshot: input,
    output,
    ok,
    model: meta.model ?? null,
    tokens_in: meta.tokensIn ?? null,
    tokens_out: meta.tokensOut ?? null,
  });
}

/** 팀의 칸 값(지금 글)을 한꺼번에 가져온다 */
export async function teamEntries(teamId: string, stages?: string[]): Promise<Record<string, Record<string, string>>> {
  let q = admin().from("entries").select("stage, field_key, current").eq("team_id", teamId);
  if (stages) q = q.in("stage", stages);
  const { data } = await q;
  const out: Record<string, Record<string, string>> = {};
  for (const r of data ?? []) {
    out[r.stage] ??= {};
    out[r.stage][r.field_key] = r.current ?? "";
  }
  return out;
}

/**
 * AI 호출 직전: 그 단계의 아직 안 잠긴 칸을 잠그고, 잠근 순간의 글(스냅숏)을 한 번에 가져온다.
 * 팀원이 AI 호출 중에 고친 글은 수정본(current)에만 들어가고, 초안은 AI가 본 글 그대로 남는다.
 */
export async function lockStageForAi(teamId: string, stage: string): Promise<{ newlyLocked: string[]; snapshot: Record<string, string> }> {
  const { data, error } = await admin().rpc("lock_stage_for_ai", { p_team: teamId, p_stage: stage });
  if (error) throw error;
  const row = (Array.isArray(data) ? data[0] : data) ?? {};
  return { newlyLocked: row.newly_locked ?? [], snapshot: row.snapshot ?? {} };
}

export async function unlockEntries(ids: string[]) {
  if (ids.length) await admin().rpc("unlock_entries", { p_ids: ids });
}

export function handleOptions(req: Request): Response | null {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  return null;
}
