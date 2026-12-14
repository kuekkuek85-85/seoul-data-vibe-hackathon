// DB 행 타입 (supabase/migrations와 맞춘다). `supabase gen types`로 바꿔도 된다.

export type EventRow = {
  id: string;
  name: string;
  date: string | null;
  cert_issuer?: string | null;
  current_stage: string;
  opened_stages: string[];
  stage_opened_at: string | null;
  timer_ends_at: string | null;
  timer_paused_remaining: number | null;
  ai_enabled: boolean;
  ai_limits: { per_stage: number; total: number };
  pre_survey_url: string | null;
  post_survey_url: string | null;
  pre_survey_open: boolean;
  post_survey_open: boolean;
  pre_survey_required: boolean;
  stage_durations: Record<string, number>;
  presenting_team_id: string | null;
  presenting_slide_index: number;
  presenting_started_at: string | null;
  present_seconds: number;
  present_order: string[];
  lecture_slides: string[];
  lecture_index: number;
  awards_revealed: number;
  motion_enabled: boolean;
  attendance_open?: boolean;
  slug?: string | null;
  is_training?: boolean;
  stage_labels?: Record<string, string> | null;
};

export type School = { id: string; name: string; short_name: string | null };

export type Team = {
  id: string;
  event_id: string;
  code: string;
  name: string;
  school_id: string | null;
  is_mixed: boolean;
  lovable_project_url: string | null;
  result_url: string | null;
  result_url_final: boolean;
  slide_template_id: string | null;
  roles: Record<string, string>;
  data_stuck_count: number;
  last_activity_at: string | null;
};

export type Member = { id: string; name: string; role: string };

export type Me = {
  participant: {
    id: string;
    name: string;
    role: string;
    research_code: string | null;
    team_id: string;
    event_id: string;
    school_name: string | null;
    pre_survey_done_at: string | null;
    post_survey_done_at: string | null;
    lovable_invite_accepted: boolean;
    research_consent: boolean | null;
  };
  team: Team;
  members: Member[];
};

export type Entry = {
  id: string;
  team_id: string;
  stage: string;
  field_key: string;
  draft: string | null;
  current: string | null;
  draft_locked: boolean;
  edited_by: string | null;
  updated_at: string;
};

export type StageState = {
  team_id: string;
  stage: string;
  status: "not_started" | "in_progress" | "done";
  self_checks: Record<string, boolean>;
  started_at: string | null;
  done_at: string | null;
};

export type Feedback = { items: { type: string; text: string }[]; good?: string; blocked?: boolean; message?: string };

export type SlotDef = { key: string; label: string; kind: "text" | "list" | "image" | "qr" | "number"; max?: number; auto?: boolean; from?: string };
export type SlideDef = { key: string; layout: "title" | "image_text" | "two_col" | "big_number"; title: string; slots: SlotDef[] };
export type SlideTemplate = {
  id: string;
  name: string;
  is_default: boolean;
  theme: { bg: string; fg: string; accent: string; muted: string; bodySize: number; titleSize: number; logo: string | null };
  slides: SlideDef[];
};
export type TeamSlides = {
  team_id: string;
  template_id: string | null;
  slots: Record<string, unknown>;
  ai_slots: Record<string, unknown> | null;
  generated_at?: string | null;
};

export type RubricItem = { id: string; order: number; label: string; criteria: string[]; scores: { high: number; mid: number; low: number } };
export type Score = { id: string; team_id: string; judge_name: string; levels: Record<string, string>; points: Record<string, number>; total: number | null; comment: string | null };
