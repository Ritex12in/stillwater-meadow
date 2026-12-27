// Places to go to, and the way to them: home, your camp, and the survey stones you have read (`store.waypoints`, kept per
// world; what reading one does is features/survey.js).
//
// Nobody travels at once: you have 80 days, and the way takes the time it takes (docs/around-the-world.md). Being
// set down somewhere is for tests and debugging (`?freetravel=1`), and for a way whose hours have been paid
// (`p.paid`: the rest of a journey, passed over). A screen then says where you are going and stays while the land
// there is made ready.
//
// Tracking: any place chosen on the map can be tracked, a stone read or not. A marker then
// hangs over it in the world, with its name and how far it is; when it is out of view the marker
// sits at the edge of the screen pointing the way to turn; the compass marks it too. One place is
// tracked at a time (`store.track`, per world); it ends when you reach it (an unread stone: when
// you read it) or when you stop it on the map. A machine is past a place before it can stop there: so its circle is wider, the
// faster it goes, and what you have flown over is let go of once it lies well behind you. (Till then the mark stays: you may be
// turning back to land there. A goal's mark goes on by rules of its own: features/goals.js.)
import * as THREE from 'three';
import { freeTravel } from '../core/env.js';
import { HOME, wakingPlace, sitesNear, height, rawHeight } from '../core/shape.js';
import { hooks } from '../core/state.js';
import { player } from '../characters/player.js';
import { rideCam } from '../systems/camera.js';
import { activity } from '../systems/activity.js';
import { store, saveSoon } from '../systems/save.js';
import { keep, plain, nameIn } from '../systems/kept.js';
import { wayFrom, onRefold } from '../core/fold.js';
import { bentPoint, sunk, horizon } from '../core/bend.js';
import { audio, playing } from '../systems/audio.js';
import { toast, togglePanel, anyPanelOpen } from '../ui/hud.js';
import { placeName } from '../world/landmarks.js';
import { swift } from '../world/aloft.js';
import { initSurvey } from './survey.js';

const FADE_MS = 380;
/** The survey stones you have read: `{ id, name, x, z }`. */
export const stonesRead = () => (Array.isArray(store.waypoints) ? store.waypoints : (store.waypoints = []));
/** Have you read the stone at this site? */
export const isRead = (siteId) => stonesRead().some((w) => w.id === siteId);

/**
 * Home, your camp and the stones read: `{ id, kind ('home' | 'camp' | 'waystone'), name, x, z, ax, az }`
 * (`ax`, `az`: where you would arrive, beside it and facing it).
 */
export function travelPoints() {
  const w0 = wakingPlace(), out = [{ id: 'home', kind: 'home', name: HOME.name, x: HOME.x, z: HOME.z, ax: w0.x, az: w0.z }]; // (home's own, wherever the jetty and the fire stand just now: a way home passed over at a visited lake set you down at that lake)
  if (store.camp) out.push({ id: 'camp', kind: 'camp', name: 'Your camp', x: store.camp.x, z: store.camp.z, ax: store.camp.x + 2.5, az: store.camp.z + 1.5 });
  for (const w of stonesRead()) out.push({ id: w.id, kind: 'waystone', name: w.name, x: w.x, z: w.z, ax: w.x, az: w.z + 2.6 });
  return out;
}
/** The one of these that a place found (features/places.js) or a mark on the map stands for, or null. */
export const pointFor = (id) => travelPoints().find((p) => p.id === id || (p.kind === 'home' && id === 'lake:home')) || null;
/** The survey stones not read yet within `r` metres of a spot, nearest first: `{ id, name, x, z }`. */
export const unreadNear = (x, z, r) => sitesNear(x, z, r, 'waystone').filter((s) => !isRead(s.id)).map((s) => ({ id: s.id, name: placeName(s), x: s.x, z: s.z }));

/** What you are tracking: `{ id, name, x, z }`, or null. */
export const tracked = () => (store.track && Number.isFinite(store.track.x) && Number.isFinite(store.track.z) ? store.track : null);
/** The mark you came to last, by its id, until another is set: a mark that is gone because you came to it has not been let go of. */
export let cameTo = '';
/** Track a place (`{ id, name, x, z }`), or stop tracking (null). */
export function track(p) {
  const was = tracked(), led = (T) => /^(goal|land):/.test(T.id); if (p && led(p)) delete store.aside; else if (p && was && led(was)) store.aside = was; // (what a goal leads to waits while you go to a place of your own)
  if (p) { store.track = keep({ id: p.id, name: p.name, x: p.x, z: p.z }); cameTo = ''; } else delete store.track;
  saveSoon();
}
/** You have come to a place of your own choice, or let go of it on the way: the mark that had to wait for it is back, and what is told is where that leads ('' if none waited). (To see the way to one's boat was to lose the way to the ore.) */
export function goOn() {
  const q = store.aside; delete store.aside; track(q ? { id: q.id, name: q.name, x: q.x, z: q.z } : null);
  return q ? ` On to ${nameIn(q)}, ${farText(wayFrom(player.x, player.z, q.x, q.z).far)}.` : '';
}
const farText = (m) => (m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1) + ' km');

