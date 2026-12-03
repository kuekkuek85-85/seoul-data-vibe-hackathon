# dd-data-hackathon

2026학년도 2학기 동대문구 데이터 기반 바이브 코딩 해커톤 운영 플랫폼 (2026-12-05, 장평중 미래관 2층 이룸)

Vite + React 18 + TypeScript + Tailwind + shadcn/ui + Supabase. Lovable에서 이 레포를 그대로 불러와 이어서 작업할 수 있는 구조예요.

## 화면

| 주소 | 누가 | 들어오는 방법 |
|---|---|---|
| `/` | 학생 | 학교 + 학번 + 이름 (명단과 일치해야 입장) |
| `/admin` | 교사 대시보드 (진행하는 선생님들이 계정 하나를 같이 씀) | 운영진 PIN |
| `/judge?code=...` | 심사 (링크는 지도교사에게만 공유) | 링크 코드 + 심사위원 이름 선택 |
| `/screen` | 프로젝터 | 누구나 (현재 단계, 큰 타이머, 발표, 시상) |

- 심사 링크는 교사 대시보드 > 설정에서 복사해요. 심사 점수는 대시보드 > 심사·시상 > 점수 입력에서 직접 넣어도 돼요.
- 멘토는 플랫폼에 들어오지 않고 돌아다니며 피드백해요. 학생 팀이 기획 단계에서 들은 멘토 피드백을 직접 기록해요(`reviews.reviewer_type = 'mentor'`).
- 학생 도움 요청은 교사 대시보드 > 도움 요청에서 봐요.

## 처음 설정하기

1. Supabase 프로젝트를 만들고 **Authentication > Sign In / Providers > Anonymous sign-ins** 를 켜요.
2. 마이그레이션 적용 (Supabase CLI):
   ```
   npx supabase login
   npx supabase link --project-ref <프로젝트 ref>
   npx supabase db push --remote
   ```
   CLI가 없으면 `supabase/migrations/*.sql` 3개를 순서대로 SQL Editor에 붙여 넣어도 돼요.
3. Edge Function 비밀값과 배포:
   ```
   npx supabase secrets set GEMINI_API_KEY=<유료 등급 키 권장> GEMINI_MODEL=gemini-3.5-flash-lite
   npx supabase functions deploy join staff-login admin ai-feedback data-summary-feedback task-breakdown slides-gen
   ```
4. `.env.example`을 `.env`로 복사하고 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`를 채워요. 프런트에는 이 두 값만 둬요.
5. `npm install` → `npm run dev` (http://localhost:8080)
6. `/admin`에서 PIN `2026`으로 들어가 **설정 > PIN 바꾸기**, **명단·팀 > 명단 CSV 올리기** (형식은 `supabase/roster_example.csv`).

## 구조

```
src/
  pages/            Student(학생 셸), admin/*(대시보드 탭), Judge, Screen
  stages/           학생 단계 화면 (Checkin, Morning, Idea, Data, Plan, BuildPlan, Build, Debug, Present, Wrapup)
  components/       AutoField(칸 단위 자동 저장), WriteFirst(먼저 쓰고 그다음 AI), SlideView, Timer, HelpButton ...
  hooks/            useEvent(단계·타이머 동기화), useMe, useEntries(Realtime+Presence), useTeamTable, useStaff
  lib/              stages.ts(단계 정의·필수 칸·자기 점검), csv.ts(인코딩 판별), scoring.ts(순위·시상 집계)
supabase/
  migrations/       스키마, RLS·RPC·Storage·Realtime, 기본 데이터
  functions/        join, staff-login, admin, ai-feedback, data-summary-feedback, task-breakdown, slides-gen
```

## 설계 메모 (PRD와 다르게 정한 것 포함)

- **운영진·멘토·심사 권한**: 모두 익명 로그인 후 `staff-login` Edge Function이 PIN·코드를 확인하고 `app_metadata.role`을 넣어요. 그래서 대시보드는 RLS(`is_admin()`, `is_staff()`)와 Realtime을 그대로 써요. PIN·코드 검증은 여전히 Edge Function에서만 해요. (PRD 9-1의 "멘토·심사 쓰기는 Edge Function으로만"을 이 방식으로 바꿨어요.)
- **PIN·코드 보관**: `events`가 아니라 `event_secrets` 테이블에 따로 둬요. 클라이언트 정책이 없어서 누구도 읽을 수 없어요.
- **초안/수정본**: `save_entry` RPC가 AI 피드백 전까지는 draft를 같이 바꾸고, AI 함수가 호출되는 순간 그 단계의 draft를 잠가요. 이후 고친 글은 current에만 남아요.
- **동시 편집**: 칸 단위 저장(마지막 저장이 남음) + Supabase Presence로 "○○ 쓰는 중" 표시.
- **AI에 보내는 개인정보**: 팀원 이름·학번·전화번호·학교명을 명단 값 그대로 찾아 지워요(숫자 정규식은 데이터 숫자까지 지워서 쓰지 않음). 발표자 이름은 서버가 마지막에 채워요.
- **참가자 개인정보**: `participants` 원본은 운영진과 본인만. 팀원·심사용은 `participants_public` 뷰(전화번호·학번 없음).
- **시상 공개**: `awards.order`가 `events.awards_revealed`보다 작은 것만 RLS로 보여요. 하위 상부터 공개.
- `stage_durations`의 단위는 분, `present_seconds`는 초.

## 리허설 체크리스트

- 학생 2명이 같은 팀으로 다른 기기에서 입장해 같은 칸을 동시에 고쳐 보기
- EUC-KR CSV, UTF-8 CSV 둘 다 올려 보기
- AI 스위치 끄고 켜기, 호출 제한 초과 안내 확인
- 발표를 시작하면 학생 화면이 따라오는지, 심사 링크로 채점한 점수가 시상 집계에 들어가는지 확인
- 내보내기 CSV를 엑셀로 열어 한글 확인

## 아직 정하지 않은 것 (PRD 13장)

오후 단계 열기 방식(기본: 하나씩), 멘토 배정, 상 이름과 수, 템플릿 선택권(기본: 운영진 지정 1종), 연구 동의 위치(`participants.research_consent` 칼럼과 내보내기 필터만 준비, 화면은 없음), 갤러리 공개, 오전 수업 자료, 교사 사전 체험 일정.
