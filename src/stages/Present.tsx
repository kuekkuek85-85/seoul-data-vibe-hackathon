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
import { callFn, supabase } from "@/lib/supabase";
import type { Feedback } from "@/lib/types";
import { Section, StageHeader } from "./ui";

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
        <span className="text-sm text-muted-foreground">AI는 문구 초안만 채워요. 숫자와 내용은 팀이 꼭 확인해요.</span>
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
              {s.auto ? (
                <div className="rounded-md bg-muted p-2 text-sm">{listToText(slots[s.key]) || "자동으로 채워져요"}</div>
              ) : s.kind === "image" ? (
                <select className="h-10 w-full rounded-md border bg-background px-3" value={String(slots[s.key] ?? "")} onChange={(e) => save(s.key, e.target.value)}>
                  <option value="">이미지 고르기</option>
                  {images
                    .filter((im) => (s.from ? im.kind === s.from : true))
                    .map((im) => (
                      <option key={im.id} value={imageUrl(im)}>
                        {im.caption || im.storage_path.split("/").pop()}
                      </option>
                    ))}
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
    <Section title="지금 발표하는 팀에게 한 줄" desc="응원이나 궁금한 점을 남겨요 (선택).">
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
      <StageHeader stage="present" />
      <Cheers />
      <ReceivedCheers />
      <Section title="발표 자료" desc="16:9, 한 장에 글 5줄 이하. 발표는 약 4분이에요.">
        <SlideEditor />
      </Section>
    </div>
  );
}
