-- 발표 자료에 '역할 분담' 장을 넣는다 (심사 5영역 '팀워크 및 주도성' 근거). '배운 점' 장 앞에 들어간다.
update public.slide_templates t
set slides = (
  select jsonb_agg(e order by o)
  from (
    select s as e, (i * 2)::int as o from jsonb_array_elements(t.slides) with ordinality as x(s, i)
    union all
    select '{"key":"team","layout":"image_text","title":"역할 분담","slots":[{"key":"roles","kind":"list","label":"누가 무엇을 맡았나요 (1인 참가는 작업 계획)","max":5}]}'::jsonb,
      (coalesce((select i from jsonb_array_elements(t.slides) with ordinality as y(s, i) where s->>'key' = 'next'), jsonb_array_length(t.slides) + 1) * 2 - 1)::int
  ) z
)
where not exists (select 1 from jsonb_array_elements(t.slides) s where s->>'key' = 'team');
