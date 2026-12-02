import type { ReactNode } from "react";
import { STAGE_MAP, type StageKey } from "@/lib/stages";

export function StageHeader({ stage, children }: { stage: StageKey; children?: ReactNode }) {
  const d = STAGE_MAP[stage];
  return (
    <div className="mb-6">
      <div className="text-sm font-semibold text-primary">
        {d.no !== "-" ? `${d.no}단계` : "쉬는 시간"} · {d.defaultTime}
      </div>
      <h1 className="text-3xl font-extrabold">{d.name}</h1>
      <p className="mt-1 text-muted-foreground">오늘 남길 것: {d.output}</p>
      {children}
    </div>
  );
}

export function Section({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-lg border bg-card p-5">
      <div>
        <h2 className="text-xl font-bold">{title}</h2>
        {desc && <p className="text-sm text-muted-foreground">{desc}</p>}
      </div>
      {children}
    </section>
  );
}
