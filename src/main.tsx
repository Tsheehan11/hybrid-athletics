import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "./styles.css";
import App from "./App";
import { importLocalV1 } from "./legacy/local";
import { startSync } from "./sync/sync";
import { registerSW } from "virtual:pwa-register";

/** Ask the browser not to clear this site's IndexedDB under storage pressure (Safari otherwise may after weeks unused). */
function keepStorage() {
  const s = navigator.storage;
  if (!s?.persist) return;
  void (s.persisted ? s.persisted() : Promise.resolve(false)).then((yes) => (yes ? true : s.persist())).catch(() => {});
}

async function boot() {
  keepStorage();
  // bring over logs the old version of the app left on this device (same site, same browser)
  try { await importLocalV1(); } catch (e) { console.warn("Old data import skipped:", e); }
  createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
  startSync();
  // A home-screen app can stay open for days, so look for a new deploy whenever it comes back to the front
  // and once an hour. autoUpdate then swaps in the new version and reloads.
  registerSW({
    immediate: true,
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      const check = () => { if (navigator.onLine) void reg.update().catch(() => {}); };
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
      setInterval(check, 60 * 60 * 1000);
    },
  });
}
void boot();
