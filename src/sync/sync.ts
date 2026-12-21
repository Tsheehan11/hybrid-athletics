import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { SYNCED, type SyncedTable, db, kvGet, kvSet, table } from "../db/db";
import { CONFIG } from "../config";
import { changed, applyImport } from "../db/repo";
import { importV1, readV1 } from "../legacy/importV1";
import type { Row } from "../types";

/* Row-level sync with Supabase. Local first: every change lands in IndexedDB and is marked dirty;
   sync pushes dirty rows, then pulls rows changed on the server since the last pull.
   Conflicts: the copy with the later updatedAt wins (per row). */

export const supabase: SupabaseClient | null = CONFIG.supabaseUrl && CONFIG.supabaseKey
  ? createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "ha-v2-auth" } })
  : null;

export type SyncState = { status: "off" | "signed-out" | "idle" | "syncing" | "error" | "offline"; message?: string; last?: number; user?: User | null };
let state: SyncState = { status: supabase ? "signed-out" : "off" };
export const syncEvents = new EventTarget();
const set = (s: Partial<SyncState>) => { state = { ...state, ...s }; syncEvents.dispatchEvent(new Event("change")); };
export const syncState = () => state;

/* ---------- column mapping (camelCase in the app, snake_case in Postgres) ---------- */
const snake = (k: string) => (k === "where" ? "where_at" : k.replace(/[A-Z]/g, (c) => "_" + c.toLowerCase()));
const camel = (k: string) => (k === "where_at" ? "where" : k.replace(/_([a-z])/g, (_, c) => c.toUpperCase()));
/** whole-number columns in Postgres: a value like 8.5 would make the server refuse the whole batch */
const INTEGER: Partial<Record<SyncedTable, string[]>> = { sets: ["reps", "seconds"], sessions: ["minutes"] };
export function toServer(r: Row, userId: string): Record<string, unknown> {
  const o: Record<string, unknown> = { user_id: userId };
  for (const [k, v] of Object.entries(r)) if (k !== "dirty" && v !== undefined) o[snake(k)] = v;
  return o;
}
export function fromServer(o: Record<string, unknown>): Row {
  const r: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) if (k !== "user_id" && v !== null) r[camel(k)] = k === "updated_at" ? Number(v) : v;
  r.dirty = 0;
  return r as unknown as Row;
}

/* ---------- auth ---------- */
export async function signIn(email: string, password: string) {
  if (!supabase) throw new Error("Sync isn't set up.");
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  await syncNow();
}
export async function signUp(email: string, password: string) {
  if (!supabase) throw new Error("Sync isn't set up.");
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
  if (!data.session) return { confirm: true };
  await syncNow();
  return { confirm: false };
}
export async function signOut() { await supabase?.auth.signOut(); set({ status: "signed-out", user: null }); }

/* ---------- push / pull ---------- */
export async function push(c: Pick<SupabaseClient, "from">, uidv: string) {
  for (const name of SYNCED) {
    const rows = await table(name).where("dirty").equals(1).toArray();
    for (let i = 0; i < rows.length; i += 400) {
      const chunk = rows.slice(i, i + 400);
      const body = chunk.map((r) => {
        const o = toServer(r, uidv);
        for (const k of INTEGER[name] || []) if (typeof o[k] === "number") o[k] = Math.round(o[k]);
        return o;
      });
      // Rows in a batch don't all have the same optional fields (archived, deleted, sport…). Without
      // defaultToNull: false the gaps are sent as null, which the not-null columns refuse.
      const { error } = await c.from(name).upsert(body, { onConflict: "user_id,id", defaultToNull: false });
      if (error) throw error;
      // only clear the flag if the row wasn't changed again while we were uploading
      await db.transaction("rw", table(name), async () => {
        for (const r of chunk) { const cur = await table(name).get(r.id); if (cur && cur.updatedAt === r.updatedAt) await table(name).update(r.id, { dirty: 0 } as never); }
      });
    }
  }
}
export async function pull(c: Pick<SupabaseClient, "from">, uidv: string) {
  let any = false;
  for (const name of SYNCED) {
    let cursor = await kvGet<number>(`cursor:${uidv}:${name}`, 0);
    for (;;) {
      const { data, error } = await c.from(name).select("*").gt("updated_at", cursor).order("updated_at").limit(1000);
      if (error) throw error;
      if (!data?.length) break;
      const remote = data.map(fromServer);
      await db.transaction("rw", table(name), async () => {
        const local = await table(name).bulkGet(remote.map((r) => r.id));
        const take = remote.filter((r, i) => !local[i] || !local[i]!.dirty || (local[i]!.updatedAt || 0) < r.updatedAt);
        if (take.length) { await table(name).bulkPut(take); any = true; }
      });
      cursor = Math.max(cursor, ...remote.map((r) => r.updatedAt));
      await kvSet(`cursor:${uidv}:${name}`, cursor);
      if (data.length < 1000) break;
    }
  }
  if (any) changed.dispatchEvent(new Event("change"));
}

/** one-time: bring in logs from the v1 "docs" table if this account has them */
async function importOldDocs(c: SupabaseClient, uidv: string) {
  if (await kvGet(`docsImported:${uidv}`, false)) return;
  const { data, error } = await c.from("docs").select("id,data");
  if (error) { await kvSet(`docsImported:${uidv}`, true); return; } // no v1 table: nothing to bring over
  const v1 = readV1(data || []);
  if (v1) await applyImport(importV1(v1));
  await kvSet(`docsImported:${uidv}`, true);
}

/** the server has no v2 tables yet (as opposed to refusing a row, which also mentions a "relation") */
export const tablesMissing = (message = "") => /relation .* does not exist|could not find the table/i.test(message);

let running: Promise<void> | null = null;
export function syncNow(): Promise<void> {
  if (!supabase) return Promise.resolve();
  if (running) return running;
  running = (async () => {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user || null;
    if (!user) { set({ status: "signed-out", user: null }); return; }
    if (typeof navigator !== "undefined" && navigator.onLine === false) { set({ status: "offline", user }); return; }
    set({ status: "syncing", user });
    try {
      await importOldDocs(supabase, user.id);
      await push(supabase, user.id);
      await pull(supabase, user.id);
      set({ status: "idle", last: Date.now(), message: undefined });
    } catch (e) {
      set({ status: "error", message: (e as Error).message || "Sync failed." });
    }
  })().finally(() => { running = null; });
  return running;
}

let timer: ReturnType<typeof setTimeout> | null = null;
export function startSync() {
  if (!supabase) return;
  supabase.auth.onAuthStateChange((_e, session) => { set({ user: session?.user || null, status: session ? state.status === "signed-out" ? "idle" : state.status : "signed-out" }); });
  changed.addEventListener("change", () => { if (timer) clearTimeout(timer); timer = setTimeout(() => void syncNow(), 2500); });
  window.addEventListener("online", () => void syncNow());
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") void syncNow(); else void syncNow(); });
  void syncNow();
}

export const isSynced = (t: SyncedTable) => SYNCED.includes(t);
