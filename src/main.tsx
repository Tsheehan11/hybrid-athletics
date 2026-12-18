import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "./styles.css";
import App from "./App";
import { importLocalV1 } from "./legacy/local";
import { startSync } from "./sync/sync";
import { registerSW } from "virtual:pwa-register";

async function boot() {
  // bring over logs the old version of the app left on this device (same site, same browser)
  try { await importLocalV1(); } catch (e) { console.warn("Old data import skipped:", e); }
  createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
  startSync();
  registerSW({ immediate: true });
}
void boot();
