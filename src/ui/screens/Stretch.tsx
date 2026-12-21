import { useEffect, useRef, useState } from "react";
import { Sheet } from "../parts";
import { guide } from "../../data/library";
import type { Quest } from "../../engine/quests";

/* Daily stretch timer and how-to, ported from v1's checklist (ckStart/ckTick and the info sheet). */

let audio: AudioContext | null = null;
/** call from the tap that starts a timer, so phones allow the beeps later */
export function primeAudio() {
  try {
    const A = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audio = audio || new A();
    void audio.resume?.();
  } catch { audio = null; }
}
function beep(freq: number, at = 0) {
  try { navigator.vibrate?.(120); } catch { /* not supported */ }
  if (!audio) return;
  try {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
    o.frequency.value = freq; g.gain.value = 0.08; o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + 0.16);
  } catch { /* no audio */ }
}

type Phase = "ready" | "hold" | "gap";

/** Counts down each hold (both sides, every round), then calls onDone so the stretch ticks itself off. */
export function StretchTimer({ q, onDone, onStop }: { q: Quest; onDone: () => void; onStop: () => void }) {
  const hold = q.hold!;
  const total = hold.rounds * (hold.side ? 2 : 1);
  const [st, setSt] = useState<{ k: number; ph: Phase; end: number }>(() => ({ k: 0, ph: "ready", end: Date.now() + 3000 }));
  const [now, setNow] = useState(Date.now());
  const finished = useRef(false);

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 200); return () => clearInterval(t); }, []);
  useEffect(() => {
    // keep the screen on while timing, where the browser allows it
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as unknown as { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => {});
    return () => { void lock?.release().catch(() => {}); };
  }, []);
  useEffect(() => {
    if (finished.current || now < st.end) return;
    if (st.ph !== "hold") { beep(880); setSt({ ...st, ph: "hold", end: now + hold.secs * 1000 }); return; }
    const k = st.k + 1;
    if (k >= total) { finished.current = true; beep(990); beep(990, 0.22); onDone(); return; }
    beep(660);
    setSt({ k, ph: "gap", end: now + (hold.side && k % 2 === 1 ? 5000 : 10000) });
  }, [now, st, hold, total, onDone]);

  const left = Math.max(0, Math.ceil((st.end - now) / 1000));
  const side = hold.side ? (st.k % 2 === 0 ? "First side" : "Second side") : "";
  const label = st.ph === "ready" ? "Get in position" : st.ph === "gap" ? `${hold.side && st.k % 2 === 1 ? "Switch sides" : "Rest"} · next in`
    : total > 1 ? `${hold.side ? `Round ${Math.floor(st.k / 2) + 1} of ${hold.rounds}` : `Round ${st.k + 1} of ${total}`}${side ? ` · ${side}` : ""}` : side || "Holding";

  return (
    <div className={`stretch-timer${st.ph === "hold" ? "" : " ready"}`} role="timer" aria-live="polite">
      <span className="st-time num">{left}</span>
      <span className="grow stack" style={{ gap: 1 }}>
        <b className="small">{label}</b>
        <span className="tiny muted">{q.name} · {q.detail}. Ticks itself off when done.</span>
      </span>
      <button className="btn ghost small" onClick={() => { finished.current = false; setSt({ k: 0, ph: "ready", end: Date.now() + 3000 }); }}>Restart</button>
      <button className="btn primary small" onClick={onStop}>Stop</button>
    </div>
  );
}

/** How to do a stretch: what it works, the steps, the common mistake and a demo search. */
export function StretchInfo({ q, onClose }: { q: Quest; onClose: () => void }) {
  const g = q.guide ? guide(q.guide) : null;
  return (
    <Sheet title={q.name} onClose={onClose}>
      <div className="card stack">
        <span className="small bold">{q.detail}</span>
        {g?.w && <span className="small muted">Works: {g.w}</span>}
        {g?.v && <p className="small" style={{ margin: 0 }}>{g.v}</p>}
        {g && !!g.h.length && <ol style={{ margin: 0, paddingLeft: 20 }} className="stack">{g.h.map((s, i) => <li key={i}>{s}</li>)}</ol>}
        {g?.m && <p className="small" style={{ margin: 0 }}><b>Common mistake:</b> {g.m}</p>}
        {!g && <p className="small muted" style={{ margin: 0 }}>No written guide for this one yet. The demo shows good form.</p>}
        <a className="small" href={`https://www.youtube.com/results?search_query=${encodeURIComponent(q.name + " stretch proper form")}`} target="_blank" rel="noopener noreferrer">Watch a demo</a>
      </div>
    </Sheet>
  );
}
