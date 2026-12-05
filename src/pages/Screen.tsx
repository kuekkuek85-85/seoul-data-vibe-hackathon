import { AwardsReveal } from "@/components/AwardsReveal";
import { PresentingView } from "@/components/PresentingView";
import { StageTransition } from "@/components/StageTransition";
import { useMotionClass } from "@/components/Motion";
import { GateMark, WaveBand } from "@/components/brand";
import { useEvent } from "@/hooks/useEvent";
import { STAGE_MAP, type StageKey } from "@/lib/stages";

/** 관람(프로젝터) 화면: 현재 단계, 발표 슬라이드, 시상 연출 */
export default function ScreenPage() {
  const { event, error } = useEvent();
  useMotionClass(event?.motion_enabled);
  if (error) return <div className="p-10 text-2xl">{error}</div>;
  if (!event) return <div className="min-h-screen bg-slate-950" />;
  const def = STAGE_MAP[event.current_stage as StageKey];

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-slate-950 p-10 text-white">
      <GateMark className="fx-float pointer-events-none absolute bottom-6 right-10 h-40 w-56 text-white/[0.05]" />
      <WaveBand className="fx-wave pointer-events-none absolute bottom-0 left-0 h-14 w-full text-sky-400" />
      <StageTransition stage={event.current_stage} enabled={event.motion_enabled} />
      <div className="text-2xl text-slate-400">{event.name}</div>
      {event.current_stage === "present" && event.presenting_team_id ? (
        <div className="mx-auto mt-6 w-full max-w-[1600px]">
          <PresentingView big />
        </div>
      ) : event.current_stage === "wrapup" && (event.awards_revealed ?? 0) > 0 ? (
        <div className="relative mt-10 flex-1">
          <div className="award-ambient pointer-events-none fixed inset-0 overflow-hidden opacity-40" aria-hidden="true">
            <div className="award-beams" />
          </div>
          <div className="award-gold-text relative mb-8 text-center text-5xl font-black">시상</div>
          <AwardsReveal big />
        </div>
      ) : (
        <div key={event.current_stage} className="fx-stagger relative flex flex-1 flex-col items-center justify-center gap-6 text-center">
          <div className="text-4xl font-semibold text-sky-300">{def?.no && def.no !== "-" ? `${def.no}단계` : ""}</div>
          <div className="text-7xl font-black">{def?.name ?? event.current_stage}</div>
          <div className="text-3xl text-slate-300">오늘 남길 것: {def?.output}</div>
        </div>
      )}
    </div>
  );
}
