import { describe, expect, it } from "vitest";
import { buildHistory, dayLoad, fatigue } from "./history";
import { suggest, sportAdvice } from "./suggest";
import { buildRoutines, resolveItems, DEFAULT_PROFILE } from "./setup";
import { adjustedTarget, restSec, estimateMinutes } from "./progression";
import { levelOf, streak, totalXP, mood, energy } from "./pet";
import { addDays } from "./dates";
import { questsFor, swapOptions, STRETCHES, parseHold, stretchGuide } from "./quests";
import { logEntry, outcome } from "./suggestLog";
import { template, libExercise, guide } from "../data/library";
import type { Profile, Session, SetRow, SportSession } from "../types";

const T = "2026-12-18";
const sess = (id: string, date: string, p: Partial<Session> = {}): Session => ({ id, updatedAt: 1, date, title: id, where: "home", load: {}, kind: "strength", entries: [], endedAt: 1, ...p });
const sport = (id: string, date: string, s: SportSession["sport"], p: Partial<SportSession> = {}): SportSession => ({ id, updatedAt: 1, date, sport: s, ...p });
const climber: Profile = { ...DEFAULT_PROFILE, sports: [{ id: "climb", focus: "around", lvl: 0, per: 2, days: [] }], where: "home", kit: { bar: true } };

describe("load and fatigue", () => {
  it("scales a session by effort and windows yesterday + half the day before", () => {
    const h = buildHistory([sess("a", addDays(T, -1), { load: { push: 2 }, effort: "hard" }), sess("b", addDays(T, -2), { load: { push: 2 } })], [], []);
    expect(dayLoad(h, addDays(T, -1)).L.push).toBeCloseTo(2.6);
    expect(dayLoad(h, addDays(T, -1)).hard).toBe(true);
    expect(fatigue(h, T).push).toBeCloseTo(2.6 + 1);
  });
  it("counts climbing load on pull and fingers", () => {
    const h = buildHistory([], [], [sport("c", addDays(T, -1), "climb")]);
    const L = dayLoad(h, addDays(T, -1)).L;
    expect(L.pull).toBe(2);
    expect(L.fingers).toBe(2);
  });
});

describe("suggestions", () => {
  const routines = buildRoutines(climber, 1);
  it("builds starting routines from the profile", () => {
    expect(routines.map((r) => r.templateId)).toEqual(expect.arrayContaining(["push", "legs", "c-antag"]));
    expect(routines.every((r) => r.items.length >= 3)).toBe(true);
  });
  it("after a climb, avoids pull-heavy work", () => {
    const h = buildHistory([], [], [sport("c", addDays(T, -1), "climb", { effort: "hard" })]);
    const s = suggest(h, routines, climber, T);
    expect(s.home).not.toBeNull();
    expect((s.home!.routine.load.pull || 0)).toBeLessThan(2);
  });
  it("doesn't repeat yesterday's workout", () => {
    const push = routines.find((r) => r.templateId === "push")!;
    const h = buildHistory([sess("y", addDays(T, -1), { routineId: push.id, load: push.load })], [], []);
    expect(suggest(h, routines, climber, T).home!.routine.id).not.toBe(push.id);
  });
});

describe("safety rules stay hard-coded", () => {
  it("new climbers get no climbing the day after a climb", () => {
    const h = buildHistory([], [], [sport("c", addDays(T, -1), "climb")]);
    expect(sportAdvice(h, climber.sports[0], T).verdict).toBe("no");
    expect(sportAdvice(h, { ...climber.sports[0], lvl: 2 }, T).verdict).toBe("easy");
  });
  it("no max hangs under a year of climbing", () => {
    const t = template("c-fingers")!;
    const ids = (p: Profile) => resolveItems(t, p).map((i) => i.exerciseId);
    expect(ids({ ...climber, kit: { bar: true, board: true } })).not.toContain("max-hangs-20-mm");
    expect(ids({ ...climber, kit: { bar: true, board: true }, sports: [{ ...climber.sports[0], lvl: 1 }] })).toContain("max-hangs-20-mm");
  });
  it("beginners get one set fewer", () => {
    const t = template("push")!;
    const a = resolveItems(t, { ...climber, exp: 1, minutes: 0 }), b = resolveItems(t, { ...climber, exp: 0, minutes: 0 });
    expect(b[0].sets).toBe(Math.max(2, a[0].sets - 1));
  });
});

describe("progression", () => {
  it("raises the range after hitting the top twice (no harder version)", () => {
    const ex = { ...libExercise("push-ups")!, harder: [] };
    const item = { id: "i", exerciseId: ex.id, sets: 2, min: 5, max: 8 };
    const sessions = [1, 2].map((n) => sess(`s${n}`, addDays(T, -n * 2), { entries: [{ id: "e", exerciseId: ex.id, name: ex.name, unit: "reps", weighted: false }] }));
    const sets: SetRow[] = sessions.flatMap((s) => [0, 1].map((i) => ({ id: `${s.id}${i}`, updatedAt: 1, sessionId: s.id, entryId: "e", idx: i, reps: 8, done: true })));
    const t = adjustedTarget(buildHistory(sessions, sets, []), item, ex, T);
    expect(t.max).toBeGreaterThan(8);
    expect(t.raised).toBe(true);
  });
  it("parses rest text and estimates time", () => {
    expect(restSec("2–3 min")).toBe(150);
    expect(restSec("90 s")).toBe(90);
    expect(restSec("pair with rows")).toBe(0);
    const ex = libExercise("push-ups")!;
    expect(estimateMinutes([{ item: { id: "a", exerciseId: ex.id, sets: 3, min: 8, max: 12, rest: "90 s" }, ex }], false)).toBeGreaterThan(5);
  });
});

