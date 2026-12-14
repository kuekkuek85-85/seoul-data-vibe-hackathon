import { createClient } from "@supabase/supabase-js";
import { toast } from "sonner";

const url = import.meta.env.VITE_SUPABASE_URL;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabaseConfigured = Boolean(url && anon);

export const supabase = createClient(url || "http://localhost:54321", anon || "missing-anon-key", {
  auth: { persistSession: true, autoRefreshToken: true },
  realtime: { params: { eventsPerSecond: 10 } },
});

/** 익명 로그인 세션을 보장한다 (학생·운영진·멘토·심사·관람 모두) */
export async function ensureSession() {
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session;
  const { data: signed, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  return signed.session;
}

/** Edge Function 호출. 에러 문구를 학생에게 보여 줄 수 있는 형태로 돌려준다. */
export async function callFn<T = unknown>(name: string, body: Record<string, unknown>): Promise<T> {
  await ensureSession();
  let { data, error } = await supabase.functions.invoke(name, { body });
  // 저장된 익명 세션의 사용자가 서버에서 지워졌으면 401이 난다. 세션을 새로 만들고 한 번 더 부른다.
  if ((error as { context?: Response } | null)?.context?.status === 401) {
    await supabase.auth.signOut({ scope: "local" });
    await ensureSession();
    ({ data, error } = await supabase.functions.invoke(name, { body }));
  }
  if (error) {
    let msg = "잠깐 문제가 생겼어요. 다시 해 볼까요?";
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx) msg = (await ctx.json()).error ?? msg;
    } catch {
      /* 무시 */
    }
    throw new Error(msg);
  }
  return data as T;
}

/**
 * DB 쓰기를 실제로 실행한다.
 * supabase 쿼리는 await(또는 then)해야 요청이 나간다. onClick에서 쿼리만 만들고 두면 아무것도 저장되지 않는다.
 * 실패하면 학생에게 알려 주고, 성공하면 after(목록 다시 읽기 등)를 부른다.
 */
export async function run(q: PromiseLike<{ error: { message: string } | null }>, after?: () => unknown): Promise<boolean> {
  const { error } = await q;
  if (error) {
    console.error("[db]", error.message);
    toast.error("저장하지 못했어요. 다시 해 볼까요?");
    return false;
  }
  if (after) await after();
  return true;
}

export function publicUrl(bucket: string, path: string) {
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
