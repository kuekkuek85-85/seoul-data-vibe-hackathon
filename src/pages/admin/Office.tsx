import { useEffect, useRef, useState, type ReactNode } from "react";
import { Maximize } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEvent } from "@/hooks/useEvent";
import type { AdminParticipant, useAdminData } from "@/hooks/useAdminData";
import { STAGES, helpLabel, stageName } from "@/lib/stages";
import type { Team } from "@/lib/types";
import { minutesSince, teamLabel } from "@/lib/utils";

/* ──────────────────────────────────────────────────────────
   이룸 오피스 — 픽셀 2D 사무실 (장평문제해결연구소 냥냥 오피스를 해커톤에 맞게 옮김).
   학생 한 명이 동물 한 마리(종류는 학생마다 랜덤, 색은 팀마다 같음, 모두 파란 목도리).
   팀이 있는 단계의 방으로 걸어가고, 사람이 많은 방은 넓어진다.
   맵은 장평중 컴퓨터실 '이룸'처럼 밝은 회색 타일·크림색 벽·나무 벽·흰 책상.
   ────────────────────────────────────────────────────────── */

type Data = ReturnType<typeof useAdminData>;
type ZoneId = "lobby" | "idea" | "data" | "plan" | "build" | "present" | "lounge";
type Light = "green" | "yellow" | "red";
type FurnitureType = "longtable" | "round" | "screens" | "board" | "chart" | "shelf" | "arch" | "plant" | "desk" | "podium" | "sofa";

interface Room {
  id: ZoneId;
  emoji: string;
  label: string;
  tile: string; // 바닥 타일색
  wall: string; // 윗벽
  sign: string; // 방 이름표 띠 색
  row: 0 | 1;
  furniture: { type: FurnitureType; left: number; top: number }[];
}

const ROOMS: Room[] = [
  { id: "idea", emoji: "💡", label: "아이디어 회의실", tile: "#e2e5e9", wall: "#f6f1dc", sign: "#3b82f6", row: 0,
    furniture: [{ type: "board", left: 30, top: 14 }, { type: "round", left: 70, top: 40 }, { type: "plant", left: 92, top: 22 }] },
  { id: "data", emoji: "📊", label: "데이터 분석실", tile: "#dfe6e2", wall: "#f6f1dc", sign: "#10b981", row: 0,
    furniture: [{ type: "chart", left: 30, top: 14 }, { type: "desk", left: 70, top: 36 }, { type: "shelf", left: 92, top: 30 }] },
  { id: "plan", emoji: "📐", label: "설계도 작업실", tile: "#e7e3dc", wall: "#f6f1dc", sign: "#d97706", row: 0,
    furniture: [{ type: "board", left: 26, top: 14 }, { type: "longtable", left: 64, top: 38 }, { type: "plant", left: 92, top: 22 }] },
  { id: "build", emoji: "⚡", label: "개발실", tile: "#e1e2e6", wall: "#f6f1dc", sign: "#8b5cf6", row: 0,
    furniture: [{ type: "desk", left: 18, top: 34 }, { type: "longtable", left: 50, top: 38 }, { type: "desk", left: 82, top: 34 }, { type: "shelf", left: 96, top: 30 }] },
  { id: "lobby", emoji: "🚪", label: "입구 · 오전 수업", tile: "#e3e3e3", wall: "#f6f1dc", sign: "#64748b", row: 1,
    furniture: [{ type: "longtable", left: 34, top: 38 }, { type: "plant", left: 90, top: 22 }] },
  { id: "present", emoji: "🎤", label: "발표 무대", tile: "#e6e1d8", wall: "#c99a62", sign: "#ef4444", row: 1,
    furniture: [{ type: "screens", left: 50, top: 12 }, { type: "podium", left: 84, top: 34 }] },
  { id: "lounge", emoji: "🎉", label: "라운지 · 시상", tile: "#ebe6d4", wall: "#f6f1dc", sign: "#eab308", row: 1,
    furniture: [{ type: "arch", left: 46, top: 18 }, { type: "arch", left: 64, top: 18 }, { type: "sofa", left: 76, top: 38 }] },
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

/* ── 방 안 자리: 겹치지 않게 칸을 나누고, 모자라면 모두 같이 작아진다 ── */
// 동물 한 마리가 차지하는 칸(크기 1일 때, px): 그림 36×33 + 그림자 + 이름표, 서성이는 움직임 여유까지
const FOOT_W = 64;
const FOOT_H = 54;
const MAX_SCALE = 1; // CELL 그대로가 최대
const MIN_SCALE = 0.45;
const WALL_ITEMS: FurnitureType[] = ["board", "chart", "screens"];
type Area = { ax: number; ay: number; aw: number; ah: number };
function floorArea(room: Room, box: Box, W: number, H: number): Area {
  const bx = (box.x / 100) * W, by = (box.y / 100) * H, bw = (box.w / 100) * W, bh = (box.h / 100) * H;
  const wall = Math.max(22, bh * 0.2) + (room.furniture.some((f) => WALL_ITEMS.includes(f.type)) ? 16 : 4);
  return { ax: bx + 4, ay: by + wall, aw: Math.max(bw - 8, 1), ah: Math.max(bh - wall - 4, 1) };
}
/** n마리가 겹치지 않고 들어가는 가장 큰 크기 */
function bestScale(n: number, a: Area) {
  let best = 0;
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    best = Math.max(best, Math.min(a.aw / cols / FOOT_W, a.ah / rows / FOOT_H));
  }
  return best;
}
function slotsFor(n: number, a: Area, scale: number) {
  const cw = FOOT_W * scale, chh = FOOT_H * scale;
  const cols = Math.max(1, Math.min(n, Math.floor(a.aw / cw)));
  const rows = Math.ceil(n / cols);
  const stepX = a.aw / cols;
  const stepY = Math.min(a.ah / rows, chh * 1.4);
  const top0 = a.ay + (a.ah - stepY * rows) / 2 + (stepY - chh) / 2;
  return Array.from({ length: n }, (_, i) => ({ x: a.ax + stepX * ((i % cols) + 0.5), y: top0 + stepY * Math.floor(i / cols) }));
}

