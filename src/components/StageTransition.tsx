import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { STAGE_MAP, type StageKey } from "@/lib/stages";

/** 운영진이 단계를 열면 단계 이름이 큰 글씨로 지나가는 전환(1.5초, 눌러서 건너뛰기) */
export function StageTransition({ stage, enabled = true }: { stage?: string | null; enabled?: boolean }) {
  const [show, setShow] = useState<string | null>(null);
  const prev = useRef<string | null | undefined>(undefined);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (prev.current !== undefined && stage && stage !== prev.current && enabled && !reduce) {
      setShow(stage);
      const t = setTimeout(() => setShow(null), 1500);
      prev.current = stage;
      return () => clearTimeout(t);
    }
    prev.current = stage;
  }, [stage, enabled, reduce]);

  const def = show ? STAGE_MAP[show as StageKey] : null;
  return (
    <AnimatePresence>
      {def && (
        <motion.button
          type="button"
          onClick={() => setShow(null)}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-primary text-primary-foreground"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          aria-label="전환 화면 닫기"
        >
          <motion.div initial={{ x: "-30%", opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: "30%", opacity: 0 }} transition={{ duration: 0.5 }} className="text-center">
            <div className="text-2xl font-semibold opacity-80">{def.no !== "-" ? `${def.no}단계` : "잠깐 쉬어 가요"}</div>
            <div className="mt-2 text-6xl font-black">{def.name}</div>
            <div className="mt-6 text-lg opacity-80">화면을 누르면 바로 넘어가요</div>
          </motion.div>
        </motion.button>
      )}
    </AnimatePresence>
  );
}
