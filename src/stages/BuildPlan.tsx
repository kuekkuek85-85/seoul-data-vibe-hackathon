import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Copy, Plus, Sparkles, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { AutoField } from "@/components/AutoField";
import { WriteFirst } from "@/components/WriteFirst";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useEntries } from "@/hooks/useEntries";
import { useEvent } from "@/hooks/useEvent";
import { useMe } from "@/hooks/useMe";
import { useTeamTable } from "@/hooks/useTeamTable";
import { STAGE_MAP } from "@/lib/stages";
import { callFn, run, supabase } from "@/lib/supabase";
import type { Feedback } from "@/lib/types";
import { withEulReul } from "@/lib/utils";
import { Section, StageHeader } from "./ui";
import { ListOrdered, MessageSquareText } from "lucide-react";

export type Task = { id: string; order: number; title: string; detail: string | null; checks: string[]; done: boolean; ai_original: unknown };

export function TaskEditor() {
  const { me } = useMe();
  const { event } = useEvent();
  const { rows, reload } = useTeamTable<Task>("tasks", me?.team.id, { order: "order" });
  const [busy, setBusy] = useState(false);

  const generate = async () => {
    if (rows.length && !confirm("지금 태스크를 지우고 새로 만들까요? 팀이 고친 내용도 사라져요.")) return;
    setBusy(true);
    try {
      const res = await callFn<Feedback & { tasks?: Task[] }>("task-breakdown", {});
      if (res.blocked) toast(res.message);
      else toast.success("태스크를 만들었어요. 순서를 바꾸거나 고쳐 봐요.");
      await reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const upd = (id: string, patch: Partial<Task>) => run(supabase.from("tasks").update(patch).eq("id", id));
  const move = async (i: number, d: -1 | 1) => {
    const a = rows[i];
    const b = rows[i + d];
    if (!a || !b) return;
    await Promise.all([upd(a.id, { order: b.order }), upd(b.id, { order: a.order })]);
    await reload();
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button onClick={generate} disabled={busy || !event?.ai_enabled} variant="secondary">
          <Sparkles /> {busy ? "만드는 중..." : rows.length ? "기획서로 다시 만들기" : "기획서로 태스크 만들기"}
        </Button>
        <Button variant="outline" onClick={() => run(supabase.from("tasks").insert({ team_id: me!.team.id, order: rows.length, title: "" }), reload)}>
          <Plus /> 직접 추가
        </Button>
      </div>
      {rows.map((t, i) => (
        <div key={t.id} className="space-y-2 rounded-md border p-3">
          <div className="flex items-center gap-2">
            <span className="w-6 font-bold tabular">{i + 1}</span>
            <Input defaultValue={t.title} placeholder="태스크 제목" onBlur={(e) => e.target.value !== t.title && upd(t.id, { title: e.target.value })} />
            <Button size="icon" variant="ghost" onClick={() => move(i, -1)} aria-label="위로">
              <ArrowUp />
            </Button>
            <Button size="icon" variant="ghost" onClick={() => move(i, 1)} aria-label="아래로">
              <ArrowDown />
            </Button>
            <Button size="icon" variant="ghost" onClick={() => run(supabase.from("tasks").delete().eq("id", t.id), reload)} aria-label="지우기">
              <Trash2 />
            </Button>
          </div>
          <Textarea rows={2} defaultValue={t.detail ?? ""} placeholder="할 일" onBlur={(e) => e.target.value !== (t.detail ?? "") && upd(t.id, { detail: e.target.value })} />
          <Input
            defaultValue={(t.checks ?? []).join(" / ")}
            placeholder="확인 기준 (/ 로 나누기)"
            onBlur={(e) => upd(t.id, { checks: e.target.value.split("/").map((s) => s.trim()).filter(Boolean) })}
          />
        </div>
      ))}
    </div>
  );
}

/** Lovable 첫 프롬프트 자동 조립: 앱 소개 + 시나리오 + 화면 + 데이터 + 태스크 전체 + 하나씩 확인받으며 진행 */
function FirstPrompt() {
  const { me } = useMe();
  const { save, value } = useEntries();
  const { rows: tasks } = useTeamTable<Task>("tasks", me?.team.id, { order: "order" });
  const [plan, setPlan] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!me) return;
    supabase
      .from("entries")
      .select("stage, field_key, current")
      .eq("team_id", me.team.id)
      .in("stage", ["plan", "data"])
      .then(({ data }) => setPlan(Object.fromEntries((data ?? []).map((r) => [`${r.stage}.${r.field_key}`, r.current ?? ""]))));
  }, [me]);

  const assemble = async () => {
    if (value("first_prompt").trim() && !confirm("지금 쓴 첫 프롬프트를 새로 조립한 글로 바꿀까요?")) return;
    const list = tasks.filter((t) => t.title.trim());
    const NL = "\n";
    const taskLine = (t: Task, i: number) => {
      const checks = (t.checks ?? []).filter(Boolean);
      return `${i + 1}. ${t.title}${t.detail?.trim() ? `: ${t.detail.trim()}` : ""}${checks.length ? `${NL}   확인 기준: ${checks.join(", ")}` : ""}`;
    };
    const text = [
      `${withEulReul(plan["plan.app_name"] || "앱")} 만들어 줘. ${plan["plan.one_liner"] ?? ""}`,
      plan["data.insight"] ? `${NL}[만드는 이유]${NL}${plan["data.insight"]}` : "",
      `${NL}[사용 장면]${NL}${plan["plan.scenario_1"] ?? ""}`,
      `${NL}[화면]${NL}${plan["plan.screens"] ?? ""}`,
      `${NL}[데이터]${NL}${plan["plan.data_plan"] ?? ""}${NL}데이터는 내가 올리는 CSV 파일을 앱 안에 넣어서 써 줘. 화면에 데이터 출처를 표시해 줘.`,
      list.length ? `${NL}[만들 순서 (태스크)]${NL}${list.map(taskLine).join(NL)}` : "",
      [
        `${NL}[진행 방법]`,
        "- 한 번에 다 만들지 말고 1번 태스크부터 하나씩 만들어 줘.",
        "- 태스크 하나를 끝내면 멈추고, 무엇을 만들었는지와 확인 기준대로 확인하는 방법을 짧게 알려 줘.",
        '- 내가 확인하고 고칠 점을 말하면 먼저 고쳐 주고, "다음"이라고 하면 다음 태스크로 넘어가 줘.',
        "",
        "지금은 1번 태스크만 만들어 줘.",
      ].join(NL),
    ]
      .filter(Boolean)
      .join("\n");
    await save("first_prompt", text);
    toast.success("조립했어요. 팀이 읽고 고쳐 봐요.");
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={assemble}>
          <Wand2 /> 기획서로 첫 프롬프트 조립하기
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            navigator.clipboard.writeText(value("first_prompt"));
            toast.success("복사했어요. Lovable에 붙여 넣어요.");
          }}
        >
          <Copy /> 복사
        </Button>
      </div>
      <AutoField field="first_prompt" label="Lovable 첫 프롬프트" rows={14} />
    </div>
  );
}

export function BuildPlan() {
  const { me } = useMe();
  const { rows: tasks } = useTeamTable<Task>("tasks", me?.team.id);
  const { value } = useEntries();
  const missing = [
    ...(tasks.filter((t) => t.title.trim()).length < 1 ? ["구현 태스크"] : []),
    ...(!value("first_prompt").trim() ? ["첫 프롬프트"] : []),
  ];
  return (
    <div className="space-y-6">
      <StageHeader stage="build_plan" />
      <Section title="구현 태스크" icon={ListOrdered} desc="4~6개로 나눠요 · 순서 바꾸기, 고치기, 지우기 OK">
        <TaskEditor />
      </Section>
      <Section title="첫 프롬프트" icon={MessageSquareText} desc="조립 → 읽고 고치기 → 복사해서 Lovable에">
        <FirstPrompt />
      </Section>
      <WriteFirst def={STAGE_MAP.build_plan} extraReady={{ ok: missing.length === 0, missing }} />
    </div>
  );
}
