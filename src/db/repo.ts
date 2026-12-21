import type { CustomExercise, DayRow, Effort, Exercise, MetaRow, Profile, Routine, RoutineItem, Session, SessionEntry, SetRow, Settings, SportSession, SuggestionLog } from "../types";
import { db, now, touch, uid, type SyncedTable, table } from "./db";
import { DEFAULT_SETTINGS } from "./defaults";
import { libExercise, LIBRARY } from "../data/library";
import type { Imported } from "../legacy/importV1";
import { buildRoutines } from "../engine/setup";
import { outcome } from "../engine/suggestLog";

/* Every write goes through here so rows are stamped (updatedAt, dirty) and the sync can find them. */

export const changed = new EventTarget();
const ping = () => changed.dispatchEvent(new Event("change"));

async function put<T extends { id: string }>(name: SyncedTable, rows: T[]) {
  if (!rows.length) return;
  await table(name).bulkPut(rows.map((r) => touch(r as never)));
  ping();
}

/* ---------- exercises ---------- */
export async function allExercises(): Promise<Exercise[]> {
  const mine = (await db.exercises.toArray()).filter((e) => !e.deleted).map((e) => ({ ...e, custom: true }));
  return [...LIBRARY, ...mine];
}
export async function exerciseById(id: string): Promise<Exercise | undefined> {
  return libExercise(id) || (await db.exercises.get(id).then((e) => (e && !e.deleted ? { ...e, custom: true } : undefined)));
}
export async function createExercise(e: Omit<CustomExercise, "id" | "updatedAt">): Promise<string> {
  const id = `c-${uid().slice(0, 8)}`;
  await put("exercises", [{ ...e, id, updatedAt: now() } as CustomExercise]);
  return id;
}

/* ---------- meta: profile + settings ---------- */
export async function getMeta(): Promise<MetaRow> {
  return (await db.meta.get("me")) || { id: "me", updatedAt: 0, profile: null, settings: DEFAULT_SETTINGS };
}
export async function saveSettings(patch: Partial<Settings>) {
  const m = await getMeta();
  await put("meta", [{ ...m, settings: { ...DEFAULT_SETTINGS, ...m.settings, ...patch } }]);
}
export async function saveProfile(profile: Profile, rebuild: boolean) {
  const m = await getMeta();
  await put("meta", [{ ...m, profile }]);
  if (rebuild) {
    // add routines the new profile needs; keep the person's own and anything already edited
    const have = new Set((await db.routines.toArray()).filter((r) => !r.deleted).map((r) => r.templateId));
    const fresh = buildRoutines(profile).filter((r) => !have.has(r.templateId));
    const n = await db.routines.count();
    await put("routines", fresh.map((r, i) => ({ ...r, position: n + i })));
  }
}

/* ---------- routines ---------- */
export async function saveRoutine(r: Routine) { await put("routines", [r]); }
export async function newRoutine(name = "New routine", gym = false): Promise<string> {
  const id = `r-${uid().slice(0, 8)}`;
  const n = await db.routines.count();
  await put("routines", [{ id, updatedAt: now(), name, kind: "strength", gym, load: {}, stretches: [], items: [], position: n } as Routine]);
  return id;
}
export async function deleteRoutine(id: string) { const r = await db.routines.get(id); if (r) await put("routines", [{ ...r, deleted: true }]); }
export async function reorderRoutines(ids: string[]) {
  const rows = await db.routines.bulkGet(ids);
  await put("routines", rows.filter(Boolean).map((r, i) => ({ ...r!, position: i })));
}
export function itemFor(ex: Exercise): RoutineItem {
  const timed = ex.unit === "sec";
  return { id: uid().slice(0, 8), exerciseId: ex.id, sets: 3, min: timed ? 20 : ex.weighted ? 6 : 8, max: timed ? 40 : ex.weighted ? 10 : 12, rest: ex.weighted ? "2 min" : "90 s" };
}
/** a routine's muscle load, worked out from its exercises when it has none of its own */
export function loadFromItems(items: { ex?: Exercise }[]) {
  const L: Record<string, number> = {};
  for (const { ex } of items) for (const g of ex?.groups || []) L[g] = Math.min(2, (L[g] || 0) + 0.5);
  return L;
}

