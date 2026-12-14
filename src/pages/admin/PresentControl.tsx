import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Play, Shuffle, Square } from "lucide-react";
import { toast } from "sonner";
import { PresentingView } from "@/components/PresentingView";
import { QNA_SECONDS } from "@/components/PresentingView";
import { SlideView } from "@/components/SlideView";
import type { AdminParticipant } from "@/hooks/useAdminData";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useEvent } from "@/hooks/useEvent";
import { useTeamSlides } from "@/hooks/useSlides";
import { getScopeEvent } from "@/lib/scope";
import { supabase } from "@/lib/supabase";
import type { SlideTemplate, Team } from "@/lib/types";
import { cn, teamLabel } from "@/lib/utils";
import { updateEvent } from "./StageControl";

/** 발표 순서 정하기 + 발표 진행 (모든 화면이 같은 장을 따라옴) */
export function PresentControl({ teams, members = {} }: { teams: Team[]; members?: Record<string, AdminParticipant[]> }) {
  const { event } = useEvent();
  const { template } = useTeamSlides(event?.presenting_team_id, event?.id);
  if (!event) return null;
  const order = (event.present_order?.length ? event.present_order : teams.map((t) => t.id)).filter((id) => teams.some((t) => t.id === id));
  const missing = teams.filter((t) => !order.includes(t.id)).map((t) => t.id);
  const full = [...order, ...missing];
  const team = (id: string) => teams.find((t) => t.id === id);
  const curIdx = full.indexOf(event.presenting_team_id ?? "");
  const total = template?.slides.length ?? 6;

  const move = (i: number, d: number) => {
    const next = [...full];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    updateEvent(event.id, { present_order: next });
  };
  const shuffle = () => {
    if (event.presenting_team_id && !confirm("발표 중이에요. 그래도 순서를 섞을까요?")) return;
    const next = [...full];
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    updateEvent(event.id, { present_order: next });
    toast.success("발표 순서를 섞었어요.");
  };
  const start = (id: string) =>
    updateEvent(event.id, {
      current_stage: "present",
      opened_stages: Array.from(new Set([...(event.opened_stages ?? []), "present"])),
      presenting_team_id: id,
      presenting_slide_index: 0,
      presenting_started_at: new Date().toISOString(),
    });
  const slide = (d: number) =>
    updateEvent(event.id, { presenting_slide_index: Math.max(0, Math.min(total - 1, (event.presenting_slide_index ?? 0) + d)) });
  const stop = () => updateEvent(event.id, { presenting_team_id: null, presenting_started_at: null });

  return (
    <div className="grid gap-6 xl:grid-cols-[440px_1fr]">
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>발표 순서</CardTitle>
          <div className="flex gap-2">
            {!event.present_order?.length && (
              <Button size="sm" variant="outline" onClick={() => updateEvent(event.id, { present_order: full })}>
                이 순서로 저장
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={shuffle}>
              <Shuffle /> 랜덤 섞기
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-1">
          {full.map((id, i) => (
            <div key={id} className={cn("flex items-center gap-1 rounded-md border p-1.5", id === event.presenting_team_id && "border-primary bg-primary/10")}>
              <span className="w-6 text-center text-sm tabular">{i + 1}</span>
              <span className="flex min-w-0 flex-1 flex-col leading-tight sm:flex-row sm:items-baseline sm:gap-2">
                <span className="shrink-0 text-sm font-semibold">
                  {teamLabel(team(id))}
                </span>
                <span className="truncate text-xs text-muted-foreground" title={(members[id] ?? []).map((m) => m.name).join(", ")}>
                  {(members[id] ?? []).map((m) => m.name).join(", ") || "팀원 없음"}
                </span>
              </span>
              <Button size="icon" variant="ghost" className="h-8 w-8" disabled={i === 0} onClick={() => move(i, -1)} aria-label="위로">
                <ArrowUp />
              </Button>
              <Button size="icon" variant="ghost" className="h-8 w-8" disabled={i === full.length - 1} onClick={() => move(i, 1)} aria-label="아래로">
                <ArrowDown />
              </Button>
              <Button size="sm" variant={id === event.presenting_team_id ? "default" : "outline"} onClick={() => start(id)}>
                <Play />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => slide(-1)} disabled={!event.presenting_team_id}>
            <ChevronLeft /> 이전 장
          </Button>
          <Button onClick={() => slide(1)} disabled={!event.presenting_team_id}>
            다음 장 <ChevronRight />
          </Button>
          <Button variant="secondary" disabled={curIdx < 0 || curIdx >= full.length - 1} onClick={() => start(full[curIdx + 1])}>
            다음 팀
          </Button>
          <Button variant="ghost" onClick={stop} disabled={!event.presenting_team_id}>
            <Square /> 발표 끝내기
          </Button>
          <div className="ml-auto flex items-center gap-2 text-sm">
            발표
            <Input type="number" className="h-9 w-20" defaultValue={event.present_seconds / 60} onBlur={(e) => updateEvent(event.id, { present_seconds: Number(e.target.value) * 60 })} />분 + 질의응답 {QNA_SECONDS / 60}분
          </div>
        </div>
        {event.presenting_team_id ? <PresentingView /> : <p className="text-muted-foreground">왼쪽에서 팀의 ▶를 누르면 모든 화면이 그 팀 발표로 바뀌어요.</p>}
      </div>
    </div>
  );
}

/** 발표 템플릿 편집 (복제·수정·기본값). 레이아웃: title / image_text / two_col / big_number */
export function TemplateEditor() {
  const { event } = useEvent();
  const [list, setList] = useState<SlideTemplate[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [theme, setTheme] = useState("");
  const [slides, setSlides] = useState("");
  const [name, setName] = useState("");
  const [preview, setPreview] = useState(0);

  const load = () =>
    supabase
      .from("slide_templates")
      .select("*")
      .eq("event_id", getScopeEvent() ?? "")
      .order("created_at")
      .then(({ data }) => setList((data ?? []) as SlideTemplate[]));
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    const t = list.find((x) => x.id === sel) ?? list.find((x) => x.is_default) ?? list[0];
    if (!t) return;
    setSel(t.id);
    setName(t.name);
    setTheme(JSON.stringify(t.theme, null, 2));
    setSlides(JSON.stringify(t.slides, null, 2));
  }, [list, sel]);

  const cur = list.find((x) => x.id === sel);
  let parsed: SlideTemplate | null = null;
  try {
    if (cur) parsed = { ...cur, theme: JSON.parse(theme), slides: JSON.parse(slides) };
  } catch {
    parsed = null;
  }
  const sample = { app_name: "따릉이 어디", one_liner: "대여소가 먼 동네를 위한 지도 앱", team_name: "T01 샘플팀", presenters: "발표자", insight: "데이터를 보니 ○○구는 인구 대비 대여소가 가장 적다.", sources: "서울 열린데이터광장", features: ["가까운 대여소 찾기", "구별 비교", "제안 보내기"], prompt_count: 17, result_url: "https://example.com" };

  const save = async () => {
    if (!parsed || !cur) return toast.error("JSON 형식이 맞지 않아요.");
    await supabase.from("slide_templates").update({ name, theme: parsed.theme, slides: parsed.slides }).eq("id", cur.id);
    toast.success("저장했어요.");
    load();
  };
  const duplicate = async () => {
    if (!cur || !event) return;
    const { data } = await supabase.from("slide_templates").insert({ event_id: event.id, name: `${cur.name} 복사본`, theme: cur.theme, slides: cur.slides }).select().single();
    await load();
    if (data) setSel(data.id);
  };
  const makeDefault = async () => {
    if (!cur || !event) return;
    await supabase.from("slide_templates").update({ is_default: false }).eq("event_id", event.id);
    await supabase.from("slide_templates").update({ is_default: true }).eq("id", cur.id);
    load();
  };

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>템플릿</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <select className="h-10 rounded-md border bg-background px-3" value={sel ?? ""} onChange={(e) => setSel(e.target.value)}>
              {list.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} {t.is_default ? "(기본)" : ""}
                </option>
              ))}
            </select>
            <Button variant="outline" onClick={duplicate}>
              복제
            </Button>
            <Button variant="outline" onClick={makeDefault} disabled={cur?.is_default}>
              기본값으로
            </Button>
            <Button onClick={save}>저장</Button>
          </div>
          <Input value={name} onChange={(e) => setName(e.target.value)} />
          <div className="text-sm font-semibold">테마 (색상, 글자 크기: 본문 28px 이상)</div>
          <Textarea rows={8} className="font-mono text-xs" value={theme} onChange={(e) => setTheme(e.target.value)} />
          <div className="text-sm font-semibold">슬라이드 (레이아웃·슬롯)</div>
          <Textarea rows={16} className="font-mono text-xs" value={slides} onChange={(e) => setSlides(e.target.value)} />
        </CardContent>
      </Card>
      <div className="space-y-2">
        {parsed ? <SlideView template={parsed} index={Math.min(preview, parsed.slides.length - 1)} slots={sample} /> : <p className="text-destructive">JSON을 확인해 주세요.</p>}
        <div className="flex justify-center gap-2">
          <Button size="icon" variant="outline" onClick={() => setPreview((p) => Math.max(0, p - 1))}>
            <ChevronLeft />
          </Button>
          <Button size="icon" variant="outline" onClick={() => setPreview((p) => p + 1)}>
            <ChevronRight />
          </Button>
        </div>
      </div>
    </div>
  );
}
