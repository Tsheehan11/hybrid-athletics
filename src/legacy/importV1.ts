import type {
  CustomExercise, DayRow, Effort, Equipment, Kind, Load, MetaRow, Profile, Routine, RoutineItem, Session, SessionEntry, SetRow, Settings, SportId, SportSession, Unit,
} from "../types";
import { LIBRARY, SPORTS, SPORT_ORDER, libExercise, slugify } from "../data/library";
import { DEFAULT_SETTINGS } from "../db/defaults";

/* Converts v1 data (the old single-file app) into v2 rows.
   Accepts a v1 backup ({app:"hybrid-athletics", v:1, program, months}), the old localStorage blob
   ({program, months, meta, pend}) or the old Supabase docs table rows ([{id, data}]).
   Ids are deterministic, so importing the same data twice overwrites instead of duplicating. */

/* eslint-disable @typescript-eslint/no-explicit-any */
type V1Ex = { id: string; name: string; sets?: number; min?: number; max?: number; unit?: Unit; side?: boolean; rest?: string; inc?: number };
type V1Tpl = { id: string; title: string; kind?: Kind; load?: Load; warm?: string; note?: string; st?: { name: string; amt: string }[]; ex?: V1Ex[]; sport?: SportId; weights?: boolean; opt?: boolean };
export interface V1 { program?: any; months?: Record<string, { days?: Record<string, any> }> }

export interface Imported {
  routines: Routine[]; exercises: CustomExercise[]; sessions: Session[]; sets: SetRow[];
  sport_sessions: SportSession[]; days: DayRow[]; meta: MetaRow | null;
  summary: { days: number; sessions: number; sports: number; routines: number };
}

export function readV1(input: unknown): V1 | null {
  if (!input || typeof input !== "object") return null;
  const o = input as any;
  if (Array.isArray(o)) { // docs rows
    const v: V1 = { months: {} };
    for (const r of o) { if (!r || !r.id) continue; if (r.id === "program") v.program = r.data; else if (/^m-\d{4}-\d{2}$/.test(r.id)) v.months![r.id] = r.data; }
    return v.program || Object.keys(v.months!).length ? v : null;
  }
  if (o.program || o.months) return { program: o.program, months: o.months || {} };
  return null;
}

const filled = (v: unknown) => v !== null && v !== undefined && v !== "";
const num = (v: unknown) => (filled(v) && isFinite(+String(v)) ? +String(v) : null);
const EFF = (v: unknown): Effort | undefined => (v === "easy" || v === "normal" || v === "hard" ? v : undefined);

