import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useEvent } from "@/hooks/useEvent";
import { useMe } from "@/hooks/useMe";
import { supabase } from "@/lib/supabase";
import { fmtTime, teamLabel } from "@/lib/utils";
import { TRAINING_POST_TASK, TRAINING_PRE_TASK, TRAINING_SCHEDULE } from "@/lib/training";
import { Section, StageHeader } from "./ui";

/** 설문 링크의 {code} 자리를 참가 코드로 바꾼다 (구글 설문 사전 입력 URL) */
export const surveyUrl = (url: string | null, code: string | null) => (url ?? "").replaceAll("{code}", encodeURIComponent(code ?? ""));

export function SurveyBlock({ kind }: { kind: "pre" | "post" }) {
  const { event } = useEvent();
  const { me, reload } = useMe();
  if (!event || !me) return null;
  const url = kind === "pre" ? event.pre_survey_url : event.post_survey_url;
  const open = kind === "pre" ? event.pre_survey_open : event.post_survey_open;
  const doneAt = kind === "pre" ? me.participant.pre_survey_done_at : me.participant.post_survey_done_at;
  const label = kind === "pre" ? "사전 설문" : "사후 설문";

  if (!open || !url) return <p className="text-muted-foreground">{label}은 선생님이 열면 나타나요</p>;

  const mark = async () => {
    await supabase.rpc("mark_survey", { p_kind: kind });
    await reload();
    toast.success("고마워요! 기록했어요.");
  };

  return (
    <div className="space-y-3">
      <p>
        설문 첫 문항에 참가 코드 <b className="text-primary">{me.participant.research_code}</b>를 적어 주세요.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button asChild size="lg">
          <a href={surveyUrl(url, me.participant.research_code)} target="_blank" rel="noreferrer">
            <ExternalLink /> {label} 열기
          </a>
        </Button>
        <Button size="lg" variant={doneAt ? "outline" : "accent"} onClick={mark} disabled={!!doneAt}>
          {doneAt ? `냈어요 (${fmtTime(doneAt)})` : "설문 냈어요"}
        </Button>
      </div>
    </div>
  );
}

/** 교사 연수: 참가 코드·설문 대신 연수 일정과 사전·사후 과제 */
function TrainingInfo() {
  return (
    <>
      <Section title="오늘 연수 흐름 (60분)">
        <ol className="space-y-2">
          {TRAINING_SCHEDULE.map((s) => (
            <li key={s.time} className="flex gap-3 rounded-lg border p-3">
              <span className="tabular w-20 shrink-0 font-bold text-dm-700">{s.time}</span>
              <div>
                <div className="font-bold">{s.title}</div>
                <div className="text-sm text-muted-foreground">{s.detail}</div>
              </div>
            </li>
          ))}
        </ol>
      </Section>
      <div className="grid gap-6 md:grid-cols-2">
        <Section title="사전 과제" desc="연수 전에 해 오면 좋아요">
          <ul className="list-disc space-y-1 pl-5">{TRAINING_PRE_TASK.map((t) => <li key={t}>{t}</li>)}</ul>
        </Section>
        <Section title="사후 과제" desc="연수 2차시 몫, 편한 때 해요">
          <ul className="list-disc space-y-1 pl-5">{TRAINING_POST_TASK.map((t) => <li key={t}>{t}</li>)}</ul>
        </Section>
      </div>
    </>
  );
}

export function Checkin() {
  const { me } = useMe();
  const { event } = useEvent();
  if (!me) return null;
  if (event?.is_training)
    return (
      <div className="space-y-6">
        <StageHeader stage="checkin" />
        <Section title="내 팀">
          <div className="text-2xl font-bold">{teamLabel(me.team)}</div>
          <div className="text-lg">{me.members.map((m) => `${m.name}${m.role === "대표" ? "(대표)" : ""}`).join(", ")}</div>
        </Section>
        <TrainingInfo />
      </div>
    );
  return (
    <div className="space-y-6">
      <StageHeader stage="checkin" />
      <Section title="내 팀">
        <div className="text-2xl font-bold">
          {teamLabel(me.team)}
        </div>
        <div className="text-lg">{me.members.map((m) => `${m.name}${m.role === "대표" ? "(대표)" : ""}`).join(", ")}</div>
      </Section>
      <Section title="내 참가 코드" desc="설문에 이름 대신 이 코드를 적어요">
        <div className="tabular text-6xl font-black tracking-wider text-primary">{me.participant.research_code ?? "-"}</div>
      </Section>
      <Section title="사전 설문">
        <SurveyBlock kind="pre" />
      </Section>
    </div>
  );
}
