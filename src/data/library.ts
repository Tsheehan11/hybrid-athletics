import raw from "./library.json";
import type { Exercise, Group, Guide, Load, SportId, Template, TemplateItem } from "../types";

export interface Sport {
  id: SportId; name: string; short: string; load: Load; hard: boolean; hint: string;
  extra: { k: "grade" | "dist"; l: string; ph: string; num?: number } | null;
  stretches: { name: string; amt: string }[];
  warmup: { name: string; amt: string }[];
}

const R = raw as unknown as {
  version: number;
  exercises: Exercise[];
  templates: Template[];
  addons: Record<SportId, TemplateItem[]>;
  addonTargets: Record<string, string[]>;
  guides: Record<string, Guide>;
  sports: Record<SportId, Sport>;
  sportOrder: SportId[];
  sportTemplates: Record<SportId, { h?: string[]; g?: string[]; around?: string[]; opt?: string[] }>;
  startWeights: Record<string, number>;
  goals: [string, string][];
};

export const LIB_VERSION = R.version;
export const LIBRARY: Exercise[] = R.exercises;
export const TEMPLATES: Template[] = R.templates;
export const ADDONS = R.addons;
export const ADDON_TARGETS = R.addonTargets;
export const SPORTS = R.sports;
export const SPORT_ORDER = R.sportOrder;
export const SPORT_TEMPLATES = R.sportTemplates;
export const START_WEIGHTS = R.startWeights;
export const GOALS = R.goals;

const byId = new Map(LIBRARY.map((e) => [e.id, e]));
const tplById = new Map(TEMPLATES.map((t) => [t.id, t]));
export const libExercise = (id: string) => byId.get(id);
export const template = (id: string) => tplById.get(id);
export const guide = (id: string): Guide | null => R.guides[id] ?? null;

export const GROUP_LABEL: Record<Group, string> = {
  push: "Push", pull: "Pull", legs: "Legs", core: "Core", grip: "Grip", fingers: "Fingers", wrists: "Wrists",
};

export function slugify(name: string) {
  return name.toLowerCase().replace(/[()]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/* Search ranks: exact > starts with > word starts with > contains, then shorter names first. */
export function searchExercises(all: Exercise[], q: string, filter: (e: Exercise) => boolean = () => true): Exercise[] {
  const s = q.trim().toLowerCase();
  const scored: [number, Exercise][] = [];
  for (const e of all) {
    if (!filter(e)) continue;
    if (!s) { scored.push([0, e]); continue; }
    const n = e.name.toLowerCase();
    let sc = -1;
    if (n === s) sc = 100;
    else if (n.startsWith(s)) sc = 80;
    else if (n.split(/[\s,()-]+/).some((w) => w.startsWith(s))) sc = 60;
    else if (n.includes(s)) sc = 40;
    else if (s.split(/\s+/).every((w) => n.includes(w))) sc = 30;
    if (sc >= 0) scored.push([sc, e]);
  }
  return scored.sort((a, b) => b[0] - a[0] || a[1].name.length - b[1].name.length || a[1].name.localeCompare(b[1].name)).map((x) => x[1]);
}
