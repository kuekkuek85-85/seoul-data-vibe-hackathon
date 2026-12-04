import { useEffect, useMemo, useState, type ReactNode } from "react";
import { celebrate } from "@/components/Motion";
import { motion } from "framer-motion";
import { Bot, CheckCircle2, Lock, MessageCircleQuestion, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useEntries } from "@/hooks/useEntries";
import { useMe } from "@/hooks/useMe";
import { useEvent } from "@/hooks/useEvent";
import { useTeamTable } from "@/hooks/useTeamTable";
import { callFn, run, supabase } from "@/lib/supabase";
import { checkText, checkWhy, type StageDef } from "@/lib/stages";
import type { Feedback, StageState } from "@/lib/types";
import { cn } from "@/lib/utils";

type Review = { id: string; stage: string; reviewer_type: string; reviewer_name: string | null; verdict: string | null; comment: string | null; created_at: string };
type AiLog = { id: string; stage: string; output: Feedback; ok: boolean; created_at: string };

/** 팀의 단계 상태 */
export function useStageState(stage: string) {
  const { me } = useMe();
  const { rows, reload } = useTeamTable<StageState & { id: string }>("team_stage_state", me?.team.id ?? undefined);
  const state = rows.find((r) => r.stage === stage) ?? null;
  return { state, reload };
}

/**
 * "먼저 쓰고, 그다음 AI" (PRD 3-1)
 * 1 직접 쓰기 -> 2 자기 점검 -> 3 AI 피드백(질문만) -> 4 고쳐 쓰기 -> 5 멘토 확인 -> 6 완료
 * 필수 칸을 다 채우고 자기 점검을 마쳐야 AI 버튼이 열린다.
 */
