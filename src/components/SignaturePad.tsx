import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

export type SignaturePadHandle = { clear: () => void; isEmpty: () => boolean; toDataURL: () => string };

/**
 * 마우스·손가락·펜으로 서명을 그리는 칸. 흰 바탕 검은 선.
 * toDataURL()은 인쇄에 알맞은 크기(가로 600px)의 PNG를 돌려준다.
 */
export const SignaturePad = forwardRef<SignaturePadHandle, { onChange?: (empty: boolean) => void }>(function SignaturePad({ onChange }, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [empty, setEmpty] = useState(true);

  const setup = () => {
    const c = canvasRef.current;
    if (!c) return;
    const r = c.getBoundingClientRect();
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    c.width = Math.round(r.width * dpr);
    c.height = Math.round(r.height * dpr);
    const ctx = c.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, r.width, r.height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#111";
    ctx.lineWidth = 4;
  };

  useEffect(() => {
    setup();
  }, []);

  const mark = (v: boolean) => {
    setEmpty(v);
    onChange?.(v);
  };

  useImperativeHandle(ref, () => ({
    clear: () => {
      setup();
      mark(true);
    },
    isEmpty: () => empty,
    toDataURL: () => {
      // 잉크가 있는 부분만 잘라 내서 인쇄 칸을 꽉 채우게 한다
      const c = canvasRef.current!;
      const ctx0 = c.getContext("2d")!;
      const { width: W, height: H } = c;
      const px = ctx0.getImageData(0, 0, W, H).data;
      let x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (let y = 0; y < H; y += 2)
        for (let x = 0; x < W; x += 2) {
          if (px[(y * W + x) * 4] < 200) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      if (x1 < 0) {
        x0 = 0; y0 = 0; x1 = W - 1; y1 = H - 1;
      }
      const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.06) + 6;
      x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
      x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
      // 서명 칸 비율(가로:세로 = 4:1)에 맞춰 위아래·좌우 여백을 맞춘다
      let w = x1 - x0 + 1, h = y1 - y0 + 1;
      if (w / h < 4) { const nw = h * 4; x0 -= (nw - w) / 2; w = nw; } else { const nh = w / 4; y0 -= (nh - h) / 2; h = nh; }
      const out = document.createElement("canvas");
      out.width = 600;
      out.height = 150;
      const ctx = out.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(c, x0, y0, w, h, 0, 0, out.width, out.height);
      return out.toDataURL("image/png");
    },
  }));

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    last.current = pos(e);
    const ctx = e.currentTarget.getContext("2d")!;
    ctx.beginPath();
    ctx.arc(last.current.x, last.current.y, 2, 0, Math.PI * 2);
    ctx.fillStyle = "#111";
    ctx.fill();
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current || !last.current) return;
    const p = pos(e);
    const ctx = e.currentTarget.getContext("2d")!;
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
    if (empty) mark(false);
  };
  const up = () => {
    drawing.current = false;
    last.current = null;
  };

  return (
    <div className="relative">
      <canvas
        ref={canvasRef}
        aria-label="서명 칸"
        className="block h-56 w-full cursor-crosshair touch-none rounded-xl border-2 border-dashed border-dm-300 bg-white"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={up}
      />
      {empty && <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-lg text-muted-foreground/70">여기에 마우스로 이름을 써 주세요</div>}
      <div className="pointer-events-none absolute inset-x-8 bottom-10 border-b border-slate-300" />
    </div>
  );
});
