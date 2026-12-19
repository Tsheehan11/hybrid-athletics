import { useEffect, useRef, useState } from "react";
import { useData } from "../data";
import { ExercisePicker } from "../ExercisePicker";
import { Seg, Sheet, SortableList, toast } from "../parts";
import { Back, Play, Plus, Swap, Trash } from "../icons";
import { back, go, href } from "../router";
import { deleteRoutine, itemFor, loadFromItems, saveRoutine } from "../../db/repo";
import { startRoutine } from "../actions";
import { estimateMinutes } from "../../engine/progression";
import type { Kind, Routine, RoutineItem } from "../../types";

/* Edits save as you go (no save button to forget). */
export function RoutineEditor({ id }: { id: string }) {
  const d = useData();
  const stored = d.routines.find((r) => r.id === id);
  const [r, setR] = useState<Routine | null>(stored || null);
  const [picker, setPicker] = useState<null | "add" | { swap: string }>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const loaded = useRef(false);
  useEffect(() => { if (stored && !loaded.current) { setR(stored); loaded.current = true; } }, [stored]);

  if (!d.ready) return null;
  if (!r) return <div className="screen"><div className="empty">Routine not found. <a href={href("workouts")}>Back</a></div></div>;

  const update = (patch: Partial<Routine>) => {
    const next = { ...r, ...patch };
    // keep the fatigue load in step with the exercises for routines you build yourself
    if (patch.items && !next.templateId) next.load = loadFromItems(next.items.map((i) => ({ ex: d.exMap.get(i.exerciseId) })));
    setR(next);
    void saveRoutine(next);
  };
  const setItem = (iid: string, patch: Partial<RoutineItem>) => update({ items: r.items.map((i) => (i.id === iid ? { ...i, ...patch } : i)) });
  const est = estimateMinutes(r.items.map((item) => ({ item, ex: d.exMap.get(item.exerciseId)! })).filter((x) => x.ex), r.gym);

  return (
    <div className="screen">
      <div className="subbar">
        <button className="icon-btn bare" onClick={() => back("#/workouts")} aria-label="Back"><Back size={20} /></button>
        <h1 className="sr">Edit routine</h1>
        <span className="grow" />
        <button className="btn primary small" onClick={() => void startRoutine(d, r)}><Play size={16} /> Start</button>
      </div>
      <input className="input" aria-label="Routine name" value={r.name} onChange={(e) => update({ name: e.target.value })} style={{ fontSize: 20, fontWeight: 700 }} />
      <div className="row" style={{ gap: 8 }}>
        <div className="grow"><Seg label="Where" value={r.gym ? "gym" : "home"} onChange={(v) => update({ gym: v === "gym" })} options={[["home", "Home"], ["gym", "Gym"]]} /></div>
        <select className="input" style={{ width: "auto" }} aria-label="Kind" value={r.kind} onChange={(e) => update({ kind: e.target.value as Kind })}>
          <option value="strength">Strength</option><option value="skill">Skill</option><option value="conditioning">Conditioning</option><option value="light">Light</option><option value="recovery">Recovery</option>
        </select>
      </div>
      <span className="small muted">{r.items.length} exercises · about {est} min{r.note ? ` · ${r.note}` : ""}</span>

      <div className="stack" style={{ gap: 10 }}>
        <SortableList items={r.items} onReorder={(ids) => update({ items: ids.map((i) => r.items.find((x) => x.id === i)!) })} render={(it, handle, dragging) => {
          const ex = d.exMap.get(it.exerciseId);
          const unit = ex?.unit === "sec" ? "s" : "reps";
          return (
            <div className={`entry${dragging ? " dragging" : ""}`}>
              <div className="row" style={{ gap: 6 }}>
                {handle}
                <h2><a href={href("exercise", it.exerciseId)} style={{ color: "inherit", textDecoration: "none" }}>{ex?.name || "Unknown exercise"}</a></h2>
                <button className="btn soft small" onClick={() => setPicker({ swap: it.id })}><Swap size={16} /> Swap</button>
                <button className="icon-btn bare" aria-label={`Remove ${ex?.name}`} onClick={() => update({ items: r.items.filter((x) => x.id !== it.id) })}><Trash size={18} /></button>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <Num label="Sets" value={it.sets} onChange={(v) => setItem(it.id, { sets: Math.max(1, Math.min(10, v)) })} />
                <Num label={`Min ${unit}`} value={it.min} onChange={(v) => setItem(it.id, { min: Math.max(1, v), max: Math.max(v, it.max) })} />
                <Num label={`Max ${unit}`} value={it.max} onChange={(v) => setItem(it.id, { max: Math.max(it.min, v) })} />
                <label className="field" style={{ flex: 1.3 }}>Rest<input className="input" value={it.rest || ""} placeholder="90 s" onChange={(e) => setItem(it.id, { rest: e.target.value })} /></label>
              </div>
            </div>
          );
        }} />
      </div>

      <button className="btn primary block" onClick={() => setPicker("add")}><Plus size={18} /> Add exercises</button>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <button className="btn ghost" onClick={() => { update({ archived: !r.archived }); toast(r.archived ? "Back in your routines" : "Archived. It won't be suggested."); }}>{r.archived ? "Unarchive" : "Archive"}</button>
        <button className="btn ghost danger" onClick={() => setConfirmDelete(true)}><Trash size={16} /> Delete</button>
      </div>

      {picker === "add" && <ExercisePicker title="Add exercises" exclude={r.items.map((i) => i.exerciseId)} onClose={() => setPicker(null)}
        onPick={(exs) => update({ items: [...r.items, ...exs.map(itemFor)] })} />}
      {picker && typeof picker === "object" && <ExercisePicker title="Swap exercise" single onClose={() => setPicker(null)}
        onPick={([ex]) => setItem(picker.swap, { exerciseId: ex.id })} />}
      {confirmDelete && (
        <Sheet title={`Delete ${r.name}?`} onClose={() => setConfirmDelete(false)}>
          <p style={{ margin: 0 }}>Workouts you've already logged with it stay in your history.</p>
          <button className="btn block danger" onClick={async () => { await deleteRoutine(r.id); go("workouts"); }}><Trash size={18} /> Delete routine</button>
        </Sheet>
      )}
    </div>
  );
}

function Num({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const [s, setS] = useState(String(value));
  useEffect(() => setS(String(value)), [value]);
  return (
    <label className="field" style={{ flex: 1 }}>{label}
      <input className="input num" inputMode="numeric" value={s} onChange={(e) => setS(e.target.value)}
        onBlur={() => { const n = parseInt(s, 10); if (isFinite(n)) onChange(n); else setS(String(value)); }} style={{ textAlign: "center", padding: "10px 4px" }} />
    </label>
  );
}
