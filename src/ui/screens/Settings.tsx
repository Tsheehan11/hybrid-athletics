import { useEffect, useRef, useState } from "react";
import { useData } from "../data";
import { Seg, Sheet, toast } from "../parts";
import { Back } from "../icons";
import { back, href } from "../router";
import { applyImport, exportBackup, importBackupV2, saveSettings, wipeLocal, BACKUP_APP } from "../../db/repo";
import { importV1, readV1 } from "../../legacy/importV1";
import { signIn, signOut, signUp, supabase, syncEvents, syncNow, syncState, type SyncState } from "../../sync/sync";
import type { Settings as S } from "../../types";

function useSync(): SyncState {
  const [s, setS] = useState(syncState());
  useEffect(() => { const on = () => setS(syncState()); syncEvents.addEventListener("change", on); return () => syncEvents.removeEventListener("change", on); }, []);
  return s;
}

export function Settings() {
  const d = useData();
  const sync = useSync();
  const st = d.settings;
  const set = (p: Partial<S>) => void saveSettings(p);
  const [extra, setExtra] = useState("");
  const [confirmWipe, setConfirmWipe] = useState(false);
  return (
    <div className="screen">
      <div className="subbar">
        <button className="icon-btn bare" onClick={() => back("#/")} aria-label="Back"><Back size={20} /></button>
        <h1>Settings</h1>
      </div>

      <section className="stack">
        <h2 style={{ margin: 0, fontSize: 15 }}>Look</h2>
        <Seg label="Theme" value={st.theme} onChange={(v) => set({ theme: v })} options={[["system", "System"], ["ocean", "Ocean"], ["dark-ocean", "Dark Ocean"]]} />
        <div className="row" style={{ gap: 8 }}>
          <label className="field grow">Pet name<input className="input" defaultValue={st.petName} maxLength={20} onBlur={(e) => set({ petName: e.target.value.trim() || "Pip" })} /></label>
          <div className="field" style={{ width: 130 }}>Weights<Seg label="Weight unit" value={st.unit} onChange={(v) => set({ unit: v })} options={[["kg", "kg"], ["lb", "lb"]]} /></div>
        </div>
        <label className="field">Default rest (seconds)<input className="input" inputMode="numeric" value={st.restSeconds} onChange={(e) => set({ restSeconds: Math.max(0, Math.min(600, +e.target.value || 0)) })} /></label>
      </section>

      <section className="stack">
        <h2 style={{ margin: 0, fontSize: 15 }}>Training</h2>
        <a className="btn block" href={href("setup")}>Sports, equipment and schedule</a>
        <div className="card stack">
          <span className="bold small">Your own dailies</span>
          {st.dailyExtras.map((x, i) => (
            <div key={i} className="row"><span className="grow small">{x}</span><button className="btn ghost small" onClick={() => set({ dailyExtras: st.dailyExtras.filter((_, j) => j !== i) })}>Remove</button></div>
          ))}
          <form className="row" onSubmit={(e) => { e.preventDefault(); if (extra.trim()) { set({ dailyExtras: [...st.dailyExtras, extra.trim()].slice(0, 6) }); setExtra(""); } }}>
            <input className="input grow" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="e.g. 2 L of water" aria-label="New daily" />
            <button className="btn soft">Add</button>
          </form>
        </div>
      </section>

      <Account sync={sync} />
      <DataSection onWipe={() => setConfirmWipe(true)} />

      {confirmWipe && (
        <Sheet title="Delete everything on this device?" onClose={() => setConfirmWipe(false)}>
          <p style={{ margin: 0 }}>Routines, logs and your pet's progress are removed from this device. If you're signed in, your synced copy stays on the server and comes back when you sign in again.</p>
          <button className="btn block danger" onClick={async () => { await wipeLocal(); localStorage.setItem("ha-v2-skip-local-import", "1"); setConfirmWipe(false); toast("Deleted from this device"); }}>Delete from this device</button>
        </Sheet>
      )}
      <p className="tiny muted" style={{ margin: 0, textAlign: "center" }}>Hybrid Athletics v2 · <a href="https://github.com/Tsheehan11/hybrid-athletics" target="_blank" rel="noopener noreferrer">Source on GitHub</a></p>
    </div>
  );
}

