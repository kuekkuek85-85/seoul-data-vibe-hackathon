import { useState } from "react";
import { LifeBuoy, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/lib/supabase";
import { HELP_CATEGORIES, helpLabel } from "@/lib/stages";
import { useMe } from "@/hooks/useMe";
import { useEvent } from "@/hooks/useEvent";
import { useTeamTable } from "@/hooks/useTeamTable";

type Help = { id: string; category: string; memo: string | null; status: string; mentor_name: string | null; created_at: string };

/** 오른쪽 아래 도움 요청 버튼 */
export function HelpButton() {
  const { me } = useMe();
  const { event } = useEvent();
  const [open, setOpen] = useState(false);
  const [cat, setCat] = useState<string>("data");
  const [memo, setMemo] = useState("");
  const { rows, reload } = useTeamTable<Help>("help_requests", me?.team.id ?? undefined, { order: "created_at", ascending: false });
  const active = rows.filter((r) => r.status === "open" || r.status === "assigned");

  if (!me) return null;

  const send = async () => {
    const { error } = await supabase.from("help_requests").insert({
      team_id: me.team.id,
      participant_id: me.participant.id,
      stage: event?.current_stage,
      category: cat,
      memo: memo.trim() || null,
    });
    if (error) return toast.error("요청을 못 보냈어요. 다시 눌러 볼까요?");
    toast.success("요청했어요. 선생님이 곧 갈게요."); reload();
    setMemo("");
    setOpen(false);
  };

  const cancel = async (id: string) => {
    await supabase.from("help_requests").update({ status: "cancelled" }).eq("id", id); reload();
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-2">
      {open && (
        <div className="w-80 rounded-lg border bg-card p-4 shadow-xl">
          <div className="mb-3 flex items-center justify-between">
            <div className="font-bold">도움이 필요해요</div>
            <button onClick={() => setOpen(false)} aria-label="닫기">
              <X className="h-5 w-5" />
            </button>
          </div>
          {active.length > 0 && (
            <div className="mb-3 space-y-1 rounded-md bg-muted p-2 text-sm">
              {active.map((h) => (
                <div key={h.id} className="flex items-center justify-between gap-2">
                  <span>
                    {helpLabel(h.category)} · {h.status === "assigned" ? `${h.mentor_name ?? "선생님"} 가는 중` : "기다리는 중"}
                  </span>
                  <button className="text-xs underline" onClick={() => cancel(h.id)}>
                    해결됐어요
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="mb-2 flex flex-wrap gap-1.5">
            {HELP_CATEGORIES.map((c) => (
              <Button key={c.key} size="sm" variant={cat === c.key ? "default" : "outline"} onClick={() => setCat(c.key)}>
                {c.label}
              </Button>
            ))}
          </div>
          <Input placeholder="한 줄로 적어 주세요 (선택)" value={memo} onChange={(e) => setMemo(e.target.value)} maxLength={80} />
          <Button className="mt-3 w-full" onClick={send}>
            요청 보내기
          </Button>
        </div>
      )}
      <Button size="lg" variant={active.length ? "accent" : "default"} className="rounded-full shadow-lg" onClick={() => setOpen((v) => !v)}>
        <LifeBuoy /> {active.length ? "도움 요청 중" : "도움 요청"}
      </Button>
    </div>
  );
}
