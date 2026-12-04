import { useRef, useState } from "react";
import { Bug, Camera, Copy, FileText, FileUp, Hammer, Link2, ListChecks, MousePointerClick } from "lucide-react";
import { toast } from "sonner";
import { ImageUpload } from "@/components/ImageUpload";
import { WriteFirst } from "@/components/WriteFirst";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useMe } from "@/hooks/useMe";
import { useTeamTable } from "@/hooks/useTeamTable";
import { STAGE_MAP } from "@/lib/stages";
import { run, supabase } from "@/lib/supabase";
import type { Task } from "./BuildPlan";
import { BugCards, CheckRun } from "./Debug";
import type { Check } from "./Plan";
import { Flow, Section, StageHeader } from "./ui";

type PromptLog = { id: string; n: number; prompt: string; created_at: string };

/** 다 만든 뒤 Lovable 채팅에 붙여 넣어 지금까지 보낸 프롬프트를 md로 뽑는 프롬프트 */
export const EXPORT_PROMPT = `이 프로젝트를 만들면서 내가 너에게 보낸 요청(프롬프트)을 처음부터 끝까지 빠짐없이, 보낸 순서대로 정리해 줘.

규칙
- 내가 쓴 문장을 고치거나 요약하지 말고 그대로 옮겨 줘. 아주 길면 앞부분만 쓰고 끝에 (생략)을 붙여 줘.
- 네 답변, 코드, 설명은 넣지 마.
- 프로젝트에 prompts.md 파일로 만들고, 같은 내용을 채팅에도 코드 블록 하나로 보여 줘.
- 앱 화면이나 기능은 바꾸지 마.

형식
# 프롬프트 기록
## 1
(첫 번째로 보낸 프롬프트)
## 2
(두 번째로 보낸 프롬프트)`;

const MAX_MD_BYTES = 1024 * 1024;
const PASTE_HINT = ["# 프롬프트 기록", "## 1", "..."].join("\n");

