import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useEvent } from "@/hooks/useEvent";
import { useMe } from "@/hooks/useMe";
import { supabase } from "@/lib/supabase";
import { fmtTime } from "@/lib/utils";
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

  if (!open || !url) return <p className="text-muted-foreground">{label}은 선생님이 열어 주면 여기에 나타나요.</p>;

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

export function Checkin() {
  const { me } = useMe();
  if (!me) return null;
  return (
    <div className="space-y-6">
      <StageHeader stage="checkin" />
      <Section title="내 팀">
        <div className="text-2xl font-bold">
          {me.team.code} {me.team.name}
        </div>
        <div className="text-lg">{me.members.map((m) => `${m.name}${m.role === "대표" ? "(대표)" : ""}`).join(", ")}</div>
      </Section>
      <Section title="내 참가 코드" desc="설문에 적는 번호예요. 이름 대신 이 코드로 기록해요.">
        <div className="tabular text-6xl font-black tracking-wider text-primary">{me.participant.research_code ?? "-"}</div>
      </Section>
      <Section title="사전 설문">
        <SurveyBlock kind="pre" />
      </Section>
    </div>
  );
}
