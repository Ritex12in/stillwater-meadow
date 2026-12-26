// What the rocket sounds like: the roar, which comes later and duller the further off you stand, the hiss of cold gas, the work on
// it, and the small bells of the count. All made of noise and a few sines; every one of them gives nothing while the sound is off.
import { audio, playing, voice, noise } from '../systems/audio.js';
import { clamp } from '../core/math.js';

const filter = (c, type, f, q = 0.8) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
const loop = (c, buf) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; return s; };
/** How many seconds sound takes from a spot to you. */
export const lag = (x, z) => Math.hypot(x - audio.listener.x, z - audio.listener.z) / 343;
/**
 * The engine: `secs` long at strength `vol`, from (x, z); it reaches 3 km. `inside`: heard through the walls of the ship, without delay.
 * Gives `{ to(v, secs), stop(secs) }`, or null while there is no sound.
 */
export function roar(x, z, secs, vol = 1, inside = false) {
  if (!playing()) return null;
  const c = audio.ctx, L = audio.listener, d = inside ? 0 : Math.hypot(x - L.x, z - L.z), k = inside ? 0.55 : clamp(1 - d / 3000, 0, 1) ** 2 / (1 + d / 260); if (k < 0.004) return null;
  const t = c.currentTime + 0.03 + d / 343, end = t + secs, out = c.createGain(), dull = filter(c, 'lowpass', inside ? 260 : 130 + 2400 * Math.exp(-d / 210), 0.4); out.gain.value = 0.0001; dull.connect(out).connect(audio.buses[inside ? 'music' : 'ambience']); // (on the way out the sounds of the land are hushed: this one is not of the land)
  const env = c.createGain(); env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(vol * k, t + 0.7); env.gain.setValueAtTime(vol * k, Math.max(t + 0.71, end - 1.4)); env.gain.exponentialRampToValueAtTime(0.0001, end + 0.4); env.connect(dull); out.gain.setValueAtTime(1, t);
  const low = loop(c, audio.brownBuf), lowG = c.createGain(); lowG.gain.value = 2.6; low.connect(filter(c, 'lowpass', 210)).connect(lowG).connect(env);
  const mid = loop(c, audio.whiteBuf), midG = c.createGain(), tear = c.createGain(); midG.gain.value = 0.32; mid.playbackRate.value = 0.5; mid.connect(filter(c, 'bandpass', 520, 0.5)).connect(tear).connect(midG).connect(env); // (it tears at the air: a crackle)
  const n = Math.min(400, Math.ceil(secs * 24)), curve = new Float32Array(n); for (let i = 0; i < n; i++) curve[i] = 0.45 + 1.1 * Math.random() ** 3; tear.gain.setValueCurveAtTime(curve, t, secs);
  const hum = c.createOscillator(), humG = c.createGain(); hum.type = 'triangle'; hum.frequency.setValueAtTime(31, t); hum.frequency.linearRampToValueAtTime(44, end); humG.gain.value = 0.42; hum.connect(humG).connect(env);
  for (const s of [low, mid, hum]) { s.start(t); s.stop(end + 0.6); }
  return { to(v, s = 1) { const now = c.currentTime; out.gain.cancelScheduledValues(now); out.gain.setTargetAtTime(v, now, s / 3); }, stop(s = 0.4) { const now = c.currentTime; out.gain.cancelScheduledValues(now); out.gain.setTargetAtTime(0.0001, now, s / 3); for (const q of [low, mid, hum]) q.stop(now + s * 2 + 0.1); } };
}
/** A bang, and what it leaves in the air; late, as the roar is. */
export function bang(x, z, vol = 1) {
  if (!playing()) return; const c = audio.ctx, d = Math.hypot(x - audio.listener.x, z - audio.listener.z), k = clamp(1 - d / 2400, 0, 1) ** 2 / (1 + d / 220), t = c.currentTime + 0.02 + d / 343; if (k < 0.004) return;
  const g = c.createGain(), s = noise(c), f = filter(c, 'lowpass', 900, 0.6); f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(70, t + 1.1); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1.7 * vol * k, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9); s.connect(f).connect(g).connect(audio.buses.ambience); s.start(t, Math.random() * 2); s.stop(t + 2);
  const o = c.createOscillator(), og = c.createGain(); o.frequency.setValueAtTime(88, t); o.frequency.exponentialRampToValueAtTime(27, t + 0.5); og.gain.setValueAtTime(0.9 * vol * k, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.9); o.connect(og).connect(audio.buses.ambience); o.start(t); o.stop(t + 1);
}
/** Gas let off: `secs` of it. */
export function hiss(x, z, secs = 1.2, vol = 0.3, freq = 3200) { const v = voice(x, z, 90, vol, 'ambience'); if (!v) return; const { ctx: c, out, t } = v, s = noise(c), g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + secs); s.connect(filter(c, 'highpass', freq)).connect(g).connect(out); s.start(t, Math.random() * 2); s.stop(t + secs + 0.1); }
/** Iron on iron, `f` Hz: a hammer (`ring` short), the arm coming to rest (long and low). */
export function clang(x, z, f = 1700, vol = 0.2, ring = 0.35, range = 90) {
  const v = voice(x, z, range, vol, 'ambience'); if (!v) return; const { ctx: c, out, t } = v;
  for (const [k, a] of [[1, 1], [2.76, 0.5], [5.4, 0.25]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f * k * (0.99 + Math.random() * 0.02); g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(0.0001, t + ring / k ** 0.5); o.connect(g).connect(out); o.start(t); o.stop(t + ring + 0.05); }
  const s = noise(c), g = c.createGain(); g.gain.setValueAtTime(0.8, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03); s.connect(filter(c, 'bandpass', 2600, 1)).connect(g).connect(out); s.start(t, Math.random() * 2); s.stop(t + 0.05);
}
/** The welder's arc: a short ragged buzz. */
export function arc(x, z, secs = 0.3, vol = 0.12) { const v = voice(x, z, 60, vol, 'ambience'); if (!v) return; const { ctx: c, out, t } = v, o = c.createOscillator(), g = c.createGain(), n = 24, curve = new Float32Array(n); o.type = 'sawtooth'; o.frequency.value = 96; for (let i = 0; i < n; i++) curve[i] = i === n - 1 ? 0 : Math.random(); g.gain.setValueCurveAtTime(curve, t, secs); o.connect(filter(c, 'highpass', 1500)).connect(g).connect(out); o.start(t); o.stop(t + secs + 0.05); }
/** A small bell, for the count and for a section that stands: near your ear, wherever you are. `notes` in Hz, `gap` seconds apart. */
export function bell(notes, vol = 0.16, gap = 0.14, long = 1.6, bus = 'ui') {
  if (!playing()) return; const c = audio.ctx, out = audio.buses[bus];
  notes.forEach((f, i) => { const t = c.currentTime + 0.02 + i * gap; for (const [k, a, l] of [[1, 1, 1], [2.01, 0.34, 0.55], [3.02, 0.12, 0.3]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f * k; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * a, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + long * l); o.connect(g).connect(out); o.start(t); o.stop(t + long * l + 0.05); } });
}
/** A chord that comes and goes slowly: the way, and the last page. Gives a way to end it. */
export function chord(notes, vol = 0.05, up = 2.5, hold = 6, down = 4) {
  if (!playing()) return () => {}; const c = audio.ctx, t = c.currentTime + 0.02, g = c.createGain(), f = filter(c, 'lowpass', 900, 0.3), os = []; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + up); g.gain.setValueAtTime(vol, t + up + hold); g.gain.linearRampToValueAtTime(0.0001, t + up + hold + down); f.connect(g).connect(audio.buses.music);
  for (const n of notes) for (const det of [-3, 3]) { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = n; o.detune.value = det; o.connect(f); o.start(t); o.stop(t + up + hold + down + 0.1); os.push(o); }
  return (secs = 1) => { const now = c.currentTime; g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(0.0001, now, secs / 3); for (const o of os) o.stop(now + secs * 2); };
}
