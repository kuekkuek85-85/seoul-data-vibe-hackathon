import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { stageName } from "@/lib/stages";
import { supabase } from "@/lib/supabase";
import { getScopeEvent } from "@/lib/scope";
import { changeLabel, changeRatio, diffWords, type DiffPart } from "@/lib/textDiff";
import { cn } from "@/lib/utils";

type AiTask = { title?: string; detail?: string; checks?: string[] };
type TaskRow = { id: string; order: number; title: string; detail: string | null; checks: string[] | null; ai_original: AiTask | null };
type SlideSlot = { key: string; label: string; kind: string; auto?: boolean };

const taskText = (t: AiTask | TaskRow | null | undefined) =>
  t ? [t.title ?? "", (t.detail ?? "").trim(), (t.checks ?? []).length ? `확인 기준: ${(t.checks ?? []).join(" / ")}` : ""].filter(Boolean).join("\n") : "";
const slotText = (v: unknown) => (Array.isArray(v) ? v.join("\n") : v == null ? "" : String(v));

/** 지운 글은 빨간 취소선, 새로 쓴 글은 초록 밑줄 */
export function DiffText({ parts }: { parts: DiffPart[] }) {
  return (
    <div className="whitespace-pre-wrap text-sm leading-relaxed">
      {parts.map((p, i) =>
        p.type === "same" ? (
          <span key={i}>{p.text}</span>
        ) : p.type === "del" ? (
          <del key={i} className="mr-0.5 rounded bg-red-100 text-red-800 decoration-red-500 dark:bg-red-950 dark:text-red-200">
            {p.text}
          </del>
        ) : (
          <ins key={i} className="mr-0.5 rounded bg-green-100 text-green-900 no-underline dark:bg-green-950 dark:text-green-200">
            {p.text}
          </ins>
        ),
      )}
    </div>
  );
}

function RatioBadge({ r }: { r: number }) {
  return (
    <Badge variant="outline" className={cn("shrink-0", r === 0 ? "border-muted-foreground/40 text-muted-foreground" : r < 0.2 ? "border-amber-500 text-amber-700" : "border-green-600 text-green-700")}>
      {changeLabel(r)}
      {r > 0 && ` ${Math.round(r * 100)}%`}
    </Badge>
  );
}

type Item = { key: string; title: string; before: string; after: string; note?: string };

function DiffList({ items, empty }: { items: Item[]; empty: string }) {
  if (!items.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="space-y-2">
      {items.map((it) => {
        const parts = diffWords(it.before, it.after);
        const r = it.before ? changeRatio(parts) : 1;
        return (
          <div key={it.key} className="rounded-md border p-2.5">
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">{it.title}</span>
              {it.note ? <Badge variant="secondary">{it.note}</Badge> : <RatioBadge r={r} />}
            </div>
            <DiffText parts={parts} />
          </div>
        );
      })}
    </div>
  );
}

function Summary({ items }: { items: Item[] }) {
  const rs = items.filter((i) => !i.note).map((i) => changeRatio(diffWords(i.before, i.after)));
  if (!rs.length) return null;
  const changed = rs.filter((r) => r > 0).length;
  const avg = rs.reduce((a, b) => a + b, 0) / rs.length;
  return (
    <span className="text-sm font-normal text-muted-foreground">
      {rs.length}개 중 {changed}개 고침 · 평균 {Math.round(avg * 100)}% 바꿈
    </span>
  );
}

