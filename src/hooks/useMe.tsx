import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { callFn, ensureSession, supabase, supabaseConfigured } from "@/lib/supabase";
import type { Me } from "@/lib/types";

type Ctx = {
  me: Me | null;
  loading: boolean;
  join: (school_id: string, student_no: string, name: string) => Promise<void>;
  /** 교사 연수: 이름 + 팀으로 입장 (명단 없음) */
  joinTraining: (event_id: string, name: string, team_id: string) => Promise<void>;
  reload: () => Promise<void>;
  leave: () => Promise<void>;
};

const MeCtx = createContext<Ctx>({
  me: null,
  loading: true,
  join: async () => {},
  joinTraining: async () => {},
  reload: async () => {},
  leave: async () => {},
});

/** 학생 본인 정보(참가자·팀·팀원). 익명 세션 + whoami RPC */
export function MeProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!supabaseConfigured) return setLoading(false);
    await ensureSession();
    const { data } = await supabase.rpc("whoami");
    setMe((data as Me) ?? null);
    setLoading(false);
  }, []);

  useEffect(() => {
    reload().catch(() => setLoading(false));
  }, [reload]);

  // 팀 정보(결과 URL, 역할 등)가 바뀌면 따라간다
  useEffect(() => {
    const tid = me?.team?.id;
    if (!tid) return;
    const ch = supabase
      .channel(`team-row:${tid}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "teams", filter: `id=eq.${tid}` }, (p) =>
        setMe((m) => (m ? { ...m, team: { ...m.team, ...(p.new as Me["team"]) } } : m)),
      )
      .subscribe();
    const ping = setInterval(() => void supabase.rpc("touch_active").then(() => undefined), 60_000);
    return () => {
      supabase.removeChannel(ch);
      clearInterval(ping);
    };
  }, [me?.team?.id]);

  const join = useCallback(
    async (school_id: string, student_no: string, name: string) => {
      await callFn("join", { school_id, student_no, name });
      await reload();
    },
    [reload],
  );

  const joinTraining = useCallback(
    async (event_id: string, name: string, team_id: string) => {
      await callFn("join", { training: true, event_id, name, team_id });
      await reload();
    },
    [reload],
  );

  const leave = useCallback(async () => {
    await supabase.auth.signOut();
    setMe(null);
    await ensureSession();
  }, []);

  return <MeCtx.Provider value={{ me, loading, join, joinTraining, reload, leave }}>{children}</MeCtx.Provider>;
}

export const useMe = () => useContext(MeCtx);
