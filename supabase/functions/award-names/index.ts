// 시상: 팀 기록을 보고 '센스 있는 상 이름'과 상장 문구 후보를 낸다 (운영진 전용).
// 실명·학번·학교명은 보내지 않는다. 등수 이름(1등, 대상, 최우수상)은 쓰지 않는다.
import { admin, callGemini, getUser, handleOptions, json, roleOf, scrubDeep } from "../_shared/common.ts";

const SYSTEM = `너는 중학생 데이터 해커톤의 시상 이름을 짓는 도우미야.
팀마다 기록(아이디어, 데이터, 검증, 구현, 디버깅, 심사 점수)을 보고, 그 팀이 특히 잘한 점을 살린 상 이름 후보 3개를 낸다.
- 상 이름은 "~상"으로 끝나는 4~12글자. 예) "끈질긴 디버깅상", "데이터 탐정상", "동네 지킴이상", "꼼꼼한 검증상", "우수한 알고리즘상".
- 1등, 2등, 대상, 최우수상, 우수상, 장려상처럼 등수를 뜻하는 이름은 쓰지 마.
- 팀끼리 같은 이름이 나오지 않게 해. 같은 팀 후보 3개도 서로 다른 강점을 살려.
- 기록에 있는 사실만 근거로 써. 없는 숫자나 사실을 지어내지 마.
- citation은 상장 본문에 들어갈 구절이야. "위 팀은 해커톤에서" 뒤, "우수한 성과를 거두었으므로" 앞에 들어가.
  "~하여" 또는 "~하고"로 끝나는 한 구절, 60자 이내. 예) "동대문구 공공 와이파이 데이터를 꼼꼼히 검증하여 우리 동네 지도를 만들고"
  citation은 문장이 아니라 구절이라서 해요체 규칙의 예외야. 이 구절만 "~하여/~하고"로 끝낸다.
- reason은 운영진이 볼 근거 한 줄(해요체, 30자 이내).
- 사람 이름은 쓰지 마.
- 상은 칭찬이야. 비꼬거나 놀리는 이름, 기록이 없다는 걸 드러내는 이름("기록없는상", "출석체크상" 등)은 절대 쓰지 마.
  기록이 적은 팀이면 팀 이름, 아이디어, 데이터 주제, 심사 점수가 높은 영역에서 칭찬할 점을 찾아.
- 상 이름은 자연스럽게 띄어 써. 예) "꼼꼼한 검증상"`;

const clip = (s: unknown, n = 400) => (typeof s === "string" ? s.slice(0, n) : s);

Deno.serve(async (req) => {
  const pre = handleOptions(req);
  if (pre) return pre;
  const user = await getUser(req);
  if (roleOf(user) !== "admin") return json({ error: "운영진만 쓸 수 있어요." }, 403);
  const eventId = user!.app_metadata.event_id as string;
  const { team_ids } = (await req.json()) as { team_ids?: string[] };
  if (!team_ids?.length) return json({ error: "수상 팀을 먼저 체크해 주세요." }, 400);

  const db = admin();
  const ids = team_ids.slice(0, 30);
  const [teams, entries, sources, charts, ver, tasks, prompts, bugs, scores, rubric, people, schools] = await Promise.all([
    db.from("teams").select("id, code, name").eq("event_id", eventId).in("id", ids),
    db.from("entries").select("team_id, stage, field_key, current").in("team_id", ids),
    db.from("data_sources").select("team_id, title, provider").in("team_id", ids),
    db.from("charts").select("team_id, kind, caption").in("team_id", ids),
    db.from("verifications").select("team_id, matched").in("team_id", ids),
    db.from("tasks").select("team_id, title, done, ai_original").in("team_id", ids),
    db.from("prompt_logs").select("team_id, result, review_note").in("team_id", ids),
    db.from("bug_cards").select("team_id, symptom, result").in("team_id", ids),
    db.from("scores").select("team_id, points, comment").in("team_id", ids),
    db.from("rubric_items").select("id, label, \"order\"").eq("event_id", eventId).order("order"),
    db.from("participants").select("name, student_no, phone").eq("event_id", eventId),
    db.from("schools").select("name, short_name").eq("event_id", eventId),
  ]);
  const by = <T extends { team_id: string }>(rows: T[] | null, id: string) => (rows ?? []).filter((r) => r.team_id === id);

  const records = (teams.data ?? []).map((t) => {
    const ent: Record<string, Record<string, unknown>> = {};
    for (const e of by(entries.data, t.id)) if ((e.current ?? "").trim()) (ent[e.stage] ??= {})[e.field_key] = clip(e.current);
    const sc = by(scores.data, t.id);
    const rubricAvg = Object.fromEntries((rubric.data ?? []).map((r) => {
      const v = sc.map((s) => Number((s.points as Record<string, number>)?.[r.id] ?? 0));
      return [r.label, v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null];
    }));
    const tk = by(tasks.data, t.id);
    const pl = by(prompts.data, t.id);
    const vf = by(ver.data, t.id);
    return {
      code: t.code,
      team_name: t.name,
      entries: ent,
      data_sources: by(sources.data, t.id).map((s) => s.title).slice(0, 5),
      charts: by(charts.data, t.id).map((c) => c.caption).filter(Boolean).slice(0, 5),
      verifications: { count: vf.length, matched: vf.filter((v) => v.matched).length },
      tasks: { count: tk.length, done: tk.filter((x) => x.done).length, ai_edited: tk.filter((x) => x.ai_original).length, titles: tk.map((x) => x.title).slice(0, 8) },
      prompts: { count: pl.length, review_notes: pl.map((p) => p.review_note).filter(Boolean).slice(0, 5) },
      bug_cards: by(bugs.data, t.id).map((b) => ({ symptom: clip(b.symptom, 120), result: clip(b.result, 80) })).slice(0, 5),
      rubric_avg: rubricAvg,
      judge_comments: sc.map((s) => clip(s.comment, 200)).filter(Boolean),
    };
  });

  const ctx = {
    memberNames: (people.data ?? []).map((p) => p.name),
    studentNos: (people.data ?? []).flatMap((p) => [p.student_no, p.phone].filter(Boolean)),
    schoolNames: (schools.data ?? []).flatMap((s) => [s.name, s.short_name].filter(Boolean)),
  };
  const input = scrubDeep({ teams: records }, ctx);

  try {
    const r = await callGemini(
      SYSTEM,
      JSON.stringify(input, null, 2),
      `{"teams":{"<팀 code>":[{"name":"~상","citation":"~하여","reason":"근거"}]}}`,
    );
    const out = ((r.data as { teams?: Record<string, { name: string; citation: string; reason?: string }[]> }).teams ?? {});
    // 팀 code -> team id 로 바꿔 돌려준다
    const result = Object.fromEntries((teams.data ?? []).map((t) => [t.id, (out[t.code] ?? []).slice(0, 3)]));
    return json({ suggestions: result });
  } catch (e) {
    console.error(e);
    return json({ error: "AI가 잠깐 쉬는 중이에요. 상 이름을 직접 써 주세요." }, 502);
  }
});
