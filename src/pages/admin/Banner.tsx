import { useEffect, useRef, useState } from "react";
import { CalendarDays, Code2, GraduationCap, Landmark, Laptop, Lightbulb, MapPin, Maximize, School, WandSparkles } from "lucide-react";
import { GateMark, WaveBand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useEvent } from "@/hooks/useEvent";

const KEY = "banner-texts-v2";
const DAYS = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];
const DEFAULTS = {
  title: "2026학년도 2학기 동대문구 데이터 기반 바이브 코딩 해커톤",
  place: "장평중학교 2층 이룸",
  host: "장평중학교",
  organizers: "장평중 · 동대문중 · 전동중 · 중화중 · 상계제일중 · 홍대사대부중",
  partner: "서울시립대학교",
};

/** "2026학년도 2학기 동대문구 데이터 기반 바이브 코딩 해커톤" -> 윗줄 / 가운데 줄 / 큰 제목 */
function splitTitle(name: string) {
  const m = name.match(/^(\d{4}학년도\s*\d학기)\s*(.*)$/);
  const head = m ? m[1] : "";
  const rest = (m ? m[2] : name).trim();
  const i = rest.indexOf("바이브");
  return { head, mid: i > 0 ? rest.slice(0, i).trim() : "", main: i > 0 ? rest.slice(i).trim() : rest };
}

function Cloud({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 200 90" className={className} aria-hidden="true">
      <path d="M40 80 Q8 80 10 58 Q12 38 38 40 Q42 12 74 12 Q100 12 110 34 Q120 22 140 26 Q162 30 160 52 Q190 52 190 68 Q190 80 170 80Z" fill="white" />
    </svg>
  );
}

