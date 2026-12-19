import { useMemo, useState } from "react";
import { useData } from "../data";
import { Sheet } from "../parts";
import { Back, Plus, Trash } from "../icons";
import { back, go, href } from "../router";
import { LogSport } from "./LogSport";
import { addDays, fmtLong, fmtShort, mondayOf } from "../../engine/dates";
import { fmtSet } from "../../engine/progression";
import { SPORTS } from "../../data/library";
import { deleteSession, saveSession } from "../../db/repo";
import type { SportSession } from "../../types";

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export function History() {
  const d = useData();
  const [logging, setLogging] = useState(false);
  const [editing, setEditing] = useState<SportSession | null>(null);
  const weeks = useMemo(() => {
    const items = [
      ...d.history.sessions.filter((s) => s.endedAt || s.source === "legacy").map((s) => ({ kind: "w" as const, date: s.date, s })),
      ...d.history.sportSessions.map((s) => ({ kind: "s" as const, date: s.date, s })),
    ].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const by = new Map<string, typeof items>();
    for (const it of items) { const k = mondayOf(it.date); by.set(k, [...(by.get(k) || []), it]); }
    return [...by.entries()];
  }, [d.history]);

  // this week at a glance
  const strip = Array.from({ length: 7 }, (_, i) => addDays(mondayOf(d.today), i));

  return (
    <div className="screen with-nav">
      <header className="topbar">
        <h1>History</h1>
        <button className="btn primary small" onClick={() => setLogging(true)}><Plus size={16} /> Log sport</button>
      </header>
      <div className="card" style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 4, padding: 10 }}>
        {strip.map((k) => {
          const w = d.history.sessionsOn(k).length, s = d.history.sportsOn(k).length;
          return (
            <div key={k} className="stack" style={{ alignItems: "center", gap: 4 }}>
              <span className="tiny muted">{fmtShort(k).slice(0, 2)}</span>
              <span style={{ width: 28, height: 28, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700,
                background: w ? "var(--accent)" : s ? "var(--success)" : k === d.today ? "var(--accent-soft)" : "var(--line2)", color: w ? "var(--on-accent)" : s ? "var(--on-success)" : "var(--faint)" }}>
                {Number(k.slice(8))}
              </span>
            </div>
          );
        })}
      </div>
      {!weeks.length && <div className="card empty">Nothing logged yet.</div>}
      {weeks.map(([mon, items]) => (
        <section key={mon} className="stack">
          <div className="section-head"><h2>Week of {fmtShort(mon).slice(4)}</h2><span className="tiny muted">{plural(items.filter((i) => i.kind === "w").length, "workout")} · {plural(items.filter((i) => i.kind === "s").length, "sport session")}</span></div>
          <div className="card flush">
            {items.map((it) => it.kind === "w" ? (
              <a key={it.s.id} className="list-row" href={href("session", it.s.id)}>
                <span className="thumb" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>{it.s.where === "gym" ? "G" : "H"}</span>
                <span className="grow stack" style={{ gap: 2 }}><span className="bold">{it.s.title}</span><span className="tiny muted">{fmtShort(it.date)} · {plural(d.history.setsOf(it.s.id).filter((x) => x.done).length, "set")}{it.s.minutes ? ` · ${it.s.minutes} min` : ""}{it.s.effort ? ` · ${it.s.effort}` : ""}</span></span>
              </a>
            ) : (
              <button key={it.s.id} className="list-row" onClick={() => setEditing(it.s)}>
                <span className="thumb" style={{ background: "var(--success-soft)", color: "var(--success)" }}>{SPORTS[it.s.sport].short[0]}</span>
                <span className="grow stack" style={{ gap: 2 }}><span className="bold">{SPORTS[it.s.sport].name.split(" /")[0]}</span><span className="tiny muted">{fmtShort(it.date)}{it.s.minutes ? ` · ${it.s.minutes} min` : ""}{it.s.grade ? ` · ${it.s.grade}` : ""}{it.s.distance ? ` · ${it.s.distance}` : ""}{it.s.effort ? ` · ${it.s.effort}` : ""}</span></span>
              </button>
            ))}
          </div>
        </section>
      ))}
      {logging && <LogSport onClose={() => setLogging(false)} />}
      {editing && <LogSport existing={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

export function SessionDetail({ id }: { id: string }) {
  const d = useData();
  const s = d.sessions.find((x) => x.id === id);
  const [confirm, setConfirm] = useState(false);
  if (!d.ready) return null;
  if (!s) return <div className="screen"><div className="empty">Not found. <a href={href("history")}>Back</a></div></div>;
  const sets = d.history.setsOf(s.id);
  return (
    <div className="screen">
      <div className="subbar">
        <button className="icon-btn bare" onClick={() => back("#/history")} aria-label="Back"><Back size={20} /></button>
        <h1>{s.title}</h1>
      </div>
      <span className="small muted">{fmtLong(s.date)} · {s.where === "gym" ? "Gym" : "Home"}{s.minutes ? ` · ${s.minutes} min` : ""}{s.effort ? ` · felt ${s.effort}` : ""}</span>
      {s.entries.map((e) => {
        const es = sets.filter((x) => x.entryId === e.id);
        return (
          <div key={e.id} className="card stack" style={{ gap: 4 }}>
            <a className="bold" href={href("exercise", e.exerciseId)} style={{ textDecoration: "none" }}>{e.name}</a>
            <span className="small muted num">{es.length ? es.map((x) => fmtSet(x, e.unit, e.weighted)).join("  ·  ") : "No sets"}</span>
          </div>
        );
      })}
      <div className="row" style={{ justifyContent: "space-between" }}>
        <button className="btn" onClick={async () => { await saveSession({ ...s, endedAt: undefined }); go("workout", s.id); }}>Reopen to edit</button>
        <button className="btn ghost danger" onClick={() => setConfirm(true)}><Trash size={16} /> Delete</button>
      </div>
      {confirm && (
        <Sheet title="Delete this workout?" onClose={() => setConfirm(false)}>
          <p style={{ margin: 0 }}>Its sets go too. Your pet loses the XP it earned.</p>
          <button className="btn block danger" onClick={async () => { await deleteSession(s.id); go("history"); }}>Delete</button>
        </Sheet>
      )}
    </div>
  );
}
