import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { CheckCircle2, Trophy, X } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { useTeamTable } from "@/hooks/useTeamTable";
import type { RubricItem } from "@/lib/types";
import { cn } from "@/lib/utils";

const TONES = ["from-sky-500 to-blue-600", "from-amber-400 to-orange-500", "from-emerald-500 to-teal-600", "from-fuchsia-500 to-pink-600", "from-violet-500 to-indigo-600"];

/** "시상 채점 기준" 버튼. 누르면 심사 영역·점수·순위 정하는 법을 크게 보여 준다 (학생·운영진 공용) */
export function RubricButton({ className, label = "시상 채점 기준", ...btn }: ButtonProps & { label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button {...btn} className={className} onClick={() => setOpen(true)}>
        <Trophy /> {label}
      </Button>
      {open && <RubricDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function RubricDialog({ onClose }: { onClose: () => void }) {
  const { rows } = useTeamTable<RubricItem>("rubric_items", null, { order: "order", realtime: false });
  const items = [...rows].sort((a, b) => a.order - b.order);
  const total = items.reduce((s, r) => s + (r.scores?.high ?? 0), 0);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-black/60 p-4 sm:p-8" role="dialog" aria-label="시상 채점 기준" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 220, damping: 22 }}
        className="relative w-full max-w-6xl overflow-hidden rounded-3xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative bg-gradient-to-br from-dm-900 via-dm-800 to-dm-600 px-8 py-6 text-white">
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="닫기" className="absolute right-4 top-4 text-white hover:bg-white/10 hover:text-white">
            <X />
          </Button>
          <div className="flex items-center gap-3">
            <Trophy className="h-10 w-10 text-amber-300" />
            <div>
              <h2 className="text-3xl font-black">시상 채점 기준</h2>
              <p className="mt-1 text-lg text-dm-100">
                심사위원이 아래 <b className="text-white">{items.length || 5}개 영역</b>을 <b className="text-white">상·중·하</b>로 채점해요. 총 <b className="text-amber-300">{total || 100}점</b> 만점.
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-4 p-6 md:grid-cols-2 xl:grid-cols-3">
          {items.map((r, i) => (
            <motion.section
              key={r.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 * i + 0.1 }}
              className="flex flex-col overflow-hidden rounded-2xl border-2 border-dm-100 bg-white"
            >
              <div className={cn("flex items-center gap-3 bg-gradient-to-r px-4 py-3 text-white", TONES[i % TONES.length])}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/25 text-lg font-black">{i + 1}</span>
                <h3 className="flex-1 text-lg font-extrabold leading-tight">{r.label}</h3>
                <span className="rounded-full bg-white/25 px-2.5 py-0.5 text-sm font-bold">{r.scores?.high ?? 20}점</span>
              </div>
              <ul className="flex-1 space-y-2 px-4 py-3">
                {r.criteria.map((c) => (
                  <li key={c} className="flex items-start gap-2 text-[1.02rem] leading-snug">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-ok" />
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
              <div className="flex gap-1.5 border-t bg-muted/40 px-4 py-2 text-sm">
                {(["high", "mid", "low"] as const).map((k) => (
                  <span key={k} className="rounded-md bg-white px-2 py-0.5 font-semibold tabular shadow-sm">
                    {k === "high" ? "상" : k === "mid" ? "중" : "하"} {r.scores?.[k]}점
                  </span>
                ))}
              </div>
            </motion.section>
          ))}
          {!items.length && <p className="col-span-full py-10 text-center text-muted-foreground">채점 기준을 불러오는 중이에요...</p>}

          {items.length > 0 && (
            <motion.section
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 * items.length + 0.1 }}
              className="flex flex-col justify-center gap-2 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4"
            >
              <h3 className="flex items-center gap-2 text-lg font-extrabold text-amber-900">
                <Trophy className="h-5 w-5" /> 순위는 이렇게 정해요
              </h3>
              <ol className="list-decimal space-y-1.5 pl-5 leading-snug text-amber-950">
                <li>심사위원마다 영역 점수를 더해 팀 점수를 내요.</li>
                <li>여러 심사위원 점수의 <b>평균</b>으로 순위를 정해요.</li>
                <li>평균이 같으면 <b>1번 영역</b> 점수가 높은 팀이 앞서요. 그것도 같으면 2번, 3번… 순서로 비교해요.</li>
              </ol>
            </motion.section>
          )}
        </div>
        <div className="flex justify-end border-t px-6 py-3">
          <Button size="lg" onClick={onClose}>
            확인했어요
          </Button>
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}
