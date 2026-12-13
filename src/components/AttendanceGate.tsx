import { useEffect, useRef, useState, type ReactNode } from "react";
import { Eraser, PenLine } from "lucide-react";
import { toast } from "sonner";
import { GateMark, WaveBand } from "@/components/brand";
import { SignaturePad, type SignaturePadHandle } from "@/components/SignaturePad";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useEvent } from "@/hooks/useEvent";
import { useMe } from "@/hooks/useMe";
import { supabase } from "@/lib/supabase";
import { teamLabel } from "@/lib/utils";
import { isTrainingTeam } from "@/components/TrainingExample";

/**
 * 출석 서명: 운영진이 출석부를 열어 두면(events.attendance_open),
 * 학생은 입장한 뒤 서명을 해야 활동 화면으로 들어간다. 한 번 서명하면 다시 묻지 않는다.
 */
export function AttendanceGate({ children }: { children: ReactNode }) {
  const { event } = useEvent();
  const { me, leave } = useMe();
  // 교사 연수 팀은 학생 출석부에 서명하지 않는다
  const open = !!event?.attendance_open && !isTrainingTeam(me?.team.code);
  const [signed, setSigned] = useState<boolean | null>(null);
  const [empty, setEmpty] = useState(true);
  const [saving, setSaving] = useState(false);
  const pad = useRef<SignaturePadHandle>(null);

  useEffect(() => {
    if (!open || !me) return;
    let alive = true;
    supabase.rpc("my_attendance").then(({ data, error }) => {
      // 함수가 아직 없거나 읽기에 실패하면 활동을 막지 않는다
      if (alive) setSigned(error ? true : !!data);
    });
    return () => {
      alive = false;
    };
  }, [open, me]);

  if (!open || !me || signed !== false) return <>{children}</>;

  const submit = async () => {
    if (!pad.current || pad.current.isEmpty()) return toast.error("서명을 먼저 그려 주세요.");
    setSaving(true);
    const { error } = await supabase.rpc("sign_attendance", { p_signature: pad.current.toDataURL() });
    setSaving(false);
    if (error) return toast.error(`서명을 저장하지 못했어요: ${error.message}`);
    toast.success("출석 서명을 냈어요!");
    setSigned(true);
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-dm-50 p-6">
      <WaveBand className="pointer-events-none absolute inset-x-0 bottom-0 h-40 text-dm-200" />
      <Card className="relative w-full max-w-2xl">
        <CardHeader>
          <div className="flex items-center gap-3">
            <GateMark className="h-10 w-12 text-dm-700" />
            <div>
              <CardTitle className="text-2xl">출석 서명</CardTitle>
              <CardDescription>{event?.name}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-x-6 gap-y-1 rounded-xl bg-dm-50 px-4 py-3 text-lg">
            <span>
              <span className="text-muted-foreground">학교</span> <b>{me.participant.school_name ?? ""}</b>
            </span>
            <span>
              <span className="text-muted-foreground">이름</span> <b>{me.participant.name}</b>
            </span>
            <span>
              <span className="text-muted-foreground">팀</span> <b>{teamLabel(me.team)}</b>
            </span>
          </div>
          <p className="text-muted-foreground">
            아래 칸에 마우스로 <b className="text-foreground">내 이름</b>을 서명처럼 써 주세요. 출석부에 그대로 인쇄돼요.
          </p>
          <SignaturePad ref={pad} onChange={setEmpty} />
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => pad.current?.clear()}>
              <Eraser /> 다시 쓰기
            </Button>
            <Button size="lg" className="ml-auto" disabled={empty || saving} onClick={submit}>
              <PenLine /> {saving ? "내는 중..." : "서명 내고 들어가기"}
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            내 이름이 아니라면{" "}
            <button type="button" className="underline" onClick={leave}>
              나가서 다시 입장
            </button>
            해 주세요.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
