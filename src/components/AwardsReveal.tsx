import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useEvent } from "@/hooks/useEvent";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

type Award = { id: string; award_name: string; order: number; team_id: string };
type TeamLite = { id: string; code: string; name: string };

/**
 * 시상 공개: 운영진이 하나씩 공개하면(events.awards_revealed) 하위 상부터 카드가 뒤집힌다.
 * 공개 전 상은 RLS가 막아 주므로 학생 화면에서 미리 볼 수 없다.
 */
export function AwardsReveal({ big = false }: { big?: boolean }) {
  const { event } = useEvent();
  const [awards, setAwards] = useState<Award[]>([]);
  const [teams, setTeams] = useState<Record<string, TeamLite>>({});
  const [members, setMembers] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const { data } = await supabase.from("awards").select("id, award_name, order, team_id").order("order");
    const list = (data ?? []) as Award[];
    setAwards(list);
    if (!list.length) return;
    const ids = [...new Set(list.map((a) => a.team_id))];
    const { data: t } = await supabase.from("teams").select("id, code, name").in("id", ids);
    setTeams(Object.fromEntries((t ?? []).map((x) => [x.id, x as TeamLite])));
    // 공개된 수상 팀의 이름만 돌려주는 RPC (다른 팀 명단은 원래 볼 수 없음)
    const { data: m } = await supabase.rpc("revealed_award_members");
    setMembers(Object.fromEntries(((m ?? []) as { team_id: string; names: string }[]).map((r) => [r.team_id, r.names])));
  }, []);

  useEffect(() => {
    load();
  }, [load, event?.awards_revealed]);

  const revealed = awards.filter((a) => a.order < (event?.awards_revealed ?? 0));
  if (!revealed.length) return <p className={cn(big ? "text-3xl text-slate-300" : "text-muted-foreground")}>곧 시상이 시작돼요.</p>;
  const last = revealed[revealed.length - 1];

  return (
    <div className="space-y-4">
      <AnimatePresence>
        {big && (
          <motion.div key={last.id} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", duration: 0.9 }} className="mb-8 text-center text-white">
            <div className="text-4xl font-bold text-sky-300">{last.award_name || "수상"}</div>
            <div className="mt-3 text-7xl font-black">{teams[last.team_id]?.name}</div>
            <div className="mt-2 text-3xl text-slate-300">{members[last.team_id]}</div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className={cn("grid gap-3", big ? "grid-cols-3" : "sm:grid-cols-2")}>
        {revealed.map((a) => (
          <motion.div
            key={a.id}
            initial={{ rotateY: 90, opacity: 0 }}
            animate={{ rotateY: 0, opacity: 1 }}
            transition={{ duration: 0.6 }}
            className={cn("rounded-lg border p-4", big ? "border-slate-600 bg-slate-800 text-white" : "bg-card")}
          >
            <div className={cn("text-sm font-semibold", big ? "text-sky-300" : "text-primary")}>{a.award_name || "수상"}</div>
            <div className="text-xl font-bold">
              {teams[a.team_id]?.code} {teams[a.team_id]?.name}
            </div>
            <div className={cn("text-sm", big ? "text-slate-300" : "text-muted-foreground")}>{members[a.team_id]}</div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
