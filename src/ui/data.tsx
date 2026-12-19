import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db/db";
import { DEFAULT_SETTINGS } from "../db/defaults";
import { LIBRARY } from "../data/library";
import { buildHistory, type History } from "../engine/history";
import { todayKey } from "../engine/dates";
import type { CustomExercise, DayRow, Exercise, MetaRow, Profile, Routine, Session, SetRow, Settings, SportSession } from "../types";

/* Everything the screens read, from IndexedDB, live. A person's data is small, so one live query
   per table plus a memoised history index is plenty. */
export interface Data {
  ready: boolean;
  routines: Routine[];
  sessions: Session[];
  sets: SetRow[];
  sports: SportSession[];
  days: DayRow[];
  meta: MetaRow | null;
  profile: Profile | null;
  settings: Settings;
  exercises: Exercise[];
  exMap: Map<string, Exercise>;
  history: History;
  today: string;
  /** an unfinished workout, if one is open */
  open: Session | null;
}

const Ctx = createContext<Data | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const routines = useLiveQuery(() => db.routines.toArray(), []);
  const sessions = useLiveQuery(() => db.sessions.toArray(), []);
  const sets = useLiveQuery(() => db.sets.toArray(), []);
  const sports = useLiveQuery(() => db.sport_sessions.toArray(), []);
  const days = useLiveQuery(() => db.days.toArray(), []);
  const meta = useLiveQuery(() => db.meta.get("me").then((m) => m ?? null), []);
  const custom = useLiveQuery(() => db.exercises.toArray(), []);
  const [today, setToday] = useState(todayKey());
  useEffect(() => {
    const t = setInterval(() => setToday(todayKey()), 60_000);
    return () => clearInterval(t);
  }, []);

  const value = useMemo<Data>(() => {
    const ready = !!(routines && sessions && sets && sports && days && custom && meta !== undefined);
    const mine = (custom || []).filter((e: CustomExercise) => !e.deleted).map((e) => ({ ...e, custom: true }) as Exercise);
    const exercises = [...LIBRARY, ...mine];
    const ss = (sessions || []).filter((s) => !s.deleted);
    const history = buildHistory(ss, sets || [], sports || []);
    return {
      ready,
      routines: (routines || []).filter((r) => !r.deleted).sort((a, b) => a.position - b.position),
      sessions: ss,
      sets: (sets || []).filter((x) => !x.deleted),
      sports: (sports || []).filter((s) => !s.deleted),
      days: (days || []).filter((d) => !d.deleted),
      meta: meta || null,
      profile: meta?.profile || null,
      settings: { ...DEFAULT_SETTINGS, ...(meta?.settings || {}) },
      exercises,
      exMap: new Map(exercises.map((e) => [e.id, e])),
      history,
      today,
      open: ss.filter((s) => !s.endedAt && s.source !== "legacy").sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0))[0] || null,
    };
  }, [routines, sessions, sets, sports, days, meta, custom, today]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData(): Data {
  const v = useContext(Ctx);
  if (!v) throw new Error("useData outside DataProvider");
  return v;
}
