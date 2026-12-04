-- 같은 칸을 팀원이 동시에 쓸 때 글이 조용히 사라지지 않게 한다.
-- 1) save_entry_checked: 내가 쓰기 시작한 뒤 팀원이 먼저 저장했으면 덮어쓰지 않고 'conflict'로 돌려준다.
-- 2) entry_versions: 덮어써지는 이전 글과 충돌로 저장 못 한 글을 보관해 "이전 글"에서 되돌릴 수 있게 한다.

create table if not exists public.entry_versions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  stage text not null,
  field_key text not null,
  body text not null,
  saved_by uuid references public.participants(id) on delete set null,
  saved_at timestamptz not null default now(),
  kind text not null default 'replaced' -- replaced: 덮어써진 글, conflict: 충돌로 저장 못 한 글
);
create index if not exists entry_versions_field_idx on public.entry_versions (team_id, stage, field_key, saved_at desc);

alter table public.entry_versions enable row level security;
create policy entry_versions_team_read on public.entry_versions for select to authenticated
  using (team_id = public.my_team_id() or public.is_admin());

-- 칸마다 최근 20개만 남긴다
create or replace function public.keep_entry_version(p_team uuid, p_stage text, p_field text, p_body text, p_by uuid, p_at timestamptz, p_kind text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(btrim(p_body), '') = '' then return; end if;
  insert into public.entry_versions (team_id, stage, field_key, body, saved_by, saved_at, kind)
  values (p_team, p_stage, p_field, p_body, p_by, coalesce(p_at, now()), p_kind);
  delete from public.entry_versions where id in (
    select id from public.entry_versions
    where team_id = p_team and stage = p_stage and field_key = p_field
    order by saved_at desc offset 20
  );
end $$;
revoke all on function public.keep_entry_version(uuid, text, text, text, uuid, timestamptz, text) from public, anon, authenticated;

create or replace function public.save_entry_checked(p_stage text, p_field text, p_value text, p_base timestamptz)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  tid uuid := public.my_team_id();
  pid uuid := public.my_participant_id();
  old public.entries;
  r public.entries;
begin
  if tid is null then raise exception 'not joined'; end if;
  if not public.stage_is_open(p_stage) then raise exception 'stage closed'; end if;
  if p_field is null or length(p_field) > 64 or p_field !~ '^[a-z0-9_]+$' then raise exception 'bad field'; end if;
  if length(coalesce(p_value, '')) > 20000 then raise exception 'too long'; end if;

  select * into old from public.entries where team_id = tid and stage = p_stage and field_key = p_field for update;

  if found then
    -- 내가 보던 판 뒤에 팀원이 다른 글을 저장했으면 덮어쓰지 않는다
    if old.edited_by is distinct from pid
       and (p_base is null or old.updated_at <> p_base)
       and coalesce(btrim(old.current), '') <> ''
       and coalesce(old.current, '') <> coalesce(p_value, '') then
      perform public.keep_entry_version(tid, p_stage, p_field, p_value, pid, now(), 'conflict');
      return jsonb_build_object('status', 'conflict', 'entry', to_jsonb(old));
    end if;
    -- 글이 바뀌기 전 판을 보관: 다른 사람이 쓴 글이거나, 1분 넘게 지난 글
    if coalesce(old.current, '') <> coalesce(p_value, '')
       and (old.edited_by is distinct from pid or old.updated_at < now() - interval '1 minute') then
      perform public.keep_entry_version(tid, p_stage, p_field, old.current, old.edited_by, old.updated_at, 'replaced');
    end if;
  end if;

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
  return jsonb_build_object('status', 'saved', 'entry', to_jsonb(r));
end $$;

revoke all on function public.save_entry_checked(text, text, text, timestamptz) from public, anon;
grant execute on function public.save_entry_checked(text, text, text, timestamptz) to authenticated;
