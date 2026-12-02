-- =============================================================
-- 권한(RLS), 도우미 함수, 학생용 RPC, Storage, Realtime
--
-- 로그인 방식
--  - 모든 화면은 Supabase 익명 로그인으로 시작한다.
--  - 학생: Edge Function `join`이 학교+학번+이름을 명단과 대조해 participants.auth_uid에 연결.
--  - 운영진/멘토/심사위원: Edge Function `staff-login`이 PIN·코드를 확인한 뒤
--    그 익명 사용자의 app_metadata에 {role, staff_name, event_id}를 넣는다.
--    (app_metadata는 클라이언트가 바꿀 수 없어서 RLS 판단에 안전하게 쓸 수 있다.)
-- =============================================================

-- ---------- 도우미 ----------
create or replace function public.app_role() returns text
language sql stable as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '')
$$;

create or replace function public.staff_name() returns text
language sql stable as $$
  select auth.jwt() -> 'app_metadata' ->> 'staff_name'
$$;

create or replace function public.is_admin() returns boolean
language sql stable as $$ select public.app_role() = 'admin' $$;

create or replace function public.is_staff() returns boolean
language sql stable as $$ select public.app_role() in ('admin', 'mentor', 'judge') $$;

create or replace function public.my_participant_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.participants where auth_uid = auth.uid() limit 1
$$;

create or replace function public.my_team_id() returns uuid
language sql stable security definer set search_path = public as $$
  select team_id from public.participants where auth_uid = auth.uid() limit 1
$$;

-- ---------- RLS 켜기 ----------
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- event_secrets: 정책 없음 = 클라이언트 접근 불가 (서비스 키만)

-- 공개 읽기 + 운영진 쓰기
create policy events_read on public.events for select using (true);
create policy events_admin on public.events for update using (public.is_admin()) with check (public.is_admin());

create policy schools_read on public.schools for select using (true);
create policy schools_admin on public.schools for all using (public.is_admin()) with check (public.is_admin());

create policy staff_read on public.staff_members for select using (true);
create policy staff_admin on public.staff_members for all using (public.is_admin()) with check (public.is_admin());

create policy rubric_read on public.rubric_items for select using (true);
create policy rubric_admin on public.rubric_items for all using (public.is_admin()) with check (public.is_admin());

create policy tpl_read on public.slide_templates for select using (true);
create policy tpl_admin on public.slide_templates for all using (public.is_admin()) with check (public.is_admin());

-- 팀: 이름·결과 URL은 모두 읽기. 학생은 자기 팀의 일부 칸만 고칠 수 있다(아래 트리거).
create policy teams_read on public.teams for select using (true);
create policy teams_admin on public.teams for all using (public.is_admin()) with check (public.is_admin());
create policy teams_own_update on public.teams for update using (id = public.my_team_id()) with check (id = public.my_team_id());

create or replace function public.teams_guard() returns trigger
language plpgsql as $$
begin
  if not public.is_admin() and auth.role() <> 'service_role' then
    new.code := old.code;
    new.name := old.name;
    new.event_id := old.event_id;
    new.school_id := old.school_id;
    new.is_mixed := old.is_mixed;
    new.slide_template_id := old.slide_template_id;
    new.data_stuck_count := old.data_stuck_count;
  end if;
  return new;
end $$;
create trigger trg_teams_guard before update on public.teams for each row execute function public.teams_guard();

-- 참가자: 원본 테이블은 운영진 + 본인 행만. 팀원·심사용은 아래 뷰로(전화번호·학번 제외).
create policy participants_admin on public.participants for all using (public.is_admin()) with check (public.is_admin());
create policy participants_self on public.participants for select using (auth_uid = auth.uid());

create or replace view public.participants_public as
  select p.id, p.event_id, p.team_id, p.school_id, p.name, p.role,
         case when p.team_id = public.my_team_id() or public.is_staff() then p.research_code end as research_code,
         p.pre_survey_done_at, p.post_survey_done_at, p.lovable_invite_accepted, p.last_active_at,
         (p.auth_uid is not null) as joined
  from public.participants p
  where p.team_id = public.my_team_id() or public.is_staff();
