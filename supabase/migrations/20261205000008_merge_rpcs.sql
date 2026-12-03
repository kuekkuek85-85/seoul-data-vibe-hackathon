-- =============================================================
-- jsonb 칸을 한 키씩 서버에서 합쳐 저장한다.
-- 화면이 가진 옛 객체 전체를 덮어쓰면, 연달아 저장할 때(열 설명을 빠르게 옮겨 가며 쓰기,
-- 체크박스 여러 개 누르기, 팀원이 동시에 역할 고르기) 앞의 저장이 사라졌다. (시나리오 테스트에서 확인)
-- =============================================================

-- 열 설명: datasets.column_notes[col][meaning|unit] = value
create or replace function public.set_dataset_note(p_dataset uuid, p_col text, p_field text, p_value text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare out_notes jsonb;
begin
  if p_field not in ('meaning', 'unit') then raise exception 'bad field'; end if;
  if p_col is null or length(p_col) > 200 then raise exception 'bad column'; end if;
  update public.datasets d
  set column_notes = jsonb_set(
        coalesce(d.column_notes, '{}'::jsonb),
        array[p_col],
        coalesce(d.column_notes -> p_col, '{}'::jsonb) || jsonb_build_object(p_field, left(coalesce(p_value, ''), 500)),
        true)
  where d.id = p_dataset and (d.team_id = public.my_team_id() or public.is_admin())
  returning column_notes into out_notes;
  if out_notes is null then raise exception 'not your dataset'; end if;
  return out_notes;
end $$;

-- 점검 체크리스트: datasets.quality_checks[key] = bool
create or replace function public.set_dataset_check(p_dataset uuid, p_key text, p_value boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare out_checks jsonb;
begin
  if p_key is null or p_key !~ '^[a-z_]{1,32}$' then raise exception 'bad key'; end if;
  update public.datasets d
  set quality_checks = coalesce(d.quality_checks, '{}'::jsonb) || jsonb_build_object(p_key, p_value)
  where d.id = p_dataset and (d.team_id = public.my_team_id() or public.is_admin())
  returning quality_checks into out_checks;
  if out_checks is null then raise exception 'not your dataset'; end if;
  return out_checks;
end $$;

-- 팀 역할: teams.roles[role] = participant_id (같은 팀 사람만)
create or replace function public.set_team_role(p_role text, p_participant uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare tid uuid := public.my_team_id(); out_roles jsonb;
begin
  if tid is null then raise exception 'not joined'; end if;
  if p_role not in ('lovable', 'checker', 'recorder') then raise exception 'bad role'; end if;
  if not exists (select 1 from public.participants where id = p_participant and team_id = tid) then raise exception 'not a teammate'; end if;
  update public.teams set roles = coalesce(roles, '{}'::jsonb) || jsonb_build_object(p_role, p_participant), last_activity_at = now()
  where id = tid returning roles into out_roles;
  return out_roles;
end $$;

grant execute on function public.set_dataset_note(uuid, text, text, text) to authenticated;
grant execute on function public.set_dataset_check(uuid, text, boolean) to authenticated;
grant execute on function public.set_team_role(text, uuid) to authenticated;
