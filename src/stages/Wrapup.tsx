import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AwardsReveal } from "@/components/AwardsReveal";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useEvent } from "@/hooks/useEvent";
import { useMe } from "@/hooks/useMe";
import { supabase } from "@/lib/supabase";
import { SurveyBlock } from "./Checkin";
import { TRAINING_POST_TASK, TRAINING_REFLECTION_LABELS } from "@/lib/training";
import { Section, StageHeader } from "./ui";

const QS = [
  { key: "learned", label: "데이터에서 알게 된 것" },
  { key: "ai_doubt", label: "AI 결과를 그대로 믿으면 안 됐던 순간" },
  { key: "vibe_diff", label: "원래 내가 알고 있던 바이브 코딩 방식과 다른 점" },
  { key: "next", label: "다음에 더 해 보고 싶은 것" },
] as const;

/** 회고 4문항 (개인별) */
function Reflection() {
  const { me } = useMe();
  const { event } = useEvent();
  const qs = QS.map((q) => ({ ...q, label: event?.is_training ? TRAINING_REFLECTION_LABELS[q.key] ?? q.label : q.label }));
  const [v, setV] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!me) return;
    supabase
      .from("reflections")
      .select("learned, ai_doubt, vibe_diff, next")
      .eq("participant_id", me.participant.id)
      .maybeSingle()
      .then(({ data }) => data && setV(data as Record<string, string>));
  }, [me]);
  const save = async () => {
    if (!me) return;
    const { error } = await supabase.from("reflections").upsert({ participant_id: me.participant.id, ...v }, { onConflict: "participant_id" });
    if (error) toast.error("저장 못 했어요.");
    else toast.success("저장했어요. 오늘 정말 수고했어요.");
  };
  return (
    <div className="space-y-3">
      {qs.map((q) => (
        <div key={q.key} className="space-y-1">
          <Label>{q.label}</Label>
          <Textarea rows={3} value={v[q.key] ?? ""} onChange={(e) => setV({ ...v, [q.key]: e.target.value })} />
        </div>
      ))}
      <Button onClick={save}>회고 저장</Button>
    </div>
  );
}

export function Wrapup() {
  const { event } = useEvent();
  if (event?.is_training)
    return (
      <div className="space-y-6">
        <StageHeader stage="wrapup" />
        <Section title="적용 계획과 회고" desc="개인별로 써요 · 사후 과제로 다듬어요">
          <Reflection />
        </Section>
        <Section title="사후 과제">
          <ul className="list-disc space-y-1 pl-5">{TRAINING_POST_TASK.map((t) => <li key={t}>{t}</li>)}</ul>
        </Section>
        <Section title="시상 화면 미리 보기">
          <AwardsReveal />
        </Section>
      </div>
    );
  return (
    <div className="space-y-6">
      <StageHeader stage="wrapup" />
      <Section title="사후 설문">
        <SurveyBlock kind="post" />
      </Section>
      <Section title="회고" desc="직접 써요 · 연구엔 참가 코드로만 쓰여요">
        <Reflection />
      </Section>
      <Section title="시상">
        <AwardsReveal />
      </Section>
    </div>
  );
}
