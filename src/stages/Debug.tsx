import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMe } from "@/hooks/useMe";
import { useTeamTable } from "@/hooks/useTeamTable";
import { run, supabase } from "@/lib/supabase";
import { toast } from "sonner";
import type { Check } from "./Plan";

type Bug = { id: string; symptom: string; repro: string | null; cause_guess: string | null; fix_prompt: string | null; result: string | null; from_check: string | null };

const BUG_FIELDS: { key: keyof Bug; label: string; hint: string; multiline?: boolean }[] = [
  { key: "symptom", label: "무엇이 잘못됐나요?", hint: "예: 구를 바꿔도 숫자가 그대로예요" },
  { key: "repro", label: "어떻게 하면 생기나요?", hint: "예: 첫 화면에서 '중랑구'를 고르고 '보기'를 누르면 생겨요", multiline: true },
  { key: "cause_guess", label: "왜 그런 것 같나요?", hint: "예: 고른 구를 숫자 화면에 안 넘기는 것 같아요" },
  { key: "fix_prompt", label: "고쳐 달라고 보낸 프롬프트", hint: "Lovable에 보낸 문장을 그대로 붙여 넣어요", multiline: true },
  { key: "result", label: "고쳐졌나요?", hint: "예: 고쳐짐 / 아직 안 됨, 다른 문제가 생김" },
];

export function BugCards() {
  const { me } = useMe();
  const { rows, reload } = useTeamTable<Bug>("bug_cards", me?.team.id);
  const upd = (id: string, patch: Partial<Bug>) => run(supabase.from("bug_cards").update(patch).eq("id", id));
  return (
    <div className="space-y-3">
      {rows.map((b, i) => (
        <div key={b.id} className="space-y-2 rounded-md border p-3">
          <div className="flex items-center justify-between">
            <b>버그 카드 {i + 1}</b>
            <Button size="icon" variant="ghost" onClick={() => run(supabase.from("bug_cards").delete().eq("id", b.id), reload)} aria-label="지우기">
              <Trash2 />
            </Button>
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            {BUG_FIELDS.map((f) => (
              <div key={f.key} className={f.multiline ? "md:col-span-2 space-y-1" : "space-y-1"}>
                <Label>{f.label}</Label>
                {f.multiline ? (
                  <Textarea rows={2} placeholder={f.hint} defaultValue={(b[f.key] as string) ?? ""} onBlur={(e) => upd(b.id, { [f.key]: e.target.value })} />
                ) : (
                  <Input placeholder={f.hint} defaultValue={(b[f.key] as string) ?? ""} onBlur={(e) => upd(b.id, { [f.key]: e.target.value })} />
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
      <Button variant="outline" onClick={() => run(supabase.from("bug_cards").insert({ team_id: me!.team.id, symptom: "" }), reload)}>
        <Plus /> 버그 카드 추가
      </Button>
    </div>
  );
}

export function CheckRun() {
  const { me } = useMe();
  const { rows, reload } = useTeamTable<Check>("acceptance_checks", me?.team.id, { order: "order" });
  const set = (c: Check, passed: boolean) =>
    run(supabase.from("acceptance_checks").update({ passed, checked_at: new Date().toISOString() }).eq("id", c.id), reload);
  const toBug = (c: Check) =>
    run(supabase.from("bug_cards").insert({ team_id: me!.team.id, symptom: `확인 기준 실패: ${c.text}`, from_check: c.id }), () =>
      toast.success("버그 카드를 만들었어요. 아래에서 채워 주세요.", { id: "bug" }),
    );
  const passed = rows.filter((c) => c.passed).length;
  return (
    <div className="space-y-2">
      <div className="text-sm text-muted-foreground tabular">
        통과 {passed} / {rows.length}
      </div>
      {rows.map((c, i) => (
        <div key={c.id} className="flex flex-wrap items-center gap-2 rounded-md border p-2">
          <span className="w-6 font-bold tabular">{i + 1}</span>
          <span className="flex-1">{c.text || "(비어 있음)"}</span>
          <Button size="sm" variant={c.passed === true ? "default" : "outline"} onClick={() => set(c, true)}>
            통과
          </Button>
          <Button size="sm" variant={c.passed === false ? "destructive" : "outline"} onClick={() => set(c, false)}>
            실패
          </Button>
          {c.passed === false && (
            <Button size="sm" variant="secondary" onClick={() => toBug(c)}>
              버그 카드로
            </Button>
          )}
        </div>
      ))}
      {rows.length === 0 && <p className="text-sm text-muted-foreground">기획 단계에서 확인 기준을 먼저 적어 주세요.</p>}
    </div>
  );
}
