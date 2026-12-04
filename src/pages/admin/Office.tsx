import { useEffect, useRef, useState, type ReactNode } from "react";
import { Maximize } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEvent } from "@/hooks/useEvent";
import type { AdminParticipant, useAdminData } from "@/hooks/useAdminData";
import { STAGES, helpLabel, stageName } from "@/lib/stages";
import type { Team } from "@/lib/types";
import { minutesSince, teamLabel } from "@/lib/utils";

/* ──────────────────────────────────────────────────────────
   냥냥 오피스 — 픽셀 2D 사무실 (장평문제해결연구소 냥냥 오피스를 해커톤에 맞게 옮김).
   학생 한 명이 고양이 한 마리. 팀이 있는 단계의 방으로 걸어가고,
   사람이 많은 방은 넓어진다. 같은 팀 고양이는 같은 색이다.
   ────────────────────────────────────────────────────────── */

type Data = ReturnType<typeof useAdminData>;
type ZoneId = "lobby" | "idea" | "data" | "plan" | "build" | "present" | "lounge";
type Light = "green" | "yellow" | "red";
type FurnitureType = "server" | "desk" | "table" | "sofa" | "plant" | "screens" | "board" | "chart" | "draft";

interface Room {
  id: ZoneId;
  emoji: string;
  label: string;
  floor: string;
  floorAlt: string;
  wall: string;
  row: 0 | 1;
  furniture: { type: FurnitureType; left: number; top: number }[];
}

const ROOMS: Room[] = [
  { id: "idea", emoji: "💡", label: "아이디어 회의실", floor: "#2d3a4f", floorAlt: "#273344", wall: "#1c2636", row: 0,
    furniture: [{ type: "board", left: 22, top: 30 }, { type: "plant", left: 84, top: 30 }] },
  { id: "data", emoji: "📊", label: "데이터 분석실", floor: "#24403a", floorAlt: "#1f3832", wall: "#162b27", row: 0,
    furniture: [{ type: "chart", left: 24, top: 30 }, { type: "server", left: 84, top: 32 }] },
  { id: "plan", emoji: "📐", label: "설계도 작업실", floor: "#4a3b2a", floorAlt: "#413322", wall: "#2c2217", row: 0,
    furniture: [{ type: "draft", left: 26, top: 32 }, { type: "plant", left: 86, top: 30 }] },
  { id: "build", emoji: "⚡", label: "개발실", floor: "#45293a", floorAlt: "#3c2333", wall: "#2a1826", row: 0,
    furniture: [{ type: "screens", left: 20, top: 30 }, { type: "desk", left: 50, top: 32 }, { type: "desk", left: 80, top: 32 }] },
  { id: "lobby", emoji: "🚪", label: "입구 · 오전 수업", floor: "#30343f", floorAlt: "#2a2e38", wall: "#1f2530", row: 1,
    furniture: [{ type: "sofa", left: 26, top: 34 }, { type: "plant", left: 82, top: 32 }] },
  { id: "present", emoji: "🎤", label: "발표 무대", floor: "#3a2f4f", floorAlt: "#332945", wall: "#241d33", row: 1,
    furniture: [{ type: "board", left: 18, top: 30 }, { type: "table", left: 56, top: 34 }] },
  { id: "lounge", emoji: "🎉", label: "라운지 · 시상", floor: "#4a4327", floorAlt: "#413b22", wall: "#2d2817", row: 1,
    furniture: [{ type: "sofa", left: 28, top: 34 }, { type: "plant", left: 76, top: 30 }] },
];
const ROOM_BY_ID = Object.fromEntries(ROOMS.map((r) => [r.id, r])) as Record<ZoneId, Room>;

const ROOM_OF_STAGE: Record<string, ZoneId> = {
  checkin: "lobby", morning_data: "lobby", morning_lovable: "lobby",
  idea: "idea", data: "data", plan: "plan", build_plan: "plan", build: "build", present: "present", wrapup: "lounge",
};
const STAGE_INDEX = Object.fromEntries(STAGES.map((s, i) => [s.key, i])) as Record<string, number>;

