import type { Exercise, RoutineItem, SetRow, Session } from "../types";
import type { History } from "./history";

/* Last-time numbers, rising targets and level-up hints, recomputed from the logs (v1 rules). */

export interface Perf { date: string; sessionId: string; sets: SetRow[] }

/** every logged appearance of an exercise, oldest first */
export function exerciseHistory(h: History, exerciseId: string, before?: string): Perf[] {
  const out: Perf[] = [];
  for (const s of h.sessions) {
    if (before && s.date >= before) continue;
    for (const e of s.entries) {
      if (e.exerciseId !== exerciseId) continue;
      const sets = h.setsOf(s.id).filter((x) => x.entryId === e.id && (x.done || x.reps != null || x.seconds != null));
      if (sets.length) out.push({ date: s.date, sessionId: s.id, sets });
    }
  }
  return out;
}

export const setValue = (x: SetRow, unit: "reps" | "sec") => (unit === "sec" ? x.seconds : x.reps) ?? null;

export function lastTime(h: History, exerciseId: string, before?: string): Perf | null {
  const a = exerciseHistory(h, exerciseId, before);
  return a.length ? a[a.length - 1] : null;
}

/** "BW × 12", "40 × 8", "30 s" */
export function fmtSet(x: SetRow | undefined, unit: "reps" | "sec", weighted: boolean): string {
  if (!x) return "—";
  if (unit === "sec") return x.seconds != null ? `${x.seconds} s` : "—";
  const w = weighted ? (x.weight != null ? String(x.weight) : "—") : x.weight ? `+${x.weight}` : "BW";
  return `${w} × ${x.reps ?? "—"}`;
}

/* Targets: top of the range on every set in 2 sessions running (3 when a harder version exists)
   raises the range one step, about 15%. An average below the bottom twice running lowers it. */
export function adjustedTarget(h: History, item: RoutineItem, ex: Exercise, before?: string) {
  let { min, max } = item;
  const hist = exerciseHistory(h, item.exerciseId, before);
  const need = ex.harder.length ? 3 : 2;
  let topRun = 0, lowRun = 0;
  for (const p of hist) {
    const vals = p.sets.map((x) => setValue(x, ex.unit)).filter((v): v is number => v != null);
    if (!vals.length) continue;
    const enough = vals.length >= item.sets;
    if (enough && vals.slice(0, item.sets).every((v) => v >= max)) { topRun++; lowRun = 0; }
    else if (vals.reduce((a, b) => a + b, 0) / vals.length < min) { lowRun++; topRun = 0; }
    else { topRun = 0; lowRun = 0; }
    if (topRun >= need) { const step = Math.max(1, Math.round(max * 0.15)); min += step; max += step; topRun = 0; }
    if (lowRun >= 2) { const step = Math.max(1, Math.round(min * 0.15)); min = Math.max(1, min - step); max = Math.max(min, max - step); lowRun = 0; }
  }
  return { sets: item.sets, min, max, raised: max > item.max, lowered: max < item.max };
}

/** ready to move up a version: hit the top on every set in the last 2 sessions */
export function readyToLevelUp(h: History, ex: Exercise, top: number, sets: number): boolean {
  if (!ex.harder.length) return false;
  const a = exerciseHistory(h, ex.id).slice(-2);
  if (a.length < 2) return false;
  return a.every((p) => { const v = p.sets.map((x) => setValue(x, ex.unit) ?? 0); return v.length >= sets && v.slice(0, sets).every((n) => n >= top); });
}

/** the same numbers three times running, short of the top */
export function stalled(h: History, ex: Exercise, top: number): boolean {
  const a = exerciseHistory(h, ex.id).slice(-3);
  if (a.length < 3) return false;
  const sig = (p: Perf) => p.sets.map((x) => `${x.weight ?? ""}/${setValue(x, ex.unit) ?? ""}`).join(",");
  return sig(a[0]) === sig(a[1]) && sig(a[1]) === sig(a[2]) && a[2].sets.some((x) => (setValue(x, ex.unit) ?? 0) < top);
}

/* ---------- timing ---------- */
export function restSec(rest?: string): number {
  if (!rest) return 60;
  if (/pair|superset|straight into/i.test(rest)) return 0;
  const m = rest.match(/(\d+(?:\.\d+)?)\s*(?:[–-]\s*(\d+(?:\.\d+)?))?\s*(min|s)/i);
  if (!m) return 60;
  const a = +m[1], b = m[2] ? +m[2] : a, v = (a + b) / 2;
  return m[3].toLowerCase() === "min" ? v * 60 : v;
}
export function estimateMinutes(items: { item: RoutineItem; ex: Exercise }[], gym: boolean, pace = 1): number {
  let sec = gym ? 7 * 60 : 5 * 60;
  for (const { item, ex } of items) {
    const work = ex.unit === "sec" ? (item.min + item.max) / 2 : ((item.min + item.max) / 2) * (gym ? 4 : 3);
    sec += (gym ? 75 : 45) + item.sets * (work * (ex.side ? 2 : 1) + (ex.side ? 10 : 0)) + (item.sets - 1) * restSec(item.rest);
  }
  return Math.max(5, Math.round((sec * pace) / 60 / 5) * 5);
}

/** learned pace: actual minutes ÷ estimate, shrunk toward 1 (worth 3 sessions) */
export function pace(sessions: { s: Session; estimate: number }[]): number {
  const r = sessions.filter((x) => x.s.minutes && x.estimate).slice(-10).map((x) => Math.min(2.5, Math.max(0.4, (x.s.minutes || 0) / x.estimate)));
  return (3 + r.reduce((a, b) => a + b, 0)) / (3 + r.length);
}
