-- =============================================================
-- 교사 연수 모드
-- 팀 코드가 '연수'로 시작하는 팀(연수01, 연수02 ...)은 교사 연수용 팀이다.
-- 연수 팀은 단계마다 '예시 답안 불러오기'로 데모팀(T99)의 기록을 자기 팀으로 복사해
-- 짧은 연수 시간 안에 처음부터 발표 자료까지 흐름을 체험할 수 있다.
-- T99 기록은 읽기만 하고 바꾸지 않는다.
-- =============================================================

create or replace function public.is_training_team() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.participants p join public.teams t on t.id = p.team_id
    where p.auth_uid = auth.uid() and t.code like '연수%'
  )
$$;

create or replace function public.fill_training_example(p_stage text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  tid uuid := public.my_team_id();
  pid uuid := public.my_participant_id();
  src uuid;
  n_entries int := 0;
  s record;
  new_sid uuid;
begin
  if tid is null then raise exception 'not joined'; end if;
  if not exists (select 1 from public.teams where id = tid and code like '연수%') then raise exception 'not training team'; end if;
  if p_stage not in ('idea', 'data', 'plan', 'build_plan', 'build', 'present') then raise exception 'bad stage'; end if;
  select t.id into src from public.teams t join public.teams me on me.event_id = t.event_id
    where me.id = tid and t.code = 'T99' limit 1;
  if src is null then raise exception 'no example team'; end if;

  -- 칸 글: 예시로 덮어쓴다 (빈 칸은 건드리지 않음)
  insert into public.entries (team_id, stage, field_key, draft, current, edited_by)
  select tid, e.stage, e.field_key, e.current, e.current, pid
  from public.entries e
  where e.team_id = src and e.stage = p_stage and coalesce(e.current, '') <> ''
  on conflict (team_id, stage, field_key) do update
    set current = excluded.current, draft = excluded.draft, edited_by = pid, updated_at = now();
  get diagnostics n_entries = row_count;

  if p_stage = 'data' then
    delete from public.verifications where team_id = tid;
    delete from public.datasets where team_id = tid;
    delete from public.data_sources where team_id = tid;
    delete from public.charts where team_id = tid and kind = 'chart';
    for s in select * from public.data_sources where team_id = src order by created_at loop
      insert into public.data_sources (team_id, title, site, url, provider, period, size_note, license_note)
      values (tid, s.title, s.site, s.url, s.provider, s.period, s.size_note, s.license_note)
      returning id into new_sid;
      insert into public.datasets (team_id, source_id, file_name, storage_path, encoding, row_count, columns, column_notes, quality_checks, summary)
      select tid, new_sid, d.file_name, d.storage_path, d.encoding, d.row_count, d.columns, d.column_notes, d.quality_checks, d.summary
      from public.datasets d where d.team_id = src and d.source_id = s.id order by d.created_at;
    end loop;
    insert into public.datasets (team_id, source_id, file_name, storage_path, encoding, row_count, columns, column_notes, quality_checks, summary)
    select tid, null, d.file_name, d.storage_path, d.encoding, d.row_count, d.columns, d.column_notes, d.quality_checks, d.summary
    from public.datasets d where d.team_id = src and d.source_id is null order by d.created_at;
    insert into public.charts (team_id, kind, storage_path, caption)
    select tid, c.kind, c.storage_path, c.caption from public.charts c where c.team_id = src and c.kind = 'chart' order by c.created_at;
    insert into public.verifications (team_id, ai_claim, found_value, location, matched)
    select tid, v.ai_claim, v.found_value, v.location, v.matched from public.verifications v where v.team_id = src order by v.created_at;
  elsif p_stage = 'plan' then
    delete from public.acceptance_checks where team_id = tid;
    insert into public.acceptance_checks (team_id, "order", text)
    select tid, a."order", a.text from public.acceptance_checks a where a.team_id = src order by a."order";
  elsif p_stage = 'build_plan' then
    delete from public.tasks where team_id = tid;
    insert into public.tasks (team_id, "order", title, detail, checks, done, ai_original)
    select tid, k."order", k.title, k.detail, k.checks, false, k.ai_original from public.tasks k where k.team_id = src order by k."order";
  elsif p_stage = 'build' then
    delete from public.bug_cards where team_id = tid;
    insert into public.bug_cards (team_id, symptom, repro, cause_guess, fix_prompt, result, from_check)
    select tid, b.symptom, b.repro, b.cause_guess, b.fix_prompt, b.result, null from public.bug_cards b where b.team_id = src order by b.created_at;
  elsif p_stage = 'present' then
    -- 역할 분담 칸은 데모 이름이 들어 있어서 빼고 복사한다
    insert into public.team_slides (team_id, template_id, slots, ai_slots, generated_at)
    select tid, ts.template_id, ts.slots - 'roles', ts.ai_slots, ts.generated_at from public.team_slides ts where ts.team_id = src
    on conflict (team_id) do update
      set template_id = excluded.template_id, slots = excluded.slots, ai_slots = excluded.ai_slots, generated_at = excluded.generated_at, updated_at = now();
  end if;

  return jsonb_build_object('entries', n_entries);
end $$;

revoke all on function public.fill_training_example(text) from public, anon;
grant execute on function public.fill_training_example(text) to authenticated;
grant execute on function public.is_training_team() to authenticated;

-- 연수 팀은 데모팀이 올린 CSV(예시 데이터)를 읽을 수 있다. 쓰기·지우기는 여전히 자기 팀 폴더만.
create policy "training reads demo datasets" on storage.objects for select to authenticated using (
  bucket_id = 'datasets'
  and public.is_training_team()
  and (storage.foldername(name))[1] = (select t.id::text from public.teams t where t.code = 'T99' limit 1)
);
