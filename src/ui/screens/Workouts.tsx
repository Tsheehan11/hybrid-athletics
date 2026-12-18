import { useState } from "react";
import { useData } from "../data";
import { SortableList } from "../parts";
import { Play, Plus } from "../icons";
import { href, go } from "../router";
import { newRoutine, reorderRoutines } from "../../db/repo";
import { startRoutine } from "../actions";
import { estimateMinutes } from "../../engine/progression";
import { GROUP_LABEL } from "../../data/library";
import type { Group, Routine } from "../../types";

export function Workouts() {
  const d = useData();
  const [showArchived, setShowArchived] = useState(false);
  const live = d.routines.filter((r) => !r.archived);
  const archived = d.routines.filter((r) => r.archived);
  const groups = (r: Routine) => (Object.entries(r.load) as [Group, number][]).filter(([, v]) => v >= 1.5).map(([g]) => GROUP_LABEL[g]).slice(0, 3).join(", ");
  const est = (r: Routine) => estimateMinutes(r.items.map((item) => ({ item, ex: d.exMap.get(item.exerciseId)! })).filter((x) => x.ex), r.gym);

  return (
    <div className="screen with-nav">
      <header className="topbar">
        <h1>Workouts</h1>
        <button className="btn primary small" onClick={async () => go("routine", await newRoutine())}><Plus size={16} /> New</button>
      </header>
      <button className="btn block" onClick={() => void startRoutine(d, undefined)}><Play size={18} /> {d.open ? "Resume workout" : "Start an empty workout"}</button>

      <div className="section-head"><h2>My routines</h2><span className="tiny muted">Drag to reorder</span></div>
      {!live.length && <div className="card empty">No routines yet. Tap New to build one.</div>}
      <div className="stack">
        <SortableList items={live} onReorder={(ids) => void reorderRoutines([...ids, ...archived.map((r) => r.id)])} render={(r, handle, dragging) => (
          <div className="card row" style={{ padding: "10px 12px", gap: 8, borderColor: dragging ? "var(--accent)" : undefined }}>
            {handle}
            <a href={href("routine", r.id)} className="grow stack" style={{ gap: 2, textDecoration: "none", color: "inherit", minWidth: 0 }}>
              <span className="bold" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.name}</span>
              <span className="tiny muted">{r.gym ? "Gym" : "Home"} · {r.items.length} exercises · ~{est(r)} min{groups(r) ? ` · ${groups(r)}` : ""}</span>
            </a>
            <button className="icon-btn" onClick={() => void startRoutine(d, r)} aria-label={`Start ${r.name}`}><Play size={18} /></button>
          </div>
        )} />
      </div>

      {!!archived.length && (
        <button className="btn ghost" onClick={() => setShowArchived((s) => !s)}>{showArchived ? "Hide" : "Show"} {archived.length} archived</button>
      )}
      {showArchived && (
        <div className="card flush">
          {archived.map((r) => <a key={r.id} className="list-row" href={href("routine", r.id)}><span className="grow">{r.name}</span><span className="tiny muted">Archived</span></a>)}
        </div>
      )}
    </div>
  );
}
