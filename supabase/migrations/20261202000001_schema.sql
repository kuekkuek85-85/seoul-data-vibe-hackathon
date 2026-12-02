-- =============================================================
-- 동대문구 데이터 기반 바이브 코딩 해커톤 플랫폼 - 기본 스키마
-- PRD v0.1 9장 기준. 모든 테이블: id uuid pk, created_at, updated_at
-- =============================================================

create extension if not exists pgcrypto;

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------- 행사 ----------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  date date,
  current_stage text not null default 'checkin',
  opened_stages text[] not null default array['checkin'],
  stage_opened_at timestamptz,
  timer_ends_at timestamptz,
  timer_paused_remaining integer, -- 일시정지 중일 때 남은 초
  ai_enabled boolean not null default true,
  ai_limits jsonb not null default '{"per_stage": 5, "total": 40}',
  pre_survey_url text,
  post_survey_url text,
  pre_survey_open boolean not null default false,
  post_survey_open boolean not null default false,
  pre_survey_required boolean not null default true,
  stage_durations jsonb not null default '{}',
  presenting_team_id uuid,
  presenting_slide_index integer not null default 0,
  presenting_started_at timestamptz,
  present_seconds integer not null default 240,
  present_order uuid[] not null default '{}',
  lecture_slides jsonb not null default '[]',
  lecture_index integer not null default 0,
  awards_revealed integer not null default 0,
  motion_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- PIN과 코드는 따로 둔다. 어떤 클라이언트도 읽을 수 없고 Edge Function(서비스 키)만 본다.
create table public.event_secrets (
  event_id uuid primary key references public.events(id) on delete cascade,
  admin_pin_hash text not null,
  mentor_code text not null,
  judge_code text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.schools (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null,
  short_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  code text not null, -- T01-T18
  name text not null,
  school_id uuid references public.schools(id),
  is_mixed boolean not null default false,
  lovable_project_url text,
  result_url text,
  result_url_final boolean not null default false,
  slide_template_id uuid,
  roles jsonb not null default '{}', -- {lovable: participant_id, checker: ..., recorder: ...}
  data_stuck_count integer not null default 0,
  last_activity_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, code)
);

create table public.participants (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  team_id uuid references public.teams(id) on delete set null,
  school_id uuid references public.schools(id),
  student_no text not null,
  name text not null,
  phone text,
  role text not null default '팀원', -- 대표 / 팀원
  research_code text, -- P01-P38
  research_consent boolean, -- [확인] 동의를 플랫폼에서 받는 경우
  auth_uid uuid unique,
  pre_survey_done_at timestamptz,
  post_survey_done_at timestamptz,
  lovable_invite_accepted boolean not null default false,
  last_active_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, school_id, student_no)
);

-- 멘토·심사위원 이름 목록 (이름 선택용)
create table public.staff_members (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  kind text not null check (kind in ('mentor', 'judge')),
  name text not null,
  affiliation text,
  team_ids uuid[] not null default '{}', -- 멘토 담당 팀
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- 팀 진행 ----------
create table public.team_stage_state (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  stage text not null,
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'done')),
  self_checks jsonb not null default '{}',
  started_at timestamptz,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (team_id, stage)
);

-- 칸 단위 저장. draft = 처음 쓴 글(AI 피드백 받기 전까지 따라감), current = 지금 글
create table public.entries (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  stage text not null,
  field_key text not null,
  draft text,
  current text,
  draft_locked boolean not null default false,
  editing_by text,
  edited_by uuid references public.participants(id) on delete set null,
  history jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (team_id, stage, field_key)
);

