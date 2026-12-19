import type { Profile, Routine, RoutineItem, Template, TemplateItem } from "../types";
import { ADDONS, ADDON_TARGETS, SPORT_TEMPLATES, TEMPLATES, libExercise, template } from "../data/library";
import { estimateMinutes } from "./progression";

/* Builds a person's starting routines from the library templates and their profile.
   Safety rules live here and are never learned: finger work needs a year of climbing,
   beginners get one set less, and missing kit swaps to the listed home alternative. */

export const fingerGateOK = (P: Profile) => (P.sports.find((s) => s.id === "climb")?.lvl || 0) >= 1;

export function resolveItems(t: Template, P: Profile): RoutineItem[] {
  const out: TemplateItem[] = [];
  for (const x0 of t.items) {
    let x: TemplateItem | null | undefined = x0;
    if (x.gate === "fingers" && !fingerGateOK(P)) {
      // under a year of climbing: no max hangs. Same swaps as v1.
      if (t.gym) x = { ...x, exerciseId: "bodyweight-hang-30-45-mm-edge", sets: 3, min: 10, max: 10, rest: "2 min", gate: undefined, need: undefined };
      else if (P.kit.board) x = { ...x, exerciseId: "feet-on-hangs-20-mm", sets: 2, min: 10, max: 10, rest: "2 min", gate: undefined, need: undefined };
      else continue;
    }
    if (!t.gym && x.need && !P.kit[x.need]) x = x.alt;
    if (!x) continue;
    out.push({ ...x });
  }
  const items = out.map((x) => ({
    id: x.id, exerciseId: x.exerciseId, min: x.min, max: x.max, ...(x.rest ? { rest: x.rest } : {}),
    sets: P.exp === 0 && !x.slots ? Math.max(2, x.sets - 1) : x.sets,
    pri: x.pri,
  }));
  // trim the lowest-priority items until the estimate fits the session length (keep at least 3)
  const est = (a: typeof items) => estimateMinutes(a.map((item) => ({ item, ex: libExercise(item.exerciseId)! })).filter((z) => z.ex), t.gym);
  while (P.minutes && items.length > 3 && est(items) > P.minutes + 5) {
    let w = 0;
    items.forEach((x, j) => { if (x.pri > items[w].pri) w = j; });
    items.splice(w, 1);
  }
  return items.map(({ pri: _p, ...rest }) => rest);
}

function addSportAddons(t: Template, P: Profile, items: RoutineItem[]) {
  for (const s of P.sports) {
    for (const a of ADDONS[s.id] || []) {
      if (!(ADDON_TARGETS[a.id] || []).includes(t.id)) continue;
      if (items.some((i) => i.exerciseId === a.exerciseId) || items.length >= 9) continue;
      let x: TemplateItem | null | undefined = a;
      if (x.need && !P.kit[x.need]) x = x.alt;
      if (!x) continue;
      items.push({ id: x.id, exerciseId: x.exerciseId, sets: x.sets, min: x.min, max: x.max, ...(x.rest ? { rest: x.rest } : {}) });
      if (items.filter((i) => i.id.startsWith("a")).length >= 2) return;
    }
  }
}

export function templatesFor(P: Profile): Template[] {
  const ids = new Set<string>();
  const home = P.where !== "gym", gym = P.where !== "home";
  if (home) ["push", "legs", "core", "full", "skills", "mob"].forEach((i) => ids.add(i));
  if (gym) ["g-lower", "g-push", "g-pull", "g-full"].forEach((i) => ids.add(i));
  for (const s of P.sports) {
    const m = SPORT_TEMPLATES[s.id];
    if (!m) continue;
    if (s.focus === "for") { if (home) (m.h || []).forEach((i) => ids.add(i)); if (gym) (m.g || []).forEach((i) => ids.add(i)); }
    (m.around || []).forEach((i) => { const t = template(i); if (t && (t.gym ? gym : home)) ids.add(i); });
  }
  if (P.sports.length && home) ids.add("c-antag");
  if (!P.sports.some((s) => s.id === "climb")) ids.delete("c-antag");
  return TEMPLATES.filter((t) => ids.has(t.id));
}

export function buildRoutines(P: Profile, now = Date.now()): Routine[] {
  return templatesFor(P).map((t, i) => {
    const items = resolveItems(t, P);
    if (!t.gym && !t.sport) addSportAddons(t, P, items);
    return {
      id: `r-${t.id}`, updatedAt: now, dirty: 1 as const, name: t.title, kind: t.kind, gym: t.gym, load: t.load,
      ...(t.sport ? { sport: t.sport } : {}), templateId: t.id, warm: t.warm, note: t.note, stretches: t.stretches, items, position: i,
    };
  });
}

export const DEFAULT_PROFILE: Profile = { sports: [], where: "home", kit: { bar: true }, exp: 1, perWeek: 4, minutes: 45, goals: [] };
