import type { SuggestionLog, SuggestionOutcome } from "../types";
import type { Suggestion } from "./suggest";

/* Suggestion log: what the engine offered each day and what was started, so engine changes can be measured later.
   Pure functions; the writes are in db/repo.ts. */

const round = (n: number) => Math.round(n * 1000) / 1000;

/** the log row for today's suggestion (scores rounded so rows stay small) */
export function logEntry(s: Suggestion, date: string, at: number): SuggestionLog {
  const pick = (p: Suggestion["home"]) => (p ? { routineId: p.routine.id, score: round(p.score) } : null);
  return {
    date, at, home: pick(s.home), gym: pick(s.gym),
    ranked: s.ranked.map((r) => ({ id: r.id, score: round(r.score) })),
    tired: s.tired, behind: s.behind,
    sports: s.sports.map((x) => ({ id: x.id, verdict: x.verdict })),
  };
}

/** what a started workout says about the day's suggestion */
export function outcome(log: SuggestionLog, sessionId: string, routineId: string | undefined, at: number): SuggestionOutcome {
  const took = !routineId ? "empty" : routineId === log.home?.routineId ? "home" : routineId === log.gym?.routineId ? "gym" : "other";
  return { at, sessionId, ...(routineId ? { routineId } : {}), took };
}
