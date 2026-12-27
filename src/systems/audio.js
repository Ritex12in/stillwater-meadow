// The audio mixer. Everything plays through one of four buses so each can have its own volume:
//   ambience (wind, water, rain, birds, footsteps)   animals (voices, purring)   music   ui
// The context is created on the first user gesture, suspended while the tab is hidden, and
// faded in and out when sound is switched on or off.
import { clamp, rnd } from '../core/math.js';

export const audio = {
  ctx: null,
  enabled: false,
  master: null,
  out: null,                          // behind it: what is really heard
  buses: {},
  volumes: { master: 0.9, ambience: 1, animals: 1, music: 0.8, ui: 0.8 },
  whiteBuf: null,
  brownBuf: null,
  listener: { x: 0, z: 0, yaw: 0 },   // updated from the camera each frame
};
const listeners = new Set();
/** Called with `enabled` whenever sound is switched on or off. */
export const onSoundChange = (fn) => listeners.add(fn);

function noiseBuffer(ctx, brown) {
  const len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
  }
  return buf;
}

function createContext() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  const ctx = new AC();
  audio.ctx = ctx;
  audio.master = ctx.createGain();
  audio.master.gain.value = 0;
  // (a hard stop a little under full, for a storm, a jet and its boom at once: what lies below it is not touched. Such a node also makes everything louder by a fixed amount, which is taken off again behind it)
  const stop = ctx.createDynamicsCompressor(), even = ctx.createGain(); stop.threshold.value = -4; stop.knee.value = 0; stop.ratio.value = 20; stop.attack.value = 0.002; stop.release.value = 0.2; even.gain.value = 10 ** (-3.8 * 0.6 / 20);
  audio.master.connect(stop).connect(even).connect(ctx.destination); audio.out = even;
  for (const name of ['ambience', 'animals', 'music', 'ui']) {
    const g = ctx.createGain();
    g.gain.value = audio.volumes[name];
    g.connect(audio.master);
    audio.buses[name] = g;
  }
  audio.whiteBuf = noiseBuffer(ctx, false);
  audio.brownBuf = noiseBuffer(ctx, true);
  buildBeds();
  return true;
}

/** Turn all sound on or off. Must first be called from a click or key press. */
export function setSoundEnabled(on) {
  if (on && !audio.ctx && !createContext()) return false;
  if (!audio.ctx) return false;
  audio.enabled = on;
  if (on) audio.ctx.resume();
  const now = audio.ctx.currentTime, g = audio.master.gain;
  g.cancelScheduledValues(now);
  g.setValueAtTime(g.value, now);
  g.linearRampToValueAtTime(on ? audio.volumes.master : 0, now + 1.2);
  listeners.forEach((fn) => fn(on));
  return true;
}

export function setVolume(name, v) {
  audio.volumes[name] = clamp(v, 0, 1);
  if (!audio.ctx) return;
  if (name === 'master') { if (audio.enabled) audio.master.gain.setTargetAtTime(audio.volumes.master, audio.ctx.currentTime, 0.05); }
  else if (audio.buses[name]) audio.buses[name].gain.setTargetAtTime(audio.volumes[name], audio.ctx.currentTime, 0.05);
}

// Pause audio with the tab; resume only if sound was on.
document.addEventListener('visibilitychange', () => {
  if (!audio.ctx) return;
  if (document.hidden) audio.ctx.suspend();
  else if (audio.enabled) audio.ctx.resume();
});

export const playing = () => !!(audio.ctx && audio.enabled);
export const noise = (ctx) => { const s = ctx.createBufferSource(); s.buffer = audio.whiteBuf; return s; };

/**
 * A gain node panned and faded for a sound at (x, z), heard from the listener.
 * Returns null when sound is off or the source is out of range.
 */
export function voice(x, z, range = 40, vol = 1, bus = 'animals') {
  if (!playing()) return null;
  const L = audio.listener;
  const dx = x - L.x, dz = z - L.z, d = Math.hypot(dx, dz);
  const near = clamp(1 - d / range, 0, 1);
  if (near <= 0.01) return null;
  const pan = d > 0.01 ? clamp((dx * Math.cos(L.yaw) - dz * Math.sin(L.yaw)) / d, -1, 1) * 0.85 : 0;
  const ctx = audio.ctx, g = ctx.createGain();
  g.gain.value = near * near * vol;
  if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(audio.buses[bus]); }
  else g.connect(audio.buses[bus]);
  return { ctx, out: g, t: ctx.currentTime + 0.02 };
}