/* ── 팀 색 (8종) ── */
interface Palette { b: string; d: string; e: string; l: string; p: string; i: string; s: string }
const COLORS: Palette[] = [
  { b: "#f83b3b", d: "#a81414", e: "#22262e", l: "#ffd0d0", p: "#7a2130", i: "#ff9ec4", s: "#d12525" },
  { b: "#ff8a1e", d: "#c25608", e: "#22262e", l: "#ffe2bf", p: "#7a3b16", i: "#ff9ec4", s: "#e06e0d" },
  { b: "#ffcf21", d: "#c79700", e: "#22262e", l: "#fff4bf", p: "#7a5a12", i: "#ff9ec4", s: "#ecb400" },
  { b: "#3ecb63", d: "#1f8a3c", e: "#22262e", l: "#ccf3d5", p: "#1c5a2e", i: "#ff9ec4", s: "#27a74c" },
  { b: "#1fc9c9", d: "#128a8a", e: "#22262e", l: "#c3f4f4", p: "#145a5a", i: "#ff9ec4", s: "#15a8a8" },
  { b: "#b0784a", d: "#74441f", e: "#22262e", l: "#f1dcc6", p: "#4a2a12", i: "#ff9ec4", s: "#935e33" },
  { b: "#a95bf5", d: "#6c2fba", e: "#22262e", l: "#e7d4ff", p: "#3f1c7a", i: "#ff9ec4", s: "#8b47d8" },
  { b: "#ff5bb0", d: "#c2367f", e: "#22262e", l: "#ffd6ec", p: "#7a1c52", i: "#ffd0e8", s: "#ef479e" },
];

