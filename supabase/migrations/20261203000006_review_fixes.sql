-- =============================================================
-- 코드 리뷰 반영
-- (5) 학생이 entries / team_stage_state를 직접 쓰지 못하게 한다.
--     저장은 save_entry / set_stage_state RPC로만, 그리고 열린 단계에만.
--     -> 초안(draft)·잠금(draft_locked)·기록(history)을 학생이 브라우저에서 고칠 수 없다.
-- (8) 발표 자료는 슬롯 하나씩 원자적으로 저장한다 (팀원이 다른 칸을 동시에 고쳐도 덮어쓰지 않음).
-- (7) AI 함수가 초안을 잠그면서 그 순간의 글을 그대로 가져가는 함수 (잠금 + 스냅숏을 한 번에).
-- =============================================================

-- ---------- (5) 직접 쓰기 막기 ----------
drop policy if exists entries_write on public.entries;
create policy entries_admin_write on public.entries for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists team_stage_state_write on public.team_stage_state;
create policy team_stage_state_admin_write on public.team_stage_state for all using (public.is_admin()) with check (public.is_admin());

create or replace function public.stage_is_open(p_stage text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.events e
    join public.participants p on p.event_id = e.id
    where p.auth_uid = auth.uid() and p_stage = any(e.opened_stages)
  )
$$;

create or replace function public.save_entry(p_stage text, p_field text, p_value text) returns public.entries
language plpgsql security definer set search_path = public as $$
declare tid uuid := public.my_team_id(); pid uuid := public.my_participant_id(); r public.entries;
begin
  if tid is null then raise exception 'not joined'; end if;
  if not public.stage_is_open(p_stage) then raise exception 'stage closed'; end if;
  if p_field is null or length(p_field) > 64 or p_field !~ '^[a-z0-9_]+$' then raise exception 'bad field'; end if;
  if length(coalesce(p_value, '')) > 20000 then raise exception 'too long'; end if;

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
  if not public.stage_is_open(p_stage) then raise exception 'stage closed'; end if;
  if p_status not in ('in_progress', 'done') then raise exception 'bad status'; end if;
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

-- ---------- (8) 발표 슬롯 하나씩 저장 ----------
create or replace function public.set_slide_slot(p_key text, p_value jsonb, p_template uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare tid uuid := public.my_team_id(); out_slots jsonb;
begin
  if tid is null then raise exception 'not joined'; end if;
  if p_key is null or length(p_key) > 64 or p_key !~ '^[a-z0-9_]+$' then raise exception 'bad key'; end if;
  insert into public.team_slides (team_id, template_id, slots)
  values (tid, p_template, jsonb_build_object(p_key, p_value))
  on conflict (team_id) do update set
    slots = coalesce(public.team_slides.slots, '{}'::jsonb) || jsonb_build_object(p_key, p_value),
    template_id = coalesce(public.team_slides.template_id, excluded.template_id)
  returning slots into out_slots;
  update public.teams set last_activity_at = now() where id = tid;
  return out_slots;
end $$;

-- 학생은 발표 자료도 RPC로만 쓴다 (읽기 정책은 그대로)
drop policy if exists team_slides_write on public.team_slides;
create policy team_slides_admin_write on public.team_slides for all using (public.is_admin()) with check (public.is_admin());

-- ---------- (7) AI 호출용: 잠금 + 스냅숏을 한 번에 (서비스 키 전용) ----------
-- 아직 잠기지 않은 칸만 잠그고, 새로 잠근 칸의 id를 돌려준다(AI 실패 시 이 칸만 다시 푼다).
create or replace function public.lock_stage_for_ai(p_team uuid, p_stage text)
returns table (newly_locked uuid[], snapshot jsonb)
language plpgsql security definer set search_path = public as $$
declare ids uuid[];
begin
  -- 같은 팀의 동시 AI 호출이 서로 끼어들지 않도록 팀 단위 잠금
  perform pg_advisory_xact_lock(hashtext('ai:' || p_team::text || ':' || p_stage));
  with upd as (
    update public.entries set draft_locked = true, draft = current
    where team_id = p_team and stage = p_stage and draft_locked = false
    returning id
  ) select coalesce(array_agg(id), '{}') into ids from upd;
  return query
    select ids, coalesce((select jsonb_object_agg(field_key, coalesce(current, ''))
                          from public.entries where team_id = p_team and stage = p_stage), '{}'::jsonb);
end $$;

create or replace function public.unlock_entries(p_ids uuid[]) returns void
language sql security definer set search_path = public as $$
  update public.entries set draft_locked = false where id = any(p_ids);
$$;

revoke all on function public.lock_stage_for_ai(uuid, text) from public, anon, authenticated;
revoke all on function public.unlock_entries(uuid[]) from public, anon, authenticated;
grant execute on function public.lock_stage_for_ai(uuid, text) to service_role;
grant execute on function public.unlock_entries(uuid[]) to service_role;

grant execute on function public.set_slide_slot(text, jsonb, uuid) to authenticated;
grant execute on function public.stage_is_open(text) to authenticated;
