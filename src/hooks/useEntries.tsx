import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import type { Entry } from "@/lib/types";
import { useMe } from "./useMe";

type Presence = { pid: string; name: string; field: string | null };

export type SaveResult = { status: "saved" | "conflict"; entry: Entry };

type Ctx = {
  stage: string;
  teamId?: string;
  entries: Record<string, Entry>;
  value: (field: string) => string;
  /** base: 내가 보고 쓰기 시작한 판의 updated_at. 그 뒤 팀원이 저장했으면 덮어쓰지 않고 conflict */
  save: (field: string, value: string, base?: string | null) => Promise<SaveResult>;
  memberName: (pid: string | null | undefined) => string;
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
 *  - 칸 단위 저장. 내가 쓰는 사이 팀원이 먼저 저장했으면 덮어쓰지 않고 충돌로 알려 준다
 *  - 덮어써진 글과 충돌 난 글은 entry_versions에 남아 "이전 글"에서 되돌릴 수 있다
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

  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  const save = useCallback(
    async (field: string, value: string, base?: string | null) => {
      // base를 안 주면 (버튼으로 통째로 바꾸기 등) 지금 화면에 보이는 판을 기준으로 삼는다
      const b = base === undefined ? (entriesRef.current[field]?.updated_at ?? null) : base;
      const { data, error } = await supabase.rpc("save_entry_checked", { p_stage: stage, p_field: field, p_value: value, p_base: b });
      if (error) throw error;
      const res = data as SaveResult;
      if (res?.entry) setEntries((prev) => ({ ...prev, [field]: res.entry }));
      return res;
    },
    [stage],
  );

  const members = me?.members;
  const memberName = useCallback((id: string | null | undefined) => members?.find((m) => m.id === id)?.name ?? "팀원", [members]);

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
    () => ({ stage, teamId, entries, value, save, memberName, editingOthers, setEditing, loaded, registerFlush, flushAll }),
    [stage, teamId, entries, value, save, memberName, editingOthers, setEditing, loaded, registerFlush, flushAll],
  );
  return <EntriesCtx.Provider value={ctx}>{children}</EntriesCtx.Provider>;
}

export function useEntries() {
  const c = useContext(EntriesCtx);
  if (!c) throw new Error("useEntries must be used inside EntriesProvider");
  return c;
}

export type Conflict = { theirs: string; by: string; at: string; mine: string };
export type FieldStatus = "idle" | "saving" | "saved" | "error" | "kicked" | "closed";

/** 칸 하나: 로컬 입력 + 입력 멈추고 1초 뒤 자동 저장 + 충돌 처리 */
export function useField(field: string) {
  const { entries, save, memberName, editingOthers, setEditing, registerFlush } = useEntries();
  const entry = entries[field];
  const remote = entry?.current ?? "";
  const [local, setLocal] = useState(remote);
  const [status, setStatus] = useState<FieldStatus>("idle");
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const pending = useRef<string | null>(null);
  /** 지금 내 화면 글이 기준으로 삼는 서버 판 */
  const base = useRef<string | null>(entry?.updated_at ?? null);
  const conflictRef = useRef<Conflict | null>(null);
  conflictRef.current = conflict;

  // 팀원이 저장한 값은, 내가 저장 안 한 글이 없을 때만 받아 온다
  useEffect(() => {
    if (pending.current == null && !conflictRef.current) {
      setLocal(remote);
      base.current = entry?.updated_at ?? null;
    }
  }, [remote, entry?.updated_at]);

  const flush = useCallback(async () => {
    if (pending.current == null || conflictRef.current) return;
    const v = pending.current;
    setStatus("saving");
    try {
      const res = await save(field, v, base.current);
      if (res.status === "conflict") {
        pending.current = null;
        setConflict({ theirs: res.entry.current ?? "", by: memberName(res.entry.edited_by), at: res.entry.updated_at, mine: v });
        setStatus("idle");
        return;
      }
      base.current = res.entry.updated_at;
      if (pending.current === v) pending.current = null;
      setStatus("saved");
    } catch (e) {
      const msg = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
      setStatus(msg.includes("not joined") ? "kicked" : msg.includes("stage closed") ? "closed" : "error");
    }
  }, [field, save, memberName]);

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
    setStatus("idle");
    clearTimeout(timer.current);
    if (conflictRef.current) {
      // 충돌을 고르기 전에는 자동 저장하지 않고 내 글만 갱신
      setConflict({ ...conflictRef.current, mine: v });
      return;
    }
    pending.current = v;
    timer.current = setTimeout(flush, 1000);
  };

  /** 충돌 해결: 둘 다 / 내 글 / 팀원 글 */
  const resolve = (choice: "both" | "mine" | "theirs") => {
    const c = conflictRef.current;
    if (!c) return;
    const text = choice === "both" ? [c.theirs.trimEnd(), c.mine.trim()].filter(Boolean).join("\n") : choice === "mine" ? c.mine : c.theirs;
    base.current = c.at;
    conflictRef.current = null;
    setConflict(null);
    setLocal(text);
    if (text === c.theirs) {
      pending.current = null;
      setStatus("saved");
      return;
    }
    pending.current = text;
    void flush();
  };

  /** 이전 글로 되돌리기 */
  const restore = (text: string) => {
    if (conflictRef.current) return;
    setLocal(text);
    pending.current = text;
    clearTimeout(timer.current);
    void flush();
  };

  useEffect(() => () => {
    clearTimeout(timer.current);
    if (pending.current != null) void flush();
  }, [flush]);

  return {
    value: local,
    onChange,
    status,
    conflict,
    resolve,
    restore,
    others: editingOthers(field),
    onFocus: () => setEditing(field),
    onBlur: () => {
      setEditing(null);
      clearTimeout(timer.current);
      void flush();
    },
  };
}
