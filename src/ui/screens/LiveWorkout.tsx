import { useEffect, useMemo, useRef, useState } from "react";
import { useData } from "../data";
import { ExercisePicker } from "../ExercisePicker";
import { PetTank, Seg, Sheet, SortableList, toast } from "../parts";
import { Check, Plus, Swap, Trash } from "../icons";
import { addEntries, addSet, deleteSession, finishSession, removeEntry, removeSet, reorderEntries, saveSession, saveSet, swapEntry } from "../../db/repo";
import { fmtSet, lastTime, restSec } from "../../engine/progression";
import { totalXP, XP } from "../../engine/pet";
import { go, href } from "../router";
import type { Effort, SessionEntry, SetRow } from "../../types";

const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return (h ? `${h}:${String(m).padStart(2, "0")}` : String(m)) + ":" + String(r).padStart(2, "0"); };

export function LiveWorkout({ id }: { id: string }) {
  const d = useData();
  const s = d.sessions.find((x) => x.id === id);
  const sets = useMemo(() => d.sets.filter((x) => x.sessionId === id).sort((a, b) => a.idx - b.idx), [d.sets, id]);
  const [now, setNow] = useState(Date.now());
  const [restEnd, setRestEnd] = useState<number | null>(null);
  const [restLen, setRestLen] = useState(0);
  const [picker, setPicker] = useState<null | { mode: "add" } | { mode: "swap"; entry: SessionEntry }>(null);
  const [finishing, setFinishing] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const beeped = useRef(false);

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (restEnd && now >= restEnd && !beeped.current) {
      beeped.current = true;
      try { navigator.vibrate?.([120, 60, 120]); } catch { /* not supported */ }
      try {
        const A = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new A(), o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 880; g.gain.value = 0.08; o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.25);
      } catch { /* no audio */ }
      setTimeout(() => setRestEnd(null), 1200);
    }
  }, [now, restEnd]);

  if (!d.ready) return null;
  if (!s || s.deleted) return <div className="screen"><div className="empty">This workout isn't here any more. <a href={href("today")}>Back to today</a></div></div>;
  if (s.endedAt) return <div className="screen"><div className="empty">This workout is finished. <a href={href("session", s.id)}>See it in history</a></div></div>;

  const done = sets.filter((x) => x.done).length;
  const startRest = (entry: SessionEntry) => {
    const sec = entry.rest ? restSec(entry.rest) : d.settings.restSeconds;
    if (!sec) return;
    beeped.current = false;
    setRestLen(sec);
    setRestEnd(Date.now() + sec * 1000);
  };
  const left = restEnd ? Math.max(0, restEnd - now) : 0;

  return (
    <div className="app">
      <div className="wk-head">
        <PetTank xp={totalXP(d.history, d.days)} size={40} background={d.settings.background} bob={false} />
        <div className="grow stack" style={{ gap: 0 }}>
          <input aria-label="Workout name" value={s.title} onChange={(e) => void saveSession({ ...s, title: e.target.value })}
            style={{ border: 0, background: "transparent", fontSize: 17, fontWeight: 700, padding: 0, outline: "none", minWidth: 0 }} />
          <span className="small muted num">{clock(now - (s.startedAt || now))} · {done} of {sets.length} sets</span>
        </div>
        <button className="btn success" onClick={() => setFinishing(true)} disabled={!done}>Finish</button>
      </div>

      <div className="screen" style={{ paddingTop: 12 }}>
        {restEnd && (
          <div className="rest" role="timer" aria-live="off">
            <span className="bold num" style={{ fontSize: 16 }}>{left > 0 ? `Rest ${clock(left)}` : "Go!"}</span>
            <span className="row" style={{ gap: 6 }}>
              <button onClick={() => setRestEnd((e) => (e ? e - 15000 : e))}>−15</button>
              <button onClick={() => { setRestEnd((e) => (e ? e + 15000 : e)); setRestLen((l) => l + 15); }}>+15</button>
              <button className="solid" onClick={() => setRestEnd(null)}>Skip</button>
            </span>
            <div aria-hidden="true" style={{ position: "absolute", left: 0, bottom: 0, height: 3, borderRadius: 2, background: "var(--accent)", width: `${restLen ? (left / (restLen * 1000)) * 100 : 0}%` }} />
          </div>
        )}

        {!s.entries.length && <div className="card empty">No exercises yet. Add some to get going.</div>}
        <div className="stack" style={{ gap: 12 }}>
          <SortableList items={s.entries} onReorder={(ids) => void reorderEntries(s.id, ids)} render={(entry, handle, dragging) => (
            <EntryCard key={entry.id} entry={entry} handle={handle} dragging={dragging} sets={sets.filter((x) => x.entryId === entry.id)}
              sessionId={s.id} sessionDate={s.date} onSwap={() => setPicker({ mode: "swap", entry })} onRemove={() => void removeEntry(s.id, entry.id)}
              onDone={() => startRest(entry)} />
          )} />
        </div>

        <button className="btn primary block" onClick={() => setPicker({ mode: "add" })}><Plus size={18} /> Add exercises</button>
        <p className="tiny muted" style={{ textAlign: "center", margin: 0 }}>Drag the dots to reorder. Swap keeps the sets you've logged.</p>
        <button className="btn ghost danger" onClick={() => setConfirmDiscard(true)}>Discard workout</button>
      </div>

      {picker?.mode === "add" && <ExercisePicker title="Add exercises" exclude={s.entries.map((e) => e.exerciseId)} onClose={() => setPicker(null)} onPick={(exs) => void addEntries(s.id, exs)} />}
      {picker?.mode === "swap" && <ExercisePicker title={`Swap ${picker.entry.name}`} single onClose={() => setPicker(null)} onPick={([ex]) => void swapEntry(s.id, picker.entry.id, ex)} />}
      {finishing && <FinishSheet setsDone={done} onClose={() => setFinishing(false)} onSave={async (effort) => {
        await finishSession(s.id, effort);
        toast(`Nice. +${XP.session + Math.min(XP.setCap, done) * XP.perSet} XP for ${d.settings.petName}`);
        go("today");
      }} />}
      {confirmDiscard && (
        <Sheet title="Discard this workout?" onClose={() => setConfirmDiscard(false)}>
          <p style={{ margin: 0 }}>The sets you've logged in it will be deleted.</p>
          <button className="btn block danger" onClick={async () => { await deleteSession(s.id); go("today"); }}><Trash size={18} /> Discard</button>
          <button className="btn block" onClick={() => setConfirmDiscard(false)}>Keep going</button>
        </Sheet>
      )}
    </div>
  );
}

