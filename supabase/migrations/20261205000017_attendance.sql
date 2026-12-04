-- 출석부: 학생이 로그인한 뒤 마우스(손가락)로 서명한다. 운영진이 모아 PDF로 인쇄한다.
-- 서명은 PNG data URL로 저장 (한 장 200KB 이하). 학생은 RPC로만 쓰고, 읽기는 운영진만.
-- events.attendance_open이 켜져 있을 때만 학생 화면에 서명 창이 뜬다 (행사 중 갑자기 막히지 않게 기본은 꺼짐).

alter table public.events add column if not exists attendance_open boolean not null default false;

create table if not exists public.attendance (
  participant_id uuid primary key references public.participants(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  signature text not null check (signature like 'data:image/png;base64,%' and length(signature) <= 200000),
  signed_at timestamptz not null default now()
);
alter table public.attendance enable row level security;
create policy attendance_admin_read on public.attendance for select using (public.is_admin());
create policy attendance_admin_delete on public.attendance for delete using (public.is_admin());

/** 본인 서명 저장(다시 쓰면 바꿈). 서명한 시각을 돌려준다 */
create or replace function public.sign_attendance(p_signature text) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare p public.participants; at timestamptz;
begin
  select * into p from public.participants where auth_uid = auth.uid();
  if p.id is null then raise exception '먼저 입장해 주세요'; end if;
  if p_signature is null or p_signature not like 'data:image/png;base64,%' or length(p_signature) > 200000 then
    raise exception '서명 그림이 올바르지 않아요';
  end if;
  insert into public.attendance (participant_id, event_id, signature, signed_at)
    values (p.id, p.event_id, p_signature, now())
    on conflict (participant_id) do update set signature = excluded.signature, signed_at = now()
    returning signed_at into at;
  update public.participants set last_active_at = now() where id = p.id;
  return at;
end $$;

/** 본인이 서명했는지 (서명 시각, 안 했으면 null) */
create or replace function public.my_attendance() returns timestamptz
language sql stable security definer set search_path = public as $$
  select a.signed_at from public.attendance a join public.participants p on p.id = a.participant_id where p.auth_uid = auth.uid();
$$;

revoke all on function public.sign_attendance(text) from public, anon;
revoke all on function public.my_attendance() from public, anon;
grant execute on function public.sign_attendance(text), public.my_attendance() to authenticated;
