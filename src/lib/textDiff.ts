// 낱말 단위 비교 (공백 기준). 두 글에서 같은 부분, 지운 부분, 새로 쓴 부분을 나눈다.

export type DiffPart = { type: "same" | "del" | "add"; text: string };

const tokenize = (s: string) => s.split(/(\s+)/).filter((t) => t !== "");

const MAX_TOKENS = 1500;

export function diffWords(a: string, b: string): DiffPart[] {
  const x = tokenize(a);
  const y = tokenize(b);
  // 너무 길면 통째로 바뀐 것으로 본다 (표 크기 제한)
  if (x.length > MAX_TOKENS || y.length > MAX_TOKENS) {
    return [...(a ? [{ type: "del" as const, text: a }] : []), ...(b ? [{ type: "add" as const, text: b }] : [])];
  }
  const n = x.length;
  const m = y.length;
  const L: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out: DiffPart[] = [];
  const push = (type: DiffPart["type"], text: string) => {
    const last = out[out.length - 1];
    if (last && last.type === type) last.text += text;
    else out.push({ type, text });
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) push("same", x[i++]), j++;
    else if (L[i + 1][j] >= L[i][j + 1]) push("del", x[i++]);
    else push("add", y[j++]);
  }
  while (i < n) push("del", x[i++]);
  while (j < m) push("add", y[j++]);
  return group(out);
}

/** 바뀐 낱말 사이에 공백만 같으면 한 덩어리로: "지운 글 전체" 다음 "새로 쓴 글 전체" (줄은 넘지 않음) */
function group(parts: DiffPart[]): DiffPart[] {
  const res: DiffPart[] = [];
  let del = "";
  let add = "";
  let pendingWs = "";
  const flush = () => {
    if (del) res.push({ type: "del", text: del });
    if (add) res.push({ type: "add", text: add });
    del = add = "";
  };
  const emitSame = (t: string) => {
    const last = res[res.length - 1];
    if (last?.type === "same") last.text += t;
    else res.push({ type: "same", text: t });
  };
  for (const p of parts) {
    const inRun = del || add;
    if (p.type === "same" && inRun && /^[ \t]+$/.test(p.text)) {
      pendingWs += p.text;
      continue;
    }
    if (p.type === "same") {
      flush();
      if (pendingWs) emitSame(pendingWs);
      pendingWs = "";
      emitSame(p.text);
      continue;
    }
    if (pendingWs) {
      del += del ? pendingWs : "";
      add += add ? pendingWs : "";
      pendingWs = "";
    }
    if (p.type === "del") del += p.text;
    else add += p.text;
  }
  flush();
  if (pendingWs) emitSame(pendingWs);
  return res;
}

/** 원본 대비 얼마나 바뀌었나 (0 = 그대로, 1 = 전부 새로). 공백은 세지 않는다 */
export function changeRatio(parts: DiffPart[]) {
  const words = (t: string) => t.split(/\s+/).filter(Boolean).length;
  let same = 0;
  let changed = 0;
  for (const p of parts) {
    const w = words(p.text);
    if (p.type === "same") same += w;
    else changed += w;
  }
  const total = same + changed;
  return total ? changed / total : 0;
}

export function changeLabel(r: number) {
  if (r === 0) return "그대로 둠";
  if (r < 0.2) return "조금 고침";
  if (r < 0.6) return "많이 고침";
  return "거의 새로 씀";
}
