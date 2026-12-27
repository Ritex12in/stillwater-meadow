// How the machines sound, made here from noise and tones: the tick of a wheel running free, water along the planks and the sail shaking, the balloon's burner, engines that
// turn faster as you ask more of them, a jet's roar and whine, and the double thump of going through the speed of sound. One set of voices at a time: of the machine you are on.
import { audio, playing, noise, voice } from '../systems/audio.js';
import { clamp, smooth, lerp } from '../core/math.js';
import { player } from '../characters/player.js';
import { ride } from '../systems/ride.js';

const loop = (ctx, buf, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * 3); return s; };
const filter = (ctx, type, f, q = 0.8) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
const gain = (ctx, v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; };
const tone = (ctx, type, f) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
/** Set a knob over about `s` seconds. */
const to = (p, v, s = 0.08) => p.setTargetAtTime(v, audio.ctx.currentTime, s);
/** Noise through a filter, as a voice of its own: `{ g, f }` (how loud, how high). */
function hiss(ctx, out, { brown = false, type = 'bandpass', f = 800, q = 0.7, rate = 1 }, list) { const s = loop(ctx, brown ? audio.brownBuf : audio.whiteBuf, rate), b = filter(ctx, type, f, q), g = gain(ctx); s.connect(b).connect(g).connect(out); list.push(s); return { g: g.gain, f: b.frequency }; }
/** An engine: its beat (a rough tone and one half as high) through a pipe; `beat(hz, how loud, how open)`. */
function engine(ctx, out, list, { rough = 0.5, sub = 0.6 } = {}) {
  const a = tone(ctx, 'sawtooth', 40), b = tone(ctx, 'square', 20), m = gain(ctx, rough), n = gain(ctx, sub), pipe = filter(ctx, 'lowpass', 300, 1.4), g = gain(ctx), am = gain(ctx, 0.75), wob = tone(ctx, 'sine', 9), wg = gain(ctx, 0.25);
  a.connect(m).connect(pipe); b.connect(n).connect(pipe); pipe.connect(am).connect(g).connect(out); wob.connect(wg).connect(am.gain); list.push(a, b, wob);
  return { beat(hz, loud, open) { to(a.frequency, hz); to(b.frequency, hz / 2); to(wob.frequency, hz / 6); to(pipe.frequency, open); to(g.gain, loud); } };
}

