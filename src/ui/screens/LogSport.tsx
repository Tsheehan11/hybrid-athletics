import { useState } from "react";
import { Seg, Sheet, toast } from "../parts";
import { useData } from "../data";
import { SPORTS, SPORT_ORDER } from "../../data/library";
import { deleteSport, saveSport } from "../../db/repo";
import { uid } from "../../db/db";
import { XP } from "../../engine/pet";
import type { Effort, SportId, SportSession } from "../../types";

export function LogSport({ sport, existing, date, onClose }: { sport?: SportId; existing?: SportSession; date?: string; onClose: () => void }) {
  const d = useData();
  const [id, setId] = useState<SportId>(existing?.sport || sport || d.profile?.sports[0]?.id || "climb");
  const [min, setMin] = useState(existing?.minutes != null ? String(existing.minutes) : "");
  const [extra, setExtra] = useState(existing ? String(existing.grade ?? existing.distance ?? "") : "");
  const [effort, setEffort] = useState<Effort>(existing?.effort || "normal");
  const [notes, setNotes] = useState(existing?.notes || "");
  const [day, setDay] = useState(existing?.date || date || d.today);
  const def = SPORTS[id];
  const mine = d.profile?.sports.map((s) => s.id) || [];
  const order = [...mine, ...SPORT_ORDER.filter((s) => !mine.includes(s))];
  const save = async () => {
    const n = (s: string) => (s.trim() && isFinite(+s) ? +s : null);
    await saveSport({
      id: existing?.id || uid(), date: day, sport: id, minutes: n(min), effort, notes: notes.trim() || undefined,
      ...(def.extra?.k === "grade" ? { grade: extra.trim() || undefined, distance: null } : { distance: n(extra) }),
    });
    if (!existing) toast(`${def.short} logged. +${XP.sport} XP`);
    onClose();
  };
  return (
    <Sheet title={existing ? "Edit session" : "Log a sport session"} onClose={onClose} action={<button className="btn primary small" onClick={save}>Save</button>}>
      <div className="chips">{order.map((s) => <button key={s} className="chip" aria-pressed={s === id} onClick={() => { setId(s); setExtra(""); }}>{SPORTS[s].short}</button>)}</div>
      <div className="row" style={{ gap: 10 }}>
        <label className="field grow">Minutes<input className="input" inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} placeholder="60" /></label>
        {def.extra && <label className="field grow">{def.extra.l}<input className="input" inputMode={def.extra.num ? "decimal" : "text"} value={extra} onChange={(e) => setExtra(e.target.value)} placeholder={def.extra.ph} /></label>}
      </div>
      <div className="field">Effort<Seg label="Effort" value={effort} onChange={setEffort} options={[["easy", "Easy"], ["normal", "Normal"], ["hard", "Hard"]]} /></div>
      <label className="field">Date<input className="input" type="date" value={day} max={d.today} onChange={(e) => setDay(e.target.value || d.today)} /></label>
      <label className="field">Notes<textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="How it went" /></label>
      {existing && <button className="btn ghost danger" onClick={async () => { await deleteSport(existing.id); onClose(); }}>Delete session</button>}
    </Sheet>
  );
}
