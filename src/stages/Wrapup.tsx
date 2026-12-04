import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AwardsReveal } from "@/components/AwardsReveal";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMe } from "@/hooks/useMe";
import { supabase } from "@/lib/supabase";
import { SurveyBlock } from "./Checkin";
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
      {QS.map((q) => (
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
  return (
    <div className="space-y-6">
      <StageHeader stage="wrapup" />
      <Section title="사후 설문">
        <SurveyBlock kind="post" />
      </Section>
      <Section title="회고" desc="직접 써요. 연구에는 이름 대신 참가 코드로만 쓰여요.">
        <Reflection />
      </Section>
      <Section title="시상">
        <AwardsReveal />
      </Section>
    </div>
  );
}
