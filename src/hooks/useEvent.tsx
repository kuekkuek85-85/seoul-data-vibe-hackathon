import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { ensureSession, supabase, supabaseConfigured } from "@/lib/supabase";
import type { EventRow, School } from "@/lib/types";

type Ctx = { event: EventRow | null; schools: School[]; loading: boolean; error: string | null; reload: () => void };
const EventCtx = createContext<Ctx>({ event: null, schools: [], loading: true, error: null, reload: () => {} });

/**
 * 행사 상태(단계·타이머·발표)를 불러오고 Realtime으로 따라간다.
 * 운영진이 단계를 열면 events 행이 바뀌고, 모든 화면이 이 값을 보고 움직인다.
 */
export function EventProvider({ children }: { children: ReactNode }) {
  const [event, setEvent] = useState<EventRow | null>(null);
  const [schools, setSchools] = useState<School[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!supabaseConfigured) {
      setError("Supabase 환경 변수(VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY)를 먼저 넣어 주세요.");
      setLoading(false);
      return;
    }
    try {
      await ensureSession();
      const { data: ev, error: e1 } = await supabase.from("events").select("*").order("created_at", { ascending: false }).limit(1).single();
      if (e1) throw e1;
      setEvent(ev as EventRow);
      const { data: sc } = await supabase.from("schools").select("id, name, short_name").eq("event_id", ev.id).order("name");
      setSchools((sc ?? []) as School[]);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!event?.id) return;
    const ch = supabase
      .channel(`event:${event.id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "events", filter: `id=eq.${event.id}` }, (p) =>
        setEvent(p.new as EventRow),
      )
      .subscribe();
    // 탭이 잠들었다 깨어나면 한 번 다시 읽는다 (Realtime 끊김 대비)
    const onVis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      supabase.removeChannel(ch);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [event?.id, load]);

  return <EventCtx.Provider value={{ event, schools, loading, error, reload: load }}>{children}</EventCtx.Provider>;
}

export const useEvent = () => useContext(EventCtx);

/** 남은 시간(초). 일시정지면 멈춘 값, 타이머가 없으면 null */
export function useRemaining(endsAt: string | null | undefined, pausedRemaining?: number | null) {
  const calc = useCallback(() => {
    if (pausedRemaining != null) return pausedRemaining;
    if (!endsAt) return null;
    return Math.max(0, Math.round((new Date(endsAt).getTime() - Date.now()) / 1000));
  }, [endsAt, pausedRemaining]);
  const [left, setLeft] = useState<number | null>(calc);
  useEffect(() => {
    setLeft(calc());
    const id = setInterval(() => setLeft(calc()), 500);
    return () => clearInterval(id);
  }, [calc]);
  return left;
}

export function fmtClock(sec: number | null) {
  if (sec == null) return "--:--";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
