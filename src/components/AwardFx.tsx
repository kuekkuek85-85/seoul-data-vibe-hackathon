import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

/** html.motion-on(운영진 '화면 움직임 효과')이 켜져 있고, 컴퓨터가 '움직임 줄이기'가 아닐 때만 */
export const motionAllowed = () =>
  document.documentElement.classList.contains("motion-on") && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const GOLD = ["#ffd54a", "#ffb300", "#fff3b0", "#f59e0b"];
const PARTY = ["#38bdf8", "#60a5fa", "#f472b6", "#a78bfa", "#34d399", "#facc15", "#fb7185", "#ffffff"];

type P = { x: number; y: number; vx: number; vy: number; life: number; max: number; c: string; s: number; kind: "spark" | "paper"; rot: number; vr: number };

/**
 * 화면 전체 폭죽 + 색종이 대포 (canvas 한 장이라 프로젝터에서도 가볍다).
 * duration(초) 동안 폭죽을 쏘고, 떨어지는 조각이 다 사라지면 onDone.
 */
export function Fireworks({ duration = 6, power = 1, onDone }: { duration?: number; power?: number; onDone?: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext("2d")!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const fit = () => {
      c.width = innerWidth * dpr;
      c.height = innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    addEventListener("resize", fit);
    const W = () => innerWidth;
    const H = () => innerHeight;
    const ps: P[] = [];
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const pick = <T,>(a: T[]) => a[(Math.random() * a.length) | 0];

    const burst = (x: number, y: number, n: number, colors: string[]) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rnd(-0.05, 0.05);
        const sp = rnd(2.5, 7.5) * power;
        ps.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: rnd(55, 95), c: pick(colors), s: rnd(1.6, 3.2), kind: "spark", rot: 0, vr: 0 });
      }
    };
    const cannon = (fromLeft: boolean, n: number) => {
      for (let i = 0; i < n; i++) {
        const a = fromLeft ? rnd(-1.35, -0.75) : rnd(-2.4, -1.8);
        const sp = rnd(11, 21) * power;
        ps.push({ x: fromLeft ? 0 : W(), y: H() * 0.95, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: rnd(160, 240), c: pick([...PARTY, ...GOLD]), s: rnd(6, 11), kind: "paper", rot: rnd(0, 6), vr: rnd(-0.3, 0.3) });
      }
    };
    const rain = (n: number) => {
      for (let i = 0; i < n; i++)
        ps.push({ x: rnd(0, W()), y: rnd(-60, -10), vx: rnd(-1, 1), vy: rnd(1, 3), life: 0, max: rnd(240, 340), c: pick(GOLD), s: rnd(5, 9), kind: "paper", rot: rnd(0, 6), vr: rnd(-0.2, 0.2) });
    };

    cannon(true, 90);
    cannon(false, 90);
    rain(60);
    const start = performance.now();
    let nextBoom = start + 250;
    let raf = 0;
    const tick = (t: number) => {
      const running = t - start < duration * 1000;
      if (running && t > nextBoom) {
        burst(rnd(W() * 0.12, W() * 0.88), rnd(H() * 0.12, H() * 0.5), 70, Math.random() < 0.45 ? GOLD : [pick(PARTY), pick(PARTY), "#fff"]);
        nextBoom = t + rnd(260, 520);
        if (Math.random() < 0.25) rain(12);
      }
      ctx.clearRect(0, 0, W(), H());
      ctx.globalCompositeOperation = "lighter";
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i];
        p.life++;
        if (p.kind === "spark") {
          p.vx *= 0.97;
          p.vy = p.vy * 0.97 + 0.06;
        } else {
          p.vx *= 0.985;
          p.vy = Math.min(p.vy + 0.22, 4.2);
          p.vx += Math.sin((p.life + i) / 12) * 0.08;
          p.rot += p.vr;
        }
        p.x += p.vx;
        p.y += p.vy;
        const k = 1 - p.life / p.max;
        if (k <= 0 || p.y > H() + 40) {
          ps.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.min(1, k * 1.6);
        ctx.fillStyle = p.c;
        if (p.kind === "spark") {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.s, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.save();
          ctx.globalCompositeOperation = "source-over";
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(1, Math.cos(p.life / 6 + i));
          ctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.66);
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      if (running || ps.length) raf = requestAnimationFrame(tick);
      else done.current?.();
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", fit);
    };
  }, [duration, power]);
  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-[96] h-full w-full" aria-hidden="true" />;
}

