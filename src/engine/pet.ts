import type { DayRow, Group, Load } from "../types";
import { GROUPS } from "../types";
import { addDays } from "./dates";
import { type History, dayLoad, fatigue } from "./history";

/* The pet is derived entirely from the logs, like everything else: no hidden state to sync or
   get out of step. It never dies; it just gets bored when you stop training. */

export const XP = { session: 40, perSet: 2, setCap: 30, sport: 40, quest: 10 };

export function dayXP(h: History, date: string, day?: DayRow): number {
  let xp = 0;
  for (const s of h.sessionsOn(date)) xp += XP.session + Math.min(XP.setCap, h.setsOf(s.id).filter((x) => x.done).length) * XP.perSet;
  xp += h.sportsOn(date).length * XP.sport;
  if (day) xp += Object.values(day.quests).filter(Boolean).length * XP.quest;
  return xp;
}

export function totalXP(h: History, days: DayRow[]): number {
  const dates = new Set<string>([...h.sessions.map((s) => s.date), ...h.sportSessions.map((s) => s.date), ...days.map((d) => d.id)]);
  const byId = new Map(days.map((d) => [d.id, d]));
  let xp = 0;
  for (const d of dates) xp += dayXP(h, d, byId.get(d));
  return xp;
}

export const levelOf = (xp: number) => Math.floor(1 + Math.sqrt(Math.max(0, xp) / 40));
export const xpForLevel = (lv: number) => 40 * (lv - 1) ** 2;

export const STAGES = [
  { stage: 1, name: "Egg", from: 1 },
  { stage: 2, name: "Sprout", from: 3 },
  { stage: 3, name: "Junior", from: 7 },
  { stage: 4, name: "Adult", from: 12 },
  { stage: 5, name: "Elder", from: 20 },
];
export const stageOf = (lv: number) => [...STAGES].reverse().find((s) => lv >= s.from)!;

export function activeDay(h: History, date: string, day?: DayRow) {
  return h.sessionsOn(date).length > 0 || h.sportsOn(date).length > 0 || (!!day && Object.values(day.quests).filter(Boolean).length >= 2);
}

/** consecutive active days ending today (or yesterday, so the streak survives until tonight) */
export function streak(h: History, days: DayRow[], today: string): number {
  const by = new Map(days.map((d) => [d.id, d]));
  let d = activeDay(h, today, by.get(today)) ? today : addDays(today, -1), n = 0;
  while (activeDay(h, d, by.get(d)) && n < 3650) { n++; d = addDays(d, -1); }
  return n;
}
export function bestStreak(h: History, days: DayRow[]): number {
  const by = new Map(days.map((d) => [d.id, d]));
  const dates = [...new Set([...h.sessions.map((s) => s.date), ...h.sportSessions.map((s) => s.date), ...days.map((d) => d.id)])].sort();
  let best = 0, run = 0, prev: string | null = null;
  for (const d of dates) {
    if (!activeDay(h, d, by.get(d))) continue;
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    prev = d; best = Math.max(best, run);
  }
  return best;
}

export interface Meter { value: number; label: string }

export function mood(h: History, days: DayRow[], today: string): Meter {
  const by = new Map(days.map((d) => [d.id, d]));
  const quests = Object.values(by.get(today)?.quests || {}).filter(Boolean).length;
  const ever = h.sessions.length || h.sportSessions.length || days.some((d) => Object.values(d.quests).some(Boolean));
  if (!ever) return { value: 75, label: "Curious" };
  let since = 0;
  while (since < 30 && !activeDay(h, addDays(today, -since), by.get(addDays(today, -since)))) since++;
  const v = Math.max(10, Math.min(100, 100 - 15 * Math.max(0, since - 1) + 5 * quests));
  const label = v >= 90 ? "Thrilled" : v >= 70 ? "Happy" : v >= 50 ? "Okay" : v >= 30 ? "Bored" : "Grumpy";
  return { value: v, label };
}

export function energy(h: History, today: string): Meter & { sore: Group | null } {
  const F = fatigue(h, today);
  let tot = 0, sore: Group | null = null, top = 0;
  for (const g in F) { const v = F[g as Group] || 0; tot += v; if (v > top) { top = v; sore = g as Group; } }
  const v = Math.max(5, Math.round(100 - 9 * tot));
  return { value: v, label: v >= 85 ? "Fresh" : v >= 60 ? "Ready" : v >= 35 ? "A bit sore" : "Wiped", sore: top >= 2 ? sore : null };
}

/** load per muscle group over the last n days, and a lifetime level per group */
export function stats(h: History, today: string, n: number) {
  const recent: Load = {}, life: Load = {};
  const add = (into: Load, L: Load) => { for (const g in L) { const k = g as Group; into[k] = (into[k] || 0) + (L[k] || 0); } };
  for (let i = 0; i < n; i++) add(recent, dayLoad(h, addDays(today, -i)).L);
  const dates = new Set([...h.sessions.map((s) => s.date), ...h.sportSessions.map((s) => s.date)]);
  for (const d of dates) add(life, dayLoad(h, d).L);
  return GROUPS.map((g) => ({ group: g, recent: recent[g] || 0, level: Math.floor(1 + Math.sqrt((life[g] || 0) / 2)) }));
}

/* ---------- cosmetics: backgrounds for the pet's tank ---------- */
export interface Background { id: string; name: string; water: string; floor: string; need: string; unlocked: (c: { best: number; sessions: number; level: number }) => boolean }
export const BACKGROUNDS: Background[] = [
  { id: "shallows", name: "Shallows", water: "#CDEAF3", floor: "#E9D9A8", need: "Starter", unlocked: () => true },
  { id: "kelp", name: "Kelp forest", water: "#BFE3D3", floor: "#7FB38A", need: "3-day streak", unlocked: (c) => c.best >= 3 },
  { id: "reef", name: "Reef", water: "#A9DCEB", floor: "#F2A6A0", need: "7-day streak", unlocked: (c) => c.best >= 7 },
  { id: "sunset", name: "Sunset", water: "#F7C9A8", floor: "#B5736A", need: "25 workouts", unlocked: (c) => c.sessions >= 25 },
  { id: "deep", name: "Deep sea", water: "#1D4A66", floor: "#0F2C40", need: "14-day streak", unlocked: (c) => c.best >= 14 },
  { id: "aurora", name: "Aurora", water: "#2B3F6B", floor: "#5BC8A8", need: "Level 12", unlocked: (c) => c.level >= 12 },
  { id: "abyss", name: "Abyss", water: "#0B1620", floor: "#3FB6D6", need: "100 workouts", unlocked: (c) => c.sessions >= 100 },
];