/** 팀이 지금 있는 단계: 행사 단계와 팀이 손댄 가장 뒤 단계 중 더 뒤쪽 */
function teamStage(team: Team, data: Data, current: string | undefined) {
  let stage = current ?? "checkin";
  for (const s of data.states.rows) {
    if (s.team_id !== team.id || s.status === "not_started") continue;
    if ((STAGE_INDEX[s.stage] ?? -1) > (STAGE_INDEX[stage] ?? -1)) stage = s.stage;
  }
  const st = data.states.rows.find((s) => s.team_id === team.id && s.stage === stage)?.status;
  return { stage, done: st === "done" || (stage === "build" && team.result_url_final) };
}

function hashNum(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = (h ^ id.charCodeAt(i)) * 16777619;
  return Math.abs(h >>> 0);
}

/* ── 방 크기: 사람이 많은 방이 넓어진다 (퍼센트) ── */
type Box = { x: number; y: number; w: number; h: number };
function layoutRooms(count: Record<ZoneId, number>): Record<ZoneId, Box> {
  const GAP = 1;
  const rowTotal = [0, 1].map((r) => ROOMS.filter((x) => x.row === r).reduce((a, x) => a + count[x.id], 0));
  const rowW = rowTotal.map((n) => 2 + n * 0.12);
  const topH = (100 - GAP * 3) * (rowW[0] / (rowW[0] + rowW[1]));
  const heights = [topH, 100 - GAP * 3 - topH];
  const out = {} as Record<ZoneId, Box>;
  [0, 1].forEach((r) => {
    const rooms = ROOMS.filter((x) => x.row === r);
    const weights = rooms.map((x) => 3 + count[x.id]);
    const sum = weights.reduce((a, b) => a + b, 0);
    const usable = 100 - GAP * (rooms.length + 1);
    let x = GAP;
    rooms.forEach((room, i) => {
      const w = (usable * weights[i]) / sum;
      out[room.id] = { x, y: r === 0 ? GAP : GAP * 2 + heights[0], w, h: heights[r] };
      x += w + GAP;
    });
  });
  return out;
}

/** 방 안 자리: 방 모양에 맞춰 칸 수를 정한다 (바닥 1000×620px 기준) */
function slotIn(box: Box, i: number, n: number): { left: number; top: number } {
  const wpx = box.w * 10;
  const hpx = box.h * 6.2 * 0.7;
  const cols = Math.max(1, Math.min(n, Math.ceil(Math.sqrt((n * (wpx / 64)) / Math.max(hpx / 74, 0.5)))));
  const rows = Math.ceil(n / cols);
  const col = i % cols;
  const row = Math.floor(i / cols);
  const left = box.x + box.w * 0.06 + ((box.w * 0.88) / cols) * (col + 0.5);
  const areaTop = box.y + box.h * 0.26;
  const areaH = box.h * 0.64;
  const top = areaTop + (areaH / rows) * row + (rows === 1 ? areaH * 0.2 : 0);
  return { left, top };
}

/* ── 고양이 팔레트(8종). 팀마다 하나 ── */
interface Palette { b: string; d: string; e: string; l: string; p: string; i: string; s: string }
const CATS: Palette[] = [
  { b: "#f83b3b", d: "#a81414", e: "#22262e", l: "#ffd0d0", p: "#7a2130", i: "#ff9ec4", s: "#d12525" },
  { b: "#ff8a1e", d: "#c25608", e: "#22262e", l: "#ffe2bf", p: "#7a3b16", i: "#ff9ec4", s: "#e06e0d" },
  { b: "#ffcf21", d: "#c79700", e: "#22262e", l: "#fff4bf", p: "#7a5a12", i: "#ff9ec4", s: "#ecb400" },
  { b: "#3ecb63", d: "#1f8a3c", e: "#22262e", l: "#ccf3d5", p: "#1c5a2e", i: "#ff9ec4", s: "#27a74c" },
  { b: "#1fc9c9", d: "#128a8a", e: "#22262e", l: "#c3f4f4", p: "#145a5a", i: "#ff9ec4", s: "#15a8a8" },
  { b: "#3d86fb", d: "#1a52ba", e: "#22262e", l: "#cfe0ff", p: "#1c3a7a", i: "#ff9ec4", s: "#2f6ed8" },
  { b: "#a95bf5", d: "#6c2fba", e: "#22262e", l: "#e7d4ff", p: "#3f1c7a", i: "#ff9ec4", s: "#8b47d8" },
  { b: "#ff5bb0", d: "#c2367f", e: "#22262e", l: "#ffd6ec", p: "#7a1c52", i: "#ffd0e8", s: "#ef479e" },
];

