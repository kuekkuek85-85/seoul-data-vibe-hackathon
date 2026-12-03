import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AutoField } from "@/components/AutoField";
import { ImageUpload } from "@/components/ImageUpload";
import { WriteFirst } from "@/components/WriteFirst";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useEntries } from "@/hooks/useEntries";
import { useMe } from "@/hooks/useMe";
import { useTeamTable } from "@/hooks/useTeamTable";
import { STAGE_MAP } from "@/lib/stages";
import { run, supabase } from "@/lib/supabase";
import { Section, StageHeader } from "./ui";

export type Check = { id: string; order: number; text: string; passed: boolean | null; checked_at: string | null };

/** 데이터 단계의 인사이트 문장을 기획서 첫 줄에 보여 준다 */
function InsightLine() {
  const { me } = useMe();
  const [insight, setInsight] = useState("");
  useEffect(() => {
    if (!me) return;
    supabase
      .from("entries")
      .select("current")
      .eq("team_id", me.team.id)
      .eq("stage", "data")
      .eq("field_key", "insight")
      .maybeSingle()
      .then(({ data }) => setInsight(data?.current ?? ""));
  }, [me]);
  return (
    <div className="rounded-md border-l-4 border-primary bg-primary/5 p-4">
      <div className="text-sm font-semibold text-primary">우리 인사이트 (데이터 단계에서 가져옴)</div>
      <div className="text-lg">{insight || "아직 데이터 단계에서 인사이트 문장을 쓰지 않았어요."}</div>
    </div>
  );
}

export function AcceptanceChecks() {
  const { me } = useMe();
  const { rows, reload } = useTeamTable<Check>("acceptance_checks", me?.team.id, { order: "order" });
  return (
    <div className="space-y-2">
      {rows.map((c, i) => (
        <div key={c.id} className="flex items-center gap-2">
          <span className="w-6 text-right font-bold tabular">{i + 1}</span>
          <Input
            defaultValue={c.text}
            placeholder="○○하면 ○○가 보인다"
            onBlur={(e) => e.target.value !== c.text && run(supabase.from("acceptance_checks").update({ text: e.target.value }).eq("id", c.id), reload)}
          />
          <Button size="icon" variant="ghost" aria-label="지우기" onClick={() => run(supabase.from("acceptance_checks").delete().eq("id", c.id), reload)}>
            <Trash2 />
          </Button>
        </div>
      ))}
      <Button
        variant="outline"
        onClick={() => run(supabase.from("acceptance_checks").insert({ team_id: me!.team.id, order: rows.length, text: "" }), reload)}
      >
        <Plus /> 확인 기준 추가
      </Button>
    </div>
  );
}

/** 동료 확인(선택): 다른 팀 1팀의 기획을 읽고 한 줄 코멘트 */
function PeerReview() {
  const { me } = useMe();
  const { rows: teams } = useTeamTable<{ id: string; code: string; name: string }>("teams", null, { order: "code", realtime: false });
  const [target, setTarget] = useState("");
  const [view, setView] = useState<{ entries: Record<string, string> } | null>(null);
  const [comment, setComment] = useState("");

  useEffect(() => {
    if (!target) return setView(null);
    supabase.rpc("peer_view", { p_team: target }).then(({ data }) => setView(data as { entries: Record<string, string> }));
  }, [target]);

  const send = async () => {
    if (!comment.trim() || !me) return;
    const { error } = await supabase.from("reviews").insert({
      team_id: target,
      stage: "plan",
      reviewer_type: "peer",
      reviewer_name: `${me.team.code} ${me.team.name}`,
      reviewer_team_id: me.team.id,
      comment: comment.trim(),
    });
    if (error) return toast.error("보내지 못했어요.");
    toast.success("코멘트를 보냈어요.");
    setComment("");
  };

  return (
    <div className="space-y-3">
      <select className="h-10 w-full rounded-md border bg-background px-3" value={target} onChange={(e) => setTarget(e.target.value)}>
        <option value="">다른 팀 고르기</option>
        {teams.filter((t) => t.id !== me?.team.id).map((t) => (
          <option key={t.id} value={t.id}>
            {t.code} {t.name}
          </option>
        ))}
      </select>
      {view && (
        <div className="space-y-1 rounded-md bg-muted p-3 text-sm">
          {Object.entries(view.entries ?? {}).map(([k, v]) => (
            <div key={k}>
              <b>{PLAN_LABELS[k] ?? k}</b>: {v}
            </div>
          ))}
          {Object.keys(view.entries ?? {}).length === 0 && <div>아직 쓴 내용이 없어요.</div>}
        </div>
      )}
      {target && (
        <div className="flex gap-2">
          <Textarea rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="좋은 점 하나, 궁금한 점 하나를 한 줄로" />
          <Button onClick={send}>보내기</Button>
        </div>
      )}
    </div>
  );
}

