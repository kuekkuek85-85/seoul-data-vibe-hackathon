import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { useAdminData } from "@/hooks/useAdminData";
import { supabase } from "@/lib/supabase";
import { scopeFilter } from "@/lib/scope";
import type { School } from "@/lib/types";
import { downloadCsv } from "@/lib/utils";

type Data = ReturnType<typeof useAdminData>;

// 지금 행사 것만 내보낸다 (해커톤과 교사 연수가 한 DB에 있음)
const all = async (table: string) => {
  const f = await scopeFilter(table);
  const q = supabase.from(table).select("*");
  const { data } = await (!f ? q : f.eq !== undefined ? q.eq(f.col, f.eq) : q.in(f.col, f.in ?? []));
  return data ?? [];
};
const mins = (a?: string | null, b?: string | null) => (a && b ? Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000) : "");

/**
 * 내보내기 (UTF-8 BOM). 연구용은 참가 코드 기준이고 실명·학번·전화번호를 빼고 만든다.
 * 연구 동의: research_consent가 true인 학생만 넣는다 (비어 있으면 '모름'으로 보고 뺀다).
 * 팀 단위 표(팀별 요약, 칸별 초안/수정본, AI 이력)는 팀원 모두가 동의한 팀만 넣는다.
 * 동의는 외부 설문 결과를 보고 아래 '연구 동의 표시'에서 운영진이 표시한다.
 */
export function Exports({ data, schools }: { data: Data; schools: School[] }) {
  const teamCode = (id: string | null) => data.teams.rows.find((t) => t.id === id)?.code ?? "";
  const consenting = data.participants.rows.filter((p) => p.research_consent === true);
  const consentTeamIds = new Set(
    data.teams.rows
      .filter((t) => {
        const m = data.byTeam[t.id] ?? [];
        return m.length > 0 && m.every((p) => p.research_consent === true);
      })
      .map((t) => t.id),
  );
  const teamOk = (id: string | null) => !!id && consentTeamIds.has(id);

  const researchParticipants = async () => {
    const refl = await all("reflections");
    downloadCsv(
      "연구_참가자별.csv",
      consenting.map((p) => {
        const r = refl.find((x) => x.participant_id === p.id);
        return {
          참가코드: p.research_code,
          팀: teamCode(p.team_id),
          역할: p.role,
          사전설문: p.pre_survey_done_at ? 1 : 0,
          사후설문: p.post_survey_done_at ? 1 : 0,
          Lovable수락: p.lovable_invite_accepted ? 1 : 0,
          회고_데이터: r?.learned ?? "",
          회고_AI의심: r?.ai_doubt ?? "",
          회고_바이브코딩차이: r?.vibe_diff ?? "",
          회고_다음: r?.next ?? "",
        };
      }),
    );
  };

  const researchTeams = async () => {
    const [sources, vers, prompts, bugs, checks, logs, reviews, stuck, states, scores] = await Promise.all(
      ["data_sources", "verifications", "prompt_logs", "bug_cards", "acceptance_checks", "ai_feedback_logs", "reviews", "data_stuck_logs", "team_stage_state", "scores"].map(all),
    );
    const by = <T extends { team_id: string }>(arr: T[], id: string) => arr.filter((x) => x.team_id === id);
    downloadCsv(
      "연구_팀별.csv",
      data.teams.rows.filter((t) => teamOk(t.id)).map((t) => {
        const st = by(states, t.id);
        const row: Record<string, unknown> = {
          팀: t.code,
          인원: (data.byTeam[t.id] ?? []).length,
          연합팀: t.is_mixed ? 1 : 0,
          출처수: by(sources, t.id).length,
          검증수: by(vers, t.id).length,
          검증일치: by(vers, t.id).filter((v) => v.matched === true).length,
          데이터못찾음: by(stuck, t.id).length,
          프롬프트수: by(prompts, t.id).length,
          프롬프트_됐다: by(prompts, t.id).filter((p) => p.result === "ok").length,
          프롬프트_일부: by(prompts, t.id).filter((p) => p.result === "partial").length,
          프롬프트_안됐다: by(prompts, t.id).filter((p) => p.result === "fail").length,
          버그카드: by(bugs, t.id).length,
          확인기준: by(checks, t.id).length,
          확인기준통과: by(checks, t.id).filter((c) => c.passed).length,
          AI호출: by(logs, t.id).length,
          멘토확인: by(reviews, t.id).filter((r) => r.reviewer_type === "mentor").length,
          동료확인: by(reviews, t.id).filter((r) => r.reviewer_type === "peer").length,
          평균점수: (() => {
            const s = by(scores, t.id).filter((x) => x.total != null);
            return s.length ? (s.reduce((a, b) => a + Number(b.total), 0) / s.length).toFixed(2) : "";
          })(),
        };
        for (const s of st) {
          row[`${s.stage}_소요분`] = mins(s.started_at, s.done_at);
          row[`${s.stage}_상태`] = s.status;
        }
        return row;
      }),
    );
  };

  const researchEntries = async () => {
    const entries = await all("entries");
    downloadCsv(
      "연구_칸별_초안수정본.csv",
      entries.filter((e) => teamOk(e.team_id)).map((e) => ({
        팀: teamCode(e.team_id),
        단계: e.stage,
        칸: e.field_key,
        초안: e.draft ?? "",
        수정본: e.current ?? "",
        바뀜: (e.draft ?? "") !== (e.current ?? "") ? 1 : 0,
        AI이후잠김: e.draft_locked ? 1 : 0,
        저장횟수: Array.isArray(e.history) ? e.history.length : 0,
      })),
    );
  };

  const researchAi = async () => {
    const logs = await all("ai_feedback_logs");
    downloadCsv(
      "연구_AI피드백.csv",
      logs.filter((l) => teamOk(l.team_id)).map((l) => ({ 팀: teamCode(l.team_id), 단계: l.stage, 함수: l.fn, 성공: l.ok ? 1 : 0, 출력: l.output, 시각: l.created_at, 모델: l.model, 입력토큰: l.tokens_in, 출력토큰: l.tokens_out })),
    );
  };

  const opsRoster = () =>
    downloadCsv(
      "운영_명단.csv",
      data.participants.rows.map((p) => ({
        팀: teamCode(p.team_id),
        학교: schools.find((s) => s.id === p.school_id)?.name ?? "",
        학번: p.student_no,
        이름: p.name,
        휴대폰: p.phone ?? "",
        역할: p.role,
        참가코드: p.research_code,
        입장: p.auth_uid ? 1 : 0,
      })),
    );
  const opsUrls = () =>
    downloadCsv(
      "운영_결과URL.csv",
      data.teams.rows.map((t) => ({ 팀: t.code, 팀이름: t.name, 결과URL: t.result_url ?? "", 확정: t.result_url_final ? 1 : 0 })),
    );

  const B = ({ onClick, children }: { onClick: () => void; children: string }) => (
    <Button variant="outline" onClick={onClick} className="justify-start">
      <Download /> {children}
    </Button>
  );

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>연구용 (참가 코드 기준, 실명·학번·전화번호 제외)</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2">
          <B onClick={researchParticipants}>참가자별 1행 요약</B>
          <B onClick={researchTeams}>팀별 1행 요약</B>
          <B onClick={researchEntries}>칸별 초안/수정본 (긴 표)</B>
          <B onClick={researchAi}>AI 피드백 이력</B>
          <p className="text-xs text-muted-foreground">
            동의한 학생 {consenting.length} / {data.participants.rows.length}명만 참가자별 표에 들어가요. 팀 단위 표에는 팀원 모두 동의한 팀 {consentTeamIds.size} /{" "}
            {data.teams.rows.length}팀만 들어가요.
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>운영용</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2">
          <B onClick={opsRoster}>명단 (개인정보 포함)</B>
          <B onClick={opsUrls}>팀별 결과 URL</B>
          <p className="text-xs text-muted-foreground">수상 명단은 '심사·시상' 탭에서 받아요.</p>
        </CardContent>
      </Card>
      <ConsentPanel data={data} />
    </div>
  );
}

