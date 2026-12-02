import type { StageKey } from "@/lib/stages";
import { Checkin } from "./Checkin";
import { Lunch, MorningData, MorningLovable } from "./Morning";
import { Idea } from "./Idea";
import { Data } from "./Data";
import { Plan } from "./Plan";
import { BuildPlan } from "./BuildPlan";
import { Build } from "./Build";
import { Debug } from "./Debug";
import { Present } from "./Present";
import { Wrapup } from "./Wrapup";

const MAP: Record<StageKey, () => JSX.Element | null> = {
  checkin: Checkin,
  morning_data: MorningData,
  morning_lovable: MorningLovable,
  lunch: Lunch,
  idea: Idea,
  data: Data,
  plan: Plan,
  build_plan: BuildPlan,
  build: Build,
  debug: Debug,
  present: Present,
  wrapup: Wrapup,
};

export function StageBody({ stage }: { stage: StageKey }) {
  const C = MAP[stage];
  return C ? <C /> : null;
}
