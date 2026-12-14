import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { ensureSession, supabase, supabaseConfigured } from "@/lib/supabase";
import type { EventRow, School } from "@/lib/types";
import { EVENT_SLUG } from "@/lib/route";
import { applyStageLabels } from "@/lib/stages";
import { setScopeEvent } from "@/lib/scope";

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
      // 주소로 행사를 고른다 (lib/route.ts). slug가 아직 없는 DB(마이그레이션 전)는 예전처럼 가장 최근 행사.
      let { data: ev, error: e1 } = await supabase.from("events").select("*").eq("slug", EVENT_SLUG).maybeSingle();
      if (e1 || !ev) {
        if (EVENT_SLUG !== "main") throw new Error("연수 행사를 찾지 못했어요. 운영진에게 알려 주세요.");
        const r = await supabase.from("events").select("*").order("created_at", { ascending: false });
        if (r.error) throw r.error;
        ev = (r.data ?? []).find((x) => !(x as EventRow).is_training) ?? null;
        if (!ev) throw new Error("행사 정보를 찾지 못했어요.");
      }
      applyStageLabels((ev as EventRow).stage_labels);
      setScopeEvent((ev as EventRow).id);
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
    const id = event.id;
    // 같은 내용이면 다시 그리지 않는다 (5초 폴링이 화면을 흔들지 않게)
    const apply = (row: EventRow) => {
      applyStageLabels(row.stage_labels);
      setEvent((prev) => (prev && JSON.stringify(prev) === JSON.stringify(row) ? prev : row));
    };
    const ch = supabase
      .channel(`event:${id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "events", filter: `id=eq.${id}` }, (p) => apply(p.new as EventRow))
      .subscribe();
    // Realtime 보조: 38명이 한꺼번에 다시 구독하는 순간(단계 전환 직후)에는 변경 알림을 놓칠 수 있어서
    // 5초마다 행사 행을 직접 다시 읽는다. 단계·타이머·발표 동기화가 늦어도 5초 안에 맞춰진다.
    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      const { data } = await supabase.from("events").select("*").eq("id", id).maybeSingle();
      if (data) apply(data as EventRow);
    };
    const timer = setInterval(poll, 5000);
    // 탭이 잠들었다 깨어나면 바로 다시 읽는다
    const onVis = () => document.visibilityState === "visible" && poll();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      supabase.removeChannel(ch);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [event?.id]);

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
