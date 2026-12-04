import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { STAGES, stageName } from "@/lib/stages";
import { publicUrl, supabase } from "@/lib/supabase";
import { MemberContribution } from "./MemberContribution";
import { fmtTime } from "@/lib/utils";

type Bundle = {
  team: { id: string; code: string; name: string; result_url: string | null } | null;
  entries: { stage: string; field_key: string; draft: string | null; current: string | null; draft_locked: boolean }[];
  sources: { id: string; title: string; site: string | null; provider: string | null; period: string | null; url: string | null }[];
  datasets: { id: string; file_name: string | null; row_count: number | null; column_notes: Record<string, { meaning?: string; unit?: string }> }[];
  charts: { id: string; kind: string; storage_path: string; caption: string | null }[];
  verifications: { id: string; ai_claim: string | null; found_value: string | null; location: string | null; matched: boolean | null }[];
  checks: { id: string; text: string; passed: boolean | null }[];
  prompts: { id: string; n: number; prompt: string; result: string | null; review_note: string | null; created_at: string }[];
  bugs: { id: string; symptom: string; repro: string | null; cause_guess: string | null; result: string | null }[];
  reviews: { id: string; stage: string; reviewer_type: string; reviewer_name: string | null; verdict: string | null; comment: string | null; created_at: string }[];
  ai: { id: string; stage: string; fn: string; output: { items?: { text: string }[] }; created_at: string; ok: boolean }[];
  tasks: { id: string; title: string; done: boolean }[];
  cheers: { id: string; text: string; created_at: string }[];
};

export async function loadBundle(teamId: string): Promise<Bundle> {
  const q = (t: string, order = "created_at") => supabase.from(t).select("*").eq("team_id", teamId).order(order);
  const [team, entries, sources, datasets, charts, verifications, checks, prompts, bugs, reviews, ai, tasks, cheers] = await Promise.all([
    supabase.from("teams").select("id, code, name, result_url").eq("id", teamId).single(),
    q("entries"),
    q("data_sources"),
    q("datasets"),
    q("charts"),
    q("verifications"),
    q("acceptance_checks", "order"),
    q("prompt_logs", "n"),
    q("bug_cards"),
    q("reviews"),
    q("ai_feedback_logs"),
    q("tasks", "order"),
    q("cheers"),
  ]);
  return {
    team: team.data,
    entries: entries.data ?? [],
    sources: sources.data ?? [],
    datasets: datasets.data ?? [],
    charts: charts.data ?? [],
    verifications: verifications.data ?? [],
    checks: checks.data ?? [],
    prompts: prompts.data ?? [],
    bugs: bugs.data ?? [],
    reviews: reviews.data ?? [],
    ai: ai.data ?? [],
    tasks: tasks.data ?? [],
    cheers: cheers.data ?? [],
  } as Bundle;
}

const BUCKET: Record<string, string> = { chart: "charts", sketch: "sketches", capture: "captures" };

/**
 * 팀의 모든 기록. 운영진(초안·수정본·AI 이력 포함), 멘토(피드백 남기기), 심사위원(작품 보기)이 같이 쓴다.
 */