/** Short filtered noise burst: splashes, footsteps, crackles. */
export function burst(x, z, { range = 25, vol = 0.12, type = 'bandpass', freq = 900, q = 0.9, attack = 0.02, release = 0.33, bus = 'ambience' } = {}) {
  const v = voice(x, z, range, vol, bus);
  if (!v) return;
  const { ctx, out, t } = v;
  const src = noise(ctx), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(1, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
  src.connect(f).connect(g).connect(out);
  src.start(t, rnd(0, 3)); src.stop(t + attack + release + 0.05);
}

// ── Ambient beds: wind, lapping water, crickets, rain, storm wind, birdsong ──
const beds = {};
function buildBeds() {
  const ctx = audio.ctx, out = audio.buses.ambience;
  const loop = (buf, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(); return s; };
  const filter = (type, f, q = 1) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const lfo = (f, depth, param, type = 'sine') => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; const g = gain(depth); o.connect(g).connect(param); o.start(); };
  // (a slow swell, `f` times a second, between `low` and 1: a gain of its own, never added to the bed's, or it is heard where the bed is silent: the heath's wind blew all over the world like that)
  const swell = (f, low) => { const g = gain((1 + low) / 2); lfo(f, (1 - low) / 2, g.gain); return g; };

  beds.wind = gain(0.13);
  loop(audio.brownBuf).connect(filter('lowpass', 420)).connect(swell(0.07, 0.4)).connect(beds.wind).connect(out);

  beds.water = gain(0);
  const waterF = filter('bandpass', 700, 0.8);
  loop(audio.whiteBuf).connect(waterF).connect(beds.water).connect(out);
  lfo(0.35, 250, waterF.frequency);

  beds.crickets = gain(0);
  const cr = ctx.createOscillator(); cr.frequency.value = 4400; cr.start();
  const crAm = gain(0.5);
  lfo(26, 0.5, crAm.gain, 'square');
  cr.connect(crAm).connect(beds.crickets).connect(out);

  beds.rain = gain(0);
  loop(audio.whiteBuf, 0.93).connect(filter('bandpass', 2400, 0.45)).connect(beds.rain).connect(out);
  beds.gale = gain(0);
  loop(audio.brownBuf, 0.7).connect(filter('lowpass', 650)).connect(beds.gale).connect(out);

  // each country's own bed (docs/beauty-and-discovery.md step 2), faded in by its mood as you cross into it:
  // the desert's high whistling wind, the sea's slow surf on the coast and the cliffs, lush country's insect hum, the
  // ember country's low rumble, the heath's open wind, the north's hollow wind
  beds.whistle = gain(0);
  const wf = filter('bandpass', 1700, 6); loop(audio.whiteBuf, 0.8).connect(wf).connect(swell(0.05, 0.25)).connect(beds.whistle).connect(out);
  lfo(0.09, 500, wf.frequency);
  beds.surf = gain(0);
  loop(audio.brownBuf, 1.2).connect(filter('bandpass', 480, 0.6)).connect(swell(0.11, 0)).connect(beds.surf).connect(out);
  beds.hum = gain(0);
  const hum = ctx.createOscillator(); hum.type = 'sawtooth'; hum.frequency.value = 520; hum.start();
  const humAm = gain(0.4); lfo(0.3, 0.4, humAm.gain); hum.connect(filter('bandpass', 900, 3)).connect(humAm).connect(beds.hum).connect(out);
  beds.rumble = gain(0);
  loop(audio.brownBuf, 0.5).connect(filter('lowpass', 110)).connect(beds.rumble).connect(out);
  beds.moor = gain(0);
  const mf = filter('lowpass', 900); loop(audio.brownBuf, 1.1).connect(mf).connect(swell(0.04, 0.3)).connect(beds.moor).connect(out);
  lfo(0.13, 300, mf.frequency);
  beds.hollow = gain(0);
  loop(audio.brownBuf, 0.6).connect(filter('bandpass', 260, 2)).connect(swell(0.06, 0.2)).connect(beds.hollow).connect(out);
}

/** A short tone at the listener, panned at random: a frog's croak, a bell, a crystal tinkle (the countries' voices). */
function tone(freq, { type = 'sine', vol = 0.03, attack = 0.01, release = 0.3, bend = 1, pulses = 1, gap = 0.09 } = {}) {
  const ctx = audio.ctx, now = ctx.currentTime;
  const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
  if (pan.pan) pan.pan.value = rnd(-0.85, 0.85);
  pan.connect(audio.buses.ambience);
  for (let k = 0; k < pulses; k++) {
    const t0 = now + k * gap, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0); if (bend !== 1) o.frequency.exponentialRampToValueAtTime(freq * bend, t0 + attack + release);
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + release);
    o.connect(g).connect(pan); o.start(t0); o.stop(t0 + attack + release + 0.05);
  }
}
const PENTA = [523.3, 587.3, 659.3, 784, 880, 1046.5];
/** The countries' voices, each on its own clock: frogs in the swamp, crackle in the ember country, chimes in the enchanted wood, tinkling frost in the snow. */
const voices = { frog: 3, crackle: 2, chime: 4, frost: 5 };
function countryVoices(dt, m, s) {
  const g = (k) => (m && m[k]) || 0;
  for (const k in voices) voices[k] -= dt;
  if (voices.frog <= 0) { const w = g('swamp') + g('lush') * 0.15; if (w > 0.15 && s.rain < 0.6) tone(140 + rnd() * 90, { type: 'square', vol: 0.02 * w * (0.4 + s.eve), attack: 0.005, release: 0.05, pulses: 2 + Math.floor(rnd() * 4), gap: 0.07 }); voices.frog = rnd(0.8, 3) / Math.max(0.3, w); }
  if (voices.crackle <= 0) { const w = g('volcanic'); if (w > 0.15) burst(audio.listener.x + rnd(-6, 6), audio.listener.z + rnd(-6, 6), { vol: 0.05 * w, freq: 2500 + rnd() * 2500, q: 1.5, attack: 0.003, release: 0.06 }); voices.crackle = rnd(0.1, 0.9) / Math.max(0.3, w); }
  if (voices.chime <= 0) { const w = g('enchanted'); if (w > 0.15) tone(PENTA[Math.floor(rnd() * PENTA.length)] * 2, { vol: 0.014 * w, attack: 0.005, release: 1.6 }); voices.chime = rnd(1.5, 5) / Math.max(0.3, w); }
  if (voices.frost <= 0) { const w = g('snow'); if (w > 0.3 && s.storm < 0.2) tone(3800 + rnd() * 2400, { vol: 0.006 * w, attack: 0.002, release: 0.25, pulses: 1 + Math.floor(rnd() * 3), gap: 0.05 }); voices.frost = rnd(2, 7) / Math.max(0.3, w); }
}

