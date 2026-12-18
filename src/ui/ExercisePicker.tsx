import { useMemo, useState } from "react";
import { Sheet, Seg } from "./parts";
import { useData } from "./data";
import { Plus, Search } from "./icons";
import { GROUP_LABEL, searchExercises } from "../data/library";
import { createExercise, exerciseById } from "../db/repo";
import { lastTime, fmtSet } from "../engine/progression";
import type { Equipment, Exercise, Group, Unit } from "../types";
import { GROUPS } from "../types";

type Filter = "all" | "recent" | "bodyweight" | "gym" | "custom" | Group;

/* Strong/Hevy style: type to search, filter with chips, tick several, add them in one go.
   single = swap mode: picking one closes the sheet. */
export function ExercisePicker({ title, single, onPick, onClose, exclude = [] }: {
  title: string; single?: boolean; onPick: (ex: Exercise[]) => void; onClose: () => void; exclude?: string[];
}) {
  const { exercises, history, today } = useData();
  const [q, setQ] = useState("");
  const [f, setF] = useState<Filter>("all");
  const [picked, setPicked] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const recentIds = useMemo(() => {
    const seen: string[] = [];
    for (let i = history.sessions.length - 1; i >= 0 && seen.length < 40; i--)
      for (const e of history.sessions[i].entries) if (!seen.includes(e.exerciseId)) seen.push(e.exerciseId);
    return seen;
  }, [history]);

  const results = useMemo(() => {
    const ex = new Set(exclude);
    const pass = (e: Exercise) => {
      if (ex.has(e.id)) return false;
      if (f === "all") return true;
      if (f === "recent") return recentIds.includes(e.id);
      if (f === "bodyweight") return e.equipment !== "gym";
      if (f === "gym") return e.equipment === "gym";
      if (f === "custom") return !!e.custom;
      return e.groups.includes(f);
    };
    let list = searchExercises(exercises, q, pass);
    if (!q.trim()) {
      // with no search text, show what you actually do first
      const rank = (e: Exercise) => { const i = recentIds.indexOf(e.id); return i < 0 ? 999 : i; };
      list = [...list].sort((a, b) => rank(a) - rank(b));
    }
    return list.slice(0, 80);
  }, [exercises, q, f, recentIds, exclude]);

  const toggle = (e: Exercise) => {
    if (single) { onPick([e]); onClose(); return; }
    setPicked((p) => (p.includes(e.id) ? p.filter((x) => x !== e.id) : [...p, e.id]));
  };
  const confirm = () => {
    const by = new Map(exercises.map((e) => [e.id, e]));
    onPick(picked.map((id) => by.get(id)!).filter(Boolean));
    onClose();
  };

  if (creating) return <CreateExercise name={q} onCancel={() => setCreating(false)} onMade={(e) => { if (single) { onPick([e]); onClose(); } else { setPicked((p) => [...p, e.id]); setCreating(false); setQ(""); } }} />;

  const chips: [Filter, string][] = [["all", "All"], ["recent", "Recent"], ["bodyweight", "Bodyweight"], ["gym", "Gym"], ...GROUPS.map((g) => [g, GROUP_LABEL[g]] as [Filter, string]), ["custom", "Custom"]];
  return (
    <Sheet title={title} onClose={onClose} action={!single && <button className="btn primary small" disabled={!picked.length} onClick={confirm}>Add{picked.length ? ` (${picked.length})` : ""}</button>}>
      <label className="row card" style={{ padding: "0 12px", minHeight: 46 }}>
        <Search size={18} />
        <span className="sr">Search exercises</span>
        <input className="grow" style={{ border: 0, outline: 0, background: "transparent", fontSize: 16, minHeight: 44 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search exercises" autoFocus enterKeyHint="search" />
      </label>
      <div className="chips">{chips.map(([k, l]) => <button key={k} className="chip" aria-pressed={f === k} onClick={() => setF(k)}>{l}</button>)}</div>
      <div className="card flush">
        {results.map((e) => {
          const on = picked.includes(e.id);
          const last = lastTime(history, e.id, today);
          const meta = [e.groups.map((g) => GROUP_LABEL[g]).join(", "), e.equipment === "gym" ? "Gym" : e.equipment === "bodyweight" ? "Bodyweight" : `Needs ${e.equipment}`, last ? `last ${fmtSet(last.sets.at(-1), e.unit, e.weighted)}` : ""].filter(Boolean).join(" · ");
          return (
            <button key={e.id} className="list-row" style={{ background: on ? "var(--accent-soft)" : undefined }} onClick={() => toggle(e)} aria-pressed={single ? undefined : on}>
              <span className="thumb" style={{ background: e.equipment === "gym" ? "var(--tint-a)" : e.groups.includes("grip") || e.groups.includes("fingers") ? "var(--tint-b)" : undefined }}>{e.name[0]}</span>
              <span className="grow stack" style={{ gap: 2 }}>
                <span className="bold">{e.name}</span>
                <span className="tiny muted">{meta}</span>
              </span>
              {!single && <span className={`check${on ? " on" : ""}`}>{on && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" aria-hidden="true"><path d="M4 12l5 5L20 6" /></svg>}</span>}
            </button>
          );
        })}
        {!results.length && <div className="empty">No match for "{q}".</div>}
      </div>
      <button className="btn block" style={{ borderStyle: "dashed", borderColor: "var(--dashed)", color: "var(--accent)" }} onClick={() => setCreating(true)}>
        <Plus size={18} /> {q.trim() ? `Create "${q.trim()}"` : "Create a custom exercise"}
      </button>
    </Sheet>
  );
}

function CreateExercise({ name, onCancel, onMade }: { name: string; onCancel: () => void; onMade: (e: Exercise) => void }) {
  const [n, setN] = useState(name.trim());
  const [unit, setUnit] = useState<Unit>("reps");
  const [eq, setEq] = useState<Equipment>("bodyweight");
  const [groups, setGroups] = useState<Group[]>([]);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!n.trim()) return;
    setBusy(true);
    const id = await createExercise({ name: n.trim(), unit, equipment: eq, weighted: eq === "gym" && unit === "reps", side: false, groups, easier: [], harder: [], other: [] });
    const e = await exerciseById(id);
    if (e) onMade(e);
  };
  return (
    <Sheet title="New exercise" onClose={onCancel} action={<button className="btn primary small" disabled={!n.trim() || busy} onClick={save}>Save</button>}>
      <label className="field">Name<input className="input" value={n} onChange={(e) => setN(e.target.value)} placeholder="e.g. Ring dips" autoFocus /></label>
      <div className="field">Logged as<Seg label="Logged as" value={unit} onChange={setUnit} options={[["reps", "Reps"], ["sec", "Time"]]} /></div>
      <div className="field">Equipment<Seg label="Equipment" value={eq} onChange={setEq} options={[["bodyweight", "Bodyweight"], ["bar", "Bar"], ["band", "Band"], ["gym", "Weights"]]} /></div>
      <div className="field">Muscles worked
        <div className="chips">{GROUPS.map((g) => <button key={g} className="chip" aria-pressed={groups.includes(g)} onClick={() => setGroups((a) => (a.includes(g) ? a.filter((x) => x !== g) : [...a, g]))}>{GROUP_LABEL[g]}</button>)}</div>
      </div>
      <p className="small muted" style={{ margin: 0 }}>Muscles feed the fatigue engine and your pet's stats. Weights logs weight and reps.</p>
    </Sheet>
  );
}
