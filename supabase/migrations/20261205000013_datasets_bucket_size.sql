-- 데이터 단계 CSV 크기 제한을 5MB에서 50MB로 올린다 (화면 제한 MAX_CSV_MB와 같게).
update storage.buckets set file_size_limit = 52428800 where id = 'datasets';