/** AI가 만든 것과 팀이 고친 것을 나란히: 얼마나 비판적으로 검토했는지 보는 카드 (운영진 전용) */
export function AiReviewDiff({ teamId, refreshKey }: { teamId: string; refreshKey?: unknown }) {
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [aiTasks, setAiTasks] = useState<AiTask[]>([]);
  const [slides, setSlides] = useState<{ slots: Record<string, unknown>; ai_slots: Record<string, unknown> | null; template_id: string | null } | null>(null);
  const [slotDefs, setSlotDefs] = useState<SlideSlot[]>([]);
  const [entries, setEntries] = useState<{ stage: string; field_key: string; draft: string | null; current: string | null }[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [t, log, ts, en] = await Promise.all([
        supabase.from("tasks").select("id, order, title, detail, checks, ai_original").eq("team_id", teamId).order("order"),
        supabase.from("ai_feedback_logs").select("output, created_at").eq("team_id", teamId).eq("fn", "task-breakdown").eq("ok", true).order("created_at", { ascending: false }).limit(1),
        supabase.from("team_slides").select("slots, ai_slots, template_id").eq("team_id", teamId).maybeSingle(),
        supabase.from("entries").select("stage, field_key, draft, current").eq("team_id", teamId).eq("draft_locked", true),
      ]);
      let tpl = null;
      const q = supabase.from("slide_templates").select("slides");
      const tr = ts.data?.template_id ? await q.eq("id", ts.data.template_id).maybeSingle() : await q.eq("event_id", getScopeEvent() ?? "").eq("is_default", true).limit(1).maybeSingle();
      tpl = tr.data;
      if (!alive) return;
      setTasks((t.data ?? []) as TaskRow[]);
      setAiTasks(((log.data?.[0]?.output as { tasks?: AiTask[] } | undefined)?.tasks ?? []) as AiTask[]);
      setSlides(ts.data ?? null);
      setSlotDefs(((tpl?.slides ?? []) as { slots: SlideSlot[] }[]).flatMap((s) => s.slots));
      setEntries(en.data ?? []);
    })();
    return () => {
      alive = false;
    };
  }, [teamId, refreshKey]);

  const taskItems = useMemo<Item[]>(() => {
    const items: Item[] = tasks.map((t, i) =>
      t.ai_original
        ? { key: t.id, title: `태스크 ${i + 1}`, before: taskText(t.ai_original), after: taskText(t) }
        : { key: t.id, title: `태스크 ${i + 1}`, before: "", after: taskText(t), note: "팀이 새로 추가" },
    );
    // AI가 냈지만 지금 목록에 없는 것 = 팀이 지운 것
    const kept = new Set(tasks.map((t) => t.ai_original?.title).filter(Boolean));
    aiTasks
      .filter((a) => a.title && !kept.has(a.title))
      .forEach((a, i) => items.push({ key: `del-${i}`, title: "AI 태스크", before: taskText(a), after: "", note: "팀이 지움" }));
    return items;
  }, [tasks, aiTasks]);

  const slideItems = useMemo<Item[]>(() => {
    if (!slides?.ai_slots) return [];
    const ai = slides.ai_slots;
    return slotDefs
      .filter((d) => !d.auto && (d.kind === "text" || d.kind === "list") && slotText(ai[d.key]).trim())
      .map((d) => ({ key: d.key, title: d.label, before: slotText(ai[d.key]), after: slotText(slides.slots[d.key]) }));
  }, [slides, slotDefs]);

  const entryItems = useMemo<Item[]>(
    () =>
      entries
        .filter((e) => (e.draft ?? "").trim())
        .map((e) => ({ key: `${e.stage}.${e.field_key}`, title: `${stageName(e.stage)} · ${e.field_key}`, before: e.draft ?? "", after: e.current ?? "" })),
    [entries],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>AI 결과 검토 (AI 원본 → 팀 수정본)</CardTitle>
        <p className="text-sm text-muted-foreground">
          <del className="rounded bg-red-100 px-1 text-red-800">지운 글</del> <ins className="rounded bg-green-100 px-1 text-green-900 no-underline">새로 쓴 글</ins> · AI가 낸 것을 그대로 두었는지, 따져 보고 고쳤는지 봅니다.
        </p>
      </CardHeader>
      <CardContent className="space-y-6">
        <section className="space-y-2">
          <h4 className="flex flex-wrap items-baseline gap-2 font-bold">
            구현 태스크 (AI가 나눠 준 것) <Summary items={taskItems} />
          </h4>
          <DiffList items={taskItems} empty="AI로 태스크를 만들지 않았어요." />
        </section>
        <section className="space-y-2">
          <h4 className="flex flex-wrap items-baseline gap-2 font-bold">
            발표 자료 (AI 초안) <Summary items={slideItems} />
          </h4>
          <DiffList items={slideItems} empty="AI로 발표 자료 초안을 만들지 않았어요." />
        </section>
        <section className="space-y-2">
          <h4 className="flex flex-wrap items-baseline gap-2 font-bold">
            AI 질문을 받은 뒤 고쳐 쓴 글 <Summary items={entryItems} />
          </h4>
          <DiffList items={entryItems} empty="아직 AI 질문을 받은 칸이 없어요." />
        </section>
      </CardContent>
    </Card>
  );
}
