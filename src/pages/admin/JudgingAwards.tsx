import { getScopeEvent } from "@/lib/scope";
import { useEffect, useMemo, useState } from "react";
import { Award, Download, Eye, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { AwardsReveal } from "@/components/AwardsReveal";
import { CertificatePrint, type CertData, type CertMember } from "@/components/Certificate";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useEvent } from "@/hooks/useEvent";
import type { useAdminData } from "@/hooks/useAdminData";
import { useTeamTable } from "@/hooks/useTeamTable";
import { awardCutoff, rankTeams } from "@/lib/scoring";
import { callFn, supabase } from "@/lib/supabase";
import type { RubricItem, School, Score, Team } from "@/lib/types";
import { cn, downloadCsv, teamLabel } from "@/lib/utils";
import { ScoreForm } from "../Judge";
import { updateEvent } from "./StageControl";

type Data = ReturnType<typeof useAdminData>;
type Award = { id: string; team_id: string; award_name: string; citation: string; order: number };
type Suggestion = { name: string; citation: string; reason?: string };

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
                  {teamLabel(t)} {judge && done ? "(채점함)" : ""}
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
  const [cite, setCite] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [sugg, setSugg] = useState<Record<string, Suggestion[]>>({});
  const [aiBusy, setAiBusy] = useState(false);
  const [showCert, setShowCert] = useState(false);

  useEffect(() => {
    supabase
      .from("staff_members")
      .select("name")
      .eq("event_id", getScopeEvent() ?? "")
      .eq("kind", "judge")
      .then(({ data: d }) => setJudges((d ?? []).map((x) => x.name)));
  }, []);
  useEffect(() => {
    setDraft(Object.fromEntries(awards.map((a) => [a.team_id, a.award_name])));
    setCite(Object.fromEntries(awards.map((a) => [a.team_id, a.citation ?? ""])));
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
    const rows = [...chosen].reverse().map((r, i) => ({
      event_id: event.id,
      team_id: r.teamId,
      award_name: (draft[r.teamId] ?? "").trim(),
      citation: (cite[r.teamId] ?? "").trim(),
      order: i,
    }));
    if (rows.length) await supabase.from("awards").insert(rows);
    await updateEvent(event.id, { awards_revealed: 0 });
    reloadAwards();
    toast.success(`${rows.length}팀 저장했어요. 공개는 0부터 다시 시작해요.`);
  };

  const schoolName = (id: string | null) => schools.find((s) => s.id === id)?.name ?? "";
  const membersOf = (teamId: string): CertMember[] =>
    [...(data.byTeam[teamId] ?? [])]
      .sort((a, b) => Number(b.role === "대표") - Number(a.role === "대표") || a.name.localeCompare(b.name, "ko"))
      .map((p) => ({ name: p.name, student_no: p.student_no, school: schoolName(p.school_id), role: p.role }));

  const suggest = async () => {
    const ids = ranked.filter((r) => picked.has(r.teamId)).map((r) => r.teamId);
    if (!ids.length) return toast.error("수상 팀을 먼저 체크해 주세요.");
    setAiBusy(true);
    try {
      const r = await callFn<{ suggestions: Record<string, Suggestion[]> }>("award-names", { team_ids: ids });
      setSugg(r.suggestions ?? {});
      // 아직 이름이 빈 팀은 첫 후보로 채워 둔다 (팀끼리 겹치지 않게)
      const used = new Set(Object.values(draft).map((v) => v.trim()).filter(Boolean));
      const nd = { ...draft };
      const nc = { ...cite };
      for (const id of ids) {
        if ((nd[id] ?? "").trim()) continue;
        const pick = (r.suggestions?.[id] ?? []).find((s) => !used.has(s.name));
        if (pick) {
          nd[id] = pick.name;
          nc[id] = pick.citation;
          used.add(pick.name);
        }
      }
      setDraft(nd);
      setCite(nc);
      toast.success("후보를 받았어요. 눌러서 바꿀 수 있어요. 다 고르면 '수상 팀 저장'을 눌러요.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setAiBusy(false);
    }
  };

  const certs: CertData[] = [...awards]
    .sort((a, b) => b.order - a.order)
    .map((a) => ({
      awardName: a.award_name || "수상",
      citation: a.citation ?? "",
      teamCode: team(a.team_id)?.code ?? "",
      teamName: team(a.team_id)?.name ?? "",
      members: membersOf(a.team_id),
    }));

  const exportWinners = () => {
    const rows = awards.flatMap((a) =>
      membersOf(a.team_id).map((m) => ({
        상: a.award_name || "수상",
        팀: teamLabel(team(a.team_id)),
        학교: m.school,
        학번: m.student_no,
        이름: m.name,
        상장문구: a.citation ?? "",
      })),
    );
    downloadCsv("수상명단.csv", rows);
  };

  const pickedRows = ranked.filter((r) => picked.has(r.teamId));
  const nameCount = pickedRows.reduce<Record<string, number>>((m, r) => {
    const n = (draft[r.teamId] ?? "").trim();
    if (n) m[n] = (m[n] ?? 0) + 1;
    return m;
  }, {});
  const unsaved =
    pickedRows.length !== awards.length ||
    pickedRows.some((r) => {
      const a = awards.find((x) => x.team_id === r.teamId);
      return !a || a.award_name !== (draft[r.teamId] ?? "").trim() || (a.citation ?? "") !== (cite[r.teamId] ?? "").trim();
    });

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
                  <th className="p-2">상 이름</th>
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
                      {teamLabel(team(r.teamId))}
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
                    <td className="p-2 text-sm text-dm-800">{picked.has(r.teamId) ? draft[r.teamId] || <span className="text-muted-foreground">아래에서 지어요</span> : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm text-muted-foreground">수상할 팀을 체크하면 아래 '상 이름 짓기와 상장'에 나와요.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-3">
            상 이름 짓기와 상장
            <span className="text-sm font-normal text-muted-foreground">1등, 2등 대신 팀이 잘한 점으로 이름을 지어요</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={suggest} disabled={aiBusy || !pickedRows.length}>
              {aiBusy ? <Loader2 className="animate-spin" /> : <Sparkles />} 팀 기록으로 상 이름 추천받기
            </Button>
            <span className="self-center text-sm text-muted-foreground">AI가 아이디어·데이터 검증·디버깅 기록과 심사 점수를 보고 팀마다 3개씩 내요. 이름·학번은 보내지 않아요.</span>
          </div>

          {!pickedRows.length && <p className="rounded-md bg-muted p-3 text-sm">위 표에서 수상 팀을 체크해 주세요.</p>}

          <div className="space-y-3">
            {pickedRows.map((r) => {
              const t = team(r.teamId);
              const name = draft[r.teamId] ?? "";
              const dup = name.trim() && nameCount[name.trim()] > 1;
              return (
                <div key={r.teamId} className="rounded-xl border p-4">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <b className="text-lg">
                      {teamLabel(t)}
                    </b>
                    <span className="text-sm text-muted-foreground">
                      {membersOf(r.teamId)
                        .map((m) => `${m.school.replace(/학교$/, "")} ${m.student_no} ${m.name}`)
                        .join(" · ")}
                    </span>
                  </div>
                  <div className="mt-3 grid gap-3 md:grid-cols-[16rem_1fr]">
                    <label className="space-y-1 text-sm">
                      <span className="font-semibold">상 이름</span>
                      <Input value={name} onChange={(e) => setDraft({ ...draft, [r.teamId]: e.target.value })} placeholder="예) 끈질긴 디버깅상" className={cn(dup && "border-warn")} />
                      {dup && <span className="text-xs text-warn">다른 팀과 이름이 같아요</span>}
                    </label>
                    <label className="space-y-1 text-sm">
                      <span className="font-semibold">상장 문구</span>
                      <div className="flex flex-wrap items-center gap-1 text-muted-foreground">
                        <span>위 팀은 해커톤에서</span>
                        <Input
                          className="min-w-[16rem] flex-1 text-foreground"
                          value={cite[r.teamId] ?? ""}
                          onChange={(e) => setCite({ ...cite, [r.teamId]: e.target.value })}
                          placeholder="예) 공공 와이파이 데이터를 꼼꼼히 검증하여"
                        />
                        <span>우수한 성과를 거두었으므로 …</span>
                      </div>
                    </label>
                  </div>
                  {!!sugg[r.teamId]?.length && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {sugg[r.teamId].map((s) => (
                        <button
                          key={s.name}
                          type="button"
                          onClick={() => {
                            setDraft({ ...draft, [r.teamId]: s.name });
                            setCite({ ...cite, [r.teamId]: s.citation });
                          }}
                          title={s.citation}
                          className={cn(
                            "rounded-xl border px-3 py-1.5 text-left text-sm transition hover:border-dm-500 hover:bg-dm-50",
                            name === s.name && "border-dm-600 bg-dm-50",
                            nameCount[s.name] && name !== s.name && "opacity-50",
                          )}
                        >
                          <div className="font-bold text-dm-800">{s.name}</div>
                          {s.reason && <div className="text-xs text-muted-foreground">{s.reason}</div>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={saveAwards}>수상 팀 저장</Button>
            <Button variant="outline" onClick={() => setShowCert(true)} disabled={!awards.length}>
              <Award /> 상장 미리보기 · 인쇄
            </Button>
            <Button variant="outline" onClick={exportWinners} disabled={!awards.length}>
              <Download /> 수상 명단 CSV
            </Button>
            {unsaved && !!pickedRows.length && <span className="text-sm text-warn">바꾼 내용을 아직 저장하지 않았어요</span>}
          </div>
          <p className="text-sm text-muted-foreground">상 이름을 비우면 '수상'으로 나와요. 상장은 저장한 내용으로 만들어져요.</p>
        </CardContent>
      </Card>

      {showCert && (
        <CertificatePrint
          certs={certs}
          eventName={event.name}
          date={event.date}
          issuer={event.cert_issuer}
          onIssuerSave={(v) => updateEvent(event.id, { cert_issuer: v || null })}
          onClose={() => setShowCert(false)}
        />
      )}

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
