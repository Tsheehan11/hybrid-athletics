import "fake-indexeddb/auto";
import { createClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it } from "vitest";
import { HADB, db, useDatabase } from "../db/db";
import { newRoutine, saveRoutine } from "../db/repo";
import { push, tablesMissing } from "./sync";

beforeEach(async () => { useDatabase(new HADB(`t-${Math.random()}`)); await db.open(); });

describe("push", () => {
  it("lets the server fill in optional fields that only some rows have", async () => {
    const a = await newRoutine("Plain"), b = await newRoutine("Old");
    await saveRoutine({ ...(await db.routines.get(b))!, archived: true });
    const sent: { url: string; prefer: string }[] = [];
    const c = createClient("http://localhost", "key", { global: { fetch: async (url, init) => {
      sent.push({ url: String(url), prefer: new Headers(init?.headers).get("Prefer") || "" });
      return new Response(null, { status: 201 });
    } } });
    await push(c, "u1");
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toContain("archived");
    expect(sent[0].prefer).toContain("missing=default"); // otherwise "Plain" is sent with archived = null and refused
    expect((await db.routines.bulkGet([a, b])).map((r) => r!.dirty)).toEqual([0, 0]);
  });
});

describe("tablesMissing", () => {
  it("tells a missing table from a refused row", () => {
    expect(tablesMissing(`relation "public.routines" does not exist`)).toBe(true);
    expect(tablesMissing("Could not find the table 'public.routines' in the schema cache")).toBe(true);
    expect(tablesMissing(`null value in column "archived" of relation "routines" violates not-null constraint`)).toBe(false);
  });
});
