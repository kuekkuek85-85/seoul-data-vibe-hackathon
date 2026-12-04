import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** 문체 규칙: em dash, en dash 금지. 짧은 대시로 바꾼다. */
export function noDash(s: string) {
  return s.replace(/[\u2014\u2013]/g, "-");
}

/** 받침에 따라 을/를을 붙인다. 예) "밤길 등대" -> "밤길 등대를", "앱" -> "앱을" */
export function withEulReul(word: string) {
  const w = word.trim();
  const last = w.charCodeAt(w.length - 1);
  if (last >= 0xac00 && last <= 0xd7a3) return `${w}${(last - 0xac00) % 28 === 0 ? "를" : "을"}`;
  return `${w}을(를)`;
}

export function fmtTime(iso?: string | null) {
  if (!iso) return "-";
  return new Date(iso).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
}

export function minutesSince(iso?: string | null) {
  if (!iso) return Infinity;
  return (Date.now() - new Date(iso).getTime()) / 60000;
}

/** 엑셀에서 한글이 깨지지 않도록 UTF-8 BOM을 붙인 CSV 다운로드 */
export function downloadCsv(filename: string, rows: Record<string, unknown>[]) {
  if (rows.length === 0) rows = [{ 안내: "내보낼 데이터가 없어요" }];
  const headers = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
  const esc = (v: unknown) => {
    const s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const body = [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\r\n");
  const blob = new Blob(["﻿" + body], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** 팀 표시: "동대문01"처럼 코드만, 팀이 따로 이름을 지었으면 "동대문01 밤길 등대" */
export function teamLabel(t?: { code?: string | null; name?: string | null } | null) {
  if (!t) return "";
  const code = (t.code ?? "").trim();
  const name = (t.name ?? "").trim();
  return !name || name === code ? code : `${code} ${name}`.trim();
}
