// PDF 각 장을 브라우저에서 이미지로 바꾼다. 운영진이 PDF를 올릴 때만 불러온다 (동적 import).
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

/** PDF 각 장을 JPEG로 그린다. 가로 1600px 안팎. */
export async function pdfToImages(file: File, onPage?: (done: number, total: number) => void): Promise<Blob[]> {
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const out: Blob[] = [];
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(3, 1600 / base.width) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      out.push(await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("render"))), "image/jpeg", 0.88)));
      page.cleanup();
      onPage?.(i, doc.numPages);
    }
  } finally {
    await doc.destroy();
  }
  return out;
}
