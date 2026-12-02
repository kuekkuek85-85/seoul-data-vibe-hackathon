import { motion } from "framer-motion";
import { AlertTriangle, LifeBuoy, MessageSquareText } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useEvent } from "@/hooks/useEvent";
import type { HelpRow, useAdminData } from "@/hooks/useAdminData";
import { STAGES, helpLabel, stageName } from "@/lib/stages";
import { supabase } from "@/lib/supabase";
import type { School, Team } from "@/lib/types";
import { cn, fmtTime, minutesSince } from "@/lib/utils";

type Data = ReturnType<typeof useAdminData>;
const WORK_STAGES = STAGES.filter((s) => ["idea", "data", "plan", "build_plan", "build", "debug", "present"].includes(s.key));

/** 현황판: 18팀 카드 */
export function Board({ data, schools, onOpenTeam }: { data: Data; schools: School[]; onOpenTeam: (id: string) => void }) {
  const { event } = useEvent();
  const schoolName = (id: string | null) => schools.find((s) => s.id === id)?.short_name ?? "";
  const openHelp = data.help.rows.filter((h) => h.status === "open" || h.status === "assigned");

  // 도움 요청·멈춘 팀이 앞으로 오게 정렬 -> 상태가 바뀌면 카드가 부드럽게 이동
  const sorted = [...data.teams.rows].sort((a, b) => {
    const score = (t: Team) =>
      (openHelp.some((h) => h.team_id === t.id) ? 0 : 2) + (minutesSince(t.last_activity_at) > 5 ? 0 : 1);
    return score(a) - score(b) || a.code.localeCompare(b.code);
  });

  const joined = data.participants.rows.filter((p) => p.auth_uid).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 text-sm">
        <Badge variant="secondary">입장 {joined} / {data.participants.rows.length}</Badge>
        <Badge variant={openHelp.length ? "warn" : "secondary"}>도움 요청 {openHelp.length}</Badge>
        <Badge variant="secondary">현재: {stageName(event?.current_stage)}</Badge>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {sorted.map((t) => {
          const members = data.byTeam[t.id] ?? [];
          const st = data.states.rows.filter((s) => s.team_id === t.id);
          const idle = minutesSince(t.last_activity_at) > 5;
          const help = openHelp.filter((h) => h.team_id === t.id);
          const pc = data.promptCount[t.id];
          return (
            <motion.div layout key={t.id} transition={{ type: "spring", stiffness: 300, damping: 30 }}>
              <Card
                className={cn("cursor-pointer transition-shadow hover:shadow-md", help.length ? "border-warn ring-2 ring-warn" : idle && t.last_activity_at ? "bg-warn/10" : "")}
                onClick={() => onOpenTeam(t.id)}
              >
                <CardContent className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold">
                        {t.code} {t.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {t.is_mixed ? "연합팀" : schoolName(t.school_id)} · {members.map((m) => m.name).join(", ")}
                      </div>
                    </div>
                    {help.length > 0 && (
                      <Badge variant="warn">
                        <LifeBuoy className="mr-1 h-3 w-3" />
                        {help.map((h) => helpLabel(h.category)).join(", ")}
                      </Badge>
                    )}
                  </div>
                  <div className="flex gap-1" aria-label="단계별 완료">
                    {WORK_STAGES.map((s) => {
                      const x = st.find((y) => y.stage === s.key)?.status;
                      return (
                        <div
                          key={s.key}
                          title={`${s.name}: ${x === "done" ? "완료" : x === "in_progress" ? "진행 중" : "시작 전"}`}
                          className={cn("h-2 flex-1 rounded-full", x === "done" ? "bg-ok" : x === "in_progress" ? "bg-primary/50" : "bg-muted")}
                        />
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span className={cn(idle && t.last_activity_at && "font-bold text-warn-foreground")}>마지막 활동 {fmtTime(t.last_activity_at)}</span>
                    <span>
                      <MessageSquareText className="mr-0.5 inline h-3 w-3" />
                      프롬프트 {pc?.n ?? 0}
                    </span>
                    {t.data_stuck_count > 0 && (
                      <span className="font-bold text-destructive">
                        <AlertTriangle className="mr-0.5 inline h-3 w-3" />
                        데이터 막힘 {t.data_stuck_count}
                      </span>
                    )}
                    {t.result_url && <span className="text-ok">URL 있음</span>}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

/** 도움 요청 큐: 분류별, 오래된 순 */
export function HelpQueue({ data }: { data: Data }) {
  const teamOf = (id: string) => data.teams.rows.find((t) => t.id === id);
  const open = data.help.rows.filter((h) => h.status === "open" || h.status === "assigned");
  const recent = data.help.rows.filter((h) => h.status === "resolved").slice(-10).reverse();

  const assign = async (h: HelpRow, name: string) => {
    await supabase.from("help_requests").update({ status: "assigned", mentor_name: name }).eq("id", h.id);
  };
  const resolve = async (h: HelpRow) => {
    await supabase.from("help_requests").update({ status: "resolved", resolved_at: new Date().toISOString() }).eq("id", h.id);
    toast.success("해결로 표시했어요.");
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <Card>
        <CardHeader>
          <CardTitle>도움 요청 ({open.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {open.length === 0 && <p className="text-muted-foreground">지금은 요청이 없어요.</p>}
          {open.map((h) => {
            const t = teamOf(h.team_id);
            const who = data.participants.rows.find((p) => p.id === h.participant_id)?.name;
            const wait = Math.round(minutesSince(h.created_at));
            return (
              <div key={h.id} className={cn("flex flex-wrap items-center gap-3 rounded-md border p-3", wait >= 5 && "border-warn bg-warn/10")}>
                <Badge>{helpLabel(h.category)}</Badge>
                <div className="min-w-[180px] flex-1">
                  <div className="font-bold">
                    {t?.code} {t?.name} {who && <span className="font-normal text-muted-foreground">· {who}</span>}
                  </div>
                  <div className="text-sm">{h.memo || "(메모 없음)"}</div>
                  <div className="text-xs text-muted-foreground">
                    {stageName(h.stage)} · {wait}분 기다림 {h.status === "assigned" && "· 선생님 가는 중"}
                  </div>
                </div>
                {h.status !== "assigned" && (
                  <Button size="sm" variant="outline" onClick={() => assign(h, "선생님")}>
                    선생님 가는 중
                  </Button>
                )}
                <Button size="sm" onClick={() => resolve(h)}>
                  해결
                </Button>
              </div>
            );
          })}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>최근 해결</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm">
          {recent.map((h) => (
            <div key={h.id}>
              {teamOf(h.team_id)?.code} {helpLabel(h.category)} · {fmtTime(h.resolved_at)}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