/** "## 번호" 제목으로 나뉜 md를 프롬프트 목록으로 바꾼다. 제목이 없으면 통째로 1개. */
export function parsePromptMd(md: string): string[] {
  const text = md.replace(/\r\n/g, "\n").replace(/^```[a-z]*\s*$/gim, "");
  const items: string[] = [];
  let cur: string[] | null = null;
  for (const line of text.split("\n")) {
    if (/^#{2,3}\s*\d+\s*\.?\s*$/.test(line)) {
      if (cur) items.push(cur.join("\n").trim());
      cur = [];
      continue;
    }
    if (cur) cur.push(line);
  }
  if (cur) items.push(cur.join("\n").trim());
  const out = items.filter(Boolean);
  if (out.length) return out;
  const whole = text.replace(/^#\s.*$/m, "").trim();
  return whole ? [whole] : [];
}

/** 프롬프트 기록: 다 만든 뒤 한 번에 뽑아서 올린다 */
function PromptExport() {
  const { me } = useMe();
  const { rows, reload } = useTeamTable<PromptLog>("prompt_logs", me?.team.id, { order: "n" });
  const fileRef = useRef<HTMLInputElement>(null);
  const [paste, setPaste] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  const save = async (md: string) => {
    if (!me) return;
    const items = parsePromptMd(md);
    if (!items.length) return toast.error("프롬프트를 찾지 못했어요. Lovable이 만든 내용을 그대로 올려 주세요.");
    if (rows.length && !confirm(`이미 올린 프롬프트 ${rows.length}개를 새 파일의 ${items.length}개로 바꿔요. 계속할까요?`)) return;
    setBusy(true);
    try {
      const del = await supabase.from("prompt_logs").delete().eq("team_id", me.team.id);
      if (del.error) throw del.error;
      const ins = await supabase.from("prompt_logs").insert(
        items.map((prompt, i) => ({ team_id: me.team.id, n: i + 1, prompt, author_participant_id: me.participant.id })),
      );
      if (ins.error) throw ins.error;
      await supabase.from("teams").update({ last_activity_at: new Date().toISOString() }).eq("id", me.team.id);
      toast.success(`프롬프트 ${items.length}개를 올렸어요.`);
      setPaste("");
      setOpen(true);
      await reload();
    } catch {
      toast.error("올리지 못했어요. 다시 해 볼까요?");
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (f: File) => {
    if (f.size > MAX_MD_BYTES) return toast.error("1MB보다 작은 파일로 올려 주세요.");
    if (!/\.(md|txt|markdown)$/i.test(f.name)) return toast.error("md 또는 txt 파일을 올려 주세요.");
    await save(await f.text());
  };

  return (
    <div className="space-y-5">
      <ol className="space-y-4">
        <li className="space-y-2">
          <div className="font-semibold">1. 다 만들면, 이 프롬프트를 Lovable에 붙여 넣어요</div>
          <details className="rounded-md bg-muted p-3">
            <summary className="cursor-pointer select-none text-sm text-muted-foreground">프롬프트 내용 보기</summary>
            <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap font-sans text-sm">{EXPORT_PROMPT}</pre>
          </details>
          <Button size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(EXPORT_PROMPT).then(() => toast.success("복사했어요. Lovable 채팅에 붙여 넣어요."))}>
            <Copy /> 프롬프트 복사
          </Button>
        </li>
        <li className="space-y-1">
          <div className="font-semibold">2. Lovable이 prompts.md를 만들어 줘요</div>
          <p className="text-muted-foreground">빠진 게 있으면 "○번 다음 요청이 빠졌어"라고 다시 부탁해요</p>
        </li>
        <li className="space-y-2">
          <div className="font-semibold">3. 파일을 올려요 <span className="font-normal text-muted-foreground">(파일 대신 붙여 넣기도 OK)</span></div>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => fileRef.current?.click()} disabled={busy}>
              <FileUp /> {busy ? "올리는 중..." : "prompts.md 올리기"}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".md,.txt,.markdown,text/markdown,text/plain"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onFile(f);
                e.target.value = "";
              }}
            />
                      </div>
          <Textarea rows={4} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={PASTE_HINT} />
          <Button size="sm" variant="outline" disabled={busy || !paste.trim()} onClick={() => save(paste)}>
            붙여 넣은 내용 올리기
          </Button>
        </li>
      </ol>

      <div className="rounded-md border p-3">
        <div className="flex items-center justify-between">
          <div className="font-semibold">
            올린 프롬프트 <span className="tabular">{rows.length}</span>개
          </div>
          {rows.length > 0 && (
            <Button size="sm" variant="ghost" onClick={() => setOpen((v) => !v)}>
              {open ? "접기" : "펼쳐 보기"}
            </Button>
          )}
        </div>
        {rows.length === 0 && <p className="mt-1 text-muted-foreground">앱을 다 만든 뒤에 올려요</p>}
        {open && (
          <ol className="mt-3 max-h-96 space-y-2 overflow-auto">
            {rows.map((r) => (
              <li key={r.id} className="rounded bg-muted p-2 text-sm">
                <b>#{r.n}</b> <span className="whitespace-pre-wrap">{r.prompt}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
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
  const { rows: checks } = useTeamTable<Check>("acceptance_checks", me?.team.id);
  const [tab, setTab] = useState("build");
  const unchecked = checks.filter((c) => c.passed == null).length;
  const missing = [
    ...(logs.length === 0 ? ["프롬프트 기록 올리기(구현 탭)"] : []),
    ...(unchecked ? [`확인 기준 ${unchecked}개 표시`] : []),
    ...(!me?.team.result_url_final ? ["결과 URL 확정"] : []),
  ];
  return (
    <div className="space-y-6">
      <StageHeader stage="build">
        <Flow
          steps={[
            { icon: Hammer, title: "태스크 하나 만들기", desc: "Lovable" },
            { icon: MousePointerClick, title: "눌러 보고 고치기", desc: "확인 기준대로" },
            { icon: FileUp, title: "프롬프트 기록 올리기", desc: "다 만든 뒤 한 번에" },
            { icon: Bug, title: "디버깅", desc: "버그 카드 · 결과 URL" },
          ]}
        />
      </StageHeader>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="build">1. 구현</TabsTrigger>
          <TabsTrigger value="debug">2. 디버깅</TabsTrigger>
        </TabsList>
        <TabsContent value="build" forceMount className="space-y-6 data-[state=inactive]:hidden">
          <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
            <Section title="프롬프트 기록" icon={FileText} desc="다 만든 뒤 한 번에 뽑아 올려요">
              <PromptExport />
            </Section>
            <Section title="태스크 진행" icon={ListChecks}>
              <TaskChecklist />
            </Section>
          </div>
          <Section title="화면 캡처" icon={Camera} desc="1장 이상 · 발표 자료에 써요">
            <ImageUpload kind="capture" max={8} label="캡처" pasteable={tab === "build"} />
          </Section>
          <div className="flex justify-end">
            <Button onClick={() => (setTab("debug"), window.scrollTo({ top: 0, behavior: "smooth" }))}>디버깅 탭으로 가기</Button>
          </div>
        </TabsContent>
        <TabsContent value="debug" forceMount className="space-y-6 data-[state=inactive]:hidden">
          <Section title="확인 기준 눌러 보기" icon={MousePointerClick} desc="직접 해 보고 통과 / 실패">
            <CheckRun />
          </Section>
          <Section title="버그 카드" icon={Bug} desc="안 되는 것 적기 → 고쳐 달라기 → 결과 적기">
            <BugCards />
          </Section>
          <Section title="결과 URL" icon={Link2} desc="게시 주소를 넣고, 다 고치면 확정">
            <ResultUrl final />
          </Section>
          <WriteFirst def={STAGE_MAP.build} extraReady={{ ok: missing.length === 0, missing }} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
