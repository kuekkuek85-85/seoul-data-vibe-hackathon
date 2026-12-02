import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useEvent } from "@/hooks/useEvent";
import { supabase } from "@/lib/supabase";
import type { StaffRole } from "@/hooks/useStaff";

const TITLES: Record<StaffRole, string> = { admin: "운영진 로그인", mentor: "멘토 입장", judge: "심사위원 입장" };

/** 운영진은 PIN, 멘토·심사위원은 링크의 code + 이름 선택 */
export function StaffLogin({ role, onLogin }: { role: StaffRole; onLogin: (eventId: string, secret: string, name?: string) => Promise<void> }) {
  const { event } = useEvent();
  const urlCode = new URLSearchParams(location.search).get("code") ?? "";
  const [secret, setSecret] = useState(role === "admin" ? "" : urlCode);
  const [name, setName] = useState("");
  const [names, setNames] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (role === "admin" || !event) return;
    supabase
      .from("staff_members")
      .select("name")
      .eq("event_id", event.id)
      .eq("kind", role)
      .order("name")
      .then(({ data }) => setNames((data ?? []).map((d) => d.name)));
  }, [role, event]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;
    setBusy(true);
    try {
      await onLogin(event.id, secret, name || undefined);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{TITLES[role]}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            {role !== "admin" && (
              <div className="space-y-1.5">
                <Label>이름</Label>
                <select className="h-10 w-full rounded-md border bg-background px-3" value={name} onChange={(e) => setName(e.target.value)} required>
                  <option value="">이름을 골라 주세요</option>
                  {names.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </div>
            )}
            {(role === "admin" || !urlCode) && (
              <div className="space-y-1.5">
                <Label>{role === "admin" ? "운영진 PIN" : "링크 코드"}</Label>
                <Input type="password" value={secret} onChange={(e) => setSecret(e.target.value)} required autoFocus />
              </div>
            )}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "확인 중..." : "들어가기"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