const CONSENT = [
  { v: true, label: "동의" },
  { v: false, label: "미동의" },
  { v: null, label: "모름" },
] as const;

/** 연구 동의 표시: 외부 설문(동의서) 결과를 보고 운영진이 학생별로 표시한다 */
function ConsentPanel({ data }: { data: Data }) {
  const set = async (ids: string[], v: boolean | null) => {
    await supabase.from("participants").update({ research_consent: v }).in("id", ids);
    await data.participants.reload();
  };
  return (
    <Card className="md:col-span-2">
      <CardHeader>
        <CardTitle>연구 동의 표시</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          동의서나 설문 응답을 보고 학생마다 표시해 주세요. '모름'으로 남은 학생은 연구용 내보내기에서 빠져요.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.teams.rows.map((t) => {
            const members = data.byTeam[t.id] ?? [];
            return (
              <div key={t.id} className="rounded-md border p-2 text-sm">
                <div className="mb-1 flex items-center justify-between">
                  <b>{t.code}</b>
                  <button className="text-xs underline" onClick={() => set(members.map((m) => m.id), true)}>
                    팀 모두 동의
                  </button>
                </div>
                {members.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 py-0.5">
                    <span>
                      <span className="mr-1 font-mono text-xs">{p.research_code}</span>
                      {p.name}
                    </span>
                    <span className="flex gap-1">
                      {CONSENT.map((c) => (
                        <button
                          key={String(c.v)}
                          onClick={() => set([p.id], c.v)}
                          className={
                            p.research_consent === c.v
                              ? "rounded bg-primary px-1.5 text-xs text-primary-foreground"
                              : "rounded bg-muted px-1.5 text-xs"
                          }
                        >
                          {c.label}
                        </button>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
