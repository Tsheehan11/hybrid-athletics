import Dexie, { type Table } from "dexie";
import type { CustomExercise, DayRow, MetaRow, Routine, Row, Session, SetRow, SportSession, SuggestionLog } from "../types";

/* Local store (IndexedDB). Every change is saved here first, so logging never waits on the network.
   Synced tables use the same names as the Supabase tables. */
export const SYNCED = ["routines", "exercises", "sessions", "sets", "sport_sessions", "days", "meta"] as const;
export type SyncedTable = (typeof SYNCED)[number];

export interface KV { key: string; value: unknown }

export class HADB extends Dexie {
  routines!: Table<Routine, string>;
  exercises!: Table<CustomExercise, string>;
  sessions!: Table<Session, string>;
  sets!: Table<SetRow, string>;
  sport_sessions!: Table<SportSession, string>;
  days!: Table<DayRow, string>;
  meta!: Table<MetaRow, string>;
  kv!: Table<KV, string>;
  /** device only: never synced, never in backups */
  suggestion_log!: Table<SuggestionLog, string>;

  constructor(name = "hybrid-athletics") {
    super(name);
    this.version(1).stores({
      routines: "id, position, dirty",
      exercises: "id, name, dirty",
      sessions: "id, date, routineId, dirty",
      sets: "id, sessionId, [sessionId+entryId], dirty",
      sport_sessions: "id, date, sport, dirty",
      days: "id, dirty",
      meta: "id, dirty",
      kv: "key",
    });
    this.version(2).stores({ suggestion_log: "date" });
  }
}

export let db = new HADB();
/** tests swap in a fresh database */
export function useDatabase(d: HADB) { db = d; }

export const now = () => Date.now();
export const uid = () =>
  (globalThis.crypto && "randomUUID" in globalThis.crypto ? globalThis.crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));

/** stamp a row as changed locally */
export function touch<T extends Row>(r: T): T { return { ...r, updatedAt: now(), dirty: 1 }; }

export function table(name: SyncedTable): Table<Row, string> { return (db as unknown as Record<string, Table<Row, string>>)[name]; }

export async function kvGet<T>(key: string, fallback: T): Promise<T> {
  const r = await db.kv.get(key);
  return r ? (r.value as T) : fallback;
}
export async function kvSet(key: string, value: unknown) { await db.kv.put({ key, value }); }