/* ---------- sessions ---------- */
export async function startSession(opts: { date: string; routine?: Routine; suggested?: string; targets?: Record<string, { sets: number; min: number; max: number }> }): Promise<string> {
  const id = uid();
  const entries: SessionEntry[] = [];
  const sets: SetRow[] = [];
  const exs = opts.routine ? await Promise.all(opts.routine.items.map((i) => exerciseById(i.exerciseId))) : [];
  opts.routine?.items.forEach((it, k) => {
    const ex = exs[k];
    if (!ex) return;
    const target = opts.targets?.[it.id] || { sets: it.sets, min: it.min, max: it.max };
    const eid = uid().slice(0, 8);
    entries.push({ id: eid, exerciseId: ex.id, name: ex.name, unit: ex.unit, weighted: ex.weighted, target, ...(it.rest ? { rest: it.rest } : {}) });
    for (let i = 0; i < target.sets; i++) sets.push({ id: uid(), updatedAt: now(), sessionId: id, entryId: eid, idx: i, done: false });
  });
  const r = opts.routine;
  const s: Session = {
    id, updatedAt: now(), date: opts.date, title: r?.name || "Workout", where: r?.gym ? "gym" : "home", load: r?.load || {}, kind: r?.kind || "strength",
    startedAt: now(), entries, ...(r ? { routineId: r.id } : {}), ...(opts.suggested ? { suggested: opts.suggested } : {}),
  };
  await db.transaction("rw", db.sessions, db.sets, async () => { await put("sessions", [s]); await put("sets", sets); });
  await logStarted(opts.date, id, r?.id);
  return id;
}

/* ---------- suggestion log (device only, not synced) ---------- */
/** keeps the first suggestion shown each day; later views the same day change nothing */
export async function logSuggestion(entry: SuggestionLog) {
  try {
    await db.transaction("rw", db.suggestion_log, async () => {
      if (!(await db.suggestion_log.get(entry.date))) await db.suggestion_log.add(entry);
    });
  } catch (e) { console.warn("Suggestion log skipped:", e); }
}
/** records the first workout started on a day that has a logged suggestion */
async function logStarted(date: string, sessionId: string, routineId?: string) {
  try {
    await db.transaction("rw", db.suggestion_log, async () => {
      const log = await db.suggestion_log.get(date);
      if (log && !log.started) await db.suggestion_log.put({ ...log, started: outcome(log, sessionId, routineId, now()) });
    });
  } catch (e) { console.warn("Suggestion log skipped:", e); }
}
export const suggestionLog = () => db.suggestion_log.orderBy("date").toArray();
export async function saveSession(s: Session) { await put("sessions", [s]); }
export async function addEntries(sessionId: string, exs: Exercise[]) {
  const s = await db.sessions.get(sessionId);
  if (!s) return;
  const sets: SetRow[] = [];
  const add = exs.map((ex) => {
    const eid = uid().slice(0, 8);
    for (let i = 0; i < 3; i++) sets.push({ id: uid(), updatedAt: now(), sessionId, entryId: eid, idx: i, done: false });
    return { id: eid, exerciseId: ex.id, name: ex.name, unit: ex.unit, weighted: ex.weighted, rest: ex.weighted ? "2 min" : "90 s" } as SessionEntry;
  });
  await put("sessions", [{ ...s, entries: [...s.entries, ...add], load: Object.keys(s.load).length ? s.load : loadFromItems(exs.map((ex) => ({ ex }))) }]);
  await put("sets", sets);
}
/** swap keeps the logged sets: only the exercise on the entry changes */
export async function swapEntry(sessionId: string, entryId: string, ex: Exercise) {
  const s = await db.sessions.get(sessionId);
  if (!s) return;
  await put("sessions", [{ ...s, entries: s.entries.map((e) => (e.id === entryId ? { ...e, exerciseId: ex.id, name: ex.name, unit: ex.unit, weighted: ex.weighted } : e)) }]);
}
export async function removeEntry(sessionId: string, entryId: string) {
  const s = await db.sessions.get(sessionId);
  if (!s) return;
  const sets = await db.sets.where({ sessionId, entryId }).toArray();
  await put("sessions", [{ ...s, entries: s.entries.filter((e) => e.id !== entryId) }]);
  await put("sets", sets.map((x) => ({ ...x, deleted: true })));
}
export async function reorderEntries(sessionId: string, ids: string[]) {
  const s = await db.sessions.get(sessionId);
  if (!s) return;
  const by = new Map(s.entries.map((e) => [e.id, e]));
  await put("sessions", [{ ...s, entries: ids.map((i) => by.get(i)!).filter(Boolean) }]);
}
export async function addSet(sessionId: string, entryId: string) {
  const sets = (await db.sets.where({ sessionId, entryId }).toArray()).filter((x) => !x.deleted);
  const last = sets.sort((a, b) => a.idx - b.idx).at(-1);
  await put("sets", [{ id: uid(), updatedAt: now(), sessionId, entryId, idx: (last?.idx ?? -1) + 1, done: false, weight: last?.weight ?? null }]);
}
export async function saveSet(x: SetRow) { await put("sets", [x]); }
export async function removeSet(x: SetRow) { await put("sets", [{ ...x, deleted: true }]); }
export async function finishSession(id: string, effort: Effort) {
  const s = await db.sessions.get(id);
  if (!s) return;
  const end = now();
  const sets = (await db.sets.where({ sessionId: id }).toArray()).filter((x) => !x.deleted);
  // drop untouched empty sets so history stays clean
  await put("sets", sets.filter((x) => !x.done && x.reps == null && x.seconds == null && x.weight == null).map((x) => ({ ...x, deleted: true })));
  await put("sessions", [{ ...s, endedAt: end, effort, minutes: s.startedAt ? Math.max(1, Math.round((end - s.startedAt) / 60000)) : s.minutes }]);
}
export async function deleteSession(id: string) {
  const s = await db.sessions.get(id);
  if (!s) return;
  const sets = await db.sets.where({ sessionId: id }).toArray();
  await put("sessions", [{ ...s, deleted: true }]);
  await put("sets", sets.map((x) => ({ ...x, deleted: true })));
}

