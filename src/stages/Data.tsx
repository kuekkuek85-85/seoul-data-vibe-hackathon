import { useEffect, useMemo, useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, Bot, CheckCircle2, Circle, ExternalLink, FileText, HelpCircle, ImageDown, FileUp, Lightbulb, Plus, RefreshCw, Search, SearchX, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AutoField } from "@/components/AutoField";
import { ImageUpload, saveTeamImage } from "@/components/ImageUpload";
import { WriteFirst } from "@/components/WriteFirst";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEntries } from "@/hooks/useEntries";
import { useMe } from "@/hooks/useMe";
import { useTeamTable } from "@/hooks/useTeamTable";
import { MAX_CSV_MB, parseCsvFile, decodeKorean, toNum, type ParsedCsv } from "@/lib/csv";
import { DATA_QUALITY, DATA_SITES, STAGE_MAP } from "@/lib/stages";
import { run, supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import Papa from "papaparse";
import { Section, StageHeader, Tip } from "./ui";

type Source = { id: string; title: string; site: string | null; url: string | null; provider: string | null; period: string | null; size_note: string | null; license_note: string | null };
type Dataset = {
  id: string;
  file_name: string | null;
  storage_path: string | null;
  encoding: string | null;
  row_count: number | null;
  columns: { name: string; blanks: number; numeric?: boolean }[];
  column_notes: Record<string, { meaning?: string; unit?: string }>;
  quality_checks: Record<string, boolean>;
};
type Verification = { id: string; ai_claim: string | null; found_value: string | null; location: string | null; matched: boolean | null };
type Chart = { id: string; kind: string };

// ---------- (1) 출처 카드 ----------
function SourceCards() {
  const { me } = useMe();
  const { rows, reload } = useTeamTable<Source>("data_sources", me?.team.id);
  const [stuck, setStuck] = useState(false);

  const add = () => run(supabase.from("data_sources").insert({ team_id: me!.team.id, title: "" }), reload);
  const upd = (id: string, patch: Partial<Source>) => run(supabase.from("data_sources").update(patch).eq("id", id), reload);
  const del = (id: string) => run(supabase.from("data_sources").delete().eq("id", id), reload);

  const stuckChoice = async (choice: "similar" | "narrow") => {
    await supabase.rpc("log_data_stuck", { p_choice: choice });
    toast(choice === "similar" ? "비슷한 데이터를 찾아봐요. 키워드를 바꿔 검색해 보세요." : "아이디어 단계로 가서 문제를 좁혀 봐요.");
    setStuck(false);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
      <div className="space-y-4">
        {rows.map((s, i) => (
          <div key={s.id} className="space-y-3 rounded-md border p-4">
            <div className="flex items-center justify-between">
              <div className="font-bold">출처 카드 {i + 1}</div>
              <Button size="icon" variant="ghost" onClick={() => del(s.id)} aria-label="카드 지우기">
                <Trash2 />
              </Button>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="데이터 이름 *" defaultValue={s.title} onSave={(v) => upd(s.id, { title: v })} />
              <div className="space-y-1.5">
                <Label>사이트명</Label>
                <select className="h-10 w-full rounded-md border bg-background px-3" defaultValue={s.site ?? ""} onChange={(e) => upd(s.id, { site: e.target.value })}>
                  <option value="">골라 주세요</option>
                  {DATA_SITES.map((d) => (
                    <option key={d.name}>{d.name}</option>
                  ))}
                </select>
              </div>
              <Field label="링크" defaultValue={s.url} onSave={(v) => upd(s.id, { url: v })} />
              <Field label="제공 기관" defaultValue={s.provider} onSave={(v) => upd(s.id, { provider: v })} />
              <Field label="기준 시점" defaultValue={s.period} placeholder="예) 2025년 12월" onSave={(v) => upd(s.id, { period: v })} />
              <Field label="대략적인 크기(행 수)" defaultValue={s.size_note} onSave={(v) => upd(s.id, { size_note: v })} />
              <Field label="이용 조건(저작권)" defaultValue={s.license_note} placeholder="예) 출처 표시" onSave={(v) => upd(s.id, { license_note: v })} />
            </div>
          </div>
        ))}
        <Button variant="outline" onClick={add}>
          <Plus /> 출처 카드 추가
        </Button>
      </div>
      <aside className="space-y-4">
        <div className="rounded-md bg-muted p-4">
          <div className="mb-2 font-bold">추천 사이트</div>
          <ul className="space-y-1.5">
            {DATA_SITES.filter((d) => d.url).map((d) => (
              <li key={d.name}>
                <a href={d.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary underline">
                  {d.name} <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-3 text-sm text-muted-foreground">
            검색 팁: <b>자치구별</b>, <b>연도별</b>을 붙여 봐요
          </div>
        </div>
        <Button variant="outline" className="w-full" onClick={() => setStuck((v) => !v)}>
          <SearchX /> 필요한 데이터를 못 찾았어요
        </Button>
        {stuck && (
          <div className="space-y-2 rounded-md border p-3 text-sm">
            <p>괜찮아요. 둘 중 하나를 골라 봐요.</p>
            <Button size="sm" className="w-full" variant="secondary" onClick={() => stuckChoice("similar")}>
              비슷한 데이터로 바꾸기
            </Button>
            <Button size="sm" className="w-full" variant="secondary" onClick={() => stuckChoice("narrow")}>
              문제 좁히기 (아이디어 단계 수정)
            </Button>
          </div>
        )}
      </aside>
    </div>
  );
}

function Field({ label, defaultValue, placeholder, onSave }: { label: string; defaultValue: string | null; placeholder?: string; onSave: (v: string) => void }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input defaultValue={defaultValue ?? ""} placeholder={placeholder} onBlur={(e) => e.target.value !== (defaultValue ?? "") && onSave(e.target.value)} />
    </div>
  );
}

// ---------- (2) 데이터 살펴보기 ----------
const QUALITY = DATA_QUALITY;

function DatasetExplorer({ onParsed }: { onParsed: (p: ParsedCsv | null) => void }) {
  const { me } = useMe();
  const { rows: datasets, reload: reloadDatasets } = useTeamTable<Dataset>("datasets", me?.team.id);
  const { rows: sources } = useTeamTable<Source>("data_sources", me?.team.id);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedCsv | null>(null);
  const [busy, setBusy] = useState(false);
  const active = datasets.find((d) => d.id === activeId) ?? datasets[0];

  // 저장된 CSV를 다시 열어 미리보기를 만든다
  useEffect(() => {
    if (!active?.storage_path) return;
    let alive = true;
    supabase.storage
      .from("datasets")
      .download(active.storage_path)
      .then(async ({ data }) => {
        if (!data || !alive) return;
        const { text, encoding } = decodeKorean(await data.arrayBuffer());
        const res = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: "greedy", transformHeader: (h) => h.trim() });
        const p: ParsedCsv = {
          encoding,
          headers: (res.meta.fields ?? []).filter(Boolean),
          rows: res.data,
          rowCount: res.data.length,
          columns: active.columns.map((c) => ({ ...c, numeric: !!c.numeric })),
          summary: {},
        };
        setParsed(p);
        onParsed(p);
      });
    return () => {
      alive = false;
    };
  }, [active?.id, active?.storage_path]); // eslint-disable-line react-hooks/exhaustive-deps

  // 잘못 올린 파일 지우기 (저장소 파일 + 기록). replacing이면 새 파일을 올린 뒤 이전 파일을 지운다
  const removeDataset = async (d: Dataset, quiet = false) => {
    const { error } = await supabase.from("datasets").delete().eq("id", d.id);
    if (error) {
      toast.error("파일을 지우지 못했어요. 다시 눌러 주세요.");
      return false;
    }
    if (d.storage_path) await supabase.storage.from("datasets").remove([d.storage_path]);
    if (activeId === d.id || !activeId) setActiveId(null);
    setParsed(null);
    onParsed(null);
    await reloadDatasets();
    if (!quiet) toast.success(`'${d.file_name ?? "CSV"}' 파일을 지웠어요.`);
    return true;
  };
  const askRemove = (d: Dataset) => {
    if (confirm(`'${d.file_name ?? "CSV"}' 파일을 지울까요?\n이 파일에 적은 열 설명과 점검 체크도 함께 지워져요.`)) removeDataset(d);
  };

  const upload = async (file: File, replace?: Dataset) => {
    if (!me) return;
    setBusy(true);
    try {
      const p = await parseCsvFile(file);
      const path = `${me.team.id}/${Date.now()}.csv`;
      const { error } = await supabase.storage.from("datasets").upload(path, file, { contentType: "text/csv" });
      if (error) throw new Error("파일을 저장하지 못했어요.");
      const { data, error: e2 } = await supabase
        .from("datasets")
        .insert({
          team_id: me.team.id,
          source_id: sources[0]?.id ?? null,
          file_name: file.name,
          storage_path: path,
          encoding: p.encoding,
          row_count: p.rowCount,
          columns: p.columns,
          summary: p.summary,
        })
        .select()
        .single();
      if (e2) throw e2;
      if (replace) await removeDataset(replace, true);
      // 목록을 먼저 새로 읽어야 방금 올린 파일이 '지금 파일'이 된다 (안 그러면 열 설명이 이전 파일에 저장됨)
      await reloadDatasets();
      setActiveId(data.id);
      setParsed(p);
      onParsed(p);
      toast.success(replace ? `'${replace.file_name ?? "이전 파일"}'을 지우고 새 파일로 바꿨어요.` : p.encoding === "euc-kr" ? "EUC-KR 파일이라 한글을 맞춰서 읽었어요." : "파일을 읽었어요.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // 열 설명·점검은 서버가 한 키씩 합쳐 저장한다 (연달아 저장해도 앞의 것이 사라지지 않게)
  const saveNote = async (col: string, key: "meaning" | "unit", v: string) => {
    if (!active) return;
    await run(supabase.rpc("set_dataset_note", { p_dataset: active.id, p_col: col, p_field: key, p_value: v }), reloadDatasets);
  };
  // 체크박스는 화면에 먼저 반영하고(빠르게 여러 개 눌러도 바로 보이게) 서버에 한 키씩 저장
  const [qc, setQc] = useState<Record<string, boolean>>({});
  const qcKey = JSON.stringify(active?.quality_checks ?? {});
  useEffect(() => setQc(JSON.parse(qcKey)), [active?.id, qcKey]);
  const toggleQ = async (k: string) => {
    if (!active) return;
    const v = !qc[k];
    setQc((p) => ({ ...p, [k]: v }));
    await run(supabase.rpc("set_dataset_check", { p_dataset: active.id, p_key: k, p_value: v }), reloadDatasets);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="default" disabled={busy}>
          <label className="cursor-pointer">
            <FileUp /> {busy ? "읽는 중..." : `CSV 올리기 (${MAX_CSV_MB}MB까지)`}
            <input
              type="file"
              accept=".csv,text/csv"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload(f);
                e.target.value = "";
              }}
            />
          </label>
        </Button>
        {datasets.length > 1 && (
          <select className="h-10 rounded-md border bg-background px-3" value={active?.id} onChange={(e) => setActiveId(e.target.value)}>
            {datasets.map((d) => (
              <option key={d.id} value={d.id}>
                {d.file_name}
              </option>
            ))}
          </select>
        )}
        <span className="text-muted-foreground">한글 깨짐은 자동으로 고쳐요</span>
      </div>

      {active && (
        <>
          <div className="flex flex-wrap gap-4 text-sm">
            <span>
              파일: <b>{active.file_name}</b>
            </span>
            <span>
              행 수: <b className="tabular">{active.row_count?.toLocaleString()}</b>
            </span>
            <span>
              열 수: <b className="tabular">{active.columns.length}</b>
            </span>
            <span>인코딩: {active.encoding}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-dashed p-2 text-sm">
            <span className="text-muted-foreground">파일을 잘못 올렸나요?</span>
            <Button asChild size="sm" variant="outline" disabled={busy}>
              <label className="cursor-pointer">
                <RefreshCw /> 다른 파일로 다시 올리기
                <input
                  type="file"
                  accept=".csv,text/csv"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) upload(f, active);
                    e.target.value = "";
                  }}
                />
              </label>
            </Button>
            <Button size="sm" variant="outline" className="border-destructive/40 text-destructive hover:bg-destructive/10" disabled={busy} onClick={() => askRemove(active)}>
              <Trash2 /> 이 파일 지우기
            </Button>
          </div>

          {parsed && (
            <div className="max-h-80 overflow-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-muted">
                  <tr>
                    <th className="px-2 py-1 text-left tabular">#</th>
                    {parsed.headers.map((h) => (
                      <th key={h} className="whitespace-nowrap px-2 py-1 text-left">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {parsed.rows.slice(0, 20).map((r, i) => (
                    <tr key={i} className="border-t">
                      <td className="px-2 py-1 text-muted-foreground tabular">{i + 1}</td>
                      {parsed.headers.map((h) => (
                        <td key={h} className="whitespace-nowrap px-2 py-1">
                          {r[h]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div>
            <h3 className="mb-1 font-bold">열 설명 <span className="font-normal text-muted-foreground">(3개 이상)</span></h3>
            <p className="mb-3 text-muted-foreground">뜻과 단위를 적어요</p>
            <div className="space-y-2">
              {active.columns.map((c) => (
                <div key={`${active.id}-${c.name}`} className="grid items-center gap-2 md:grid-cols-[180px_70px_1fr_140px]">
                  <div className="truncate font-semibold" title={c.name}>
                    {c.name}
                  </div>
                  <div className="text-xs text-muted-foreground">빈칸 {c.blanks}</div>
                  <Input placeholder="뜻" defaultValue={active.column_notes?.[c.name]?.meaning ?? ""} onBlur={(e) => saveNote(c.name, "meaning", e.target.value)} />
                  <Input placeholder="단위" defaultValue={active.column_notes?.[c.name]?.unit ?? ""} onBlur={(e) => saveNote(c.name, "unit", e.target.value)} />
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-2 font-bold">점검 체크리스트</h3>
            <ul className="grid gap-2 md:grid-cols-2">
              {QUALITY.map((q) => (
                <li key={q.key} className={cn("rounded-xl border p-3", qc[q.key] ? "border-ok/50 bg-ok/5" : "bg-white")}>
                  <label className="flex items-start gap-2">
                    <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={!!qc[q.key]} onChange={() => toggleQ(q.key)} />
                    <span>
                      <b className="text-dm-900">{q.short}</b>
                      <span className="block">{q.q}</span>
                    </span>
                  </label>
                  <details className="ml-7 mt-1 text-sm text-muted-foreground">
                    <summary className="cursor-pointer select-none">왜 봐야 하나요?</summary>
                    {q.why}
                  </details>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

// ---------- (3) 분석과 시각화 ----------
type Agg = "sum" | "count" | "avg" | "raw";
const AGG_LABEL: Record<Agg, string> = { sum: "같은 값끼리 합계", count: "같은 값끼리 개수", avg: "같은 값끼리 평균", raw: "묶지 않고 앞 60줄" };
const TOP = 20;

/** 열을 골라 바로 그려 보는 차트. 목록형 데이터(한 줄 = 시설 하나)도 볼 수 있게 가로축 값끼리 묶는다. */
/** 화면의 차트(SVG)를 흰 배경 PNG로 바꾼다 */
async function chartToPng(box: HTMLElement, title: string): Promise<Blob> {
  const svg = box.querySelector("svg.recharts-surface") as SVGSVGElement | null;
  if (!svg) throw new Error("그래프를 찾지 못했어요.");
  const { width, height } = svg.getBoundingClientRect();
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.querySelectorAll(".recharts-tooltip-cursor").forEach((n) => n.remove()); // 마우스 올린 막대의 회색 강조는 빼고
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  clone.setAttribute("font-family", getComputedStyle(box).fontFamily);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    await new Promise((ok, fail) => ((img.onload = ok), (img.onerror = fail), (img.src = url)));
    const scale = 2, pad = 24, head = 44;
    const canvas = document.createElement("canvas");
    canvas.width = (width + pad * 2) * scale;
    canvas.height = (height + pad + head) * scale;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(scale, scale);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width + pad * 2, height + pad + head);
    ctx.fillStyle = "#111";
    ctx.font = `bold 18px ${getComputedStyle(box).fontFamily}`;
    ctx.fillText(title, pad, 30);
    ctx.drawImage(img, pad, head, width, height);
    return await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("그래프를 저장하지 못했어요."))), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

const MAX_CHARTS = 3;

function SimpleChart({ parsed }: { parsed: ParsedCsv | null }) {
  const { me } = useMe();
  const { rows: saved } = useTeamTable<Chart>("charts", me?.team.id, { filter: { kind: "chart" } });
  const [saving, setSaving] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const [x, setX] = useState("");
  const [y, setY] = useState("");
  const [agg, setAgg] = useState<Agg>("count");
  const [kind, setKind] = useState<"bar" | "line">("bar");
  const needY = agg !== "count";
  const { data, groups } = useMemo(() => {
    if (!parsed || !x || (needY && !y)) return { data: [], groups: 0 };
    if (agg === "raw") {
      const d = parsed.rows
        .map((r) => ({ x: r[x], y: toNum(r[y]) }))
        .filter((d) => !Number.isNaN(d.y))
        .slice(0, 60);
      return { data: d, groups: d.length };
    }
    const m = new Map<string, { sum: number; n: number }>();
    for (const r of parsed.rows) {
      const k = (r[x] ?? "").trim() || "(빈칸)";
      const v = needY ? toNum(r[y]) : 1;
      if (Number.isNaN(v)) continue;
      const g = m.get(k) ?? { sum: 0, n: 0 };
      g.sum += v;
      g.n += 1;
      m.set(k, g);
    }
    const all = [...m.entries()].map(([k, g]) => ({ x: k, y: agg === "count" ? g.n : agg === "avg" ? Math.round((g.sum / g.n) * 100) / 100 : g.sum }));
    // 꺾은선은 가로축 순서(연도·월 등)대로, 막대는 큰 값부터
    all.sort((a, b) => (kind === "line" ? a.x.localeCompare(b.x, "ko", { numeric: true }) : b.y - a.y));
    return { data: all.slice(0, TOP), groups: all.length };
  }, [parsed, x, y, agg, kind, needY]);
  const title = `${x}별 ${agg === "count" ? "개수" : `${y} ${agg === "sum" ? "합계" : agg === "avg" ? "평균" : ""}`.trim()}`;
  const save = async () => {
    if (!me || !boxRef.current) return;
    setSaving(true);
    try {
      const blob = await chartToPng(boxRef.current, title);
      await saveTeamImage(me.team.id, "chart", blob, title);
      toast.success("그래프를 저장했어요. 아래에서 한 줄 설명을 고칠 수 있어요.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  if (!parsed) return <p className="text-sm text-muted-foreground">CSV를 올리면 열을 골라 간단한 그래프를 볼 수 있어요.</p>;
  const sel = "h-10 rounded-md border bg-background px-3";
  const yName = agg === "count" ? "개수" : `${y} ${agg === "sum" ? "합계" : agg === "avg" ? "평균" : ""}`.trim();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <select className={sel} value={x} onChange={(e) => setX(e.target.value)} aria-label="가로축 열">
          <option value="">가로축 열 (예: 구, 동, 연도)</option>
          {parsed.headers.map((h) => (
            <option key={h}>{h}</option>
          ))}
        </select>
        <select className={sel} value={agg} onChange={(e) => setAgg(e.target.value as Agg)} aria-label="묶는 방법">
          {(Object.keys(AGG_LABEL) as Agg[]).map((k) => (
            <option key={k} value={k}>
              {AGG_LABEL[k]}
            </option>
          ))}
        </select>
        {needY && (
          <select className={sel} value={y} onChange={(e) => setY(e.target.value)} aria-label="세로축 열">
            <option value="">세로축 열 (숫자)</option>
            {parsed.headers.map((h) => (
              <option key={h}>{h}</option>
            ))}
          </select>
        )}
        <select className={sel} value={kind} onChange={(e) => setKind(e.target.value as "bar" | "line")} aria-label="그래프 모양">
          <option value="bar">막대</option>
          <option value="line">꺾은선</option>
        </select>
      </div>
      {!x || (needY && !y) ? (
        <p className="rounded-md bg-muted p-3 text-sm">
          {!x ? "① 가로축 열을 골라요" : "② 숫자 열을 골라요"} · 팁: 시설 목록은 '같은 값끼리 개수'로
        </p>
      ) : data.length === 0 ? (
        <p className="rounded-md bg-warn/20 p-3">숫자가 든 열을 골라 주세요</p>
      ) : (
        <div ref={boxRef} className="h-80 w-full rounded-md border p-2">
          <ResponsiveContainer>
            {kind === "bar" ? (
              <BarChart data={data} margin={{ bottom: 40 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="x" interval={0} angle={-35} textAnchor="end" tick={{ fontSize: 12 }} />
                <YAxis />
                <Tooltip />
                <Bar dataKey="y" fill="hsl(221 83% 45%)" name={yName} />
              </BarChart>
            ) : (
              <LineChart data={data} margin={{ bottom: 40 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="x" interval={0} angle={-35} textAnchor="end" tick={{ fontSize: 12 }} />
                <YAxis />
                <Tooltip />
                <Line dataKey="y" stroke="hsl(221 83% 45%)" name={yName} />
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={save} disabled={saving || data.length === 0 || saved.length >= MAX_CHARTS}>
          <ImageDown /> {saving ? "저장 중..." : "이 그래프 저장"}
        </Button>
        <span className="text-sm text-muted-foreground">
          {agg !== "raw" && groups > TOP && `값이 ${groups}가지라 ${kind === "line" ? "앞" : "큰 값부터"} ${TOP}개만 그렸어요. `}
          {saved.length >= MAX_CHARTS ? `${MAX_CHARTS}장까지 저장돼요` : "저장한 그래프는 발표 자료에 써요"}
        </span>
      </div>
    </div>
  );
}

function Verifications() {
  const { me } = useMe();
  const { rows, reload } = useTeamTable<Verification>("verifications", me?.team.id);
  const upd = (id: string, patch: Partial<Verification>) => run(supabase.from("verifications").update(patch).eq("id", id), reload);
  return (
    <div className="space-y-3">
      {rows.map((v) => (
        <div key={v.id} className="grid gap-2 rounded-md border p-3 md:grid-cols-2">
          <Field label="AI가 말한 숫자·내용" defaultValue={v.ai_claim} onSave={(x) => upd(v.id, { ai_claim: x })} />
          <Field label="원본에서 찾은 값" defaultValue={v.found_value} onSave={(x) => upd(v.id, { found_value: x })} />
          <Field label="찾은 위치 (몇 번째 행, 어느 열)" defaultValue={v.location} onSave={(x) => upd(v.id, { location: x })} />
          <div className="space-y-1.5">
            <Label>일치하나요?</Label>
            <div className="flex gap-2">
              <Button size="sm" variant={v.matched === true ? "default" : "outline"} onClick={() => upd(v.id, { matched: true })}>
                맞아요
              </Button>
              <Button size="sm" variant={v.matched === false ? "destructive" : "outline"} onClick={() => upd(v.id, { matched: false })}>
                달라요
              </Button>
              <Button size="sm" variant="ghost" onClick={() => run(supabase.from("verifications").delete().eq("id", v.id), reload)}>
                지우기
              </Button>
            </div>
          </div>
        </div>
      ))}
      <Button variant="outline" onClick={() => run(supabase.from("verifications").insert({ team_id: me!.team.id }), reload)}>
        <Plus /> 검증 추가
      </Button>
    </div>
  );
}

export function Data() {
  const { me } = useMe();
  const [parsed, setParsed] = useState<ParsedCsv | null>(null);
  const { rows: sources } = useTeamTable<Source>("data_sources", me?.team.id);
  const { rows: datasets } = useTeamTable<Dataset>("datasets", me?.team.id);
  const { rows: charts } = useTeamTable<Chart>("charts", me?.team.id, { filter: { kind: "chart" } });
  const { rows: vers } = useTeamTable<Verification>("verifications", me?.team.id);

  const notesFilled = Math.max(0, ...datasets.map((d) => Object.values(d.column_notes ?? {}).filter((n) => n?.meaning?.trim()).length));
  const missing: string[] = [];
  if (!sources.some((s) => s.title.trim())) missing.push("출처 카드 1개");
  if (notesFilled < 3) missing.push(`열 설명 ${3 - notesFilled}개 더`);
  if (charts.length < 1) missing.push("그래프 저장 1장");
  // 외부 AI로 분석한 팀만: AI가 말한 숫자를 원본에서 확인해야 완료
  const { value } = useEntries();
  const usedAi = !!value("external_ai_log").trim();
  if (usedAi && !vers.some((v) => v.found_value && v.matched != null)) missing.push("AI 결과 검증");

  // 자기 점검 = '살펴보기' 탭의 점검 체크리스트. 가장 많이 점검한 데이터 파일 기준.
  const [tab, setTab] = useState("find");
  const best = datasets.reduce<Dataset | null>((a, d) => {
    const n = (x: Dataset | null) => DATA_QUALITY.filter((q) => x?.quality_checks?.[q.key]).length;
    return n(d) > n(a) ? d : a;
  }, null);
  const qualityOk = !!best && DATA_QUALITY.every((q) => best.quality_checks?.[q.key]);

  return (
    <div className="space-y-6">
      <StageHeader stage="data">
        <Tip>1~4 탭을 차례로 채우고, <b>4번 탭 맨 아래</b>에서 마무리해요</Tip>
      </StageHeader>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="find">1. 데이터 찾기</TabsTrigger>
          <TabsTrigger value="look">2. 살펴보기</TabsTrigger>
          <TabsTrigger value="analyze">3. 분석·시각화</TabsTrigger>
          <TabsTrigger value="insight">4. 인사이트</TabsTrigger>
        </TabsList>
        <TabsContent value="find" forceMount className="data-[state=inactive]:hidden">
          <Section title="출처 카드" icon={FileText} desc="데이터 1개 = 카드 1장">
            <SourceCards />
          </Section>
        </TabsContent>
        <TabsContent value="look" forceMount className="data-[state=inactive]:hidden">
          <Section title="데이터 살펴보기" icon={Search}>
            <DatasetExplorer onParsed={setParsed} />
          </Section>
        </TabsContent>
        <TabsContent value="analyze" forceMount className="data-[state=inactive]:hidden">
          <div className="space-y-5">
            <Section title="분석 질문" icon={HelpCircle} desc="그리기 전에, 궁금한 것부터">
              <AutoField field="analysis_questions" label="분석 질문 (1개 이상)" required rows={3} />
            </Section>
            <Section title="간단 차트" icon={BarChart3} desc="열 고르기 → 그리기 → 저장, 또는 외부에서 만든 그래프 이미지 붙여넣기 (1장 이상)">
              <div className="space-y-5">
                <SimpleChart parsed={parsed} />
                <ImageUpload kind="chart" max={MAX_CHARTS} label="저장한 그래프 (한 줄 설명)" pasteable={tab === "analyze"} />
              </div>
            </Section>
            <Section title="외부 AI 사용 기록" icon={Bot} desc="Gemini·ChatGPT를 썼다면 적어요 (선택)">
              <AutoField field="external_ai_log" label="어떤 도구에 어떤 질문을 했나요? (썼다면)" rows={2} />
            </Section>
            <Section
              title={usedAi ? "AI 결과 검증 (필수)" : "AI 결과 검증 (외부 AI를 썼다면)"}
              icon={ShieldCheck}
              desc="AI가 말한 숫자 하나, 원본에서 직접 찾아봐요"
            >
              <Verifications />
            </Section>
          </div>
        </TabsContent>
        <TabsContent value="insight" forceMount className="data-[state=inactive]:hidden">
          <Section title="인사이트와 문제 확정" icon={Lightbulb} desc="이 한 문장이 기획서·발표·심사에 그대로 쓰여요">
            <AutoField field="insight" label="데이터를 보니 ○○이다. 그래서 우리는 ○○를 해결한다." required rows={3} />
          </Section>
          <div className="mt-5">
          <WriteFirst
            def={STAGE_MAP.data}
            extraReady={{ ok: missing.length === 0, missing }}
            selfCheckElsewhere={{
              ok: qualityOk,
              content: (
                <div className="space-y-2 text-sm">
                  <p className="text-muted-foreground">
                    {datasets.length === 0 ? "CSV를 올리고 '2. 살펴보기'에서 체크해요" : "'2. 살펴보기'에서 체크해요"}
                  </p>
                  <ul className="flex flex-wrap gap-2">
                    {DATA_QUALITY.map((q) => {
                      const ok = !!best?.quality_checks?.[q.key];
                      return (
                        <li key={q.key} className={cn("flex items-center gap-1 rounded-full px-3 py-1", ok ? "bg-ok text-ok-foreground" : "bg-muted text-muted-foreground")}>
                          {ok ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />} {q.short}
                        </li>
                      );
                    })}
                  </ul>
                  {!qualityOk && (
                    <Button size="sm" variant="outline" onClick={() => (setTab("look"), window.scrollTo({ top: 0, behavior: "smooth" }))}>
                      살펴보기 탭으로 가기
                    </Button>
                  )}
                </div>
              ),
            }}
            aiLabel="AI에게 근거 질문 받기"
          />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