const CAT_MAP = [
  ".dd......dd.",
  ".did....did.",
  ".dbbdddddbbd",
  ".dbbsbsbsbbd",
  ".dbebbbbebbd",
  ".dbbbppbbbd.",
  "..dbbllbbd..",
  "...dbbbbd...",
  "..dbsbsbbd.d",
  ".dbbsbsbsbdd",
];
const CELL = 4;
function PixelCat({ pal, online = true }: { pal: Palette; online?: boolean }) {
  const color: Record<string, string> = { d: pal.d, b: pal.b, e: pal.e, l: pal.l, p: pal.p, i: pal.i, s: pal.s };
  const rects: ReactNode[] = [];
  CAT_MAP.forEach((rowStr, y) => {
    for (let x = 0; x < rowStr.length; x++) {
      const c = rowStr[x];
      if (c === ".") continue;
      rects.push(<rect key={`${x}-${y}`} x={x * CELL} y={y * CELL} width={CELL} height={CELL} fill={color[c] ?? pal.b} />);
    }
  });
  const w = 12 * CELL;
  const h = 11 * CELL;
  const fy = 10 * CELL;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} shapeRendering="crispEdges" className="nyang-pixel block">
      {rects}
      <g className={online ? "nyang-legA" : ""}>
        <rect x={2 * CELL} y={fy} width={2 * CELL} height={CELL} fill={pal.d} />
        <rect x={8 * CELL} y={fy} width={2 * CELL} height={CELL} fill={pal.d} />
      </g>
      {online && (
        <g className="nyang-legB">
          <rect x={3 * CELL} y={fy} width={2 * CELL} height={CELL} fill={pal.d} />
          <rect x={7 * CELL} y={fy} width={2 * CELL} height={CELL} fill={pal.d} />
        </g>
      )}
    </svg>
  );
}

