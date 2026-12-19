import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { HADB, useDatabase, db } from "../db/db";
import { applyImport, startSession, finishSession, saveSet, swapEntry, reorderEntries, exportBackup, importBackupV2, wipeLocal } from "../db/repo";
import { importV1, readV1 } from "./importV1";
import { buildHistory } from "../engine/history";
import { libExercise } from "../data/library";
import { toServer, fromServer } from "../sync/sync";

/* A v1 backup shaped like the old app writes it. */
const V1 = {
  app: "hybrid-athletics", v: 1,
  program: {
    v: 2, unit: "kg",
    profile: { sports: [{ id: "climb", focus: "around", lvl: 1, per: 2, days: [] }], eq: "both", exp: 1, freq: 4, len: 45, kit: { bar: true } },
    tpl: [{ id: "push", title: "Push + Handstand", kind: "strength", load: { push: 2, pull: 1 }, st: [{ name: "Lat stretch", amt: "30s" }],
      ex: [{ id: "d1b", name: "Push-ups", sets: 3, min: 5, max: 8, unit: "reps" }, { id: "d1f", name: "Side plank", sets: 3, min: 20, max: 30, unit: "sec", side: true }] }],
    gtpl: [{ id: "g-lower", title: "Lower + Core", kind: "strength", load: { legs: 2 }, ex: [{ id: "gl1", name: "Back squat", sets: 3, min: 5, max: 8, unit: "reps", inc: 10 }] }],
  },
  months: {
    "m-2026-11": { days: {
      "2026-11-02": { type: "home", tpl: "push", rate: { home: "hard" }, ex: { d1b: { name: "Push-ups", sets: [8, 7, ""], tgt: { sets: 3, min: 5, max: 8 } }, d1f: { name: "Side plank", unit: "sec", sets: [25, 30] } }, st: { "Lat stretch": true }, sug: { home: "push" } },
      "2026-11-03": { type: "climb", sx: { climb: { min: 90, grade: "V4", effort: "hard" } } },
      "2026-11-04": { type: "gym", gtpl: "g-lower", gym: [{ ref: "gl1", name: "Back squat", sets: [{ w: 60, r: 8 }, { w: 60, r: 7 }] }, { ref: "x9", name: "Mystery lift", sets: [{ w: 20, r: 10 }] }], also: { run: true } },
      "2026-11-05": { type: "home" },
    } },
  },
};

beforeEach(async () => { useDatabase(new HADB(`t-${Math.random()}`)); await db.open(); });

describe("v1 import", () => {
  it("converts workouts, sets, sport and the checklist", () => {
    const x = importV1(readV1(V1)!);
    expect(x.summary).toMatchObject({ sessions: 2, sports: 2, routines: 2 });
    expect(x.sessions.every((s) => s.endedAt && s.startedAt)).toBe(true); // old sessions must never look open
    const home = x.sessions.find((s) => s.id === "v1-2026-11-02-home")!;
    expect(home.routineId).toBe("v1-push");
    expect(home.effort).toBe("hard");
    expect(home.suggested).toBe("v1-push");
    expect(home.entries.map((e) => e.exerciseId)).toEqual(["push-ups", "side-plank"]);
    expect(x.sets.filter((s) => s.sessionId === home.id).map((s) => s.reps ?? s.seconds)).toEqual([8, 7, 25, 30]);
    const gym = x.sessions.find((s) => s.where === "gym")!;
    expect(x.sets.filter((s) => s.sessionId === gym.id && s.entryId === "gl1").map((s) => [s.weight, s.reps])).toEqual([[60, 8], [60, 7]]);
    expect(x.exercises.map((e) => e.name)).toEqual(["Mystery lift"]);
    expect(x.sport_sessions.map((s) => [s.sport, s.grade ?? null])).toEqual([["climb", "V4"], ["run", null]]);
    expect(x.days[0]).toMatchObject({ id: "2026-11-02", quests: { stretch: true } });
    expect(x.meta?.settings.unit).toBe("kg");
    expect(x.meta?.profile?.where).toBe("both");
  });
  it("reads the old docs table rows too", () => {
    const rows = [{ id: "program", data: V1.program }, { id: "m-2026-11", data: V1.months["m-2026-11"] }];
    expect(importV1(readV1(rows)!).summary.sessions).toBe(2);
  });
  it("importing twice doesn't duplicate", async () => {
    await applyImport(importV1(readV1(V1)!));
    await applyImport(importV1(readV1(V1)!));
    expect(await db.sessions.count()).toBe(2);
    expect(await db.sets.count()).toBe(7);
    const h = buildHistory(await db.sessions.toArray(), await db.sets.toArray(), await db.sport_sessions.toArray());
    expect(h.sessions.length).toBe(2);
  });
});

describe("live workout data", () => {
  it("starts from a routine, logs, swaps keeping sets, reorders, finishes", async () => {
    await applyImport(importV1(readV1(V1)!));
    const r = (await db.routines.get("v1-push"))!;
    const id = await startSession({ date: "2026-12-18", routine: r });
    let s = (await db.sessions.get(id))!;
    expect(s.entries.length).toBe(2);
    const first = (await db.sets.where({ sessionId: id }).toArray()).find((x) => x.entryId === s.entries[0].id && x.idx === 0)!;
    await saveSet({ ...first, reps: 9, done: true });
    await swapEntry(id, s.entries[0].id, libExercise("knee-push-ups")!);
    await reorderEntries(id, [s.entries[1].id, s.entries[0].id]);
    await finishSession(id, "normal");
    s = (await db.sessions.get(id))!;
    expect(s.endedAt).toBeTruthy();
    expect(s.entries.map((e) => e.exerciseId)).toEqual(["side-plank", "knee-push-ups"]);
    const live = (await db.sets.where({ sessionId: id }).toArray()).filter((x) => !x.deleted);
    expect(live).toHaveLength(1);
    expect(live[0].reps).toBe(9);
  });
  it("backs up and restores", async () => {
    await applyImport(importV1(readV1(V1)!));
    const b = await exportBackup();
    await wipeLocal();
    expect(await db.sessions.count()).toBe(0);
    await importBackupV2(b as unknown as Record<string, unknown>);
    expect(await db.sessions.count()).toBe(2);
  });
});

describe("sync column mapping", () => {
  it("round-trips camelCase rows through snake_case columns", () => {
    const row = { id: "s1", updatedAt: 5, dirty: 1 as const, date: "2026-12-18", where: "gym", routineId: "r", startedAt: 3, entries: [] };
    const o = toServer(row, "u1");
    expect(o).toMatchObject({ user_id: "u1", where_at: "gym", routine_id: "r", started_at: 3, updated_at: 5 });
    expect(o).not.toHaveProperty("dirty");
    expect(fromServer({ ...o, minutes: null })).toEqual({ ...row, dirty: 0 });
  });
});
