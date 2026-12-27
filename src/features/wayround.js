// Deep water across your way: a word that this is what holds you up, and which way round it is shorter.
//
// A mark shows the straight way to a place, and a lake may lie across it. Whoever ran at its shore stood knee-deep on one spot, for seventeen seconds, and nothing said why (2026-12-27).
// Once you have pushed at the water for a moment and a half you are told; and at a lake, by which side of it you come sooner to where the mark is, or to what lies straight on if you follow none.
import { hooks } from '../core/state.js';
import { lakeAt, seaAt, walkable, groundAt, heightAt } from '../core/shape.js';
import { wayFrom } from '../core/fold.js';
import { player, push } from '../characters/player.js';
import { deepWater } from '../characters/moves.js';
import { activity } from '../systems/activity.js';
import { camState } from '../systems/input.js';
import { ride } from '../systems/ride.js';
import { beat } from '../systems/needs.js';
import { toast } from '../ui/hud.js';
import { tracked } from './waypoints.js';
import { overSea } from './ways.js';

const HELD = 1.6, AGAIN = 20; // (seconds you push at it before a word is said; and before the same is said again)

/** Is the way from `p` straight on to `to` clear of a lake? */
const clearOf = (L, p, to) => { const dx = to.x - p.x, dz = to.z - p.z, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 4)); for (let i = 1; i <= n; i++) if (L.t(p.x + (dx * i) / n, p.z + (dz * i) / n) < 1.02) return false; return true; };
/** How far it is along a lake's shore from a spot, one way round (dir 1 or -1 by its angle) and on to `to` as soon as nothing of the lake lies between. Where you cannot walk by the water it counts threefold: you go up and round. */
function shoreWay(L, x, z, to, dir) {
  let a = Math.atan2(z - L.z, x - L.x), far = 0, p = { x, z };
  for (let turned = 0; turned < 6.3;) {
    if (clearOf(L, p, to)) return far + Math.hypot(to.x - p.x, to.z - p.z);
    const r = L.r(a), k = Math.max(0.08, Math.min(0.3, 5 / r)); a += dir * k; turned += k;
    const q = L.point(a, 1 + 3 / L.r(a)), d = Math.hypot(q.x - p.x, q.z - p.z); far += walkable(q.x, q.z) ? d : 3 * d; p = q;
  }
  return Infinity;
}
/** By which side of the lake you come sooner to where you are going, as you see it: 'left' or 'right'; '' if it is all the same, or if you are going to a spot in the lake itself. */
function sooner(L) {
  const T = tracked(), w = T && wayFrom(player.x, player.z, T.x, T.z), led = !!w && w.far > 3 && w.x * push.x + w.z * push.z > 0.2, on = led ? w : push, far = Math.min(led ? w.far : Infinity, 2.6 * L.rmax);
  const to = { x: player.x + on.x * far, z: player.z + on.z * far }; if (L.t(to.x, to.z) < 1.02) return '';
  const one = shoreWay(L, player.x, player.z, to, 1), two = shoreWay(L, player.x, player.z, to, -1); if (Math.abs(one - two) < 0.08 * Math.min(one, two)) return '';
  const a = Math.atan2(player.z - L.z, player.x - L.x), dir = one < two ? 1 : -1, across = dir * (-Math.sin(a) * Math.cos(camState.yaw) - Math.cos(a) * Math.sin(camState.yaw)); return across > 0 ? 'right' : 'left'; // (along the shore, against the picture's right)
}
/** The water that lies before you: 'sea', a lake, or null. */
function before() {
  const x = player.x + push.x * 1.6, z = player.z + push.z * 1.6; if (!deepWater(x, z) || groundAt(player.x, player.z) > heightAt(player.x, player.z) + 0.05) return null; // (off a jetty, a bridge or a stepping stone it goes back, not round)
  if (seaAt(x, z) > 0.02) return 'sea'; const L = lakeAt(x, z); return L && L.t(x, z) < 1.15 ? L : null;
}
const words = (W) => {
  if (W === 'sea') { const T = tracked(); return T && overSea(T) ? 'The sea is too deep to wade. Over it you go by boat, by balloon or by plane.' : 'The sea is too deep to wade: keep along the shore.'; }
  const side = sooner(W); return `The water is too deep to wade.${side ? ` It is shorter round it to the ${side}.` : ' Go round it.'}`;
};

let held = 0, last = '', at = -99;
export function initWayRound() {
  hooks.frame.push((dt) => {
    const W = push.on && push.got < 0.45 && activity.free && !player.mode && !player.seat && !ride.on ? before() : null;
    held = W ? held + dt : Math.max(0, held - 2 * dt); if (held < HELD) return;
    held = 0; const now = words(W); if (now === last && beat.t - at < AGAIN) return; last = now; at = beat.t; toast(now, 5);
  });
}