const PLAN_LABELS: Record<string, string> = {
  app_name: "앱 이름",
  one_liner: "한 줄 소개",
  scenario_1: "유저 시나리오 1",
  scenario_2: "유저 시나리오 2",
  features: "꼭 필요한 기능",
  data_plan: "데이터 활용 계획",
  insight: "인사이트",
};

export function Plan() {
  const { me } = useMe();
  const { rows: checks } = useTeamTable<Check>("acceptance_checks", me?.team.id, { order: "order" });
  const { value } = useEntries();
  const filledChecks = checks.filter((c) => c.text.trim()).length;
  const guardOk = ["guard_privacy", "guard_copyright", "guard_fair"].every((k) => value(k) === "yes");
  const missing = [
    ...(filledChecks < 3 ? [`확인 기준 ${3 - filledChecks}개 더`] : []),
    ...(!guardOk ? ["지켜야 할 것 체크"] : []),
  ];

  return (
    <div className="space-y-6">
      <StageHeader stage="plan" />
      <InsightLine />
      <Section title="앱 소개">
        <AutoField field="app_name" label="앱 이름" required multiline={false} />
        <AutoField field="one_liner" label="한 줄 소개" required multiline={false} placeholder="○○하는 사람을 위한 ○○ 앱" />
      </Section>
      <Section title="유저 시나리오" desc="누가, 언제, 어떤 상황에서, 앱으로 무엇을 하고, 무엇이 좋아지나요? (2개 이상)">
        <AutoField field="scenario_1" label="시나리오 1" required rows={4} />
        <AutoField field="scenario_2" label="시나리오 2" required rows={4} />
        <AutoField field="scenario_3" label="시나리오 3 (선택)" rows={3} />
      </Section>
      <Section title="화면 스케치" desc="손그림 사진을 올리거나 글로 설명해요 (화면 2-4개).">
        <AutoField field="screens" label="화면 설명" required rows={5} placeholder={"1. 첫 화면: ...\n2. 지도 화면: ..."} />
        <ImageUpload kind="sketch" max={4} label="스케치 사진" />
      </Section>
      <Section title="꼭 필요한 기능 3개" desc="중요한 순서대로 한 줄에 하나씩 써요.">
        <AutoField field="features" label="기능 (순위대로)" required rows={3} placeholder={"1. \n2. \n3. "} />
      </Section>
      <Section title="데이터 활용 계획" desc="앱이 어떤 데이터를, 어느 화면에서, 어떻게 보여 주거나 쓰나요?">
        <p className="rounded-md bg-warn/15 p-3 text-sm">
          추천: 정리한 CSV를 Lovable 앱에 넣어 쓰기. 공공 API를 앱에서 직접 부르면 인증키가 다른 사람에게 보일 수 있어요.
        </p>
        <AutoField field="data_plan" label="데이터 활용 계획" required rows={4} />
      </Section>
      <Section title="확인 기준 (테스트 케이스)" desc='"○○하면 ○○가 보인다" 형식으로 3개 이상. 디버깅과 심사 때 다시 써요.'>
        <AcceptanceChecks />
      </Section>
      <Section title="지켜야 할 것">
        <GuardCheck field="guard_privacy" label="개인정보를 앱에 넣거나 보여 주지 않아요" />
        <GuardCheck field="guard_copyright" label="데이터 출처를 앱에 표시해요 (저작권)" />
        <GuardCheck field="guard_fair" label="특정 지역이나 사람을 불공정하게 다루지 않아요" />
      </Section>
      <Section title="동료 확인 (선택)" desc="다른 팀 기획서를 읽고 한 줄 코멘트를 남겨요.">
        <PeerReview />
      </Section>
      <WriteFirst def={STAGE_MAP.plan} extraReady={{ ok: missing.length === 0, missing }} />
    </div>
  );
}

function GuardCheck({ field, label }: { field: string; label: string }) {
  const { value, save } = useEntries();
  const on = value(field) === "yes";
  return (
    <label className="flex items-center gap-2">
      <input type="checkbox" className="h-5 w-5" checked={on} onChange={() => save(field, on ? "" : "yes")} />
      {label}
    </label>
  );
}