describe("pet", () => {
  it("levels with XP and keeps a streak", () => {
    const ss = [0, 1, 2].map((i) => sess(`s${i}`, addDays(T, -i)));
    const h = buildHistory(ss, [], []);
    expect(totalXP(h, [])).toBe(120);
    expect(levelOf(120)).toBe(2);
    expect(streak(h, [], T)).toBe(3);
    expect(mood(h, [], T).value).toBeGreaterThanOrEqual(90);
  });
  it("gets bored after days off but never hits zero", () => {
    const h = buildHistory([sess("old", addDays(T, -20))], [], []);
    expect(mood(h, [], T).value).toBe(10);
    expect(energy(h, T).value).toBe(100);
  });
});


describe("daily quests", () => {
  it("are simple stretches only, with no workout, dead hang or cat-cow", () => {
    const names = questsFor(climber, []).map((q) => q.name);
    expect(names).toEqual(["Wrist circles", "Deep squat", "Shoulder stretch"]);
  });
  it("add a calf stretch for leg sports and drop wrist circles for gym-only", () => {
    const runner: Profile = { ...DEFAULT_PROFILE, where: "gym", sports: [{ id: "run", focus: "around", lvl: 1, per: 2, days: [] }] };
    expect(questsFor(runner, []).map((q) => q.name)).toEqual(["Deep squat", "Calf stretch", "Hip flexor"]);
  });
  it("add two longer stretches for the mobility goal and keep custom dailies", () => {
    const q = questsFor({ ...climber, goals: ["mobility"] }, ["Floss"]);
    expect(q.map((x) => x.name)).toEqual(["Wrist circles", "Deep squat", "Shoulder stretch", "World's greatest stretch", "Pancake", "Floss"]);
    expect(new Set(q.map((x) => x.id)).size).toBe(q.length);
    expect(q.filter((x) => x.stretch).length).toBe(5);
  });
  it("use the swapped list when one is saved, ignoring unknown names", () => {
    expect(questsFor(climber, [], ["Pancake", "Not a stretch", "Lat stretch"]).map((q) => q.name)).toEqual(["Pancake", "Lat stretch"]);
    expect(questsFor(climber, [], []).map((q) => q.name)).toEqual(["Wrist circles", "Deep squat", "Shoulder stretch"]);
  });
  it("offer every stretch not already on the list as a swap", () => {
    const opts = swapOptions(["Wrist circles", "Deep squat"]).map((s) => s.name);
    expect(opts).not.toContain("Deep squat");
    expect(opts.length).toBe(STRETCHES.length - 2);
  });
});

describe("daily stretch timers and how-to", () => {
  it("read holds the way v1's checklist timer did", () => {
    expect(parseHold("30 s")).toEqual({ secs: 30, rounds: 1, side: false });
    expect(parseHold("45 s a side")).toEqual({ secs: 45, rounds: 1, side: true });
    expect(parseHold("2 × 45 s")).toEqual({ secs: 45, rounds: 2, side: false });
    expect(parseHold("1 min")).toEqual({ secs: 60, rounds: 1, side: false });
    expect(parseHold("×10")).toBeNull();
    expect(parseHold("3 a side")).toBeNull();
  });
  it("give every stretch on the list a written guide", () => {
    for (const s of STRETCHES) expect(guide(stretchGuide(s.name)), s.name).not.toBeNull();
  });
  it("time the held stretches and not the rep-based ones", () => {
    const q = questsFor({ ...climber, goals: ["mobility"] }, []);
    expect(q.find((x) => x.name === "Deep squat")?.hold).toEqual({ secs: 60, rounds: 1, side: false });
    expect(q.find((x) => x.name === "World's greatest stretch")?.hold).toBeNull();
  });
});

describe("suggestion log", () => {
  const routines = buildRoutines(climber, 1);
  const h = buildHistory([], [], [sport("c", addDays(T, -1), "climb", { effort: "hard" })]);
  const s = suggest(h, routines, climber, T);
  const log = logEntry(s, T, 5);
  it("keeps the picks, the ranking and the sport verdicts", () => {
    expect(log.date).toBe(T);
    expect(log.home?.routineId).toBe(s.home!.routine.id);
    expect(log.ranked.map((r) => r.id)).toEqual(s.ranked.map((r) => r.id));
    expect(log.sports).toEqual(s.sports.map((x) => ({ id: x.id, verdict: x.verdict })));
    expect(JSON.parse(JSON.stringify(log))).toEqual(log); // plain JSON, no routine objects
  });
  it("says whether the started workout was the pick, another routine or an empty one", () => {
    const other = routines.find((r) => r.id !== log.home!.routineId && r.id !== log.gym?.routineId)!;
    expect(outcome(log, "s1", log.home!.routineId, 9).took).toBe("home");
    expect(outcome(log, "s1", other.id, 9).took).toBe("other");
    expect(outcome(log, "s1", undefined, 9)).toEqual({ at: 9, sessionId: "s1", took: "empty" });
  });
});
