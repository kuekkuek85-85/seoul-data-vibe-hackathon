-- =============================================================
-- 팀원 목록에서 대표가 먼저 오게 한다.
-- 이전에는 role desc로 정렬해서 '팀원'(ㅌ)이 '대표'(ㄷ)보다 앞에 왔다.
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
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'role', m.role)
                                          order by (m.role = '대표') desc, m.name)
                         from public.participants m where m.team_id = p.team_id), '[]'::jsonb)
  );
end $$;

create or replace function public.revealed_award_members() returns table (team_id uuid, names text)
language sql stable security definer set search_path = public as $$
  select a.team_id, string_agg(p.name, ', ' order by (p.role = '대표') desc, p.name)
  from public.awards a
  join public.events e on e.id = a.event_id
  join public.participants p on p.team_id = a.team_id
  where a."order" < e.awards_revealed
  group by a.team_id
$$;
