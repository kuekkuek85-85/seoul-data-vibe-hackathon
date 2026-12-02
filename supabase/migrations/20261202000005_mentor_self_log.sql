-- =============================================================
-- 1) 멘토는 플랫폼에 들어오지 않고 돌아다니며 피드백한다.
--    학생 팀이 자기 팀에 대해 들은 멘토 피드백(reviewer_type = 'mentor')을 직접 기록할 수 있게 한다.
-- 2) 심사자·멘토 실명을 플랫폼에 두지 않는다.
--    심사자는 "심사자 1", "심사자 2" ... 로 바꾸고, 멘토 이름 행은 지운다. (이름을 이 파일에 쓰지 않도록 순서로 처리)
-- =============================================================

drop policy if exists reviews_insert on public.reviews;

create policy reviews_insert on public.reviews for insert with check (
  (reviewer_type in ('self', 'mentor') and team_id = public.my_team_id())
  or (reviewer_type = 'peer' and reviewer_team_id = public.my_team_id() and team_id <> public.my_team_id())
  or public.is_admin()
);

-- 심사자 이름을 번호로 (아직 점수가 없을 때 적용. 점수가 있으면 scores.judge_name도 같이 바꾼다)
with numbered as (
  select id, name as old_name, '심사자 ' || row_number() over (partition by event_id order by created_at, name) as new_name
  from public.staff_members
  where kind = 'judge' and name not like '심사자 %'
)
, renamed as (
  update public.staff_members m set name = n.new_name, affiliation = null
  from numbered n where m.id = n.id
  returning n.old_name, n.new_name
)
update public.scores s set judge_name = r.new_name
from renamed r where s.judge_name = r.old_name;

-- 멘토 이름 행 삭제 (멘토 화면을 쓰지 않음)
delete from public.staff_members where kind = 'mentor';