/* ── 동물 픽셀 맵 (12×10). d 테두리 b 몸 e 눈 l 밝은 부분 p 코·부리 i 귀 안 s 무늬. 다리는 따로 2프레임 ── */
interface Animal { key: string; name: string; end: string; map: string[] }
const ANIMALS: Animal[] = [
  { key: "cat", name: "고양이", end: "냥", map: [
    ".dd......dd.", ".did....did.", ".dbbdddddbbd", ".dbbsbsbsbbd", ".dbebbbbebbd",
    ".dbbbppbbbd.", "..dbbllbbd..", "...dbbbbd...", "..dbsbsbbd.d", ".dbbsbsbsbdd"] },
  { key: "dog", name: "강아지", end: "멍", map: [
    "..dddddddd..", ".dbbbbbbbbd.", "dsdbbbbbbdsd", "dsdbebbebdsd", "dsdbbbbbbdsd",
    ".ddbbppbbdd.", "..dbllllbd..", "...dbbbbd...", "..dbbbbbbd.d", ".dbbbbbbbbdd"] },
  { key: "rabbit", name: "토끼", end: "깡", map: [
    "..dd....dd..", "..did..did..", "..did..did..", ".dbbddddbbd.", "dbbbbbbbbbbd",
    "dbbebbbbebbd", "dbbbbppbbbbd", ".dbbllllbbd.", "..dbbbbbbd..", ".dbbbbbbbbdl"] },
  { key: "bear", name: "곰", end: "곰", map: [
    ".dd......dd.", "dbid....dibd", ".dbddddddbd.", "dbbbbbbbbbbd", "dbbebbbbebbd",
    "dbbbllllbbbd", ".dbblppllbd.", "..dbbbbbbd..", ".dbbbbbbbbd.", ".dbbllllbbd."] },
  { key: "fox", name: "여우", end: "캥", map: [
    "d..........d", "dd........dd", "did......did", "dbbddddddbbd", "dbebbbbbbebd",
    ".dllbbbblld.", "..dlllplld..", "...dlllld...", "..dbbbbbbddl", ".dbbbbbbbbdl"] },
  { key: "pig", name: "돼지", end: "꿀", map: [
    "............", ".dd......dd.", ".did....did.", "dbbbddddbbbd", "dbbebbbbebbd",
    "dbbblpplbbbd", ".dbbbllbbbd.", "..dbbbbbbd.s", ".dbbbbbbbbsd", ".dbbbbbbbbd."] },
  { key: "chick", name: "병아리", end: "삐약", map: [
    "....d..d....", "....dbbd....", "...dbbbbd...", "..dbebbebd..", "..dbbppbbd..",
    ".dbbbppbbbd.", "dsbbbbbbbbsd", "dsbbbbbbbbsd", ".dbbbbbbbbd.", "..dbbbbbbd.."] },
  { key: "penguin", name: "펭귄", end: "펭", map: [
    "...dddddd...", "..dbbbbbbd..", ".dbllbbllbd.", ".dbelbblebd.", ".dbllppllbd.",
    "dsbllllllbsd", "dsbllllllbsd", ".dbllllllbd.", "..dbllllbd..", "...dddddd..."] },
  { key: "frog", name: "개구리", end: "개굴", map: [
    ".ddd....ddd.", "dled....dled", "dbbbddddbbbd", "dbbbbbbbbbbd", "dbbbbbbbbbbd",
    "dbbppppppbbd", ".dbbbbbbbbd.", ".dbllllllbd.", "..dbbbbbbd..", ".ddb....bdd."] },
];

/** 목도리 자리: [행, 시작 열, 끝 열] — 모두 파란 목도리를 두른다 */
const NECK: Record<string, [number, number, number]> = {
  cat: [7, 3, 8], dog: [7, 3, 8], rabbit: [8, 2, 9], bear: [7, 2, 9], fox: [7, 3, 8],
  pig: [7, 2, 9], chick: [6, 2, 9], penguin: [5, 2, 9], frog: [6, 1, 10],
};
const SCARF = { main: "#1d4ed8", stripe: "#3b82f6", dark: "#1e3a8a" };
const CELL = 2.25; // 픽셀 한 칸 (원래 4 → 75% → 다시 75%)
function PixelAnimal({ animal, pal, online = true, cell = CELL }: { animal: Animal; pal: Palette; online?: boolean; cell?: number }) {
  const color: Record<string, string> = { d: pal.d, b: pal.b, e: pal.e, l: pal.l, p: pal.p, i: pal.i, s: pal.s };
  const rects: ReactNode[] = [];
  animal.map.forEach((rowStr, y) => {
    for (let x = 0; x < rowStr.length; x++) {
      const c = rowStr[x];
      if (c === ".") continue;
      rects.push(<rect key={`${x}-${y}`} x={x * cell} y={y * cell} width={cell} height={cell} fill={color[c] ?? pal.b} />);
    }
  });
  const w = 12 * cell;
  const h = 11 * cell;
  const fy = 10 * cell;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} shapeRendering="crispEdges" className="nyang-pixel block">
      {rects}
      {(() => {
        const [r, x0, x1] = NECK[animal.key] ?? [7, 3, 8];
        const out: ReactNode[] = [];
        for (let x = x0; x <= x1; x++) out.push(<rect key={`sf${x}`} x={x * cell} y={r * cell} width={cell} height={cell} fill={x % 2 ? SCARF.main : SCARF.stripe} />);
        out.push(<rect key="sfo" x={x0 * cell} y={r * cell} width={(x1 - x0 + 1) * cell} height={cell} fill="none" stroke={SCARF.dark} strokeWidth={cell / 4} />);
        // 늘어진 끝자락
        out.push(<rect key="sft1" x={(x1 - 1) * cell} y={(r + 1) * cell} width={cell} height={cell} fill={SCARF.main} />);
        out.push(<rect key="sft2" x={(x1 - 1) * cell} y={(r + 2) * cell} width={cell} height={cell} fill={SCARF.dark} />);
        return out;
      })()}
      <g className={online ? "nyang-legA" : ""}>
        <rect x={2 * cell} y={fy} width={2 * cell} height={cell} fill={pal.d} />
        <rect x={8 * cell} y={fy} width={2 * cell} height={cell} fill={pal.d} />
      </g>
      {online && (
        <g className="nyang-legB">
          <rect x={3 * cell} y={fy} width={2 * cell} height={cell} fill={pal.d} />
          <rect x={7 * cell} y={fy} width={2 * cell} height={cell} fill={pal.d} />
        </g>
      )}
    </svg>
  );
}

