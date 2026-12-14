import { useEffect, useRef, useState } from "react";
import { Lock, LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GateMark, WaveBand } from "@/components/brand";
import { AttendanceGate } from "@/components/AttendanceGate";
import { DoneCelebration, useMotionClass } from "@/components/Motion";
import { HelpButton } from "@/components/HelpButton";
import { StageTransition } from "@/components/StageTransition";
import { PresentingView } from "@/components/PresentingView";
import { RubricButton } from "@/components/RubricGuide";
import { useEvent } from "@/hooks/useEvent";
import { useMe } from "@/hooks/useMe";
import { EntriesProvider } from "@/hooks/useEntries";
import { useTeamTable } from "@/hooks/useTeamTable";
import { supabase } from "@/lib/supabase";
import { STAGES, STAGE_MAP, type StageKey } from "@/lib/stages";
import type { StageState } from "@/lib/types";
import { cn, teamLabel } from "@/lib/utils";
import { ExampleLoader } from "@/components/ExampleLoader";
import { StageBody } from "@/stages";
import { isTrainingTeam } from "@/components/TrainingExample";

export default function StudentPage() {
  const { event, loading, error } = useEvent();
  // 학생 화면만 글자를 키운다
  useEffect(() => {
    document.documentElement.classList.add("student-ui");
    return () => document.documentElement.classList.remove("student-ui");
  }, []);
  const { me, loading: meLoading } = useMe();
  useMotionClass(event?.motion_enabled);

  if (loading || meLoading) return <Centered>불러오는 중이에요...</Centered>;
  if (error || !event) return <Centered>{error ?? "행사 정보를 찾지 못했어요."}</Centered>;
  // 다른 행사(해커톤 ↔ 교사 연수)에 들어가 있던 기기면 이 행사로 다시 입장한다
  if (!me || me.participant.event_id !== event.id) return event.is_training ? <TrainingJoinForm /> : <JoinForm />;
  return (
    <AttendanceGate>
      <StudentShell />
    </AttendanceGate>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen items-center justify-center p-6 text-lg text-muted-foreground">{children}</div>;
}

function JoinForm() {
  const { event, schools } = useEvent();
  const { join } = useMe();
  const [schoolId, setSchoolId] = useState("");
  const [no, setNo] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await join(schoolId, no.trim(), name.trim());
      toast.success("반가워요! 팀 화면으로 들어갈게요.");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-dm-900 via-dm-800 to-dm-600 p-6">
      <div className="pointer-events-none absolute -bottom-6 left-1/2 -translate-x-1/2">
        <GateMark className="fx-float h-[22rem] w-[30rem] text-white/[0.07]" />
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-10 overflow-hidden">
        <WaveBand className="fx-wave h-16 w-full text-dm-200" />
      </div>
      <Card className="fx-rise relative w-full max-w-md shadow-xl">
        <CardHeader>
          <div className="mb-1 flex items-center gap-2 text-dm-700">
            <GateMark className="h-8 w-10" />
            <CardDescription className="text-dm-700">{event?.name}</CardDescription>
          </div>
          <CardTitle className="text-2xl">입장하기</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="school">학교</Label>
              <select
                id="school"
                className="h-10 w-full rounded-md border border-input bg-background px-3"
                value={schoolId}
                onChange={(e) => setSchoolId(e.target.value)}
                required
              >
                <option value="">학교를 골라 주세요</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="no">학번</Label>
              <Input id="no" inputMode="numeric" value={no} onChange={(e) => setNo(e.target.value)} required placeholder="예) 20315" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="name">이름</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <Button type="submit" className="w-full" size="lg" disabled={busy || !schoolId}>
              {busy ? "확인하는 중..." : "들어가기"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

/** 교사 연수 입장: 이름 + 팀 (명단 없음). 같은 이름으로 다시 들어오면 쓰던 글이 그대로 있다 */
function TrainingJoinForm() {
  const { event } = useEvent();
  const { joinTraining } = useMe();
  const [teams, setTeams] = useState<{ id: string; code: string; name: string }[]>([]);
  const [teamId, setTeamId] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!event) return;
    supabase
      .from("teams")
      .select("id, code, name")
      .eq("event_id", event.id)
      .order("code")
      .then(({ data }) => setTeams((data ?? []) as { id: string; code: string; name: string }[]));
  }, [event]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;
    setBusy(true);
    try {
      await joinTraining(event.id, name.trim(), teamId);
      toast.success("반가워요! 연수 화면으로 들어갈게요.");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-dm-900 via-dm-800 to-dm-600 p-6">
      <div className="pointer-events-none absolute -bottom-6 left-1/2 -translate-x-1/2">
        <GateMark className="fx-float h-[22rem] w-[30rem] text-white/[0.07]" />
      </div>
      <Card className="fx-rise relative w-full max-w-md shadow-xl">
        <CardHeader>
          <div className="mb-1 flex items-center gap-2 text-dm-700">
            <GateMark className="h-8 w-10" />
            <CardDescription className="text-dm-700">{event?.name}</CardDescription>
          </div>
          <CardTitle className="text-2xl">선생님, 반가워요</CardTitle>
          <CardDescription>학생들이 해커톤 날 쓴 화면 그대로 체험해요. 이름과 강사가 알려 준 팀을 골라 주세요.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="t-name">이름</Label>
              <Input id="t-name" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} required placeholder="예) 홍길동" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="t-team">팀</Label>
              <select
                id="t-team"
                className="h-10 w-full rounded-md border border-input bg-background px-3"
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
                required
              >
                <option value="">팀을 골라 주세요</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" className="w-full" size="lg" disabled={busy || !teamId || !name.trim()}>
              {busy ? "들어가는 중..." : "들어가기"}
            </Button>
            <p className="text-sm text-muted-foreground">다른 기기로 다시 들어올 때도 같은 이름을 쓰면 쓰던 글이 그대로 있어요.</p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

function StudentShell() {
  const { event } = useEvent();
  const { me, leave } = useMe();
  const current = (event?.current_stage ?? "checkin") as StageKey;
  const [viewing, setViewing] = useState<StageKey>(current);
  const [followPresent, setFollowPresent] = useState(true);
  const { rows: states } = useTeamTable<StageState & { id: string }>("team_stage_state", me?.team.id ?? undefined);

  // 운영진이 단계를 열면 화면이 따라간다
  useEffect(() => setViewing(current), [current]);
  useEffect(() => setFollowPresent(true), [event?.presenting_team_id]);

  // 사전 설문이 켜져 있고 필수면, "설문 냈어요"를 누르기 전에는 입장 화면에 머문다
  // 교사 연수 팀은 학생 사전 설문을 건너뛴다
  const surveyGate = !isTrainingTeam(me?.team.code) && !!(event?.pre_survey_open && event.pre_survey_required && event.pre_survey_url && !me?.participant.pre_survey_done_at);
  useEffect(() => {
    if (surveyGate) setViewing("checkin");
  }, [surveyGate, viewing]);
  // 설문을 내고 잠금이 풀리면 지금 진행 중인 단계로 바로 보낸다
  const wasGated = useRef(surveyGate);
  useEffect(() => {
    if (wasGated.current && !surveyGate) setViewing(current);
    wasGated.current = surveyGate;
  }, [surveyGate, current]);
  // 단계를 옮기면 화면 맨 위부터 보이게
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [viewing]);

  if (!event || !me) return null;
  const opened = surveyGate ? new Set<string>(["checkin"]) : new Set(event.opened_stages ?? [current]);
  const presenting = !surveyGate && event.current_stage === "present" && event.presenting_team_id && followPresent;

  return (
    <div className="min-h-screen">
      <StageTransition stage={current} enabled={event.motion_enabled} />
      <header className="sticky top-0 z-40 bg-dm-900 text-white shadow">
        <div className="flex items-center justify-between gap-4 px-5 py-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <GateMark className="fx-float h-8 w-10 shrink-0 text-dm-300" />
            <div className="min-w-0">
              <div className="truncate text-xs text-dm-200">{event.name}</div>
              <div className="truncate text-lg font-bold">
                {teamLabel(me.team)}
                <span className="ml-2 text-base font-normal text-dm-200">{me.members.map((m) => m.name).join(", ")}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3 sm:gap-5">
            <RubricButton className="fx-glow bg-amber-400 font-extrabold text-dm-900 shadow-md hover:bg-amber-300" label="시상 채점 기준" />
            <div className="fx-shine hidden rounded-xl bg-white/10 px-3 py-1 text-right md:block">
              <div className="text-xs text-dm-200">지금 단계</div>
              <div className="font-bold">{STAGE_MAP[current]?.name}</div>
            </div>
            <Button variant="ghost" size="icon" className="text-white hover:bg-white/10 hover:text-white" onClick={leave} aria-label="나가기" title="나가기">
              <LogOut />
            </Button>
          </div>
        </div>
      </header>

      <div className="flex">
        <nav className="sticky top-[4.1rem] hidden h-[calc(100vh-4.1rem)] w-64 shrink-0 overflow-y-auto border-r bg-card p-3 lg:block" aria-label="단계">
          <ol className="fx-stagger space-y-1">
            {STAGES.map((s) => {
              const isOpen = opened.has(s.key);
              const st = states.find((x) => x.stage === s.key)?.status;
              return (
                <li key={s.key}>
                  <button
                    disabled={!isOpen}
                    onClick={() => {
                      setViewing(s.key);
                      setFollowPresent(false);
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left transition-colors",
                      viewing === s.key ? "bg-dm-700 text-white shadow-sm" : isOpen ? "text-dm-900 hover:bg-dm-50" : "cursor-not-allowed text-muted-foreground/60",
                    )}
                  >
                    <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular", viewing === s.key ? "bg-white text-dm-800" : "bg-dm-100 text-dm-700")}>{s.no}</span>
                    <span className="flex-1">{s.name}</span>
                    {!isOpen && <Lock className="h-3.5 w-3.5" />}
                    {st === "done" && <span className="text-xs font-bold">완료</span>}
                    {s.key === current && viewing !== s.key && <span className="fx-glow h-2 w-2 rounded-full bg-accent" />}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <main className="mx-auto w-full max-w-5xl flex-1 p-5 pb-28">
          {/* 작은 화면용 단계 선택 */}
          <select
            className="mb-4 h-10 w-full rounded-md border bg-background px-3 lg:hidden"
            value={viewing}
            onChange={(e) => setViewing(e.target.value as StageKey)}
          >
            {STAGES.filter((s) => opened.has(s.key)).map((s) => (
              <option key={s.key} value={s.key}>
                {s.no} {s.name}
              </option>
            ))}
          </select>

          {presenting ? (
            <div className="space-y-3">
              <PresentingView />
              <Button variant="outline" onClick={() => setFollowPresent(false)}>
                내 팀 화면으로 가기
              </Button>
            </div>
          ) : (
            <>
              {event.current_stage === "present" && event.presenting_team_id && (
                <Button className="mb-4" variant="accent" onClick={() => setFollowPresent(true)}>
                  지금 발표 보기
                </Button>
              )}
              <EntriesProvider key={viewing} stage={viewing}>
                <div className="fx-rise">
                  <ExampleLoader stage={viewing} />
                  <StageBody stage={viewing} />
                </div>
              </EntriesProvider>
            </>
          )}
        </main>
      </div>
      <HelpButton />
      <DoneCelebration />
    </div>
  );
}
