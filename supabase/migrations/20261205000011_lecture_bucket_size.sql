-- 수업 자료에 PPT/PPTX를 그대로 올릴 수 있게 lecture 버킷 크기 제한을 50MB로 올린다.
-- (PDF는 브라우저에서 장마다 JPEG로 바꿔 올리므로 장당 크기는 작다)
update storage.buckets set file_size_limit = 52428800 where id = 'lecture';
