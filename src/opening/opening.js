// The opening: the first screen, and the story before the first day (docs/around-the-world.md).
//
// The world of this seed hangs in space and turns, and with the ring of 80 marks round it, one for each day there
// is, it is the nought of the title. The marks light up as the world is made ready behind it; in a world you have begun
// those of the days that are gone stay dark, and beside "Continue" it says which day it is. "Begin" tells why you are
// here, in a few lines that can be hurried along or skipped, and goes down through the clouds to where you stand.
//
// The picture is drawn in a worker (opening/scene.worker.js), and the lines of the story are laid out in time
// before they begin, so neither waits for the page, which is busy building the world. A browser that is run by a
// test goes straight in, unless the address says `opening`.
import { store, saveSoon, worldSeedText, worldSeed, seedOpen, seedOf, randomSeed, goToWorld } from '../systems/save.js';
import { reduceMotion } from '../core/env.js';
import { YEAR_FROM } from '../core/measures.js';
import { dayAt } from '../systems/clock.js';
import { TITLE, RING_OUT, NUMBERS_OUT, fit } from './stage.js';
import { numbersPicture, namesPicture } from './letters.js';
import { openingSound } from './sound.js';

const $ = (id) => document.getElementById(id);
/** The story: each part's shot (opening/scene.js), when it begins (s), and its lines: from, to, words. */
export const STORY = [
  { shot: 'small', at: 0, lines: [[0.7, 3.3, 'This is your world.'], [3.4, 7.4, 'It is small. Go straight on for twelve days, and you are back where you began.']] },
  { shot: 'star', at: 7.4, lines: [[8.0, 12.3, 'Three nights ago, a new star came up.']] },
  { shot: 'rock', at: 12.4, lines: [[13.2, 15.6, 'It was not a star.'], [15.7, 20.2, 'It is a rock as big as a mountain, and it is coming here.']] },
  { shot: 'days', at: 20.2, lines: [[21.0, 26.4, 'It arrives in <em>80 days</em>.']] },
  { shot: 'lands', at: 26.4, lines: [[27.1, 30.2, 'There is one way off: a rocket.'], [30.3, 34.8, 'Everything it needs is out there, but no one land has it all.']] },
  { shot: 'home', at: 34.8, lines: [[35.5, 38.6, 'So go round the world for it.'], [38.7, 42.2, 'Start here.']] },
];
const STORY_END = 41.0, LAST_WORDS = 34.8;

