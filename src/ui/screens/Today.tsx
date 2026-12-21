import { useEffect, useMemo, useState } from "react";
import { useData } from "../data";
import { Meter, PetTank, Seg, Sheet } from "../parts";
import { Check, Gear, Info, Play, Swap, Timer } from "../icons";
import { startRoutine } from "../actions";
import { LogSport } from "./LogSport";
import { StretchInfo, StretchTimer, primeAudio } from "./Stretch";
import { href } from "../router";
import { fmtLong } from "../../engine/dates";
import { suggest } from "../../engine/suggest";
import { questsFor, stretchNames, swapOptions, type Quest } from "../../engine/quests";
import { energy, levelOf, mood, stageOf, streak, totalXP, xpForLevel } from "../../engine/pet";
import { estimateMinutes } from "../../engine/progression";
import { logSuggestion, saveSettings, toggleQuest } from "../../db/repo";
import { logEntry } from "../../engine/suggestLog";
import { SPORTS } from "../../data/library";
import { DEFAULT_PROFILE } from "../../engine/setup";
import type { Routine, SportId } from "../../types";

export function Today() {
  const d = useData();
  const P = useMemo(() => d.profile || { ...DEFAULT_PROFILE, where: d.routines.some((r) => r.gym) ? "both" as const : "home" as const }, [d.profile, d.routines]);
  const sug = useMemo(() => suggest(d.history, d.routines, P, d.today), [d.history, d.routines, P, d.today]);
  const [where, setWhere] = useState<"home" | "gym">(P.where === "gym" ? "gym" : "home");
  const [swapping, setSwapping] = useState(false);
  const [logging, setLogging] = useState<SportId | null>(null);
  const [swapStretch, setSwapStretch] = useState<string | null>(null);
  const [timing, setTiming] = useState<string | null>(null);
  const [info, setInfo] = useState<Quest | null>(null);
  // the first suggestion shown each day goes in the device-only suggestion log
  const hasRoutines = d.routines.some((r) => !r.deleted && !r.archived);
  useEffect(() => { if (d.ready && hasRoutines) void logSuggestion(logEntry(sug, d.today, Date.now())); }, [d.ready, hasRoutines, sug, d.today]);

  const xp = totalXP(d.history, d.days);
  const lv = levelOf(xp), stage = stageOf(lv);
  const toNext = (xp - xpForLevel(lv)) / (xpForLevel(lv + 1) - xpForLevel(lv));
  const md = mood(d.history, d.days, d.today), en = energy(d.history, d.today);
  const st = streak(d.history, d.days, d.today);

  const pick = (where === "gym" && sug.gym) || sug.home || sug.gym;
  const est = pick ? estimateMinutes(pick.routine.items.map((item) => ({ item, ex: d.exMap.get(item.exerciseId)! })).filter((x) => x.ex), pick.routine.gym) : 0;
  const day = d.days.find((x) => x.id === d.today);
  const doneToday = d.history.sessionsOn(d.today).filter((s) => !!s.endedAt);
  const stretches = stretchNames(d.profile, d.settings.dailyStretches);
  const quests = questsFor(d.profile, d.settings.dailyExtras, d.settings.dailyStretches);
  const isDone = (q: (typeof quests)[number]) => !!day?.quests[q.id];
  const doneCount = quests.filter(isDone).length;

  if (d.ready && !d.profile && !d.routines.length) return <Welcome />;

  return (
    <div className="screen with-nav">
      <header className="topbar">
        <div className="stack" style={{ gap: 2 }}>
          <span className="eyebrow">{fmtLong(d.today)}</span>
          <h1>Today</h1>
        </div>
        <div className="row">
          {st > 0 && <span className="small bold muted">{st}-day streak</span>}
          <a className="icon-btn" href={href("settings")} aria-label="Settings"><Gear size={20} /></a>
        </div>
      </header>

      <a className="card pet-card" href={href("pet")} style={{ textDecoration: "none", color: "inherit" }}>
        <PetTank xp={xp} size={104} background={d.settings.background} />
        <div className="grow stack" style={{ gap: 9 }}>
          <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
            <span className="bold" style={{ fontSize: 17 }}>{d.settings.petName}</span>
            <span className="tiny bold muted">{stage.name} · Lv {lv}</span>
          </div>
          <Meter label="Mood" value={md.value} color="var(--warm)" />
          <Meter label="Energy" value={en.value} color="var(--success)" />
          <Meter label="XP" value={toNext * 100} color="var(--accent)" />
          <span className="tiny muted">{md.label}{en.sore ? ` · ${en.label.toLowerCase()}, ${en.sore} worked` : ` · ${en.label.toLowerCase()}`}</span>
        </div>
      </a>

      {d.open ? (
        <section className="hero">
          <span className="eyebrow">In progress</span>
          <h2>{d.open.title}</h2>
          <div className="row"><a className="btn start" href={href("workout", d.open.id)}><Play size={18} /> Resume</a></div>
        </section>
      ) : doneToday.length ? (
        <section className="hero">
          <span className="eyebrow">Done today</span>
          <h2>{doneToday.map((s) => s.title).join(" + ")}</h2>
          <p>Nice work. {d.settings.petName} is fed. Rest up, or add another session if you've got more in you.</p>
          <div className="row" style={{ marginTop: 4 }}>
            <a className="btn start" href={href("session", doneToday[doneToday.length - 1].id)}>See workout</a>
            <button className="btn swap" onClick={() => setSwapping(true)}>Another</button>
          </div>
        </section>
      ) : pick ? (
        <section className="hero">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="eyebrow">Suggested · {pick.routine.gym ? "gym" : "home"} · ~{est} min</span>
            {sug.home && sug.gym && (
              <div style={{ width: 132 }}><Seg label="Where" value={where} onChange={setWhere} options={[["home", "Home"], ["gym", "Gym"]]} /></div>
            )}
          </div>
          <h2>{pick.routine.name}</h2>
          <p>{pick.reason}</p>
          <div className="row" style={{ marginTop: 4 }}>
            <button className="btn start" onClick={() => void startRoutine(d, pick.routine, pick.routine.id)}><Play size={18} /> Start</button>
            <button className="btn swap" onClick={() => setSwapping(true)}>Swap</button>
          </div>
        </section>
      ) : (
        <section className="card stack">
          <span className="bold">No routines yet</span>
          <a className="btn primary" href={href("workouts")}>Make a routine</a>
        </section>
      )}

      {sug.note && <p className="small muted" style={{ margin: "-4px 2px 0" }}>{sug.note}</p>}

      {!!sug.sports.length && (
        <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
          {sug.sports.map((s) => (
            <button key={s.id} className="card row" style={{ flex: "1 1 150px", padding: "10px 12px", textAlign: "left", gap: 8 }} onClick={() => setLogging(s.id)} title={s.reason}>
              <span className="grow small"><b>{SPORTS[s.id].short}</b> <span className="muted">· {s.title.toLowerCase()}</span></span>
              <span className={`badge ${s.verdict === "good" ? "good" : s.verdict === "easy" ? "warn" : "no"}`}>{s.verdict === "good" ? "Go" : s.verdict === "easy" ? "Easy" : "Rest"}</span>
            </button>
          ))}
        </div>
      )}

      <section className="stack">
        <div className="section-head"><h2>Daily</h2><span className="tiny muted">{doneCount}/{quests.length} · feeds {d.settings.petName}</span></div>
        <div className="card flush">
          {quests.map((q) => {
            const on = isDone(q);
            return [
              <div key={q.id} className={`quest-row${on ? " done" : ""}`}>
                <button className={`quest${on ? " done" : ""}`} aria-pressed={on}
                  onClick={() => void toggleQuest(d.today, q.id)}>
                  <span className="check">{on && <span className="pop" style={{ display: "flex" }}><Check size={15} /></span>}</span>
                  <span className="grow stack" style={{ gap: 1 }}>
                    <span className="name" style={{ fontWeight: 500 }}>{q.name}</span>
                    <span className="tiny muted">{q.detail}</span>
                  </span>
                  {on && <span className="xp-float pop">+10</span>}
                </button>
                {q.hold && !on && <button className="icon-btn bare" aria-label={`Time ${q.name}`} aria-pressed={timing === q.id} onClick={() => { primeAudio(); setTiming(timing === q.id ? null : q.id); }}><Timer size={18} /></button>}
                {q.stretch && <button className="icon-btn bare" aria-label={`How to do ${q.name}`} onClick={() => setInfo(q)}><Info size={18} /></button>}
                {q.stretch && <button className="icon-btn bare" aria-label={`Swap ${q.name}`} onClick={() => setSwapStretch(q.name)}><Swap size={18} /></button>}
              </div>,
              timing === q.id && q.hold && <StretchTimer key={`${q.id}-timer`} q={q} onStop={() => setTiming(null)}
                onDone={() => { setTiming(null); if (!isDone(q)) void toggleQuest(d.today, q.id); }} />,
            ];
          })}
        </div>
      </section>

      {swapping && <SwapSheet ranked={[...(where === "gym" ? d.routines.filter((r) => r.gym) : d.routines.filter((r) => !r.gym)), ...d.routines.filter((r) => (where === "gym" ? !r.gym : r.gym))]}
        order={sug.ranked} onClose={() => setSwapping(false)} onPick={(r) => void startRoutine(d, r, pick?.routine.id)} />}
      {logging && <LogSport sport={logging} onClose={() => setLogging(null)} />}
      {info && <StretchInfo q={info} onClose={() => setInfo(null)} />}
      {swapStretch && <StretchSheet current={stretches} replacing={swapStretch} custom={!!d.settings.dailyStretches?.length} onClose={() => setSwapStretch(null)}
        onPick={(name) => void saveSettings({ dailyStretches: stretches.map((n) => (n === swapStretch ? name : n)) })}
        onReset={() => void saveSettings({ dailyStretches: [] })} />}
    </div>
  );
}

