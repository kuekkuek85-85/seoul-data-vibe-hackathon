import { useEffect, useRef, useState, type ReactNode } from "react";
import { QRCodeSVG } from "qrcode.react";
import { themeByKey } from "@/lib/slideThemes";
import type { SlideDef, SlideTemplate } from "@/lib/types";

/** 1280x720 기준으로 그리고 부모 폭에 맞춰 줄인다 (16:9) */
export function SlideFrame({ children, bg }: { children: ReactNode; bg: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / 1280));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className="relative w-full overflow-hidden rounded-lg" style={{ aspectRatio: "16 / 9", background: bg }}>
      <div style={{ width: 1280, height: 720, transform: `scale(${scale})`, transformOrigin: "top left" }} className="absolute left-0 top-0">
        {children}
      </div>
    </div>
  );
}

const asText = (v: unknown) => (Array.isArray(v) ? v.join(", ") : v == null ? "" : String(v));
const asList = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(String) : typeof v === "string" ? v.split("\n").map((s) => s.replace(/^[-*\d.\s]+/, "").trim()).filter(Boolean) : [];

/** 템플릿 + 슬롯(JSON)으로 슬라이드 한 장을 그린다 */
export function SlideView({ template, index, slots }: { template: SlideTemplate; index: number; slots: Record<string, unknown> }) {
  const slide: SlideDef | undefined = template.slides[index];
  // 팀이 고른 디자인(theme_key)이 있으면 템플릿 색 대신 쓴다
  const t = { ...template.theme, ...(themeByKey(slots.theme_key) ?? {}) };
  if (!slide) return null;
  const get = (k: string) => slots[k];
  const body = { fontSize: Math.max(28, t.bodySize), lineHeight: 1.4 };
  const title = { fontSize: t.titleSize, color: t.accent, fontWeight: 800 };
  const textSlots = slide.slots.filter((s) => s.kind === "text");
  const img = slide.slots.find((s) => s.kind === "image");
  const qr = slide.slots.find((s) => s.kind === "qr");
  const list = slide.slots.find((s) => s.kind === "list");
  const num = slide.slots.find((s) => s.kind === "number");

  return (
    <SlideFrame bg={t.bg}>
      <div className="flex h-full w-full flex-col p-16" style={{ color: t.fg, fontFamily: "Pretendard Variable, Pretendard, sans-serif" }}>
        {slide.layout === "title" ? (
          <div className="flex h-full flex-col justify-center gap-6">
            {slide.title && <div style={title}>{slide.title}</div>}
            {slide.key === "cover" ? (
              <>
                <div style={{ fontSize: 88, fontWeight: 900, lineHeight: 1.1 }}>{asText(get("app_name")) || "앱 이름"}</div>
                <div style={{ ...body, fontSize: 40, color: t.muted }}>{asText(get("one_liner"))}</div>
                <div style={{ ...body, marginTop: 40 }}>
                  {asText(get("team_name"))} <span style={{ color: t.muted }}>· {asText(get("presenters"))}</span>
                </div>
              </>
            ) : (
              textSlots.map((s) => (
                <div key={s.key}>
                  <div style={{ fontSize: 24, color: t.muted }}>{s.label}</div>
                  <div style={body}>{asText(get(s.key))}</div>
                </div>
              ))
            )}
          </div>
        ) : (
          <>
            <div style={title}>{slide.title}</div>
            <div className="mt-8 flex flex-1 gap-10">
              <div className="flex flex-1 flex-col gap-6">
                {slide.layout === "big_number" && num && (
                  <div>
                    <div style={{ fontSize: 140, fontWeight: 900, color: t.accent, lineHeight: 1 }}>{asText(get(num.key)) || "0"}</div>
                    <div style={{ fontSize: 24, color: t.muted }}>{num.label}</div>
                  </div>
                )}
                {textSlots.map((s) => (
                  <div key={s.key}>
                    <div style={{ fontSize: 22, color: t.muted }}>{s.label}</div>
                    <div style={body}>{asText(get(s.key))}</div>
                  </div>
                ))}
                {list && slide.layout !== "two_col" && (
                  <ul style={body} className="list-disc pl-10">
                    {asList(get(list.key)).slice(0, list.max ?? 5).map((x, i) => <li key={i}>{x}</li>)}
                  </ul>
                )}
              </div>
              {slide.layout === "two_col" && list && (
                <div className="flex-1">
                  <div style={{ fontSize: 22, color: t.muted }}>{list.label}</div>
                  <ol style={body} className="mt-2 list-decimal space-y-3 pl-10">
                    {asList(get(list.key)).slice(0, list.max ?? 5).map((x, i) => <li key={i}>{x}</li>)}
                  </ol>
                </div>
              )}
              {(img || qr) && (
                <div className="flex w-[520px] flex-col items-center justify-center gap-4">
                  {img && typeof get(img.key) === "string" && get(img.key) ? (
                    <img src={String(get(img.key))} alt={img.label} className="max-h-[440px] w-full rounded-lg object-contain" style={{ background: "#fff" }} />
                  ) : img ? (
                    <div className="flex h-[300px] w-full items-center justify-center rounded-lg border-2 border-dashed" style={{ borderColor: t.muted, color: t.muted, fontSize: 24 }}>
                      {img.label}
                    </div>
                  ) : null}
                  {qr && asText(get(qr.key)) && (
                    <a
                      href={/^https?:\/\//i.test(asText(get(qr.key))) ? asText(get(qr.key)) : `https://${asText(get(qr.key))}`}
                      target="_blank"
                      rel="noreferrer"
                      title="누르면 앱이 새 탭에서 열려요"
                      className="flex items-center gap-4 rounded-lg bg-white p-3 transition-shadow hover:shadow-[0_0_0_4px_rgba(250,204,21,0.9)]"
                    >
                      <QRCodeSVG value={asText(get(qr.key))} size={150} />
                      <div style={{ color: "#0f172a", fontSize: 18, maxWidth: 260, wordBreak: "break-all" }}>
                        {asText(get(qr.key))}
                        <div style={{ marginTop: 8, color: "#2563eb", fontSize: 16, fontWeight: 700 }}>눌러서 앱 열기 ↗</div>
                      </div>
                    </a>
                  )}
                </div>
              )}
            </div>
          </>
        )}
        <div style={{ fontSize: 16, color: t.muted }} className="mt-auto text-right">
          {index + 1} / {template.slides.length}
        </div>
      </div>
    </SlideFrame>
  );
}
