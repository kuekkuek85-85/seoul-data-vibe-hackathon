import { useEffect, useRef, useState } from "react";
import { Maximize } from "lucide-react";
import { GateMark, WaveBand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useEvent } from "@/hooks/useEvent";

const KEY = "banner-texts";
const DAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** 행사명에서 "OOOO학년도 O학기"를 떼어 윗줄로, 나머지를 큰 제목으로 */
function splitTitle(name: string) {
  const m = name.match(/^(\d{4}학년도\s*\d학기)\s*(.*)$/);
  const head = m ? m[1] : "";
  const rest = (m ? m[2] : name).trim();
  // "동대문구 데이터 기반 바이브 코딩 해커톤" -> "동대문구 데이터 기반" / "바이브 코딩 해커톤"
  const i = rest.indexOf("바이브");
  return { head, line1: i > 0 ? rest.slice(0, i).trim() : rest, line2: i > 0 ? rest.slice(i).trim() : "" };
}

/** 플래카드(시작 배너). 전체 화면으로 띄워 단체 사진 배경으로 쓴다 */
export function Banner() {
  const { event, schools } = useEvent();
  const ref = useRef<HTMLDivElement>(null);
  const [t, setT] = useState<{ sub: string; place: string }>(() => {
    try {
      return { sub: "데이터로 우리 동네 문제를 풀어요", place: "", ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
    } catch {
      return { sub: "데이터로 우리 동네 문제를 풀어요", place: "" };
    }
  });
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(t)), [t]);
  if (!event) return null;

  const { head, line1, line2 } = splitTitle(event.name);
  const d = event.date ? new Date(`${event.date}T00:00:00`) : null;
  const dateText = d ? `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.(${DAYS[d.getDay()]})` : "";
  const schoolText = (schools ?? []).map((s) => s.short_name || s.name).join(" · ");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-sm">
          <span className="font-semibold">한 줄 소개</span>
          <Input className="w-80" value={t.sub} onChange={(e) => setT({ ...t, sub: e.target.value })} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-semibold">장소 (선택)</span>
          <Input className="w-56" value={t.place} onChange={(e) => setT({ ...t, place: e.target.value })} placeholder="예) 장평중학교 컴퓨터실" />
        </label>
        <Button size="lg" onClick={() => ref.current?.requestFullscreen?.()}>
          <Maximize /> 전체 화면으로 띄우기
        </Button>
        <span className="text-sm text-muted-foreground">나갈 때는 Esc</span>
      </div>

      <div
        ref={ref}
        className="banner-root relative mx-auto aspect-video w-full overflow-hidden bg-gradient-to-br from-[#06183a] via-[#0d2f6b] to-[#1d5cb8] text-white [container-type:inline-size]"
      >
        {/* 장식: 흥인지문, 별빛 점, 청계천 물결 */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle,rgba(255,255,255,.14)_1px,transparent_1.6px)] bg-[length:3.2cqw_3.2cqw]" />
        <div className="pointer-events-none absolute -right-[6cqw] top-[6cqw] h-[44cqw] w-[44cqw] rounded-full bg-sky-300/10 blur-[2cqw]" />
        <GateMark className="pointer-events-none absolute -right-[3cqw] bottom-[9cqw] h-[34cqw] w-[46cqw] text-white/[0.08]" />
        <WaveBand className="pointer-events-none absolute inset-x-0 bottom-[3cqw] h-[8cqw] w-full text-sky-200" />
        <WaveBand className="pointer-events-none absolute inset-x-0 bottom-0 h-[6cqw] w-full text-sky-300/70" />

        <div className="relative flex h-full flex-col justify-center px-[7cqw]">
          <div className="flex items-center gap-[1.2cqw]">
            <GateMark className="h-[3.6cqw] w-[4.8cqw] text-sky-300" />
            {head && <span className="rounded-full bg-white/15 px-[1.6cqw] py-[0.4cqw] text-[2cqw] font-bold tracking-wide">{head}</span>}
          </div>
          <h1 className="mt-[2cqw] font-black leading-[1.12] tracking-tight">
            <span className="block text-[5.6cqw] text-sky-200">{line1}</span>
            <span className="block text-[8.4cqw]">{line2 || line1}</span>
          </h1>
          {t.sub && <p className="mt-[1.6cqw] text-[2.6cqw] font-semibold text-white/85">{t.sub}</p>}
          <div className="mt-[3.2cqw] flex flex-wrap items-center gap-x-[2cqw] gap-y-[0.8cqw] text-[2.2cqw] font-bold">
            {dateText && <span className="rounded-[1cqw] bg-white px-[1.6cqw] py-[0.5cqw] text-[#0d2f6b]">{dateText}</span>}
            {t.place && <span className="text-white/90">{t.place}</span>}
          </div>
          {schoolText && <div className="mt-[2.6cqw] text-[1.7cqw] font-medium tracking-wide text-sky-100/80">{schoolText}</div>}
        </div>
      </div>
    </div>
  );
}
