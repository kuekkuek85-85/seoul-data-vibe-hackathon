import { useCallback, useEffect, useState } from "react";
import { callFn, ensureSession, supabase } from "@/lib/supabase";
import { useEvent } from "@/hooks/useEvent";

export type StaffRole = "admin" | "mentor" | "judge";

/**
 * 운영진·멘토·심사위원 로그인 상태.
 * staff-login Edge Function이 app_metadata.role을 넣고, 여기서 refreshSession()으로 새 JWT를 받는다.
 */
export function useStaff(role: StaffRole) {
  const { event } = useEvent();
  const eventId = event?.id;
  const [ready, setReady] = useState(false);
  const [name, setName] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  const check = useCallback(async () => {
    try {
      const s = await ensureSession();
      const meta = (s?.user?.app_metadata ?? {}) as { role?: string; staff_name?: string; event_id?: string };
      // 운영진은 멘토 화면도 쓸 수 있다. 심사 화면은 심사위원 이름으로만 채점하도록 judge만.
      // 다른 행사(해커톤 ↔ 교사 연수)에서 로그인한 권한은 쓰지 않고 다시 로그인하게 한다.
      const sameEvent = !eventId || !meta.event_id || meta.event_id === eventId;
      setOk(sameEvent && (meta.role === role || (role === "mentor" && meta.role === "admin")));
      setName(meta.staff_name ?? null);
    } catch {
      // Supabase에 닿지 않으면 로그인 안 된 상태로 둔다 (화면은 SetupNotice가 안내)
      setOk(false);
    } finally {
      setReady(true);
    }
  }, [role, eventId]);

  useEffect(() => {
    check();
  }, [check]);

  const login = useCallback(
    async (eventId: string, secret: string, staffName?: string) => {
      await callFn("staff-login", { event_id: eventId, role, secret, name: staffName });
      await supabase.auth.refreshSession();
      await check();
    },
    [role, check],
  );

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    await ensureSession();
    await check();
  }, [check]);

  return { ready, ok, name, login, logout };
}
