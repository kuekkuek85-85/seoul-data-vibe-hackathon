import { useState } from "react";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useMe } from "@/hooks/useMe";
import type { StageKey } from "@/lib/stages";
import { supabase } from "@/lib/supabase";

/** 교사 연수용 팀: 팀 코드가 '연수'로 시작 (연수01, 연수02 ...) */
export const isTrainingTeam = (code?: string | null) => !!code && code.trim().startsWith("연수");

/** 예시 답안이 있는 단계와, 불러오면 무엇이 바뀌는지 */
const FILLS: Partial<Record<StageKey, string>> = {
  idea: "불편한 점, 문제 후보, 최종 선택",
  data: "데이터 출처, CSV, 그래프, 분석 질문, 인사이트",
  plan: "앱 이름, 사용 장면, 화면, 기능, 확인 기준",
  build_plan: "구현 태스크, 첫 프롬프트",
  build: "버그 카드",
};

/**
 * 연수 팀에게만 보이는 '예시 답안 불러오기'. 데모팀(T99) 기록을 이 팀으로 복사한다.
 * 짧은 교사 연수에서 칸을 직접 다 쓰지 않고도 단계 흐름을 끝까지 체험하게 하려는 것.
 * 발표 단계는 예시를 복사하지 않는다: 앞 단계 예시가 채워져 있으면 '기록으로 발표 자료 만들기'로 바로 만들 수 있다.
 */
export function TrainingExampleButton({ stage }: { stage: StageKey }) {
  const { me } = useMe();
  const [busy, setBusy] = useState(false);
  const what = FILLS[stage];
  if (!what || !isTrainingTeam(me?.team.code)) return null;

  const fill = async () => {
    if (!window.confirm(`예시 답안을 불러올까요?\n${what}이(가) 예시로 바뀌어요. 이미 쓴 내용은 덮어써져요.`)) return;
    setBusy(true);
    const { error } = await supabase.rpc("fill_training_example", { p_stage: stage });
    setBusy(false);
    if (error) return toast.error(`불러오지 못했어요: ${error.message}`);
    toast.success("예시 답안을 불러왔어요. 읽어 보고 고쳐 써도 돼요.");
  };

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50 px-4 py-3">
      <span className="text-sm font-semibold text-amber-900">교사 연수 모드</span>
      <span className="text-sm text-amber-900/80">{what}을(를) 예시로 채워 시간을 아낄 수 있어요.</span>
      <Button size="sm" variant="outline" className="ml-auto border-amber-400 bg-white" disabled={busy} onClick={fill}>
        <Sparkles /> {busy ? "불러오는 중..." : "예시 답안 불러오기"}
      </Button>
    </div>
  );
}
