import type { Profile } from "../types";
import { SPORTS } from "../data/library";

/* Daily quests are a few simple stretches, picked from the profile the way v1's daily essentials were.
   Any of them can be swapped for another stretch from STRETCHES; the chosen list is kept in settings.
   Workouts and sport sessions already earn XP on their own, so they are not quests. */
export interface Quest { id: string; name: string; detail: string; stretch?: boolean }

export const STRETCHES: { name: string; detail: string }[] = [
  { name: "Wrist circles", detail: "30 s" },
  { name: "Deep squat", detail: "60 s" },
  { name: "Calf stretch", detail: "30 s a side" },
  { name: "Hip flexor", detail: "45 s a side" },
  { name: "Hamstring stretch", detail: "45 s a side" },
  { name: "Couch stretch", detail: "45 s a side" },
  { name: "Shoulder stretch", detail: "45 s a side" },
  { name: "Lat stretch", detail: "45 s a side" },
  { name: "Chest/shoulder stretch", detail: "30 s a side" },
  { name: "Child's pose", detail: "60 s" },
  { name: "Thread the needle", detail: "5 a side" },
  { name: "90/90 hip hold", detail: "45 s a side" },
  { name: "World's greatest stretch", detail: "3 a side" },
  { name: "Pancake", detail: "2 × 45 s" },
];

const byName = new Map(STRETCHES.map((s) => [s.name, s]));
const stretchId = (name: string) => `st-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

/** the stretches suggested for this profile, before any swaps */
export function defaultStretches(P: Profile | null): string[] {
  const sports = P?.sports || [];
  const goals = P?.goals || [];
  const home = !P || P.where !== "gym";
  const climb = sports.some((s) => s.id === "climb");
  const legsy = sports.some((s) => (SPORTS[s.id]?.load.legs || 0) >= 1.5);
  const out: string[] = [];
  if (home || climb || goals.includes("skills")) out.push("Wrist circles");
  out.push("Deep squat");
  if (legsy) out.push("Calf stretch");
  out.push(climb ? "Shoulder stretch" : "Hip flexor");
  if (goals.includes("mobility")) out.push("World's greatest stretch", "Pancake");
  return out;
}

/** today's stretch names: the saved list if there is one, otherwise the profile's suggestions */
export function stretchNames(P: Profile | null, chosen?: string[]): string[] {
  const saved = (chosen || []).filter((n) => byName.has(n));
  return saved.length ? [...new Set(saved)] : defaultStretches(P);
}

/** stretches that could replace one on the list (anything not already on it) */
export function swapOptions(current: string[]) {
  return STRETCHES.filter((s) => !current.includes(s.name));
}

export function questsFor(P: Profile | null, extras: string[], chosen?: string[]): Quest[] {
  const q: Quest[] = stretchNames(P, chosen).map((n) => ({ id: stretchId(n), name: n, detail: byName.get(n)!.detail, stretch: true }));
  extras.forEach((name, i) => q.push({ id: `x${i}-${name.slice(0, 12)}`, name, detail: "Your own daily" }));
  return q;
}
