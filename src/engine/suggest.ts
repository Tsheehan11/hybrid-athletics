import type { Group, Kind, Load, Profile, ProfileSport, Routine, SportId } from "../types";
import { SPORTS, SPORT_TEMPLATES, GROUP_LABEL } from "../data/library";
import { addDays } from "./dates";
import { type History, dayLoad, fatigue, daysSince, didSport, workedOut, overlap } from "./history";

/* The daily engine, ported from v1 ("flow" mode: no fixed weekdays, it reads the last 7 days and
   how often each sport usually happens). Lower score wins. */

export interface Pick { routine: Routine; score: number; daysSince: number | null; reason: string }
export type Verdict = "good" | "easy" | "no";
export interface SportCall { id: SportId; verdict: Verdict; title: string; reason: string }
export interface Suggestion {
  home: Pick | null;
  gym: Pick | null;
  ranked: { id: string; score: number }[];
  sports: SportCall[];
  tired: boolean;
  behind: boolean;
  note: string | null;
}

const KIND_BASE: Record<Kind, number> = { strength: 0, skill: 1, conditioning: 1, light: 4, recovery: 6 };

/** learned preference per routine, -1..1: +1 when the suggestion was taken, -1/+1 on a swap */
export function preferences(h: History): Record<string, number> {
  const sum: Record<string, number> = {}, n: Record<string, number> = {};
  const bump = (id: string, v: number) => { sum[id] = (sum[id] || 0) + v; n[id] = (n[id] || 0) + 1; };
  for (const s of h.sessions) {
    if (!s.suggested || !s.routineId) continue;
    if (s.suggested === s.routineId) bump(s.routineId, 1);
    else { bump(s.suggested, -1); bump(s.routineId, 1); }
  }
  const out: Record<string, number> = {};
  for (const id in sum) out[id] = Math.max(-1, Math.min(1, sum[id] / (n[id] + 2)));
  return out;
}

export function sportGap(h: History, s: ProfileSport, today: string) {
  const dates: number[] = [];
  for (let i = 1; i <= 60; i++) if (didSport(h, addDays(today, -i), s.id)) dates.push(i);
  const gaps: number[] = [];
  for (let j = 1; j < dates.length; j++) gaps.push(dates[j] - dates[j - 1]);
  const base = 7 / (s.per || 2), w = Math.min(1, gaps.length / 4);
  const lg = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : base;
  return { g: Math.max(1, (1 - w) * base + w * lg), n: gaps.length };
}
function sportLikely(h: History, s: ProfileSport, d: string) {
  const ds = daysSince(h, d, (k) => didSport(h, k, s.id));
  return ds != null && ds >= sportGap(h, s, d).g - 0.5;
}

function sportPriority(h: History, r: Routine, d: string, P: Profile, all: Routine[]) {
  let sid: SportId | null = null, mode: "for" | "around" | null = null;
  for (const s of P.sports) {
    if (r.sport === s.id && s.focus === "for") { sid = s.id; mode = "for"; }
    else if (!mode && r.templateId && (SPORT_TEMPLATES[s.id]?.around || []).includes(r.templateId)) { sid = s.id; mode = "around"; }
  }
  if (!mode || !sid) return { bonus: 0, why: "" };
  const target = mode === "for" ? 2 : 1;
  const forSport = new Set(all.filter((x) => x.sport === sid).map((x) => x.id));
  let n = 0;
  for (let k = addDays(d, -7); k < d; k = addDays(k, 1))
    for (const s of h.sessionsOn(k)) if (s.routineId === r.id || (mode === "for" && s.routineId && forSport.has(s.routineId))) n++;
  if (n >= target) return { bonus: 0, why: "" };
  const nm = SPORTS[sid].name.split(" /")[0].toLowerCase();
  return mode === "for"
    ? { bonus: (3 * (target - n)) / target, why: `Built for ${nm} (${n} of ${target} this week).` }
    : { bonus: 2, why: `Covers what ${nm} doesn't train. Not done yet this week.` };
}

const topGroup = (L: Load) => { let g: Group | null = null, v = 1.5; for (const k in L) if ((L[k as Group] || 0) >= v) { v = L[k as Group] || 0; g = k as Group; } return g; };
const lower = (g: Group) => GROUP_LABEL[g].toLowerCase();