/* ── 픽셀 가구 ── */
function Furniture({ type }: { type: FurnitureType }) {
  const ce = { shapeRendering: "crispEdges" as const, className: "nyang-pixel block" };
  switch (type) {
    case "server":
      return (
        <svg width={28} height={48} viewBox="0 0 14 24" {...ce}>
          <rect x="1" y="1" width="12" height="22" fill="#20242c" stroke="#10131a" />
          {[3, 7, 11, 15, 19].map((y) => (
            <g key={y}>
              <rect x="2" y={y} width="10" height="3" fill="#2c313b" />
              <rect x="3" y={y + 1} width="1" height="1" fill={y % 2 ? "#5be38a" : "#f2b84c"} />
              <rect x="5" y={y + 1} width="1" height="1" fill="#5be38a" />
            </g>
          ))}
        </svg>
      );
    case "desk":
      return (
        <svg width={46} height={34} viewBox="0 0 23 17" {...ce}>
          <rect x="6" y="2" width="11" height="7" fill="#15181f" stroke="#0a0c10" />
          <rect x="7" y="3" width="9" height="5" fill="#3aa0c9" />
          <rect x="10" y="9" width="3" height="2" fill="#2a2e36" />
          <rect x="1" y="11" width="21" height="3" fill="#7a5433" />
          <rect x="2" y="14" width="2" height="3" fill="#5f3d22" />
          <rect x="19" y="14" width="2" height="3" fill="#5f3d22" />
        </svg>
      );
    case "table":
      return (
        <svg width={72} height={34} viewBox="0 0 36 17" {...ce}>
          <rect x="2" y="4" width="32" height="9" rx="2" fill="#6e4a2c" stroke="#4a3017" />
          <rect x="4" y="5" width="28" height="4" fill="#875c38" />
          <rect x="14" y="6" width="4" height="2" fill="#f3f1ec" />
          <rect x="20" y="6" width="3" height="2" fill="#e6c34a" />
          <rect x="5" y="13" width="2" height="3" fill="#4a3017" />
          <rect x="29" y="13" width="2" height="3" fill="#4a3017" />
        </svg>
      );
    case "sofa":
      return (
        <svg width={48} height={30} viewBox="0 0 24 15" {...ce}>
          <rect x="1" y="4" width="22" height="9" rx="2" fill="#d2695f" stroke="#99433c" />
          <rect x="2" y="2" width="4" height="9" rx="1" fill="#c25a50" />
          <rect x="18" y="2" width="4" height="9" rx="1" fill="#c25a50" />
          <rect x="7" y="6" width="4" height="4" fill="#e08a82" />
          <rect x="13" y="6" width="4" height="4" fill="#e08a82" />
        </svg>
      );
    case "plant":
      return (
        <svg width={22} height={32} viewBox="0 0 11 16" {...ce}>
          <rect x="2" y="1" width="7" height="3" fill="#4fae5a" />
          <rect x="1" y="3" width="9" height="4" fill="#5bc267" />
          <rect x="3" y="6" width="5" height="3" fill="#3f9e4c" />
          <rect x="3" y="9" width="5" height="5" fill="#9a6a3a" stroke="#6e4a26" />
        </svg>
      );
    case "screens":
      return (
        <svg width={52} height={26} viewBox="0 0 26 13" {...ce}>
          {[1, 10, 19].map((x) => (
            <g key={x}>
              <rect x={x} y="1" width="6" height="5" fill="#13161c" stroke="#0a0c10" />
              <rect x={x + 1} y="2" width="4" height="3" fill="#c15a86" />
            </g>
          ))}
          <rect x="1" y="7" width="24" height="1" fill="#3a2f45" />
        </svg>
      );
    case "board":
      return (
        <svg width={40} height={30} viewBox="0 0 20 15" {...ce}>
          <rect x="1" y="1" width="18" height="11" fill="#f1efe8" stroke="#8a867c" />
          <rect x="3" y="3" width="9" height="1" fill="#3aa0c9" />
          <rect x="3" y="5" width="12" height="1" fill="#e06a86" />
          <rect x="3" y="7" width="7" height="1" fill="#4fae5a" />
          <rect x="3" y="9" width="10" height="1" fill="#e6c34a" />
          <rect x="9" y="12" width="2" height="2" fill="#8a867c" />
        </svg>
      );
    case "chart":
      return (
        <svg width={40} height={30} viewBox="0 0 20 15" {...ce}>
          <rect x="1" y="1" width="18" height="11" fill="#f1efe8" stroke="#8a867c" />
          <rect x="4" y="7" width="2" height="4" fill="#3aa0c9" />
          <rect x="8" y="4" width="2" height="7" fill="#4fae5a" />
          <rect x="12" y="6" width="2" height="5" fill="#e6c34a" />
          <rect x="16" y="3" width="1" height="8" fill="#e06a86" />
          <rect x="9" y="12" width="2" height="2" fill="#8a867c" />
        </svg>
      );
    case "draft":
      return (
        <svg width={44} height={32} viewBox="0 0 22 16" {...ce}>
          <rect x="2" y="2" width="14" height="9" fill="#e7e2d4" stroke="#8a867c" transform="skewX(-8)" />
          <rect x="5" y="4" width="8" height="1" fill="#4a6b84" />
          <rect x="5" y="6" width="6" height="1" fill="#4a6b84" />
          <rect x="1" y="11" width="20" height="3" fill="#7a5433" />
          <rect x="2" y="14" width="2" height="2" fill="#5f3d22" />
          <rect x="18" y="14" width="2" height="2" fill="#5f3d22" />
        </svg>
      );
  }
}