function EntryCard({ entry, sets, handle, dragging, sessionId, sessionDate, onSwap, onRemove, onDone }: {
  entry: SessionEntry; sets: SetRow[]; handle: React.ReactNode; dragging: boolean; sessionId: string; sessionDate: string;
  onSwap: () => void; onRemove: () => void; onDone: () => void;
}) {
  const d = useData();
  const ex = d.exMap.get(entry.exerciseId);
  const last = useMemo(() => lastTime(d.history, entry.exerciseId, sessionDate), [d.history, entry.exerciseId, sessionDate]);
  const unitW = d.settings.unit.toUpperCase();
  const t = entry.target;
  const hint = [t ? `Target ${t.sets} × ${t.min === t.max ? t.max : `${t.min}–${t.max}`}${entry.unit === "sec" ? " s" : ""}` : "", entry.rest ? `rest ${entry.rest}` : "", ex?.side ? "each side" : ""].filter(Boolean).join(" · ");
  return (
    <section className={`entry${dragging ? " dragging" : ""}`}>
      <div className="row" style={{ gap: 6 }}>
        {handle}
        <h2><a href={href("exercise", entry.exerciseId)} style={{ color: "inherit", textDecoration: "none" }}>{entry.name}</a></h2>
        <button className="btn soft small" onClick={onSwap}><Swap size={16} /> Swap</button>
        <button className="icon-btn bare" onClick={onRemove} aria-label={`Remove ${entry.name}`}><Trash size={18} /></button>
      </div>
      {hint && <span className="tiny muted">{hint}</span>}
      <div className="sets-head"><span style={{ textAlign: "center" }}>SET</span><span>PREVIOUS</span><span>{entry.unit === "sec" ? "" : entry.weighted ? unitW : `+${unitW}`}</span><span>{entry.unit === "sec" ? "SEC" : "REPS"}</span><span /></div>
      {sets.map((x, i) => <SetLine key={x.id} x={x} i={i} entry={entry} prev={last?.sets[i]} onDone={onDone} />)}
      <button className="btn small" style={{ background: "var(--line2)", border: 0, color: "var(--muted)" }} onClick={() => void addSet(sessionId, entry.id)}>
        <Plus size={16} /> Add set
      </button>
    </section>
  );
}