/* ── 이룸 가구 (밝은 흰 책상, 검은 의자, 나무 벽, 노란 아치) ── */
function Furniture({ type }: { type: FurnitureType }) {
  const ce = { shapeRendering: "crispEdges" as const, className: "nyang-pixel block" };
  switch (type) {
    case "longtable":
      return (
        <svg width={92} height={36} viewBox="0 0 46 18" {...ce}>
          {[6, 16, 26, 36].map((x) => <rect key={x} x={x} y="1" width="5" height="4" fill="#2b2d33" />)}
          <rect x="1" y="5" width="44" height="7" fill="#ffffff" stroke="#b8bcc4" />
          <rect x="3" y="7" width="8" height="1" fill="#d7dbe2" />
          <rect x="3" y="12" width="2" height="5" fill="#c9ccd2" />
          <rect x="41" y="12" width="2" height="5" fill="#c9ccd2" />
          {[6, 16, 26, 36].map((x) => <rect key={`b${x}`} x={x} y="13" width="5" height="4" fill="#f4f4f2" stroke="#b8bcc4" />)}
        </svg>
      );
    case "round":
      return (
        <svg width={52} height={40} viewBox="0 0 26 20" {...ce}>
          <rect x="3" y="2" width="5" height="5" fill="#2b2d33" />
          <rect x="18" y="2" width="5" height="5" fill="#2b2d33" />
          <rect x="4" y="6" width="18" height="7" rx="3" fill="#ffffff" stroke="#b8bcc4" />
          <rect x="12" y="13" width="2" height="4" fill="#c9ccd2" />
          <rect x="3" y="14" width="5" height="5" fill="#2b2d33" />
          <rect x="18" y="14" width="5" height="5" fill="#2b2d33" />
        </svg>
      );
    case "desk":
      return (
        <svg width={46} height={36} viewBox="0 0 23 18" {...ce}>
          <rect x="6" y="1" width="11" height="7" fill="#1f2228" />
          <rect x="7" y="2" width="9" height="5" fill="#7cc4e8" />
          <rect x="10" y="8" width="3" height="2" fill="#9aa0a8" />
          <rect x="1" y="10" width="21" height="3" fill="#ffffff" stroke="#b8bcc4" />
          <rect x="2" y="13" width="2" height="4" fill="#c9ccd2" />
          <rect x="19" y="13" width="2" height="4" fill="#c9ccd2" />
          <rect x="8" y="14" width="7" height="4" fill="#2b2d33" />
        </svg>
      );
    case "screens":
      return (
        <svg width={132} height={36} viewBox="0 0 66 18" {...ce}>
          <rect x="0" y="0" width="66" height="18" fill="#c08a52" />
          {[2, 24, 46].map((x, i) => (
            <g key={x}>
              <rect x={x} y="2" width="18" height="11" fill="#17191e" />
              <rect x={x + 1} y="3" width="16" height="9" fill={i === 1 ? "#2c3340" : "#20242b"} />
            </g>
          ))}
          <rect x="29" y="14" width="8" height="2" fill="#17191e" />
        </svg>
      );
    case "board":
      return (
        <svg width={44} height={30} viewBox="0 0 22 15" {...ce}>
          <rect x="1" y="1" width="20" height="11" fill="#ffffff" stroke="#9aa0a8" />
          <rect x="3" y="3" width="9" height="1" fill="#3b82f6" />
          <rect x="3" y="5" width="13" height="1" fill="#ef4444" />
          <rect x="3" y="7" width="7" height="1" fill="#10b981" />
          <rect x="3" y="9" width="11" height="1" fill="#eab308" />
          <rect x="10" y="12" width="2" height="3" fill="#9aa0a8" />
        </svg>
      );
    case "chart":
      return (
        <svg width={44} height={30} viewBox="0 0 22 15" {...ce}>
          <rect x="1" y="1" width="20" height="11" fill="#ffffff" stroke="#9aa0a8" />
          <rect x="4" y="7" width="2" height="4" fill="#3b82f6" />
          <rect x="8" y="4" width="2" height="7" fill="#10b981" />
          <rect x="12" y="6" width="2" height="5" fill="#eab308" />
          <rect x="16" y="3" width="2" height="8" fill="#ef4444" />
          <rect x="10" y="12" width="2" height="3" fill="#9aa0a8" />
        </svg>
      );
    case "shelf":
      return (
        <svg width={26} height={52} viewBox="0 0 13 26" {...ce}>
          <rect x="0" y="0" width="13" height="26" fill="#c99a62" />
          {[1, 7, 13, 19].map((y) => <rect key={y} x="1" y={y} width="11" height="5" fill="#e6c79c" />)}
          <rect x="3" y="8" width="2" height="4" fill="#3b82f6" />
          <rect x="7" y="20" width="3" height="4" fill="#ef4444" />
        </svg>
      );
    case "arch":
      return (
        <svg width={36} height={52} viewBox="0 0 18 26" {...ce}>
          <rect x="0" y="0" width="18" height="26" fill="#f6f1dc" />
          <rect x="3" y="6" width="12" height="20" fill="#f5c518" />
          <rect x="5" y="3" width="8" height="3" fill="#f5c518" />
          <rect x="4" y="4" width="10" height="2" fill="#f5c518" />
        </svg>
      );
    case "podium":
      return (
        <svg width={24} height={36} viewBox="0 0 12 18" {...ce}>
          <rect x="1" y="1" width="10" height="3" fill="#f4f4f2" stroke="#9aa0a8" />
          <rect x="3" y="4" width="6" height="13" fill="#ffffff" stroke="#9aa0a8" />
        </svg>
      );
    case "sofa":
      return (
        <svg width={48} height={30} viewBox="0 0 24 15" {...ce}>
          <rect x="1" y="4" width="22" height="9" rx="2" fill="#f5c518" stroke="#c99a10" />
          <rect x="2" y="2" width="4" height="9" rx="1" fill="#e8b800" />
          <rect x="18" y="2" width="4" height="9" rx="1" fill="#e8b800" />
          <rect x="7" y="6" width="4" height="4" fill="#ffe27a" />
          <rect x="13" y="6" width="4" height="4" fill="#ffe27a" />
        </svg>
      );
    case "plant":
      return (
        <svg width={22} height={32} viewBox="0 0 11 16" {...ce}>
          <rect x="2" y="1" width="7" height="3" fill="#4fae5a" />
          <rect x="1" y="3" width="9" height="4" fill="#5bc267" />
          <rect x="3" y="6" width="5" height="3" fill="#3f9e4c" />
          <rect x="3" y="9" width="5" height="5" fill="#ffffff" stroke="#9aa0a8" />
        </svg>
      );
  }
}