/** 플래카드(단체 사진 배경). 전체 화면으로 띄운다 */
export function Banner() {
  const { event } = useEvent();
  const ref = useRef<HTMLDivElement>(null);
  const [t, setT] = useState<typeof DEFAULTS>(() => {
    try {
      return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
    } catch {
      return DEFAULTS;
    }
  });
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(t)), [t]);

  const { head, mid, main } = splitTitle(t.title || event?.name || "");
  const d = event?.date ? new Date(`${event.date}T00:00:00`) : null;
  const words = main.split(" ");
  const last = words.pop();

  const field = (k: keyof typeof DEFAULTS, label: string, w = "w-56") => (
    <label className="space-y-1 text-sm">
      <span className="font-semibold">{label}</span>
      <Input className={w} value={t[k]} onChange={(e) => setT({ ...t, [k]: e.target.value })} />
    </label>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        {field("place", "장소")}
        {field("organizers", "주최", "w-[26rem]")}
        <Button size="lg" onClick={() => ref.current?.requestFullscreen?.()}>
          <Maximize /> 전체 화면으로 띄우기
        </Button>
        <Button variant="ghost" onClick={() => setT(DEFAULTS)}>
          처음 문구로
        </Button>
        <span className="text-sm text-muted-foreground">나갈 때는 Esc</span>
      </div>

      <div
        ref={ref}
        className="banner-root relative mx-auto aspect-video w-full overflow-hidden bg-gradient-to-b from-[#cfe6fb] via-[#e3f1fd] to-[#f3f9ff] text-[#0b2a5b] [container-type:inline-size]"
      >
        {/* 하늘 장식 */}
        <Cloud className="pointer-events-none absolute left-[56%] top-[3cqw] w-[14cqw] opacity-90" />
        <Cloud className="pointer-events-none absolute -left-[3cqw] top-[33cqw] w-[16cqw] opacity-80" />
        <Cloud className="pointer-events-none absolute right-[30cqw] top-[24cqw] w-[9cqw] opacity-70" />
        <GateMark className="pointer-events-none absolute bottom-[9cqw] right-[3cqw] h-[20cqw] w-[27cqw] text-[#1565c0]/[0.08]" />
        <WaveBand className="pointer-events-none absolute inset-x-0 bottom-[9.5cqw] h-[4cqw] w-full text-[#1565c0]" />

        <div className="relative flex h-full flex-col px-[5cqw] pt-[4.5cqw]">
          {/* 윗줄 칩 */}
          <div className="flex flex-wrap items-center gap-[1.4cqw]">
            <span className="inline-flex items-center gap-[0.7cqw] rounded-full bg-[#0b2a5b] px-[2cqw] py-[0.8cqw] text-[1.9cqw] font-extrabold text-white">
              <School className="h-[2cqw] w-[2cqw]" /> 동부 · 성북강북 중학교 연합
            </span>
            <span className="inline-flex items-center gap-[0.7cqw] rounded-full border-[0.25cqw] border-[#1565c0] bg-white/70 px-[2cqw] py-[0.7cqw] text-[1.9cqw] font-extrabold text-[#1565c0]">
              <GraduationCap className="h-[2.2cqw] w-[2.2cqw]" /> {t.partner}와 함께하는
            </span>
          </div>

          <div className="mt-[2.2cqw] flex items-start gap-[3cqw]">
            {/* 제목 */}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-[1cqw]">
                <span className="text-[2.6cqw] font-black text-[#1565c0]">바이브코딩을 활용한</span>
                {[Code2, Lightbulb, Landmark, Laptop, WandSparkles].map((Icon, i) => (
                  <span
                    key={i}
                    className={
                      "flex h-[3.4cqw] w-[3.4cqw] items-center justify-center rounded-full " +
                      (i === 4 ? "bg-[#0b2a5b] text-amber-300" : i === 3 ? "bg-[#1565c0] text-white" : i === 1 ? "bg-amber-200 text-[#0b2a5b]" : "bg-white text-[#1565c0]")
                    }
                  >
                    <Icon className="h-[1.8cqw] w-[1.8cqw]" />
                  </span>
                ))}
                <span className="rounded-full bg-amber-200 px-[1.6cqw] py-[0.4cqw] text-[2.1cqw] font-black text-[#0b2a5b]">상상을 현실로!</span>
              </div>
              {head && <div className="mt-[2.2cqw] text-[2.6cqw] font-extrabold text-[#2a4a7a]">{head}</div>}
              {mid && <div className="mt-[0.4cqw] text-[4.6cqw] font-black leading-tight">{mid}</div>}
              <h1 className="text-[7.4cqw] font-black leading-[1.08] tracking-tight">
                {words.join(" ")} <span className="text-[#1565c0]">{last}</span>
              </h1>
            </div>

            {/* 언제·어디서 */}
            <div className="mt-[1cqw] w-[30cqw] shrink-0 rounded-[2cqw] bg-[#1565c0] px-[2.4cqw] py-[2.2cqw] text-white shadow-[0_1cqw_3cqw_rgba(21,101,192,.25)]">
              <div className="flex items-center gap-[0.6cqw] text-[1.7cqw] font-bold text-white/85">
                <CalendarDays className="h-[1.8cqw] w-[1.8cqw]" /> 언제
              </div>
              {d && (
                <div className="mt-[0.4cqw] whitespace-nowrap font-black leading-none">
                  <span className="text-[3.7cqw]">
                    {d.getFullYear()}. {d.getMonth() + 1}. {d.getDate()}.
                  </span>{" "}
                  <span className="text-[1.8cqw]">{DAYS[d.getDay()]}</span>
                </div>
              )}
              <div className="my-[1.6cqw] h-[0.12cqw] bg-white/40" />
              <div className="flex items-center gap-[0.6cqw] text-[1.7cqw] font-bold text-white/85">
                <MapPin className="h-[1.8cqw] w-[1.8cqw]" /> 어디서
              </div>
              <div className="mt-[0.4cqw] whitespace-nowrap text-[2.6cqw] font-black leading-tight">{t.place}</div>
            </div>
          </div>
        </div>

        {/* 아래 띠: 주관 · 주최 · 함께 */}
        <div className="absolute inset-x-[2cqw] bottom-[2cqw] flex items-center justify-center gap-x-[1.6cqw] whitespace-nowrap rounded-[2cqw] bg-[#0b2a5b] px-[2.5cqw] py-[1.8cqw] text-[1.6cqw] text-white">
          <span>
            <b className="mr-[0.8cqw] text-sky-300">주관</b>
            {t.host}
          </span>
          <span className="text-sky-300">•</span>
          <span>
            <b className="mr-[0.8cqw] text-sky-300">주최</b>
            {t.organizers}
          </span>
          <span className="text-sky-300">•</span>
          <span>
            <b className="mr-[0.8cqw] text-sky-300">함께</b>
            {t.partner}
          </span>
        </div>
      </div>
    </div>
  );
}
