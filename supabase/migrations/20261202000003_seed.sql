-- =============================================================
-- 기본 데이터: 행사 1개, 학교 6개, 심사 기준, 발표 템플릿, 멘토·심사위원
-- 참가자 명단(개인정보)은 여기 넣지 않는다. 운영진 대시보드 > 명단에서 CSV로 가져온다.
-- =============================================================

-- PIN 확인은 서비스 키(Edge Function)에서만 부를 수 있다
create or replace function public.verify_staff_secret(p_event uuid, p_role text, p_secret text) returns boolean
language plpgsql stable security definer set search_path = public, extensions as $$
declare s public.event_secrets;
begin
  select * into s from public.event_secrets where event_id = p_event;
  if s.event_id is null then return false; end if;
  if p_role = 'admin' then return s.admin_pin_hash = crypt(p_secret, s.admin_pin_hash);
  elsif p_role = 'mentor' then return s.mentor_code = p_secret;
  elsif p_role = 'judge' then return s.judge_code = p_secret;
  end if;
  return false;
end $$;

create or replace function public.set_staff_secret(p_event uuid, p_role text, p_secret text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_role = 'admin' then
    update public.event_secrets set admin_pin_hash = crypt(p_secret, gen_salt('bf')) where event_id = p_event;
  elsif p_role = 'mentor' then
    update public.event_secrets set mentor_code = p_secret where event_id = p_event;
  elsif p_role = 'judge' then
    update public.event_secrets set judge_code = p_secret where event_id = p_event;
  end if;
end $$;

revoke all on function public.verify_staff_secret(uuid, text, text) from public, anon, authenticated;
revoke all on function public.set_staff_secret(uuid, text, text) from public, anon, authenticated;
grant execute on function public.verify_staff_secret(uuid, text, text) to service_role;
grant execute on function public.set_staff_secret(uuid, text, text) to service_role;

do $$
declare ev uuid := '00000000-0000-4000-8000-000000002026';
begin
  insert into public.events (id, name, date, stage_durations) values (
    ev,
    '2026학년도 2학기 동대문구 데이터 기반 바이브 코딩 해커톤',
    '2026-12-05',
    '{
      "checkin": 20, "morning_data": 80, "morning_lovable": 80, "lunch": 60,
      "idea": 20, "data": 40, "plan": 30, "build_plan": 15, "build": 55,
      "debug": 20, "present": 90, "wrapup": 30
    }'::jsonb
  );

  -- 운영진 PIN 초기값: 2026 (행사 전에 대시보드 > 설정에서 꼭 바꾼다)
  insert into public.event_secrets (event_id, admin_pin_hash, mentor_code, judge_code)
  values (ev, extensions.crypt('2026', extensions.gen_salt('bf')),
          substr(md5(random()::text), 1, 8), substr(md5(random()::text), 1, 8));

  insert into public.schools (event_id, name, short_name) values
    (ev, '장평중학교', '장평중'),
    (ev, '동대문중학교', '동대문중'),
    (ev, '전동중학교', '전동중'),
    (ev, '중화중학교', '중화중'),
    (ev, '홍익대학교사범대학부속중학교', '홍대사대부중'),
    (ev, '상계제일중학교', '상계제일중');

  insert into public.rubric_items (event_id, "order", label, criteria) values
    (ev, 1, '문제 정의 및 데이터 분석', array[
      '서울시 문제를 명확하게 정의했는가?',
      '공공데이터를 올바르게 이해하고 분석했는가?',
      '분석 결과가 해결 방안의 근거가 되는가?']),
    (ev, 2, '창의성과 실현가능성', array[
      '아이디어가 독창적이고 참신한가?',
      '제안한 해결 방안이 실제로 적용 가능한가?',
      '기존과 다른 관점·접근을 시도했는가?']),
    (ev, 3, '바이브 코딩 산출물 완성도', array[
      '웹앱이 문제 해결 목적에 맞게 동작하는가?',
      '데이터 분석 결과를 서비스에 효과적으로 반영했는가?',
      '사용자가 쉽게 이해하고 사용할 수 있는가?']),
    (ev, 4, '발표 및 소통', array[
      '발표 자료가 체계적이고 완성도가 있는가?',
      '프로젝트 내용을 명확하게 전달하는가?',
      '질문에 적절히 답변하고 소통하는가?']),
    (ev, 5, '팀워크 및 주도성', array[
      '역할 분담(1인 참가 시 작업 계획)이 체계적이었는가?',
      'AI를 비판적으로 사용했는가?',
      '팀원·멘토와의 협력과 소통이 원활했는가?']);

  -- 심사자: 실명 대신 번호로 둔다 (필요하면 대시보드 > 설정에서 추가)
  insert into public.staff_members (event_id, kind, name, affiliation) values
    (ev, 'judge', '심사자 1', null),
    (ev, 'judge', '심사자 2', null);

  -- 기본 발표 템플릿 (6장, 템플릿 + 슬롯)
  insert into public.slide_templates (event_id, name, is_default, theme, slides) values (
    ev, '기본 템플릿', true,
    '{"bg": "#0f172a", "fg": "#f8fafc", "accent": "#38bdf8", "muted": "#94a3b8", "bodySize": 30, "titleSize": 52, "logo": null}'::jsonb,
    '[
      {"key": "cover", "layout": "title", "title": "", "slots": [
        {"key": "app_name", "label": "앱 이름", "kind": "text", "max": 30},
        {"key": "one_liner", "label": "한 줄 소개", "kind": "text", "max": 60},
        {"key": "team_name", "label": "팀 이름", "kind": "text", "auto": true},
        {"key": "presenters", "label": "발표자", "kind": "text", "auto": true}
      ]},
      {"key": "problem", "layout": "image_text", "title": "문제와 데이터", "slots": [
        {"key": "insight", "label": "인사이트 문장", "kind": "text", "max": 120},
        {"key": "sources", "label": "데이터 출처", "kind": "text", "max": 120},
        {"key": "chart", "label": "대표 그래프", "kind": "image", "from": "chart"}
      ]},
      {"key": "solution", "layout": "two_col", "title": "우리가 만든 것", "slots": [
        {"key": "scenario", "label": "사용 장면", "kind": "text", "max": 150},
        {"key": "features", "label": "꼭 필요한 기능 3개", "kind": "list", "max": 3}
      ]},
      {"key": "demo", "layout": "image_text", "title": "시연", "slots": [
        {"key": "result_url", "label": "결과 URL", "kind": "qr", "auto": true},
        {"key": "capture", "label": "화면 캡처", "kind": "image", "from": "capture"},
        {"key": "demo_note", "label": "시연 순서 한 줄", "kind": "text", "max": 80}
      ]},
      {"key": "ai", "layout": "big_number", "title": "AI와 함께 일한 방법", "slots": [
        {"key": "prompt_count", "label": "프롬프트 수", "kind": "number", "auto": true},
        {"key": "ai_fix_story", "label": "AI 결과를 고친 사례", "kind": "text", "max": 120},
        {"key": "verified_number", "label": "직접 검증한 숫자", "kind": "text", "max": 80}
      ]},
      {"key": "next", "layout": "title", "title": "배운 점과 다음 단계", "slots": [
        {"key": "learned", "label": "배운 점", "kind": "text", "max": 100},
        {"key": "next_step", "label": "다음 단계", "kind": "text", "max": 100}
      ]}
    ]'::jsonb
  );
end $$;
