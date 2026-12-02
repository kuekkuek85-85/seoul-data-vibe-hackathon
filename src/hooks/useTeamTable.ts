import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

/**
 * 팀 단위 테이블을 읽고 Realtime으로 따라간다.
 * teamId가 null이면 전체(운영진·심사용, RLS가 범위를 정함).
 */
export function useTeamTable<T extends { id: string }>(
  table: string,
  teamId: string | null | undefined,
  opts: { order?: string; ascending?: boolean; realtime?: boolean; filter?: Record<string, string> } = {},
) {
  const { order = "created_at", ascending = true, realtime = true } = opts;
  const filterKey = JSON.stringify(opts.filter ?? {});
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    let q = supabase.from(table).select("*").order(order, { ascending });
    if (teamId) q = q.eq("team_id", teamId);
    for (const [k, v] of Object.entries(JSON.parse(filterKey) as Record<string, string>)) q = q.eq(k, v);
    const { data } = await q;
    setRows((data ?? []) as T[]);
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
    return () => {
      supabase.removeChannel(ch);
    };
  }, [load, realtime, table, teamId]);

  return { rows, setRows, loading, reload: load };
}
