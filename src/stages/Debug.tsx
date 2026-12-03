import { Plus, Trash2 } from "lucide-react";
import { WriteFirst } from "@/components/WriteFirst";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMe } from "@/hooks/useMe";
import { useTeamTable } from "@/hooks/useTeamTable";
import { STAGE_MAP } from "@/lib/stages";
import { run, supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { ResultUrl } from "./Build";
import type { Check } from "./Plan";
import { Section, StageHeader } from "./ui";

type Bug = { id: string; symptom: string; repro: string | null; cause_guess: string | null; fix_prompt: string | null; result: string | null; from_check: string | null };

const BUG_FIELDS: { key: keyof Bug; label: string; multiline?: boolean }[] = [
  { key: "symptom", label: "증상" },
  { key: "repro", label: "다시 나타나게 하는 방법", multiline: true },
  { key: "cause_guess", label: "원인 추측" },
  { key: "fix_prompt", label: "고치려고 넣은 프롬프트", multiline: true },
  { key: "result", label: "결과" },
];

function BugCards() {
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
                  <Textarea rows={2} defaultValue={(b[f.key] as string) ?? ""} onBlur={(e) => upd(b.id, { [f.key]: e.target.value })} />
                ) : (
                  <Input defaultValue={(b[f.key] as string) ?? ""} onBlur={(e) => upd(b.id, { [f.key]: e.target.value })} />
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

function CheckRun() {
  const { me } = useMe();
  const { rows, reload } = useTeamTable<Check>("acceptance_checks", me?.team.id, { order: "order" });
  const set = (c: Check, passed: boolean) =>
    run(supabase.from("acceptance_checks").update({ passed, checked_at: new Date().toISOString() }).eq("id", c.id), reload);
  const toBug = (c: Check) =>
    run(supabase.from("bug_cards").insert({ team_id: me!.team.id, symptom: `확인 기준 실패: ${c.text}`, from_check: c.id }), () =>
      toast.success("버그 카드를 만들었어요. 아래에서 채워 주세요."),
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

export function Debug() {
  const { me } = useMe();
  const { rows: checks } = useTeamTable<Check>("acceptance_checks", me?.team.id);
  const unchecked = checks.filter((c) => c.passed == null).length;
  const missing = [...(unchecked ? [`확인 기준 ${unchecked}개 표시`] : []), ...(!me?.team.result_url_final ? ["최종 URL 확정"] : [])];
  return (
    <div className="space-y-6">
      <StageHeader stage="debug" />
      <Section title="확인 기준 직접 눌러 보기" desc="기획 때 쓴 기준을 하나씩 직접 해 보고 통과·실패를 표시해요.">
        <CheckRun />
      </Section>
      <Section title="버그 카드">
        <BugCards />
      </Section>
      <Section title="최종 결과 URL">
        <ResultUrl final />
      </Section>
      <WriteFirst def={STAGE_MAP.debug} extraDone={{ ok: missing.length === 0, missing }} />
    </div>
  );
}
