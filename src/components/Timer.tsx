import { motion, useReducedMotion } from "framer-motion";
import { fmtClock, useRemaining } from "@/hooks/useEvent";
import type { EventRow } from "@/lib/types";
import { cn } from "@/lib/utils";

/** 남은 시간 링. 1분 남으면 색이 바뀌고 맥박처럼 커졌다 작아진다. */
export function TimerRing({ event, size = 64, total }: { event: EventRow | null; size?: number; total?: number }) {
  const left = useRemaining(event?.timer_ends_at, event?.timer_paused_remaining);
  const reduce = useReducedMotion() || event?.motion_enabled === false;
  const totalSec = total ?? (event ? (event.stage_durations[event.current_stage] ?? 20) * 60 : 1);
  const ratio = left == null ? 1 : Math.max(0, Math.min(1, left / totalSec));
  const urgent = left != null && left <= 60;
  const r = size / 2 - 5;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex items-center gap-3">
      <motion.svg
        width={size}
        height={size}
        animate={urgent && !reduce && left! > 0 ? { scale: [1, 1.08, 1] } : { scale: 1 }}
        transition={urgent ? { duration: 1, repeat: Infinity } : undefined}
        aria-hidden
      >
        <circle cx={size / 2} cy={size / 2} r={r} stroke="hsl(var(--muted))" strokeWidth={6} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={urgent ? "hsl(var(--destructive))" : "hsl(var(--primary))"}
          strokeWidth={6}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - ratio)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dashoffset 0.5s linear" }}
        />
      </motion.svg>
      <div className={cn("tabular text-3xl font-extrabold", urgent ? "text-destructive" : "text-foreground")}>
        {fmtClock(left)}
        {event?.timer_paused_remaining != null && <span className="ml-2 text-sm font-semibold text-muted-foreground">멈춤</span>}
      </div>
    </div>
  );
}

/** 프로젝터용 큰 타이머 */
export function BigTimer({ event }: { event: EventRow | null }) {
  const left = useRemaining(event?.timer_ends_at, event?.timer_paused_remaining);
  const urgent = left != null && left <= 60;
  return (
    <div className={cn("tabular text-[10rem] font-black leading-none", urgent ? "text-red-400" : "text-white")}>
      {fmtClock(left)}
    </div>
  );
}