/* ── 상태 → 말풍선 ── */
function catSpeak(zone: ZoneId, light: Light, online: boolean, joined: boolean, done: boolean): string {
  if (!joined) return "아직 출근 전이다냥 💤";
  if (!online) return "쿨쿨... 💤";
  if (light === "red") return "막혔다냥... 도와줘🙋";
  if (zone === "lounge") return "다 했다냥! 야옹~🎉";
  if (done) return "이 단계 끝냈다냥! ✅";
  if (light === "yellow") return "흠... 고민되냥🤔";
  switch (zone) {
    case "lobby": return "오전 수업 듣는 중이다냥";
    case "idea": return "아이디어 짜는 중이다냥💡";
    case "data": return "데이터 뜯어보는 중이다냥📊";
    case "plan": return "설계도 그리는 중이다냥📐";
    case "build": return "바이브 코딩 중이다냥⚡";
    case "present": return "발표 준비한다냥🎤";
  }
}

const DOT: Record<Light, string> = { green: "bg-emerald-400", yellow: "bg-amber-400", red: "bg-red-500" };

type CatInfo = {
  p: AdminParticipant;
  team: Team;
  zone: ZoneId;
  stage: string;
  done: boolean;
  light: Light;
  joined: boolean;
  online: boolean;
  pal: Palette;
  help: string[];
};

