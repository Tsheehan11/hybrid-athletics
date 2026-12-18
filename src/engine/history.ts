import type { Effort, Group, Load, Session, SetRow, SportId, SportSession } from "../types";
import { SPORTS } from "../data/library";
import { addDays } from "./dates";

/* A read-only index over everything logged, built once per change and handed to the engine.
   The engine never touches the database, so it is easy to test. */
export interface History {
  sessionsOn(date: string): Session[]; // finished or with at least one logged set
  sportsOn(date: string): SportSession[];
  setsOf(sessionId: string): SetRow[];
  /** every completed session, oldest first */
  sessions: Session[];
  sportSessions: SportSession[];
}

export function hasWork(s: Session, sets: SetRow[]) {
  return !!s.endedAt || sets.some((x) => x.done || x.reps != null || x.seconds != null);
}

export function buildHistory(sessions: Session[], sets: SetRow[], sports: SportSession[]): History {
  const setsBy = new Map<string, SetRow[]>();
  for (const s of sets) if (!s.deleted) { const a = setsBy.get(s.sessionId) || []; a.push(s); setsBy.set(s.sessionId, a); }
  for (const a of setsBy.values()) a.sort((x, y) => x.idx - y.idx);
  const live = sessions.filter((s) => !s.deleted && hasWork(s, setsBy.get(s.id) || [])).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.startedAt || 0) - (b.startedAt || 0)));
  const byDate = new Map<string, Session[]>();
  for (const s of live) { const a = byDate.get(s.date) || []; a.push(s); byDate.set(s.date, a); }
  const sp = sports.filter((s) => !s.deleted).sort((a, b) => (a.date < b.date ? -1 : 1));
  const spBy = new Map<string, SportSession[]>();
  for (const s of sp) { const a = spBy.get(s.date) || []; a.push(s); spBy.set(s.date, a); }
  return {
    sessionsOn: (d) => byDate.get(d) || [],
    sportsOn: (d) => spBy.get(d) || [],
    setsOf: (id) => setsBy.get(id) || [],
    sessions: live,
    sportSessions: sp,
  };
}

export const effortFactor = (e?: Effort) => (e === "easy" ? 0.6 : e === "hard" ? 1.3 : 1);

export interface DayLoad { L: Load; hard: boolean; active: boolean }

/* Training load per muscle group on one day. Each session is scaled by its effort.
   Same rules as v1: strength/conditioning that wasn't easy counts as hard; hard sports count as hard unless easy. */
export function dayLoad(h: History, date: string): DayLoad {
  const L: Load = {};
  let hard = false, active = false;
  const add = (o: Load, m: number) => { for (const g in o) { const k = g as Group; L[k] = (L[k] || 0) + (o[k] || 0) * m; } };
  for (const s of h.sessionsOn(date)) {
    add(s.load, effortFactor(s.effort));
    if (s.kind !== "recovery") active = true;
    if (((s.kind === "strength" || s.kind === "conditioning") && s.effort !== "easy") || s.effort === "hard") hard = true;
  }
  for (const s of h.sportsOn(date)) {
    const def = SPORTS[s.sport];
    if (!def) continue;
    add(def.load, effortFactor(s.effort));
    active = true;
    if (def.hard ? s.effort !== "easy" : s.effort === "hard") hard = true;
  }
  return { L, hard, active };
}

/** v1 fatigue window: yesterday plus half of the day before */
export const FATIGUE_KERNEL = [1, 0.5];
export function fatigue(h: History, date: string): Load {
  const F: Load = {};
  FATIGUE_KERNEL.forEach((w, i) => {
    const { L } = dayLoad(h, addDays(date, -(i + 1)));
    for (const g in L) { const k = g as Group; F[k] = (F[k] || 0) + w * (L[k] || 0); }
  });
  return F;
}

export function daysSince(_h: History, date: string, pred: (d: string) => boolean, max = 30): number | null {
  for (let i = 1; i <= max; i++) if (pred(addDays(date, -i))) return i;
  return null;
}

export const didSport = (h: History, date: string, id: SportId) => h.sportsOn(date).some((s) => s.sport === id);
export const workedOut = (h: History, date: string) => h.sessionsOn(date).some((s) => s.kind !== "recovery");
export const overlap = (a: Load, b: Load) => { let s = 0; for (const g in a) s += (a[g as Group] || 0) * (b[g as Group] || 0); return s; };
