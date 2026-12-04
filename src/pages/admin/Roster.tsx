import { useState } from "react";
import Papa from "papaparse";
import { FileUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useEvent } from "@/hooks/useEvent";
import type { useAdminData } from "@/hooks/useAdminData";
import { decodeKorean } from "@/lib/csv";
import { callFn, run, supabase } from "@/lib/supabase";
import type { School } from "@/lib/types";
import { fmtTime } from "@/lib/utils";

type Data = ReturnType<typeof useAdminData>;

const pick = (r: Record<string, string>, ...keys: string[]) => {
  for (const k of keys) if (r[k] != null && String(r[k]).trim()) return String(r[k]).trim();
  return "";
};
/** "동대문01"은 그대로, 숫자만("5")이나 "T5"는 예전 형식 T05로 */
const teamCode = (v: string) => {
  const t = v.trim();
  const m = t.match(/^[Tt]?(\d+)$/);
  return m ? `T${m[1].padStart(2, "0")}` : t;
};

/**
 * 명단 CSV 가져오기: 학교, 학번, 이름, 휴대폰, 팀, 역할 (+ 선택: 팀이름)
 * - 팀이 없으면 만든다(예: 동대문01, 장평중화01). 여러 학교가 섞인 팀은 연합팀 표시.
 * - 참가 코드(P01-P38)는 비어 있는 사람에게만 팀 순서대로 붙인다.
 */
async function importRoster(text: string, eventId: string, schools: School[]) {
  const res = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: "greedy", transformHeader: (h) => h.trim() });
  const findSchool = (name: string) => schools.find((s) => s.name === name || s.short_name === name || s.name.startsWith(name) || name.startsWith(s.short_name ?? "@@"));
  const rows = res.data.map((r, i) => ({
    line: i + 2,
    school: findSchool(pick(r, "학교", "학교명")),
    schoolRaw: pick(r, "학교", "학교명"),
    student_no: pick(r, "학번"),
    name: pick(r, "이름", "성명"),
    phone: pick(r, "휴대폰", "전화번호", "연락처") || null,
    team: teamCode(pick(r, "팀", "팀번호")),
    teamName: pick(r, "팀이름", "팀명"),
    role: pick(r, "역할") || "팀원",
  }));
  const bad = rows.filter((r) => !r.school || !r.student_no || !r.name || !r.team);
  if (bad.length) throw new Error(`확인이 필요한 줄: ${bad.map((b) => `${b.line}행(${b.schoolRaw || "학교?"} ${b.name || "이름?"})`).join(", ")}`);

  // 팀 만들기
  const { data: existing } = await supabase.from("teams").select("id, code").eq("event_id", eventId);
  const teamId: Record<string, string> = Object.fromEntries((existing ?? []).map((t) => [t.code, t.id]));
  const codes = [...new Set(rows.map((r) => r.team))].sort();
  for (const code of codes) {
    const members = rows.filter((r) => r.team === code);
    const leader = members.find((m) => m.role === "대표") ?? members[0];
    const mixed = new Set(members.map((m) => m.school!.id)).size > 1;
    const patch = { event_id: eventId, code, school_id: leader.school!.id, is_mixed: mixed, ...(members.find((m) => m.teamName) ? { name: members.find((m) => m.teamName)!.teamName } : {}) };
    if (teamId[code]) {
      await supabase.from("teams").update(patch).eq("id", teamId[code]);
    } else {
      const { data, error } = await supabase.from("teams").insert({ name: code, ...patch }).select("id").single();
      if (error) throw error;
      teamId[code] = data.id;
    }
  }

  // 참가자 넣기
  const payload = rows.map((r) => ({
    event_id: eventId,
    school_id: r.school!.id,
    student_no: r.student_no,
    name: r.name,
    phone: r.phone,
    team_id: teamId[r.team],
    role: r.role,
  }));
  const { error } = await supabase.from("participants").upsert(payload, { onConflict: "event_id,school_id,student_no" });
  if (error) throw error;

  await assignResearchCodes(eventId);
  return rows.length;
}

