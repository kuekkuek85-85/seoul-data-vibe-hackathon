import type { RubricItem, Score } from "./types";

export type Ranked = {
  teamId: string;
  avg: number | null; // 심사위원 평균 합계
  perItem: number[]; // 영역별 평균 (rubric order 순)
  judges: number; // 채점한 심사위원 수
  members: number;
  cumulative: number;
};

/**
 * 평균 점수 순으로 정렬. 동점이면 1영역, 같으면 2영역 ... 순 (PRD 7-1)
 */
export function rankTeams(teamIds: string[], scores: Score[], rubric: RubricItem[], memberCount: Record<string, number>): Ranked[] {
  const items = [...rubric].sort((a, b) => a.order - b.order);
  const rows = teamIds.map((teamId) => {
    const s = scores.filter((x) => x.team_id === teamId && x.total != null);
    const avg = s.length ? s.reduce((a, b) => a + Number(b.total ?? 0), 0) / s.length : null;
    const perItem = items.map((it) => {
      const pts = s.map((x) => Number(x.points?.[it.id] ?? 0));
      return pts.length ? pts.reduce((a, b) => a + b, 0) / pts.length : 0;
    });
    return { teamId, avg, perItem, judges: s.length, members: memberCount[teamId] ?? 0, cumulative: 0 };
  });
  rows.sort((a, b) => {
    if ((b.avg ?? -1) !== (a.avg ?? -1)) return (b.avg ?? -1) - (a.avg ?? -1);
    for (let i = 0; i < a.perItem.length; i++) if (b.perItem[i] !== a.perItem[i]) return b.perItem[i] - a.perItem[i];
    return 0;
  });
  let cum = 0;
  for (const r of rows) {
    cum += r.members;
    r.cumulative = cum;
  }
  return rows;
}

/**
 * 누적 인원 목표(기본 10명) 지점. 딱 맞으면 한 안, 걸치는 팀이 있으면 포함/제외 두 안.
 */
export function awardCutoff(ranked: Ranked[], target = 10) {
  const idx = ranked.findIndex((r) => r.cumulative >= target);
  if (idx < 0) return { exact: true, include: ranked.length, exclude: ranked.length, includeCount: ranked.at(-1)?.cumulative ?? 0, excludeCount: ranked.at(-1)?.cumulative ?? 0 };
  const exact = ranked[idx].cumulative === target;
  return {
    exact,
    include: idx + 1, // 위에서 몇 팀
    exclude: idx,
    includeCount: ranked[idx].cumulative,
    excludeCount: idx > 0 ? ranked[idx - 1].cumulative : 0,
  };
}

export const LEVELS = [
  { key: "high", label: "상" },
  { key: "mid", label: "중" },
  { key: "low", label: "하" },
] as const;
