import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Printer, X } from "lucide-react";
import { GateMark, WaveBand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn, teamLabel } from "@/lib/utils";

export type CertMember = { name: string; student_no: string; school: string; role?: string };
export type CertData = { awardName: string; citation: string; teamCode: string; teamName: string; members: CertMember[] };

const certTeam = (c: CertData) => teamLabel({ code: c.teamCode, name: c.teamName });

export const DEFAULT_ISSUER = "동대문구 데이터 해커톤 운영위원회";

export function koreanDate(d: string | null | undefined) {
  const x = d ? new Date(`${d}T00:00:00`) : new Date();
  return `${x.getFullYear()}년 ${x.getMonth() + 1}월 ${x.getDate()}일`;
}

/** 상장 본문. citation은 "~하여"로 끝나는 구절 (비어 있으면 기본 문구) */
export function certBody(c: CertData, eventName: string, person?: CertMember) {
  const cite = c.citation.trim() || "데이터를 근거로 우리 동네 문제를 풀어 내는 서비스를 만들어";
  return person
    ? `위 학생은 ${eventName}에서 '${certTeam(c)}' 팀의 한 사람으로 ${cite} 우수한 성과를 거두었으므로 이 상장을 수여합니다.`
    : `위 팀은 ${eventName}에서 ${cite} 우수한 성과를 거두었으므로 이 상장을 수여합니다.`;
}

