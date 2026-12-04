import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, KeyRound, LogIn, Mail, MousePointerClick } from "lucide-react";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { LectureSlide } from "@/components/LectureSlide";
import { useEvent } from "@/hooks/useEvent";
import { useMe } from "@/hooks/useMe";
import { supabase } from "@/lib/supabase";
import { Flow, Section, StageHeader, Tip } from "./ui";

/** 운영진 화면과 같은 장의 수업 슬라이드를 따라 보여 준다 */
function LectureFollow() {
  const { event } = useEvent();
  const slides = (event?.lecture_slides ?? []) as string[];
  if (!slides.length) {
    return <div className="rounded-lg bg-muted p-10 text-center text-xl font-semibold">선생님 화면을 봐 주세요</div>;
  }
  const idx = Math.min(event?.lecture_index ?? 0, slides.length - 1);
  return (
    <div className="space-y-2">
      <LectureSlide src={slides[idx]} alt={`수업 자료 ${idx + 1}`} />
      <div className="text-right text-sm text-muted-foreground tabular">
        {idx + 1} / {slides.length}
      </div>
    </div>
  );
}

/** 개인 실습 메모 (선택) */
function MyNote({ stage }: { stage: string }) {
  const { me } = useMe();
  const [note, setNote] = useState("");
  useEffect(() => {
    if (!me) return;
    supabase
      .from("morning_notes")
      .select("note")
      .eq("participant_id", me.participant.id)
      .eq("stage", stage)
      .maybeSingle()
      .then(({ data }) => setNote(data?.note ?? ""));
  }, [me, stage]);
  const save = async () => {
    if (!me) return;
    await supabase.from("morning_notes").upsert({ participant_id: me.participant.id, stage, note }, { onConflict: "participant_id,stage" });
  };
  return <Textarea rows={5} value={note} onChange={(e) => setNote(e.target.value)} onBlur={save} placeholder="알게 된 것 메모 (선택)" />;
}

export function MorningData() {
  return (
    <div className="space-y-6">
      <StageHeader stage="morning_data" />
      <LectureFollow />
      <Section title="실습 메모">
        <MyNote stage="morning_data" />
      </Section>
    </div>
  );
}

const OUTLOOK = "https://outlook.cloud.microsoft/mail/";

function CopyRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // 클립보드 권한이 없으면 숨은 칸으로 복사
      const ta = document.createElement("textarea");
      ta.value = value;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setDone(true);
    toast.success(`${label} 복사했어요. 붙여넣기(Ctrl+V) 하면 돼요.`);
    setTimeout(() => setDone(false), 2000);
  };
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border-2 border-dm-200 bg-white px-4 py-3">
      <span className="w-20 shrink-0 font-bold text-dm-700">{label}</span>
      <span className={"min-w-0 flex-1 break-all text-xl font-bold " + (mono ? "font-mono tracking-wide" : "")}>{value}</span>
      <Button size="lg" variant={done ? "outline" : "default"} onClick={copy}>
        {done ? <Check /> : <Copy />} {done ? "복사됨" : "복사"}
      </Button>
    </div>
  );
}

/** 학교 계정(Outlook) 아이디·비밀번호: Lovable 초대 메일을 여기서 받는다. 본인 것만 서버에서 받아 온다 */
function SchoolAccount() {
  const { me } = useMe();
  const [acc, setAcc] = useState<{ email: string; password: string | null } | null | undefined>(undefined);
  useEffect(() => {
    if (!me) return;
    supabase.rpc("my_school_account").then(({ data }) => setAcc((data as { email: string; password: string | null }) ?? null));
  }, [me]);
  if (acc === undefined) return null;
  if (!acc) return <Tip>내 학교 계정을 찾지 못했어요. 도움 요청을 눌러 주세요.</Tip>;
  return (
    <div className="space-y-4">
      <Flow
        steps={[
          { icon: Mail, title: "Outlook 열기", desc: "아래 파란 버튼" },
          { icon: LogIn, title: "학교 계정 로그인", desc: "아이디·비밀번호 복사" },
          { icon: MousePointerClick, title: "Lovable 메일", desc: "초대 버튼 누르기" },
          { icon: KeyRound, title: "이메일로 로그인", desc: "같은 아이디·비밀번호" },
        ]}
      />
      <div className="space-y-2">
        <CopyRow label="아이디" value={acc.email} mono />
        {acc.password && <CopyRow label="비밀번호" value={acc.password} mono />}
      </div>
      <Button size="lg" asChild>
        <a href={OUTLOOK} target="_blank" rel="noreferrer">
          <ExternalLink /> Outlook 메일 열기
        </a>
      </Button>
      <Tip>Lovable에서 로그인할 때는 <b>이메일로</b>를 고르고 위 아이디와 비밀번호를 그대로 넣어요.</Tip>
    </div>
  );
}

export function MorningLovable() {
  const { me, reload } = useMe();
  const accepted = me?.participant.lovable_invite_accepted;
  return (
    <div className="space-y-6">
      <StageHeader stage="morning_lovable" />
      <LectureFollow />
      <Section title="내 학교 계정으로 초대 받기" desc="Outlook 메일함에 Lovable 초대 메일이 와 있어요">
        <SchoolAccount />
      </Section>
      <Section title="Lovable 초대 확인" desc="메일함 → 초대 메일 → 수락">
        <Button
          size="lg"
          variant={accepted ? "outline" : "accent"}
          onClick={async () => {
            await supabase.rpc("set_lovable_accepted", { p_value: !accepted });
            await reload();
            if (!accepted) toast.success("좋아요, 확인했어요.");
          }}
        >
          {accepted ? "수락했어요 (다시 누르면 취소)" : "Lovable 초대 메일 수락했어요"}
        </Button>
      </Section>
      <Section title="실습 메모">
        <MyNote stage="morning_lovable" />
      </Section>
    </div>
  );
}