/** A soft rising chime: three bell notes. */
export function chime(base = 392) {
  if (!playing()) return;
  const ctx = audio.ctx, t = ctx.currentTime + 0.02;
  [1, 1.5, 2].forEach((k, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), at = t + i * 0.13;
    o.type = 'sine'; o.frequency.value = base * k;
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(0.09, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + 1.4);
    o.connect(g).connect(audio.buses.ambience); o.start(at); o.stop(at + 1.5);
  });
}

let goTo = null, busy = false, landLeft = () => 0, shownAt = 0, screenUp = false;
const HOLD_MS = 1100, GIVE_UP_MS = 5000;
const KIND_SAYS = { home: 'Home', camp: 'Your camp', waystone: 'Survey stone' };
/**
 * The travelling screen: over the whole view while you are carried to a place and its land is made
 * ready, with where you are going and a bar that fills as the ground there is built. It stays at
 * least HOLD_MS (so it can be read, and never flickers), and goes when the land is ready (or after
 * GIVE_UP_MS, whatever is still to come).
 */
function showScreen(p) {
  const el = document.getElementById('travel');
  if (!el) return false;
  document.getElementById('travelHow').textContent = p.how || 'Travelling to';
  document.getElementById('travelName').textContent = p.name;
  document.getElementById('travelSub').textContent = p.sub || KIND_SAYS[p.kind] || '';
  document.getElementById('travelBar').style.width = '0%';
  el.hidden = false; void el.offsetWidth; el.classList.add('on');
  shownAt = performance.now(); screenUp = true;
  return true;
}
function hideScreenWhenReady() {
  const el = document.getElementById('travel'), bar = document.getElementById('travelBar');
  let most = 0;
  const look = () => {
    const left = landLeft(), t = performance.now() - shownAt;
    most = Math.max(most, left, 1);
    bar.style.width = Math.round(Math.max(Math.min(1, t / HOLD_MS) * 0.35, 1 - left / most) * 100) + '%';
    if ((left > 0 || t < HOLD_MS) && t < GIVE_UP_MS) { setTimeout(look, 80); return; }
    bar.style.width = '100%';
    el.classList.remove('on'); screenUp = false;
    setTimeout(() => { if (!screenUp) el.hidden = true; }, 400);
  };
  look();
}
/** Is the travelling screen up? */
export const travelling = () => busy || screenUp;
/**
 * Be set down at a point (from `travelPoints`): only when testing, or when its hours have been paid (`p.paid`). The
 * travelling screen comes up, you are carried there, and it goes when the land is ready. (`p.say`: what is said on
 * arriving; `p.ms`: how long before you are carried; `p.how`, `p.sub`: the screen's lines.)
 */
export function travelToPoint(p) {
  if (!p || busy || !goTo || !(freeTravel || p.paid)) return false;
  if (!activity.free) { toast('Finish what you are doing first.', 2.5); return false; }
  busy = true;
  const screen = showScreen(p);
  const arrive = () => {
    try {
      togglePanel('mapPanel', false);
      goTo(p.ax, p.az, p.x, p.z);
      chime(523);
      toast(p.say || (p.kind === 'home' ? `${p.name} · home` : p.name), p.say ? 5 : 3);
    } finally { // (whatever happens, the view comes back)
      busy = false;
      if (screen) hideScreenWhenReady();
    }
  };
  setTimeout(arrive, p.ms || FADE_MS);
  return true;
}

/** For tests: the stones read, and those about you that are not. */
export const waypointsView = () => ({ screen: screenUp, track: tracked() && plain(tracked()), read: stonesRead().map(plain), points: travelPoints(), unread: unreadNear(player.x, player.z, 2500), busy });