/** A4 세로 상장 한 장. 화면에서는 줄여 보이고, 인쇄하면 실제 크기 */
export function CertificatePage({ c, no, eventName, date, issuer, person }: { c: CertData; no: string; eventName: string; date: string; issuer: string; person?: CertMember }) {
  return (
    <div className="cert-page relative mx-auto flex h-[297mm] w-[210mm] flex-col overflow-hidden bg-white text-[#0b1f3f] shadow-lg" style={{ fontFamily: "'Noto Serif KR', 'Nanum Myeongjo', 'Batang', serif" }}>
      {/* 테두리: 동대문 블루 두 줄 */}
      <div className="pointer-events-none absolute inset-[9mm] border-[2.5mm] border-[#123a7a]" />
      <div className="pointer-events-none absolute inset-[13mm] border-[0.6mm] border-[#5b8fd6]" />
      <GateMark className="pointer-events-none absolute left-1/2 top-[52%] h-[120mm] w-[160mm] -translate-x-1/2 -translate-y-1/2 text-[#123a7a]/[0.045]" />
      <WaveBand className="pointer-events-none absolute inset-x-[13mm] bottom-[13mm] h-[16mm] text-[#5b8fd6]" />

      <div className="relative flex flex-1 flex-col px-[26mm] pb-[30mm] pt-[24mm]">
        <div className="text-[11pt]">{no}</div>

        <h1 className="mt-[12mm] text-center text-[44pt] font-black tracking-[0.5em] [text-indent:0.5em]">상장</h1>
        <div className="mt-[6mm] flex items-center justify-center gap-[3mm]">
          <GateMark className="h-[9mm] w-[12mm] text-[#123a7a]" />
          <span className="text-[24pt] font-extrabold text-[#123a7a]">{c.awardName || "수상"}</span>
        </div>

        <div className="mt-[12mm] self-end text-[13pt] leading-[2]">
          {person ? (
            <table>
              <tbody>
                <InfoRow k="학교" v={person.school} />
                <InfoRow k="학번" v={person.student_no} />
                <InfoRow k="성명" v={person.name} strong />
                <InfoRow k="팀" v={certTeam(c)} />
              </tbody>
            </table>
          ) : (
            <div className="text-right text-[15pt] font-bold">
              {certTeam(c)}
            </div>
          )}
        </div>

        {!person && (
          <table className="mt-[5mm] w-full border-collapse text-center text-[12pt]">
            <thead>
              <tr className="border-y-[0.4mm] border-[#123a7a] bg-[#eef4fc]">
                <th className="py-[1.5mm] font-bold">학교</th>
                <th className="py-[1.5mm] font-bold">학번</th>
                <th className="py-[1.5mm] font-bold">성명</th>
              </tr>
            </thead>
            <tbody>
              {c.members.map((m) => (
                <tr key={m.student_no + m.name} className="border-b border-[#c9d8ee]">
                  <td className="py-[1.5mm]">{m.school}</td>
                  <td className="py-[1.5mm] tabular">{m.student_no}</td>
                  <td className="py-[1.5mm] font-bold">{m.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <p className={cn("text-justify text-[16pt] leading-[2.1]", person ? "mt-[16mm]" : "mt-[10mm]")}>{certBody(c, eventName, person)}</p>

        <div className="mt-auto text-center">
          <div className="text-[14pt]">{date}</div>
          <div className="mt-[8mm] inline-flex items-center gap-[4mm]">
            <span className="text-[19pt] font-black">{issuer}</span>
            <span className="flex h-[17mm] w-[17mm] items-center justify-center rounded-full border-[0.8mm] border-[#c0392b] text-[10pt] font-bold leading-tight text-[#c0392b]">
              직인
              <br />
              생략
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoRow({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <tr>
      <td className="pr-[5mm] tracking-[0.3em] text-[#3a5a8c]">{k}</td>
      <td className={cn(strong && "text-[16pt] font-bold")}>{v}</td>
    </tr>
  );
}

/**
 * 상장 미리보기·인쇄 화면. 문서 맨 위에 띄우고, 인쇄할 때는 이 화면만 찍힌다.
 * personFilter: 학생 화면에서 본인 상장만 보여 줄 때
 */
export function CertificatePrint({
  certs,
  eventName,
  date,
  onClose,
  personFilter,
  allowTeamMode = true,
  issuer: issuerInit,
  onIssuerSave,
}: {
  certs: CertData[];
  eventName: string;
  date: string | null | undefined;
  onClose: () => void;
  personFilter?: (m: CertMember) => boolean;
  allowTeamMode?: boolean;
  issuer?: string | null;
  /** 운영진만: '주는 곳'을 바꾸면 저장 */
  onIssuerSave?: (v: string) => void;
}) {
  const [mode, setMode] = useState<"person" | "team">("person");
  const [issuer, setIssuer] = useState(issuerInit || DEFAULT_ISSUER);
  useEffect(() => {
    setIssuer(issuerInit || DEFAULT_ISSUER);
  }, [issuerInit]);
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

  const day = koreanDate(date);
  const year = (date ?? "").slice(0, 4) || String(new Date().getFullYear());
  let seq = 0;
  const pages = certs.flatMap((c) =>
    mode === "team"
      ? [{ c, person: undefined as CertMember | undefined, no: `제 ${year}-${String(++seq).padStart(2, "0")} 호` }]
      : c.members.filter((m) => !personFilter || personFilter(m)).map((m) => ({ c, person: m, no: `제 ${year}-${String(++seq).padStart(2, "0")} 호` })),
  );

  const print = () => {
    document.body.classList.add("printing");
    window.print();
  };

  return createPortal(
    <div className="cert-print-root fixed inset-0 z-[100] overflow-auto bg-slate-200">
      <div className="no-print sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b bg-white px-4 py-3 shadow-sm">
        <b className="mr-2">상장 {pages.length}장</b>
        {allowTeamMode && (
          <div className="flex rounded-md border p-0.5">
            {(["person", "team"] as const).map((m) => (
              <button key={m} type="button" onClick={() => setMode(m)} className={cn("rounded px-3 py-1 text-sm", mode === m ? "bg-dm-700 text-white" : "text-muted-foreground")}>
                {m === "person" ? "한 사람에 한 장" : "팀에 한 장"}
              </button>
            ))}
          </div>
        )}
        {onIssuerSave && (
          <label className="flex items-center gap-1 text-sm">
            주는 곳 <Input className="h-8 w-64" value={issuer} onChange={(e) => setIssuer(e.target.value)} onBlur={() => onIssuerSave(issuer.trim())} />
          </label>
        )}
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
        {pages.length ? (
          pages.map((p, i) => <CertificatePage key={i} c={p.c} no={p.no} eventName={eventName} date={day} issuer={issuer} person={p.person} />)
        ) : (
          <p className="no-print p-10 text-center text-muted-foreground">상장이 없어요. 수상 팀을 먼저 저장해 주세요.</p>
        )}
      </div>
    </div>,
    document.body,
  );
}
