import { describe, expect, it } from "vitest";
import { toneWav } from "./sound";

describe("toneWav", () => {
  it("writes a mono 16-bit WAV as long as its last tone", () => {
    const w = toneWav([{ freq: 990 }, { freq: 990, at: 0.22 }]);
    const v = new DataView(w.buffer);
    const txt = (o: number) => String.fromCharCode(...w.slice(o, o + 4));
    expect(txt(0)).toBe("RIFF"); expect(txt(8)).toBe("WAVE"); expect(txt(36)).toBe("data");
    expect(v.getUint16(22, true)).toBe(1); // mono
    expect(v.getUint16(34, true)).toBe(16);
    const rate = v.getUint32(24, true), samples = v.getUint32(40, true) / 2;
    expect(samples).toBe(Math.ceil(0.38 * rate));
    expect(w.length).toBe(44 + samples * 2);
  });

  it("starts and ends silent, stays under the gain, and is silent between beeps", () => {
    const w = toneWav([{ freq: 990 }, { freq: 990, at: 0.22 }], 0.12);
    const v = new DataView(w.buffer), n = (w.length - 44) / 2, rate = v.getUint32(24, true);
    const at = (i: number) => v.getInt16(44 + i * 2, true) / 0x7fff;
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(at(i)));
    expect(peak).toBeGreaterThan(0.1); expect(peak).toBeLessThanOrEqual(0.12 + 1e-4);
    expect(Math.abs(at(0))).toBeLessThan(0.01);
    expect(Math.abs(at(n - 1))).toBeLessThan(0.01);
    expect(Math.abs(at(Math.round(0.19 * rate)))).toBe(0);
  });
});
