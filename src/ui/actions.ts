import type { Routine } from "../types";
import type { Data } from "./data";
import { startSession } from "../db/repo";
import { adjustedTarget } from "../engine/progression";
import { go } from "./router";

/** start a routine with today's targets (ranges rise as you outgrow them) and open the live workout */
export async function startRoutine(d: Data, r: Routine | undefined, suggested?: string) {
  if (d.open) { go("workout", d.open.id); return; }
  const targets: Record<string, { sets: number; min: number; max: number }> = {};
  for (const it of r?.items || []) {
    const ex = d.exMap.get(it.exerciseId);
    if (ex) { const t = adjustedTarget(d.history, it, ex, d.today); targets[it.id] = { sets: t.sets, min: t.min, max: t.max }; }
  }
  const id = await startSession({ date: d.today, routine: r, suggested, targets });
  go("workout", id);
}
