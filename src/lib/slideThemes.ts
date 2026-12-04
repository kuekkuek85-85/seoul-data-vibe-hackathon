// 발표 자료 디자인 10종. 팀이 '발표 및 공유'에서 고르면 team_slides.slots.theme_key에 저장된다.
// 무늬는 CSS 배경 겹으로 그린다 (이미지 파일 없음). bg는 CSS background 값 그대로 쓴다.

export type SlideTheme = {
  key: string;
  name: string;
  mood: string;
  bg: string;
  fg: string;
  accent: string;
  muted: string;
};

const svg = (s: string) => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;

export const SLIDE_THEMES: SlideTheme[] = [
  {
    key: "night", name: "밤하늘", mood: "차분한",
    bg: `radial-gradient(circle, rgba(255,255,255,.18) 1.5px, transparent 2px) 0 0 / 90px 90px, radial-gradient(circle, rgba(255,255,255,.1) 1px, transparent 1.5px) 45px 30px / 70px 70px, #0f172a`,
    fg: "#f8fafc", accent: "#38bdf8", muted: "#94a3b8",
  },
  {
    key: "cotton", name: "솜사탕", mood: "귀여운",
    bg: `radial-gradient(circle, rgba(244,114,182,.16) 9px, transparent 10px) 0 0 / 80px 80px, radial-gradient(circle, rgba(250,204,21,.22) 6px, transparent 7px) 40px 40px / 80px 80px, #fff1f7`,
    fg: "#3b1d33", accent: "#db2777", muted: "#9d6b8a",
  },
  {
    key: "ocean", name: "바다", mood: "시원한",
    bg: `${svg('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="40"><path d="M0 20 Q20 5 40 20 T80 20 T120 20 T160 20" fill="none" stroke="#bae6fd" stroke-width="3"/></svg>')} 0 0 / 160px 40px, #f0f9ff`,
    fg: "#0c2d48", accent: "#0369a1", muted: "#5b7b93",
  },
  {
    key: "mint", name: "민트 줄무늬", mood: "산뜻한",
    bg: `repeating-linear-gradient(135deg, rgba(16,185,129,.09) 0 18px, transparent 18px 36px), #f0fdf8`,
    fg: "#0f2e25", accent: "#059669", muted: "#5b8577",
  },
  {
    key: "lemon", name: "레몬 체크", mood: "밝은",
    bg: `linear-gradient(rgba(234,179,8,.14) 50%, transparent 50%) 0 0 / 60px 60px, linear-gradient(90deg, rgba(234,179,8,.14) 50%, transparent 50%) 0 0 / 60px 60px, #fffbea`,
    fg: "#3a2e05", accent: "#b45309", muted: "#8a7440",
  },
  {
    key: "notebook", name: "공책", mood: "학교 느낌",
    bg: `linear-gradient(90deg, transparent 88px, #fca5a5 88px, #fca5a5 91px, transparent 91px), repeating-linear-gradient(transparent 0 47px, #bfdbfe 47px 49px), #fffef8`,
    fg: "#1e293b", accent: "#1d4ed8", muted: "#64748b",
  },
  {
    key: "chalk", name: "칠판", mood: "수업 느낌",
    bg: `radial-gradient(ellipse at 30% 20%, rgba(255,255,255,.06), transparent 60%), #1f3d33`,
    fg: "#f1f5ee", accent: "#fde047", muted: "#a7c4b5",
  },
  {
    key: "sunset", name: "노을", mood: "따뜻한",
    bg: `radial-gradient(circle at 85% 110%, rgba(253,186,116,.55), transparent 45%), linear-gradient(160deg, #4c1d95, #9d174d 70%, #c2410c)`,
    fg: "#fff7ed", accent: "#fed7aa", muted: "#f5c6d6",
  },
  {
    key: "forest", name: "숲속", mood: "편안한",
    bg: `${svg('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><path d="M30 40 q10 -22 20 0 q-10 8 -20 0z" fill="#d9f99d" opacity=".55"/><path d="M85 95 q10 -22 20 0 q-10 8 -20 0z" fill="#bbf7d0" opacity=".6"/></svg>')} 0 0 / 120px 120px, #f7fbef`,
    fg: "#1a2e12", accent: "#3f6212", muted: "#6b7f5a",
  },
  {
    key: "pop", name: "팝아트", mood: "신나는",
    bg: `radial-gradient(circle, rgba(0,0,0,.09) 3px, transparent 3.5px) 0 0 / 22px 22px, #ffe14d`,
    fg: "#111111", accent: "#e11d48", muted: "#5b4b00",
  },
];

export const DEFAULT_THEME_KEY = "night";
export const themeByKey = (k: unknown) => SLIDE_THEMES.find((t) => t.key === k);
