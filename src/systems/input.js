// Keyboard movement, mouse look (pointer lock or drag), touch joystick and zoom.
import { clamp } from '../core/math.js';
import { canvas } from '../core/render.js';
import { coarsePointer } from '../core/env.js';
import { activity } from './activity.js';

const KEYMAP = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run' };

/** Held movement keys ('f', 'b', 'l', 'r', 'run') plus the touch joystick. */
export const keys = new Set();
export const joy = { id: null, cx: 0, cy: 0, x: 0, y: 0 };
keys.joyMag = () => Math.hypot(joy.x, joy.y);

export const camState = { yaw: 0, pitch: 0.36, dist: 8.4, minDist: 2.8, maxDist: 22, sensitivity: 1 }; // (framed for a child-sized figure; wider and higher since 2026-12-06, docs/beauty-and-discovery.md step D: it was 6.2 m at 0.32)

const typing = (e) => e.target && ((e.target.tagName === 'INPUT' && e.target.type !== 'range') || e.target.tagName === 'TEXTAREA');
window.addEventListener('keydown', (e) => {
  if (typing(e)) return;
  if (KEYMAP[e.code]) { keys.add(KEYMAP[e.code]); if (e.code.startsWith('Arrow')) e.preventDefault(); }
});
window.addEventListener('keyup', (e) => { if (KEYMAP[e.code]) keys.delete(KEYMAP[e.code]); });
window.addEventListener('blur', () => keys.clear());

const listeners = new Set();
/** Called on any input, so the interface can wake up from auto-hide. */
export const onActivity = (fn) => listeners.add(fn);
const poke = () => listeners.forEach((fn) => fn());
['keydown', 'pointerdown', 'pointermove', 'wheel'].forEach((ev) => window.addEventListener(ev, poke, { passive: true }));