export async function assignResearchCodes(eventId: string) {
  const { data: ps } = await supabase.from("participants").select("id, research_code, team_id, role, name").eq("event_id", eventId);
  const { data: ts } = await supabase.from("teams").select("id, code").eq("event_id", eventId);
  const code = (id: string | null) => ts?.find((t) => t.id === id)?.code ?? "Z";
  const used = new Set((ps ?? []).map((p) => p.research_code).filter(Boolean));
  let n = 1;
  const next = () => {
    while (used.has(`P${String(n).padStart(2, "0")}`)) n++;
    const c = `P${String(n).padStart(2, "0")}`;
    used.add(c);
    return c;
  };
  const todo = (ps ?? [])
    .filter((p) => !p.research_code)
    .sort((a, b) => code(a.team_id).localeCompare(code(b.team_id)) || (a.role === "대표" ? -1 : 1) - (b.role === "대표" ? -1 : 1) || a.name.localeCompare(b.name, "ko"));
  for (const p of todo) await supabase.from("participants").update({ research_code: next() }).eq("id", p.id);
}

export function Roster({ data, schools }: { data: Data; schools: School[] }) {
  const { event } = useEvent();
  const [busy, setBusy] = useState(false);
  if (!event) return null;
  const schoolName = (id: string | null) => schools.find((s) => s.id === id)?.short_name ?? "-";

  const onFile = async (f: File) => {
    setBusy(true);
    try {
      const { text } = decodeKorean(await f.arrayBuffer());
      const n = await importRoster(text, event.id, schools);
      toast.success(`${n}명을 가져왔어요.`);
      await Promise.all([data.teams.reload(), data.participants.reload()]);
    } catch (e) {
      toast.error((e as Error).message, { duration: 10000 });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>명단 가져오기</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            CSV 열: <b>학교, 학번, 이름, 휴대폰, 팀, 역할</b> (선택: 팀이름). 팀은 "동대문01"처럼 학교+번호로 적어요(숫자만 쓰면 "T05"가 돼요). 역할은 "대표" 또는 "팀원". 같은 학교+학번은 덮어써요. 엑셀에서 저장한 EUC-KR 파일도 괜찮아요.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button asChild disabled={busy}>
              <label className="cursor-pointer">
                <FileUp /> {busy ? "가져오는 중..." : "명단 CSV 올리기"}
                <input type="file" accept=".csv" hidden onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
              </label>
            </Button>
            <Button variant="outline" onClick={() => assignResearchCodes(event.id).then(() => data.participants.reload())}>
              빈 참가 코드 채우기
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.teams.rows.map((t) => (
          <Card key={t.id}>
            <CardContent className="space-y-2 p-4">
              <div className="flex items-center gap-2">
                <span className="font-bold">{t.code}</span>
                <Input
                  defaultValue={t.name}
                  className="h-9"
                  onBlur={(e) => e.target.value !== t.name && run(supabase.from("teams").update({ name: e.target.value }).eq("id", t.id), data.teams.reload)}
                  aria-label="팀 이름"
                />
                {t.is_mixed && <span className="whitespace-nowrap text-xs text-accent">연합팀</span>}
              </div>
              <ul className="space-y-1 text-sm">
                {(data.byTeam[t.id] ?? []).map((p) => (
                  <li key={p.id} className="flex items-center gap-2">
                    <span className="w-10 font-mono text-xs">{p.research_code}</span>
                    <span className="flex-1">
                      {p.name} {p.role === "대표" && <b className="text-xs">(대표)</b>}
                      <span className="ml-1 text-xs text-muted-foreground">
                        {schoolName(p.school_id)} {p.student_no}
                      </span>
                    </span>
                    <span className="text-xs text-muted-foreground">{p.auth_uid ? `입장 ${fmtTime(p.last_active_at)}` : "미입장"}</span>
                    <select
                      className="h-7 rounded border bg-background text-xs"
                      value={p.team_id ?? ""}
                      onChange={async (e) => {
                        await supabase.from("participants").update({ team_id: e.target.value }).eq("id", p.id);
                        data.participants.reload();
                      }}
                      aria-label="팀 이동"
                    >
                      {data.teams.rows.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.code}
                        </option>
                      ))}
                    </select>
                    {p.auth_uid && (
                      <button
                        className="text-xs underline"
                        title="기기 연결 끊기"
                        onClick={async () => {
                          await callFn("admin", { action: "unlink_participant", participant_id: p.id });
                          data.participants.reload();
                        }}
                      >
                        끊기
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
