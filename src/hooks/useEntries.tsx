import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import type { Entry } from "@/lib/types";
import { useMe } from "./useMe";

type Presence = { pid: string; name: string; field: string | null };

type Ctx = {
  stage: string;
  entries: Record<string, Entry>;
  value: (field: string) => string;
  save: (field: string, value: string) => Promise<void>;
  editingOthers: (field: string) => string[];
  setEditing: (field: string | null) => void;
  loaded: boolean;
};

const EntriesCtx = createContext<Ctx | null>(null);

/**
 * 한 단계의 칸 값들. 팀원이 동시에 쓰므로:
 *  - 칸 단위 저장(마지막 저장이 남음)
 *  - Realtime으로 다른 팀원이 저장한 값을 받아 옴
 *  - Presence로 "○○이 쓰는 중" 표시
 */
export function EntriesProvider({ stage, children }: { stage: string; children: ReactNode }) {
  const { me } = useMe();
  const teamId = me?.team.id;
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [loaded, setLoaded] = useState(false);
  const [presence, setPresence] = useState<Presence[]>([]);
  const chRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const pid = me?.participant.id;
  const pname = me?.participant.name;

  useEffect(() => {
    if (!teamId || !pid) return;
    let alive = true;
    supabase
      .from("entries")
      .select("*")
      .eq("team_id", teamId)
      .eq("stage", stage)
      .then(({ data }) => {
        if (!alive) return;
        setEntries(Object.fromEntries((data ?? []).map((e) => [e.field_key, e as Entry])));
        setLoaded(true);
      });

    const ch = supabase.channel(`entries:${teamId}:${stage}`, { config: { presence: { key: pid } } });
    ch.on("postgres_changes", { event: "*", schema: "public", table: "entries", filter: `team_id=eq.${teamId}` }, (p) => {
      const row = p.new as Entry;
      if (row?.stage !== stage) return;
      setEntries((prev) => ({ ...prev, [row.field_key]: row }));
    })
      .on("presence", { event: "sync" }, () => {
        const st = ch.presenceState<Presence>();
        setPresence(Object.values(st).flat());
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") await ch.track({ pid, name: pname, field: null });
      });
    chRef.current = ch;
    return () => {
      alive = false;
      supabase.removeChannel(ch);
      chRef.current = null;
    };
  }, [teamId, stage, pid, pname]);

  const save = useCallback(
    async (field: string, value: string) => {
      const { data, error } = await supabase.rpc("save_entry", { p_stage: stage, p_field: field, p_value: value });
      if (error) throw error;
      if (data) setEntries((prev) => ({ ...prev, [field]: data as Entry }));
    },
    [stage],
  );

  const setEditing = useCallback(
    (field: string | null) => {
      chRef.current?.track({ pid, name: pname, field });
    },
    [pid, pname],
  );

  const value = useCallback((field: string) => entries[field]?.current ?? "", [entries]);

  const editingOthers = useCallback(
    (field: string) => presence.filter((p) => p.field === field && p.pid !== pid).map((p) => p.name),
    [presence, pid],
  );

  const ctx = useMemo(
    () => ({ stage, entries, value, save, editingOthers, setEditing, loaded }),
    [stage, entries, value, save, editingOthers, setEditing, loaded],
  );
  return <EntriesCtx.Provider value={ctx}>{children}</EntriesCtx.Provider>;
}

export function useEntries() {
  const c = useContext(EntriesCtx);
  if (!c) throw new Error("useEntries must be used inside EntriesProvider");
  return c;
}

/** 칸 하나: 로컬 입력 + 입력 멈추고 1초 뒤 자동 저장 */
export function useField(field: string) {
  const { entries, save, editingOthers, setEditing } = useEntries();
  const remote = entries[field]?.current ?? "";
  const [local, setLocal] = useState(remote);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const focused = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const pending = useRef<string | null>(null);

  // 다른 팀원이 저장한 값은, 내가 쓰고 있지 않을 때만 받아 온다
  useEffect(() => {
    if (!focused.current && pending.current == null) setLocal(remote);
  }, [remote]);

  const flush = useCallback(async () => {
    if (pending.current == null) return;
    const v = pending.current;
    setStatus("saving");
    try {
      await save(field, v);
      if (pending.current === v) pending.current = null;
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }, [field, save]);

  const onChange = (v: string) => {
    setLocal(v);
    pending.current = v;
    setStatus("idle");
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 1000);
  };

  useEffect(() => () => {
    clearTimeout(timer.current);
    if (pending.current != null) void flush();
  }, [flush]);

  return {
    value: local,
    onChange,
    status,
    others: editingOthers(field),
    onFocus: () => {
      focused.current = true;
      setEditing(field);
    },
    onBlur: () => {
      focused.current = false;
      setEditing(null);
      clearTimeout(timer.current);
      void flush();
    },
  };
}
