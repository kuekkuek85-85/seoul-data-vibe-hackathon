-- 선생님·멘토·심사위원 출석 서명: 교사 대시보드(운영진) 한 대에서 차례로 서명한다.
-- 명단과 서명을 한 표에 둔다. 운영진만 읽고 쓴다.

create table if not exists public.staff_attendance (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  kind text not null default '교사' check (kind in ('교사', '멘토', '심사위원', '기타')),
  affiliation text not null default '' check (length(affiliation) <= 60),
  name text not null check (length(name) between 1 and 40),
  signature text check (signature is null or (signature like 'data:image/png;base64,%' and length(signature) <= 200000)),
  signed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists staff_attendance_event on public.staff_attendance (event_id, created_at);

alter table public.staff_attendance enable row level security;
create policy staff_attendance_admin on public.staff_attendance for all using (public.is_admin()) with check (public.is_admin());
