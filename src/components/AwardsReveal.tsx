import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Award as AwardIcon } from "lucide-react";
import { AwardIntro, Fireworks, Sparkles, motionAllowed } from "@/components/AwardFx";
import { CertificatePrint, certBody, type CertData, type CertMember } from "@/components/Certificate";
import { GateMark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { useEvent } from "@/hooks/useEvent";
import { useMe } from "@/hooks/useMe";
import { supabase } from "@/lib/supabase";
import { cn, teamLabel } from "@/lib/utils";

type Award = { id: string; award_name: string; citation: string | null; order: number; team_id: string };
type TeamLite = { id: string; code: string; name: string };

const shortSchool = (s: string) => s.replace(/학교$/, "");

/**
 * 시상 공개: 운영진이 하나씩 공개하면(events.awards_revealed) 하위 상부터 카드가 뒤집힌다.
 * 공개 전 상은 RLS가 막아 주므로 학생 화면에서 미리 볼 수 없다.
 */
export function AwardsReveal({ big = false }: { big?: boolean }) {
  const { event } = useEvent();
  const { me } = useMe();
  const [awards, setAwards] = useState<Award[]>([]);
  const [teams, setTeams] = useState<Record<string, TeamLite>>({});
  const [members, setMembers] = useState<Record<string, CertMember[]>>({});
  const [showCert, setShowCert] = useState(false);

  const load = useCallback(async () => {
    if (!event?.id) return;
    const { data } = await supabase.from("awards").select("id, award_name, citation, order, team_id").eq("event_id", event.id).order("order");
    const list = (data ?? []) as Award[];
    setAwards(list);
    if (!list.length) return;
    const ids = [...new Set(list.map((a) => a.team_id))];
    const { data: t } = await supabase.from("teams").select("id, code, name").in("id", ids);
    setTeams(Object.fromEntries((t ?? []).map((x) => [x.id, x as TeamLite])));
    // 공개된 수상 팀의 팀원(학교·학번·이름)만 돌려주는 RPC (다른 팀 명단은 원래 볼 수 없음)
    const { data: m } = await supabase.rpc("revealed_award_members");
    setMembers(Object.fromEntries(((m ?? []) as { team_id: string; members: CertMember[] }[]).map((r) => [r.team_id, r.members ?? []])));
  }, [event?.id]);

  useEffect(() => {
    load();
  }, [load, event?.awards_revealed]);

  const revealed = awards.filter((a) => a.order < (event?.awards_revealed ?? 0));
  const lastId = revealed[revealed.length - 1]?.id;
  const mineId = me?.team ? revealed.find((a) => a.team_id === me.team.id)?.id : undefined;

  // 새로 공개된 상이 생긴 순간에만 연출 (처음 열거나 새로고침할 때는 다시 터뜨리지 않는다)
  const seen = useRef<string | null | undefined>(undefined);
  const [intro, setIntro] = useState<string | null>(null);
  const [boom, setBoom] = useState(0);
  useEffect(() => {
    if (!awards.length) return;
    const prev = seen.current;
    seen.current = lastId ?? null;
    if (prev === undefined || !lastId || prev === lastId || !motionAllowed()) return;
    if (big) setIntro(lastId);
    else if (mineId === lastId) setBoom((b) => b + 1); // 학생 화면: 우리 팀이 받으면 폭죽
  }, [lastId, awards.length, big, mineId]);
  const endIntro = useCallback(() => {
    setIntro(null);
    setBoom((b) => b + 1);
  }, []);

  if (!revealed.length) return <p className={cn(big ? "text-3xl text-slate-300" : "text-muted-foreground")}>곧 시상이 시작돼요.</p>;
  const last = revealed[revealed.length - 1];

  const certOf = (a: Award): CertData => ({
    awardName: a.award_name || "수상",
    citation: a.citation ?? "",
    teamCode: teams[a.team_id]?.code ?? "",
    teamName: teams[a.team_id]?.name ?? "",
    members: members[a.team_id] ?? [],
  });
  const mine = me?.team ? revealed.find((a) => a.team_id === me.team.id) : undefined;

  const introAward = intro ? revealed.find((a) => a.id === intro) : undefined;

  return (
    <div className="space-y-4">
      <AnimatePresence>
        {introAward && <AwardIntro key={introAward.id} awardName={introAward.award_name || "수상"} team={teamLabel(teams[introAward.team_id])} onDone={endIntro} />}
      </AnimatePresence>
      {boom > 0 && <Fireworks key={boom} duration={big ? 7 : 3.5} power={big ? 1.15 : 0.9} onDone={() => setBoom(0)} />}
      <AnimatePresence>
        {big && (
          <motion.div
            key={last.id}
            initial={{ scale: 0.6, opacity: 0, rotateX: 25 }}
            animate={{ scale: 1, opacity: 1, rotateX: 0 }}
            transition={{ type: "spring", duration: 1.1, bounce: 0.35 }}
            className="award-frame mx-auto mb-10 max-w-5xl rounded-[1.75rem]"
          >
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b2350] to-[#163f86] px-12 py-10 text-center text-white">
            <Sparkles />
            <GateMark className="fx-float pointer-events-none absolute -right-6 -top-4 h-56 w-72 text-white/[0.06]" />
            <div className="relative">
              <div className="text-2xl font-bold tracking-[0.4em] text-sky-200">상 장</div>
              <div className="award-gold-text mt-2 text-6xl font-black">{last.award_name || "수상"}</div>
              <div className="mt-5 text-5xl font-black">
                {teamLabel(teams[last.team_id])}
              </div>
              <table className="mx-auto mt-6 text-3xl">
                <tbody>
                  {(members[last.team_id] ?? []).map((m) => (
                    <tr key={m.student_no + m.name}>
                      <td className="px-4 py-1 text-left text-slate-300">{shortSchool(m.school)}</td>
                      <td className="px-4 py-1 text-slate-300 tabular">{m.student_no}</td>
                      <td className="px-4 py-1 text-left font-bold">{m.name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mx-auto mt-6 max-w-4xl text-2xl leading-relaxed text-slate-200">{certBody(certOf(last), event?.name ?? "해커톤")}</p>
            </div>
          </div>
          </motion.div>
        )}
      </AnimatePresence>

      {mine && !big && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-dm-500 bg-dm-50 p-4">
          <AwardIcon className="h-8 w-8 text-dm-700" />
          <div className="flex-1">
            <div className="text-lg font-extrabold text-dm-900">우리 팀이 '{mine.award_name || "수상"}'을 받았어요!</div>
            <div className="text-sm text-muted-foreground">내 상장을 열어 PDF로 저장할 수 있어요.</div>
          </div>
          <Button onClick={() => setShowCert(true)}>내 상장 보기</Button>
        </div>
      )}

      <div className={cn("grid gap-3", big ? "grid-cols-3" : "sm:grid-cols-2")}>
        {revealed.map((a, i) => (
          <motion.div
            key={a.id}
            initial={{ rotateY: 90, opacity: 0, y: 20 }}
            animate={{ rotateY: 0, opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: i * 0.06 }}
            whileHover={{ y: -4, scale: 1.02 }}
            className={cn(
              "rounded-xl border p-4",
              big ? "border-slate-600 bg-slate-800 text-white" : "border-dm-200 bg-card",
              big && a.id === last.id && "border-amber-300/80 bg-gradient-to-br from-slate-800 to-amber-900/40 shadow-[0_0_24px_rgb(255_213_74/0.35)]",
              !big && a.id === mineId && "border-amber-400 bg-amber-50",
            )}
          >
            <div className={cn("font-extrabold", big ? "text-xl text-sky-300" : "text-dm-700")}>{a.award_name || "수상"}</div>
            <div className={cn("font-bold", big ? "text-2xl" : "text-xl")}>
              {teamLabel(teams[a.team_id])}
            </div>
            <ul className={cn("mt-1 space-y-0.5", big ? "text-lg text-slate-300" : "text-sm text-muted-foreground")}>
              {(members[a.team_id] ?? []).map((m) => (
                <li key={m.student_no + m.name}>
                  {shortSchool(m.school)} <span className="tabular">{m.student_no}</span> <b className={big ? "text-white" : "text-foreground"}>{m.name}</b>
                </li>
              ))}
            </ul>
          </motion.div>
        ))}
      </div>

      {showCert && mine && me && (
        <CertificatePrint
          certs={[certOf(mine)]}
          eventName={event?.name ?? ""}
          date={event?.date}
          issuer={event?.cert_issuer}
          allowTeamMode={false}
          personFilter={(m) => m.name === me.participant.name}
          onClose={() => setShowCert(false)}
        />
      )}
    </div>
  );
}