let nextChirp = 2;
function chirp(day) {
  const ctx = audio.ctx, now = ctx.currentTime;
  const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
  if (pan.pan) pan.pan.value = rnd(-0.8, 0.8);
  pan.connect(audio.buses.ambience);
  const notes = 2 + Math.floor(rnd() * 4), base = 2600 + rnd() * 1600, vol = 0.045 * day;
  for (let k = 0; k < notes; k++) {
    const t0 = now + k * (0.11 + rnd() * 0.05);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(base * (1 + rnd() * 0.1), t0);
    o.frequency.exponentialRampToValueAtTime(base * (rnd() < 0.5 ? 1.45 : 0.75), t0 + 0.08);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.1);
    o.connect(g).connect(pan);
    o.start(t0); o.stop(t0 + 0.12);
  }
}

/** Steer the ambient beds from the world state. `s` = { nearWater, day, eve, rain, storm, snow, wind, bugs, moods, birds (false: they have gone) }. */
export function updateBeds(dt, s) {
  if (!playing()) return;
  const k = 1 - Math.exp(-2 * dt);
  const to = (node, v) => { node.gain.value += (v - node.gain.value) * k; };
  to(beds.water, (0.02 + s.nearWater * 0.085) * (1 - s.snow * 0.5));
  to(beds.crickets, s.eve * 0.012 * (1 - s.rain) * (1 - s.snow) * s.bugs);
  to(beds.rain, s.rain * 0.11 + s.storm * 0.05);
  to(beds.gale, s.storm * 0.28 + s.wind * 0.04);
  const m = s.moods || {}, g = (k) => m[k] || 0, calm = (1 - s.storm) * (1 - s.rain * 0.6);
  // (the general wind gives way where a country has a wind of its own)
  beds.wind.gain.value = (0.13 * (1 - s.snow * 0.6) + s.wind * 0.08) * (1 - 0.5 * Math.min(1, g('desert') + g('heath') + g('tundra') + g('snow')));
  to(beds.whistle, g('desert') * 0.17 * (0.6 + s.wind) + g('volcanic') * 0.03);
  to(beds.surf, (g('coast') * 0.3 + g('cliffs') * 0.17) * calm);
  to(beds.hum, (g('lush') * 0.006 + g('swamp') * 0.008 + g('plains') * 0.003) * s.day * s.bugs * calm);
  to(beds.rumble, g('volcanic') * 0.2);
  to(beds.moor, g('heath') * 0.18 * (0.7 + s.wind * 0.6));
  to(beds.hollow, (g('tundra') + g('snow') * 0.7) * 0.34 * (0.6 + s.wind * 0.8));
  countryVoices(dt, m, s);
  // birdsong: most in lush country and the meadow, little on the heath, none in the desert, the ember country or the snow
  const song = s.moods ? Math.max(0, g('meadow') + g('lush') * 1.4 + g('plains') + g('heath') * 0.5 + g('enchanted') * 0.8 + g('cliffs') * 0.4 + g('coast') * 0.4 + g('swamp') * 0.5 + g('tundra') * 0.2 + Math.max(0, 1 - Object.values(m).reduce((a, b) => a + b, 0))) : 1;
  nextChirp -= dt;
  if (nextChirp <= 0) {
    if (s.birds !== false && s.day > 0.3 && s.rain < 0.2 && s.snow < 0.4 && s.storm < 0.1 && song > 0.1) chirp(s.day);
    nextChirp = 1.5 + (rnd() * 5) / Math.max(s.day, 0.2) / Math.max(0.15, Math.min(1.6, song));
  }
}
/** For tests: each bed's level just now (0 when sound is off). */
export const bedView = () => Object.fromEntries(Object.entries(beds).map(([k, b]) => [k, b.gain.value]));
