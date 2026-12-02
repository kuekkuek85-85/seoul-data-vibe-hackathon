import { SetupNotice } from "@/components/SetupNotice";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, LogOut } from "lucide-react";
import { toast } from "sonner";
import { SlideView } from "@/components/SlideView";
import { StaffLogin } from "@/components/StaffLogin";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useEvent } from "@/hooks/useEvent";
import { useTeamSlides } from "@/hooks/useSlides";
import { useStaff } from "@/hooks/useStaff";
import { useTeamTable } from "@/hooks/useTeamTable";
import { LEVELS } from "@/lib/scoring";
import { supabase } from "@/lib/supabase";
import type { RubricItem, Score, Team } from "@/lib/types";
import { cn } from "@/lib/utils";
import { TeamDetail } from "./admin/TeamDetail";

/** 심사 화면 (/judge?code=...) - 학생 전화번호·학번은 볼 수 없다 (RLS) */
export default function JudgePage() {
  const staff = useStaff("judge");
  const { event } = useEvent();
  if (!event) return <SetupNotice />;
  if (!staff.ready) return null;
  if (!staff.ok) return <StaffLogin role="judge" onLogin={(id, s, n) => staff.login(id, s, n)} />;
  return <Judging name={staff.name ?? ""} onLogout={staff.logout} />;
}

function Judging({ name, onLogout }: { name: string; onLogout: () => void }) {
  const { event } = useEvent();
  const { rows: teams } = useTeamTable<Team>("teams", null, { order: "code" });
  const { rows: rubric } = useTeamTable<RubricItem>("rubric_items", null, { order: "order", realtime: false });
  const { rows: scores } = useTeamTable<Score>("scores", null);
  const [sel, setSel] = useState<string | null>(null);
  const [follow, setFollow] = useState(true);

  const order = useMemo(() => {
    const o = event?.present_order?.length ? event.present_order : teams.map((t) => t.id);
    return [...o.filter((id) => teams.some((t) => t.id === id)), ...teams.filter((t) => !o.includes(t.id)).map((t) => t.id)];
  }, [event?.present_order, teams]);

  // 발표 중인 팀 자동 선택 (옵션)
  useEffect(() => {
    if (follow && event?.presenting_team_id) setSel(event.presenting_team_id);
  }, [follow, event?.presenting_team_id]);
  useEffect(() => {
    if (!sel && order.length) setSel(order[0]);
  }, [sel, order]);

  const team = (id: string) => teams.find((t) => t.id === id);
  const mine = (id: string) => scores.find((s) => s.team_id === id && s.judge_name === name);

  return (
    <div className="flex h-screen flex-col">
      <header className="flex items-center justify-between border-b bg-card px-5 py-3">
        <div className="font-bold">심사 · {name}</div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} /> 발표 중인 팀 자동 선택
          </label>
          <Button variant="ghost" size="icon" onClick={onLogout} aria-label="나가기">
            <LogOut />
          </Button>
        </div>
      </header>
      <div className="grid flex-1 grid-cols-[220px_1fr_380px] overflow-hidden">
        <nav className="overflow-y-auto border-r p-2">
          {order.map((id, i) => (
            <button
              key={id}
              onClick={() => {
                setSel(id);
                setFollow(false);
              }}
              className={cn("flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm", sel === id ? "bg-primary text-primary-foreground" : "hover:bg-muted")}
            >
              <span className="w-5 tabular">{i + 1}</span>
              <span className="flex-1 truncate">
                {team(id)?.code} {team(id)?.name}
              </span>
              {mine(id)?.total != null && <CheckCircle2 className="h-4 w-4" />}
              {event?.presenting_team_id === id && <span className="h-2 w-2 rounded-full bg-accent" />}
            </button>
          ))}
        </nav>
        <main className="overflow-y-auto p-5">
          {sel && (
            <div className="space-y-6">
              <JudgeSlides teamId={sel} />
              <TeamDetail teamId={sel} mode="judge" />
            </div>
          )}
        </main>
        <aside className="overflow-y-auto border-l p-4">
          {sel && <ScoreForm key={sel} teamId={sel} judgeName={name} rubric={rubric} existing={mine(sel)} />}
        </aside>
      </div>
    </div>
  );
}

function JudgeSlides({ teamId }: { teamId: string }) {
  const { event } = useEvent();
  const { slides, template } = useTeamSlides(teamId, event?.id);
  const [i, setI] = useState(0);
  if (!template || !slides) return <p className="text-muted-foreground">아직 발표 자료가 없어요.</p>;
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>발표 자료</CardTitle>
        <div className="flex gap-1">
          <Button size="sm" variant="outline" onClick={() => setI(Math.max(0, i - 1))}>
            이전
          </Button>
          <Button size="sm" variant="outline" onClick={() => setI(Math.min(template.slides.length - 1, i + 1))}>
            다음
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <SlideView template={template} index={i} slots={slides.slots} />
      </CardContent>
    </Card>
  );
}

export function ScoreForm({ teamId, judgeName, rubric, existing }: { teamId: string; judgeName: string; rubric: RubricItem[]; existing?: Score }) {
  const [levels, setLevels] = useState<Record<string, string>>(existing?.levels ?? {});
  const [comment, setComment] = useState(existing?.comment ?? "");
  const points = Object.fromEntries(rubric.map((r) => [r.id, levels[r.id] ? r.scores[levels[r.id] as "high"] : 0]));
  const complete = rubric.every((r) => levels[r.id]);
  const total = Object.values(points).reduce((a, b) => a + b, 0);

  const save = async () => {
    const { error } = await supabase.from("scores").upsert(
      { team_id: teamId, judge_name: judgeName, levels, points, total: complete ? total : null, comment },
      { onConflict: "team_id,judge_name" },
    );
    if (error) toast.error(`저장 못 했어요: ${error.message}`);
    else toast.success(complete ? "채점을 저장했어요." : "임시 저장했어요. 모든 영역을 고르면 완료돼요.");
  };

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-bold">채점</h3>
      {rubric.map((r) => (
        <div key={r.id} className="space-y-1.5 rounded-md border p-3">
          <div className="font-semibold">
            {r.order}. {r.label}
          </div>
          <ul className="list-disc pl-5 text-xs text-muted-foreground">
            {r.criteria.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <div className="flex gap-2">
            {LEVELS.map((l) => (
              <Button key={l.key} size="sm" variant={levels[r.id] === l.key ? "default" : "outline"} onClick={() => setLevels({ ...levels, [r.id]: l.key })}>
                {l.label} {r.scores[l.key]}
              </Button>
            ))}
          </div>
        </div>
      ))}
      <Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="한 줄 코멘트" />
      <div className="flex items-center justify-between">
        <div className="text-2xl font-black tabular">{total}점</div>
        <Button onClick={save}>저장</Button>
      </div>
    </div>
  );
}
