import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { stageName } from "@/lib/stages";
import { supabase } from "@/lib/supabase";
import { fmtTime } from "@/lib/utils";

type Member = { id: string; name: string; student_no: string; last_active_at: string | null; auth_uid: string | null };
type Hist = { at: string; by: string | null; len: number };
type Row = {
  m: Member;
  saves: number;
  chars: number;
  fields: number;
  stages: [string, number][];
  prompts: number;
  helps: number;
};

const HIST_CAP = 60; // save_entry가 칸마다 최근 60번만 남긴다

/** 칸 저장 기록(entries.history)으로 팀원별 입력량을 센다. 운영진 화면 전용. */
async function load(teamId: string): Promise<{ rows: Row[]; unknownSaves: number }> {
  const [mem, ent, pr, hr] = await Promise.all([
    supabase.from("participants").select("id, name, student_no, last_active_at, auth_uid").eq("team_id", teamId).order("student_no"),
    supabase.from("entries").select("stage, field_key, history").eq("team_id", teamId),
    supabase.from("prompt_logs").select("author_participant_id").eq("team_id", teamId),
    supabase.from("help_requests").select("participant_id").eq("team_id", teamId),
  ]);
  const members = (mem.data ?? []) as Member[];
  const acc = new Map(members.map((m) => [m.id, { saves: 0, chars: 0, fields: new Set<string>(), stages: new Map<string, number>() }]));
  let unknownSaves = 0;
  for (const e of (ent.data ?? []) as { stage: string; field_key: string; history: Hist[] | null }[]) {
    const h = e.history ?? [];
    let prev = 0;
    h.forEach((x, i) => {
      // 앞부분이 잘린 기록은 첫 줄의 이전 길이를 모르므로 늘린 글자 수에서 뺀다
      const grown = i === 0 && h.length >= HIST_CAP ? 0 : Math.max(0, (x.len ?? 0) - prev);
      prev = x.len ?? 0;
      const a = x.by ? acc.get(x.by) : undefined;
      if (!a) return void unknownSaves++;
      a.saves++;
      a.chars += grown;
      a.fields.add(`${e.stage}:${e.field_key}`);
      a.stages.set(e.stage, (a.stages.get(e.stage) ?? 0) + 1);
    });
  }
  const count = (rows: { [k: string]: string | null }[] | null, key: string, id: string) => (rows ?? []).filter((r) => r[key] === id).length;
  const rows = members.map((m) => {
    const a = acc.get(m.id)!;
    return {
      m,
      saves: a.saves,
      chars: a.chars,
      fields: a.fields.size,
      stages: [...a.stages.entries()].sort((x, y) => y[1] - x[1]),
      prompts: count(pr.data, "author_participant_id", m.id),
      helps: count(hr.data, "participant_id", m.id),
    };
  });
  return { rows, unknownSaves };
}

export function MemberContribution({ teamId, refreshKey }: { teamId: string; refreshKey?: unknown }) {
  const [data, setData] = useState<{ rows: Row[]; unknownSaves: number } | null>(null);
  useEffect(() => {
    setData(null);
    load(teamId).then(setData);
  }, [teamId, refreshKey]);

  const totalChars = data?.rows.reduce((s, r) => s + r.chars, 0) ?? 0;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          팀원별 기여 <span className="text-sm font-normal text-muted-foreground">(누가 입력했는지 기준)</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {!data && <p className="text-muted-foreground">불러오는 중...</p>}
        {data && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="py-2 pr-3">이름</th>
                  <th className="py-2 pr-3">글 비중</th>
                  <th className="py-2 pr-3 text-right">늘린 글자</th>
                  <th className="py-2 pr-3 text-right">저장</th>
                  <th className="py-2 pr-3 text-right">쓴 칸</th>
                  <th className="py-2 pr-3">많이 쓴 단계</th>
                  <th className="py-2 pr-3 text-right">프롬프트 기록</th>
                  <th className="py-2 pr-3 text-right">도움 요청</th>
                  <th className="py-2">마지막 활동</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => {
                  const pct = totalChars ? Math.round((r.chars / totalChars) * 100) : 0;
                  return (
                    <tr key={r.m.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-semibold">
                        {r.m.name} <span className="text-xs font-normal text-muted-foreground">{r.m.student_no}</span>
                        {!r.m.auth_uid && !r.m.last_active_at && <span className="ml-1 text-xs font-normal text-muted-foreground">(안 들어옴)</span>}
                      </td>
                      <td className="py-2 pr-3">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-24 overflow-hidden rounded bg-muted">
                            <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="tabular w-9 text-right">{pct}%</span>
                        </div>
                      </td>
                      <td className="tabular py-2 pr-3 text-right">{r.chars.toLocaleString()}</td>
                      <td className="tabular py-2 pr-3 text-right">{r.saves}</td>
                      <td className="tabular py-2 pr-3 text-right">{r.fields}</td>
                      <td className="py-2 pr-3 text-xs">
                        {r.stages.slice(0, 3).map(([k, n]) => `${stageName(k)} ${n}`).join(" · ") || "-"}
                      </td>
                      <td className="tabular py-2 pr-3 text-right">{r.prompts}</td>
                      <td className="tabular py-2 pr-3 text-right">{r.helps}</td>
                      <td className="py-2">{fmtTime(r.m.last_active_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          글 칸을 저장할 때마다 남는 기록으로 셉니다. 노트북 한 대로 같이 쓰면 그 기기로 들어온 학생에게 모두 잡혀요. 출처 카드·태스크·확인 기준·버그 카드는 쓴 사람이 남지 않아 빠져요.
          {data && data.unknownSaves > 0 && ` 쓴 사람을 알 수 없는 저장 ${data.unknownSaves}번은 빠졌어요.`}
        </p>
      </CardContent>
    </Card>
  );
}