function SetLine({ x, i, entry, prev, onDone }: { x: SetRow; i: number; entry: SessionEntry; prev?: SetRow; onDone: () => void }) {
  const timed = entry.unit === "sec";
  const [w, setW] = useState(x.weight != null ? String(x.weight) : "");
  const [v, setV] = useState(String((timed ? x.seconds : x.reps) ?? ""));
  const [removing, setRemoving] = useState(false);
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) { setW(x.weight != null ? String(x.weight) : ""); setV(String((timed ? x.seconds : x.reps) ?? "")); } }, [x.weight, x.reps, x.seconds, timed]);
  const n = (s: string) => (s.trim() === "" || !isFinite(+s) ? null : +s);
  const write = (patch: Partial<SetRow>) => void saveSet({ ...x, ...patch });
  const pv = prev ? (timed ? prev.seconds : prev.reps) : null;
  const placeholderV = pv != null ? String(pv) : entry.target ? String(entry.target.max) : "";
  const placeholderW = prev?.weight != null ? String(prev.weight) : entry.weighted ? "" : "";
  const toggle = () => {
    if (x.done) { write({ done: false }); return; }
    // ticking an empty set takes last time's numbers, like Hevy
    const vv = n(v) ?? (placeholderV ? +placeholderV : null);
    const ww = n(w) ?? (placeholderW ? +placeholderW : null);
    setV(vv != null ? String(vv) : ""); setW(ww != null ? String(ww) : "");
    write({ done: true, weight: ww, ...(timed ? { seconds: vv } : { reps: vv }) });
    onDone();
  };
  return (
    <div className={`set-row${x.done ? " done" : ""}`}>
      <button className="n" onClick={() => setRemoving((r) => !r)} aria-label={`Set ${i + 1} options`}>{i + 1}</button>
      {removing ? <button className="btn small danger" onClick={() => void removeSet(x)} style={{ gridColumn: "2 / span 3" }}>Remove set {i + 1}</button> : <>
        <span className="prev">{prev ? fmtSet(prev, entry.unit, entry.weighted) : "—"}</span>
        {timed ? <span /> : (
          <input inputMode="decimal" aria-label={`Set ${i + 1} weight`} value={w} placeholder={placeholderW || (entry.weighted ? "" : "BW")}
            onFocus={() => (focused.current = true)} onBlur={() => { focused.current = false; write({ weight: n(w) }); }} onChange={(e) => setW(e.target.value)} />
        )}
        <input inputMode="numeric" aria-label={`Set ${i + 1} ${timed ? "seconds" : "reps"}`} value={v} placeholder={placeholderV}
          onFocus={() => (focused.current = true)} onBlur={() => { focused.current = false; write(timed ? { seconds: n(v) } : { reps: n(v) }); }} onChange={(e) => setV(e.target.value)} />
      </>}
      <button className="tick" onClick={toggle} aria-label={x.done ? `Undo set ${i + 1}` : `Mark set ${i + 1} done`} aria-pressed={x.done}>{x.done && <span className="pop" style={{ display: "flex" }}><Check size={18} /></span>}</button>
    </div>
  );
}

function FinishSheet({ setsDone, onClose, onSave }: { setsDone: number; onClose: () => void; onSave: (e: Effort) => Promise<void> }) {
  const [effort, setEffort] = useState<Effort>("normal");
  const [busy, setBusy] = useState(false);
  return (
    <Sheet title="Finish workout" onClose={onClose}>
      <p style={{ margin: 0 }}>{setsDone} set{setsDone === 1 ? "" : "s"} done. How hard did it feel?</p>
      <Seg label="Effort" value={effort} onChange={setEffort} options={[["easy", "Easy"], ["normal", "Normal"], ["hard", "Hard"]]} />
      <p className="small muted" style={{ margin: 0 }}>Effort scales how much fatigue this adds, so tomorrow's suggestion knows.</p>
      <button className="btn success block" disabled={busy} onClick={async () => { setBusy(true); await onSave(effort); }}>Save workout</button>
    </Sheet>
  );
}
