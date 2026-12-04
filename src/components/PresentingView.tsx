import { useEffect, useState } from "react";
import { fmtClock, useEvent, useRemaining } from "@/hooks/useEvent";
import { useTeamSlides } from "@/hooks/useSlides";
import { supabase } from "@/lib/supabase";
import { SlideView } from "./SlideView";
import { cn } from "@/lib/utils";

export const QNA_SECONDS = 60;

/** 운영진이 "발표 시작"을 누르면 모든 화면이 같은 팀, 같은 장을 보여 준다 */
export function PresentingView({ big = false }: { big?: boolean }) {
  const { event } = useEvent();
  const { slides, template } = useTeamSlides(event?.presenting_team_id, event?.id);
  const [teamName, setTeamName] = useState("");
  const endsAt = event?.presenting_started_at
    ? new Date(new Date(event.presenting_started_at).getTime() + (event.present_seconds ?? 240) * 1000).toISOString()
    : null;
  const qnaEndsAt = endsAt ? new Date(new Date(endsAt).getTime() + QNA_SECONDS * 1000).toISOString() : null;
  const talkLeft = useRemaining(endsAt);
  const qnaLeft = useRemaining(qnaEndsAt);
  const inQna = talkLeft === 0 && (qnaLeft ?? 0) > 0;
  const left = inQna ? qnaLeft : talkLeft;
  const phase = talkLeft == null ? "" : talkLeft > 0 ? "발표" : inQna ? "질의응답" : "시간 끝";

  useEffect(() => {
    if (!event?.presenting_team_id) return;
    supabase
      .from("teams")
      .select("code, name")
      .eq("id", event.presenting_team_id)
      .single()
      .then(({ data }) => setTeamName(data ? `${data.code} ${data.name}` : ""));
  }, [event?.presenting_team_id]);

  if (!event?.presenting_team_id) return null;
  return (
    <div className="space-y-3">
      <div className={cn("flex items-center justify-between", big ? "text-white" : "")}>
        <div className={cn("font-bold", big ? "text-3xl" : "text-xl")}>지금 발표: {teamName}</div>
        <div className={cn("flex items-baseline gap-3 tabular font-black", big ? "text-5xl" : "text-2xl", !inQna && left != null && left <= 30 ? "text-red-500" : "", inQna && "text-amber-500")}>
          {phase && <span className={big ? "text-2xl" : "text-base"}>{phase}</span>}
          {fmtClock(left)}
          {!inQna && left != null && left <= 30 && left > 0 && <span className="text-base">30초 남았어요</span>}
        </div>
      </div>
      {template && slides ? (
        <SlideView template={template} index={event.presenting_slide_index ?? 0} slots={slides.slots} />
      ) : (
        <div className="flex aspect-video items-center justify-center rounded-lg bg-slate-900 text-2xl text-slate-300">발표 자료를 준비하고 있어요</div>
      )}
    </div>
  );
}
