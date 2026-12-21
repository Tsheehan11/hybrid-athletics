/* Shared data shapes. Everything stored is plain JSON so it syncs as rows and exports as a backup. */

export type Group = "push" | "pull" | "legs" | "core" | "grip" | "fingers" | "wrists";
export const GROUPS: Group[] = ["push", "pull", "legs", "core", "grip", "fingers", "wrists"];
export type Load = Partial<Record<Group, number>>;

export type Unit = "reps" | "sec";
export type Equipment = "bodyweight" | "bar" | "band" | "board" | "gym";
export type Kind = "strength" | "skill" | "conditioning" | "light" | "recovery";
export type Effort = "easy" | "normal" | "hard";
export type SportId = "climb" | "run" | "cycle" | "swim" | "field" | "court" | "racket" | "hockey" | "martial" | "ski";

/* ---------- library (shipped with the app, read-only) ---------- */
export interface Exercise {
  id: string;
  name: string;
  unit: Unit;
  equipment: Equipment;
  /** weighted lift: log weight and reps */
  weighted: boolean;
  side: boolean;
  groups: Group[];
  easier: string[]; // exercise ids, closest first
  harder: string[];
  other: string[];
  /** weight step for progression, in the person's unit */
  inc?: number;
  custom?: boolean;
}

export interface Guide { w?: string; h: string[]; m?: string; v?: string | null; base?: string | null }

/** One line of a routine: which exercise, and the target. */
export interface RoutineItem {
  id: string; // stable within the routine
  exerciseId: string;
  sets: number;
  min: number;
  max: number;
  rest?: string;
  note?: string;
}

/** Library templates carry extra build-time fields (equipment fallbacks, the finger gate, priority). */
export interface TemplateItem extends RoutineItem {
  pri: number;
  half?: boolean;
  slots?: number;
  need?: "bar" | "band" | "board";
  alt?: TemplateItem | null;
  gate?: "fingers";
}
export interface Template {
  id: string;
  title: string;
  kind: Kind;
  gym: boolean;
  sport?: SportId;
  load: Load;
  warm?: string;
  note?: string;
  stretches: { name: string; amt: string }[];
  items: TemplateItem[];
}

/* ---------- the person's own data (synced rows) ---------- */
export interface Row {
  id: string;
  updatedAt: number; // ms, set on every local change
  deleted?: boolean;
  /** 1 while the change has not reached the server */
  dirty?: 0 | 1;
}

export interface Routine extends Row {
  name: string;
  kind: Kind;
  gym: boolean;
  load: Load;
  sport?: SportId;
  templateId?: string;
  warm?: string;
  note?: string;
  stretches: { name: string; amt: string }[];
  items: RoutineItem[];
  position: number;
  archived?: boolean;
}

export interface CustomExercise extends Row, Omit<Exercise, "id" | "custom"> {}

export interface SessionEntry {
  id: string;
  exerciseId: string;
  name: string; // kept so history reads right even if the exercise is renamed
  unit: Unit;
  weighted: boolean;
  target?: { sets: number; min: number; max: number };
  rest?: string;
}

export interface Session extends Row {
  date: string; // YYYY-MM-DD, local
  routineId?: string;
  title: string;
  where: "home" | "gym";
  load: Load; // snapshot of the routine's load, so old sessions keep their meaning
  kind: Kind;
  startedAt?: number;
  endedAt?: number;
  minutes?: number;
  effort?: Effort;
  entries: SessionEntry[];
  /** what the app suggested that day, for learning preferences */
  suggested?: string;
  source?: "legacy";
}

export interface SetRow extends Row {
  sessionId: string;
  entryId: string;
  idx: number;
  weight?: number | null;
  reps?: number | null;
  seconds?: number | null;
  done: boolean;
}

export interface SportSession extends Row {
  date: string;
  sport: SportId;
  minutes?: number | null;
  distance?: number | null;
  grade?: string;
  effort?: Effort;
  notes?: string;
}

export interface DayRow extends Row {
  /** id is the date */
  quests: Record<string, boolean>;
}

export interface ProfileSport { id: SportId; focus: "for" | "around"; lvl: number; per: number; days: number[] }
export interface Profile {
  sports: ProfileSport[];
  where: "home" | "gym" | "both";
  kit: { bar?: boolean; band?: boolean; board?: boolean };
  exp: 0 | 1 | 2;
  perWeek: number;
  minutes: number;
  goals: string[];
}

export interface Settings {
  unit: "kg" | "lb";
  theme: "system" | "ocean" | "dark-ocean";
  petName: string;
  background: string;
  restSeconds: number;
  dailyExtras: string[]; // custom daily quests
  dailyStretches?: string[]; // daily stretches after swaps; empty or missing = suggested from the profile
}

/** single row holding profile, settings and pet cosmetics */
export interface MetaRow extends Row {
  profile: Profile | null;
  settings: Settings;
}

/** One row per day on this device: what Today suggested the first time it opened, and the first workout started that
    day. Kept so engine changes can be measured later. Never synced and not in backups. */
export interface SuggestionLog {
  date: string; // YYYY-MM-DD, local; the key
  at: number; // when the suggestion was first shown
  home: { routineId: string; score: number } | null;
  gym: { routineId: string; score: number } | null;
  ranked: { id: string; score: number }[]; // every home routine, best first
  tired: boolean;
  behind: boolean;
  sports: { id: SportId; verdict: "good" | "easy" | "no" }[];
  started?: SuggestionOutcome;
}
export interface SuggestionOutcome {
  at: number;
  sessionId: string;
  routineId?: string;
  /** took the home or gym pick, chose another routine, or started an empty workout */
  took: "home" | "gym" | "other" | "empty";
}