/**
 * 관람 화면 시상 연출: 어두워지며 스포트라이트 → "두구두구" → 상 이름이 번쩍 → 팀 이름 → 폭죽.
 * 약 4.5초 뒤 사라지고 아래 상장 카드가 남는다. 화면을 누르면 바로 넘어간다.
 */
export function AwardIntro({ awardName, team, onDone }: { awardName: string; team: string; onDone: () => void }) {
  const [phase, setPhase] = useState<"drum" | "name" | "team">("drum");
  useEffect(() => {
    const a = setTimeout(() => setPhase("name"), 1500);
    const b = setTimeout(() => setPhase("team"), 2600);
    const c = setTimeout(onDone, 5200);
    return () => [a, b, c].forEach(clearTimeout);
  }, [onDone]);
  return (
    <motion.button
      type="button"
      onClick={onDone}
      aria-label="시상 연출 건너뛰기"
      className="fixed inset-0 z-[95] flex flex-col items-center justify-center overflow-hidden bg-[#030817] text-white"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.6 } }}
    >
      <div className="award-beams" />
      <div className="award-beams award-beams-2" />
      {phase !== "drum" && <motion.div className="pointer-events-none absolute inset-0 bg-white" initial={{ opacity: 0.85 }} animate={{ opacity: 0 }} transition={{ duration: 0.7 }} />}
      {phase !== "drum" && <div className="award-ring" />}
      <AnimatePresence mode="wait">
        {phase === "drum" ? (
          <motion.div key="drum" className="award-drum relative text-7xl font-black tracking-widest text-sky-200" exit={{ opacity: 0, scale: 1.4, transition: { duration: 0.25 } }}>
            두구두구두구…
          </motion.div>
        ) : (
          <motion.div key="name" className="relative text-center">
            <motion.div
              className="award-gold-text text-[9rem] font-black leading-none"
              initial={{ scale: 3, opacity: 0, filter: "blur(18px)" }}
              animate={{ scale: 1, opacity: 1, filter: "blur(0px)" }}
              transition={{ type: "spring", stiffness: 160, damping: 14 }}
            >
              {awardName}
            </motion.div>
            {phase === "team" && (
              <motion.div className="mt-10 text-7xl font-black" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 120, damping: 12 }}>
                {[...team].map((ch, i) => (
                  <motion.span key={i} className="inline-block" initial={{ y: -40, opacity: 0, rotate: -20 }} animate={{ y: 0, opacity: 1, rotate: 0 }} transition={{ delay: i * 0.05, type: "spring", stiffness: 300, damping: 12 }}>
                    {ch === " " ? " " : ch}
                  </motion.span>
                ))}
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      <div className="absolute bottom-10 text-lg text-white/40">화면을 누르면 바로 넘어가요</div>
    </motion.button>
  );
}

/** 상장 카드 뒤에 깔리는 반짝이 별 (CSS만, 가벼움) */
export function Sparkles({ count = 26 }: { count?: number }) {
  const [stars] = useState(() =>
    Array.from({ length: count }, () => ({ l: Math.random() * 100, t: Math.random() * 100, d: Math.random() * 3, s: 6 + Math.random() * 14 })),
  );
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {stars.map((x, i) => (
        <span key={i} className="award-star" style={{ left: `${x.l}%`, top: `${x.t}%`, width: x.s, height: x.s, animationDelay: `${x.d}s` }} />
      ))}
    </div>
  );
}
