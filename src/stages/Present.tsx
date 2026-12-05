import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { SlideView } from "@/components/SlideView";
import { imageUrl, type ChartRow } from "@/components/ImageUpload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useEvent } from "@/hooks/useEvent";
import { useMe } from "@/hooks/useMe";
import { useTeamSlides } from "@/hooks/useSlides";
import { useTeamTable } from "@/hooks/useTeamTable";
import { DEFAULT_THEME_KEY, SLIDE_THEMES } from "@/lib/slideThemes";
import { callFn, supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import type { Feedback, SlideTemplate } from "@/lib/types";
import { RubricButton } from "@/components/RubricGuide";
import { Section, StageHeader } from "./ui";

const IMAGE_KIND_LABEL: Record<string, string> = { capture: "앱 캡처 (구현 단계)", sketch: "화면 스케치 (기획 단계)", chart: "그래프 (데이터 단계)" };

/** 발표 디자인 10종 중에서 고르기 (표지 미리보기) */
function ThemePicker({ template, slots, onPick }: { template: SlideTemplate; slots: Record<string, unknown>; onPick: (k: string) => void }) {
  const cur = (slots.theme_key as string) || DEFAULT_THEME_KEY;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {SLIDE_THEMES.map((th) => (
        <button
          key={th.key}
          type="button"
          onClick={() => onPick(th.key)}
          className={cn("space-y-1 rounded-lg border-2 p-1.5 text-left transition-colors", cur === th.key ? "border-primary bg-primary/5" : "border-transparent hover:border-muted-foreground/30")}
          aria-pressed={cur === th.key}
        >
          <SlideView template={template} index={0} slots={{ ...slots, theme_key: th.key }} />
          <div className="px-1 text-sm">
            <b>{th.name}</b> <span className="text-muted-foreground">{th.mood}</span>
          </div>
        </button>
      ))}
    </div>
  );
}

/** 발표자: 직접 쓰거나 팀원 이름을 눌러 넣고 빼기 */
function PresentersField({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const { me } = useMe();
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const names = text.split(",").map((s) => s.trim()).filter(Boolean);
  const toggle = (n: string) => {
    const next = (names.includes(n) ? names.filter((x) => x !== n) : [...names, n]).join(", ");
    setText(next);
    onSave(next);
  };
  return (
    <div className="space-y-2">
      <Input value={text} placeholder="발표할 사람 이름" onChange={(e) => setText(e.target.value)} onBlur={() => text !== value && onSave(text.trim())} />
      <div className="flex flex-wrap gap-1.5">
        {(me?.members ?? []).map((m) => (
          <Button key={m.id} type="button" size="sm" variant={names.includes(m.name) ? "default" : "outline"} className="h-7 rounded-full px-3" onClick={() => toggle(m.name)}>
            {m.name}
          </Button>
        ))}
      </div>
    </div>
  );
}

/** 역할 분담: 팀은 "이름: 맡은 일", 1인 참가는 작업 계획(구현 태스크 순서)을 한 줄씩 */
function RolesField({ value, onSave }: { value: string; onSave: (v: string[]) => void }) {
  const { me } = useMe();
  const { rows: tasks } = useTeamTable<{ id: string; order: number; title: string }>("tasks", me?.team.id, { order: "order" });
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const solo = (me?.members.length ?? 0) <= 1;
  const commit = (v: string) => {
    setText(v);
    onSave(v.split("\n").map((x) => x.trim()).filter(Boolean));
  };
  const fill = () => {
    if (text.trim() && !confirm("적어 둔 내용을 지우고 새로 채울까요?")) return;
    const lines = solo
      ? tasks.filter((t) => t.title.trim()).slice(0, 5).map((t, i) => `${i + 1}단계: ${t.title.trim()}`)
      : (me?.members ?? []).map((m) => `${m.name}: `);
    commit(lines.join("\n"));
  };
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">
        {solo ? "혼자 참가했다면 어떤 순서로 계획하고 만들었는지 적어요." : "팀원마다 맡은 일을 한 줄씩 적어요. 예) 김서울: 데이터 찾기·그래프"}
        <br />심사 5영역 '팀워크 및 주도성'에서 봐요.
      </p>
      <Textarea rows={4} value={text} placeholder={solo ? "1단계: 데이터 찾기" : "이름: 맡은 일"} onChange={(e) => setText(e.target.value)} onBlur={() => commit(text)} />
      <Button type="button" size="sm" variant="outline" onClick={fill} disabled={solo && !tasks.some((t) => t.title.trim())}>
        {solo ? "구현 태스크로 채우기" : "팀원 이름 넣기"}
      </Button>
    </div>
  );
}