export function WriteFirst({
  def,
  extraReady = { ok: true, missing: [] },
  extraDone = { ok: true, missing: [] },
  selfCheckElsewhere,
  aiLabel = "AI에게 질문 받기",
}: {
  def: StageDef;
  /** 필수 칸 외에 AI 전에 갖춰야 할 것 (예: 출처 카드 1개) */
  extraReady?: { ok: boolean; missing: string[] };
  /** 완료 전에 갖춰야 할 것 */
  extraDone?: { ok: boolean; missing: string[] };
  /** 자기 점검을 다른 곳(예: 데이터 '살펴보기' 탭)에서 할 때: 완료 여부와 대신 보여 줄 안내 */
  selfCheckElsewhere?: { ok: boolean; content: ReactNode };
  aiLabel?: string;
}) {
  const { me } = useMe();
  const { event } = useEvent();
  const { value, loaded, flushAll } = useEntries();
  const { state, reload: reloadState } = useStageState(def.key);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);

  const { rows: reviews } = useTeamTable<Review>("reviews", me?.team.id ?? undefined, { filter: { stage: def.key }, order: "created_at", ascending: false });
  const { rows: logs, reload: reloadLogs } = useTeamTable<AiLog>("ai_feedback_logs", me?.team.id ?? undefined, { filter: { stage: def.key }, order: "created_at", ascending: false });
  const latestAi = logs.find((l) => l.ok)?.output;
  const aiCount = logs.filter((l) => l.ok).length;
  const mentorLatest = reviews.find((r) => r.reviewer_type === "mentor");

  useEffect(() => {
    if (state?.self_checks) setChecks(state.self_checks);
  }, [state?.self_checks]);

  const missing = useMemo(() => {
    if (!loaded) return [];
    return (def.required ?? []).filter((k) => !value(k).trim());
  }, [def.required, value, loaded]);

  const selfList = def.selfChecks ?? [];
  const selfDone = selfCheckElsewhere ? selfCheckElsewhere.ok : selfList.every((_, i) => checks[i]);
  const writeOk = missing.length === 0 && extraReady.ok;
  const aiUnlocked = writeOk && selfDone;
  const mentorOk = !def.mentorRequired || mentorLatest?.verdict === "ok";
  const canFinish = writeOk && selfDone && (!def.aiFn || aiCount > 0 || !event?.ai_enabled) && mentorOk && extraDone.ok;
  const done = state?.status === "done";

  const toggle = async (i: number) => {
    const next = { ...checks, [i]: !checks[i] };
    setChecks(next);
    await run(supabase.rpc("set_stage_state", { p_stage: def.key, p_status: done ? "done" : "in_progress", p_self_checks: next }), reloadState);
  };

  const askAi = async () => {
    if (!def.aiFn) return;
    setBusy(true);
    setBlockedMsg(null);
    try {
      // 방금 쓴 글이 아직 저장 대기 중이면 먼저 저장을 끝낸다 -> AI가 화면의 글과 같은 글을 본다
      await flushAll();
      const res = await callFn<Feedback>(def.aiFn, { stage: def.key });
      if (res.blocked) setBlockedMsg(res.message ?? "지금은 AI를 쓸 수 없어요.");
      else toast.success("질문이 왔어요. 읽고 팀이 직접 고쳐 봐요.");
      await reloadLogs();
    } catch (e) {
      setBlockedMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    if (!(await run(supabase.rpc("set_stage_state", { p_stage: def.key, p_status: done ? "in_progress" : "done", p_self_checks: checks }), reloadState))) return;
    if (!done) {
      toast.success("좋아요, 이 단계 끝! 다음 단계가 열리면 바로 넘어가요.");
      celebrate();
    }
  };

  const steps = [
    { label: "직접 쓰기", ok: writeOk },
    { label: "자기 점검", ok: selfDone },
    ...(def.aiFn ? [{ label: "AI 질문", ok: aiCount > 0 }] : []),
    ...(def.aiFn ? [{ label: "고쳐 쓰기", ok: aiCount > 0 }] : []),
    ...(def.mentorRequired ? [{ label: "멘토 확인", ok: mentorOk }] : []),
    { label: "완료", ok: done },
  ];

  return (
    <Card className="border-primary/30">
      <CardHeader className="pb-3">
        <CardTitle>점검하고 마무리하기</CardTitle>
        <ol className="flex flex-wrap gap-2 pt-1">
          {steps.map((s, i) => (
            <li key={s.label} className={cn("flex items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold", s.ok ? "bg-ok text-ok-foreground" : "bg-muted text-muted-foreground")}>
              {i + 1}. {s.label}
            </li>
          ))}
        </ol>
      </CardHeader>
      <CardContent className="space-y-5">
        {(missing.length > 0 || !extraReady.ok) && (
          <p className="rounded-md bg-warn/20 p-3 text-sm">
            아직 남은 것: {[...(missing.length > 0 ? [`필수 칸(*) ${missing.length}개`] : []), ...extraReady.missing].join(", ")}
          </p>
        )}

        {selfCheckElsewhere && (
          <section>
            <h4 className="mb-2 font-bold">자기 점검</h4>
            {selfCheckElsewhere.content}
          </section>
        )}

        {!selfCheckElsewhere && selfList.length > 0 && (
          <section>
            <h4 className="mb-2 font-bold">자기 점검</h4>
            <ul className="space-y-2">
              {selfList.map((c, i) => (
                <li key={checkText(c)}>
                  <label className="flex cursor-pointer items-start gap-2">
                    <input type="checkbox" className="mt-1 h-5 w-5" checked={!!checks[i]} onChange={() => toggle(i)} />
                    <span>
                      {checkText(c)}
                      {checkWhy(c) && <span className="block text-sm text-muted-foreground">{checkWhy(c)}</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        )}

        {def.aiFn && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={askAi} disabled={!aiUnlocked || busy || !event?.ai_enabled} variant="secondary">
                {aiUnlocked ? <Bot /> : <Lock />}
                {busy ? "AI가 읽는 중..." : aiLabel}
              </Button>
              <span className="text-sm text-muted-foreground">
                {!event?.ai_enabled
                  ? "지금은 AI가 꺼져 있어요."
                  : !aiUnlocked
                    ? "직접 쓰기 + 자기 점검 후 열려요"
                    : `이 단계에서 ${aiCount}번 썼어요 (최대 ${event?.ai_limits?.per_stage ?? 5}번)`}
              </span>
            </div>
            {blockedMsg && <p className="rounded-md bg-muted p-3 text-sm">{blockedMsg}</p>}
            {latestAi && (
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rounded-md border bg-secondary/40 p-4">
                <div className="mb-2 flex items-center gap-2 text-sm font-bold">
                  <MessageCircleQuestion className="h-4 w-4" /> AI가 남긴 질문 - 답은 팀이 직접 써요
                </div>
                <ul className="list-disc space-y-1.5 pl-5">
                  {latestAi.items?.map((it, i) => (
                    <li key={i}>
                      {it.type === "missing" && <Badge variant="warn" className="mr-1.5">빠진 점</Badge>}
                      {it.text}
                    </li>
                  ))}
                </ul>
                {latestAi.good && <p className="mt-2 text-sm text-ok">잘한 점: {latestAi.good}</p>}
              </motion.div>
            )}
          </section>
        )}

        {reviews.filter((r) => r.reviewer_type === "mentor" || r.reviewer_type === "peer").length > 0 && (
          <section>
            <h4 className="mb-2 flex items-center gap-1.5 font-bold">
              <UserCheck className="h-4 w-4" /> 멘토 확인
            </h4>
            <ul className="space-y-1.5 text-sm">
              {reviews
                .filter((r) => r.reviewer_type === "mentor" || r.reviewer_type === "peer")
                .map((r) => (
                  <li key={r.id} className="rounded-md bg-muted p-2">
                    <Badge variant={r.verdict === "ok" ? "ok" : r.verdict === "again" ? "warn" : "secondary"} className="mr-2">
                      {r.reviewer_type === "mentor" ? (r.verdict === "ok" ? "확인" : "한 번 더") : "동료"}
                    </Badge>
                    <b>{r.reviewer_name}</b> {r.comment}
                  </li>
                ))}
            </ul>
          </section>
        )}
        {def.mentorRequired && (
          <MentorFeedbackLog stage={def.key} teamId={me?.team.id} needed={!mentorOk} />
        )}

        <div className="flex flex-wrap items-center gap-3 border-t pt-4">
          <Button onClick={finish} disabled={!done && !canFinish} variant={done ? "outline" : "default"} size="lg">
            <CheckCircle2 /> {done ? "완료 취소하고 더 고치기" : "이 단계 완료"}
          </Button>
          {!done && !canFinish && extraDone.missing.length > 0 && (
            <span className="text-sm text-muted-foreground">남은 것: {extraDone.missing.join(", ")}</span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * 멘토는 플랫폼에 들어오지 않고 돌아다니며 말로 피드백한다.
 * 팀이 들은 내용을 직접 기록한다 (연구 데이터로 reviews에 mentor로 남음).
 */
function MentorFeedbackLog({ stage, teamId, needed }: { stage: string; teamId?: string; needed: boolean }) {
  const [name, setName] = useState("");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async (verdict: "ok" | "again") => {
    if (!teamId) return;
    if (!name.trim() || !comment.trim()) return toast("멘토 선생님 이름과 들은 내용을 적어 주세요.");
    setBusy(true);
    const { error } = await supabase.from("reviews").insert({
      team_id: teamId,
      stage,
      reviewer_type: "mentor",
      reviewer_name: name.trim(),
      verdict,
      comment: comment.trim(),
    });
    setBusy(false);
    if (error) return toast.error("기록하지 못했어요. 다시 눌러 볼까요?");
    setComment("");
    toast.success(verdict === "ok" ? "멘토 확인을 기록했어요." : "기록했어요. 들은 내용으로 고쳐 봐요.");
  };
  return (
    <section className="space-y-2 rounded-md border p-3">
      <h4 className="font-bold">멘토 선생님 피드백 기록</h4>
      <p className="text-sm text-muted-foreground">
        {needed
          ? "멘토 선생님께 기획서를 보여 드려요 · 손 들기 또는 '도움 요청 > 기획'"
          : "더 받은 피드백도 적어 둬요"}
      </p>
      <div className="flex flex-wrap gap-2">
        <Input className="w-40" value={name} onChange={(e) => setName(e.target.value)} placeholder="멘토 선생님 이름" />
        <Input className="min-w-[220px] flex-1" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="들은 피드백을 한 줄로" />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => send("ok")} disabled={busy}>
          확인받았어요
        </Button>
        <Button size="sm" variant="secondary" onClick={() => send("again")} disabled={busy}>
          한 번 더 고치래요
        </Button>
      </div>
    </section>
  );
}

/** 완료 버튼만 있는 간단한 단계용 */
export function SimpleDone({ stage, ready = true, missing = [] as string[] }: { stage: string; ready?: boolean; missing?: string[] }) {
  const { state, reload } = useStageState(stage);
  const done = state?.status === "done";
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        size="lg"
        variant={done ? "outline" : "default"}
        disabled={!done && !ready}
        onClick={async () => {
          if ((await run(supabase.rpc("set_stage_state", { p_stage: stage, p_status: done ? "in_progress" : "done" }), reload)) && !done) celebrate();
        }}
      >
        <CheckCircle2 /> {done ? "완료 취소" : "이 단계 완료"}
      </Button>
      {!ready && missing.length > 0 && <span className="text-sm text-muted-foreground">남은 것: {missing.join(", ")}</span>}
    </div>
  );
}
