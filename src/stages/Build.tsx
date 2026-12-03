import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { ImageUpload } from "@/components/ImageUpload";
import { SimpleDone } from "@/components/WriteFirst";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMe } from "@/hooks/useMe";
import { useTeamTable } from "@/hooks/useTeamTable";
import { run, supabase } from "@/lib/supabase";
import { fmtTime } from "@/lib/utils";
import type { Task } from "./BuildPlan";
import { Section, StageHeader } from "./ui";

type PromptLog = { id: string; n: number; prompt: string; task_id: string | null; result: "ok" | "partial" | "fail" | null; review_note: string | null; created_at: string };

const RESULTS = [
  { key: "ok", label: "됐다" },
  { key: "partial", label: "일부" },
  { key: "fail", label: "안 됐다" },
] as const;

function PromptLogBook() {
  const { me } = useMe();
  const { rows, reload } = useTeamTable<PromptLog>("prompt_logs", me?.team.id, { order: "n", ascending: false });
  const { rows: tasks } = useTeamTable<Task>("tasks", me?.team.id, { order: "order" });
  const [prompt, setPrompt] = useState("");
  const [taskId, setTaskId] = useState("");

  const add = async () => {
    if (!prompt.trim() || !me) return;
    const n = (rows[0]?.n ?? 0) + 1;
    const { error } = await supabase.from("prompt_logs").insert({
      team_id: me.team.id,
      n,
      prompt: prompt.trim(),
      task_id: taskId || null,
      author_participant_id: me.participant.id,
    });
    if (error) return toast.error("기록하지 못했어요.");
    await supabase.from("teams").update({ last_activity_at: new Date().toISOString() }).eq("id", me.team.id);
    setPrompt("");
  };
  const upd = (id: string, patch: Partial<PromptLog>) => run(supabase.from("prompt_logs").update(patch).eq("id", id), reload);

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-md border p-3">
        <Label>Lovable에 넣은 프롬프트 (붙여 넣기)</Label>
        <Textarea rows={4} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <select className="h-10 flex-1 rounded-md border bg-background px-3" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
            <option value="">연결된 태스크 (선택)</option>
            {tasks.map((t, i) => (
              <option key={t.id} value={t.id}>
                {i + 1}. {t.title}
              </option>
            ))}
          </select>
          <Button onClick={add}>
            <Plus /> 기록하기
          </Button>
        </div>
      </div>
      {rows.map((r) => (
        <div key={r.id} className="space-y-2 rounded-md border p-3">
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span className="font-bold text-foreground">#{r.n}</span>
            <span>{fmtTime(r.created_at)}</span>
          </div>
          <pre className="whitespace-pre-wrap rounded bg-muted p-2 font-sans text-sm">{r.prompt}</pre>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">결과</span>
            {RESULTS.map((x) => (
              <Button key={x.key} size="sm" variant={r.result === x.key ? "default" : "outline"} onClick={() => upd(r.id, { result: x.key })}>
                {x.label}
              </Button>
            ))}
          </div>
          <Input defaultValue={r.review_note ?? ""} placeholder="확인하고 고친 점" onBlur={(e) => upd(r.id, { review_note: e.target.value })} />
        </div>
      ))}
    </div>
  );
}

export function TaskChecklist() {
  const { me } = useMe();
  const { rows, reload } = useTeamTable<Task>("tasks", me?.team.id, { order: "order" });
  const done = rows.filter((t) => t.done).length;
  const pct = rows.length ? Math.round((done / rows.length) * 100) : 0;
  return (
    <div className="space-y-3">
      <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
        <div className="h-full bg-ok transition-all" style={{ width: `${pct}%` }} />
      </div>
      <div className="text-sm text-muted-foreground tabular">
        {done} / {rows.length} 완료 ({pct}%)
      </div>
      <ul className="space-y-2">
        {rows.map((t, i) => (
          <li key={t.id}>
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-1 h-5 w-5" checked={t.done} onChange={() => run(supabase.from("tasks").update({ done: !t.done }).eq("id", t.id), reload)} />
              <span>
                <b>
                  {i + 1}. {t.title}
                </b>
                {t.checks?.length > 0 && <span className="block text-sm text-muted-foreground">확인: {t.checks.join(" / ")}</span>}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ResultUrl({ final = false }: { final?: boolean }) {
  const { me, reload: reloadMe } = useMe();
  if (!me) return null;
  const save = async (url: string) => {
    if (url && !/^https?:\/\//.test(url)) return toast.error("https:// 로 시작하는 주소를 넣어 주세요.");
    await supabase.from("teams").update({ result_url: url || null }).eq("id", me.team.id);
    toast.success("저장했어요.");
  };
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input key={me.team.result_url ?? ""} defaultValue={me.team.result_url ?? ""} placeholder="https://..." onBlur={(e) => e.target.value !== (me.team.result_url ?? "") && save(e.target.value.trim())} />
        {me.team.result_url && (
          <Button asChild variant="outline">
            <a href={me.team.result_url} target="_blank" rel="noreferrer">
              열어 보기
            </a>
          </Button>
        )}
      </div>
      {final && (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            className="h-5 w-5"
            checked={me.team.result_url_final}
            disabled={!me.team.result_url}
            onChange={() => run(supabase.from("teams").update({ result_url_final: !me.team.result_url_final }).eq("id", me.team.id), reloadMe)}
          />
          이 주소로 최종 확정해요
        </label>
      )}
    </div>
  );
}

export function Build() {
  const { me } = useMe();
  const { rows: logs } = useTeamTable<PromptLog>("prompt_logs", me?.team.id);
  const missing = [...(logs.length === 0 ? ["프롬프트 기록"] : []), ...(!me?.team.result_url ? ["결과 URL"] : [])];
  return (
    <div className="space-y-6">
      <StageHeader stage="build">
        <p className="mt-2 rounded-md bg-secondary/60 p-3 text-sm">
          구현은 Lovable에서 해요. 프롬프트를 넣을 때마다 여기에 한 줄씩 남기고, 결과를 직접 눌러 확인해요.
        </p>
      </StageHeader>
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Section title="프롬프트 기록장">
          <PromptLogBook />
        </Section>
        <div className="space-y-6">
          <Section title="태스크 진행">
            <TaskChecklist />
          </Section>
          <Section title="결과 URL" desc="Lovable 미리보기 또는 게시 주소">
            <ResultUrl />
          </Section>
        </div>
      </div>
      <Section title="화면 캡처 (1장 이상)">
        <ImageUpload kind="capture" max={4} label="캡처" />
      </Section>
      <SimpleDone stage="build" ready={missing.length === 0} missing={missing} />
    </div>
  );
}
