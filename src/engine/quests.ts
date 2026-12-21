import type { Profile } from "../types";
import { SPORTS } from "../data/library";

/* Daily quests are a few simple stretches, picked from the profile the way v1's daily essentials were.
   Workouts and sport sessions already earn XP on their own, so they are not quests. */
export interface Quest { id: string; name: string; detail: string }

const stretch = (name: string, detail: string): Quest => ({ id: `st-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, name, detail });

export function questsFor(P: Profile | null, extras: string[]): Quest[] {
  const sports = P?.sports || [];
  const goals = P?.goals || [];
  const home = !P || P.where !== "gym";
  const climb = sports.some((s) => s.id === "climb");
  const legsy = sports.some((s) => (SPORTS[s.id]?.load.legs || 0) >= 1.5);
  const q: Quest[] = [];
  if (home || climb || goals.includes("skills")) q.push(stretch("Wrist circles", "30 s"));
  q.push(stretch("Deep squat", "60 s"));
  if (legsy) q.push(stretch("Calf stretch", "30 s a side"));
  q.push(stretch("Cat-cow", "×10"));
  if (goals.includes("mobility")) q.push(stretch("World's greatest stretch", "3 a side"), stretch("Pancake", "2 × 45 s"));
  extras.forEach((name, i) => q.push({ id: `x${i}-${name.slice(0, 12)}`, name, detail: "Your own daily" }));
  return q;
}
