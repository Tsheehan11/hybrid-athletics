import type { Profile, Routine } from "../types";
import { SPORTS } from "../data/library";
import type { SportCall } from "./suggest";

/* Daily quests replace the old checklist. A short fixed list so finishing it is doable every day. */
export interface Quest { id: string; name: string; detail: string; auto?: "workout" | "sport" }

export function questsFor(P: Profile | null, today: { pick: Routine | null; sports: SportCall[] }, extras: string[]): Quest[] {
  const q: Quest[] = [];
  const st = today.pick?.stretches?.slice(0, 2).map((s) => s.name.toLowerCase()).join(", ");
  q.push({ id: "stretch", name: "Stretch 10 min", detail: st ? `Try ${st}` : "Hips, shoulders and wrists" });
  q.push({ id: "workout", name: "Finish a workout", detail: today.pick ? `${today.pick.name} is up today` : "Any workout counts", auto: "workout" });
  const good = today.sports.find((s) => s.verdict !== "no");
  if (good) q.push({ id: "sport", name: `Log ${SPORTS[good.id].name.split(" /")[0].toLowerCase()}`, detail: good.reason, auto: "sport" });
  else if (P?.sports.length) q.push({ id: "sport", name: "Log a sport session", detail: "Or take the rest day", auto: "sport" });
  if (P?.sports.some((s) => s.id === "climb")) q.push({ id: "hang", name: "30 s dead hang", detail: "Easy grip work, not max effort" });
  else q.push({ id: "walk", name: "Walk 20 min", detail: "Easy movement counts" });
  extras.forEach((name, i) => q.push({ id: `x${i}-${name.slice(0, 12)}`, name, detail: "Your own daily" }));
  return q;
}
