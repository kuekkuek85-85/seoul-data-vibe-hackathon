import Papa from "papaparse";

export type ParsedCsv = {
  encoding: "utf-8" | "euc-kr";
  headers: string[];
  rows: Record<string, string>[];
  rowCount: number;
  columns: { name: string; blanks: number; numeric: boolean }[];
  summary: Record<string, { min: number; max: number; mean: number; count: number }>;
};

export const MAX_CSV_MB = 50;
export const MAX_CSV_BYTES = MAX_CSV_MB * 1024 * 1024;

/**
 * 인코딩 자동 판별 (PRD 4-4).
 * UTF-8로 읽어서 깨진 글자(U+FFFD) 비율이 높으면 EUC-KR로 다시 읽는다.
 * 공공데이터 CSV는 EUC-KR(CP949)이 많다.
 */
export function decodeKorean(buf: ArrayBuffer): { text: string; encoding: "utf-8" | "euc-kr" } {
  const countBad = (s: string) => (s.match(/�/g) ?? []).length;
  const utf8 = new TextDecoder("utf-8").decode(buf);
  const bad = countBad(utf8);
  // 올바른 UTF-8 파일은 깨진 글자가 0개다. 하나라도 있으면 EUC-KR로 읽어 보고 더 깨끗한 쪽을 쓴다.
  // (비율 기준을 쓰면 숫자가 대부분이고 제목줄만 한글인 파일을 놓친다)
  if (bad > 0) {
    try {
      const euckr = new TextDecoder("euc-kr").decode(buf);
      if (countBad(euckr) < bad) return { text: euckr, encoding: "euc-kr" };
    } catch {
      /* 브라우저가 euc-kr을 모르면 utf-8 결과를 쓴다 */
    }
  }
  return { text: utf8.replace(/^﻿/, ""), encoding: "utf-8" };
}

const toNum = (s: string) => {
  const t = (s ?? "").replace(/,/g, "").trim();
  if (t === "" || t === "-") return NaN;
  return Number(t);
};

export async function parseCsvFile(file: File): Promise<ParsedCsv> {
  if (file.size > MAX_CSV_BYTES) throw new Error(`파일이 ${MAX_CSV_MB}MB보다 커요. 필요한 열과 행만 남겨서 다시 올려 주세요.`);
  const buf = await file.arrayBuffer();
  const { text, encoding } = decodeKorean(buf);
  const res = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: "greedy", transformHeader: (h) => h.trim() });
  const headers = (res.meta.fields ?? []).filter(Boolean);
  const rows = res.data;
  const columns = headers.map((h) => {
    let blanks = 0;
    let nums = 0;
    for (const r of rows) {
      const v = r[h];
      if (v == null || String(v).trim() === "") blanks++;
      else if (!Number.isNaN(toNum(v))) nums++;
    }
    const filled = rows.length - blanks;
    return { name: h, blanks, numeric: filled > 0 && nums / filled > 0.9 };
  });
  const summary: ParsedCsv["summary"] = {};
  for (const c of columns.filter((c) => c.numeric)) {
    const vals = rows.map((r) => toNum(r[c.name])).filter((n) => !Number.isNaN(n));
    if (!vals.length) continue;
    // 행이 많으면 Math.min(...vals)가 터지므로 한 번 돌며 구한다
    let min = Infinity, max = -Infinity, sum = 0;
    for (const n of vals) {
      if (n < min) min = n;
      if (n > max) max = n;
      sum += n;
    }
    summary[c.name] = {
      min,
      max,
      mean: Math.round((sum / vals.length) * 100) / 100,
      count: vals.length,
    };
  }
  return { encoding, headers, rows, rowCount: rows.length, columns, summary };
}

export { toNum };
