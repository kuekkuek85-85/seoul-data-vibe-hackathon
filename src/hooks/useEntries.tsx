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
  /** 칸마다 아직 저장 안 된 글을 저장하는 함수를 등록 */
  registerFlush: (field: string, fn: () => Promise<void>) => () => void;
  /** 이 화면의 모든 칸 저장이 끝날 때까지 기다린다 (AI 호출 직전에 쓴다) */
  flushAll: () => Promise<void>;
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
    // Realtime 보조: 팀원이 저장한 글을 놓쳐도 10초 안에 받아 온다 (단계 전환 직후 구독 지연 대비)
    const poll = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      const { data } = await supabase.from("entries").select("*").eq("team_id", teamId).eq("stage", stage);
      if (!alive || !data) return;
      setEntries((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const e of data as Entry[]) {
          const old = prev[e.field_key];
          if (!old || old.updated_at !== e.updated_at) {
            next[e.field_key] = e;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 10000);
    return () => {
      alive = false;
      clearInterval(poll);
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

  const flushers = useRef(new Map<string, () => Promise<void>>());
  const registerFlush = useCallback((field: string, fn: () => Promise<void>) => {
    flushers.current.set(field, fn);
    return () => {
      if (flushers.current.get(field) === fn) flushers.current.delete(field);
    };
  }, []);
  const flushAll = useCallback(async () => {
    await Promise.all([...flushers.current.values()].map((fn) => fn()));
  }, []);

  const ctx = useMemo(
    () => ({ stage, entries, value, save, editingOthers, setEditing, loaded, registerFlush, flushAll }),
    [stage, entries, value, save, editingOthers, setEditing, loaded, registerFlush, flushAll],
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
  const { entries, save, editingOthers, setEditing, registerFlush } = useEntries();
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

  // AI 버튼 등이 "지금 쓰던 글 먼저 저장"을 요청할 수 있게 등록
  useEffect(
    () =>
      registerFlush(field, async () => {
        clearTimeout(timer.current);
        await flush();
      }),
    [field, flush, registerFlush],
  );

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