/* ── 상태 → 말풍선 (동물마다 말끝이 다르다) ── */
function speak(zone: ZoneId, light: Light, online: boolean, joined: boolean, done: boolean, end: string): string {
  if (!joined) return `아직 출근 전이다${end} 💤`;
  if (!online) return "쿨쿨... 💤";
  if (light === "red") return `막혔다${end}... 도와줘🙋`;
  if (zone === "lounge") return `다 했다${end}! 🎉`;
  if (done) return `이 단계 끝냈다${end}! ✅`;
  if (light === "yellow") return `흠... 고민된다${end}🤔`;
  switch (zone) {
    case "lobby": return `오전 수업 듣는 중이다${end}`;
    case "idea": return `아이디어 짜는 중이다${end}💡`;
    case "data": return `데이터 뜯어보는 중이다${end}📊`;
    case "plan": return `설계도 그리는 중이다${end}📐`;
    case "build": return `바이브 코딩 중이다${end}⚡`;
    case "present": return `발표 준비한다${end}🎤`;
  }
}

const DOT: Record<Light, string> = { green: "bg-emerald-500", yellow: "bg-amber-400", red: "bg-red-500" };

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
  animal: Animal;
  help: string[];
};

function Critter({ c, x, y, scale, selected, lead, onSelect }: { c: CatInfo; x: number; y: number; scale: number; selected: boolean; lead: boolean; onSelect: () => void }) {
  const hv = hashNum(c.p.id);
  const roamDur = 5.5 + (hv % 40) / 10;
  const roamDelay = -(hv % 70) / 10;
  // 말풍선끼리 겹치지 않게: 도움 요청·완료 말풍선은 팀에서 한 마리(lead)만, 누른 동물은 항상
  const showBubble = c.online && (selected || (lead && (c.light === "red" || c.zone === "lounge")));
  return (
    <button
      type="button"
      onClick={onSelect}
      className="absolute flex cursor-pointer flex-col items-center border-0 bg-transparent p-0"
      style={{
        left: x,
        top: y,
        zIndex: showBubble ? 1000 : Math.round(y) + 10,
        transform: `translateX(-50%) scale(${scale})`,
        transformOrigin: "top center",
        transition: "left 1.7s cubic-bezier(.45,0,.2,1), top 1.7s cubic-bezier(.45,0,.2,1), transform 1s",
      }}
      title={`${teamLabel(c.team)} · ${c.p.name} (${c.animal.name})`}
    >
      <div className={c.online ? "nyang-roam" : ""} style={c.online ? { animationDuration: `${roamDur}s`, animationDelay: `${roamDelay}s` } : undefined}>
        <div className="relative flex flex-col items-center">
          {showBubble && (
            <div className="absolute bottom-full left-1/2 mb-0.5 -translate-x-1/2 whitespace-nowrap rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-800 shadow-md">
              {speak(c.zone, c.light, c.online, c.joined, c.done, c.animal.end)}
            </div>
          )}
          <div className={`relative ${c.online ? "nyang-idle" : ""} ${c.light === "red" && c.online ? "nyang-alert" : ""} ${selected ? "rounded-full ring-2 ring-amber-400" : ""}`}>
            <div className={c.online ? "" : "opacity-40 grayscale"}>
              <PixelAnimal animal={c.animal} pal={c.pal} online={c.online} />
            </div>
            {c.done && c.online && c.zone !== "lounge" && <span className="absolute -right-1.5 -top-1.5 text-[9px]">✅</span>}
            {!c.online && <span className="absolute -right-1.5 -top-1.5 text-[9px]">💤</span>}
          </div>
          <div className="h-1 w-5 -translate-y-0.5 rounded-[50%] bg-black/20 blur-[1px]" />
          <div className="mt-0.5 flex max-w-[60px] items-center gap-1 rounded border border-slate-200 bg-white/95 px-1 py-px text-[10px] font-bold text-slate-800 shadow-sm">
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
      className="absolute overflow-hidden rounded-md border-2 border-[#d8d2c0] shadow-sm"
      style={{ left: `${box.x}%`, top: `${box.y}%`, width: `${box.w}%`, height: `${box.h}%`, transition: "all 1.2s cubic-bezier(.45,0,.2,1)" }}
    >
      {/* 바닥: 큰 회색 대리석 타일 */}
      <div
        className="absolute inset-0"
        style={{
          backgroundColor: room.tile,
          backgroundImage: "linear-gradient(#c9ccd1 1px, transparent 1px), linear-gradient(90deg, #c9ccd1 1px, transparent 1px)",
          backgroundSize: "44px 44px",
        }}
      />
      {/* 윗벽: 크림색 벽(발표 무대는 나무 벽) + 천장 LED 줄 */}
      <div className="absolute inset-x-0 top-0 h-[20%] min-h-[22px]" style={{ background: room.wall }}>
        <div className="absolute inset-x-3 top-1 h-[3px] rounded-full bg-white shadow-[0_0_6px_2px_rgba(255,255,255,0.9)]" />
        {room.id !== "present" && room.id !== "lounge" && (
          <div className="absolute bottom-1 left-1/2 flex -translate-x-1/2 gap-1">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-3 w-6 rounded-[2px] border border-[#b9b4a6] bg-[#cfe3f3]" />
            ))}
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-[#d9b98a]" />
      </div>
      {room.furniture.filter((f) => count === 0 || WALL_ITEMS.includes(f.type)).map((f, i) => (
        <div key={i} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${f.left}%`, top: `${f.top}%` }}>
          <Furniture type={f.type} />
        </div>
      ))}
      <div className="absolute left-1 top-1 z-[1] flex items-center gap-1 rounded border border-slate-200 bg-white/95 px-1.5 py-0.5 text-[11px] font-black text-slate-800 shadow-sm" title={room.label} style={{ borderLeft: `4px solid ${room.sign}` }}>
        <span>{room.emoji}</span>
        {box.w >= 14 && <span className="whitespace-nowrap">{room.label}</span>}
        <span className="ml-0.5 rounded bg-slate-100 px-1 text-[10px] text-slate-600">{count}</span>
      </div>
    </div>
  );
}

interface LogEvent { id: string; t: number; dot: string; name: string; text: string }

/** 운영진 대시보드 '이룸 오피스' 탭 */
export function Office({ data, onOpenTeam }: { data: Data; onOpenTeam: (id: string) => void }) {
  const { event } = useEvent();
  const [, setTick] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [log, setLog] = useState<LogEvent[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);
  const floorRef = useRef<HTMLDivElement>(null);
  const [floorSize, setFloorSize] = useState({ w: 1000, h: 620 });
  useEffect(() => {
    const el = floorRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFloorSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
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
    teamInfo[t.id] = { zone: ROOM_OF_STAGE[stage] ?? "lobby", stage, done, light, help, pal: COLORS[i % COLORS.length] };
  });

  const cats: CatInfo[] = data.participants.rows
    .filter((p) => p.team_id && teamById[p.team_id])
    .map((p) => {
      const team = teamById[p.team_id!];
      const ti = teamInfo[team.id];
      const joined = !!p.auth_uid;
      const online = joined && (minutesSince(p.last_active_at) < 10 || minutesSince(team.last_activity_at) < 10);
      // 동물은 학생마다 랜덤(한 번 정해지면 그대로)
      const animal = ANIMALS[hashNum(`animal:${p.id}`) % ANIMALS.length];
      return { p, team, zone: joined ? ti.zone : "lobby", stage: ti.stage, done: ti.done, light: ti.light, joined, online, pal: ti.pal, animal, help: ti.help };
    });

  const byZone: Record<ZoneId, CatInfo[]> = { lobby: [], idea: [], data: [], plan: [], build: [], present: [], lounge: [] };
  for (const c of cats) byZone[c.zone].push(c);
  for (const z of Object.keys(byZone) as ZoneId[]) {
    // 같은 팀끼리 붙어 앉게: 팀 순서 → 이름
    byZone[z].sort((a, b) => teamOrder.indexOf(a.team.id) - teamOrder.indexOf(b.team.id) || a.p.name.localeCompare(b.p.name, "ko"));
  }
  const count = Object.fromEntries(ROOMS.map((r) => [r.id, byZone[r.id].length])) as Record<ZoneId, number>;
  const boxes = layoutRooms(count);
  const areas = Object.fromEntries(ROOMS.map((r) => [r.id, floorArea(r, boxes[r.id], floorSize.w, floorSize.h)])) as Record<ZoneId, Area>;
  // 모든 방에서 겹치지 않는 크기 중 가장 작은 것으로 통일 (최대 75%)
  const scale = Math.max(
    MIN_SCALE,
    Math.min(MAX_SCALE, ...ROOMS.filter((r) => count[r.id] > 0).map((r) => bestScale(count[r.id], areas[r.id]))),
  );
  const slots = Object.fromEntries(ROOMS.map((r) => [r.id, slotsFor(count[r.id], areas[r.id], scale)])) as Record<ZoneId, { x: number; y: number }[]>;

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
        if (p.zone[t.id] && p.zone[t.id] !== zone[t.id]) events.push({ id: `${t.id}-z-${nowT}`, t: nowT, dot: "bg-sky-500", name: teamLabel(t), text: `${ROOM_BY_ID[zone[t.id]].label}(으)로 이동` });
        if (done[t.id] && !p.done[t.id]) events.push({ id: `${t.id}-d-${nowT}`, t: nowT, dot: "bg-emerald-500", name: teamLabel(t), text: `${stageName(teamInfo[t.id].stage)} 완료 ✅` });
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
    <div ref={rootRef} className="nyang-office overflow-auto rounded-2xl border border-[#e2dccb] bg-[#f6f3ea] p-2 text-slate-800 shadow-sm">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-[#e2dccb] bg-white px-4 py-2 text-xs font-bold">
        <span className="flex items-center gap-1.5 text-sm font-black text-amber-600">🐾 이룸 오피스</span>
        <span className="text-emerald-600">● 실시간</span>
        <span className="text-slate-500">출근 <span className="text-slate-900">{joinedCount}</span>/{cats.length}</span>
        <span className="text-slate-500">활동 중 <span className="text-slate-900">{onlineCount}</span></span>
        <span className="text-slate-500">단계 완료 팀 <span className="text-emerald-600">{doneTeams}</span></span>
        <span className="text-slate-500">도움 요청 팀 <span className={helpTeams ? "text-red-600" : "text-slate-900"}>{helpTeams}</span></span>
        <span className="ml-auto flex items-center gap-3 text-[11px] text-slate-500">
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" />순조</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-400" />5분 넘게 조용</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-red-500" />도움 요청</span>
          <span>💤 10분 넘게 활동 없음</span>
          <Button size="sm" variant="outline" className="no-fullscreen h-7" onClick={fullscreen}>
            <Maximize className="h-3.5 w-3.5" /> 전체 화면
          </Button>
        </span>
      </div>

      <div className="flex flex-col gap-2 xl:flex-row">
        <div className="overflow-x-auto xl:flex-1">
          <div ref={floorRef} className="nyang-floor relative h-[620px] min-w-[900px] overflow-hidden rounded-xl bg-[#ebe6d6]">
            {ROOMS.map((r) => (
              <RoomBox key={r.id} room={r} box={boxes[r.id]} count={count[r.id]} />
            ))}
            {cats.map((c) => {
              const list = byZone[c.zone];
              const idx = list.indexOf(c);
              const at = slots[c.zone][idx < 0 ? 0 : idx];
              const lead = list.find((x) => x.team.id === c.team.id && x.online) === c;
              return (
                <Critter key={c.p.id} c={c} x={at.x} y={at.y} scale={scale} lead={lead} selected={selectedId === c.p.id} onSelect={() => setSelectedId((cur) => (cur === c.p.id ? null : c.p.id))} />
              );
            })}
            {cats.length === 0 && (
              <p className="absolute inset-0 flex items-center justify-center text-sm text-slate-500">아직 아무도 없어요. 명단을 넣으면 동물들이 나타나요 🐾</p>
            )}
          </div>
        </div>

        <aside className="flex w-full shrink-0 flex-col gap-2 xl:w-72">
          <div className="rounded-xl border border-[#e2dccb] bg-white p-3">
            <h3 className="mb-2 text-xs font-black text-amber-600">🔎 선택한 친구</h3>
            {!selected ? (
              <p className="text-xs text-slate-500">동물을 눌러 보세요.</p>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <div className="rounded bg-[#f6f3ea] p-1"><PixelAnimal animal={selected.animal} pal={selected.pal} cell={4} /></div>
                  <div>
                    <p className="text-sm font-black">{selected.p.name} <span className="text-xs font-bold text-slate-400">{selected.animal.name}</span></p>
                    <p className="text-[11px] text-slate-500">{teamLabel(selected.team)} · {!selected.joined ? "미입장" : selected.online ? "활동 중" : "자리 비움 💤"}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1 text-[11px]">
                  <div className="rounded bg-slate-50 px-2 py-1"><span className="text-slate-400">현재 방</span><br /><span className="font-bold">{ROOM_BY_ID[selected.zone].label}</span></div>
                  <div className="rounded bg-slate-50 px-2 py-1"><span className="text-slate-400">팀 단계</span><br /><span className="font-bold">{stageName(selected.stage)}{selected.done ? " ✅" : ""}</span></div>
                  <div className="col-span-2 rounded bg-slate-50 px-2 py-1"><span className="text-slate-400">신호등</span><br /><span className="font-bold">{selected.light === "red" ? `🔴 도움 요청 (${selected.help.join(", ")})` : selected.light === "yellow" ? "🟡 5분 넘게 조용" : "🟢 순조"}</span></div>
                </div>
                <p className="rounded bg-slate-50 px-2 py-1 text-[11px] italic text-slate-600">“{speak(selected.zone, selected.light, selected.online, selected.joined, selected.done, selected.animal.end)}”</p>
                <Button size="sm" variant="outline" className="no-fullscreen h-7 w-full" onClick={() => onOpenTeam(selected.team.id)}>
                  팀 상세 보기
                </Button>
              </div>
            )}
          </div>

          <div className="flex-1 rounded-xl border border-[#e2dccb] bg-white p-3">
            <h3 className="mb-2 text-xs font-black text-amber-600">📋 업무 일지</h3>
            {log.length === 0 ? (
              <p className="text-xs text-slate-500">이 화면을 연 뒤로 생기는 일이 여기에 쌓여요.</p>
            ) : (
              <ul className="max-h-[400px] space-y-1 overflow-y-auto pr-1 text-[11px]">
                {log.map((e) => (
                  <li key={e.id} className="flex items-start gap-1.5">
                    <span className="shrink-0 tabular text-slate-400">{fmtTime(e.t)}</span>
                    <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${e.dot}`} />
                    <span className="text-slate-700"><span className="font-bold">{e.name}</span> {e.text}</span>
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
