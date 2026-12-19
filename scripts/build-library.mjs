/* Turns the data pulled out of the old app (scripts/legacy/legacy-data.json) into the new
   library: one entry per exercise (with version ladders by id) plus workout templates that
   point at exercises by id. Run: node scripts/build-library.mjs */
import fs from "node:fs";

const L = JSON.parse(fs.readFileSync(new URL("./legacy/legacy-data.json", import.meta.url), "utf8"));
const slug = (n) => n.toLowerCase().replace(/\(.*?\)/g, (m) => m.replace(/[()]/g, "")).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const ex = new Map(); // id -> exercise
const GYM_RX = /dumbbell|barbell|cable|machine|bench press|squat rack|trap bar|leg press|lat pulldown|pulldown|kettlebell|ez[- ]bar|smith|deadlift|back squat|front squat|overhead press|hip thrust|leg curl|leg extension|pec deck|landmine|sled|\bweighted\b/i;
const KW = [
  ["fingers", /finger|hangboard|max hang|\bedge\b|mm\)|crimp|half crimp|feet-on hang|feet-assisted hang/i],
  ["grip", /dead hang|farmer|grip|wrist curl|pinch|towel hang|jug|bar hang|\bhang\b/i],
  ["push", /push-?up|press|dip|handstand|pike|planche|pseudo|triceps|chest|fly|lateral raise|shoulder tap/i],
  ["pull", /pull-?up|chin|row|pulldown|lat\b|face pull|curl(?!.*(leg|nordic|wrist))|rear delt|external rotation|y-t-w|scap|front lever|lever/i],
  ["legs", /squat|lunge|deadlift|rdl|calf|leg (press|curl|extension)|hip thrust|step|nordic|jump|split|pistol|bound|hop|pogo|glute|hamstring|adduct|copenhagen|wall sit|cossack|sprint|skater|box/i],
  ["core", /plank|hollow|l-?sit|crunch|leg raise|dead ?bug|pallof|woodchop|\bab\b|rollout|v-up|knee raise|toes to bar|dragon flag|bird dog|superman|anti-rotation|tuck|compression|windshield|russian twist|side bend/i],
  ["wrists", /wrist/i],
];
function groupsFor(name, tplLoad) {
  const g = KW.filter(([, rx]) => rx.test(name)).map(([k]) => k);
  if (g.length) return [...new Set(g)].slice(0, 3);
  const top = Object.entries(tplLoad || {}).filter(([, v]) => v >= 2).map(([k]) => k);
  return top.length ? top : Object.keys(tplLoad || {}).slice(0, 1);
}
function equipFor(name, isGym, need) {
  if (need) return need;
  if (isGym || GYM_RX.test(name)) return GYM_RX.test(name) || isGym ? "gym" : "bodyweight";
  if (/band/i.test(name)) return "band";
  if (/pull-?up|chin-?up|hang|toes to bar|knee raise|lever|muscle-?up/i.test(name) && !/table|towel|door/i.test(name)) return "bar";
  return "bodyweight";
}
function ensure(name, base) {
  const id = slug(name);
  if (!id) return null;
  if (!ex.has(id)) {
    const isGym = !!base.isGym;
    const eq = equipFor(name, isGym && base.weighted !== false, base.need);
    ex.set(id, {
      id, name,
      unit: base.unit || "reps",
      equipment: eq,
      weighted: eq === "gym" && (base.unit || "reps") === "reps" && !/pull-?up|chin-?up|\bdips?\b|push-?up|hang|plank|nordic|jump|hop|bound|pogo|sprint|band|bodyweight/i.test(name),
      side: !!base.side,
      groups: groupsFor(name, base.load),
      easier: [], harder: [], other: [],
      ...(base.inc ? { inc: base.inc } : {}),
    });
  }
  return ex.get(id);
}
function link(x, isGym, load) {
  const main = ensure(x.name, { ...x, isGym, load });
  const ladderBase = { unit: x.unit, side: x.side, isGym, load, inc: x.inc };
  const ids = (arr) => (arr || []).map((n) => ensure(n, ladderBase)).filter(Boolean).map((e) => e.id);
  const e = ids(x.easier), h = ids(x.harder), o = ids(x.other);
  if (!main.easier.length) main.easier = e;
  if (!main.harder.length) main.harder = h;
  for (const id of o) if (!main.other.includes(id) && id !== main.id) main.other.push(id);
  // make the ladder walkable from each rung
  e.forEach((id, i) => { const r = ex.get(id); if (!r.harder.length) r.harder = [main.id, ...h]; if (!r.easier.length) r.easier = e.slice(i + 1); });
  h.forEach((id, i) => { const r = ex.get(id); if (!r.easier.length) r.easier = [...h.slice(0, i).reverse(), main.id, ...e]; if (!r.harder.length) r.harder = h.slice(i + 1); });
  return main.id;
}
function item(x, isGym, load) {
  const exerciseId = link(x, isGym, load);
  const it = { id: x.id, exerciseId, sets: x.sets, min: x.min, max: x.max, pri: x.pri ?? 9 };
  if (x.rest) it.rest = x.rest;
  if (x.half) it.half = true;
  if (x.slots) it.slots = x.slots;
  if (x.need) it.need = x.need;
  if (x.gate) it.gate = x.gate;
  if (x.need) it.alt = x.alt ? item(x.alt, isGym, load) : null;
  return it;
}
const templates = [];
for (const [list, isGym] of [[L.lib.tpl, false], [L.lib.gtpl, true]]) {
  for (const t of list) {
    templates.push({
      id: t.id, title: t.title, kind: t.kind, gym: isGym, ...(t.sport ? { sport: t.sport } : {}),
      load: t.load || {}, warm: t.warm || "", note: t.note || "",
      stretches: (t.st || []).map((s) => ({ name: s.name, amt: s.amt })),
      items: t.ex.map((x) => item(x, isGym, t.load)),
    });
  }
}
// sport add-ons: extra items that attach to general workouts
const addons = {};
for (const [sport, list] of Object.entries(L.ADDONS)) addons[sport] = list.map((x) => item(x, false, {}));
// popular gym lifts people search for even if no template uses them
for (const n of L.GYM_SUGGEST) ensure(n, { isGym: true, unit: "reps", load: {} });
// every guide name becomes searchable too
for (const n of Object.keys(L.guides)) ensure(n, { unit: /hold|hang|plank|sit\b|stretch|balance/i.test(n) ? "sec" : "reps", load: {} });

const guides = {};
for (const [n, g] of Object.entries(L.guides)) guides[slug(n)] = g;

const sports = {};
for (const id of L.SPORT_ORDER) {
  const s = L.SPORTS[id];
  sports[id] = { id, name: s.n, short: s.short, load: s.load, hard: !!s.hard, extra: s.extra || null, stretches: s.st || [], hint: L.SPORT_HINT[id] || "", warmup: L.SPORT_PRE[id] || [] };
}
const out = {
  version: 7,
  exercises: [...ex.values()].sort((a, b) => a.name.localeCompare(b.name)),
  templates, addons, addonTargets: L.ADD_ON, guides, sports, sportOrder: L.SPORT_ORDER,
  sportTemplates: L.SPORT_TPL, startWeights: L.START, goals: L.GOALS,
};
fs.writeFileSync(new URL("../src/data/library.json", import.meta.url), JSON.stringify(out));
console.log(`${out.exercises.length} exercises, ${templates.length} templates, ${Object.keys(guides).length} guides`);
