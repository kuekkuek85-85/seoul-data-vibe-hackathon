import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, Plus, Upload } from "lucide-react";
import { toast } from "sonner";
import { TimerRing } from "@/components/Timer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

/** 단계 열기·닫기, 타이머 (참고 레포의 '교사가 단계를 열면 모두 따라오는' 동기화) */
export function StageControl() {
  const { event } = useEvent();
  if (!event) return null;
  const opened = new Set(event.opened_stages ?? []);
  const dur = (k: string) => event.stage_durations?.[k] ?? 20;

  const openStage = (k: StageKey) => {
    const next = Array.from(new Set([...(event.opened_stages ?? []), k]));
    updateEvent(event.id, {
      current_stage: k,
      opened_stages: next,
      stage_opened_at: new Date().toISOString(),
      timer_ends_at: new Date(Date.now() + dur(k) * 60_000).toISOString(),
      timer_paused_remaining: null,
    });
  };
  const closeStage = (k: StageKey) => {
    if (k === event.current_stage) return toast("지금 진행 중인 단계는 닫을 수 없어요. 다른 단계를 먼저 열어 주세요.");
    updateEvent(event.id, { opened_stages: (event.opened_stages ?? []).filter((x) => x !== k) });
  };
  const remaining = () =>
    event.timer_paused_remaining ?? (event.timer_ends_at ? Math.max(0, Math.round((new Date(event.timer_ends_at).getTime() - Date.now()) / 1000)) : 0);
  const extend = (min: number) => {
    if (event.timer_paused_remaining != null) return updateEvent(event.id, { timer_paused_remaining: event.timer_paused_remaining + min * 60 });
    const base = event.timer_ends_at && new Date(event.timer_ends_at).getTime() > Date.now() ? new Date(event.timer_ends_at).getTime() : Date.now();
    updateEvent(event.id, { timer_ends_at: new Date(base + min * 60_000).toISOString() });
  };
  const pause = () => updateEvent(event.id, { timer_paused_remaining: remaining(), timer_ends_at: null });
  const resume = () =>
    updateEvent(event.id, {
      timer_ends_at: new Date(Date.now() + (event.timer_paused_remaining ?? 0) * 1000).toISOString(),
      timer_paused_remaining: null,
    });
  const setDur = (k: string, v: number) => updateEvent(event.id, { stage_durations: { ...event.stage_durations, [k]: v } });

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
                <span className="text-sm text-muted-foreground">{s.defaultTime}</span>
                <div className="flex items-center gap-1">
                  <Input
                    type="number"
                    className="h-9 w-20"
                    defaultValue={dur(s.key)}
                    min={1}
                    onBlur={(e) => Number(e.target.value) !== dur(s.key) && setDur(s.key, Number(e.target.value))}
                    aria-label={`${s.name} 시간(분)`}
                  />
                  <span className="text-sm">분</span>
                </div>
                {isCur ? (
                  <Badge>진행 중</Badge>
                ) : opened.has(s.key) ? (
                  <Badge variant="secondary">열림</Badge>
                ) : (
                  <Badge variant="outline">닫힘</Badge>
                )}
                <Button size="sm" variant={isCur ? "outline" : "default"} onClick={() => openStage(s.key)}>
                  {isCur ? "다시 시작" : "이 단계 열기"}
                </Button>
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
        <Card>
          <CardHeader>
            <CardTitle>타이머</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <TimerRing event={event} size={84} />
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => extend(5)}>
                <Plus /> 5분
              </Button>
              <Button variant="outline" onClick={() => extend(1)}>
                <Plus /> 1분
              </Button>
              {event.timer_paused_remaining != null ? (
                <Button variant="accent" onClick={resume}>
                  <Play /> 다시 시작
                </Button>
              ) : (
                <Button variant="secondary" onClick={pause}>
                  <Pause /> 일시정지
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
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
  const [busy, setBusy] = useState(false);
  if (!event) return null;
  const slides = (event.lecture_slides ?? []) as string[];
  const idx = event.lecture_index ?? 0;

  const upload = async (files: FileList) => {
    setBusy(true);
    const urls: string[] = [];
    for (const f of Array.from(files).sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true }))) {
      const path = `${Date.now()}-${f.name.replace(/[^\w.-]/g, "_")}`;
      const { error } = await supabase.storage.from("lecture").upload(path, f);
      if (!error) urls.push(publicUrl("lecture", path));
    }
    await updateEvent(event.id, { lecture_slides: [...slides, ...urls], lecture_index: slides.length ? idx : 0 });
    setBusy(false);
    toast.success(`${urls.length}장 올렸어요.`);
  };
  const go = (d: number) => updateEvent(event.id, { lecture_index: Math.max(0, Math.min(slides.length - 1, idx + d)) });

  return (
    <Card>
      <CardHeader>
        <CardTitle>오전 수업 자료</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">슬라이드를 이미지(PNG, JPG)로 내보내 올려 주세요. 파일 이름 순서대로 들어가요. 자료가 없으면 학생 화면에 "선생님 화면을 봐 주세요"가 떠요.</p>
        <div className="flex flex-wrap gap-2">
          <Button asChild disabled={busy}>
            <label className="cursor-pointer">
              <Upload /> {busy ? "올리는 중..." : "이미지 올리기"}
              <input type="file" accept="image/*" multiple hidden onChange={(e) => e.target.files && upload(e.target.files)} />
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
            <img src={slides[idx]} alt="" className="max-h-[420px] w-full rounded border object-contain" />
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