grant select on public.participants_public to authenticated;

-- 팀 단위 테이블 공통 정책: 자기 팀 읽기·쓰기, 운영진 전부, 멘토·심사위원 읽기
do $$
declare t text;
begin
  foreach t in array array[
    'team_stage_state', 'entries', 'data_sources', 'datasets', 'charts', 'verifications',
    'tasks', 'prompt_logs', 'bug_cards', 'acceptance_checks', 'team_slides', 'data_stuck_logs'
  ] loop
    execute format('create policy %1$s_read on public.%1$I for select using (team_id = public.my_team_id() or public.is_staff())', t);
    execute format('create policy %1$s_write on public.%1$I for all using (team_id = public.my_team_id() or public.is_admin()) with check (team_id = public.my_team_id() or public.is_admin())', t);
  end loop;
end $$;

-- 발표가 시작되면 다른 팀 발표 자료도 볼 수 있다(발표 동기화·갤러리)
create policy team_slides_public on public.team_slides for select using (
  exists (select 1 from public.events e where e.current_stage in ('present', 'wrapup'))
);
create policy charts_public on public.charts for select using (
  exists (select 1 from public.events e where e.current_stage in ('present', 'wrapup'))
);

-- AI 로그: 읽기만(쓰기는 Edge Function)
create policy ai_logs_read on public.ai_feedback_logs for select using (team_id = public.my_team_id() or public.is_staff());

-- 검토 라운드
create policy reviews_read on public.reviews for select using (
  team_id = public.my_team_id() or reviewer_team_id = public.my_team_id() or public.is_staff()
);
create policy reviews_insert on public.reviews for insert with check (
  (reviewer_type = 'self' and team_id = public.my_team_id())
  or (reviewer_type = 'peer' and reviewer_team_id = public.my_team_id() and team_id <> public.my_team_id())
  or (reviewer_type = 'mentor' and public.app_role() in ('mentor', 'admin'))
  or public.is_admin()
);
create policy reviews_admin on public.reviews for update using (public.is_admin());

-- 도움 요청: 학생은 자기 팀 것 만들기·취소, 멘토·운영진은 처리
create policy help_read on public.help_requests for select using (team_id = public.my_team_id() or public.is_staff());
create policy help_insert on public.help_requests for insert with check (team_id = public.my_team_id() or public.is_admin());
create policy help_update on public.help_requests for update using (
  team_id = public.my_team_id() or public.app_role() in ('mentor', 'admin')
);

-- 심사: 심사위원은 자기 이름의 점수만, 운영진은 전부
create policy scores_judge on public.scores for all using (
  public.is_admin() or (public.app_role() = 'judge' and judge_name = public.staff_name())
) with check (
  public.is_admin() or (public.app_role() = 'judge' and judge_name = public.staff_name())
);

-- 시상: 운영진 전부, 그 외에는 공개된 순서까지만
create policy awards_admin on public.awards for all using (public.is_admin()) with check (public.is_admin());
create policy awards_revealed on public.awards for select using (
  "order" < (select e.awards_revealed from public.events e where e.id = event_id)
);

-- 회고·오전 메모: 본인 것만
create policy reflections_own on public.reflections for all using (
  participant_id = public.my_participant_id() or public.is_admin()
) with check (participant_id = public.my_participant_id() or public.is_admin());
create policy reflections_staff on public.reflections for select using (public.is_staff());

create policy notes_own on public.morning_notes for all using (
  participant_id = public.my_participant_id() or public.is_admin()
) with check (participant_id = public.my_participant_id() or public.is_admin());

-- 응원: 누구나 읽기, 참가자는 자기 이름으로만 쓰기
create policy cheers_read on public.cheers for select using (auth.uid() is not null);
create policy cheers_insert on public.cheers for insert with check (from_participant_id = public.my_participant_id());
create policy cheers_admin on public.cheers for delete using (public.is_admin());

-- =============================================================
-- 학생용 RPC (security definer: 내부에서 my_team_id()로 범위를 제한)
-- =============================================================

