// The sounds of the opening, made on the spot: soft chords for each part of the story, a bell for the new star, a
// rumble for the rock, a watch's ticking as the days are counted, and the air going by on the way down. They run through
// the game's own mixer (systems/audio.js), so its volumes hold here too. Nothing sounds before the first click: a browser
// does not allow it.
import { audio, setSoundEnabled, noise } from '../systems/audio.js';
import { store, saveSoon } from '../systems/save.js';
import { COUNT_FROM, COUNT_RATE } from './stage.js';

const N = (n) => 440 * 2 ** (n / 12); // (steps from the A above middle C)
const CHORDS = { way: [-29, -22, -17, -10], small: [-24, -17, -12, -10, -8, -5], star: [-27, -20, -12, -8, -3], rock: [-31, -24, -19, -16], days: [-29, -22, -17, -15, -12], lands: [-31, -19, -12, -7, -3, 0], home: [-24, -17, -8, -5, 0, 4] };

export function openingSound() {
  let on = store.settings.sound !== false, bus = null, room = null, playing = [];
  const now = () => audio.ctx.currentTime;
  function ready() {
    if (!on || !setSoundEnabled(true)) return false;
    if (!bus) {
      const c = audio.ctx; bus = c.createGain(); bus.gain.value = 0.9; bus.connect(audio.buses.music);
      room = c.createConvolver(); const len = c.sampleRate * 3.4, b = c.createBuffer(2, len, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; } room.buffer = b; const wet = c.createGain(); wet.gain.value = 0.5; room.connect(wet); wet.connect(bus);
    }
    return true;
  }
  /** A place for one part's sounds, which can be let go early. */
  function part() { const g = audio.ctx.createGain(); g.connect(bus); g.connect(room); playing.push(g); return g; }
  function letGo(s = 0.7) { const t = now(); for (const g of playing) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, s / 3); setTimeout(() => g.disconnect(), s * 2000 + 200); } playing = []; }
  function chord(to, notes, at, long, loud = 0.03) {
    const c = audio.ctx, f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(320, at); f.frequency.linearRampToValueAtTime(1300, at + long * 0.6); f.frequency.linearRampToValueAtTime(420, at + long + 2); f.connect(to);
    notes.forEach((n, k) => { for (const off of [-4, 5]) { const o = c.createOscillator(), g = c.createGain(); o.type = k < 2 ? 'sine' : 'triangle'; o.frequency.value = N(n); o.detune.value = off + k; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud * (k < 2 ? 1.7 : 1), at + 1.6 + k * 0.25); g.gain.setValueAtTime(loud * (k < 2 ? 1.7 : 1), at + Math.max(2, long - 0.8)); g.gain.linearRampToValueAtTime(0, at + long + 2.2); o.connect(g); g.connect(f); o.start(at); o.stop(at + long + 2.4); } });
  }
  function bell(to, n, at, loud) { const c = audio.ctx; [[1, 1], [2.01, 0.42], [3.02, 0.2], [5.4, 0.09]].forEach(([m, a]) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = N(n) * m; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud * a, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + 4.2 / Math.sqrt(m)); o.connect(g); g.connect(to); o.start(at); o.stop(at + 4.4); }); }
  function rumble(to, at, long, loud) {
    const c = audio.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = audio.brownBuf; s.loop = true; f.type = 'lowpass'; f.frequency.setValueAtTime(60, at); f.frequency.linearRampToValueAtTime(150, at + long * 0.6); f.frequency.linearRampToValueAtTime(50, at + long + 1.5); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + long * 0.45); g.gain.linearRampToValueAtTime(0, at + long + 1.8); s.connect(f); f.connect(g); g.connect(to); s.start(at); s.stop(at + long + 2);
    const o = c.createOscillator(), h = c.createGain(); o.frequency.setValueAtTime(46, at); o.frequency.linearRampToValueAtTime(34, at + long); h.gain.setValueAtTime(0, at); h.gain.linearRampToValueAtTime(loud * 0.6, at + long * 0.4); h.gain.linearRampToValueAtTime(0, at + long + 1); o.connect(h); h.connect(to); o.start(at); o.stop(at + long + 1.2);
  }
  function tick(to, at, loud, high) { const c = audio.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = audio.whiteBuf; f.type = 'bandpass'; f.frequency.value = high ? 4300 : 3100; f.Q.value = 5; g.gain.setValueAtTime(loud, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.035); s.connect(f); f.connect(g); g.connect(to); s.start(at, Math.random() * 3, 0.05); }

  return {
    get on() { return on; },
    /** Sound on or off, remembered for the next time. */
    set(want) { on = want; store.settings.sound = want; saveSoon(); if (on) ready(); else if (audio.ctx) setSoundEnabled(false); },
    begin() { ready(); },
    /** Does the browser let it be heard yet? (Not always, on a page that nobody has touched.) */
    get awake() { return !!audio.ctx && audio.ctx.state === 'running'; },
    /** Play a story's sounds from the moment `t` of it on. */
    play(story, t) {
      if (!ready()) return; letGo(); const zero = now() + 0.05 - t;
      story.forEach((b, i) => {
        const end = i + 1 < story.length ? story[i + 1].at : b.at + 7; if (b.at < t - 0.01) return; const at = zero + b.at, long = end - b.at, g = part(); chord(g, CHORDS[b.shot] || CHORDS.small, at, long, b.shot === 'rock' ? 0.022 : 0.028);
        if (b.shot === 'star') bell(g, 19, at + 1.1, 0.05); if (b.shot === 'rock') rumble(g, at + 0.3, long, 0.5);
        if (b.shot === 'days') { for (let k = 0; k < 80; k++) tick(g, at + COUNT_FROM + k / COUNT_RATE, k % 10 ? 0.10 : 0.28, k % 2); for (let k = 0; k < 6; k++) tick(g, at + COUNT_FROM + 80 / COUNT_RATE + 0.5 + k * 0.5, 0.16, k % 2); bell(g, 7, at + COUNT_FROM + 80 / COUNT_RATE, 0.035); }
        if (b.shot === 'lands') [0, 4, 7, 12].forEach((n, k) => bell(g, n, at + 1 + k * 0.42, 0.016));
      });
    },
    /** Down through the air. */
    dive() {
      if (!ready()) return; letGo(1.6); const c = audio.ctx, at = now(), s = noise(c), f = c.createBiquadFilter(), g = c.createGain(); s.loop = true; f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(180, at); f.frequency.exponentialRampToValueAtTime(1500, at + 2.2); f.frequency.exponentialRampToValueAtTime(260, at + 4.6); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.17, at + 2.1); g.gain.linearRampToValueAtTime(0, at + 4.8); s.connect(f); f.connect(g); g.connect(bus); s.start(at); s.stop(at + 5); chord(part(), CHORDS.home, at + 1.2, 3.6, 0.022);
    },
    end() { if (bus) setTimeout(() => { try { bus.disconnect(); } catch (e) { /* gone */ } bus = null; }, 9000); },
  };
}
