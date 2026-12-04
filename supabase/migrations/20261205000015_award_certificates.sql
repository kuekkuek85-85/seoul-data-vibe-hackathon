-- 시상: 상장 문구(공적 내용)와, 공개된 수상 팀의 팀원 학교·학번·이름

alter table public.awards add column if not exists citation text not null default '';
-- 상장에 찍히는 '주는 곳' (예: 해커톤 운영위원회)
alter table public.events add column if not exists cert_issuer text;

-- 반환 형식이 바뀌므로 지우고 다시 만든다
drop function if exists public.revealed_award_members();
create function public.revealed_award_members()
returns table (team_id uuid, names text, members jsonb)
language sql stable security definer set search_path = public as $$
  select a.team_id,
         string_agg(p.name, ', ' order by (p.role = '대표') desc, p.name),
         jsonb_agg(jsonb_build_object('name', p.name, 'student_no', p.student_no, 'school', coalesce(s.name, ''), 'role', p.role)
                   order by (p.role = '대표') desc, p.name)
  from public.awards a
  join public.events e on e.id = a.event_id
  join public.participants p on p.team_id = a.team_id
  left join public.schools s on s.id = p.school_id
  where a."order" < e.awards_revealed
  group by a.team_id
$$;

grant execute on function public.revealed_award_members() to authenticated;