/** What each kind sounds like: builds its voices and gives `set(s, dt)`, called each frame. */
const VOICES = {
  bicycle(ctx, out, list) {
    const road = hiss(ctx, out, { type: 'bandpass', f: 500, q: 0.5 }, list), chain = hiss(ctx, out, { type: 'bandpass', f: 3100, q: 3 }, list); let tick = 0;
    return (s, dt) => {
      const v = Math.abs(s.v); to(road.g, 0.05 * smooth(0.5, 14, v) * (s.soft === 'ground' ? 1 : 1.7)); to(road.f, s.soft === 'sand' ? 1500 : 380 + v * 22); to(chain.g, 0.012 * (s.push || 0));
      // (the freewheel: it ticks when you do not pedal)
      if (v > 1 && (s.push || 0) < 0.12) { tick -= dt * v; if (tick < 0) { tick = 0.34; click(ctx, out, 2600, 0.035); } }
    };
  },
  sailboat(ctx, out, list) {
    const water = hiss(ctx, out, { type: 'bandpass', f: 520, q: 0.5 }, list), bow = hiss(ctx, out, { type: 'highpass', f: 2400 }, list), flap = hiss(ctx, out, { brown: true, type: 'bandpass', f: 190, q: 1.2 }, list), hum = hiss(ctx, out, { brown: true, type: 'bandpass', f: 330, q: 2.5 }, list); let creak = 3;
    return (s, dt) => {
      const v = Math.abs(s.v), k = smooth(0.3, 9, v), lap = 0.75 + 0.25 * Math.sin(s.t * 1.7); to(water.g, (0.02 + 0.13 * k) * lap); to(water.f, 380 + 420 * k); to(bow.g, 0.028 * k * k * (0.7 + 0.3 * Math.sin(s.t * 2.3)));
      const shake = (s.luff || 0) * (s.sail || 0); to(flap.g, 0.9 * shake * Math.max(0, Math.sin(s.t * 17)) ** 2, 0.015); to(hum.g, 0.1 * (s.sail || 0) * smooth(4, 12, s.blows ? s.blows.speed : 0));
      creak -= dt * (0.5 + Math.abs(s.heel || 0) * 5); if (creak < 0) { creak = 2 + Math.random() * 5; groan(ctx, out, 150 + Math.random() * 90, 0.03); }
      if ((s.paddle || 0) > 0.5 && Math.sin(s.t * 3.4) > 0.985 && !s.dipped) { s.dipped = true; splash(ctx, out, 900, 0.09); } else if (Math.sin(s.t * 3.4) < 0) s.dipped = false;
    };
  },
  balloon(ctx, out, list) {
    const roar = hiss(ctx, out, { brown: true, type: 'lowpass', f: 700 }, list), jet = hiss(ctx, out, { type: 'bandpass', f: 1500, q: 0.6 }, list), air = hiss(ctx, out, { brown: true, type: 'bandpass', f: 260, q: 1.5 }, list); let creak = 4;
    return (s, dt) => { const b = s.burn || 0; to(roar.g, 0.4 * b, 0.05); to(jet.g, 0.04 * b, 0.05); to(air.g, 0.05 * smooth(20, 500, s.alt)); creak -= dt; if (creak < 0) { creak = 3 + Math.random() * 7; groan(ctx, out, 260 + Math.random() * 160, 0.016); } };
  },
  buggy(ctx, out, list) {
    const e = engine(ctx, out, list), dirt = hiss(ctx, out, { type: 'bandpass', f: 420, q: 0.4 }, list), cough = hiss(ctx, out, { brown: true, type: 'lowpass', f: 240 }, list);
    return (s) => {
      // (four gears: the beat climbs and falls back)
      const v = Math.abs(s.v), top = [7, 13, 20, 34], q = top.findIndex((t) => v < t), i = q < 0 ? 3 : q, from = i ? top[i - 1] * 0.62 : 0, r = clamp((v - from) / (top[i] - from), 0, 1), live = s.fuel > 0 ? 1 : 0, hz = 34 + 78 * r * (0.55 + 0.45 * s.power) + (s.air ? 26 * s.power : 0);
      e.beat(hz, live * (0.05 + 0.075 * s.power), 230 + 900 * s.power + 500 * r); to(cough.g, live * (0.12 + 0.1 * s.power)); to(dirt.g, s.air ? 0 : 0.085 * smooth(1, 22, v) * (s.soft === 'ground' ? 1 : 1.5)); to(dirt.f, s.soft === 'sand' ? 1300 : 400 + v * 14);
    };
  },
  seaplane(ctx, out, list) {
    const e = engine(ctx, out, list, { rough: 0.45, sub: 0.75 }), e2 = engine(ctx, out, list, { rough: 0.35, sub: 0.6 }), prop = hiss(ctx, out, { brown: true, type: 'bandpass', f: 300, q: 0.8 }, list), spray = hiss(ctx, out, { type: 'bandpass', f: 1500, q: 0.4 }, list);
    return (s) => { const live = s.fuel > 0 ? 1 : 0.0, p = s.power, hz = 38 + 46 * p; e.beat(hz, live * (0.055 + 0.07 * p), 260 + 620 * p); e2.beat(hz * 1.018 + 0.4, live * (0.04 + 0.05 * p), 220 + 500 * p); to(prop.g, 0.16 * smooth(5, 60, s.v) + live * 0.1 * p); to(spray.g, s.wet ? 0.13 * smooth(2, 28, s.v) : 0); };
  },
  jet(ctx, out, list) { return turbine(ctx, out, list, { low: 520, whine: 1500, top: 200 }); },
  supersonic(ctx, out, list) { return turbine(ctx, out, list, { low: 400, whine: 1150, top: 340 }); },
  board(ctx, out, list) {
    const jet = hiss(ctx, out, { type: 'bandpass', f: 900, q: 0.7 }, list), low = hiss(ctx, out, { brown: true, type: 'lowpass', f: 260 }, list), h = tone(ctx, 'sine', 210), hg = gain(ctx); h.connect(hg).connect(out); list.push(h);
    return (s) => { const p = s.power; to(jet.g, 0.012 + 0.05 * p); to(jet.f, 700 + 900 * p); to(low.g, 0.07 + 0.2 * p); to(h.frequency, 180 + 170 * p + 4 * Math.abs(s.v)); to(hg.gain, 0.008 + 0.01 * p); };
  },
  skates(ctx, out, list) {
    const roll = hiss(ctx, out, { type: 'bandpass', f: 620, q: 0.8 }, list), whirr = hiss(ctx, out, { type: 'bandpass', f: 2700, q: 4 }, list);
    return (s) => { const v = Math.abs(s.v), on = s.air ? 0 : 1; to(roll.g, on * 0.055 * smooth(0.4, 12, v)); to(roll.f, 420 + v * 34); to(whirr.g, on * 0.01 * smooth(3, 14, v)); };
  },
  bare(ctx, out, list) { return turbine(ctx, out, list, { low: 460, whine: 1300, top: 340 }); },
};
/** A jet: a deep roar, a whine that climbs with its power, the air along it, the fire behind when you ask for all of it. */
function turbine(ctx, out, list, { low, whine, top }) {
  const roar = hiss(ctx, out, { brown: true, type: 'lowpass', f: low }, list), air = hiss(ctx, out, { type: 'bandpass', f: 900, q: 0.4 }, list), fire = hiss(ctx, out, { brown: true, type: 'bandpass', f: 150, q: 0.9, rate: 0.7 }, list), w = tone(ctx, 'triangle', whine), w2 = tone(ctx, 'sine', whine * 1.5), wg = gain(ctx); w.connect(wg); w2.connect(wg); wg.connect(out); list.push(w, w2);
  return (s) => { const live = s.fuel > 0 || s.kind.bare ? 1 : 0, p = s.power, v = clamp(s.v / top, 0, 1.2); to(roar.g, live * (0.13 + 0.27 * p), 0.2); to(roar.f, low * (0.6 + 0.9 * p), 0.2); to(air.g, 0.075 * v * v * lerp(1, 0.45, smooth(200, 1500, s.alt))); to(air.f, 700 + 700 * v); to(fire.g, live * 0.65 * (s.fast || 0), 0.12); to(w.frequency, whine * (0.35 + 0.65 * p), 0.4); to(w2.frequency, whine * 1.498 * (0.35 + 0.65 * p), 0.4); to(wg.gain, live * (0.017 - 0.007 * v), 0.3); };
}
function click(ctx, out, f, vol) { const t = ctx.currentTime, s = noise(ctx), b = filter(ctx, 'bandpass', f, 5), g = gain(ctx); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03); s.connect(b).connect(g).connect(out); s.start(t, Math.random() * 3); s.stop(t + 0.05); }
function groan(ctx, out, f, vol) { const t = ctx.currentTime, o = ctx.createOscillator(), b = filter(ctx, 'bandpass', f * 3, 4), g = gain(ctx); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * (0.8 + Math.random() * 0.4), t + 0.35); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42); o.connect(b).connect(g).connect(out); o.start(t); o.stop(t + 0.45); }
function splash(ctx, out, f, vol) { const t = ctx.currentTime, s = noise(ctx), b = filter(ctx, 'bandpass', f, 0.7), g = gain(ctx); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5); s.connect(b).connect(g).connect(out); s.start(t, Math.random() * 3); s.stop(t + 0.55); }