export function initPointer() {
  const joyEl = document.getElementById('joy'), knobEl = document.getElementById('knob');
  const lockTip = document.getElementById('lockTip');
  const look = { id: null, lx: 0, ly: 0 };
  const pinch = { id: null, x: 0, y: 0, span: 0, dist: 0 }; // a second finger on the view: zoom
  // Two fingers that come down together may mean a pinch though one of them landed where the stick begins. It is told by how they move: against each other, along the line between them (the thumbs of two hands do not)
  const fingers = new Map(), pair = { on: false, t: 0, span: 0, dist: 0, yaw: 0, pitch: 0 };
  /** How the two now stand to each other: `span` between them, `shift` of the middle since they came down. */
  const between = () => { const [a, b] = [...fingers.values()]; return { span: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), shift: Math.hypot(a.x - a.x0 + b.x - b.x0, a.y - a.y0 + b.y - b.y0) / 2 }; };
  const perhapsPinch = () => {
    pair.on = false; if (fingers.size !== 2 || joy.id === null || look.id === null) return; const [a, b] = [...fingers.values()], q = between();
    if (Math.abs(a.t - b.t) < 300 && Math.hypot(a.x - a.x0, a.y - a.y0) < 12 && q.span < 330) Object.assign(pair, { on: true, t: Math.max(a.t, b.t), span: q.span, dist: camState.dist, yaw: camState.yaw, pitch: camState.pitch });
  };
  /** A finger of the two has moved: a pinch it is, or it is too late for one. */
  const isPinch = (t) => {
    if (t - pair.t > 700) { pair.on = false; return; } const q = between(), grown = Math.abs(q.span - pair.span); if (grown < 26 || q.shift > grown * 0.3) return;
    const [a, b] = [...fingers.entries()]; pair.on = false; joy.id = null; joy.x = joy.y = 0; joyEl.hidden = true; camState.yaw = pair.yaw; camState.pitch = pair.pitch; // (neither a step nor a turn is left of it)
    look.id = a[0]; look.lx = a[1].x; look.ly = a[1].y; Object.assign(pinch, { id: b[0], x: b[1].x, y: b[1].y, span: pair.span, dist: pair.dist });
  };
  let canLock = !coarsePointer && typeof canvas.requestPointerLock === 'function';
  let locked = false;
  const syncLockUi = () => {
    lockTip.hidden = locked || !canLock || activity.within('rest') || activity.within('launch'); // (not across those who sleep, nor across the launch)
    canvas.classList.toggle('locked', locked);
    canvas.classList.toggle('drag-mode', !canLock);
  };
  const requestLock = () => {
    try {
      const p = canvas.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (err) { /* refused; the next click tries again */ }
  };
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
    if (!locked) keys.clear();
    syncLockUi();
  });
  document.addEventListener('pointerlockerror', () => { if (!locked) { canLock = false; syncLockUi(); } });
  document.addEventListener('mousemove', (e) => {
    if (!locked) return;
    camState.yaw -= e.movementX * 0.0024 * camState.sensitivity;
    camState.pitch = clamp(camState.pitch + e.movementY * 0.002 * camState.sensitivity, -0.2, 1.25);
  });
  syncLockUi(); activity.onChange(syncLockUi);

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && canLock) { if (!locked) requestLock(); return; }
    if (e.pointerType === 'touch') fingers.set(e.pointerId, { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: e.timeStamp });
    if (e.pointerType === 'touch' && e.clientX < window.innerWidth * 0.45 && joy.id === null) {
      joy.id = e.pointerId; joy.cx = e.clientX; joy.cy = e.clientY; joy.x = joy.y = 0;
      joyEl.style.left = e.clientX + 'px'; joyEl.style.top = e.clientY + 'px';
      knobEl.style.transform = 'translate(0px, 0px)';
      joyEl.hidden = false;
    } else if (look.id === null) {
      look.id = e.pointerId; look.lx = e.clientX; look.ly = e.clientY;
      canvas.classList.add('dragging');
    } else if (e.pointerType === 'touch' && pinch.id === null) {
      pinch.id = e.pointerId; pinch.x = e.clientX; pinch.y = e.clientY;
      pinch.span = Math.max(20, Math.hypot(e.clientX - look.lx, e.clientY - look.ly)); pinch.dist = camState.dist;
    }
    perhapsPinch(); canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId); if (f) { f.x = e.clientX; f.y = e.clientY; if (pair.on) isPinch(e.timeStamp); }
    if (e.pointerId === joy.id) {
      let dx = e.clientX - joy.cx, dy = e.clientY - joy.cy;
      const len = Math.hypot(dx, dy), max = 46;
      if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
      knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
      joy.x = dx / max; joy.y = -dy / max;
    } else if (pinch.id !== null && (e.pointerId === pinch.id || e.pointerId === look.id)) {
      // two fingers: spread them to come closer, pinch to pull back (and the view doesn't turn meanwhile)
      if (e.pointerId === pinch.id) { pinch.x = e.clientX; pinch.y = e.clientY; } else { look.lx = e.clientX; look.ly = e.clientY; }
      camState.dist = clamp(pinch.dist * pinch.span / Math.max(20, Math.hypot(pinch.x - look.lx, pinch.y - look.ly)), camState.minDist, camState.maxDist);
    } else if (e.pointerId === look.id) {
      const sens = (e.pointerType === 'touch' ? 0.007 : 0.005) * camState.sensitivity;
      camState.yaw -= (e.clientX - look.lx) * sens;
      camState.pitch = clamp(camState.pitch + (e.clientY - look.ly) * sens * 0.8, -0.2, 1.25);
      look.lx = e.clientX; look.ly = e.clientY;
    }
  });
  const endPointer = (e) => {
    fingers.delete(e.pointerId); pair.on = false;
    if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = 0; joyEl.hidden = true; }
    if (e.pointerId === look.id) { look.id = null; pinch.id = null; canvas.classList.remove('dragging'); }
    if (e.pointerId === pinch.id) pinch.id = null;
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  // touch screens also get a small + / − control
  const zoomEl = document.getElementById('zoom');
  if (zoomEl && coarsePointer) {
    zoomEl.hidden = false;
    const press = (id, k) => { // (at the touch itself: a click is made only of a lone finger, and the other may be on the stick)
      const el = document.getElementById(id), by = () => { camState.dist = clamp(camState.dist * k, camState.minDist, camState.maxDist); }; let at = -1e9;
      el.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); at = e.timeStamp; by(); }, { passive: false }); el.addEventListener('click', (e) => { if (e.timeStamp - at > 1500) by(); });
    };
    press('zoomIn', 0.8); press('zoomOut', 1.25);
  }
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    camState.dist = clamp(camState.dist * (1 + e.deltaY * 0.001), camState.minDist, camState.maxDist);
  }, { passive: false });
}

/** Movement input in camera space: { ix, iz, mag, running }. */
export function moveInput() {
  let ix = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0) + joy.x;
  let iz = (keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0) + joy.y;
  const len = Math.hypot(ix, iz);
  if (len > 1) { ix /= len; iz /= len; }
  const mag = Math.min(1, len);
  return { ix, iz, mag, running: keys.has('run') || (joy.id !== null && mag > 0.92) };
}

/** Direction the camera faces on the ground. */
export const camForward = () => ({ x: -Math.sin(camState.yaw), z: -Math.cos(camState.yaw) });
