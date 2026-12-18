import { useState } from "react";
import { useData } from "../data";
import { Seg, toast } from "../parts";
import { Back } from "../icons";
import { back, go } from "../router";
import { SPORTS, SPORT_ORDER } from "../../data/library";
import { saveProfile } from "../../db/repo";
import { DEFAULT_PROFILE } from "../../engine/setup";
import type { Profile, ProfileSport, SportId } from "../../types";

const LVL = ["Under a year", "1–3 years", "3+ years"];

export function Setup() {
  const d = useData();
  const [P, setP] = useState<Profile>(d.profile || DEFAULT_PROFILE);
  const has = (id: SportId) => P.sports.find((s) => s.id === id);
  const toggleSport = (id: SportId) => setP({ ...P, sports: has(id) ? P.sports.filter((s) => s.id !== id) : [...P.sports, { id, focus: "around", lvl: 1, per: 2, days: [] }] });
  const setSport = (id: SportId, patch: Partial<ProfileSport>) => setP({ ...P, sports: P.sports.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const finish = async () => {
    await saveProfile(P, true);
    toast(d.profile ? "Saved. New routines were added for anything new." : "All set. Here's today.");
    go("today");
  };
  return (
    <div className="screen">
      <div className="subbar">
        <button className="icon-btn bare" onClick={() => back("#/")} aria-label="Back"><Back size={20} /></button>
        <h1>{d.profile ? "Your training" : "Set up"}</h1>
      </div>

      <section className="stack">
        <h2 style={{ margin: 0, fontSize: 15 }}>What else do you do?</h2>
        <div className="chips">{SPORT_ORDER.map((id) => <button key={id} className="chip" aria-pressed={!!has(id)} onClick={() => toggleSport(id)}>{SPORTS[id].name.split(" /")[0]}</button>)}</div>
        {P.sports.map((s) => (
          <div key={s.id} className="card stack">
            <span className="bold">{SPORTS[s.id].name}</span>
            <Seg label="Goal" value={s.focus} onChange={(v) => setSport(s.id, { focus: v })} options={[["for", "Get better at it"], ["around", "Train around it"]]} />
            <div className="row" style={{ gap: 8 }}>
              <label className="field grow">Experience
                <select className="input" value={s.lvl} onChange={(e) => setSport(s.id, { lvl: +e.target.value })}>{LVL.map((l, i) => <option key={l} value={i}>{l}</option>)}</select>
              </label>
              <label className="field" style={{ width: 110 }}>Times a week
                <input className="input" inputMode="numeric" value={s.per} onChange={(e) => setSport(s.id, { per: Math.max(1, Math.min(7, +e.target.value || 1)) })} />
              </label>
            </div>
            {s.id === "climb" && s.lvl < 1 && <span className="tiny muted">Finger training (max hangs) stays off until you've climbed for a year. That's a safety rule, not a setting.</span>}
          </div>
        ))}
      </section>

      <section className="stack">
        <h2 style={{ margin: 0, fontSize: 15 }}>Where do you train?</h2>
        <Seg label="Where" value={P.where} onChange={(v) => setP({ ...P, where: v })} options={[["home", "Home"], ["gym", "Gym"], ["both", "Both"]]} />
        {P.where !== "gym" && (
          <div className="chips">
            {(["bar", "band", "board"] as const).map((k) => <button key={k} className="chip" aria-pressed={!!P.kit[k]} onClick={() => setP({ ...P, kit: { ...P.kit, [k]: !P.kit[k] } })}>{k === "bar" ? "Pull-up bar" : k === "band" ? "Bands" : "Hangboard"}</button>)}
          </div>
        )}
      </section>

      <section className="stack">
        <h2 style={{ margin: 0, fontSize: 15 }}>Training experience</h2>
        <Seg label="Experience" value={String(P.exp) as "0" | "1" | "2"} onChange={(v) => setP({ ...P, exp: +v as 0 | 1 | 2 })} options={[["0", "New"], ["1", "Some"], ["2", "Experienced"]]} />
        <div className="row" style={{ gap: 8 }}>
          <label className="field grow">Workouts a week<input className="input" inputMode="numeric" value={P.perWeek} onChange={(e) => setP({ ...P, perWeek: Math.max(1, Math.min(7, +e.target.value || 1)) })} /></label>
          <label className="field grow">Minutes each<input className="input" inputMode="numeric" value={P.minutes} onChange={(e) => setP({ ...P, minutes: Math.max(10, Math.min(180, +e.target.value || 45)) })} /></label>
        </div>
      </section>

      <button className="btn primary block" onClick={finish}>{d.profile ? "Save" : "Build my routines"}</button>
      <p className="tiny muted" style={{ margin: 0 }}>This builds starting routines from the exercise library. You can edit, reorder or delete any of them after.</p>
    </div>
  );
}
