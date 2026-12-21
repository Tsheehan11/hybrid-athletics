/* Timer beeps. On iPhone, a home-screen app's Web Audio is muted by the silent switch and stops when the app leaves
   the screen, while an <audio> element keeps playing (iOS 15.4+). So each beep is a small WAV played through an
   <audio> element, with the old Web Audio beep as the fallback. */

export type Tone = { freq: number; at?: number; dur?: number };
export type Sound = "start" | "next" | "done" | "rest";

const SOUNDS: Record<Sound, { tones: Tone[]; buzz: number | number[] }> = {
  start: { tones: [{ freq: 880 }], buzz: 120 },
  next: { tones: [{ freq: 660 }], buzz: 120 },
  done: { tones: [{ freq: 990 }, { freq: 990, at: 0.22 }], buzz: [120, 100, 120] },
  rest: { tones: [{ freq: 880, dur: 0.25 }], buzz: [120, 60, 120] },
};

const RATE = 22050;
const GAIN = 0.12; // the <audio> volume can't be set on iOS, so the loudness lives in the file

/** A mono 16-bit WAV of the tones: sines with 5 ms fades so they don't click. */
export function toneWav(tones: Tone[], gain = GAIN): Uint8Array<ArrayBuffer> {
  const end = Math.max(...tones.map((t) => (t.at ?? 0) + (t.dur ?? 0.16)));
  const n = Math.ceil(end * RATE);
  const buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVE");
  str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, n * 2, true);
  const fade = 0.005 * RATE;
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (const t of tones) {
      const a = Math.round((t.at ?? 0) * RATE), len = Math.round((t.dur ?? 0.16) * RATE), k = i - a;
      if (k < 0 || k >= len) continue;
      s += Math.sin((2 * Math.PI * t.freq * k) / RATE) * Math.min(1, k / fade, (len - k) / fade);
    }
    v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s * gain)) * 0x7fff, true);
  }
  return new Uint8Array(buf);
}

const els = new Map<Sound, HTMLAudioElement>();
let ctx: AudioContext | null = null;

function element(name: Sound): HTMLAudioElement | null {
  const had = els.get(name);
  if (had) return had;
  try {
    if (typeof Audio === "undefined" || typeof URL === "undefined" || !URL.createObjectURL) return null;
    const a = new Audio(URL.createObjectURL(new Blob([toneWav(SOUNDS[name].tones)], { type: "audio/wav" })));
    a.preload = "auto";
    els.set(name, a);
    return a;
  } catch { return null; }
}

/** Call from the tap that starts a timer: phones only let a page play sound later once it has played in a tap. */
export function primeAudio() {
  for (const name of Object.keys(SOUNDS) as Sound[]) {
    const a = element(name);
    if (!a || a.dataset.primed) continue;
    a.dataset.primed = "1";
    try {
      a.muted = true;
      void a.play().then(() => { a.pause(); a.currentTime = 0; }).catch(() => {}).finally(() => { a.muted = false; });
    } catch { a.muted = false; }
  }
  try {
    const A = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = ctx || new A();
    void ctx.resume?.();
  } catch { ctx = null; }
}

/** The old Web Audio beep, used when the <audio> element can't play. */
function webBeep(name: Sound) {
  try {
    if (!ctx) {
      const A = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new A();
    }
    for (const t of SOUNDS[name].tones) {
      const o = ctx.createOscillator(), g = ctx.createGain(), at = ctx.currentTime + (t.at ?? 0);
      o.frequency.value = t.freq; g.gain.value = 0.08; o.connect(g); g.connect(ctx.destination); o.start(at); o.stop(at + (t.dur ?? 0.16));
    }
  } catch { /* no audio */ }
}

export function beep(name: Sound) {
  try { navigator.vibrate?.(SOUNDS[name].buzz); } catch { /* not supported */ }
  const a = element(name);
  if (!a) { webBeep(name); return; }
  try {
    a.muted = false;
    a.currentTime = 0;
    const p = a.play();
    if (p) p.catch(() => webBeep(name));
  } catch { webBeep(name); }
}
