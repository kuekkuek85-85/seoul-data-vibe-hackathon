// 하루 흐름 (PRD 3장). 화면 이름, 기본 시간, 필수 칸, 자기 점검 목록을 한곳에 둔다.

export type StageKey =
  | "checkin" | "morning_data" | "morning_lovable" | "lunch"
  | "idea" | "data" | "plan" | "build_plan" | "build" | "debug" | "present" | "wrapup";

export type StageDef = {
  key: StageKey;
  no: string; // 화면에 보이는 순서 번호
  name: string;
  defaultTime: string;
  output: string;
  /** 직접 쓰기 단계에서 AI 버튼이 열리려면 채워야 하는 칸 */
  required?: string[];
  selfChecks?: string[];
  aiFn?: "ai-feedback" | "data-summary-feedback";
  mentorRequired?: boolean;
};

export const STAGES: StageDef[] = [
  { key: "checkin", no: "0", name: "입장·사전 설문", defaultTime: "08:50-09:10", output: "입장, 참가 코드 확인, 사전 설문" },
  { key: "morning_data", no: "1", name: "오전 세션 1: 데이터 분석", defaultTime: "09:10-10:30", output: "실습 메모" },
  { key: "morning_lovable", no: "2", name: "오전 세션 2: Lovable 사용법", defaultTime: "10:40-12:00", output: "Lovable 초대 수락 확인" },
  { key: "lunch", no: "-", name: "점심·팀 전략 회의", defaultTime: "12:00-13:00", output: "팀 역할 정하기" },
  {
    key: "idea", no: "3", name: "아이디어 구상", defaultTime: "13:00-13:20", output: "문제 후보, 데이터 질문",
    required: ["inconvenience", "cand1_problem", "cand1_question", "cand1_items", "final_choice", "final_reason"],
    selfChecks: ["문제가 서울에서 실제로 겪는 일인가요?", "데이터로 확인할 수 있는 질문인가요?", "필요한 데이터 항목을 구체적으로 적었나요?"],
    aiFn: "ai-feedback",
  },
  {
    key: "data", no: "4", name: "데이터 탐색·분석", defaultTime: "13:20-14:00", output: "출처 카드, 열 설명, 그래프, 인사이트",
    required: ["analysis_questions", "insight"],
    selfChecks: ["기간이 내 문제에 맞나요?", "빈칸이나 이상한 값을 확인했나요?", "단위가 섞여 있지 않나요?", "개인정보가 들어 있지 않나요?"],
    aiFn: "data-summary-feedback",
  },
  {
    key: "plan", no: "5", name: "기획 및 설계", defaultTime: "14:00-14:30", output: "유저 시나리오, 화면 스케치, 확인 기준, 데이터 활용 계획",
    required: ["app_name", "one_liner", "scenario_1", "scenario_2", "screens", "features", "data_plan"],
    selfChecks: ["시나리오에 누가, 언제, 어떤 상황이 다 있나요?", "기능 3개가 문제와 이어지나요?", "데이터가 어느 화면에 쓰이는지 적었나요?", "확인 기준을 3개 이상 적었나요?", "개인정보·출처 표시·공정성을 챙겼나요?"],
    aiFn: "ai-feedback",
    mentorRequired: true,
  },
  {
    key: "build_plan", no: "6", name: "구현 계획", defaultTime: "14:30-14:45", output: "구현 태스크 목록, 첫 프롬프트",
    selfChecks: ["태스크가 한 번에 확인할 만큼 작나요?", "첫 프롬프트에 화면과 데이터가 들어 있나요?", "팀 역할을 정했나요?"],
  },
  { key: "build", no: "7", name: "구현(Lovable)", defaultTime: "14:45-15:40", output: "프롬프트 기록, 결과 URL" },
  {
    key: "debug", no: "8", name: "디버깅", defaultTime: "15:40-16:00", output: "버그 카드, 확인 기준 체크",
    selfChecks: ["확인 기준을 모두 직접 눌러 봤나요?", "실패한 것은 버그 카드로 만들었나요?", "최종 결과 URL을 확정했나요?"],
  },
  { key: "present", no: "9", name: "발표 및 공유", defaultTime: "16:00-17:30", output: "발표 자료, 발표, 심사" },
  { key: "wrapup", no: "10", name: "사후 설문·시상", defaultTime: "17:30-18:00", output: "사후 설문, 시상" },
];

export const STAGE_MAP = Object.fromEntries(STAGES.map((s) => [s.key, s])) as Record<StageKey, StageDef>;

export const stageName = (k?: string | null) => (k && STAGE_MAP[k as StageKey]?.name) || k || "-";

export const HELP_CATEGORIES = [
  { key: "data", label: "데이터" },
  { key: "plan", label: "기획" },
  { key: "lovable", label: "Lovable" },
  { key: "bug", label: "버그" },
  { key: "etc", label: "기타" },
] as const;

export const helpLabel = (k: string) => HELP_CATEGORIES.find((c) => c.key === k)?.label ?? k;

export const DATA_SITES = [
  { name: "서울 열린데이터광장", url: "https://data.seoul.go.kr" },
  { name: "공공데이터포털", url: "https://www.data.go.kr" },
  { name: "KOSIS", url: "https://kosis.kr" },
  { name: "Kaggle", url: "https://www.kaggle.com/datasets" },
  { name: "기타", url: "" },
];