/** Put the opening on. Gives `{ step(share, text), planet(P), ready(start), port, covering }`: what the page tells it as the world comes along. */
export function startOpening() {
  const root = $('opening'), canvas = $('globe'), go = $('startBtn'), story = $('openStory'), wait = $('openWait'), sound = openingSound();
  let state = 'title', said = [], from = 0, ready = null, covering = true, wanted = false, timer = 0, lastText = '', P = null, wake = () => {};
  const begun = !!store.begun, told = !!store.told; go.textContent = begun ? 'Continue' : 'Begin'; $('openAgain').hidden = begun || !told; // (heard in another world: this one begins with its last words, and the whole of it is a button of its own)

  // ── The picture ──
  const early = []; let send = (m, give) => early.push([m, give]);
  const canWorker = (() => { try { return !!(canvas.transferControlToOffscreen && window.Worker && new OffscreenCanvas(1, 1).getContext('webgl2')); } catch (e) { return false; } })(), line = new MessageChannel();
  const heard = (m) => { if (m.shown) { root.classList.add('shown'); } if (m.failed) console.warn('The opening\'s picture:', m.failed); };
  if (canWorker) {
    const w = new Worker(new URL('./scene.worker.js', import.meta.url), { type: 'module' }), c = canvas.transferControlToOffscreen(); w.onmessage = (e) => heard(e.data); w.onerror = (e) => heard({ failed: e.message });
    w.postMessage({ canvas: c }, [c]); w.postMessage({ port: line.port2 }, [line.port2]); send = (m, give = []) => w.postMessage(m, give); early.splice(0).forEach((q) => send(...q)); wake = () => { send({ stop: true }); setTimeout(() => w.terminate(), 300); };
  } else {
    import('./scene.js').then(({ openScene }) => { const s = openScene(canvas, heard); line.port2.onmessage = (e) => s.tell({ planet: e.data.planet }); send = (m) => s.tell(m); early.splice(0).forEach((q) => send(q[0])); wake = () => send({ stop: true }); }).catch((e) => heard({ failed: e.message }));
  }
  send({ still: reduceMotion });
  if (begun) { // (what systems/clock.js will count from, once the world is there)
    const gone = Math.max(0, +store.days || 0), n = dayAt(gone) - 1, calm = (store.settings && store.settings.noRock) || (store.doom && store.doom.spared), day = $('openDay');
    day.textContent = calm ? `Day ${n + 1}` : n >= 79 ? 'Day 80, the last day' : `Day ${n + 1}, ${80 - n} days left`; day.hidden = false; send({ gone: calm ? -1 : Math.min(79, n), year: (YEAR_FROM + gone / 80) % 1 });
  }

  // ── The letters, laid out by the same measures as the picture ──
  const eight = $('openEight'), pen = document.createElement('canvas').getContext('2d'), FACE = '"Bodoni Moda", Didot, "Bodoni 72", Georgia, serif', SMALL = '"Manrope", system-ui, -apple-system, "Segoe UI", sans-serif';
  function layOut() {
    const W = window.innerWidth, H = window.innerHeight, u = H / 2 * fit(W / H); root.style.setProperty('--u', u + 'px');
    pen.font = `500 200px ${FACE}`; const m = pen.measureText('8'), tall = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, size = 200 * 2 * TITLE.r * RING_OUT * u / tall, k = size / 200, rise = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 * k + size / 2;
    eight.style.fontSize = size + 'px'; eight.style.left = (TITLE.x - TITLE.r * NUMBERS_OUT - 0.045) * u - m.actualBoundingBoxRight * k + 'px'; eight.style.top = (-TITLE.y - TITLE.r * RING_OUT) * u - rise + m.actualBoundingBoxAscent * k + 'px';
    send({ size: [W, H, window.devicePixelRatio || 1] });
  }
  layOut(); window.addEventListener('resize', layOut);
  const letters = document.fonts && document.fonts.load ? Promise.all([document.fonts.load(`500 200px ${FACE}`, '8'), document.fonts.load(`italic 500 46px ${FACE}`, '0123456789'), document.fonts.load(`700 54px ${SMALL}`, 'Iron')]) : Promise.resolve();
  Promise.race([letters, new Promise((r) => setTimeout(r, 3000))]).catch(() => {}).then(() => {
    layOut(); if (!window.createImageBitmap) return;
    numbersPicture(FACE).then((b) => send({ numbers: b }, [b])).catch(() => {}); namesPicture(SMALL).then((b) => send({ names: b }, [b])).catch(() => {});
  });

  // ── The world's name, and the way to another ──
  const world = $('openWorld'), name = document.createElement('b'), facts = document.createElement('span'); name.textContent = seedOpen ? 'Looking for a world…' : `World ${worldSeedText}`; /* (one picked by chance may be passed over for another: core/seedcheck.js) */ name.title = 'Click to type another world\'s name: any word or number'; name.style.cursor = 'text'; world.append(name, facts);
  const leave = (to, any) => { if (state === 'gone') return; state = 'gone'; root.classList.add('telling'); $('openNext').parentElement.hidden = true; send({ show: 'dark' }); setTimeout(() => goToWorld(to, any), reduceMotion ? 50 : 900); };
  name.addEventListener('click', () => {
    const input = document.createElement('input'); input.maxLength = 64; input.placeholder = 'Any word or number'; input.setAttribute('aria-label', 'Name of the world to go to'); input.autocomplete = 'off'; input.spellcheck = false; name.replaceWith(input); input.focus();
    const back = () => { if (input.isConnected) input.replaceWith(name); }; input.addEventListener('blur', back); input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') back(); if (e.key !== 'Enter') return; const s = seedOf(input.value); if (!s || s.seed === worldSeed) back(); else leave(s.text); });
  });
  $('openAnother').addEventListener('click', () => { let s; do { s = randomSeed(); } while (s === worldSeed); leave(String(s), true); });
  const soundBtn = $('openSound'), soundSays = () => { soundBtn.textContent = sound.on ? 'Sound on' : 'Sound off'; soundBtn.setAttribute('aria-pressed', String(sound.on)); }; soundBtn.addEventListener('click', () => { sound.set(!sound.on); soundSays(); soundBtn.blur(); }); soundSays();

  // ── The story ──
  const clockNow = () => (performance.now() - from) / 1000;
  function tell(at = 0) {
    state = 'telling'; root.classList.add('telling'); from = performance.now(); story.replaceChildren(); sound.begin();
    said = STORY.flatMap((b) => b.lines).map(([a, z, words]) => {
      const p = document.createElement('p'), d = z - a; p.innerHTML = words; story.append(p); const up = reduceMotion ? 'none' : 'translateY(0.32em)', off = reduceMotion ? 'none' : 'translateY(-0.18em)';
      return p.animate([{ opacity: 0, transform: up, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' }, { opacity: 1, transform: 'none', offset: Math.min(0.4, 0.9 / d) }, { opacity: 1, transform: 'none', offset: Math.max(0.6, 1 - 0.55 / d), easing: 'ease-in' }, { opacity: 0, transform: off }], { delay: a * 1000, duration: d * 1000, fill: 'both' });
    });
    jump(at);
  }
  /** Go to a moment of the story: the lines, the picture and the sound all from there on. */
  function jump(t) {
    from = performance.now() - t * 1000; said.forEach((a) => { a.currentTime = t * 1000; }); const rest = STORY.filter((b) => b.at >= t - 0.01).map((b) => [Math.max(0, b.at - t), b.shot]); send({ plan: rest }); sound.play(STORY, t);
    clearTimeout(timer); timer = setTimeout(end, Math.max(0, STORY_END - t) * 1000);
  }
  function next() { if (state !== 'telling') return; const t = clockNow(), marks = STORY.flatMap((b) => [b.at, ...b.lines.slice(1).map((l) => l[0] - 0.1)]).sort((a, b) => a - b), to = marks.find((m) => m > t + 0.35); if (to === undefined) end(); else jump(to); }
  /** The story is over (or skipped): down to the world, as soon as there is one. */
  function end() {
    if (state === 'waiting' || state === 'diving') return; clearTimeout(timer); const skipped = state !== 'telling' || clockNow() < STORY_END - 0.5; state = 'waiting'; wanted = true;
    if (skipped) { said.forEach((a) => a.cancel()); send({ show: 'home' }); }
    if (ready) dive(skipped ? 0.9 : 0); else { wait.textContent = lastText || 'The world is almost ready…'; wait.classList.add('on'); sound.play([], 0); }
  }
  function dive(after = 0) {
    if (state === 'diving') return; state = 'diving'; root.classList.add('telling', 'diving'); $('openNext').parentElement.style.visibility = 'hidden'; wait.classList.remove('on'); setTimeout(() => { send({ show: 'dive' }); sound.dive(); covering = false; }, after * 1000);
    setTimeout(() => { state = 'gone'; window.removeEventListener('keydown', keys, true); window.removeEventListener('resize', layOut); store.begun = store.begun || Date.now(); store.told = true; saveSoon(); root.classList.add('over'); sound.end(); ready({ first: !begun }); setTimeout(() => { wake(); root.remove(); }, 1600); }, (after + (reduceMotion ? 0.5 : 2.5)) * 1000);
  }

  // ── What you press ──
  const primary = () => { if (state !== 'title') return; if (!begun) { tell(told ? LAST_WORDS : 0); return; } if (sound.on) sound.begin(); if (ready) { send({ show: 'home' }); state = 'waiting'; dive(0.7); } else { wanted = true; state = 'waiting'; go.classList.add('waiting'); go.textContent = 'Almost ready…'; } };
  go.addEventListener('click', primary); $('openAgain').addEventListener('click', () => { if (state === 'title') tell(); }); $('openNext').addEventListener('click', next); $('openSkip').addEventListener('click', end);
  const keys = (e) => {
    if (e.key === 'Tab' || e.ctrlKey || e.metaKey || e.altKey || /^F\d/.test(e.key) || (e.target && e.target.tagName === 'INPUT')) return; e.stopPropagation(); if (state !== 'telling') { if (state === 'title' && (e.key === 'Enter' || e.key === ' ') && !(document.activeElement && document.activeElement.tagName === 'BUTTON')) { e.preventDefault(); primary(); } return; }
    if (e.key === 'Escape') { e.preventDefault(); end(); } else if (!e.repeat && (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') && !(document.activeElement === $('openSkip'))) { e.preventDefault(); next(); }
  };
  window.addEventListener('keydown', keys, true);
  let drag = null; canvas.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY, 0]; try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* gone already */ } }); canvas.addEventListener('pointerup', () => { if (drag && drag[2] < 6 && state === 'telling') next(); drag = null; }); canvas.addEventListener('pointercancel', () => { drag = null; });
  root.addEventListener('pointermove', (e) => { send({ lean: [e.clientX / window.innerWidth * 2 - 1, 1 - e.clientY / window.innerHeight * 2] }); if (!drag) return; const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; drag[0] = e.clientX; drag[1] = e.clientY; drag[2] += Math.abs(dx) + Math.abs(dy); if (state === 'title') send({ turn: [-dx * 0.32, dy * 0.22] }); });
  setTimeout(() => { if (state === 'title') go.focus({ preventScroll: true }); }, 60);

  return {
    port: line.port1,
    /** Is the picture over everything (so the world need not be drawn)? */
    get covering() { return covering; },
    step(share, text) { send({ load: share }); if (text) lastText = text; if (wait.classList.contains('on') && text) wait.textContent = text; },
    planet(p) { P = p; name.textContent = `World ${worldSeedText}`; const big = P.lands.filter((L) => L.area > 0.01).length, small = P.lands.length - big, many = (n, one, more) => `${n} ${n === 1 ? one : more}`; facts.textContent = [many(big, 'continent', 'continents'), many(small, 'island', 'islands')].join(', ') + (p.lacks || []).slice(0, 2).map((l) => ` · ${l.replace(', by', ' by')}`).join(''); }, // (what a world asked for by its name lacks: core/seedcheck.js)
    /** The world stands behind the picture: go in when asked to (`start` is called as it comes into view). */
    ready(start) { ready = start; send({ load: 1 }); if (wanted && state === 'waiting') { if (begun) send({ show: 'home' }); dive(begun ? 0.7 : 0); } },
    failed(text) { wait.textContent = text; wait.classList.add('on'); },
    /** For the tests and for pictures. */
    get view() { return { state, begun, at: state === 'telling' ? clockNow() : 0, ready: !!ready, shown: root.classList.contains('shown') }; }, begin: primary, next, skip: end, jump, send: (m) => send(m),
  };
}
