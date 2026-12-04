import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Upload } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LectureSlide } from "@/components/LectureSlide";
import { useEvent } from "@/hooks/useEvent";
import { STAGES, type StageKey } from "@/lib/stages";
import { callFn, publicUrl, supabase } from "@/lib/supabase";
import type { EventRow } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { AdminParticipant } from "@/hooks/useAdminData";

export async function updateEvent(id: string, patch: Partial<EventRow>) {
  const { error } = await supabase.from("events").update(patch).eq("id", id);
  if (error) toast.error(`저장 못 했어요: ${error.message}`);
}

/** 단계 열기·닫기 (참고 레포의 '교사가 단계를 열면 모두 따라오는' 동기화). 시간표·타이머는 쓰지 않는다. */
export function StageControl() {
  const { event } = useEvent();
  if (!event) return null;
  const opened = new Set(event.opened_stages ?? []);

  const openStage = (k: StageKey) => {
    const next = Array.from(new Set([...(event.opened_stages ?? []), k]));
    updateEvent(event.id, {
      current_stage: k,
      opened_stages: next,
      stage_opened_at: new Date().toISOString(),
      timer_ends_at: null,
      timer_paused_remaining: null,
    });
  };
  const closeStage = (k: StageKey) => {
    if (k === event.current_stage) return toast("지금 진행 중인 단계는 닫을 수 없어요. 다른 단계를 먼저 열어 주세요.");
    updateEvent(event.id, { opened_stages: (event.opened_stages ?? []).filter((x) => x !== k) });
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
      <Card>
        <CardHeader>
          <CardTitle>단계 제어</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {STAGES.map((s) => {
            const isCur = s.key === event.current_stage;
            return (
              <div key={s.key} className={cn("flex flex-wrap items-center gap-3 rounded-md border p-2", isCur && "border-primary bg-primary/5")}>
                <span className="w-8 text-center font-bold tabular">{s.no}</span>
                <span className="min-w-[200px] flex-1 font-semibold">{s.name}</span>
                {isCur ? (
                  <Badge>진행 중</Badge>
                ) : opened.has(s.key) ? (
                  <Badge variant="secondary">열림</Badge>
                ) : (
                  <Badge variant="outline">닫힘</Badge>
                )}
                {!isCur && (
                  <Button size="sm" onClick={() => openStage(s.key)}>
                    이 단계 열기
                  </Button>
                )}
                {opened.has(s.key) && !isCur && (
                  <Button size="sm" variant="ghost" onClick={() => closeStage(s.key)}>
                    닫기
                  </Button>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
      <div className="space-y-6">
        <QuickSwitches event={event} />
      </div>
    </div>
  );
}

function QuickSwitches({ event }: { event: EventRow }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>바로 켜고 끄기</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <Toggle label="AI 사용" on={event.ai_enabled} onChange={(v) => updateEvent(event.id, { ai_enabled: v })} danger />
        <Toggle label="화면 움직임 효과" on={event.motion_enabled} onChange={(v) => updateEvent(event.id, { motion_enabled: v })} />
      </CardContent>
    </Card>
  );
}

export function Toggle({ label, on, onChange, danger }: { label: string; on: boolean; onChange: (v: boolean) => void; danger?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className="font-semibold">{label}</span>
      <Button size="sm" variant={on ? "default" : danger ? "destructive" : "outline"} onClick={() => onChange(!on)}>
        {on ? "켜짐" : "꺼짐"}
      </Button>
    </div>
  );
}

/** 설문 링크와 응답 현황 */
export function SurveyPanel({ participants }: { participants: AdminParticipant[] }) {
  const { event } = useEvent();
  if (!event) return null;
  const total = participants.length;
  const pre = participants.filter((p) => p.pre_survey_done_at).length;
  const post = participants.filter((p) => p.post_survey_done_at).length;
  const block = (kind: "pre" | "post") => {
    const urlKey = kind === "pre" ? "pre_survey_url" : "post_survey_url";
    const openKey = kind === "pre" ? "pre_survey_open" : "post_survey_open";
    return (
      <Card>
        <CardHeader>
          <CardTitle>
            {kind === "pre" ? "사전" : "사후"} 설문{" "}
            <span className="text-base font-normal text-muted-foreground tabular">
              ({kind === "pre" ? pre : post} / {total})
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Label>외부 설문 링크 ({"{code}"} 자리에 참가 코드가 들어가요)</Label>
          <Input defaultValue={event[urlKey] ?? ""} placeholder="https://docs.google.com/forms/...entry.123={code}" onBlur={(e) => updateEvent(event.id, { [urlKey]: e.target.value || null })} />
          <Toggle label="학생 화면에 열기" on={event[openKey]} onChange={(v) => updateEvent(event.id, { [openKey]: v })} />
          {kind === "pre" && (
            <Toggle label="설문 완료해야 다음으로" on={event.pre_survey_required} onChange={(v) => updateEvent(event.id, { pre_survey_required: v })} />
          )}
        </CardContent>
      </Card>
    );
  };
  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2">
        {block("pre")}
        {block("post")}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>아직 누르지 않은 학생</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3 text-sm">
          <div>
            <b>사전</b>: {participants.filter((p) => !p.pre_survey_done_at).map((p) => p.name).join(", ") || "없음"}
          </div>
          <div>
            <b>사후</b>: {participants.filter((p) => !p.post_survey_done_at).map((p) => p.name).join(", ") || "없음"}
          </div>
          <div>
            <b>Lovable 미수락</b>: {participants.filter((p) => !p.lovable_invite_accepted).map((p) => p.name).join(", ") || "없음"}
          </div>
        </CardContent>
      </Card>
      <p className="text-sm text-muted-foreground">실제 제출 여부는 플랫폼이 알 수 없어요. 최종 확인은 설문 응답 시트로 해 주세요.</p>
    </div>
  );
}

/** 오전 수업 슬라이드 업로드와 현재 장 동기화 */
export function LecturePanel() {
  const { event } = useEvent();
  const [busy, setBusy] = useState<string | null>(null);
  if (!event) return null;
  const slides = (event.lecture_slides ?? []) as string[];
  const idx = event.lecture_index ?? 0;

  const put = async (body: Blob, name: string, contentType?: string) => {
    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${name.replace(/[^\w.-]/g, "_")}`;
    const { error } = await supabase.storage.from("lecture").upload(path, body, contentType ? { contentType } : undefined);
    if (error) {
      toast.error(`${name} 올리지 못했어요: ${error.message}`);
      return null;
    }
    return publicUrl("lecture", path);
  };

  const upload = async (files: FileList) => {
    const urls: string[] = [];
    try {
      for (const f of Array.from(files).sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true }))) {
        const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
        if (ext === "pdf" || f.type === "application/pdf") {
          setBusy(`${f.name} 바꾸는 중...`);
          const { pdfToImages } = await import("@/lib/lecturePdf");
          const pages = await pdfToImages(f, (d, t) => setBusy(`${f.name} ${d}/${t}장 바꾸는 중...`));
          const base = f.name.replace(/\.pdf$/i, "");
          for (let i = 0; i < pages.length; i++) {
            setBusy(`${f.name} ${i + 1}/${pages.length}장 올리는 중...`);
            const u = await put(pages[i], `${base}-${String(i + 1).padStart(3, "0")}.jpg`, "image/jpeg");
            if (u) urls.push(u);
          }
        } else if (ext === "ppt" || ext === "pptx" || f.type.startsWith("image/")) {
          setBusy(`${f.name} 올리는 중...`);
          const u = await put(f, f.name);
          if (u) urls.push(u);
        } else {
          toast.error(`${f.name}: 이미지, PDF, PPT, PPTX만 올릴 수 있어요.`);
        }
      }
    } catch (e) {
      toast.error(`파일을 읽지 못했어요: ${e instanceof Error ? e.message : e}`);
    }
    if (urls.length) {
      await updateEvent(event.id, { lecture_slides: [...slides, ...urls], lecture_index: slides.length ? idx : 0 });
      toast.success(`${urls.length}장 올렸어요.`);
    }
    setBusy(null);
  };
  const go = (d: number) => updateEvent(event.id, { lecture_index: Math.max(0, Math.min(slides.length - 1, idx + d)) });

  return (
    <Card>
      <CardHeader>
        <CardTitle>오전 수업 자료</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1 text-sm text-muted-foreground">
          <p>PDF, PPT, PPTX, 이미지(PNG, JPG)를 올릴 수 있어요. 여러 파일은 파일 이름 순서대로 들어가요. 자료가 없으면 학생 화면에 "선생님 화면을 봐 주세요"가 떠요.</p>
          <p><b className="text-foreground">여기 올린 자료는 오전 세션 2(Lovable) 화면에 나와요.</b> 오전 세션 1(데이터 분석)에는 강사 슬라이드 29장과 실습 CSV가 따로 들어가 있어서, 학생이 직접 넘기고 파일을 받아요.</p>
          <p>
            <b className="text-foreground">PDF를 권해요.</b> PDF는 장마다 나눠 올라가서 여기서 넘기면 학생 화면도 같이 넘어가요. PPT, PPTX는 한 덩어리로 올라가서 학생이 각자 넘겨 봐야 하고, 글꼴이나 애니메이션이 다르게 보일 수 있어요. PowerPoint에서 "다른 이름으로 저장 → PDF"로 바꿀 수 있어요.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild disabled={!!busy}>
            <label className={cn("cursor-pointer", busy && "pointer-events-none opacity-60")}>
              <Upload /> {busy ?? "파일 올리기"}
              <input
                type="file"
                accept="application/pdf,.pdf,.ppt,.pptx,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,image/*"
                multiple
                hidden
                onChange={(e) => {
                  if (e.target.files?.length) upload(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
          </Button>
          {slides.length > 0 && (
            <Button variant="ghost" onClick={() => confirm("수업 자료를 모두 비울까요?") && updateEvent(event.id, { lecture_slides: [], lecture_index: 0 })}>
              모두 비우기
            </Button>
          )}
        </div>
        {slides.length > 0 && (
          <div className="space-y-2">
            <LectureSlide src={slides[idx]} className="max-h-[420px]" />
            <div className="flex items-center justify-center gap-3">
              <Button size="icon" variant="outline" onClick={() => go(-1)}>
                <ChevronLeft />
              </Button>
              <span className="tabular">
                {idx + 1} / {slides.length}
              </span>
              <Button size="icon" variant="outline" onClick={() => go(1)}>
                <ChevronRight />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

type Staff = { id: string; kind: "mentor" | "judge"; name: string; affiliation: string | null; team_ids: string[] };

/** 설정: AI 스위치·호출 제한, PIN, 심사 링크와 심사위원 명단 */
export function SettingsPanel({ teams }: { teams: { id: string; code: string; name: string }[] }) {
  const { event } = useEvent();
  const [codes, setCodes] = useState<{ mentor_code: string; judge_code: string } | null>(null);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [pin, setPin] = useState("");

  const loadStaff = () =>
    supabase
      .from("staff_members")
      .select("*")
      .order("kind")
      .order("name")
      .then(({ data }) => setStaff((data ?? []) as Staff[]));

  useEffect(() => {
    callFn<{ mentor_code: string; judge_code: string }>("admin", { action: "get_codes" }).then(setCodes).catch(() => {});
    loadStaff();
  }, []);

  if (!event) return null;
  const base = location.origin;
  const reissue = async (role: "mentor" | "judge") => {
    if (!confirm("코드를 바꾸면 이전 링크로는 들어올 수 없어요. 바꿀까요?")) return;
    const r = await callFn<{ code: string }>("admin", { action: "reissue_code", role });
    setCodes((c) => (c ? { ...c, [`${role}_code`]: r.code } : c));
  };
  const addStaff = async (kind: "mentor" | "judge") => {
    const name = prompt(kind === "mentor" ? "멘토 이름" : "심사위원 이름");
    if (!name) return;
    await supabase.from("staff_members").insert({ event_id: event.id, kind, name });
    loadStaff();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>AI</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Toggle label="AI 사용 (긴급 중지)" on={event.ai_enabled} onChange={(v) => updateEvent(event.id, { ai_enabled: v })} danger />
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>단계별 피드백 횟수</Label>
              <Input type="number" defaultValue={event.ai_limits?.per_stage ?? 5} onBlur={(e) => updateEvent(event.id, { ai_limits: { ...event.ai_limits, per_stage: Number(e.target.value) } })} />
            </div>
            <div className="space-y-1">
              <Label>팀당 전체 횟수</Label>
              <Input type="number" defaultValue={event.ai_limits?.total ?? 40} onBlur={(e) => updateEvent(event.id, { ai_limits: { ...event.ai_limits, total: Number(e.target.value) } })} />
            </div>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>운영진 PIN 바꾸기</CardTitle>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Input type="password" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="새 PIN (4자 이상)" />
          <Button
            onClick={async () => {
              try {
                await callFn("admin", { action: "set_admin_pin", pin });
                toast.success("PIN을 바꿨어요.");
                setPin("");
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}
          >
            저장
          </Button>
        </CardContent>
      </Card>
      {(["judge"] as const).map((kind) => {
        const code = codes?.[`${kind}_code`];
        const link = `${base}/${kind}?code=${code ?? ""}`;
        return (
          <Card key={kind}>
            <CardHeader>
              <CardTitle>심사 링크와 심사위원</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">
                심사 링크는 지도교사에게만 보내요. 링크로 들어와 아래 목록에서 이름을 골라야 채점할 수 있어요. 점수는 '심사·시상' 탭에서 직접 입력해도 돼요.
              </p>
              <div className="flex gap-2">
                <Input readOnly value={code ? link : "불러오는 중..."} onFocus={(e) => e.target.select()} />
                <Button variant="outline" onClick={() => navigator.clipboard.writeText(link).then(() => toast.success("복사했어요."))}>
                  복사
                </Button>
                <Button variant="ghost" onClick={() => reissue(kind)}>
                  재발급
                </Button>
              </div>
              <ul className="space-y-2">
                {staff
                  .filter((s) => s.kind === kind)
                  .map((s) => (
                    <li key={s.id} className="space-y-1 rounded-md border p-2">
                      <div className="flex items-center justify-between">
                        <b>
                          {s.name} {s.affiliation && <span className="font-normal text-muted-foreground">({s.affiliation})</span>}
                        </b>
                        <Button size="sm" variant="ghost" onClick={() => confirm(`${s.name}을(를) 지울까요?`) && supabase.from("staff_members").delete().eq("id", s.id).then(loadStaff)}>
                          지우기
                        </Button>
                      </div>
                    </li>
                  ))}
              </ul>
              <Button variant="outline" size="sm" onClick={() => addStaff(kind)}>
                <Plus /> 추가
              </Button>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