create or replace function public.whoami() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare p public.participants; t public.teams; s public.schools;
begin
  select * into p from public.participants where auth_uid = auth.uid();
  if p.id is null then return null; end if;
  select * into t from public.teams where id = p.team_id;
  select * into s from public.schools where id = p.school_id;
  return jsonb_build_object(
    'participant', jsonb_build_object('id', p.id, 'name', p.name, 'role', p.role, 'research_code', p.research_code,
       'team_id', p.team_id, 'event_id', p.event_id, 'school_name', s.name,
       'pre_survey_done_at', p.pre_survey_done_at, 'post_survey_done_at', p.post_survey_done_at,
       'lovable_invite_accepted', p.lovable_invite_accepted, 'research_consent', p.research_consent),
    'team', to_jsonb(t),
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'role', m.role) order by m.role desc, m.name)
                         from public.participants m where m.team_id = p.team_id), '[]'::jsonb)
  );
end $$;

-- 칸 저장: AI 피드백 전까지는 draft도 같이 바뀌고, 그 뒤에는 current만 바뀐다.
create or replace function public.save_entry(p_stage text, p_field text, p_value text) returns public.entries
language plpgsql security definer set search_path = public as $$
declare tid uuid := public.my_team_id(); pid uuid := public.my_participant_id(); r public.entries;
begin
  if tid is null then raise exception 'not joined'; end if;
  insert into public.entries (team_id, stage, field_key, draft, current, edited_by, history)
  values (tid, p_stage, p_field, p_value, p_value, pid,
          jsonb_build_array(jsonb_build_object('at', now(), 'by', pid, 'len', length(coalesce(p_value, '')))))
  on conflict (team_id, stage, field_key) do update set
    current = excluded.current,
    draft = case when public.entries.draft_locked then public.entries.draft else excluded.current end,
    edited_by = pid,
    history = (
      case when jsonb_array_length(public.entries.history) >= 60
           then public.entries.history - 0 else public.entries.history end
    ) || jsonb_build_array(jsonb_build_object('at', now(), 'by', pid, 'len', length(coalesce(p_value, '')), 'locked', public.entries.draft_locked))
  returning * into r;

  update public.teams set last_activity_at = now() where id = tid;
  update public.participants set last_active_at = now() where id = pid;
  insert into public.team_stage_state (team_id, stage, status, started_at)
  values (tid, p_stage, 'in_progress', now())
  on conflict (team_id, stage) do update set
    status = case when public.team_stage_state.status = 'not_started' then 'in_progress' else public.team_stage_state.status end,
    started_at = coalesce(public.team_stage_state.started_at, now());
  return r;
end $$;

create or replace function public.set_stage_state(p_stage text, p_status text, p_self_checks jsonb default null)
returns public.team_stage_state
language plpgsql security definer set search_path = public as $$
declare tid uuid := public.my_team_id(); r public.team_stage_state;
begin
  if tid is null then raise exception 'not joined'; end if;
  insert into public.team_stage_state (team_id, stage, status, self_checks, started_at, done_at)
  values (tid, p_stage, p_status, coalesce(p_self_checks, '{}'), now(), case when p_status = 'done' then now() end)
  on conflict (team_id, stage) do update set
    status = p_status,
    self_checks = coalesce(p_self_checks, public.team_stage_state.self_checks),
    started_at = coalesce(public.team_stage_state.started_at, now()),
    done_at = case when p_status = 'done' then now() else null end
  returning * into r;
  update public.teams set last_activity_at = now() where id = tid;
  return r;
end $$;

