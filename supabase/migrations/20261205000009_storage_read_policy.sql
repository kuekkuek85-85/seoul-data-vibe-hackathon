-- =============================================================
-- 이미지 버킷(charts, sketches, captures, lecture)에 읽기 정책 추가.
-- 공개 버킷이라 주소로 보는 것은 원래 되지만, Storage에서 파일을 지우려면 그 파일을 읽을 수 있어야 한다.
-- 읽기 정책이 없어서 학생이 그래프·캡처를 지워도 목록만 지워지고 파일은 남았다. (시나리오 테스트에서 확인)
-- 파일 자체는 이미 공개 주소로 보이는 것들이라 새로 드러나는 정보는 없다.
-- =============================================================

create policy "image buckets read" on storage.objects for select to authenticated using (
  bucket_id in ('charts', 'sketches', 'captures', 'lecture')
);
