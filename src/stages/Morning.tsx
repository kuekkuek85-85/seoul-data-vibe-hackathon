import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { LectureSlide } from "@/components/LectureSlide";
import { useEvent } from "@/hooks/useEvent";
import { useMe } from "@/hooks/useMe";
import { supabase } from "@/lib/supabase";
import { Section, StageHeader } from "./ui";

/** 운영진 화면과 같은 장의 수업 슬라이드를 따라 보여 준다 */
function LectureFollow() {
  const { event } = useEvent();
  const slides = (event?.lecture_slides ?? []) as string[];
  if (!slides.length) {
    return <div className="rounded-lg bg-muted p-10 text-center text-xl font-semibold">선생님 화면을 봐 주세요</div>;
  }
  const idx = Math.min(event?.lecture_index ?? 0, slides.length - 1);
  return (
    <div className="space-y-2">
      <LectureSlide src={slides[idx]} alt={`수업 자료 ${idx + 1}`} />
      <div className="text-right text-sm text-muted-foreground tabular">
        {idx + 1} / {slides.length}
      </div>
    </div>
  );
}

/** 개인 실습 메모 (선택) */
function MyNote({ stage }: { stage: string }) {
  const { me } = useMe();
  const [note, setNote] = useState("");
  useEffect(() => {
    if (!me) return;
    supabase
      .from("morning_notes")
      .select("note")
      .eq("participant_id", me.participant.id)
      .eq("stage", stage)
      .maybeSingle()
      .then(({ data }) => setNote(data?.note ?? ""));
  }, [me, stage]);
  const save = async () => {
    if (!me) return;
    await supabase.from("morning_notes").upsert({ participant_id: me.participant.id, stage, note }, { onConflict: "participant_id,stage" });
  };
  return <Textarea rows={5} value={note} onChange={(e) => setNote(e.target.value)} onBlur={save} placeholder="실습하면서 알게 된 것을 적어 두세요 (선택)" />;
}

export function MorningData() {
  return (
    <div className="space-y-6">
      <StageHeader stage="morning_data" />
      <LectureFollow />
      <Section title="실습 메모">
        <MyNote stage="morning_data" />
      </Section>
    </div>
  );
}

export function MorningLovable() {
  const { me, reload } = useMe();
  const accepted = me?.participant.lovable_invite_accepted;
  return (
    <div className="space-y-6">
      <StageHeader stage="morning_lovable" />
      <LectureFollow />
      <Section title="Lovable 초대 확인" desc="메일함에서 Lovable 초대 메일을 찾아 수락해 주세요.">
        <Button
          size="lg"
          variant={accepted ? "outline" : "accent"}
          onClick={async () => {
            await supabase.rpc("set_lovable_accepted", { p_value: !accepted });
            await reload();
            if (!accepted) toast.success("좋아요, 확인했어요.");
          }}
        >
          {accepted ? "수락했어요 (다시 누르면 취소)" : "Lovable 초대 메일 수락했어요"}
        </Button>
      </Section>
      <Section title="실습 메모">
        <MyNote stage="morning_lovable" />
      </Section>
    </div>
  );
}