/** `go(x, z, faceX, faceZ)` takes you to a spot, facing another; `left()` says how much of the land about you is still to be built. */
export function initWaypoints(go, left) {
  goTo = go;
  if (left) landLeft = left;
  initSurvey();
  // the marker over what you are tracking: on it while it is in view, else at the screen's edge, pointing the way
  const el = document.getElementById('trackMark');
  if (el) {
    const arrow = el.querySelector('i'), nameEl = el.querySelector('b'), farEl = el.querySelector('span'), v = new THREE.Vector3();
    let on = null, near = false, y = 0, shown = '', half = 0, over = '', reach = 0; // (over: the mark you have flown over, by its id; reach: how far beyond it you may go before it is let go of)
    onRefold(() => { on = null; });
    hooks.frame.push((dt, t, camera) => {
      const T = tracked();
      if (!T) { if (!el.hidden) el.hidden = true; on = null; over = ''; return; }
      const way = wayFrom(player.x, player.z, T.x, T.z), far = way.far, unread = /^waystone:/.test(T.id) && !isRead(T.id);
      if (!unread) {
        const rides = rideCam.on && !/^(goal|land):/.test(T.id), v = Math.abs(rideCam.v), flies = rides && rideCam.air, ring = flies ? Math.max(250, 1.2 * v) : rides ? 12 + 0.6 * v : /^(goal|land|vein):/.test(T.id) ? 5 : 9; // (what a goal leads to is used or taken: it said "reached" five metres before there was anything to press)
        if (flies && far < ring) { over = T.id; reach = 0; } else if (over !== T.id) over = '';
        // (come down by a bare spot of the map you are there: on the globe a finger's breadth is a kilometre)
        if (!(rideCam.on && rideCam.air) && (far < ring || (over && /^spot:/.test(T.id) && far < 250))) { cameTo = T.id; const on = goOn(); toast(`You have reached ${nameIn(T)}.${on}`, on ? 5 : 3); return; }
        // (coming down takes a kilometre and more, and the slower you are the less this asks for: the farthest it was counts, or it went off the map as you came down to it)
        if (over) reach = Math.max(reach, 1500, 3 * ring + 4 * (flies ? v : 0)); if (over && far > reach) { toast(`${T.name} lies behind you: its mark is off the map.${goOn()}`, 5); return; }
      }
      // (how high it stands: roughly while it is far off, for its paths and rivers are not worked out yet and the picture would wait for them, up to five seconds; exactly once you are near)
      const close = far < (near ? 700 : 600) && !swift();
      if (on !== T || near !== close) { on = T; near = close; y = Math.max(0, (near ? height : rawHeight)(T.x, T.z)) + 4.2; nameEl.textContent = T.name; }
      if (anyPanelOpen() || document.body.classList.contains('photo-mode')) { if (!el.hidden) el.hidden = true; return; } // (not over a panel, nor in a photo)
      // (behind you or not is read from where it lies to the camera, not from the projection's depth: a stone beyond the far end of the view is still ahead)
      camera.updateMatrixWorld(); // (the camera has just been moved: place the marker by where it is now)
      // (it stands where the ball has the place, core/bend.js, the way you would go to it; and if that is behind the curve, on the horizon before it: from there your line of sight falls by twice your height)
      const at = Math.min(far, 900), tx = far > at ? player.x + way.x * at : T.x, tz = far > at ? player.z + way.z * at : T.z, E = camera.position.y, eye = Math.max(0.5, E - Math.min(y - 4.2, player.y)), edge = horizon(eye);
      const behind = v.set(tx, y, tz).applyMatrix4(camera.matrixWorldInverse).z > 0;
      bentPoint(v.set(tx, y, tz), camera); if (far > at) v.y = E + (sunk(Math.min(far, 15000), y) - E) * at / far;
      if (far > edge) v.y = Math.max(v.y, E - 2 * eye * at / edge);
      v.project(camera);
      let sx = v.x, sy = v.y;
      if (behind) { sx = -sx; sy = -sy; }
      const off = behind || Math.abs(sx) > 0.9 || Math.abs(sy) > 0.8;
      if (off) { const k = Math.max(Math.abs(sx) / 0.9, Math.abs(sy) / 0.8, 1e-6); sx /= k; sy /= k; } // (out to the edge, the way it lies)
      el.hidden = false;
      const W = window.innerWidth; el.style.transform = `translate(${Math.max(half, Math.min(W - half, (sx * 0.5 + 0.5) * W)).toFixed(1)}px, ${((-sy * 0.5 + 0.5) * window.innerHeight).toFixed(1)}px)`;
      arrow.style.rotate = `${off ? (Math.atan2(-sy, sx) * 180 / Math.PI - 45).toFixed(0) : 45}deg`; // (the chevron points down at it, or the way to turn)
      const text = farText(far);
      if (text !== shown) { shown = text; farEl.textContent = text; half = el.offsetWidth / 2 + 8; }
    });
  }
}
