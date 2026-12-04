import { useEffect, useState } from "react";

/** 학생·관람 화면에서 움직임 효과를 켠다. 운영진 '화면 움직임 효과'가 꺼지면 html.motion-on을 뗀다 */
export function useMotionClass(enabled: boolean | null | undefined) {
  useEffect(() => {
    const on = enabled !== false;
    document.documentElement.classList.toggle("motion-on", on);
    return () => document.documentElement.classList.remove("motion-on");
  }, [enabled]);
}

const COLORS = ["#2e74d6", "#f59e0b", "#10b981", "#ef4444", "#8b5cf6", "#06b6d4", "#facc15"];

/** 단계 완료 버튼이 성공하면 부른다 -> 화면에 색종이가 터진다 */
export function celebrate() {
  window.dispatchEvent(new Event("stage-done"));
}

/** 색종이 + "완료!" 문구. html.motion-on 일 때만 보인다 */
export function DoneCelebration() {
  const [burst, setBurst] = useState(0);
  useEffect(() => {
    const on = () => document.documentElement.classList.contains("motion-on") && setBurst((b) => b + 1);
    window.addEventListener("stage-done", on);
    return () => window.removeEventListener("stage-done", on);
  }, []);
  useEffect(() => {
    if (!burst) return;
    const t = setTimeout(() => setBurst(0), 2000);
    return () => clearTimeout(t);
  }, [burst]);
  if (!burst) return null;
  return (
    <div className="fx-confetti" key={burst} aria-hidden="true">
      {Array.from({ length: 36 }, (_, i) => {
        const a = (i / 36) * Math.PI * 2 + Math.random() * 0.3;
        const r = 180 + Math.random() * 260;
        return (
          <i
            key={i}
            style={
              {
                background: COLORS[i % COLORS.length],
                "--dx": `${Math.cos(a) * r}px`,
                "--dy": `${Math.sin(a) * r + 160}px`,
                "--rot": `${Math.round(Math.random() * 720 - 360)}deg`,
                animationDelay: `${Math.random() * 0.12}s`,
              } as React.CSSProperties
            }
          />
        );
      })}
      <b>완료! 잘했어요 🎉</b>
    </div>
  );
}
