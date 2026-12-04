-- 학생 Microsoft 365(Outlook) 계정: Lovable 초대 메일을 받을 계정.
-- 아이디 = 학교 약자 + 학번 + @jangpyung.sen.ms.kr. 비밀번호는 모두 같고, 저장소에 남기지 않도록 이 파일 밖에서 넣는다:
--   update public.event_secrets set student_password = '...';
-- 학생은 my_school_account()로 자기 것만 받는다.

alter table public.event_secrets add column if not exists student_password text;

create or replace function public.my_school_account() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare p public.participants; s public.schools; prefix text; pw text;
begin
  select * into p from public.participants where auth_uid = auth.uid();
  if p.id is null then return null; end if;
  select * into s from public.schools where id = p.school_id;
  prefix := case coalesce(s.short_name, s.name)
    when '동대문중' then 'ddm'
    when '장평중' then 'jp'
    when '중화중' then 'jh'
    when '전동중' then 'jd'
    when '상계제일중' then 'sg'
    when '홍대사대부중' then 'hi'
    else null end;
  if prefix is null then return null; end if;
  select student_password into pw from public.event_secrets where event_id = p.event_id;
  return jsonb_build_object('email', prefix || p.student_no || '@jangpyung.sen.ms.kr', 'password', pw);
end $$;

revoke all on function public.my_school_account() from public, anon;
grant execute on function public.my_school_account() to authenticated;