/** The bicycle's bell: two strokes. */
export function ring() {
  if (!playing()) return; const ctx = audio.ctx, t = ctx.currentTime; for (const at of [0, 0.16]) for (const [f, v] of [[2093, 0.05], [3140, 0.03], [5230, 0.014]]) { const o = ctx.createOscillator(), g = gain(ctx); o.frequency.value = f; g.gain.setValueAtTime(0.0001, t + at); g.gain.linearRampToValueAtTime(v, t + at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.9); o.connect(g).connect(audio.buses.ambience); o.start(t + at); o.stop(t + at + 1); }
}
/** Through the speed of sound: two thumps close together, rolling away over the land. */
export function boom() {
  if (!playing()) return; const ctx = audio.ctx, t = ctx.currentTime;
  for (const [at, v] of [[0, 1], [0.13, 0.8]]) { const o = ctx.createOscillator(), g = gain(ctx), s = noise(ctx), f = filter(ctx, 'lowpass', 420), h = gain(ctx); o.frequency.setValueAtTime(92, t + at); o.frequency.exponentialRampToValueAtTime(26, t + at + 0.45); g.gain.setValueAtTime(0.0001, t + at); g.gain.linearRampToValueAtTime(0.75 * v, t + at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.7); o.connect(g).connect(audio.buses.ambience); o.start(t + at); o.stop(t + at + 0.75); h.gain.setValueAtTime(0.0001, t + at); h.gain.linearRampToValueAtTime(0.5 * v, t + at + 0.006); h.gain.exponentialRampToValueAtTime(0.0001, t + at + 1.6); s.connect(f).connect(h).connect(audio.buses.ambience); s.start(t + at, Math.random() * 2); s.stop(t + at + 1.7); }
}
/** A thud: wheels coming down, a hull on the water. `hard` 0..1. */
export function thud(hard = 0.5, water = false) {
  const v = voice(player.x, player.z, 60, 0.35 + 0.65 * clamp(hard, 0, 1), 'ambience'); if (!v) return; const { ctx, out, t } = v, s = noise(ctx), f = filter(ctx, water ? 'bandpass' : 'lowpass', water ? 700 : 190, 0.7), g = gain(ctx); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(water ? 0.8 : 1.6, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + (water ? 0.9 : 0.3)); s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 3); s.stop(t + 1);
}

let now = null;
function hush() { if (!now) return; const { out, list } = now, t = audio.ctx.currentTime; out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(0, t, 0.12); list.forEach((s) => { try { s.stop(t + 0.8); } catch (e) { void e; } }); setTimeout(() => { try { out.disconnect(); } catch (e) { void e; } }, 1200); now = null; }
/** systems/ride.js: `true` you got on, `false` off; `null, dt` each frame. */
export function hum(on, dt = 0) {
  if (on === false) { hush(); return; } if (!ride.on || !playing()) { if (now) hush(); return; }
  if (now && now.kind !== ride.kind) hush();
  if (!now) { const make = VOICES[ride.kind.id]; if (!make) return; const ctx = audio.ctx, out = gain(ctx), list = []; out.connect(audio.buses.ambience); const set = make(ctx, out, list); out.gain.setTargetAtTime(1, ctx.currentTime, 0.25); now = { kind: ride.kind, out, list, set }; }
  if (on === null) { now.set(ride, dt); if (ride.bump) { thud(clamp(Math.abs(ride.bump), 0.2, 1), ride.wet); ride.bump = 0; } }
}