export function suggest(h: History, routines: Routine[], P: Profile, d: string): Suggestion {
  const live = routines.filter((r) => !r.deleted && !r.archived);
  const y = dayLoad(h, addDays(d, -1));
  const F = fatigue(h, d);
  let hardStreak = 0, actStreak = 0;
  for (let i = 1; i <= 14; i++) { if (dayLoad(h, addDays(d, -i)).hard) hardStreak++; else break; }
  for (let i = 1; i <= 14; i++) { if (dayLoad(h, addDays(d, -i)).active) actStreak++; else break; }
  let wdone = 0;
  for (let k = addDays(d, -7); k < d; k = addDays(k, 1)) if (workedOut(h, k)) wdone++;
  const freq = P.perWeek || 0, weekFull = freq > 0 && wdone >= freq;
  const recent = h.sessions.some((s) => s.date >= addDays(d, -30) && s.date < d) || h.sportSessions.some((s) => s.date >= addDays(d, -30) && s.date < d);
  const behind = recent && freq > 0 && hardStreak < 3 && wdone <= freq - 2 && !workedOut(h, addDays(d, -1));
  const tired = (!behind && (hardStreak >= 3 || actStreak >= 6)) || weekFull;

  // sports likely tomorrow count against routines that tire the same muscles
  const d1 = addDays(d, 1), tomL: Load = {};
  let tomG: Group | null = null;
  for (const s of P.sports) {
    if (!SPORTS[s.id] || !sportLikely(h, s, d1)) continue;
    const f = s.focus === "for" ? 0.4 : 0.8;
    for (const g in SPORTS[s.id].load) { const k = g as Group; tomL[k] = (tomL[k] || 0) + (SPORTS[s.id].load[k] || 0) * f; }
  }
  { let v = 0; for (const g in tomL) if ((tomL[g as Group] || 0) > v) { v = tomL[g as Group] || 0; tomG = g as Group; } }

  const yIds = new Set(h.sessionsOn(addDays(d, -1)).map((s) => s.routineId));
  const pref = preferences(h);

  const score = (r: Routine, gymMul: number) => {
    let cost = overlap(r.load, tomL) / gymMul;
    for (const g in r.load) cost += (F[g as Group] || 0) * (r.load[g as Group] || 0);
    const ds = daysSince(h, d, (k) => h.sessionsOn(k).some((s) => s.routineId === r.id));
    const rec = ds == null ? 8 : Math.min(ds, 8);
    let base = KIND_BASE[r.kind] ?? 0;
    if (tired) { if (r.kind === "recovery") base -= 9; else if (r.kind === "light") base -= 4; else if (r.kind === "strength" || r.kind === "conditioning") base += 3; }
    else if (behind && r.kind === "recovery") base += 4;
    const sp = sportPriority(h, r, d, P, live);
    const total = cost * gymMul - rec + base + (yIds.has(r.id) ? 10 : 0) - 1.5 * (pref[r.id] || 0) - (tired ? 0 : sp.bonus);
    return { r, ds, sp, total };
  };
  const why = (b: ReturnType<typeof score>, pool: Routine[], label: string) => {
    const parts: string[] = [];
    const top = topGroup(y.L), ys = h.sportsOn(addDays(d, -1))[0]?.sport;
    if (ys && top && !((b.r.load[top] || 0) >= 2)) parts.push(`After ${SPORTS[ys].name.split(" /")[0].toLowerCase()} yesterday, this skips your ${lower(top)}.`);
    else if (top && !((b.r.load[top] || 0) >= 2)) parts.push(`Yesterday worked your ${lower(top)}, so this trains something else.`);
    if (tomG && overlap(b.r.load, tomL) < 1 && pool.some((t) => overlap(t.load, tomL) >= 2)) parts.push(`Keeps your ${lower(tomG)} fresh for tomorrow.`);
    if (b.sp.bonus > 0) parts.unshift(b.sp.why);
    if (b.ds == null) parts.push("You haven't done this one yet.");
    else if (b.ds >= 3) parts.push(`Last done ${b.ds} days ago.`);
    return parts.length ? parts.join(" ") : label;
  };

  const homePool = live.filter((r) => !r.gym);
  const ranked = homePool.map((r) => score(r, 1)).sort((a, b) => a.total - b.total);
  const best = ranked[0];
  let home: Pick | null = null;
  if (best) {
    let reason: string;
    if (tired && best.r.kind !== "strength")
      reason = weekFull ? `${wdone} workouts in the last 7 days, which meets your target. Mobility keeps you fresh.`
        : hardStreak >= 3 ? `${hardStreak} hard days in a row. Go easy today.` : `${actStreak} active days in a row. Go easy today.`;
    else reason = why(best, homePool, "Next up in your rotation.");
    home = { routine: best.r, score: best.total, daysSince: best.ds, reason };
  }
  let gym: Pick | null = null;
  if (P.where !== "home") {
    const gPool = live.filter((r) => r.gym);
    const g = gPool.map((r) => score(r, 1.5)).sort((a, b) => a.total - b.total)[0];
    if (g) gym = { routine: g.r, score: g.total, daysSince: g.ds, reason: (tired ? "You've had a run of hard days, so only go if you feel fresh. " : "") + why(g, gPool, "Next up in your gym rotation.") };
  }
  const note = behind ? `Only ${wdone} workout${wdone === 1 ? "" : "s"} in the last 7 days, under your usual ${freq}. Good day to get one in.`
    : actStreak >= 6 ? `${actStreak} active days in a row. Consider a rest or mobility day.` : null;
  return {
    home, gym, tired, behind, note,
    ranked: ranked.map((x) => ({ id: x.r.id, score: x.total })),
    sports: P.sports.filter((s) => SPORTS[s.id]).map((s) => sportAdvice(h, s, d)),
  };
}