create or replace function public.mark_survey(p_kind text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_kind = 'pre' then
    update public.participants set pre_survey_done_at = coalesce(pre_survey_done_at, now()) where auth_uid = auth.uid();
  elsif p_kind = 'post' then
    update public.participants set post_survey_done_at = coalesce(post_survey_done_at, now()) where auth_uid = auth.uid();
  end if;
end $$;

create or replace function public.set_lovable_accepted(p_value boolean) returns void
language sql security definer set search_path = public as $$
  update public.participants set lovable_invite_accepted = p_value where auth_uid = auth.uid();
$$;

create or replace function public.set_research_consent(p_value boolean) returns void
language sql security definer set search_path = public as $$
  update public.participants set research_consent = p_value where auth_uid = auth.uid();
$$;

create or replace function public.touch_active() returns void
language sql security definer set search_path = public as $$
  update public.participants set last_active_at = now() where auth_uid = auth.uid();
$$;

create or replace function public.log_data_stuck(p_choice text) returns void
language plpgsql security definer set search_path = public as $$
declare tid uuid := public.my_team_id();
begin
  if tid is null then raise exception 'not joined'; end if;
  insert into public.data_stuck_logs (team_id, choice) values (tid, p_choice);
  update public.teams set data_stuck_count = data_stuck_count + 1, last_activity_at = now() where id = tid;
end $$;

-- 동료 확인용: 다른 팀 기획서의 지금 글만 보여 준다
create or replace function public.peer_view(p_team uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'team', (select jsonb_build_object('id', t.id, 'code', t.code, 'name', t.name) from public.teams t where t.id = p_team),
    'entries', coalesce((select jsonb_object_agg(e.field_key, e.current) from public.entries e
                          where e.team_id = p_team and e.stage in ('plan', 'data') and e.field_key in
                          ('app_name', 'one_liner', 'scenario_1', 'scenario_2', 'features', 'data_plan', 'insight')), '{}'::jsonb)
  )
  where public.my_team_id() is not null or public.is_staff();
$$;

-- 시상 화면용: 공개된 수상 팀의 팀원 이름만
create or replace function public.revealed_award_members() returns table (team_id uuid, names text)
language sql stable security definer set search_path = public as $$
  select a.team_id, string_agg(p.name, ', ' order by p.role desc, p.name)
  from public.awards a
  join public.events e on e.id = a.event_id
  join public.participants p on p.team_id = a.team_id
  where a."order" < e.awards_revealed
  group by a.team_id
$$;

grant execute on function public.revealed_award_members() to authenticated;

grant execute on function public.whoami, public.save_entry, public.set_stage_state, public.mark_survey,
  public.set_lovable_accepted, public.set_research_consent, public.touch_active, public.log_data_stuck, public.peer_view
  to authenticated;

-- =============================================================
-- Storage: 팀별 폴더 `{team_id}/...`
-- =============================================================
insert into storage.buckets (id, name, public, file_size_limit) values
  ('datasets', 'datasets', false, 5242880),
  ('charts', 'charts', true, 10485760),
  ('sketches', 'sketches', true, 10485760),
  ('captures', 'captures', true, 10485760),
  ('lecture', 'lecture', true, 20971520)
on conflict (id) do nothing;

create policy "team folder write" on storage.objects for insert to authenticated with check (
  bucket_id in ('datasets', 'charts', 'sketches', 'captures')
  and ((storage.foldername(name))[1] = public.my_team_id()::text or public.is_admin())
);
create policy "team folder update" on storage.objects for update to authenticated using (
  bucket_id in ('datasets', 'charts', 'sketches', 'captures')
  and ((storage.foldername(name))[1] = public.my_team_id()::text or public.is_admin())
);
create policy "team folder delete" on storage.objects for delete to authenticated using (
  bucket_id in ('datasets', 'charts', 'sketches', 'captures')
  and ((storage.foldername(name))[1] = public.my_team_id()::text or public.is_admin())
);
create policy "datasets read" on storage.objects for select to authenticated using (
  bucket_id = 'datasets' and ((storage.foldername(name))[1] = public.my_team_id()::text or public.is_staff())
);
create policy "lecture admin" on storage.objects for all to authenticated
  using (bucket_id = 'lecture' and public.is_admin()) with check (bucket_id = 'lecture' and public.is_admin());

-- =============================================================
-- Realtime
-- =============================================================
alter publication supabase_realtime add table
  public.events, public.teams, public.entries, public.team_stage_state, public.help_requests,
  public.team_slides, public.scores, public.cheers, public.reviews, public.prompt_logs, public.awards,
  public.ai_feedback_logs, public.data_sources, public.datasets, public.charts, public.verifications,
  public.tasks, public.bug_cards, public.acceptance_checks;
