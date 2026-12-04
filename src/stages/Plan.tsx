import { useEffect, useState } from "react";
import { Database, ListChecks, Monitor, Plus, ShieldCheck, Star, Trash2, Users } from "lucide-react";
import { AutoField } from "@/components/AutoField";
import { ImageUpload } from "@/components/ImageUpload";
import { WriteFirst } from "@/components/WriteFirst";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useEntries } from "@/hooks/useEntries";
import { useMe } from "@/hooks/useMe";
import { useTeamTable } from "@/hooks/useTeamTable";
import { STAGE_MAP } from "@/lib/stages";
import { run, supabase } from "@/lib/supabase";
import { Section, StageHeader, Tip } from "./ui";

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
      <div className="text-sm font-semibold text-primary">우리 인사이트</div>
      <div className="text-lg">{insight || "아직 없어요. 데이터 단계에서 써요."}</div>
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

export function Plan() {
  const { me } = useMe();
  const { rows: checks } = useTeamTable<Check>("acceptance_checks", me?.team.id, { order: "order" });
  const { value } = useEntries();
  const filledChecks = checks.filter((c) => c.text.trim()).length;
  const guardOk = ["guard_privacy", "guard_copyright", "guard_fair"].every((k) => value(k) === "yes");
  const missing = [
    ...(filledChecks < 3 ? [`확인 기준 ${3 - filledChecks}개 더`] : []),
    ...(!guardOk ? ["지켜야 할 것 표시"] : []),
  ];

  return (
    <div className="space-y-6">
      <StageHeader stage="plan" />
      <InsightLine />
      <Section title="앱 소개">
        <AutoField field="app_name" label="앱 이름" required multiline={false} />
        <AutoField field="one_liner" label="한 줄 소개" required multiline={false} placeholder="○○하는 사람을 위한 ○○ 앱" />
      </Section>
      <Section title="사용 장면" icon={Users} desc="누가 · 언제 · 어떤 상황 · 무엇을 · 뭐가 좋아지나 (2개 이상)">
        <AutoField field="scenario_1" label="장면 1" required rows={4} />
        <AutoField field="scenario_2" label="장면 2" required rows={4} />
        <AutoField field="scenario_3" label="장면 3 (선택)" rows={3} />
      </Section>
      <Section title="화면 스케치" icon={Monitor} desc="손그림 사진 또는 글 (화면 2~4개)">
        <AutoField field="screens" label="화면 설명" required rows={5} placeholder={"1. 첫 화면: ...\n2. 지도 화면: ..."} />
        <ImageUpload kind="sketch" max={4} label="스케치 사진" />
      </Section>
      <Section title="꼭 필요한 기능 3개" icon={Star} desc="중요한 순서로, 한 줄에 하나씩">
        <AutoField field="features" label="기능 (순위대로)" required rows={3} placeholder={"1. \n2. \n3. "} />
      </Section>
      <Section title="데이터 사용 계획" icon={Database} desc="어떤 데이터를 · 어느 화면에서 · 어떻게">
        <Tip>CSV를 앱에 넣어 쓰는 게 안전해요 (API 키가 노출될 수 있어요)</Tip>
        <AutoField field="data_plan" label="데이터 사용 계획" required rows={4} />
      </Section>
      <Section title="확인 기준" icon={ListChecks} desc={<>"<b>○○하면 ○○가 보인다</b>" 3개 이상 · 디버깅 때 다시 써요</>}>
        <AcceptanceChecks />
      </Section>
      <Section title="지켜야 할 것" icon={ShieldCheck}>
        <GuardCheck field="guard_privacy" label="개인정보를 앱에 넣거나 보여 주지 않아요" />
        <GuardCheck field="guard_copyright" label="데이터 출처를 앱에 표시해요 (저작권)" />
        <GuardCheck field="guard_fair" label="특정 지역이나 사람을 불공정하게 다루지 않아요" />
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
