import { supabase } from "@/lib/supabase";

/**
 * 운영진·심사 화면(전체 보기)이 지금 행사 것만 보게 한다.
 * RLS는 운영진에게 모든 행사를 보여 주므로, 해커톤과 교사 연수가 한 DB에 있을 때
 * 연수 대시보드에 해커톤 학생이 섞여 보이지 않도록 여기서 거른다.
 */
let scopeEventId: string | null = null;
export const setScopeEvent = (id: string | null) => {
  scopeEventId = id;
};
export const getScopeEvent = () => scopeEventId;

/** event_id 칼럼이 있는 표 */
const EVENT_TABLES = new Set(["teams", "participants", "schools", "rubric_items", "awards", "slide_templates", "staff_members", "staff_attendance"]);
/** participant_id로만 행사를 알 수 있는 표 */
const PARTICIPANT_TABLES = new Set(["attendance", "reflections", "morning_notes"]);

export async function eventTeamIds(eventId: string): Promise<string[]> {
  const { data } = await supabase.from("teams").select("id").eq("event_id", eventId);
  return (data ?? []).map((r) => r.id as string);
}

export async function eventParticipantIds(eventId: string): Promise<string[]> {
  const { data } = await supabase.from("participants").select("id").eq("event_id", eventId);
  return (data ?? []).map((r) => r.id as string);
}

export type ScopeFilter = { col: string; eq?: string; in?: string[] } | null;

/**
 * 전체 보기 쿼리에 붙일 행사 조건. 행사를 아직 모르면 null.
 * 나머지 팀 단위 표는 team_id로 거른다.
 * (쿼리 빌더는 await하면 바로 실행되므로, 조건만 비동기로 구하고 붙이는 건 withScope로 한다)
 */
export async function scopeFilter(table: string): Promise<ScopeFilter> {
  const ev = scopeEventId;
  if (!ev) return null;
  if (EVENT_TABLES.has(table)) return { col: "event_id", eq: ev };
  if (PARTICIPANT_TABLES.has(table)) return { col: "participant_id", in: await eventParticipantIds(ev) };
  return { col: "team_id", in: await eventTeamIds(ev) };
}

type Filterable<Q> = { eq: (c: string, v: string) => Q; in: (c: string, v: string[]) => Q };
export function withScope<Q extends Filterable<Q>>(q: Q, f: ScopeFilter): Q {
  if (!f) return q;
  if (f.eq !== undefined) return q.eq(f.col, f.eq);
  return q.in(f.col, f.in ?? []);
}