/* Is today a good day for this sport? Hard rules first; they are never learned or loosened. */
export function sportAdvice(h: History, s: ProfileSport, d: string): SportCall {
  const def = SPORTS[s.id], nm = def.name.split(" /")[0], low = nm.toLowerCase();
  const y = dayLoad(h, addDays(d, -1));
  const ds = daysSince(h, d, (k) => didSport(h, k, s.id));
  let cnt = 0;
  for (let k = addDays(d, -7); k < d; k = addDays(k, 1)) if (didSport(h, k, s.id)) cnt++;
  let ov = 0, og: Group | null = null, ogv = 0;
  for (const g in def.load) { const v = (y.L[g as Group] || 0) * (def.load[g as Group] || 0); ov += v; if (v > ogv) { ogv = v; og = g as Group; } }
  const easy = "Keep it easy", no = "Skip today", good = "Good day";
  // finger safety: no climbing the day after a climb unless experienced, and then only easy
  if (ds === 1 && s.id === "climb")
    return (s.lvl || 0) >= 2
      ? { id: s.id, verdict: "easy", title: easy, reason: "You climbed yesterday. Keep it short and go easy on the fingers." }
      : { id: s.id, verdict: "no", title: no, reason: "You climbed yesterday. Give your fingers a day off." };
  if (ds === 1 && def.hard) return { id: s.id, verdict: "no", title: no, reason: `You did ${low} yesterday. Back-to-back hard sessions add up, so give it a day.` };
  if (ds === 1) return { id: s.id, verdict: "easy", title: easy, reason: s.id === "run" ? "You ran yesterday. A day off between runs helps your shins." : `You did ${low} yesterday, so keep this one easy.` };
  const G = sportGap(h, s, d), likely = sportLikely(h, s, d), lim = Math.max(2, Math.round(7 / G.g)) + 1;
  if (cnt >= lim && !likely) return { id: s.id, verdict: "easy", title: easy, reason: `${cnt} ${low} sessions in the last 7 days. Extra is fine if it's easy.` };
  if (s.id === "climb" && h.sessionsOn(addDays(d, -1)).some((x) => x.where === "gym")) return { id: s.id, verdict: "easy", title: "If you feel fresh", reason: "You lifted yesterday, so keep it to easier problems." };
  if (ov >= 3 && og) return { id: s.id, verdict: "easy", title: easy, reason: `Yesterday worked your ${lower(og)}, so keep it lighter.` };
  const gt = G.g < 1.5 ? "day" : `${Math.round(G.g)} days`;
  return {
    id: s.id, verdict: "good", title: good,
    reason: ds == null ? "Nothing logged recently." : likely ? `Due: you ${G.n >= 4 ? "usually go" : "planned to go"} about every ${gt}, and it's been ${ds} days.` : `Last session was ${ds} days ago.`,
  };
}
