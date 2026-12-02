import { useMemo } from "react";
import { useTeamTable } from "./useTeamTable";
import type { StageState, Team } from "@/lib/types";

export type AdminParticipant = {
  id: string;
  team_id: string | null;
  school_id: string | null;
  student_no: string;
  name: string;
  phone: string | null;
  role: string;
  research_code: string | null;
  research_consent: boolean | null;
  auth_uid: string | null;
  pre_survey_done_at: string | null;
  post_survey_done_at: string | null;
  lovable_invite_accepted: boolean;
  last_active_at: string | null;
};
export type HelpRow = {
  id: string;
  team_id: string;
  participant_id: string | null;
  stage: string | null;
  category: string;
  memo: string | null;
  status: string;
  mentor_name: string | null;
  created_at: string;
  resolved_at: string | null;
};
type PromptLite = { id: string; team_id: string; created_at: string; result: string | null };

/** 운영진 대시보드 공통 데이터 (전체 팀, Realtime) */
export function useAdminData() {
  const teams = useTeamTable<Team>("teams", null, { order: "code" });
  const participants = useTeamTable<AdminParticipant>("participants", null, { order: "name", realtime: false });
  const states = useTeamTable<StageState & { id: string }>("team_stage_state", null);
  const help = useTeamTable<HelpRow>("help_requests", null, { order: "created_at" });
  const prompts = useTeamTable<PromptLite>("prompt_logs", null);

  const byTeam = useMemo(() => {
    const m: Record<string, AdminParticipant[]> = {};
    for (const p of participants.rows) if (p.team_id) (m[p.team_id] ??= []).push(p);
    return m;
  }, [participants.rows]);

  const promptCount = useMemo(() => {
    const m: Record<string, { n: number; last: string | null }> = {};
    for (const p of prompts.rows) {
      const cur = (m[p.team_id] ??= { n: 0, last: null });
      cur.n++;
      if (!cur.last || p.created_at > cur.last) cur.last = p.created_at;
    }
    return m;
  }, [prompts.rows]);

  return { teams, participants, states, help, prompts, byTeam, promptCount };
}
