import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { useAdminData } from "@/hooks/useAdminData";
import { supabase } from "@/lib/supabase";
import type { School } from "@/lib/types";
import { downloadCsv } from "@/lib/utils";

type Data = ReturnType<typeof useAdminData>;

const all = async (table: string) => (await supabase.from(table).select("*")).data ?? [];
const mins = (a?: string | null, b?: string | null) => (a && b ? Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000) : "");

/**
 * 내보내기 (UTF-8 BOM). 연구용은 참가 코드 기준이고 실명·학번·전화번호를 빼고 만든다.
 * [확인] 플랫폼에서 연구 동의를 받는다면 research_consent=false인 학생은 연구용에서 빠진다.
 */
export function Exports({ data, schools }: { data: Data; schools: School[] }) {
  const teamCode = (id: string | null) => data.teams.rows.find((t) => t.id === id)?.code ?? "";
  const consenting = data.participants.rows.filter((p) => p.research_consent !== false);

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
      data.teams.rows.map((t) => {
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
      entries.map((e) => ({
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
      logs.map((l) => ({ 팀: teamCode(l.team_id), 단계: l.stage, 함수: l.fn, 성공: l.ok ? 1 : 0, 출력: l.output, 시각: l.created_at, 모델: l.model, 입력토큰: l.tokens_in, 출력토큰: l.tokens_out })),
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
          <p className="text-xs text-muted-foreground">연구 동의를 하지 않은 학생({data.participants.rows.length - consenting.length}명)은 참가자별 표에서 빠져요.</p>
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
    </div>
  );
}