/* ---------- sports and quests ---------- */
export async function saveSport(s: Omit<SportSession, "updatedAt"> & { updatedAt?: number }) { await put("sport_sessions", [{ ...s, updatedAt: now() }]); }
export async function deleteSport(id: string) { const s = await db.sport_sessions.get(id); if (s) await put("sport_sessions", [{ ...s, deleted: true }]); }
export async function toggleQuest(date: string, quest: string) {
  const d: DayRow = (await db.days.get(date)) || { id: date, updatedAt: 0, quests: {} };
  await put("days", [{ ...d, quests: { ...d.quests, [quest]: !d.quests[quest] } }]);
}

/* ---------- import / export ---------- */
export async function applyImport(x: Imported) {
  await db.transaction("rw", [db.routines, db.exercises, db.sessions, db.sets, db.sport_sessions, db.days, db.meta], async () => {
    await put("routines", x.routines);
    await put("exercises", x.exercises);
    await put("sessions", x.sessions);
    await put("sets", x.sets);
    await put("sport_sessions", x.sport_sessions);
    // merge quests with any already ticked here
    const old = await db.days.bulkGet(x.days.map((d) => d.id));
    await put("days", x.days.map((d, i) => ({ ...d, quests: { ...(old[i]?.quests || {}), ...d.quests } })));
    if (x.meta) {
      const m = await getMeta();
      await put("meta", [{ ...m, profile: m.profile || x.meta.profile, settings: { ...DEFAULT_SETTINGS, ...x.meta.settings, ...(m.updatedAt ? m.settings : {}) } }]);
    }
  });
}

export const BACKUP_APP = "hybrid-athletics";
export async function exportBackup() {
  const strip = <T extends { dirty?: unknown }>(a: T[]) => a.map(({ dirty: _d, ...r }) => r);
  return {
    app: BACKUP_APP, v: 2, exportedAt: new Date().toISOString(),
    routines: strip(await db.routines.toArray()), exercises: strip(await db.exercises.toArray()),
    sessions: strip(await db.sessions.toArray()), sets: strip(await db.sets.toArray()),
    sport_sessions: strip(await db.sport_sessions.toArray()), days: strip(await db.days.toArray()), meta: strip(await db.meta.toArray()),
  };
}
export async function importBackupV2(b: Record<string, unknown>) {
  for (const name of ["routines", "exercises", "sessions", "sets", "sport_sessions", "days", "meta"] as SyncedTable[]) {
    const rows = (b[name] as { id: string; updatedAt: number }[]) || [];
    const have = await table(name).bulkGet(rows.map((r) => r.id));
    // keep whichever copy changed last
    await put(name, rows.filter((r, i) => !have[i] || (have[i]!.updatedAt || 0) <= (r.updatedAt || 0)));
  }
}

export async function wipeLocal() {
  await Promise.all([db.routines, db.exercises, db.sessions, db.sets, db.sport_sessions, db.days, db.meta, db.kv, db.suggestion_log].map((t) => t.clear()));
  ping();
}
