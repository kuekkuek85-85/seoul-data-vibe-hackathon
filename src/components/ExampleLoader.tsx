import { useState } from "react";
import { Download, FileDown, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useEntries } from "@/hooks/useEntries";
import { useEvent } from "@/hooks/useEvent";
import { useMe } from "@/hooks/useMe";
import { supabase } from "@/lib/supabase";
import { EXAMPLE_CHECKS, EXAMPLE_ENTRIES, EXAMPLE_SOURCE, EXAMPLE_TASKS, SAMPLE_CSV_URL } from "@/lib/training";

const NOTE: Partial<Record<string, string>> = {
  idea: "예시를 불러온 뒤 우리 학교 이야기로 한두 줄 고쳐 봐요.",
  data: "출처 카드와 분석 질문만 채워요. CSV는 아래에서 받아 '2. 살펴보기'에 올리고, 숫자 확인과 인사이트는 직접 써요.",
  plan: "기획서 예시와 확인 기준 3개를 채워요. 스케치는 건너뛰어도 돼요.",
  build_plan: "구현 태스크 3개를 넣어요. 그다음 '기획서로 첫 프롬프트 조립하기'를 직접 눌러 봐요.",
};

/** 교사 연수 전용: 빈 칸에만 예시 답안을 채운다 (쓴 글은 건드리지 않음) */
export function ExampleLoader({ stage }: { stage: string }) {
  const { event } = useEvent();
  const { me } = useMe();
  const { value, save, loaded } = useEntries();
  const [busy, setBusy] = useState(false);
  if (!event?.is_training || !me || !NOTE[stage]) return null;
  const teamId = me.team.id;

  const load = async () => {
    // 저장된 글을 다 불러오기 전에는 모든 칸이 빈 것처럼 보여서, 쓴 글을 덮을 수 있다
    if (!loaded) return;
    setBusy(true);
    let filled = 0;
    let inserted = false;
    try {
      for (const [k, v] of Object.entries(EXAMPLE_ENTRIES[stage] ?? {})) {
        if (value(k).trim()) continue;
        await save(k, v);
        filled++;
      }
      if (stage === "data") {
        const { count } = await supabase.from("data_sources").select("id", { count: "exact", head: true }).eq("team_id", teamId);
        if (!count) {
          await supabase.from("data_sources").insert({ team_id: teamId, ...EXAMPLE_SOURCE });
          inserted = true;
        }
      }
      if (stage === "plan") {
        const { data } = await supabase.from("acceptance_checks").select("text").eq("team_id", teamId);
        if (!(data ?? []).some((r) => (r.text ?? "").trim())) {
          await supabase.from("acceptance_checks").delete().eq("team_id", teamId);
          await supabase.from("acceptance_checks").insert(EXAMPLE_CHECKS.map((text, order) => ({ team_id: teamId, order, text })));
          inserted = true;
        }
      }
      if (stage === "build_plan") {
        const { count } = await supabase.from("tasks").select("id", { count: "exact", head: true }).eq("team_id", teamId);
        if (!count) {
          await supabase.from("tasks").insert(EXAMPLE_TASKS.map((t, order) => ({ team_id: teamId, order, ...t })));
          inserted = true;
        }
      }
      if (!filled && !inserted) toast("이미 다 채워져 있어요. 쓴 글은 그대로 둬요.");
      else {
        toast.success("빈 칸에 예시를 채웠어요.");
        // 표(출처 카드, 확인 기준, 태스크)는 화면을 새로 불러와야 보여요
        if (inserted) setTimeout(() => location.reload(), 700);
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50 p-4">
      <Sparkles className="h-6 w-6 shrink-0 text-amber-600" />
      <div className="min-w-0 flex-1 text-sm">
        <div className="font-bold text-amber-900">연수용 예시 답안</div>
        <div className="text-amber-900/80">{NOTE[stage]}</div>
      </div>
      {stage === "data" && (
        <Button asChild variant="outline">
          <a href={SAMPLE_CSV_URL} download="연수용_가상데이터_따릉이_자치구.csv">
            <FileDown /> 연수용 CSV 받기
          </a>
        </Button>
      )}
      <Button onClick={load} disabled={busy || !loaded}>
        <Download /> {!loaded ? "불러오는 중..." : busy ? "채우는 중..." : "예시 불러오기"}
      </Button>
    </div>
  );
}
