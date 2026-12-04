import { useEffect, useMemo, useState } from "react";
import { Download, Eye } from "lucide-react";
import { toast } from "sonner";
import { AwardsReveal } from "@/components/AwardsReveal";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useEvent } from "@/hooks/useEvent";
import type { useAdminData } from "@/hooks/useAdminData";
import { useTeamTable } from "@/hooks/useTeamTable";
import { awardCutoff, rankTeams } from "@/lib/scoring";
import { supabase } from "@/lib/supabase";
import type { RubricItem, School, Score, Team } from "@/lib/types";
import { cn, downloadCsv } from "@/lib/utils";
import { ScoreForm } from "../Judge";
import { updateEvent } from "./StageControl";

type Data = ReturnType<typeof useAdminData>;
type Award = { id: string; team_id: string; award_name: string; order: number };

/**
 * 교사 대시보드에서 심사 점수를 직접 입력 (심사 링크 대신 대시보드에서 진행할 때, 종이 채점표 옮겨 적을 때).
 * 어느 심사위원의 점수인지 고르고 저장한다. 같은 심사위원·팀이면 덮어쓴다.
 */
function ScoreEntry({ judges, teams, rubric, scores }: { judges: string[]; teams: Team[]; rubric: RubricItem[]; scores: Score[] }) {
  const [judge, setJudge] = useState("");
  const [teamId, setTeamId] = useState("");
  const existing = scores.find((s) => s.team_id === teamId && s.judge_name === judge);
  const sel = "h-10 rounded-md border bg-background px-3";
  return (
    <Card>
      <CardHeader>
        <CardTitle>점수 입력 (대시보드에서 심사할 때)</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <select className={sel} value={judge} onChange={(e) => setJudge(e.target.value)} aria-label="심사위원">
            <option value="">심사위원 고르기</option>
            {judges.map((j) => (
              <option key={j}>{j}</option>
            ))}
          </select>
          <select className={sel} value={teamId} onChange={(e) => setTeamId(e.target.value)} aria-label="팀">
            <option value="">팀 고르기</option>
            {teams.map((t) => {
              const done = scores.some((s) => s.team_id === t.id && s.judge_name === judge && s.total != null);
              return (
                <option key={t.id} value={t.id}>
                  {t.code} {t.name} {judge && done ? "(채점함)" : ""}
                </option>
              );
            })}
          </select>
        </div>
        {judge && teamId ? (
          <div className="max-w-xl">
            <ScoreForm key={`${judge}-${teamId}`} teamId={teamId} judgeName={judge} rubric={rubric} existing={existing} />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">심사위원과 팀을 고르면 채점표가 나와요.</p>
        )}
      </CardContent>
    </Card>
  );
}