const listToText = (v: unknown) => (Array.isArray(v) ? v.join("\n") : v == null ? "" : String(v));

function SlideEditor() {
  const { me } = useMe();
  const { event } = useEvent();
  const { slides, setSlides, template } = useTeamSlides(me?.team.id, event?.id);
  const { rows: images } = useTeamTable<ChartRow>("charts", me?.team.id);
  const [idx, setIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const slots = slides?.slots ?? {};

  /** 슬롯 하나만 서버에서 합쳐 저장한다 (팀원이 다른 칸을 동시에 고쳐도 서로 덮어쓰지 않음) */
  const save = async (key: string, v: unknown) => {
    if (!me) return;
    setSlides((s) =>
      s ? { ...s, slots: { ...s.slots, [key]: v } } : { team_id: me.team.id, template_id: template?.id ?? null, slots: { [key]: v }, ai_slots: null },
    );
    const { data, error } = await supabase.rpc("set_slide_slot", { p_key: key, p_value: v, p_template: template?.id ?? null });
    if (error) return toast.error("저장하지 못했어요. 다시 써 볼까요?");
    setSlides((s) => (s ? { ...s, slots: data as Record<string, unknown> } : s));
  };

  const generate = async () => {
    const edited = slides?.ai_slots && JSON.stringify(slides.ai_slots) !== JSON.stringify(Object.fromEntries(Object.keys(slides.ai_slots).map((k) => [k, slots[k]])));
    if (edited && !confirm("팀이 고친 문구가 있어요. 다시 만들면 덮어써요. 계속할까요?")) return;
    setBusy(true);
    try {
      const res = await callFn<Feedback & { slots?: Record<string, unknown> }>("slides-gen", {});
      if (res.blocked) toast(res.message);
      else toast.success("초안을 만들었어요. 우리 말투로 고쳐 봐요.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!template) return <p className="text-muted-foreground">발표 템플릿을 불러오는 중이에요...</p>;
  const slide = template.slides[idx];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={generate} disabled={busy || !event?.ai_enabled}>
          <Sparkles /> {busy ? "만드는 중..." : slides?.generated_at ? "다시 만들기" : "기록으로 발표 자료 만들기"}
        </Button>
        <span className="text-muted-foreground">AI는 초안만 · 숫자는 팀이 꼭 확인</span>
      </div>
      <div className="space-y-2">
        <div className="font-bold">디자인 고르기</div>
        <ThemePicker template={template} slots={slots} onPick={(k) => save("theme_key", k)} />
      </div>
      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <div className="space-y-2">
          <SlideView template={template} index={idx} slots={slots} />
          <div className="flex items-center justify-center gap-3">
            <Button size="icon" variant="outline" onClick={() => setIdx((i) => Math.max(0, i - 1))} aria-label="이전 장">
              <ChevronLeft />
            </Button>
            <span className="tabular">
              {idx + 1} / {template.slides.length}
            </span>
            <Button size="icon" variant="outline" onClick={() => setIdx((i) => Math.min(template.slides.length - 1, i + 1))} aria-label="다음 장">
              <ChevronRight />
            </Button>
          </div>
        </div>
        <div className="space-y-3">
          <div className="font-bold">{slide.title || "표지"} 고치기</div>
          {slide.slots.map((s) => (
            <div key={`${idx}-${s.key}`} className="space-y-1">
              <Label>
                {s.label} {s.max && s.kind === "text" && <span className="font-normal text-muted-foreground">({s.max}자 이내)</span>}
              </Label>
              {s.key === "presenters" ? (
                <PresentersField value={listToText(slots[s.key])} onSave={(v) => save(s.key, v)} />
              ) : s.key === "roles" ? (
                <RolesField value={listToText(slots[s.key])} onSave={(v) => save(s.key, v)} />
              ) : s.auto ? (
                <div className="rounded-md bg-muted p-2 text-sm">{listToText(slots[s.key]) || "자동으로 채워져요"}</div>
              ) : s.kind === "image" ? (
                <select className="h-10 w-full rounded-md border bg-background px-3" value={String(slots[s.key] ?? "")} onChange={(e) => save(s.key, e.target.value)}>
                  <option value="">이미지 고르기</option>
                  {/* 칸에 맞는 종류를 먼저, 나머지 종류(스케치 등)도 고를 수 있게 묶어서 보여 준다 */}
                  {[...new Set([s.from, "capture", "sketch", "chart"].filter(Boolean) as string[])].map((k) => {
                    const list = images.filter((im) => im.kind === k);
                    if (!list.length) return null;
                    return (
                      <optgroup key={k} label={IMAGE_KIND_LABEL[k] ?? k}>
                        {list.map((im) => (
                          <option key={im.id} value={imageUrl(im)}>
                            {im.caption || im.storage_path.split("/").pop()}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
              ) : s.kind === "list" ? (
                <Textarea rows={3} defaultValue={listToText(slots[s.key])} onBlur={(e) => save(s.key, e.target.value.split("\n").filter(Boolean))} />
              ) : (
                <Input defaultValue={listToText(slots[s.key])} maxLength={s.max ? s.max + 20 : undefined} onBlur={(e) => save(s.key, e.target.value)} />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** 다른 팀 발표에 한 줄 응원·질문 */
function Cheers() {
  const { me } = useMe();
  const { event } = useEvent();
  const [text, setText] = useState("");
  const [count, setCount] = useState(0);
  const target = event?.presenting_team_id;
  useEffect(() => setText(""), [target]);
  if (!target || target === me?.team.id) return null;
  const send = async () => {
    if (!text.trim() || !me) return;
    await supabase.from("cheers").insert({ team_id: target, from_participant_id: me.participant.id, text: text.trim().slice(0, 80) });
    setText("");
    setCount((c) => c + 1);
    toast.success("보냈어요.");
  };
  return (
    <Section title="발표 팀에게 한 줄" desc="응원이나 질문 (선택)">
      <div className="flex gap-2">
        <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={80} />
        <Button onClick={send}>보내기</Button>
      </div>
      {count > 0 && <p className="text-sm text-muted-foreground">{count}개 보냈어요</p>}
    </Section>
  );
}

/** 우리 팀이 다른 팀에게서 받은 응원·질문 (이름 없이 글만) */
function ReceivedCheers() {
  const { me } = useMe();
  const { rows } = useTeamTable<{ id: string; text: string; created_at: string }>("cheers", me?.team.id, { order: "created_at", ascending: false });
  if (!rows.length) return null;
  return (
    <Section title={`우리 팀이 받은 응원·질문 (${rows.length})`}>
      <ul className="space-y-1.5">
        {rows.map((c) => (
          <li key={c.id} className="rounded-md bg-muted p-2">
            {c.text}
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function Present() {
  return (
    <div className="space-y-6">
      <StageHeader stage="present">
        <div className="flex flex-wrap items-center gap-3 rounded-xl border-2 border-amber-300 bg-amber-50 px-4 py-3">
          <span className="flex-1 font-bold text-amber-950">발표 전에 심사위원이 무엇을 보는지 확인해요. 5개 영역, 100점 만점이에요.</span>
          <RubricButton variant="accent" />
        </div>
      </StageHeader>
      <Cheers />
      <ReceivedCheers />
      <Section title="발표 자료" desc={<>발표 <b>4분</b> + 질의응답 <b>1분</b> · 한 장에 글 5줄 이하</>}>
        <SlideEditor />
      </Section>
    </div>
  );
}