function Account({ sync }: { sync: SyncState }) {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  if (!supabase) return null;
  const run = async (f: () => Promise<unknown>) => { setBusy(true); setMsg(""); try { await f(); } catch (e) { setMsg((e as Error).message); } setBusy(false); };
  const status = sync.status === "syncing" ? "Syncing…" : sync.status === "error" ? `Sync problem: ${sync.message}` : sync.status === "offline" ? "Offline. Changes are saved here and sync when you're back."
    : sync.last ? `Synced ${new Date(sync.last).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "Signed in";
  return (
    <section className="stack">
      <h2 style={{ margin: 0, fontSize: 15 }}>Account and sync</h2>
      {sync.user ? (
        <div className="card stack">
          <span className="small">Signed in as <b>{sync.user.email}</b></span>
          <span className="small muted" role="status">{status}</span>
          {sync.status === "error" && /relation|does not exist|schema cache/i.test(sync.message || "") && (
            <span className="small">The new tables aren't on the server yet. Run <code>supabase/schema-v2.sql</code> in the Supabase SQL editor once, then sync again.</span>
          )}
          <div className="row"><button className="btn grow" onClick={() => void syncNow()}>Sync now</button><button className="btn ghost" onClick={() => void signOut()}>Sign out</button></div>
        </div>
      ) : (
        <form className="card stack" onSubmit={(e) => { e.preventDefault(); void run(() => signIn(email, pw)); }}>
          <span className="small muted">Sign in to back up and use the app on more than one device. Logs from the old version of the app come across on first sign-in.</span>
          <label className="field">Email<input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
          <label className="field">Password<input className="input" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} required minLength={6} /></label>
          <div className="row">
            <button className="btn primary grow" disabled={busy}>Sign in</button>
            <button type="button" className="btn grow" disabled={busy || !email || pw.length < 6} onClick={() => void run(async () => { const r = await signUp(email, pw); if (r.confirm) setMsg("Check your email to confirm, then sign in."); })}>Create account</button>
          </div>
          {msg && <span className="small" role="alert">{msg}</span>}
        </form>
      )}
    </section>
  );
}

function DataSection({ onWipe }: { onWipe: () => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState("");
  const download = async () => {
    const b = await exportBackup();
    const url = URL.createObjectURL(new Blob([JSON.stringify(b)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = `hybrid-athletics-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const load = async (f: File) => {
    setMsg("");
    try {
      const j = JSON.parse(await f.text());
      if (j && j.app === BACKUP_APP && j.v === 2) { await importBackupV2(j); setMsg("Backup restored."); return; }
      const v1 = readV1(j);
      if (!v1) throw new Error("That file isn't a Hybrid Athletics backup.");
      const x = importV1(v1);
      await applyImport(x);
      setMsg(`Imported ${x.summary.sessions} workouts and ${x.summary.sports} sport sessions from the old app.`);
    } catch (e) { setMsg((e as Error).message || "Couldn't read that file."); }
  };
  return (
    <section className="stack">
      <h2 style={{ margin: 0, fontSize: 15 }}>Your data</h2>
      <div className="row"><button className="btn grow" onClick={() => void download()}>Download backup</button><button className="btn grow" onClick={() => file.current?.click()}>Restore or import</button></div>
      <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void load(f); e.target.value = ""; }} />
      <span className="tiny muted">Restore takes a backup from this version or from the old version of the app. Importing twice never duplicates anything.</span>
      {msg && <span className="small" role="status">{msg}</span>}
      <button className="btn ghost danger" onClick={onWipe}>Delete data on this device</button>
    </section>
  );
}
