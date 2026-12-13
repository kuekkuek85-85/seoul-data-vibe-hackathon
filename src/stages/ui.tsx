import type { ReactNode } from "react";
import { ChevronRight, Lightbulb, type LucideIcon } from "lucide-react";
import { GateMark, WaveBand } from "@/components/brand";
import { TrainingExampleButton } from "@/components/TrainingExample";
import { STAGE_MAP, type StageKey } from "@/lib/stages";
import { cn } from "@/lib/utils";

/** 단계 머리: 동대문 블루 띠 + 단계 번호 + 오늘 남길 것(칩) */
export function StageHeader({ stage, children }: { stage: StageKey; children?: ReactNode }) {
  const d = STAGE_MAP[stage];
  const outputs = d.output.split(",").map((s) => s.trim()).filter(Boolean);
  return (
    <div className="mb-6 space-y-3">
      <div className="fx-shine relative overflow-hidden rounded-2xl bg-gradient-to-br from-dm-900 via-dm-800 to-dm-600 px-6 py-5 text-white shadow-sm">
        <GateMark className="fx-float pointer-events-none absolute -right-2 top-1 h-32 w-44 text-white/10" />
        <WaveBand className="fx-wave pointer-events-none absolute bottom-0 left-0 h-8 w-full text-dm-200" />
        <div className="relative">
          <span className="inline-block rounded-full bg-white/15 px-3 py-0.5 text-sm font-bold">{d.no !== "-" ? `${d.no}단계` : "쉬는 시간"}</span>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight">{d.name}</h1>
          <div className="fx-pop mt-3 flex flex-wrap items-center gap-2 pb-2">
            <span className="text-sm font-semibold text-dm-200">오늘 남길 것</span>
            {outputs.map((o) => (
              <span key={o} className="rounded-full bg-white px-3 py-0.5 text-sm font-semibold text-dm-800">
                {o}
              </span>
            ))}
          </div>
        </div>
      </div>
      <TrainingExampleButton stage={stage} />
      {children}
    </div>
  );
}

export function Section({ title, desc, icon: Icon, children }: { title: string; desc?: ReactNode; icon?: LucideIcon; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-bold text-dm-900">
          {Icon && (
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-dm-100 text-dm-700">
              <Icon className="h-5 w-5" />
            </span>
          )}
          {title}
        </h2>
        {desc && <p className="mt-1 text-muted-foreground">{desc}</p>}
      </div>
      {children}
    </section>
  );
}

/** 한 줄 안내. 길게 쓰지 말고 한 문장으로 */
export function Tip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start gap-2 rounded-xl border-l-4 border-dm-500 bg-dm-50 px-4 py-2.5 text-dm-900", className)}>
      <Lightbulb className="fx-wiggle mt-0.5 h-5 w-5 shrink-0 text-dm-600" />
      <div>{children}</div>
    </div>
  );
}

/** 순서 그림: ① → ② → ③. 글 대신 단계로 보여 줄 때 */
export function Flow({ steps, className }: { steps: { icon?: LucideIcon; title: string; desc?: string }[]; className?: string }) {
  return (
    <ol className={cn("fx-stagger flex flex-wrap items-stretch gap-2", className)}>
      {steps.map((s, i) => {
        const Icon = s.icon;
        return (
          <li key={s.title} className="flex items-center gap-2">
            <div className="fx-lift flex h-full min-w-[9rem] items-start gap-2 rounded-xl border border-dm-200 bg-white px-3 py-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-dm-700 text-sm font-bold text-white">
                {Icon ? <Icon className="h-4 w-4" /> : i + 1}
              </span>
              <div className="leading-snug">
                <div className="font-bold text-dm-900">{s.title}</div>
                {s.desc && <div className="text-sm text-muted-foreground">{s.desc}</div>}
              </div>
            </div>
            {i < steps.length - 1 && <ChevronRight className="h-5 w-5 shrink-0 text-dm-300" />}
          </li>
        );
      })}
    </ol>
  );
}
