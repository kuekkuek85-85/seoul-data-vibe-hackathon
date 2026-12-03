-- 발표 템플릿 슬롯 이름을 화면 문구와 맞춘다 (번역투 줄이기)
--   유저 시나리오 -> 사용 장면, 핵심 기능 3개 -> 꼭 필요한 기능 3개
update public.slide_templates
set slides = replace(replace(slides::text, '"유저 시나리오"', '"사용 장면"'), '"핵심 기능 3개"', '"꼭 필요한 기능 3개"')::jsonb
where slides::text like '%유저 시나리오%' or slides::text like '%핵심 기능 3개%';
