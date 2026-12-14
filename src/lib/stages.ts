// 하루 흐름 (PRD 3장). 화면 이름, 필수 칸, 자기 점검 목록을 한곳에 둔다.

export type StageKey =
  | "checkin" | "morning_data" | "morning_lovable"
  | "idea" | "data" | "plan" | "build_plan" | "build" | "present" | "wrapup";

export type SelfCheck = string | { q: string; why: string };
export const checkText = (c: SelfCheck) => (typeof c === "string" ? c : c.q);
export const checkWhy = (c: SelfCheck) => (typeof c === "string" ? undefined : c.why);

/** 데이터 점검 4가지. 데이터 단계 '살펴보기' 탭에서 표시하고, 마무리 카드의 자기 점검이 이 진행을 따른다 */
export const DATA_QUALITY = [
  { key: "period", short: "기간", q: "데이터가 언제 기준인지 확인했고, 우리 문제와 같은 시기인가요?", why: "요즘 문제를 10년 전 자료로 말하면 지금과 다를 수 있어요." },
  { key: "blanks", short: "빈칸·이상한 값", q: "빈칸이나 이상한 값을 확인했나요?", why: "빈칸을 0으로 읽거나 잘못 입력된 값이 섞이면 결과가 틀어져요." },
  { key: "units", short: "단위", q: "비교하는 숫자들의 단위가 같나요?", why: "'명'과 '천 명', '원'과 '백만 원'이 섞이면 큰 값이 작아 보이고 그래프가 틀려요." },
  { key: "privacy", short: "개인정보", q: "한 사람을 알아볼 수 있는 정보(이름, 전화번호, 자세한 주소)는 빼고 쓰나요?", why: "만든 앱은 누구나 볼 수 있어서, 들어간 사람에게 피해가 갈 수 있어요." },
];

export type StageDef = {
  key: StageKey;
  no: string; // 화면에 보이는 순서 번호
  name: string;
  output: string;
  /** 직접 쓰기 단계에서 AI 버튼이 열리려면 채워야 하는 칸 */
  required?: string[];
  /** 자기 점검. why가 있으면 질문 아래 작은 글씨로 이유를 보여 준다 */
  selfChecks?: SelfCheck[];
  aiFn?: "ai-feedback" | "data-summary-feedback";
  mentorRequired?: boolean;
};

export const STAGES: StageDef[] = [
  { key: "checkin", no: "0", name: "입장·사전 설문", output: "입장, 참가 코드 확인, 사전 설문" },
  { key: "morning_data", no: "1", name: "오전 세션 1: 데이터 분석", output: "실습 메모" },
  { key: "morning_lovable", no: "2", name: "오전 세션 2: Lovable 사용법", output: "Lovable 초대 수락 확인" },
  {
    key: "idea", no: "3", name: "아이디어 구상", output: "문제 후보, 데이터 질문",
    required: ["inconvenience", "cand1_problem", "cand1_question", "cand1_items", "final_choice", "final_reason"],
    selfChecks: ["문제가 서울에서 실제로 겪는 일인가요?", "데이터로 확인할 수 있는 질문인가요?", "필요한 데이터 항목을 구체적으로 적었나요?"],
    aiFn: "ai-feedback",
  },
  {
    key: "data", no: "4", name: "데이터 탐색·분석", output: "출처 카드, 열 설명, 그래프, 인사이트",
    required: ["analysis_questions", "insight"],
    aiFn: "data-summary-feedback",
  },
  {
    key: "plan", no: "5", name: "기획 및 설계", output: "사용 장면, 화면 스케치, 확인 기준, 데이터 사용 계획",
    required: ["app_name", "one_liner", "scenario_1", "scenario_2", "screens", "features", "data_plan"],
    selfChecks: ["사용 장면에 누가, 언제, 어떤 상황이 다 있나요?", "기능 3개가 문제와 이어지나요?", "데이터가 어느 화면에 쓰이는지 적었나요?", "확인 기준을 3개 이상 적었나요?", "개인정보·출처 표시·공정성을 챙겼나요?"],
    aiFn: "ai-feedback",
    mentorRequired: true,
  },
  {
    key: "build_plan", no: "6", name: "구현 계획", output: "구현 태스크 목록, 첫 프롬프트",
    selfChecks: ["태스크가 한 번에 확인할 만큼 작나요?", "첫 프롬프트에 화면, 데이터, 태스크 순서가 다 들어 있나요?", "태스크 순서대로 만들면 확인 기준을 하나씩 눌러 볼 수 있나요?"],
  },
  {
    key: "build", no: "7", name: "구현 & 디버깅", output: "프롬프트 기록, 화면 캡처, 확인 기준 점검, 버그 카드, 결과 URL",
    selfChecks: ["확인 기준을 모두 직접 눌러 봤나요?", "실패한 것은 버그 카드로 만들었나요?", "최종 결과 URL을 확정했나요?"],
  },
  { key: "present", no: "8", name: "발표 및 공유", output: "발표 자료, 발표, 심사" },
  { key: "wrapup", no: "9", name: "사후 설문·시상", output: "사후 설문, 시상" },
];

/** 기본 단계 이름 (행사별 이름을 지우면 이걸로 돌아간다) */
const DEFAULT_NAMES = Object.fromEntries(STAGES.map((s) => [s.key, s.name])) as Record<StageKey, string>;
const DEFAULT_OUTPUTS = Object.fromEntries(STAGES.map((s) => [s.key, s.output])) as Record<StageKey, string>;

/**
 * 행사마다 단계 이름을 바꾼다 (events.stage_labels). 교사 연수는 "사례 공유" 같은 이름을 쓴다.
 * 한 탭은 한 행사만 보므로 STAGES를 그 자리에서 고쳐 모든 화면이 같은 이름을 쓰게 한다.
 */
export function applyStageLabels(labels: Record<string, string> | null | undefined) {
  for (const s of STAGES) {
    s.name = labels?.[s.key] || DEFAULT_NAMES[s.key];
    // "<단계>__output" 키로 '오늘 남길 것'도 바꿀 수 있다
    s.output = labels?.[`${s.key}__output`] || DEFAULT_OUTPUTS[s.key];
  }
}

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
