import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { scopeFilter, withScope } from "@/lib/scope";

/**
 * 팀 단위 테이블을 읽고 Realtime으로 따라간다.
 * teamId가 null이면 전체(운영진·심사용, RLS가 범위를 정함).
 */
export function useTeamTable<T extends { id: string }>(
  table: string,
  teamId: string | null | undefined,
  opts: { order?: string; ascending?: boolean; realtime?: boolean; filter?: Record<string, string>; pollMs?: number } = {},
) {
  const { order = "created_at", ascending = true, realtime = true } = opts;
  // Realtime 보조 폴링: 전체 보기(운영진·심사) 15초, 팀 보기 20초. realtime을 끈 곳은 폴링도 하지 않는다.
  const pollMs = opts.pollMs ?? (realtime ? (teamId === null ? 15000 : 20000) : 0);
  const filterKey = JSON.stringify(opts.filter ?? {});
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    // 전체 보기(운영진·심사)는 지금 행사 것만 (해커톤과 교사 연수가 한 DB에 있음)
    const scope = teamId ? null : await scopeFilter(table);
    let q = supabase.from(table).select("*").order(order, { ascending });
    if (teamId) q = q.eq("team_id", teamId);
    else q = withScope(q, scope);
    for (const [k, v] of Object.entries(JSON.parse(filterKey) as Record<string, string>)) q = q.eq(k, v);
    const { data, error } = await q;
    if (!error) {
      const next = (data ?? []) as T[];
      // 같은 내용이면 다시 그리지 않는다 (폴링이 입력 중인 화면을 흔들지 않게)
      setRows((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    }
    setLoading(false);
  }, [table, teamId, order, ascending, filterKey]);

  useEffect(() => {
    if (teamId === undefined) return;
    load();
    if (!realtime) return;
    const ch = supabase
      .channel(`${table}:${teamId ?? "all"}:${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table, ...(teamId ? { filter: `team_id=eq.${teamId}` } : {}) },
        () => load(),
      )
      .subscribe();
    const timer = pollMs > 0 ? setInterval(() => document.visibilityState === "visible" && load(), pollMs) : undefined;
    return () => {
      supabase.removeChannel(ch);
      if (timer) clearInterval(timer);
    };
  }, [load, realtime, table, teamId, pollMs]);

  return { rows, setRows, loading, reload: load };
}
