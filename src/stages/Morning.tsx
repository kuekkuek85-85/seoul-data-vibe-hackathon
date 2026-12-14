import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Copy, Download, ExternalLink, FileSpreadsheet, KeyRound, LogIn, Mail, Maximize, MousePointerClick } from "lucide-react";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useEvent } from "@/hooks/useEvent";
import { useMe } from "@/hooks/useMe";
import { publicUrl, supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { TRAINING_SLIDES } from "@/lib/training";
import { Flow, Section, StageHeader, Tip } from "./ui";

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

/* 오전 세션 1 강의 자료: 저장소 lecture/morning-data 에 올려 둔 슬라이드 29장과 실습 CSV */
const DATA_SLIDES = Array.from({ length: 29 }, (_, i) => publicUrl("lecture", `morning-data/slides/${String(i + 1).padStart(2, "0")}.jpg`));
const DOWNLOAD_SLIDE = 13; // "1단계 내려받기" 장
const CSV_NAME = "전국어린이보호구역표준데이터.csv";
const CSV_URL = `${publicUrl("lecture", "morning-data/children-zone.csv")}?download=${encodeURIComponent(CSV_NAME)}`;
const PAGE_KEY = "morning-data-slide";

function CsvButton({ size = "lg" }: { size?: "lg" | "default" }) {
  return (
    <Button size={size} asChild>
      <a href={CSV_URL} download={CSV_NAME}>
        <Download /> 실습 파일 받기 (CSV)
      </a>
    </Button>
  );
}

/** 강의 슬라이드: 학생이 직접 넘기며 따라간다. ←/→ 키, 아래 작은 그림, 전체 화면 */
function DataSlides() {
  const [i, setI] = useState(() => Math.min(DATA_SLIDES.length - 1, Math.max(0, Number(localStorage.getItem(PAGE_KEY)) || 0)));
  const box = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const go = useCallback((n: number) => setI(Math.max(0, Math.min(DATA_SLIDES.length - 1, n))), []);
  useEffect(() => {
    localStorage.setItem(PAGE_KEY, String(i));
    strip.current?.querySelector<HTMLElement>(`[data-i="${i}"]`)?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
    // 다음 장을 미리 받아 두면 넘길 때 바로 뜬다
    if (i + 1 < DATA_SLIDES.length) new Image().src = DATA_SLIDES[i + 1];
  }, [i]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable=true]")) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") go(i + 1);
      else if (e.key === "ArrowLeft" || e.key === "PageUp") go(i - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [i, go]);
  const full = () => (document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen());

  return (
    <div className="space-y-3">
      <div ref={box} className="group relative overflow-hidden rounded-2xl border bg-white shadow-sm [&:fullscreen]:flex [&:fullscreen]:items-center [&:fullscreen]:bg-black">
        <img key={i} src={DATA_SLIDES[i]} alt={`강의 슬라이드 ${i + 1}`} className="fx-rise aspect-video w-full object-contain" />
        <button type="button" onClick={() => go(i - 1)} disabled={i === 0} aria-label="이전 장" className="absolute inset-y-0 left-0 flex w-1/5 items-center justify-start pl-3 text-dm-800 opacity-0 transition-opacity hover:opacity-100 disabled:hidden">
          <span className="rounded-full bg-white/90 p-2 shadow"><ChevronLeft className="h-7 w-7" /></span>
        </button>
        <button type="button" onClick={() => go(i + 1)} disabled={i === DATA_SLIDES.length - 1} aria-label="다음 장" className="absolute inset-y-0 right-0 flex w-1/5 items-center justify-end pr-3 text-dm-800 opacity-0 transition-opacity hover:opacity-100 disabled:hidden">
          <span className="rounded-full bg-white/90 p-2 shadow"><ChevronRight className="h-7 w-7" /></span>
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="lg" onClick={() => go(i - 1)} disabled={i === 0}>
          <ChevronLeft /> 이전
        </Button>
        <span className="min-w-[5rem] text-center text-lg font-bold tabular">
          {i + 1} / {DATA_SLIDES.length}
        </span>
        <Button size="lg" onClick={() => go(i + 1)} disabled={i === DATA_SLIDES.length - 1}>
          다음 <ChevronRight />
        </Button>
        <Button variant="ghost" onClick={full} className="ml-auto">
          <Maximize /> 크게 보기
        </Button>
      </div>
      {i + 1 === DOWNLOAD_SLIDE && (
        <div className="fx-rise flex flex-wrap items-center gap-3 rounded-xl border-2 border-warn bg-warn/10 px-4 py-3">
          <span className="font-bold">이 장에서 쓸 파일이에요. data.go.kr에서 받기 어려우면 여기서 바로 받아요.</span>
          <CsvButton size="default" />
        </div>
      )}
      <div ref={strip} className="flex gap-2 overflow-x-auto pb-2">
        {DATA_SLIDES.map((src, k) => (
          <button
            key={k}
            type="button"
            data-i={k}
            onClick={() => go(k)}
            className={cn("relative w-28 shrink-0 overflow-hidden rounded-md border-2 bg-white", k === i ? "border-dm-600 ring-2 ring-dm-300" : "border-transparent opacity-70 hover:opacity-100")}
            aria-label={`${k + 1}장으로`}
          >
            <img src={src} alt="" loading="lazy" className="aspect-video w-full object-cover" />
            <span className="absolute bottom-0 right-0 rounded-tl bg-black/60 px-1 text-xs text-white tabular">{k + 1}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** 교사 연수: 사례 공유 슬라이드 (내용은 lib/training.ts) */
function TrainingSlides() {
  const [i, setI] = useState(0);
  const n = TRAINING_SLIDES.length;
  const s = TRAINING_SLIDES[i];
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input, textarea")) return;
      if (e.key === "ArrowRight") setI((x) => Math.min(n - 1, x + 1));
      if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [n]);
  return (
    <div className="space-y-3">
      <div key={i} className="fx-rise min-h-[22rem] rounded-2xl bg-gradient-to-br from-dm-900 via-dm-800 to-dm-600 p-8 text-white shadow">
        <div className="text-sm font-bold text-dm-200">{s.kicker}</div>
        <h2 className="mt-1 text-3xl font-extrabold leading-tight">{s.title}</h2>
        {s.stats && (
          <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
            {s.stats.map((t) => (
              <div key={t.label} className="rounded-xl bg-white/10 p-3 text-center">
                <div className="tabular text-3xl font-black">{t.value}</div>
                <div className="text-sm text-dm-200">{t.label}</div>
              </div>
            ))}
          </div>
        )}
        <ul className="mt-5 space-y-2 text-lg">
          {s.points.map((p) => (
            <li key={p} className="flex gap-2">
              <span className="text-dm-200">-</span>
              <span>{p}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex items-center justify-between">
        <Button variant="outline" onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0}>
          <ChevronLeft /> 이전
        </Button>
        <span className="tabular text-sm text-muted-foreground">
          {i + 1} / {n}
        </span>
        <Button onClick={() => setI(Math.min(n - 1, i + 1))} disabled={i === n - 1}>
          다음 <ChevronRight />
        </Button>
      </div>
    </div>
  );
}

export function MorningData() {
  const { event } = useEvent();
  if (event?.is_training)
    return (
      <div className="space-y-6">
        <StageHeader stage="morning_data" />
        <Section title="운영 사례" desc="다음 버튼이나 ← → 키로 넘겨요">
          <TrainingSlides />
        </Section>
        <Section title="궁금한 점 메모" desc="질문 시간에 물어봐요">
          <MyNote stage="morning_data" />
        </Section>
      </div>
    );
  return (
    <div className="space-y-6">
      <StageHeader stage="morning_data" />
      <Section title="강의 슬라이드" desc="선생님 설명을 들으며 다음 버튼이나 ← → 키로 넘겨요">
        <DataSlides />
      </Section>
      <Section title="실습 파일" icon={FileSpreadsheet} desc="슬라이드를 따라 엑셀에서 열어 실습해요">
        <div className="flex flex-wrap items-center gap-4 rounded-xl border-2 border-dm-200 bg-dm-50 p-4">
          <FileSpreadsheet className="h-12 w-12 shrink-0 text-ok" />
          <div className="min-w-0 flex-1">
            <div className="text-lg font-bold">{CSV_NAME}</div>
            <div className="text-sm text-muted-foreground">공공데이터포털 · 전국 14,613곳 · 2.7MB · 누르면 내려받기 폴더에 저장돼요</div>
          </div>
          <CsvButton />
        </div>
        <Tip>받은 파일을 두 번 누르면 엑셀에서 열려요. 슬라이드 15장처럼 <b>서울특별시</b>만 골라 써요.</Tip>
      </Section>
      <Section title="실습 메모">
        <MyNote stage="morning_data" />
      </Section>
    </div>
  );
}

const OUTLOOK = "https://outlook.cloud.microsoft/mail/";
const LOVABLE = "https://lovable.dev/";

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
      <div className="flex flex-wrap gap-2">
        <Button size="lg" asChild>
          <a href={OUTLOOK} target="_blank" rel="noreferrer">
            <ExternalLink /> Outlook 메일 열기
          </a>
        </Button>
        <Button size="lg" variant="outline" asChild>
          <a href={LOVABLE} target="_blank" rel="noreferrer">
            <ExternalLink /> Lovable 열기
          </a>
        </Button>
      </div>
      <Tip>Lovable에서 로그인할 때는 <b>이메일로</b>를 고르고 위 아이디와 비밀번호를 그대로 넣어요.</Tip>
    </div>
  );
}

export function MorningLovable() {
  const { me, reload } = useMe();
  const { event } = useEvent();
  const accepted = me?.participant.lovable_invite_accepted;
  if (event?.is_training)
    return (
      <div className="space-y-6">
        <StageHeader stage="morning_lovable" />
        <Section title="Lovable 들어가기" icon={LogIn} desc="연수 때는 선생님 본인 계정으로 들어가요">
          <ol className="list-decimal space-y-1 pl-5">
            <li>메일함에서 Lovable 초대 메일을 찾아 수락해요 (없으면 lovable.dev에서 바로 가입해도 돼요)</li>
            <li>로그인한 뒤 첫 화면의 입력창이 보이면 준비 끝이에요</li>
            <li>구현 단계에서 첫 프롬프트를 이 입력창에 붙여 넣을 거예요</li>
          </ol>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button asChild size="lg" variant="outline">
              <a href={LOVABLE} target="_blank" rel="noreferrer">
                <ExternalLink /> Lovable 열기
              </a>
            </Button>
            <Button
              size="lg"
              variant={accepted ? "outline" : "accent"}
              onClick={async () => {
                await supabase.rpc("set_lovable_accepted", { p_value: !accepted });
                await reload();
              }}
            >
              {accepted ? <Check /> : <MousePointerClick />} {accepted ? "준비됐어요 (다시 누르면 취소)" : "Lovable 준비됐어요"}
            </Button>
          </div>
        </Section>
      </div>
    );
  return (
    <div className="space-y-6">
      <StageHeader stage="morning_lovable" />
      <Section title="Lovable 초대 받기" icon={Mail} desc="학교 계정(Outlook) 메일함에 Lovable 초대 메일이 와 있어요">
        <SchoolAccount />
        <div className="flex flex-wrap items-center gap-3 border-t pt-4">
          <span className="font-bold text-dm-900">초대를 수락했으면 눌러 주세요</span>
          <Button
            size="lg"
            variant={accepted ? "outline" : "accent"}
            onClick={async () => {
              await supabase.rpc("set_lovable_accepted", { p_value: !accepted });
              await reload();
              if (!accepted) toast.success("좋아요, 확인했어요.");
            }}
          >
            {accepted ? <Check /> : <MousePointerClick />} {accepted ? "수락했어요 (다시 누르면 취소)" : "Lovable 초대 메일 수락했어요"}
          </Button>
        </div>
      </Section>
    </div>
  );
}
