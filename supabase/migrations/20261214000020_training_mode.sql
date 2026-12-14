-- =============================================================
-- 교사 연수 모드
--  - 행사를 주소로 고른다: events.slug ('main' = 12/5 해커톤, 'training' = 교사 연수)
--    이전에는 '가장 최근에 만든 행사'를 모든 화면이 따라갔다. 연수 행사를 추가해도
--    해커톤 화면(/)과 데이터가 그대로 남도록 slug로 바꾼다.
--  - 연수 행사: 이름만으로 입장(명단 없음), 팀 1~5 중에서 고른다.
--  - 단계 이름은 행사마다 바꿀 수 있다: events.stage_labels {stage: "이름", "stage__output": "오늘 남길 것"}
-- =============================================================

alter table public.events add column if not exists slug text;
alter table public.events add column if not exists is_training boolean not null default false;
alter table public.events add column if not exists stage_labels jsonb not null default '{}';
create unique index if not exists events_slug_key on public.events (slug);

-- 12/5 해커톤 행사
update public.events set slug = 'main' where id = '00000000-0000-4000-8000-000000002026' and slug is null;

do $$
declare
  hk uuid := '00000000-0000-4000-8000-000000002026';
  ev uuid := '00000000-0000-4000-8000-000000001214';
  sc uuid;
  i int;
begin
  if exists (select 1 from public.events where id = ev) then return; end if;

  insert into public.events (id, slug, is_training, name, date, pre_survey_required, stage_durations, stage_labels)
  values (
    ev, 'training', true,
    '교사 연수: 학교 연합 바이브 코딩 해커톤 운영 사례',
    '2026-12-14',
    false,
    '{
      "checkin": 5, "morning_data": 15, "morning_lovable": 3,
      "idea": 4, "data": 7, "plan": 4, "build_plan": 3, "build": 10,
      "present": 5, "wrapup": 4
    }'::jsonb,
    '{
      "checkin": "입장·연수 안내",
      "checkin__output": "연수 흐름 확인, 팀 확인",
      "morning_data": "사례 공유: 학교 연합 해커톤 운영기",
      "morning_data__output": "운영 사례 듣기, 궁금한 점 메모",
      "morning_lovable": "Lovable 준비",
      "morning_lovable__output": "Lovable 초대 수락",
      "present": "발표 자료 만들기",
      "wrapup": "적용 계획·회고",
      "wrapup__output": "우리 학교 적용 계획, 회고"
    }'::jsonb
  );

  -- 운영진 PIN 초기값: 1214 (연수 전에 /training/admin > 설정에서 바꾼다)
  insert into public.event_secrets (event_id, admin_pin_hash, mentor_code, judge_code)
  values (ev, extensions.crypt('1214', extensions.gen_salt('bf')),
          substr(md5(random()::text), 1, 8), substr(md5(random()::text), 1, 8));

  insert into public.schools (event_id, name, short_name) values (ev, '연수 참가', '연수') returning id into sc;

  for i in 1..5 loop
    insert into public.teams (event_id, code, name, school_id) values (ev, 'T0' || i, i || '팀', sc);
  end loop;

  -- 심사 기준·발표 템플릿은 해커톤 것을 그대로 복사한다 (해커톤 쪽에서 고친 내용까지 따라옴)
  insert into public.rubric_items
  select (jsonb_populate_record(null::public.rubric_items,
          to_jsonb(r) || jsonb_build_object('id', gen_random_uuid(), 'event_id', ev, 'created_at', now(), 'updated_at', now()))).*
  from public.rubric_items r where r.event_id = hk;

  insert into public.slide_templates
  select (jsonb_populate_record(null::public.slide_templates,
          to_jsonb(t) || jsonb_build_object('id', gen_random_uuid(), 'event_id', ev, 'created_at', now(), 'updated_at', now()))).*
  from public.slide_templates t where t.event_id = hk;

  insert into public.staff_members (event_id, kind, name) values
    (ev, 'judge', '심사자 1'),
    (ev, 'judge', '심사자 2');
end $$;
