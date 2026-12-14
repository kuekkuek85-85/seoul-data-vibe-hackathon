import { isTrainingTeam } from "@/components/TrainingExample";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Printer, RefreshCw, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { koreanDate } from "@/components/Certificate";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useEvent } from "@/hooks/useEvent";
import type { AdminParticipant, useAdminData } from "@/hooks/useAdminData";
import { supabase } from "@/lib/supabase";
import { eventParticipantIds, getScopeEvent } from "@/lib/scope";
import type { School, Team } from "@/lib/types";
import { cn, teamLabel } from "@/lib/utils";
import { StaffAttendanceCard, useStaffAttendance, type StaffRow } from "./StaffAttendance";

type Data = ReturnType<typeof useAdminData>;
type Sig = { participant_id: string; signature: string; signed_at: string };
type Row = { p: AdminParticipant; school: string; team: Team | undefined; sig: Sig | undefined };

const PER_PAGE = 16;
const PLACE_KEY = "attendance-place";
const TEST_TEAM = "T99";

const hhmm = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }) : "");

/** 운영진 '출석부' 탭: 서명 받기 켜고 끄기, 서명 현황, 서명부 PDF 인쇄 */
export function Attendance({ data, schools }: { data: Data; schools: School[] }) {
  const { event } = useEvent();
  const [sigs, setSigs] = useState<Record<string, Sig>>({});
  const [filter, setFilter] = useState<"all" | "signed" | "unsigned">("all");
  // T99(홍길동) 테스트팀도 수업 시연에 쓰므로 기본으로 보여 준다. 인쇄에서 빼고 싶을 때만 체크
  const [skipTest, setSkipTest] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [place, setPlace] = useState(() => localStorage.getItem(PLACE_KEY) ?? "장평중학교 2층 이룸");
  const staff = useStaffAttendance();

  const load = useCallback(async () => {
    const { data: rows, error } = await supabase
      .from("attendance")
      .select("participant_id, signature, signed_at")
      // 지금 행사 참가자 것만 (해커톤과 교사 연수가 한 DB에 있음)
      .in("participant_id", await eventParticipantIds(getScopeEvent() ?? ""));
    if (!error) setSigs(Object.fromEntries(((rows ?? []) as Sig[]).map((r) => [r.participant_id, r])));
  }, []);
  useEffect(() => {
    load();
    const id = setInterval(load, 15_000);
    return () => clearInterval(id);
  }, [load]);

  const schoolName = (id: string | null) => schools.find((s) => s.id === id)?.name ?? "";
  const teamById = Object.fromEntries(data.teams.rows.map((t) => [t.id, t])) as Record<string, Team>;
  // 교사 연수 팀(연수01 ...)은 학생 서명부에 넣지 않는다
  const all: Row[] = data.participants.rows
    .filter((p) => !isTrainingTeam(p.team_id ? teamById[p.team_id]?.code : null))
    .map((p) => ({ p, school: schoolName(p.school_id), team: p.team_id ? teamById[p.team_id] : undefined, sig: sigs[p.id] }))
    .sort((a, b) => a.school.localeCompare(b.school, "ko") || a.p.student_no.localeCompare(b.p.student_no) || a.p.name.localeCompare(b.p.name, "ko"));
  const roster = skipTest ? all.filter((r) => r.team?.code !== TEST_TEAM) : all;
  const signedCount = roster.filter((r) => r.sig).length;
  const shown = roster.filter((r) => (filter === "all" ? true : filter === "signed" ? !!r.sig : !r.sig));

  const toggle = async (v: boolean) => {
    if (!event) return;
    const { error } = await supabase.from("events").update({ attendance_open: v }).eq("id", event.id);
    if (error) return toast.error(`바꾸지 못했어요: ${error.message}`);
    toast.success(v ? "학생 화면에 서명 창을 띄웠어요." : "서명 받기를 껐어요.");
  };
  const remove = async (r: Row) => {
    if (!window.confirm(`${r.p.name} 학생의 서명을 지울까요? 지우면 되돌릴 수 없고, 학생이 다시 서명해야 해요.`)) return;
    const { error } = await supabase.from("attendance").delete().eq("participant_id", r.p.id);
    if (error) return toast.error(`지우지 못했어요: ${error.message}`);
    toast.success(`${r.p.name} 서명을 지웠어요. 학생 화면에서 다시 서명하게 돼요.`);
    load();
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>출석부 (서명)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 rounded-lg border px-3 py-2">
              <input type="checkbox" className="h-5 w-5 accent-[hsl(var(--primary))]" checked={!!event?.attendance_open} onChange={(e) => toggle(e.target.checked)} />
              <span className="font-bold">학생 서명 받기</span>
              <span className="text-sm text-muted-foreground">{event?.attendance_open ? "켜짐: 입장하면 서명 창이 먼저 떠요" : "꺼짐"}</span>
            </label>
            <Badge variant={signedCount === roster.length && roster.length ? "secondary" : "warn"} className="text-sm">
              서명 {signedCount} / {roster.length}명
            </Badge>
            <div className="flex rounded-md border p-0.5">
              {(
                [
                  ["all", "전체"],
                  ["signed", "서명함"],
                  ["unsigned", "아직 안 함"],
                ] as const
              ).map(([k, label]) => (
                <button key={k} type="button" onClick={() => setFilter(k)} className={cn("rounded px-3 py-1 text-sm", filter === k ? "bg-dm-700 text-white" : "text-muted-foreground")}>
                  {label}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={skipTest} onChange={(e) => setSkipTest(e.target.checked)} />
              {TEST_TEAM} 테스트팀(홍길동) 빼기
            </label>
            <div className="ml-auto flex gap-2">
              <Button variant="outline" size="sm" onClick={load}>
                <RefreshCw /> 새로고침
              </Button>
              <Button onClick={() => setPrinting(true)}>
                <Printer /> 서명부 PDF 인쇄
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 pr-2">연번</th>
                  <th className="py-2 pr-2">학교</th>
                  <th className="py-2 pr-2">학번</th>
                  <th className="py-2 pr-2">이름</th>
                  <th className="py-2 pr-2">팀</th>
                  <th className="py-2 pr-2">서명</th>
                  <th className="py-2 pr-2">시각</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.map((r, i) => (
                  <tr key={r.p.id} className={cn("border-b", !r.sig && "bg-warn/5")}>
                    <td className="py-1.5 pr-2 tabular text-muted-foreground">{i + 1}</td>
                    <td className="py-1.5 pr-2">{r.school}</td>
                    <td className="py-1.5 pr-2 tabular">{r.p.student_no}</td>
                    <td className="py-1.5 pr-2 font-bold">{r.p.name}</td>
                    <td className="py-1.5 pr-2">{teamLabel(r.team)}</td>
                    <td className="py-1.5 pr-2">
                      {r.sig ? (
                        <img src={r.sig.signature} alt={`${r.p.name} 서명`} className="h-10 rounded border bg-white" />
                      ) : (
                        <span className="text-muted-foreground">{r.p.auth_uid ? "입장함 · 서명 전" : "미입장"}</span>
                      )}
                    </td>
                    <td className="py-1.5 pr-2 tabular text-muted-foreground">{hhmm(r.sig?.signed_at)}</td>
                    <td className="py-1.5 text-right">
                      {r.sig && (
                        <Button variant="ghost" size="sm" onClick={() => remove(r)} title="서명을 지우고 다시 받기">
                          <Trash2 /> 다시 받기
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!shown.length && <p className="py-6 text-center text-muted-foreground">해당하는 학생이 없어요.</p>}
          </div>
        </CardContent>
      </Card>

      <StaffAttendanceCard rows={staff.rows} reload={staff.reload} />

      {printing && (
        <AttendancePrint
          rows={roster}
          staff={staff.rows}
          eventName={event?.name ?? ""}
          date={event?.date}
          place={place}
          onPlace={(v) => {
            setPlace(v);
            localStorage.setItem(PLACE_KEY, v);
          }}
          onClose={() => setPrinting(false)}
        />
      )}
    </div>
  );
}

/** 서명부 인쇄 화면: A4 세로, 한 장에 16명. 인쇄할 때는 이 화면만 찍힌다 (상장 인쇄와 같은 방식) */
function AttendancePrint({
  rows,
  staff,
  eventName,
  date,
  place,
  onPlace,
  onClose,
}: {
  rows: Row[];
  staff: StaffRow[];
  eventName: string;
  date: string | null | undefined;
  place: string;
  onPlace: (v: string) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const off = () => document.body.classList.remove("printing");
    window.addEventListener("afterprint", off);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("afterprint", off);
      window.removeEventListener("keydown", esc);
      off();
    };
  }, [onClose]);

  const [withStudents, setWithStudents] = useState(true);
  const [withStaff, setWithStaff] = useState(staff.length > 0);
  const pages: Row[][] = [];
  if (withStudents) for (let i = 0; i < Math.max(rows.length, 1); i += PER_PAGE) pages.push(rows.slice(i, i + PER_PAGE));
  const staffPages: StaffRow[][] = [];
  if (withStaff) for (let i = 0; i < Math.max(staff.length, 1); i += PER_PAGE) staffPages.push(staff.slice(i, i + PER_PAGE));
  const total = pages.length + staffPages.length;
  const signed = rows.filter((r) => r.sig).length;
  const staffSigned = staff.filter((r) => r.signature).length;
  const print = () => {
    document.body.classList.add("printing");
    window.print();
  };

  return createPortal(
    <div className="cert-print-root fixed inset-0 z-[100] overflow-auto bg-slate-200">
      <div className="no-print sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b bg-white px-4 py-3 shadow-sm">
        <b className="mr-2">
          서명부 {total}장
        </b>
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" checked={withStudents} onChange={(e) => setWithStudents(e.target.checked)} /> 학생 ({signed}/{rows.length}명)
        </label>
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" checked={withStaff} onChange={(e) => setWithStaff(e.target.checked)} /> 선생님·멘토 ({staffSigned}/{staff.length}명)
        </label>
        <label className="flex items-center gap-1 text-sm">
          장소 <Input className="h-8 w-56" value={place} onChange={(e) => onPlace(e.target.value)} />
        </label>
        <div className="ml-auto flex gap-2">
          <Button onClick={print}>
            <Printer /> 인쇄 · PDF로 저장
          </Button>
          <Button variant="outline" onClick={onClose}>
            <X /> 닫기
          </Button>
        </div>
      </div>
      <div className="cert-zoom space-y-6 py-6">
        {pages.map((pg, pi) => (
          <div key={pi} className="cert-page relative mx-auto flex h-[297mm] w-[210mm] flex-col bg-white px-[14mm] py-[14mm] text-[#111] shadow-lg">
            <div className="text-center">
              <h1 className="text-[24pt] font-black tracking-[0.6em] [text-indent:0.6em]">출석부</h1>
              <div className="mt-[2mm] text-[12pt] font-bold">{eventName}</div>
            </div>
            <div className="mt-[5mm] flex justify-between border-b-[0.5mm] border-[#111] pb-[2mm] text-[10.5pt]">
              <span>일시: {koreanDate(date)}</span>
              <span>장소: {place}</span>
            </div>
            <table className="mt-[3mm] w-full border-collapse text-center text-[10.5pt]">
              <thead>
                <tr className="bg-[#eef2f7]">
                  {["연번", "학교", "학번", "성명", "팀", "서명"].map((h, i) => (
                    <th key={h} className={cn("border border-[#777] py-[1.6mm] font-bold", i === 5 && "w-[52mm]")}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pg.map((r, i) => (
                  <tr key={r.p.id} className="h-[13.4mm]">
                    <td className="border border-[#777] tabular">{pi * PER_PAGE + i + 1}</td>
                    <td className="border border-[#777]">{r.school}</td>
                    <td className="border border-[#777] tabular">{r.p.student_no}</td>
                    <td className="border border-[#777] font-bold">{r.p.name}</td>
                    <td className="border border-[#777] text-[9.5pt]">{teamLabel(r.team)}</td>
                    <td className="border border-[#777] p-[0.6mm]">{r.sig && <img src={r.sig.signature} alt="" className="mx-auto h-[11.6mm] max-w-[50mm] object-contain" />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-auto flex justify-between pt-[3mm] text-[9.5pt] text-[#555]">
              <span>{pi === pages.length - 1 ? `출석 ${signed}명 / 전체 ${rows.length}명` : ""}</span>
              <span>
                {pi + 1} / {total}
              </span>
            </div>
          </div>
        ))}
        {staffPages.map((pg, si) => (
          <div key={`s${si}`} className="cert-page relative mx-auto flex h-[297mm] w-[210mm] flex-col bg-white px-[14mm] py-[14mm] text-[#111] shadow-lg">
            <div className="text-center">
              <h1 className="text-[24pt] font-black tracking-[0.3em] [text-indent:0.3em]">출석부 (선생님·멘토)</h1>
              <div className="mt-[2mm] text-[12pt] font-bold">{eventName}</div>
            </div>
            <div className="mt-[5mm] flex justify-between border-b-[0.5mm] border-[#111] pb-[2mm] text-[10.5pt]">
              <span>일시: {koreanDate(date)}</span>
              <span>장소: {place}</span>
            </div>
            <table className="mt-[3mm] w-full border-collapse text-center text-[10.5pt]">
              <thead>
                <tr className="bg-[#eef2f7]">
                  {["연번", "구분", "소속", "성명", "서명"].map((h, i) => (
                    <th key={h} className={cn("border border-[#777] py-[1.6mm] font-bold", i === 4 && "w-[60mm]")}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pg.map((r, i) => (
                  <tr key={r.id} className="h-[13.4mm]">
                    <td className="border border-[#777] tabular">{si * PER_PAGE + i + 1}</td>
                    <td className="border border-[#777]">{r.kind}</td>
                    <td className="border border-[#777]">{r.affiliation}</td>
                    <td className="border border-[#777] font-bold">{r.name}</td>
                    <td className="border border-[#777] p-[0.6mm]">{r.signature && <img src={r.signature} alt="" className="mx-auto h-[11.6mm] max-w-[58mm] object-contain" />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-auto flex justify-between pt-[3mm] text-[9.5pt] text-[#555]">
              <span>{si === staffPages.length - 1 ? `출석 ${staffSigned}명 / 전체 ${staff.length}명` : ""}</span>
              <span>
                {pages.length + si + 1} / {total}
              </span>
            </div>
          </div>
        ))}
        {!total && <p className="no-print py-20 text-center text-muted-foreground">위에서 인쇄할 서명부를 골라 주세요.</p>}
      </div>
    </div>,
    document.body,
  );
}