create table public.ai_feedback_logs (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  stage text not null,
  fn text not null, -- ai-feedback / data-summary-feedback / task-breakdown / slides-gen
  input_snapshot jsonb,
  output jsonb,
  ok boolean not null default true,
  model text,
  tokens_in integer,
  tokens_out integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- 데이터 단계 ----------
create table public.data_sources (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  title text not null default '',
  site text,
  url text,
  provider text,
  period text,
  size_note text,
  license_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.datasets (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  source_id uuid references public.data_sources(id) on delete set null,
  file_name text,
  storage_path text,
  encoding text,
  row_count integer,
  columns jsonb not null default '[]', -- [{name, blanks, sample}]
  column_notes jsonb not null default '{}', -- {열이름: {meaning, unit}}
  quality_checks jsonb not null default '{}',
  summary jsonb, -- 숫자 열 요약 통계 (AI에는 이것만 보낸다)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.charts (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  kind text not null default 'chart' check (kind in ('chart', 'sketch', 'capture')),
  storage_path text not null,
  caption text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.verifications (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  ai_claim text,
  found_value text,
  location text,
  matched boolean,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- 구현 ----------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  "order" integer not null default 0,
  title text not null default '',
  detail text,
  checks jsonb not null default '[]',
  done boolean not null default false,
  ai_original jsonb, -- 학생이 고치기 전 AI 원본
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.prompt_logs (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  n integer not null default 0,
  prompt text not null default '',
  task_id uuid references public.tasks(id) on delete set null,
  result text check (result in ('ok', 'partial', 'fail')),
  review_note text,
  author_participant_id uuid references public.participants(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.bug_cards (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  symptom text not null default '',
  repro text,
  cause_guess text,
  fix_prompt text,
  result text,
  from_check uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.acceptance_checks (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  "order" integer not null default 0,
  text text not null default '',
  passed boolean,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  stage text not null,
  reviewer_type text not null check (reviewer_type in ('self', 'ai', 'mentor', 'peer')),
  reviewer_name text,
  reviewer_team_id uuid references public.teams(id) on delete set null,
  verdict text check (verdict in ('ok', 'again')),
  comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.help_requests (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  participant_id uuid references public.participants(id) on delete set null,
  stage text,
  category text not null check (category in ('data', 'plan', 'lovable', 'bug', 'etc')),
  memo text,
  status text not null default 'open' check (status in ('open', 'assigned', 'resolved', 'cancelled')),
  mentor_name text,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- "필요한 데이터를 못 찾았어요" 기록
create table public.data_stuck_logs (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  choice text, -- similar / narrow
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- 발표 ----------
create table public.slide_templates (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null,
  theme jsonb not null default '{}',
  slides jsonb not null default '[]',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.team_slides (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null unique references public.teams(id) on delete cascade,
  template_id uuid references public.slide_templates(id) on delete set null,
  slots jsonb not null default '{}',
  ai_slots jsonb,
  generated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- 심사·시상 ----------
create table public.rubric_items (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  "order" integer not null,
  label text not null,
  criteria text[] not null default '{}',
  scores jsonb not null default '{"high": 20, "mid": 18, "low": 16}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.scores (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  judge_name text not null,
  levels jsonb not null default '{}', -- {rubric_item_id: "high"|"mid"|"low"}
  points jsonb not null default '{}', -- {rubric_item_id: 20}
  total numeric,
  comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (team_id, judge_name)
);

create table public.awards (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  award_name text not null,
  "order" integer not null default 0, -- 낮을수록 먼저 공개(하위 상부터)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- 회고·응원 ----------
create table public.reflections (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null unique references public.participants(id) on delete cascade,
  learned text,
  ai_doubt text,
  next text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.cheers (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  from_participant_id uuid references public.participants(id) on delete set null,
  text text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.morning_notes (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references public.participants(id) on delete cascade,
  stage text not null,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (participant_id, stage)
);

-- updated_at 트리거 일괄 등록
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('create trigger trg_%1$s_touch before update on public.%1$I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

create index on public.participants (team_id);
create index on public.entries (team_id, stage);
create index on public.ai_feedback_logs (team_id, stage);
create index on public.help_requests (status, created_at);
create index on public.prompt_logs (team_id, created_at);
