import { kvGet, kvSet } from "../db/db";
import { applyImport } from "../db/repo";
import { importV1, readV1 } from "./importV1";

/** The old app kept everything in localStorage under this key. It is read, never changed or removed. */
export const V1_KEY = "cali-climb-log-v1";

export async function importLocalV1(): Promise<number> {
  if (await kvGet("localV1Imported", false)) return 0;
  if (localStorage.getItem("ha-v2-skip-local-import")) return 0;
  const raw = localStorage.getItem(V1_KEY);
  if (!raw) { await kvSet("localV1Imported", true); return 0; }
  const v1 = readV1(JSON.parse(raw));
  if (!v1) { await kvSet("localV1Imported", true); return 0; }
  const x = importV1(v1);
  await applyImport(x);
  await kvSet("localV1Imported", true);
  return x.summary.sessions;
}
