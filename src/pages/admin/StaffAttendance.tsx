import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCheck, ChevronRight, Eraser, PenLine, Plus, Trash2, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { SignaturePad, type SignaturePadHandle } from "@/components/SignaturePad";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useEvent } from "@/hooks/useEvent";
import { supabase } from "@/lib/supabase";
import { getScopeEvent, scopeFilter, withScope } from "@/lib/scope";
import { cn } from "@/lib/utils";

export const STAFF_KINDS = ["교사", "멘토", "심사위원", "기타"] as const;
export type StaffKind = (typeof STAFF_KINDS)[number];
export type StaffRow = { id: string; kind: StaffKind; affiliation: string; name: string; signature: string | null; signed_at: string | null; created_at: string };

const hhmm = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }) : "");
const kindOrder = (k: string) => Math.max(0, STAFF_KINDS.indexOf(k as StaffKind));
export const sortStaff = (rows: StaffRow[]) =>
  [...rows].sort((a, b) => kindOrder(a.kind) - kindOrder(b.kind) || a.affiliation.localeCompare(b.affiliation, "ko") || a.name.localeCompare(b.name, "ko"));

/** 관리자가 한꺼번에 서명 처리할 때 쓰는 이름 서명 그림 (가로 600 × 세로 150 PNG) */
function nameSignature(name: string) {
  const c = document.createElement("canvas");
  c.width = 600;
  c.height = 150;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = "#111";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let size = 96;
  const font = (px: number) => `italic 700 ${px}px "Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
  ctx.font = font(size);
  while (ctx.measureText(name).width > 540 && size > 30) ctx.font = font((size -= 4));
  ctx.fillText(name, 300, 80);
  return c.toDataURL("image/png");
}

/** 명단 + 서명을 읽는다 (운영진만) */
export function useStaffAttendance() {
  const [rows, setRows] = useState<StaffRow[]>([]);
  const load = async () => {
    const { data, error } = await withScope(supabase.from("staff_attendance").select("*").order("created_at"), await scopeFilter("staff_attendance"));
    if (!error) setRows(sortStaff((data ?? []) as StaffRow[]));
  };
  useEffect(() => {
    load();
  }, []);
  return { rows, reload: load };
}

/** "구분, 소속, 이름" 줄을 읽는다. 칸이 하나면 이름, 둘이면 소속·이름 */
function parseLines(text: string, fallbackKind: StaffKind) {
  return text
    .split(/\r?\n/)
    .map((l) => l.split(/[,\t]/).map((x) => x.trim()).filter(Boolean))
    .filter((c) => c.length)
    .map((c) => {
      const kind = (STAFF_KINDS as readonly string[]).includes(c[0]) ? (c.shift() as StaffKind) : fallbackKind;
      const name = c.pop() ?? "";
      return { kind, affiliation: c.join(" ").slice(0, 60), name: name.slice(0, 40) };
    })
    .filter((r) => r.name);
}

/** 출석부 탭 아래 카드: 선생님·멘토·심사위원이 대시보드 한 대에서 차례로 서명 */
export function StaffAttendanceCard({ rows, reload }: { rows: StaffRow[]; reload: () => void }) {
  const { event } = useEvent();
  const [kind, setKind] = useState<StaffKind>("교사");
  const [bulk, setBulk] = useState("");
  const [showBulk, setShowBulk] = useState(false);
  const [signing, setSigning] = useState<string | null>(null); // 서명 창에서 고른 사람 id

  const signed = rows.filter((r) => r.signature).length;

  const add = async () => {
    if (!event) return;
    const list = parseLines(bulk, kind);
    if (!list.length) return toast.error("이름을 한 줄에 한 명씩 적어 주세요.");
    const have = new Set(rows.map((r) => `${r.kind}|${r.affiliation}|${r.name}`));
    const fresh = list.filter((r) => !have.has(`${r.kind}|${r.affiliation}|${r.name}`));
    if (!fresh.length) return toast.message("이미 명단에 있는 분들이에요.");
    const { error } = await supabase.from("staff_attendance").insert(fresh.map((r) => ({ ...r, event_id: event.id })));
    if (error) return toast.error(`넣지 못했어요: ${error.message}`);
    toast.success(`${fresh.length}명을 명단에 넣었어요.`);
    setBulk("");
    setShowBulk(false);
    reload();
  };
  const importJudges = async () => {
    const { data } = await supabase.from("staff_members").select("name, affiliation").eq("event_id", getScopeEvent() ?? "").eq("kind", "judge");
    const lines = ((data ?? []) as { name: string; affiliation: string | null }[]).map((j) => `심사위원, ${j.affiliation ?? ""}, ${j.name}`);
    if (!lines.length) return toast.message("등록된 심사위원이 없어요.");
    setBulk((b) => [b.trim(), ...lines].filter(Boolean).join("\n"));
    setShowBulk(true);
  };
  const removePerson = async (r: StaffRow) => {
    if (!window.confirm(`${r.name} 님을 명단에서 뺄까요? 서명도 함께 지워지고 되돌릴 수 없어요.`)) return;
    const { error } = await supabase.from("staff_attendance").delete().eq("id", r.id);
    if (error) return toast.error(`빼지 못했어요: ${error.message}`);
    reload();
  };
  const clearSig = async (r: StaffRow) => {
    if (!window.confirm(`${r.name} 님의 서명을 지울까요? 되돌릴 수 없어요.`)) return;
    const { error } = await supabase.from("staff_attendance").update({ signature: null, signed_at: null }).eq("id", r.id);
    if (error) return toast.error(`지우지 못했어요: ${error.message}`);
    reload();
  };
  const unsigned = rows.filter((r) => !r.signature);
  const [bulkBusy, setBulkBusy] = useState(false);
  const signAll = async () => {
    if (!unsigned.length) return toast.message("모두 서명했어요.");
    if (!window.confirm(`아직 서명하지 않은 ${unsigned.length}명을 이름으로 한꺼번에 서명 처리할까요?
서명 칸에는 각자의 이름이 들어가요. 잘못 넣은 분은 지우개 버튼으로 서명만 지울 수 있어요.`)) return;
    setBulkBusy(true);
    const now = new Date().toISOString();
    const results = await Promise.all(
      unsigned.map((r) => supabase.from("staff_attendance").update({ signature: nameSignature(r.name), signed_at: now }).eq("id", r.id)),
    );
    setBulkBusy(false);
    const failed = results.filter((x) => x.error).length;
    if (failed) toast.error(`${failed}명은 처리하지 못했어요: ${results.find((x) => x.error)?.error?.message}`);
    else toast.success(`${unsigned.length}명을 서명 처리했어요.`);
    reload();
  };
  const firstUnsigned = rows.find((r) => !r.signature)?.id ?? rows[0]?.id ?? null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>선생님 · 멘토 서명</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant={rows.length && signed === rows.length ? "secondary" : "warn"} className="text-sm">
            서명 {signed} / {rows.length}명
          </Badge>
          <Button variant="outline" size="sm" onClick={() => setShowBulk((v) => !v)}>
            <UserPlus /> 명단 넣기
          </Button>
          <Button variant="outline" size="sm" onClick={importJudges}>
            심사위원 불러오기
          </Button>
          <Button variant="outline" className="ml-auto" disabled={!rows.length} onClick={() => setSigning(firstUnsigned)} title="한 분씩 마우스로 직접 서명">
            <PenLine /> 직접 서명 받기
          </Button>
          <Button disabled={!unsigned.length || bulkBusy} onClick={signAll}>
            <CheckCheck /> {bulkBusy ? "처리하는 중..." : `한꺼번에 서명 처리 (${unsigned.length}명)`}
          </Button>
        </div>

        {showBulk && (
          <div className="space-y-2 rounded-xl border bg-muted/30 p-3">
            <p className="text-sm text-muted-foreground">
              한 줄에 한 명씩 <b className="text-foreground">구분, 소속, 이름</b>으로 적어요. 구분을 빼면 아래에서 고른 구분이 들어가요. 예) <code>교사, 장평중, 김선생</code> / <code>멘토, 서울시립대, 이멘토</code> / <code>박선생</code>
            </p>
            <Textarea rows={5} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={"교사, 장평중, 김선생\n멘토, 서울시립대, 이멘토"} />
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm">구분 없을 때</span>
              {STAFF_KINDS.map((k) => (
                <button key={k} type="button" onClick={() => setKind(k)} className={cn("rounded-md border px-2.5 py-1 text-sm", kind === k ? "border-dm-700 bg-dm-700 text-white" : "bg-background")}>
                  {k}
                </button>
              ))}
              <Button size="sm" className="ml-auto" onClick={add}>
                <Plus /> 명단에 넣기
              </Button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-2 pr-2">연번</th>
                <th className="py-2 pr-2">구분</th>
                <th className="py-2 pr-2">소속</th>
                <th className="py-2 pr-2">이름</th>
                <th className="py-2 pr-2">서명</th>
                <th className="py-2 pr-2">시각</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id} className={cn("border-b", !r.signature && "bg-warn/5")}>
                  <td className="py-1.5 pr-2 tabular text-muted-foreground">{i + 1}</td>
                  <td className="py-1.5 pr-2">{r.kind}</td>
                  <td className="py-1.5 pr-2">{r.affiliation}</td>
                  <td className="py-1.5 pr-2 font-bold">{r.name}</td>
                  <td className="py-1.5 pr-2">{r.signature ? <img src={r.signature} alt={`${r.name} 서명`} className="h-10 rounded border bg-white" /> : <span className="text-muted-foreground">서명 전</span>}</td>
                  <td className="py-1.5 pr-2 tabular text-muted-foreground">{hhmm(r.signed_at)}</td>
                  <td className="whitespace-nowrap py-1.5 text-right">
                    <Button variant="ghost" size="sm" onClick={() => setSigning(r.id)}>
                      <PenLine /> {r.signature ? "다시 서명" : "서명"}
                    </Button>
                    {r.signature && (
                      <Button variant="ghost" size="sm" onClick={() => clearSig(r)} title="서명만 지우기">
                        <Eraser />
                      </Button>
                    )}
                    <Button variant="ghost" size="sm" onClick={() => removePerson(r)} title="명단에서 빼기">
                      <Trash2 />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <p className="py-6 text-center text-muted-foreground">아직 명단이 없어요. 명단 넣기로 선생님·멘토 이름을 넣어 주세요.</p>}
        </div>
      </CardContent>
      {signing && <SignBooth rows={rows} startId={signing} onSaved={reload} onClose={() => setSigning(null)} />}
    </Card>
  );
}

/** 서명 창: 왼쪽에서 내 이름을 고르고 오른쪽 칸에 서명. 저장하면 다음 사람으로 넘어간다 */
function SignBooth({ rows, startId, onSaved, onClose }: { rows: StaffRow[]; startId: string; onSaved: () => void; onClose: () => void }) {
  const [cur, setCur] = useState(startId);
  const [empty, setEmpty] = useState(true);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<Record<string, boolean>>({});
  const pad = useRef<SignaturePadHandle>(null);
  const person = rows.find((r) => r.id === cur);
  const isDone = (r: StaffRow) => !!r.signature || !!done[r.id];

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const next = (from: string) => {
    const i = rows.findIndex((r) => r.id === from);
    const after = [...rows.slice(i + 1), ...rows.slice(0, i)].find((r) => !isDone(r) && r.id !== from);
    return after?.id ?? null;
  };
  const save = async () => {
    if (!person || !pad.current || pad.current.isEmpty()) return toast.error("서명을 먼저 그려 주세요.");
    setSaving(true);
    const { error } = await supabase
      .from("staff_attendance")
      .update({ signature: pad.current.toDataURL(), signed_at: new Date().toISOString() })
      .eq("id", person.id);
    setSaving(false);
    if (error) return toast.error(`저장하지 못했어요: ${error.message}`);
    toast.success(`${person.name} 님 서명을 저장했어요.`);
    setDone((d) => ({ ...d, [person.id]: true }));
    onSaved();
    const n = next(person.id);
    if (n) setCur(n);
    else {
      toast.success("모두 서명했어요!");
      onClose();
    }
  };

  const left = rows.filter((r) => !isDone(r)).length;
  return createPortal(
    <div className="fixed inset-0 z-[90] flex bg-black/50 p-4 sm:p-8" role="dialog" aria-label="선생님·멘토 서명">
      <div className="m-auto flex h-full max-h-[760px] w-full max-w-5xl overflow-hidden rounded-2xl bg-white shadow-2xl">
        <aside className="flex w-64 shrink-0 flex-col border-r bg-dm-50">
          <div className="border-b p-3 text-sm font-bold">
            내 이름을 눌러 주세요 <span className="font-normal text-muted-foreground">· 남은 {left}명</span>
          </div>
          <ul className="flex-1 overflow-y-auto p-2">
            {rows.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setCur(r.id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left",
                    r.id === cur ? "bg-dm-700 text-white" : isDone(r) ? "text-muted-foreground" : "hover:bg-dm-100",
                  )}
                >
                  <span className="flex-1">
                    <span className="block text-xs opacity-70">
                      {r.kind}
                      {r.affiliation ? ` · ${r.affiliation}` : ""}
                    </span>
                    <span className="font-bold">{r.name}</span>
                  </span>
                  {isDone(r) && <span className="text-xs font-bold">완료</span>}
                </button>
              </li>
            ))}
          </ul>
        </aside>
        <section className="flex flex-1 flex-col p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-sm text-muted-foreground">
                {person?.kind}
                {person?.affiliation ? ` · ${person.affiliation}` : ""}
              </div>
              <div className="text-3xl font-black">{person?.name} 님</div>
            </div>
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="닫기">
              <X />
            </Button>
          </div>
          <p className="mt-3 text-muted-foreground">아래 칸에 마우스로 서명해 주세요. 서명부에 그대로 인쇄돼요.</p>
          <div className="mt-3">
            <SignaturePad key={cur} ref={pad} onChange={setEmpty} />
          </div>
          {person?.signature && !done[person.id] && <p className="mt-2 text-sm text-warn">이미 서명했어요. 새로 쓰고 저장하면 바뀌어요.</p>}
          <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
            <Button variant="outline" onClick={() => pad.current?.clear()}>
              <Eraser /> 다시 쓰기
            </Button>
            <Button variant="ghost" onClick={() => setCur(next(cur) ?? cur)}>
              건너뛰기 <ChevronRight />
            </Button>
            <Button size="lg" className="ml-auto" disabled={empty || saving} onClick={save}>
              <PenLine /> {saving ? "저장하는 중..." : "서명 저장하고 다음 분"}
            </Button>
          </div>
        </section>
      </div>
    </div>,
    document.body,
  );
}
