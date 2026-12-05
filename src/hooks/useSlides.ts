import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { SlideTemplate, TeamSlides } from "@/lib/types";

/** 팀 발표 자료(슬롯)와 템플릿을 함께 불러온다. 발표 동기화용으로 Realtime 구독 */
export function useTeamSlides(teamId: string | null | undefined, eventId: string | null | undefined) {
  const [slides, setSlides] = useState<TeamSlides | null>(null);
  const [template, setTemplate] = useState<SlideTemplate | null>(null);
  const [teamUrl, setTeamUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!teamId || !eventId) {
      setSlides(null);
      return;
    }
    let alive = true;
    const load = async () => {
      const { data: ts } = await supabase.from("team_slides").select("*").eq("team_id", teamId).maybeSingle();
      const { data: team } = await supabase.from("teams").select("slide_template_id, result_url").eq("id", teamId).maybeSingle();
      const tplId = ts?.template_id ?? team?.slide_template_id;
      let q = supabase.from("slide_templates").select("*").eq("event_id", eventId);
      q = tplId ? q.eq("id", tplId) : q.eq("is_default", true);
      const { data: tpl } = await q.limit(1).maybeSingle();
      if (!alive) return;
      setSlides((ts as TeamSlides) ?? null);
      setTemplate((tpl as SlideTemplate) ?? null);
      setTeamUrl(team?.result_url ?? null);
    };
    load();
    const ch = supabase
      .channel(`slides:${teamId}:${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "team_slides", filter: `team_id=eq.${teamId}` }, (p) =>
        setSlides(p.new as TeamSlides),
      )
      .subscribe();
    return () => {
      alive = false;
      supabase.removeChannel(ch);
    };
  }, [teamId, eventId]);

  // 시연 장의 결과 URL은 초안을 만든 뒤 바뀌었을 수 있으니 팀의 지금 URL로 보여 준다
  const view = slides && teamUrl && slides.slots?.result_url !== teamUrl ? { ...slides, slots: { ...slides.slots, result_url: teamUrl } } : slides;
  return { slides: view, setSlides, template };
}