export function JudgingAwards({ data, schools }: { data: Data; schools: School[] }) {
  const { event } = useEvent();
  const { rows: scores } = useTeamTable<Score>("scores", null);
  const { rows: rubric } = useTeamTable<RubricItem>("rubric_items", null, { order: "order", realtime: false });
  const { rows: awards, reload: reloadAwards } = useTeamTable<Award>("awards", null, { order: "order" });
  const [judges, setJudges] = useState<string[]>([]);
  const [target, setTarget] = useState(10);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState<Set<string>>(new Set());

  useEffect(() => {
    supabase
      .from("staff_members")
      .select("name")
      .eq("kind", "judge")
      .then(({ data: d }) => setJudges((d ?? []).map((x) => x.name)));
  }, []);
  useEffect(() => {
    setDraft(Object.fromEntries(awards.map((a) => [a.team_id, a.award_name])));
    setPicked(new Set(awards.map((a) => a.team_id)));
  }, [awards]);

  const memberCount = useMemo(
    () => Object.fromEntries(data.teams.rows.map((t) => [t.id, (data.byTeam[t.id] ?? []).length])),
    [data.teams.rows, data.byTeam],
  );
  const ranked = rankTeams(data.teams.rows.map((t) => t.id), scores, rubric, memberCount);
  const cut = awardCutoff(ranked, target);
  const team = (id: string) => data.teams.rows.find((t) => t.id === id);

  if (!event) return null;

  /** 수상에 체크한 팀만 awards로 저장 (상 이름은 선택). order는 아래(낮은 순위)부터 0,1,2... -> 하위 상부터 공개 */
  const saveAwards = async () => {
    const chosen = ranked.filter((r) => picked.has(r.teamId));
    await supabase.from("awards").delete().eq("event_id", event.id);
    const rows = [...chosen].reverse().map((r, i) => ({ event_id: event.id, team_id: r.teamId, award_name: (draft[r.teamId] ?? "").trim(), order: i }));
    if (rows.length) await supabase.from("awards").insert(rows);
    await updateEvent(event.id, { awards_revealed: 0 });
    reloadAwards();
    toast.success(`${rows.length}팀 저장했어요. 공개는 0부터 다시 시작해요.`);
  };

  const exportWinners = () => {
    const rows = awards.flatMap((a) =>
      (data.byTeam[a.team_id] ?? []).map((p) => ({
        상: a.award_name || "수상",
        팀: `${team(a.team_id)?.code} ${team(a.team_id)?.name}`,
        학교: schools.find((s) => s.id === p.school_id)?.name ?? "",
        학번: p.student_no,
        이름: p.name,
      })),
    );
    downloadCsv("수상명단.csv", rows);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>채점 진행률</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-4">
          {judges.map((j) => (
            <div key={j} className="rounded-md bg-muted px-4 py-2">
              <b>{j}</b>{" "}
              <span className="tabular">
                {scores.filter((s) => s.judge_name === j && s.total != null).length} / {data.teams.rows.length}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>

      <ScoreEntry judges={judges} teams={data.teams.rows} rubric={rubric} scores={scores} />

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-3">
            시상 집계
            <span className="flex items-center gap-1 text-sm font-normal">
              목표 인원 <Input type="number" className="h-8 w-16" value={target} onChange={(e) => setTarget(Number(e.target.value) || 10)} />명
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="rounded-md bg-muted p-3 text-sm">
            {cut.exact
              ? `위에서 ${cut.include}팀까지 누적 ${cut.includeCount}명이에요.`
              : `걸치는 팀이 있어요. 포함하면 ${cut.include}팀 ${cut.includeCount}명 / 제외하면 ${cut.exclude}팀 ${cut.excludeCount}명.`}{" "}
            동점은 1영역, 2영역... 점수 순으로 정했어요.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="p-2">순위</th>
                  <th className="p-2">팀</th>
                  <th className="p-2 text-right">평균</th>
                  {rubric.map((r) => (
                    <th key={r.id} className="p-2 text-right" title={r.label}>
                      {r.order}영역
                    </th>
                  ))}
                  <th className="p-2 text-right">심사</th>
                  <th className="p-2 text-right">인원</th>
                  <th className="p-2 text-right">누적</th>
                  <th className="p-2">수상</th>
                  <th className="p-2">상 이름 (선택)</th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((r, i) => (
                  <tr
                    key={r.teamId}
                    className={cn(
                      "border-b",
                      i === cut.exclude - 1 && "border-b-4 border-b-primary",
                      !cut.exact && i === cut.include - 1 && "border-b-4 border-dashed border-b-warn",
                    )}
                  >
                    <td className="p-2 tabular">{i + 1}</td>
                    <td className="p-2 font-semibold">
                      {team(r.teamId)?.code} {team(r.teamId)?.name}
                    </td>
                    <td className="p-2 text-right font-bold tabular">{r.avg?.toFixed(1) ?? "-"}</td>
                    {r.perItem.map((v, k) => (
                      <td key={k} className="p-2 text-right tabular">
                        {v ? v.toFixed(1) : "-"}
                      </td>
                    ))}
                    <td className="p-2 text-right tabular">{r.judges}</td>
                    <td className="p-2 text-right tabular">{r.members}</td>
                    <td className="p-2 text-right tabular">{r.cumulative}</td>
                    <td className="p-2 text-center">
                      <input
                        type="checkbox"
                        className="h-5 w-5"
                        aria-label="수상"
                        checked={picked.has(r.teamId)}
                        onChange={() => setPicked((s) => {
                          const n = new Set(s);
                          if (n.has(r.teamId)) n.delete(r.teamId);
                          else n.add(r.teamId);
                          return n;
                        })}
                      />
                    </td>
                    <td className="p-2">
                      <Input
                        className="h-8 w-32"
                        value={draft[r.teamId] ?? ""}
                        onChange={(e) => {
                          setDraft({ ...draft, [r.teamId]: e.target.value });
                          if (e.target.value.trim()) setPicked((s) => new Set(s).add(r.teamId));
                        }}
                        placeholder="비워도 돼요"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={saveAwards}>수상 팀 저장</Button>
            <Button variant="outline" onClick={exportWinners} disabled={!awards.length}>
              <Download /> 수상 명단 CSV
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>시상 발표</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={() => updateEvent(event.id, { awards_revealed: Math.min(awards.length, (event.awards_revealed ?? 0) + 1), current_stage: "wrapup", opened_stages: Array.from(new Set([...(event.opened_stages ?? []), "wrapup"])) })}
              disabled={(event.awards_revealed ?? 0) >= awards.length}
            >
              <Eye /> 다음 상 공개 ({event.awards_revealed ?? 0} / {awards.length})
            </Button>
            <Button variant="ghost" onClick={() => updateEvent(event.id, { awards_revealed: 0 })}>
              처음부터
            </Button>
            <span className="text-sm text-muted-foreground">관람 화면(/screen)에서 하위 상부터 카드가 뒤집혀요.</span>
          </div>
          <AwardsReveal />
        </CardContent>
      </Card>
    </div>
  );
}