function Cat({ c, left, top, selected, onSelect }: { c: CatInfo; left: number; top: number; selected: boolean; onSelect: () => void }) {
  const hv = hashNum(c.p.id);
  const roamDur = 5.5 + (hv % 40) / 10;
  const roamDelay = -(hv % 70) / 10;
  const showBubble = c.online && (selected || c.light === "red" || c.zone === "lounge");
  return (
    <button
      type="button"
      onClick={onSelect}
      className="absolute flex -translate-x-1/2 cursor-pointer flex-col items-center border-0 bg-transparent p-0"
      style={{ left: `${left}%`, top: `${top}%`, zIndex: Math.round(top) + 10, transition: "left 1.7s cubic-bezier(.45,0,.2,1), top 1.7s cubic-bezier(.45,0,.2,1)" }}
      title={`${teamLabel(c.team)} · ${c.p.name}`}
    >
      <div className={c.online ? "nyang-roam" : ""} style={c.online ? { animationDuration: `${roamDur}s`, animationDelay: `${roamDelay}s` } : undefined}>
        <div className="flex flex-col items-center">
          {showBubble && (
            <div className="mb-1 whitespace-nowrap rounded-md border border-slate-600 bg-slate-900/95 px-2 py-0.5 text-[11px] font-bold text-slate-100 shadow-lg">
              {catSpeak(c.zone, c.light, c.online, c.joined, c.done)}
            </div>
          )}
          <div className={`relative ${c.online ? "nyang-idle" : ""} ${c.light === "red" && c.online ? "nyang-alert" : ""} ${selected ? "rounded-full ring-2 ring-amber-300" : ""}`}>
            <div className={c.online ? "" : "opacity-50 grayscale"}>
              <PixelCat pal={c.pal} online={c.online} />
            </div>
            {c.done && c.online && c.zone !== "lounge" && <span className="absolute -right-1 -top-1 text-[11px]">✅</span>}
            {!c.online && <span className="absolute -right-1 -top-1 text-[11px]">💤</span>}
          </div>
          <div className="h-1 w-6 -translate-y-0.5 rounded-[50%] bg-black/40 blur-[1px]" />
          <div className="mt-0.5 flex max-w-[92px] items-center gap-1 rounded bg-black/55 px-1.5 py-0.5 text-[11px] font-bold text-slate-100 shadow">
            {c.joined && <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT[c.light]}`} />}
            <span className="truncate">{c.p.name}</span>
          </div>
        </div>
      </div>
    </button>
  );
}

function RoomBox({ room, box, count }: { room: Room; box: Box; count: number }) {
  return (
    <div
      className="absolute overflow-hidden rounded-md"
      style={{ left: `${box.x}%`, top: `${box.y}%`, width: `${box.w}%`, height: `${box.h}%`, transition: "all 1.2s cubic-bezier(.45,0,.2,1)" }}
    >
      <div
        className="absolute inset-0"
        style={{ background: `repeating-conic-gradient(${room.floor} 0% 25%, ${room.floorAlt} 0% 50%) 0 0 / 22px 22px`, border: `3px solid ${room.wall}`, borderRadius: 6 }}
      />
      <div className="absolute inset-x-0 top-0 flex h-[16%] min-h-[18px] items-center justify-center gap-2" style={{ background: room.wall }}>
        {[0, 1].map((i) => (
          <div key={i} className="h-3 w-5 rounded-[2px] border border-black/40" style={{ background: "#3b4a5e" }} />
        ))}
      </div>
      {room.furniture.map((f, i) => (
        <div key={i} className="absolute -translate-x-1/2 -translate-y-1/2 opacity-90" style={{ left: `${f.left}%`, top: `${f.top}%` }}>
          <Furniture type={f.type} />
        </div>
      ))}
      <div className="absolute left-1 top-1 z-[1] flex items-center gap-1 rounded bg-black/55 px-1.5 py-0.5 text-[11px] font-black text-amber-200 shadow" title={room.label}>
        <span>{room.emoji}</span>
        {box.w >= 14 && <span className="whitespace-nowrap">{room.label}</span>}
        <span className="ml-0.5 rounded bg-white/10 px-1 text-[10px] text-slate-200">{count}</span>
      </div>
    </div>
  );
}

interface LogEvent { id: string; t: number; dot: string; name: string; text: string }

/** 운영진 대시보드 '냥냥 오피스' 탭 */
export function Office({ data, onOpenTeam }: { data: Data; onOpenTeam: (id: string) => void }) {
  const { event } = useEvent();
  const [, setTick] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [log, setLog] = useState<LogEvent[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);
  const prev = useRef<{ zone: Record<string, ZoneId>; help: Set<string>; done: Record<string, boolean>; joined: Set<string> } | null>(null);

  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 15_000);
    return () => clearInterval(id);
  }, []);

  const openHelp = data.help.rows.filter((h) => h.status === "open" || h.status === "assigned");
  const teamById = Object.fromEntries(data.teams.rows.map((t) => [t.id, t])) as Record<string, Team>;
  const teamOrder = data.teams.rows.map((t) => t.id);

  const teamInfo: Record<string, { zone: ZoneId; stage: string; done: boolean; light: Light; help: string[]; pal: Palette }> = {};
  data.teams.rows.forEach((t, i) => {
    const { stage, done } = teamStage(t, data, event?.current_stage);
    const help = openHelp.filter((h) => h.team_id === t.id).map((h) => helpLabel(h.category));
    const light: Light = help.length ? "red" : minutesSince(t.last_activity_at) > 5 ? "yellow" : "green";
    teamInfo[t.id] = { zone: ROOM_OF_STAGE[stage] ?? "lobby", stage, done, light, help, pal: CATS[i % CATS.length] };
  });

  const cats: CatInfo[] = data.participants.rows
    .filter((p) => p.team_id && teamById[p.team_id])
    .map((p) => {
      const team = teamById[p.team_id!];
      const ti = teamInfo[team.id];
      const joined = !!p.auth_uid;
      const online = joined && (minutesSince(p.last_active_at) < 10 || minutesSince(team.last_activity_at) < 10);
      return { p, team, zone: joined ? ti.zone : "lobby", stage: ti.stage, done: ti.done, light: ti.light, joined, online, pal: ti.pal, help: ti.help };
    });

  const byZone: Record<ZoneId, CatInfo[]> = { lobby: [], idea: [], data: [], plan: [], build: [], present: [], lounge: [] };
  for (const c of cats) byZone[c.zone].push(c);
  for (const z of Object.keys(byZone) as ZoneId[]) {
    // 같은 팀끼리 붙어 앉게: 팀 순서 → 이름
    byZone[z].sort((a, b) => teamOrder.indexOf(a.team.id) - teamOrder.indexOf(b.team.id) || a.p.name.localeCompare(b.p.name, "ko"));
  }
  const count = Object.fromEntries(ROOMS.map((r) => [r.id, byZone[r.id].length])) as Record<ZoneId, number>;
  const boxes = layoutRooms(count);

  // 업무 일지: 방 이동 / 도움 요청 / 단계 완료 / 출근
  const sig = JSON.stringify([cats.map((c) => [c.p.id, c.zone, c.joined]), openHelp.map((h) => h.id), Object.values(teamInfo).map((t) => t.done)]);
  useEffect(() => {
    const nowT = Date.now();
    const zone: Record<string, ZoneId> = {};
    const done: Record<string, boolean> = {};
    for (const t of data.teams.rows) {
      zone[t.id] = teamInfo[t.id].zone;
      done[t.id] = teamInfo[t.id].done;
    }
    const help = new Set(openHelp.map((h) => h.id));
    const joined = new Set(cats.filter((c) => c.joined).map((c) => c.p.id));
    const p = prev.current;
    const events: LogEvent[] = [];
    if (p) {
      for (const t of data.teams.rows) {
        if (p.zone[t.id] && p.zone[t.id] !== zone[t.id]) events.push({ id: `${t.id}-z-${nowT}`, t: nowT, dot: "bg-sky-400", name: teamLabel(t), text: `${ROOM_BY_ID[zone[t.id]].label}(으)로 이동` });
        if (done[t.id] && !p.done[t.id]) events.push({ id: `${t.id}-d-${nowT}`, t: nowT, dot: "bg-emerald-400", name: teamLabel(t), text: `${stageName(teamInfo[t.id].stage)} 완료 ✅` });
      }
      for (const h of openHelp) {
        if (!p.help.has(h.id)) events.push({ id: `${h.id}-h`, t: nowT, dot: "bg-red-500", name: teamLabel(teamById[h.team_id]), text: `도움 요청 🙋 (${helpLabel(h.category)})` });
      }
      for (const c of cats) {
        if (c.joined && !p.joined.has(c.p.id)) events.push({ id: `${c.p.id}-j`, t: nowT, dot: "bg-amber-400", name: c.p.name, text: "출근했어요 🐾" });
      }
    }
    prev.current = { zone, help, done, joined };
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 데이터 변화를 업무 일지에 쌓는다
    if (events.length) setLog((l) => [...events.reverse(), ...l].slice(0, 50));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const joinedCount = cats.filter((c) => c.joined).length;
  const onlineCount = cats.filter((c) => c.online).length;
  const helpTeams = new Set(openHelp.map((h) => h.team_id)).size;
  const doneTeams = Object.values(teamInfo).filter((t) => t.done).length;
  const selected = cats.find((c) => c.p.id === selectedId) ?? null;

  const fmtTime = (t: number) => {
    const d = new Date(t);
    return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
  };
  const fullscreen = () => rootRef.current?.requestFullscreen?.();

  return (
    <div ref={rootRef} className="nyang-office overflow-auto rounded-2xl bg-[#11131a] p-2 text-slate-100 shadow-xl">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-[#171a24] px-4 py-2 text-xs font-bold">
        <span className="flex items-center gap-1.5 text-sm font-black text-amber-300">😺 냥냥 오피스</span>
        <span className="text-emerald-400">🟢 실시간</span>
        <span className="text-slate-300">🐾 출근 <span className="text-white">{joinedCount}</span>/{cats.length}</span>
        <span className="text-slate-300">⌨️ 활동 중 <span className="text-white">{onlineCount}</span></span>
        <span className="text-slate-300">✅ 단계 완료 팀 <span className="text-amber-300">{doneTeams}</span></span>
        <span className="text-slate-300">🙋 도움 요청 팀 <span className={helpTeams ? "text-red-400" : "text-white"}>{helpTeams}</span></span>
        <span className="ml-auto flex items-center gap-3 text-[11px] text-slate-400">
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-400" />순조</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-400" />5분 넘게 조용</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-red-500" />도움 요청</span>
          <span>💤 10분 넘게 활동 없음</span>
          <Button size="sm" variant="secondary" className="no-fullscreen h-7" onClick={fullscreen}>
            <Maximize className="h-3.5 w-3.5" /> 전체 화면
          </Button>
        </span>
      </div>

      <div className="flex flex-col gap-2 xl:flex-row">
        <div className="overflow-x-auto xl:flex-1">
          <div className="nyang-floor relative h-[620px] min-w-[900px] overflow-hidden rounded-xl" style={{ background: "#0c0e14" }}>
            {ROOMS.map((r) => (
              <RoomBox key={r.id} room={r} box={boxes[r.id]} count={count[r.id]} />
            ))}
            {cats.map((c) => {
              const list = byZone[c.zone];
              const idx = list.indexOf(c);
              const { left, top } = slotIn(boxes[c.zone], idx < 0 ? 0 : idx, list.length);
              return (
                <Cat key={c.p.id} c={c} left={left} top={top} selected={selectedId === c.p.id} onSelect={() => setSelectedId((cur) => (cur === c.p.id ? null : c.p.id))} />
              );
            })}
            {cats.length === 0 && (
              <p className="absolute inset-0 flex items-center justify-center text-sm text-slate-500">아직 고양이가 없어요. 명단을 넣으면 나타나요 🐾</p>
            )}
          </div>
        </div>

        <aside className="flex w-full shrink-0 flex-col gap-2 xl:w-72">
          <div className="rounded-xl bg-[#171a24] p-3">
            <h3 className="mb-2 text-xs font-black text-amber-300">🔎 선택한 고양이</h3>
            {!selected ? (
              <p className="text-xs text-slate-500">고양이를 눌러 보세요.</p>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <div className="rounded bg-black/30 p-1"><PixelCat pal={selected.pal} /></div>
                  <div>
                    <p className="text-sm font-black">{selected.p.name}</p>
                    <p className="text-[11px] text-slate-400">{teamLabel(selected.team)} · {!selected.joined ? "미입장" : selected.online ? "활동 중" : "자리 비움 💤"}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1 text-[11px]">
                  <div className="rounded bg-black/20 px-2 py-1"><span className="text-slate-500">현재 방</span><br /><span className="font-bold">{ROOM_BY_ID[selected.zone].label}</span></div>
                  <div className="rounded bg-black/20 px-2 py-1"><span className="text-slate-500">팀 단계</span><br /><span className="font-bold">{stageName(selected.stage)}{selected.done ? " ✅" : ""}</span></div>
                  <div className="col-span-2 rounded bg-black/20 px-2 py-1"><span className="text-slate-500">신호등</span><br /><span className="font-bold">{selected.light === "red" ? `🔴 도움 요청 (${selected.help.join(", ")})` : selected.light === "yellow" ? "🟡 5분 넘게 조용" : "🟢 순조"}</span></div>
                </div>
                <p className="rounded bg-black/20 px-2 py-1 text-[11px] italic text-slate-300">“{catSpeak(selected.zone, selected.light, selected.online, selected.joined, selected.done)}”</p>
                <Button size="sm" variant="secondary" className="no-fullscreen h-7 w-full" onClick={() => onOpenTeam(selected.team.id)}>
                  팀 상세 보기
                </Button>
              </div>
            )}
          </div>

          <div className="flex-1 rounded-xl bg-[#171a24] p-3">
            <h3 className="mb-2 text-xs font-black text-amber-300">📋 업무 일지</h3>
            {log.length === 0 ? (
              <p className="text-xs text-slate-500">이 화면을 연 뒤로 생기는 일이 여기에 쌓여요.</p>
            ) : (
              <ul className="max-h-[400px] space-y-1 overflow-y-auto pr-1 text-[11px]">
                {log.map((e) => (
                  <li key={e.id} className="flex items-start gap-1.5">
                    <span className="shrink-0 tabular text-slate-500">{fmtTime(e.t)}</span>
                    <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${e.dot}`} />
                    <span className="text-slate-200"><span className="font-bold">{e.name}</span> {e.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
