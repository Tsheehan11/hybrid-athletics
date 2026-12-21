import "fake-indexeddb/auto";
import Dexie from "dexie";
import { beforeEach, describe, expect, it } from "vitest";
import { HADB, db, useDatabase } from "./db";
import { exportBackup, logSuggestion, newRoutine, startSession, suggestionLog, wipeLocal } from "./repo";
import type { SuggestionLog } from "../types";

beforeEach(async () => { useDatabase(new HADB(`t-${Math.random()}`)); await db.open(); });

const entry = (date: string, home: string | null, at = 1): SuggestionLog =>
  ({ date, at, home: home ? { routineId: home, score: 1 } : null, gym: null, ranked: [], tired: false, behind: false, sports: [] });

describe("suggestion log", () => {
  it("keeps only the first suggestion of the day", async () => {
    await logSuggestion(entry("2026-12-21", "a", 1));
    await logSuggestion(entry("2026-12-21", "b", 2));
    await logSuggestion(entry("2026-12-22", "c", 3));
    const rows = await suggestionLog();
    expect(rows.map((r) => [r.date, r.home?.routineId])).toEqual([["2026-12-21", "a"], ["2026-12-22", "c"]]);
  });

  it("records the first workout started that day, and only the first", async () => {
    const r = await newRoutine("Push");
    await logSuggestion(entry("2026-12-21", r));
    const first = await startSession({ date: "2026-12-21", routine: (await db.routines.get(r))! });
    await startSession({ date: "2026-12-21" });
    const [row] = await suggestionLog();
    expect(row.started).toMatchObject({ sessionId: first, routineId: r, took: "home" });
  });

  it("stays out of sync and backups, and is cleared with the rest", async () => {
    await logSuggestion(entry("2026-12-21", "a"));
    expect(Object.keys(await exportBackup())).not.toContain("suggestion_log");
    await wipeLocal();
    expect(await suggestionLog()).toEqual([]);
  });

  it("upgrades an existing version 1 database without touching its rows", async () => {
    const name = `old-${Math.random()}`;
    const v1 = new Dexie(name);
    v1.version(1).stores({ routines: "id, position, dirty", exercises: "id, name, dirty", sessions: "id, date, routineId, dirty",
      sets: "id, sessionId, [sessionId+entryId], dirty", sport_sessions: "id, date, sport, dirty", days: "id, dirty", meta: "id, dirty", kv: "key" });
    await v1.table("routines").put({ id: "r1", updatedAt: 1, name: "Old" });
    v1.close();
    const v2 = new HADB(name);
    useDatabase(v2);
    await v2.open();
    expect((await v2.routines.get("r1"))?.name).toBe("Old");
    await logSuggestion(entry("2026-12-21", "r1"));
    expect(await suggestionLog()).toHaveLength(1);
  });
});