function SwapSheet({ ranked, order, onPick, onClose }: { ranked: Routine[]; order: { id: string }[]; onPick: (r: Routine) => void; onClose: () => void }) {
  const pos = (id: string) => { const i = order.findIndex((o) => o.id === id); return i < 0 ? 999 : i; };
  const list = ranked.filter((r) => !r.archived).sort((a, b) => (a.gym === b.gym ? pos(a.id) - pos(b.id) : 0));
  return (
    <Sheet title="Pick a workout" onClose={onClose}>
      <div className="card flush">
        {list.map((r) => (
          <button key={r.id} className="list-row" onClick={() => { onPick(r); onClose(); }}>
            <span className="grow stack" style={{ gap: 2 }}><span className="bold">{r.name}</span><span className="tiny muted">{r.gym ? "Gym" : "Home"} · {r.items.length} exercises</span></span>
            <Play size={18} />
          </button>
        ))}
      </div>
      <button className="btn block" onClick={async () => { onClose(); location.hash = "#/workouts"; }}>Edit routines</button>
    </Sheet>
  );
}

function StretchSheet({ current, replacing, custom, onPick, onReset, onClose }: { current: string[]; replacing: string; custom: boolean; onPick: (name: string) => void; onReset: () => void; onClose: () => void }) {
  return (
    <Sheet title={`Swap ${replacing.toLowerCase()}`} onClose={onClose}>
      <div className="card flush">
        {swapOptions(current).map((s) => (
          <button key={s.name} className="list-row" onClick={() => { onPick(s.name); onClose(); }}>
            <span className="grow stack" style={{ gap: 2 }}><span className="bold">{s.name}</span><span className="tiny muted">{s.detail}</span></span>
            <Swap size={18} />
          </button>
        ))}
      </div>
      {custom && <button className="btn block" onClick={() => { onReset(); onClose(); }}>Back to the suggested stretches</button>}
    </Sheet>
  );
}

function Welcome() {
  return (
    <div className="screen" style={{ justifyContent: "center", gap: 20 }}>
      <div style={{ display: "flex", justifyContent: "center" }}><PetTank xp={0} size={160} background="shallows" /></div>
      <div className="stack" style={{ textAlign: "center", gap: 6 }}>
        <h1 style={{ margin: 0, fontSize: 26 }}>Meet your training pet</h1>
        <p className="muted" style={{ margin: 0 }}>Log workouts and sport, and it grows. Fatigue is shared across everything you do, so it knows what to suggest next.</p>
      </div>
      <a className="btn primary block" href={href("setup")}>Set up my training</a>
      <a className="btn block" href={href("settings")}>I already have data (sign in or import)</a>
    </div>
  );
}
