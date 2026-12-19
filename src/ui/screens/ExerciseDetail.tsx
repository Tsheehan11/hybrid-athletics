import { useData } from "../data";
import { Back } from "../icons";
import { back, href } from "../router";
import { GROUP_LABEL, guide } from "../../data/library";
import { exerciseHistory, fmtSet, readyToLevelUp, setValue } from "../../engine/progression";
import { fmtShort } from "../../engine/dates";

export function ExerciseDetail({ id }: { id: string }) {
  const d = useData();
  const ex = d.exMap.get(id);
  if (!d.ready) return null;
  if (!ex) return <div className="screen"><div className="empty">Exercise not found. <a href={href("workouts")}>Back</a></div></div>;
  const g = guide(ex.id);
  const hist = exerciseHistory(d.history, ex.id).slice(-12).reverse();
  const best = Math.max(0, ...hist.flatMap((p) => p.sets.map((x) => (ex.weighted ? x.weight ?? 0 : setValue(x, ex.unit) ?? 0))));
  const ladder = (ids: string[]) => ids.map((i) => d.exMap.get(i)).filter(Boolean);
  const up = readyToLevelUp(d.history, ex, hist[0] ? Math.max(...hist[0].sets.map((x) => setValue(x, ex.unit) ?? 0)) : 0, 3);
  return (
    <div className="screen">
      <div className="subbar">
        <button className="icon-btn bare" onClick={() => back("#/workouts")} aria-label="Back"><Back size={20} /></button>
        <h1>{ex.name}</h1>
      </div>
      <div className="chips">
        {ex.groups.map((gr) => <span key={gr} className="badge">{GROUP_LABEL[gr]}</span>)}
        <span className="badge no">{ex.equipment === "gym" ? "Gym" : ex.equipment === "bodyweight" ? "Bodyweight" : `Needs ${ex.equipment}`}</span>
        {ex.side && <span className="badge no">Each side</span>}
        {ex.custom && <span className="badge warn">Custom</span>}
      </div>
      {up && <div className="card small" style={{ borderColor: "var(--success)" }}>You've hit the top of the range twice. Ready to try a harder version.</div>}
      {g && (
        <section className="card stack">
          {g.w && <span className="small muted">Works: {g.w}</span>}
          <ol style={{ margin: 0, paddingLeft: 20 }} className="stack">{g.h.map((s, i) => <li key={i}>{s}</li>)}</ol>
          {g.v && <p className="small" style={{ margin: 0 }}>{g.v}</p>}
          {g.m && <p className="small" style={{ margin: 0 }}><b>Common mistake:</b> {g.m}</p>}
          <a className="small" href={`https://www.youtube.com/results?search_query=${encodeURIComponent(ex.name.replace(/\(.*?\)/g, "").trim() + " proper form")}`} target="_blank" rel="noopener noreferrer">Watch a demo</a>
        </section>
      )}
      {(ex.easier.length > 0 || ex.harder.length > 0 || ex.other.length > 0) && (
        <section className="stack">
          <div className="section-head"><h2>Versions</h2></div>
          <div className="card flush">
            {[...ladder(ex.harder).map((e) => ["Harder", e] as const), ...ladder(ex.easier).map((e) => ["Easier", e] as const), ...ladder(ex.other).map((e) => ["Swap", e] as const)].map(([k, e]) => (
              <a key={e!.id + k} className="list-row" href={href("exercise", e!.id)}><span className="grow">{e!.name}</span><span className={`badge ${k === "Harder" ? "warn" : k === "Easier" ? "good" : "no"}`}>{k}</span></a>
            ))}
          </div>
        </section>
      )}
      <section className="stack">
        <div className="section-head"><h2>History</h2>{best > 0 && <span className="tiny muted">Best {best}{ex.unit === "sec" ? " s" : ex.weighted ? ` ${d.settings.unit}` : " reps"}</span>}</div>
        {!hist.length && <div className="card empty">Not logged yet.</div>}
        {!!hist.length && <div className="card flush">{hist.map((p) => (
          <a key={p.sessionId} className="list-row" href={href("session", p.sessionId)}>
            <span className="small muted" style={{ width: 80 }}>{fmtShort(p.date)}</span>
            <span className="grow small num">{p.sets.map((x) => fmtSet(x, ex.unit, ex.weighted)).join(" · ")}</span>
          </a>
        ))}</div>}
      </section>
    </div>
  );
}
