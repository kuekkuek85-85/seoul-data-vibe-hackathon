-- 발표 템플릿: '다음 단계' -> '개선 아이디어', 발표자는 팀이 직접 입력
update public.slide_templates
set slides = replace(replace(replace(slides::text,
      '"배운 점과 다음 단계"', '"배운 점과 개선 아이디어"'),
      '"label": "다음 단계"', '"label": "개선 아이디어"'),
      '{"key": "presenters", "auto": true, "kind": "text", "label": "발표자"}', '{"key": "presenters", "kind": "text", "label": "발표자"}')::jsonb
where slides::text like '%다음 단계%' or slides::text like '%"presenters"%';

-- 회고 질문 추가: 원래 알던 바이브 코딩과 다른 점
alter table public.reflections add column if not exists vibe_diff text;