export function TeamDetail({
  teamId,
  mode,
  reviewerName,
}: {
  teamId: string;
  mode: "admin" | "mentor" | "judge";
  reviewerName?: string | null;
}) {
  const [b, setB] = useState<Bundle | null>(null);
  const reload = () => loadBundle(teamId).then(setB);
  useEffect(() => {
    setB(null);
    reload();
  }, [teamId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!b) return <p className="text-muted-foreground">불러오는 중...</p>;
  const ent = (stage: string, key: string) => b.entries.find((e) => e.stage === stage && e.field_key === key)?.current ?? "";
  const showDraft = mode !== "judge";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-2xl font-extrabold">
          {b.team?.code} {b.team?.name}
        </h2>
        {b.team?.result_url && (
          <Button asChild size="sm">
            <a href={b.team.result_url} target="_blank" rel="noreferrer">
              결과 앱 열기
            </a>
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={reload}>
          새로 고침
        </Button>
      </div>

      {mode === "admin" && <MemberContribution teamId={teamId} refreshKey={b} />}

      <Card className="border-primary/40">
        <CardContent className="p-4">
          <div className="text-sm font-semibold text-primary">인사이트</div>
          <div className="text-lg">{ent("data", "insight") || "-"}</div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>데이터</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div>
            <b>출처 카드</b>
            <ul className="list-disc pl-5">
              {b.sources.map((s) => (
                <li key={s.id}>
                  {s.title} ({s.site ?? "-"}, {s.provider ?? "-"}, {s.period ?? "-"}) {s.url && <a className="text-primary underline" href={s.url} target="_blank" rel="noreferrer">링크</a>}
                </li>
              ))}
            </ul>
          </div>
          {b.datasets.map((d) => (
            <div key={d.id}>
              <b>{d.file_name}</b> ({d.row_count}행) - 열 설명:{" "}
              {Object.entries(d.column_notes ?? {})
                .filter(([, v]) => v?.meaning)
                .map(([k, v]) => `${k}=${v.meaning}${v.unit ? `(${v.unit})` : ""}`)
                .join(", ")}
            </div>
          ))}
          <div>
            <b>AI 결과 검증</b>
            <ul className="list-disc pl-5">
              {b.verifications.map((v) => (
                <li key={v.id}>
                  AI: {v.ai_claim} / 원본: {v.found_value} ({v.location}) {v.matched == null ? "" : v.matched ? <Badge variant="ok">일치</Badge> : <Badge variant="destructive">불일치</Badge>}
                </li>
              ))}
            </ul>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {b.charts.map((c) => (
              <figure key={c.id}>
                <img src={publicUrl(BUCKET[c.kind] ?? "charts", c.storage_path)} alt={c.caption ?? ""} className="aspect-video w-full rounded border bg-muted object-contain" />
                <figcaption className="text-xs">
                  [{c.kind === "chart" ? "그래프" : c.kind === "sketch" ? "스케치" : "캡처"}] {c.caption}
                </figcaption>
              </figure>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>단계별 기록 {showDraft && <span className="text-sm font-normal text-muted-foreground">(초안 → 수정본)</span>}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {STAGES.filter((s) => b.entries.some((e) => e.stage === s.key)).map((s) => (
            <div key={s.key}>
              <div className="mb-1 font-bold">{s.name}</div>
              <div className="space-y-2">
                {b.entries
                  .filter((e) => e.stage === s.key && (e.current ?? "").trim())
                  .map((e) => (
                    <div key={e.field_key} className="rounded-md bg-muted/60 p-2 text-sm">
                      <div className="text-xs font-semibold text-muted-foreground">{e.field_key}</div>
                      {showDraft && e.draft_locked && e.draft !== e.current && (
                        <div className="mb-1 whitespace-pre-wrap text-muted-foreground line-through decoration-1">{e.draft}</div>
                      )}
                      <div className="whitespace-pre-wrap">{e.current}</div>
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>확인 기준 · 태스크</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              통과 {b.checks.filter((c) => c.passed).length} / {b.checks.length}
              <ul className="list-disc pl-5">
                {b.checks.map((c) => (
                  <li key={c.id}>
                    {c.text} {c.passed == null ? "" : c.passed ? "✓" : "✗"}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              태스크 {b.tasks.filter((t) => t.done).length} / {b.tasks.length}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>버그 카드 ({b.bugs.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {b.bugs.map((x) => (
              <div key={x.id} className="rounded bg-muted/60 p-2">
                <b>{x.symptom}</b> · 원인: {x.cause_guess ?? "-"} · 결과: {x.result ?? "-"}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {b.cheers.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>받은 응원·질문 ({b.cheers.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            {b.cheers.map((c) => (
              <div key={c.id} className="rounded bg-muted/60 p-2">
                {c.text} <span className="text-xs text-muted-foreground">{fmtTime(c.created_at)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>
            프롬프트 기록 ({b.prompts.length}){" "}
            <span className="text-sm font-normal text-muted-foreground">
              됐다 {b.prompts.filter((p) => p.result === "ok").length} · 일부 {b.prompts.filter((p) => p.result === "partial").length} · 안 됐다{" "}
              {b.prompts.filter((p) => p.result === "fail").length}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="max-h-96 space-y-2 overflow-auto text-sm">
          {b.prompts.map((p) => (
            <div key={p.id} className="rounded bg-muted/60 p-2">
              <b>#{p.n}</b> {fmtTime(p.created_at)} · {p.result ?? "-"}
              <div className="line-clamp-3 whitespace-pre-wrap">{p.prompt}</div>
              {p.review_note && <div className="text-muted-foreground">고친 점: {p.review_note}</div>}
            </div>
          ))}
        </CardContent>
      </Card>

      {mode !== "judge" && (
        <Card>
          <CardHeader>
            <CardTitle>검토 이력 (자기·AI·멘토)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {b.reviews.map((r) => (
              <div key={r.id} className="rounded bg-muted/60 p-2">
                <Badge variant="secondary" className="mr-2">
                  {stageName(r.stage)}
                </Badge>
                <b>{r.reviewer_type === "ai" ? "AI" : r.reviewer_name}</b> {r.verdict && <Badge variant={r.verdict === "ok" ? "ok" : "warn"}>{r.verdict === "ok" ? "확인" : "한 번 더"}</Badge>}
                <div className="whitespace-pre-wrap">{r.comment}</div>
                <div className="text-xs text-muted-foreground">{fmtTime(r.created_at)}</div>
              </div>
            ))}
            <MentorReview teamId={teamId} name={reviewerName ?? "운영진"} onDone={reload} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/** 멘토 '확인' / '한 번 더' + 코멘트 */
function MentorReview({ teamId, name, onDone }: { teamId: string; name: string; onDone: () => void }) {
  const [stage, setStage] = useState("plan");
  const [comment, setComment] = useState("");
  const send = async (verdict: "ok" | "again") => {
    const { error } = await supabase.from("reviews").insert({ team_id: teamId, stage, reviewer_type: "mentor", reviewer_name: name, verdict, comment: comment.trim() || null });
    if (error) return toast.error("저장 못 했어요.");
    toast.success("남겼어요.");
    setComment("");
    onDone();
  };
  return (
    <div className="mt-3 space-y-2 rounded-md border p-3">
      <div className="font-bold">멘토 피드백 남기기</div>
      <div className="flex flex-wrap gap-2">
        <select className="h-10 rounded-md border bg-background px-3" value={stage} onChange={(e) => setStage(e.target.value)}>
          {STAGES.filter((s) => ["idea", "data", "plan", "build_plan", "build", "debug"].includes(s.key)).map((s) => (
            <option key={s.key} value={s.key}>
              {s.name}
            </option>
          ))}
        </select>
        <Input className="flex-1" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="한 줄 코멘트" />
        <Button onClick={() => send("ok")}>확인</Button>
        <Button variant="secondary" onClick={() => send("again")}>
          한 번 더
        </Button>
      </div>
    </div>
  );
}
