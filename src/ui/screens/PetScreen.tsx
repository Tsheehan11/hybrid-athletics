import { useState } from "react";
import { useData } from "../data";
import { Meter, PetTank, Seg } from "../parts";
import { BACKGROUNDS, STAGES, bestStreak, energy, levelOf, mood, stageOf, stats, streak, totalXP, xpForLevel } from "../../engine/pet";
import { GROUP_LABEL } from "../../data/library";
import { saveSettings } from "../../db/repo";

export function PetScreen() {
  const d = useData();
  const [win, setWin] = useState<"7" | "30">("7");
  const xp = totalXP(d.history, d.days);
  const lv = levelOf(xp), stage = stageOf(lv), next = STAGES.find((s) => s.from > lv);
  const md = mood(d.history, d.days, d.today), en = energy(d.history, d.today);
  const st = stats(d.history, d.today, +win);
  const maxRecent = Math.max(4, ...st.map((s) => s.recent));
  const best = bestStreak(d.history, d.days);
  const ctx = { best, sessions: d.history.sessions.length, level: lv };
  return (
    <div className="screen with-nav">
      <header className="topbar">
        <h1>{d.settings.petName}</h1>
        <span className="small bold muted">{stage.name} · Lv {lv}</span>
      </header>
      <div style={{ display: "flex", justifyContent: "center" }}><PetTank xp={xp} size={220} background={d.settings.background} /></div>
      <section className="card stack">
        <Meter label="Mood" value={md.value} color="var(--warm)" />
        <Meter label="Energy" value={en.value} color="var(--success)" />
        <Meter label="XP" value={((xp - xpForLevel(lv)) / (xpForLevel(lv + 1) - xpForLevel(lv))) * 100} color="var(--accent)" />
        <span className="small muted">
          {md.label}, {en.label.toLowerCase()}. {xpForLevel(lv + 1) - xp} XP to level {lv + 1}{next ? `, evolves at level ${next.from} (${next.name})` : ""}.
          {" "}Streak {streak(d.history, d.days, d.today)}, best {best}.
        </span>
      </section>

      <section className="stack">
        <div className="section-head"><h2>Stats</h2><div style={{ width: 150 }}><Seg label="Window" value={win} onChange={setWin} options={[["7", "7 days"], ["30", "30 days"]]} /></div></div>
        <div className="card stack" style={{ gap: 10 }}>
          {st.map((s) => (
            <div key={s.group} className="row" style={{ gap: 10 }}>
              <span className="small bold" style={{ width: 62 }}>{GROUP_LABEL[s.group]}</span>
              <div className="bar" style={{ height: 10, borderRadius: 5 }}><i style={{ width: `${Math.min(100, (s.recent / maxRecent) * 100)}%`, background: "var(--accent)", borderRadius: 5 }} /></div>
              <span className="small bold num" style={{ width: 40, textAlign: "right" }}>Lv {s.level}</span>
            </div>
          ))}
          <span className="tiny muted">Bars are training load in the last {win} days. Levels grow with everything you've ever logged, sport included.</span>
        </div>
      </section>

      <section className="stack">
        <div className="section-head"><h2>Tank</h2><span className="tiny muted">Unlock with streaks and workouts</span></div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))", gap: 10 }}>
          {BACKGROUNDS.map((b) => {
            const open = b.unlocked(ctx), on = d.settings.background === b.id;
            return (
              <button key={b.id} disabled={!open} onClick={() => void saveSettings({ background: b.id })} aria-pressed={on}
                className="card stack" style={{ padding: 8, gap: 6, alignItems: "stretch", borderColor: on ? "var(--accent)" : undefined, borderWidth: on ? 2 : 1, opacity: open ? 1 : 0.55 }}>
                <span style={{ height: 52, borderRadius: 8, background: b.water, position: "relative", overflow: "hidden" }}><span style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 12, background: b.floor }} /></span>
                <span className="tiny bold">{b.name}</span>
                <span className="tiny muted">{open ? (on ? "In use" : "Unlocked") : b.need}</span>
              </button>
            );
          })}
        </div>
      </section>
      <p className="tiny muted" style={{ margin: 0 }}>XP: 40 per workout plus 2 per set, 40 per sport session, 10 per daily. Your pet never dies; it just gets bored if you stop.</p>
    </div>
  );
}