export function importV1(v1: V1, now = Date.now()): Imported {
  const P = v1.program || {};
  const months = v1.months || {};
  const stamp = <T extends object>(r: T) => ({ ...r, updatedAt: now, dirty: 1 as const });

  /* ---------- exercises: library match by name, else a custom exercise ---------- */
  const custom = new Map<string, CustomExercise>();
  const byName = new Map(LIBRARY.map((e) => [e.name.toLowerCase(), e]));
  function exerciseFor(name: string, unit: Unit, gym: boolean, side = false, inc?: number): string {
    const n = (name || "").trim();
    const lib = byName.get(n.toLowerCase()) || libExercise(slugify(n));
    if (lib) return lib.id;
    const id = `c-${slugify(n) || "exercise"}`;
    if (!custom.has(id)) {
      const equipment: Equipment = gym ? "gym" : "bodyweight";
      custom.set(id, stamp({ id, name: n || "Exercise", unit, equipment, weighted: gym && unit === "reps", side, groups: [], easier: [], harder: [], other: [], ...(inc ? { inc } : {}) }));
    }
    return id;
  }

  /* ---------- routines from the v1 program (home templates, gym templates, adjusted days) ---------- */
  const routines = new Map<string, Routine>();
  const tplRoutine = new Map<string, string>(); // v1 template id -> routine id
  let pos = 0;
  function addRoutine(t: V1Tpl, gym: boolean, archived = false) {
    if (!t || !t.id || tplRoutine.has(t.id)) return;
    const id = `v1-${t.id}`;
    const items: RoutineItem[] = (t.ex || []).filter((x) => x && x.name).map((x) => ({
      id: x.id, exerciseId: exerciseFor(x.name, x.unit === "sec" ? "sec" : "reps", gym, !!x.side, x.inc),
      sets: x.sets || 3, min: x.min || 8, max: x.max || x.min || 12, ...(x.rest ? { rest: x.rest } : {}),
    }));
    routines.set(id, stamp({
      id, name: t.title || "Workout", kind: t.kind || "strength", gym, load: t.load || {}, ...(t.sport ? { sport: t.sport } : {}),
      templateId: t.id.replace(/^h-/, ""), warm: t.warm || "", note: t.note || "", stretches: t.st || [], items, position: pos++, ...(archived || t.opt ? { archived: true } : {}),
    }));
    tplRoutine.set(t.id, id);
  }
  (P.tpl || []).forEach((t: V1Tpl) => addRoutine(t, false));
  (P.gtpl || []).forEach((t: V1Tpl) => addRoutine(t, true));
  const tplList: V1Tpl[] = [...(P.tpl || []), ...(P.gtpl || [])];
  const tplOf = (id: string | undefined) => tplList.find((t) => t.id === id);

  /* ---------- days ---------- */
  const sessions: Session[] = [], sets: SetRow[] = [], sports: SportSession[] = [], days: DayRow[] = [];
  const allDays: [string, any][] = [];
  for (const k in months) for (const d in months[k]?.days || {}) allDays.push([d, months[k].days![d]]);
  allDays.sort((a, b) => (a[0] < b[0] ? -1 : 1));

  const anySets = (m: any) => Object.values(m || {}).some((r: any) => (r?.sets || []).some(filled));
  const sessTime = (e: any, a: string, d0: string) => {
    const s = (e.sessBy && e.sessBy[a]) || (e.sess && (e.type || "home") === a ? e.sess : null) || {};
    const minutes = num(s.min) ?? (s.start && s.end ? Math.round((s.end - s.start) / 60000) : null);
    // every v1 session is finished; with no timer, stamp it at noon that day so it never looks open
    const [y, m, dd] = d0.split("-").map(Number), noon = new Date(y, m - 1, dd, 12).getTime();
    const end = s.end || (s.start && minutes ? s.start + minutes * 60000 : 0) || noon;
    return { startedAt: s.start || end - (minutes || 0) * 60000, endedAt: end, ...(minutes != null ? { minutes } : {}) };
  };

  for (const [d, e] of allDays) {
    if (!e || typeof e !== "object") continue;
    if (e.custom && e.custom.id) addRoutine(e.custom, !!e.custom.weights, true);

    // home workout
    const bag = e.min ? e.mx : e.ex;
    if (anySets(e.ex) || anySets(e.mx)) {
      const ids = Object.keys(bag || e.ex || e.mx || {});
      const t = (e.custom && e.custom.id === e.tpl ? e.custom : tplOf(e.tpl)) || tplList.find((tt) => !tt.weights && (tt.ex || []).some((x) => ids.includes(x.id)));
      const sid = `v1-${d}-home`;
      const order = (t?.ex || []).map((x: V1Ex) => x.id);
      const entryIds = Object.keys(bag || {}).sort((a, b) => ((order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99)));
      const entries: SessionEntry[] = [];
      for (const xid of entryIds) {
        const r = bag[xid];
        if (!r || !r.name) continue;
        const tx = t?.ex?.find((x: V1Ex) => x.id === xid);
        const unit: Unit = (r.unit || tx?.unit) === "sec" ? "sec" : "reps";
        const exerciseId = exerciseFor(r.name, unit, false, !!tx?.side);
        const entry: SessionEntry = { id: xid, exerciseId, name: r.name, unit, weighted: false, ...(r.tgt ? { target: { sets: r.tgt.sets, min: r.tgt.min, max: r.tgt.max } } : tx ? { target: { sets: tx.sets || 3, min: tx.min || 1, max: tx.max || 1 } } : {}) };
        entries.push(entry);
        (r.sets || []).forEach((v: unknown, i: number) => {
          if (!filled(v)) return;
          sets.push(stamp({ id: `${sid}-${xid}-${i}`, sessionId: sid, entryId: xid, idx: i, done: true, ...(unit === "sec" ? { seconds: num(v) } : { reps: num(v) }) }));
        });
      }
      const tr = t ? tplRoutine.get(t.id) : undefined;
      sessions.push(stamp({
        id: sid, date: d, ...(tr ? { routineId: tr } : {}), title: e.min ? "Minimum workout" : t?.title || "Workout", where: "home" as const,
        load: e.min && !anySets(e.ex) ? { core: 0.5 } : t?.load || {}, kind: (t?.kind || "strength") as Kind,
        ...sessTime(e, "home", d), effort: EFF(e.rate?.home), entries,
        ...(e.sug?.home ? { suggested: tplRoutine.get(e.sug.home) || `v1-${e.sug.home}` } : {}), source: "legacy" as const,
      }));
    }

    // gym workout
    const gymList = (e.gym || []).filter((g: any) => g && g.name && (g.sets || []).some((s: any) => s && (filled(s.w) || filled(s.r))));
    if (gymList.length) {
      const sid = `v1-${d}-gym`, t = tplOf(e.gtpl) || (e.custom?.id === e.gtpl ? e.custom : undefined);
      const entries: SessionEntry[] = [];
      gymList.forEach((g: any, gi: number) => {
        const eid = String(g.ref || `g${gi}`) + (entries.some((x) => x.id === g.ref) ? `-${gi}` : "");
        const tx = t?.ex?.find((x: V1Ex) => x.id === g.ref);
        entries.push({ id: eid, exerciseId: exerciseFor(String(g.name).trim(), "reps", true, false, tx?.inc), name: String(g.name).trim(), unit: "reps", weighted: true, ...(tx ? { target: { sets: tx.sets || 3, min: tx.min || 5, max: tx.max || 8 } } : {}) });
        (g.sets || []).forEach((s: any, i: number) => {
          if (!s || !(filled(s.w) || filled(s.r))) return;
          sets.push(stamp({ id: `${sid}-${eid}-${i}`, sessionId: sid, entryId: eid, idx: i, done: true, weight: num(s.w), reps: num(s.r) }));
        });
      });
      const tr = t ? tplRoutine.get(t.id) : undefined;
      sessions.push(stamp({
        id: sid, date: d, ...(tr ? { routineId: tr } : {}), title: t?.title || "Gym session", where: "gym" as const, load: t?.load || { push: 1, pull: 1, legs: 1 },
        kind: (t?.kind || "strength") as Kind, ...sessTime(e, "gym", d), effort: EFF(e.rate?.gym), entries,
        ...(e.sug?.gym ? { suggested: tplRoutine.get(e.sug.gym) || `v1-${e.sug.gym}` } : {}), source: "legacy" as const,
      }));
    }

    // sports: the day's main sport (if really logged) plus anything in "also"
    const logOf = (id: string) => (e.sx && e.sx[id]) || (id === "climb" && e.climb) || {};
    const hasLog = (id: string) => { const l = logOf(id); return filled(l.min) || filled(l.dist) || !!l.grade || !!l.notes || !!l.effort; };
    for (const id of SPORT_ORDER) {
      if (e.also && e.also[id] === false) continue;
      const claimed = e.type === id && (hasLog(id) || !!(e.sessBy?.[id]?.start || (e.sess && e.sess.start)));
      const also = !!((e.also && e.also[id]) || (id === "run" && e.run) || (id !== e.type && hasLog(id)));
      if (!claimed && !also) continue;
      const l = logOf(id), t = sessTime(e, id, d);
      sports.push(stamp({
        id: `v1-${d}-${id}`, date: d, sport: id, minutes: num(l.min) ?? t.minutes ?? null, distance: num(l.dist),
        ...(l.grade ? { grade: String(l.grade) } : {}), ...(EFF(l.effort) ? { effort: EFF(l.effort) } : {}), ...(l.notes ? { notes: String(l.notes) } : {}),
      }));
    }

    // checklist -> the stretch quest
    if (e.st && Object.values(e.st).some(Boolean)) days.push(stamp({ id: d, quests: { stretch: true } }));
  }

  /* ---------- profile and settings ---------- */
  // no setup in v1: assume only the sports actually logged, like v1 did
  const inferProfile = (): Profile | null => {
    const seen = SPORT_ORDER.filter((id) => sports.some((x) => x.sport === id));
    if (!seen.length && !sessions.length) return null;
    const g = sessions.some((x) => x.where === "gym"), hm = sessions.some((x) => x.where === "home");
    return { sports: seen.map((id) => ({ id, focus: "around" as const, lvl: 1, per: 2, days: [] })), where: g && hm ? "both" : g ? "gym" : "home", kit: { bar: true }, exp: 1, perWeek: 4, minutes: 45, goals: [] };
  };
  let meta: MetaRow | null = null;
  const pr = P.profile;
  const settings: Settings = { ...DEFAULT_SETTINGS, unit: P.unit === "kg" ? "kg" : "lb" };
  if (v1.program) {
    const profile: Profile | null = pr ? {
      sports: (pr.sports || []).filter((s: any) => SPORTS[s.id as SportId]).map((s: any) => ({ id: s.id, focus: s.focus === "for" ? "for" : "around", lvl: +s.lvl || 0, per: +s.per || (s.days || []).length || 2, days: s.days || [] })),
      where: pr.eq === "gym" || pr.eq === "both" ? pr.eq : "home", kit: pr.kit || {}, exp: ([0, 1, 2].includes(+pr.exp) ? +pr.exp : 1) as 0 | 1 | 2,
      perWeek: +pr.freq || 4, minutes: +pr.len || 45, goals: pr.goals || [],
    } : inferProfile();
    meta = stamp({ id: "me", profile, settings });
  }

  return {
    routines: [...routines.values()], exercises: [...custom.values()], sessions, sets, sport_sessions: sports, days, meta,
    summary: { days: allDays.length, sessions: sessions.length, sports: sports.length, routines: routines.size },
  };
}
