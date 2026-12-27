// The fast machines: the buggy, the seaplane, the jet and the one that is faster than sound (docs/around-the-world.md, section 5). How each looks is in looks/; what all machines share, in
// systems/ride.js; here is how each goes. Those with wings fly by one rule (`wings`), each with numbers of its own: you say how fast and how high, and they keep clear of the land by themselves.
import { damp, clamp, smooth, lerp, angDiff } from '../core/math.js';
import { obstacles } from '../core/state.js';
import { groundAt, heightAt, seaAt, walkable, groveAt, intoWood, coverOf, lakesNear, lakeIce } from '../core/shape.js';
import { onRefold } from '../core/fold.js';
import { player } from '../characters/player.js';
import { rideCam } from '../systems/camera.js';
import { keep } from '../systems/kept.js';
import { machineKind, rollOn, wayAt, waterAt, topAt, landAhead, openRun, comeDown, coasts, landFrom, shoreNear, say } from '../systems/ride.js';
import { landUnder, TILE_N, CELL } from '../world/terrain.js';
import { growSquare, standing } from '../world/wilds.js';
import { fenceAhead } from '../world/pathside.js';
import { tarnsView } from '../world/tarns.js';
import { air } from '../world/aloft.js';
import { footing } from './footing.js';
import { whither, dryTank } from './words.js';
import { ribbon, puff } from './wake.js';
import { wake, wakeOff, swell, floatOn } from './slow.js';
import { boom } from './sound.js';
import * as buggy from './looks/buggy.js';
import * as seaplane from './looks/seaplane.js';
import * as jet from './looks/jet.js';
import * as supersonic from './looks/supersonic.js';

const G = 9.8, sign = (v) => (v < 0 ? -1 : 1), DUST = { ground: '#b7a27c', sand: '#dcc592', snow: '#ffffff', ice: '#eef6fb' };

// ───────────── the buggy ─────────────
// Four long springs under a cage. Fast on a trail and hardly slower beside it; it leaps where the ground falls away under it, and comes down soft.
const SPEED = { ground: 20, sand: 18, snow: 13, ice: 15 }, WAY = 25, X = 0.86, FZ = 1.16, BZ = -1.04, ON = [[X, FZ], [-X, FZ], [X, BZ], [-X, BZ]];
const STOP = say('Stop first (S)', 'Stop first');
let lines = null;
machineKind({
  id: 'buggy', name: 'Buggy', the: 'the buggy', says: 'An engine, four springs and two seats. It takes hills as they come, and a week’s goods with it.', verb: 'Get in', off: 'Get out', blocks: [[0, 1, 0.85], [0, -0.1, 0.9], [0, -1.1, 0.95]], show: 420, hold: 36,
  tank: 10, range: 40000, usual: 1.25, cruise: WAY, top: 32, base: 1.1, track: X, view: { dist: 8.2, up: 1.6, pitch: 0.23, lead: 9 }, seats: buggy.seats, make: buggy.make, move: buggy.move, rest: { dips: [0, 0, 0, 0], lean: [0, 0], heave: 0 },
  keys: say('W to go, Shift for all it has, S to brake and back, A and D to steer, Space for the hand brake. It burns fuel.', 'Stick up to go, to its rim for all it has, down to brake and back, sideways to steer. It burns fuel.'),
  tap: { say: 'Hand brake', secs: 1.1, first: true, icon: '<circle cx="12" cy="12" r="5.800"/><path d="M4.500 5.500a10 10 0 0 0 0 13M19.500 5.500a10 10 0 0 1 0 13M12 9v3.500M12 15v0.100"/>' },
  start(s) { Object.assign(s, { dips: [0, 0, 0, 0], lean: [0, 0], heave: 0, hv: 0, lp: [0, 0], look: 0, soft: 'ground', made: 0, way: 0, up: 0, slip: 0, was: 0 }); if (!lines) lines = [0, 1].map(() => ribbon({ n: 80, gap: 0.9, life: 22, colour: '#4d3d2c' })); },
  step(s, c, dt) {
    s.look -= dt; if (s.look <= 0) { s.look = 0.15; s.made = wayAt(player.x, player.z); s.soft = footing(player.x, player.z); } s.way = damp(s.way, s.made, 4, dt);
    const fx = Math.sin(player.rot), fz = Math.cos(player.rot), at = ON.map(([x, z]) => groundAt(player.x + fz * x + fx * z, player.z - fx * x + fz * z)), mean = (at[0] + at[1] + at[2] + at[3]) / 4, grade = clamp((at[0] + at[1] - at[2] - at[3]) / 2 / (FZ - BZ), -1.2, 1.2), side = clamp((at[0] + at[2] - at[1] - at[3]) / 2 / (2 * X), -0.8, 0.8);
    const live = s.fuel > 0, top = lerp(SPEED[s.soft], WAY, s.way) * (c.fast ? 1.22 : 1), gas = live ? Math.max(0, c.z) : 0, grip = s.soft === 'ice' ? 0.25 : s.soft === 'snow' ? 0.6 : 1;
    let a = 0; if (!s.air) {
      a = gas * (s.v < top ? 8.5 * grip * (1 - 0.8 * Math.max(0, s.v) / top) + 0.5 : 0) - G * 0.62 * grade / Math.hypot(1, grade) - (gas || c.z < -0.1 ? 0.45 : 2.4) * clamp(s.v, -1, 1) - 0.0042 * s.v * Math.abs(s.v) - (s.v > top * 1.04 ? (s.v - top) * 0.9 : 0);
      if (c.z < -0.1) a = s.v > 0.5 ? -13 * grip : live && s.v > -5 ? -4.5 : 0; else if (c.slow) a = -sign(s.v) * Math.min(9 * grip, Math.abs(s.v) / Math.max(dt, 0.01)); else if (!gas && Math.abs(s.v) < 0.7 && Math.abs(grade) < 0.5) a = -s.v * 6;
    }
    s.v = clamp(s.v + a * dt, -6, 34);
    // it turns as its wheels are turned, but no faster than they hold; with the hand brake its tail comes round
    const hand = c.slow && Math.abs(s.v) > 6 ? 1.6 : 1, bend = c.x * Math.min(Math.abs(s.v) * 0.42, 9.5 * grip / Math.max(3, Math.abs(s.v))) * hand * sign(s.v) * (s.air ? 0.15 : 1); s.steer = damp(s.steer, c.x, 5, dt); s.turn = damp(s.turn || 0, bend, s.air ? 1 : 6 * grip + 1, dt); player.rot -= s.turn * dt; s.slip = damp(s.slip, c.slow ? clamp(s.turn * s.v / 14, -1, 1) : 0, 4, dt);
    const bump = rollOn(s, dt, 0.95, true); if (bump) { s.bump = 0.7; s.hv -= 1.5; }
    // off the ground where it falls away under it, and down again
    const fall = s.up - 14 * dt, free = player.y + fall * dt, was = s.air; if (s.t > 0.3 && free > mean + 0.02 && Math.abs(s.v) > 6) { s.air = true; s.up = fall; player.y = free; } else { const lift = s.t > 0.3 && dt > 0 ? clamp((mean - player.y) / dt, -14, 11) : 0; if (was && s.up < -2) { s.hv += s.up * 0.62; s.bump = clamp(-s.up / 9, 0.25, 1); rideCam.jolt = Math.max(rideCam.jolt || 0, clamp(-s.up / 14, 0, 0.8)); for (let i = 0; i < 8; i++) { const q = i / 8 * Math.PI * 2; puff(player.x + Math.sin(q) * 1.1, mean + 0.15, player.z + Math.cos(q) * 1.1, Math.sin(q) * 2.4, 0.9, Math.cos(q) * 2.4, { life: 1.1, from: 0.6, to: 2.2, colour: DUST[s.soft], a: 0.4 }); } } s.air = false; s.up = lift; player.y = mean; }
    s.alt = Math.max(0, player.y - mean); s.gone += s.v * dt;
    if (!s.air) { s.pitch = damp(s.pitch, -Math.atan(grade), 11, dt); s.roll = damp(s.roll, Math.atan(side), 11, dt); } else { s.pitch = damp(s.pitch, clamp(-s.up * 0.022, -0.3, 0.3), 1.6, dt); s.roll = damp(s.roll, 0, 1.2, dt); }
    // the body on its springs: the ground's knocks from below, its own weight in a bend and as you brake
    const knock = clamp((s.up - s.was) / Math.max(dt, 0.008), -60, 60); s.was = s.up; s.hv += ((s.air ? 0.07 : 0) - s.heave) * 150 * dt - s.hv * 11 * dt - knock * 0.32 * dt; s.heave = clamp(s.heave + s.hv * dt, -0.17, 0.17); if (Math.abs(s.heave) >= 0.17) s.hv = 0;
    [clamp(a * 0.0085, -0.1, 0.1) * -1, clamp(-s.turn * s.v * 0.011, -0.13, 0.13)].forEach((w, i) => { s.lp[i] += (w - s.lean[i]) * 90 * dt - s.lp[i] * 9 * dt; s.lean[i] = clamp(s.lean[i] + s.lp[i] * dt, -0.16, 0.16); });
    s.dips = ON.map(([x, z], i) => damp(s.dips[i], s.air ? -0.13 : clamp(at[i] - (mean + grade * (z - 0.06) + side * x), -0.2, 0.2), 22, dt));
    s.power = live ? Math.max(0.0, gas * (c.fast ? 1.25 : 1) * (s.v < top * 1.02 ? 1 : 0.5)) : 0; s.idle = !gas; if (live && s.power < 0.05) s.power = 0.05;
    // dust from its back wheels, and the lines they leave
    const soft = s.air ? 0 : s.soft === 'ground' ? 0.16 * (1 - s.way) : s.soft === 'ice' ? 0 : 0.5; lines.forEach((R, i) => { const x = i ? -X : X, px = player.x + fz * x + fx * BZ, pz = player.z - fx * x + fz * BZ; R.tint = s.soft === 'snow' ? [0.36, 0.44, 0.56] : [0.3, 0.22, 0.14]; R.lay(px, at[2 + i] + 0.04, pz, 0.1, soft, fz, -fx);
      if (!s.air && Math.abs(s.v) > 4 && Math.random() < dt * (6 + Math.abs(s.v) * (s.soft === 'ground' ? 0.5 : 1.1) + (c.slow ? 16 : 0))) puff(px - fx * 0.4, at[2 + i] + 0.2, pz - fz * 0.4, -fx * s.v * 0.14 + (Math.random() - 0.5) * 1.6, 0.7 + Math.random() * 0.9, -fz * s.v * 0.14 + (Math.random() - 0.5) * 1.6, { life: 1.2 + Math.random() * 0.8, from: 0.5, to: 2.6, colour: DUST[s.soft], a: 0.2 + 0.2 * smooth(4, 20, Math.abs(s.v)) }); });
    s.note = !live ? dryTank(s, ' It waits for you here.') : gas && Math.abs(s.v) < 2 && s.t - s.hit < 0.5 && fenceAhead(player.x, player.z, fx, fz, 2.8) !== null ? 'A fence is in the way: go round its end.' : '';
  },
  canLeave: (s) => (s.air || Math.abs(s.v) > 3 ? STOP : true), stop() { if (lines) lines.forEach((R) => R.lay(0, 0, 0, 0, 0, 0, 0)); },
});

// ───────────── what has wings ─────────────
// A jet comes down as a jump jet does: led to a spot where it can stand, it stays in the air over it and sinks. So it needs a clearing, no runway; and where there is no room to roll it rises the same way. `HOVER`: how high it
// is over the ground meanwhile (over all the trees: most are 5 to 8 m tall, the highest 14). `SIDES`: how far to the sides of its way it looks for a spot, straight on first.
const HOVER = 15, SIDES = [0, 9, -9, 20, -20, 34, -34, 50, -50];
/** Is there room for it between what stands about a spot (as far as that is known), its nose to `rot`? */
const clearAt = (K, x, z, rot) => { const n = Math.sin(rot), c = Math.cos(rot); return !obstacles.some((o) => { const dx = o.x - x, dz = o.z - z; return Math.abs(dx * n + dz * c) < K.long + o.r + 0.6 && Math.abs(dx * c - dz * n) < K.span + o.r; }); };
/** How much of a spot lies under trees (0..1), by the rule they grow by. */
const woodsAt = (x, z) => Math.max(groveAt(x, z), coverOf(intoWood(x, z)));
// The very trees of the squares it may come down in (a square is always given the same ones): while it is fast none are grown (world/aloft.js), and those about its spot came up when it was three metres over them.
const grown = new Map(), SQ = TILE_N * CELL; onRefold(() => grown.clear());
/** Does a tree stand in its way at a spot, its nose to `rot`? No, as far as is known: squares are asked for until `until` (ms), and the rest at the next look. */
function treesAt(K, x, z, rot, until) {
  const n = Math.sin(rot), c = Math.cos(rot), r = K.long + 2;
  for (let i = Math.floor((x - r) / SQ); i <= Math.floor((x + r) / SQ); i++) for (let j = Math.floor((z - r) / SQ); j <= Math.floor((z + r) / SQ); j++) {
    const k = i + ':' + j; let T = grown.get(k); if (!T) { if (performance.now() > until) return false; if (grown.size > 60) grown.clear(); grown.set(k, T = growSquare(i, j)); }
    if (standing(T).some((t) => { const dx = t.x - x, dz = t.z - z, w = (t.br || 0.32) * t.s; return Math.abs(dx * n + dz * c) < K.long + w + 0.6 && Math.abs(dx * c - dz * n) < K.span + w; })) return true;
  }
  return false;
}
/** The height of the ground at a spot where it can stand: clear, dry and level under all of it; or null. By the drawn land first (landUnder), which costs nothing to ask. Trees are known one by one only near you, and not while you are fast (world/aloft.js): farther off it goes by how thickly they stand, and a gap in a wood will do only if there is nothing better. `ease`: how much of a slope will do (1: a wheel's height from one side to the other). */
function standsAt(K, x, z, rot, ease) {
  const n = Math.sin(rot), c = Math.cos(rot), L = K.long, at = (f, a, b) => f(x + c * a + n * b, z - n * a + c * b), far = Math.hypot(x - player.x, z - player.z) > 100 || air.since < 1.5;
  if (Math.abs(at(landUnder, 0, L + 2) - at(landUnder, 0, -L - 2)) > L * 0.9 || Math.abs(at(landUnder, 5, 0) - at(landUnder, -5, 0)) > 4 || seaAt(x, z) > 0.3 || !clearAt(K, x, z, rot) || woodsAt(x, z) > (far ? 0.1 : ease < 1 ? 0.5 : 1)) return null;
  const h = heightAt(x, z), f = at(heightAt, 0, L), b = at(heightAt, 0, -L), l = at(heightAt, 3, 0), r = at(heightAt, -3, 0); if (h < 0.5 || Math.abs(f - b) > L * 0.56 * ease || Math.abs(l - r) > 1.9 * ease || Math.abs(h - (f + b) / 2) > 0.7 || Math.abs(h - (l + r) / 2) > 0.5) return null;
  return [[0, 0], [0, L], [0, -L], [3, 0], [-3, 0]].every(([p, q]) => at(walkable, p, q) && at(waterAt, p, q) === null) ? h : null;
}
/**
 * Where it comes down: the nearest such spot ahead, as far off as it takes to slow down; or, if something turns out to stand at `old`, the nearest one by that; or, with `round`, one that many metres off to any side, behind it too.
 * `{ x, z, h }` (kept: the plane may be laid anew meanwhile), or null.
 */
function spotFor(s, old, round) {
  const n = Math.sin(player.rot), c = Math.cos(player.rot), from = 8 + s.v * s.v / 20, until = performance.now() + 5, look = (x, z) => { const dx = x - player.x, dz = z - player.z, rot = Math.hypot(dx, dz) > 6 ? Math.atan2(dx, dz) : player.rot, h = standsAt(s.kind, x, z, rot, s.seek > 1 ? 1 : 0.55); return h === null || (s.held > 0.6 && treesAt(s.kind, x, z, rot, until)) ? null : keep({ x, z, h }); };
  if (old) for (let r = 5; r < 34; r += 5) for (let k = 0; k < 12; k++) { const p = look(old.x + Math.sin(k * 0.524) * r, old.z + Math.cos(k * 0.524) * r); if (p) return p; }
  if (round) for (let k = 1; k < 25; k++) { const a = player.rot + (k % 2 ? -1 : 1) * (k >> 1) * Math.PI / 12, p = look(player.x + Math.sin(a) * round, player.z + Math.cos(a) * round); if (p) return p; }
  if (!round) for (let d = from; d < from + 190; d += 12) for (const q of SIDES) if (Math.abs(q) < 4 + d * 0.6) { const p = look(player.x + n * d + c * q, player.z + c * d - n * q); if (p) return p; }
  return null;
}
/** The rings about it that are searched, one a look, where there is no spot ahead: how far off (m) the first is, the next from that, and the last. */
const RINGS = [60, 50, 660];
/** The nearest open water to come down on, which is the sea (the widest lake is ninety metres across, and it takes 170 to lift off again): by the planet's rough picture alone (to ask the land itself, where nobody has been, takes a second and more). `{ x, z }` (kept), or null. */
function waterNear(x, z) {
  let less = null; for (let r = 60; r < (less ? less.till : 6000); r *= 1.15) for (let k = 0; k < 24; k++) {
    const n = Math.sin(k * Math.PI / 12), c = Math.cos(k * Math.PI / 12), deep = (d) => seaAt(x + n * (r + d), z + c * (r + d)) > 0.95; if (!deep(40) || !deep(150)) continue; const at = { x: x + n * (r + 100), z: z + c * (r + 100) };
    if (deep(95) && deep(210) && deep(280)) return keep(at); if (!less) less = { at: keep(at), till: r * 1.6 + 250 }; // (a narrow sound will do, if there is no wider water a little farther off)
  }
  return less && less.at;
}
/** A lake or a tarn in plain sight, under it or before it, on which nobody can come down: 'This lake', 'This pond', or ''. (Over one it said "No open water here", 2026-12-27.) */
function pondBy() {
  const fx = Math.sin(player.rot), fz = Math.cos(player.rot), up = player.y - topAt(player.x, player.z), sees = (x, z, r) => { const dx = x - player.x, dz = z - player.z, on = dx * fx + dz * fz; return on + r > up * 0.9 && on - r < 220 && Math.abs(dx * fz - dz * fx) < r + 0.75 * Math.max(0, on); }; // (what lies straight under it is below the picture's edge)
  if (lakesNear(player.x, player.z, 240).some((L) => lakeIce(L) < 0.85 && seaAt(L.x, L.z) < 0.5 && sees(L.x, L.z, L.R0))) return 'This lake'; return tarnsView().some((t) => sees(t.x, t.z, 14)) ? 'This pond' : '';
}
/** What shuts the way to lift off on a heading, for what goes `v` now and lifts at `lift`: 'shore', 'trees' (or a bank) right behind it, or ''. */
function shutBy(a, v, lift) {
  const n = Math.sin(a), c = Math.cos(a), run = Math.max(0, lift * lift - v * v) / 7 + 12; for (let d = 8; d <= run; d += 14) for (const q of [-5, 5]) if (waterAt(player.x + n * d + c * q, player.z + c * d - n * q, 16) === null) return 'shore';
  for (let d = run; d <= run + 75; d += 15) { const x = player.x + n * d, z = player.z + c * d; if (seaAt(x, z) < 0.3 && (woodsAt(x, z) > 0.3 || landUnder(x, z) > 2 + (d - run) * 0.22)) return 'trees'; } return '';
}
/** Full power on the water: is there no room for it this way, but on another heading? `{ why, x, z (a spot that way) }`, or null. (Where there is none any way it may try: nobody is to be shut in.) */
function noRoom(s, lift) {
  const why = shutBy(player.rot, s.v, lift); if (!why || (why === 'trees' && s.v > 16 && !s.shut)) return null; // (what is almost in the air goes on)
  if (s.shut && s.t - s.shut.at < 1.2) return s.shut;
  for (let k = 1; k < 24; k++) { const a = player.rot + (k % 2 ? 1 : -1) * ((k + 1) >> 1) * Math.PI / 12; if (!shutBy(a, 0, lift)) return { why, at: s.t, ...spotAt(a, 130) }; } return null;
}
const spotAt = (a, d) => ({ x: player.x + Math.sin(a) * d, z: player.z + Math.cos(a) * d });
/** Is there no coast within three kilometres? By the rough picture (the land itself, on a shore nobody has seen, takes long to ask); and once it is so, it is for some seconds. */
function openSea(s) {
  if (seaAt(player.x, player.z) < 0.5) return false; if (s.t - s.wide < 4) return true;
  const q = coasts(player.x, player.z).next().value; if (q && q[2] < 3000) return false; s.wide = s.t; return true;
}
/** Slowly over the water: the shore to go to. The one before it, if you turned to it yourself or it is about as near as any; else the nearest: `{ far, to: where, if it must turn }`, or null. */
function shoreFor(s) {
  let ahead = 0; for (let d = 6; d < 420 && !ahead; d += d < 60 ? 6 : 15) { const q = spotAt(player.rot, d); if (waterAt(q.x, q.z) === null) ahead = d; }
  const was = s.shoreTo; if (ahead && s.mine > -99) return { far: ahead, to: null }; if (was && was.to && s.t - was.at < 5) return { ...was, far: Math.hypot(was.to.x - player.x, was.to.z - player.z) };
  const q = openSea(s) ? null : landFrom(player.x, player.z); return ahead && (!q || ahead < q.d * 1.6 + 30) ? { far: ahead, to: null } : q && q.d < 3000 ? { far: q.d, to: keep({ x: q.x, z: q.z }), at: s.t } : null;
}
/** Which way a spot lies, without how far: "behind you, on the left". */
const side = (p) => { const a = angDiff(player.rot, Math.atan2(p.x - player.x, p.z - player.z)); return Math.abs(a) < 0.35 ? `a little to the ${a > 0 ? 'left' : 'right'}` : whither(p).replace(/^[\d.]+ k?m /, ''); };
/** Is there enough of the sea ahead to come down from this height and lie still: a hundred metres, and six more for every metre up? By the rough picture too. (Over a lake it had said "Open water: hold S", and was past it before it was down.) */
function seaAhead(alt) { const fx = Math.sin(player.rot), fz = Math.cos(player.rot); for (let d = 0; d <= 100 + 6 * alt; d += 35) if (seaAt(player.x + fx * d, player.z + fz * d) < 0.6) return false; return true; }
/** Is there open water to come down on, `far` metres ahead? */
export function waterAhead(far) { const fx = Math.sin(player.rot), fz = Math.cos(player.rot); for (let d = 0; d <= far; d += 14) for (const q of [-5, 5]) if (waterAt(player.x + fx * d + fz * q, player.z + fz * d - fx * q, 16) === null) return false; return true; }
let trails = null, steam = 0;
/** White lines from the wing tips, high up or in a hard turn. */
function lay(s, dt, thick) {
  if (!trails) trails = [0, 1].map(() => ribbon({ n: 90, gap: 9, life: 9, grow: 0.35, soft: true, rough: 0.25, rise: 4 })); const tips = s.m && s.m.tips; if (!tips) return; steam = damp(steam, thick, 3, dt);
  trails.forEach((R, i) => { const w = tips[i].matrixWorld.elements; R.gap = Math.max(5, s.v * 0.12); R.lay(w[12], w[13], w[14], 0.16, steam * 0.75, Math.cos(player.rot), -Math.sin(player.rot)); });
}
const trailsOff = () => { steam = 0; if (trails) for (const R of trails) R.lay(0, 0, 0, 0, 0, 0, 0); };
/**
 * One way of flying. `o`: lift (m/s at which it leaves the ground or the water), slow, cruise, fast (m/s), push (m/s²), climb, sink (m/s), turn (how quickly it comes round, radians a second), bank (how far it leans), clear (metres it keeps over the
 * land), high (its ceiling, m), sea (it lives on the water), r (how wide it is on the ground), stand (its feet: metres before and behind its middle).
 */
function wings(o) {
  return (s, c, dt) => {
    const live = s.fuel > 0, jet = !o.sea, fx = Math.sin(player.rot), fz = Math.cos(player.rot); s.gone += s.air ? 0 : s.v * dt; s.note = '';
    if (!s.air) {
      // ── on the ground, or the water
      if (!(o.sea && live && !c.slow && c.z >= 0.55)) { s.shut = null; s.looks = 0; } else if ((s.looks -= dt) <= 0) { s.looks = 0.2; s.shut = noRoom(s, o.lift); }
      const slow = o.sea && live && c.z > -0.1 && (c.slow || (c.z > 0 && c.z < 0.55) || !!s.shut), gas = live && !slow ? Math.max(0, c.z) : 0, hard = !slow && (c.z < -0.1 || c.slow);
      // (held to the shore, it turns there by itself: it lay with its nose to the sea after every landing, and turning it by hand and rowing in took half a minute. What you steer yourself stands; and so does the way out, when you have just got in)
      if (Math.abs(c.x) > 0.1) s.mine = s.t; if (!slow || s.shut) s.shoreTo = null; else if ((s.coast -= dt) <= 0) { s.coast = 0.4; s.shoreTo = shoreFor(s); }
      const G = slow && s.came > 0 && s.t - s.mine > 4 && s.shoreTo && s.shoreTo.to, off = G ? angDiff(player.rot, Math.atan2(G.x - player.x, G.z - player.z)) : 0; s.steer = damp(s.steer, G ? clamp(-off * 2.4, -1, 1) : c.x, 3.2, dt); let a = gas ? o.push * (o.sea ? 1 - 0.35 * smooth(6, 14, s.v) * (1 - smooth(14, 22, s.v)) : 1) : -(o.sea ? (s.rolling ? 6 + s.v * 0.25 : 0.35 * s.v + 0.4) : s.rolling ? 9 : 2.5 + 0.02 * s.v); if (hard) a = s.v > 0.3 ? -(o.sea ? (s.rolling ? 6 + s.v * 0.25 : 5 + s.v * 0.2) : 17) : s.rolling ? -s.v * 9 : s.v > -2 && live ? -2 : 0;
      if (!hard) s.rolling = s.rolling && s.v > 0.1; // (S is held still as it comes to stand: it must not go back then)
      // (Space afloat, or the stick a little way up: slowly along, as fast as one rows, and at a walk with a shore in reach. There was only full power, and who held W to get to the beach was in the air after four seconds)
      if (slow) { a = clamp(((shoreNear(s) ? 2.2 : s.shoreTo && Math.abs(off) < 0.5 ? clamp(s.shoreTo.far * 0.11, 5, 13) : 5) - s.v) * 1.6, -6 - s.v * 0.25, 2.6); s.rowed += dt; } // (and the faster, the farther off the shore is)
      if (!gas && !hard && !slow && Math.abs(s.v) < Math.abs(a) * dt + 0.05) { s.v = 0; a = 0; } s.v = Math.max(-2.2, s.v + a * dt); if (gas) s.rolling = false; s.power = damp(s.power, live ? (gas ? 1 : slow ? 0.28 : 0.06) : 0, 2.5, dt); s.fast = damp(s.fast || 0, gas && o.fire ? 0.8 : 0, 3, dt); s.idle = !gas && !slow;
      player.rot -= s.steer * (0.75 - 0.5 * smooth(8, o.lift, Math.abs(s.v))) * clamp(Math.abs(s.v) / 3 + (gas || slow ? 0.35 : 0) + (o.sea ? 0.12 : 0), 0, 1) * sign(s.v + 0.01) * dt;
      if (o.sea) {
        const held = floatOn(s, dt, 4.4, 4.6), sea = swell(s.t, 5), plane = smooth(6, 19, s.v); if (held === 2) s.bump = 0.8; player.y = (s.level || 0) + (sea.y - seaplane.sink) * (1 - plane) + 0.3 * plane; s.pitch = damp(s.pitch, sea.pitch * (1 - plane) - 0.075 * smooth(3, 10, s.v) * (1 - smooth(16, 26, s.v)) - 0.03 * plane, 4, dt); s.roll = damp(s.roll, sea.roll * (1 - plane) - s.steer * 0.06 * plane * -1, 4, dt); s.wet = true;
        wake(s, dt, { y: s.level || 0, stern: 1.6, w: 0.8, full: 20 }); if (s.v > 6) for (const q of [-1, 1]) if (Math.random() < dt * 30) puff(player.x + fz * q * 0.8 + fx * 1.2, (s.level || 0) + 0.2, player.z - fx * q * 0.8 + fz * 1.2, fz * q * (2 + s.v * 0.12) + fx * s.v * 0.3, 1.2 + s.v * 0.09 + Math.random(), -fx * q * (2 + s.v * 0.12) + fz * s.v * 0.3, { life: 0.8, from: 0.4, to: 1.9, colour: '#ffffff', a: 0.5, drop: 7 });
      } else {
        const bump = rollOn(s, dt, o.r); if (bump && Math.abs(s.v) > 0.4) s.bump = 0.8; const [A, B] = o.stand, f = groundAt(player.x + fx * A, player.z + fz * A), b = groundAt(player.x - fx * B, player.z - fz * B), y = (f * B + b * A) / (A + B), nose = 0.1 * smooth(o.lift * 0.75, o.lift, s.v);
        player.y = Math.max(y, groundAt(player.x, player.z) - 0.12); s.pitch = damp(s.pitch, -Math.atan2(f - b, A + B) - nose, 7, dt); s.roll = damp(s.roll, s.steer * -0.03, 5, dt); s.wet = false; s.gear = true; if (s.v > 8 && Math.random() < dt * 18) puff(player.x - fx * (B + 1), y + 0.3, player.z - fz * (B + 1), -fx * 6 + (Math.random() - 0.5) * 4, 1, -fz * 6 + (Math.random() - 0.5) * 4, { life: 1.4, from: 1, to: 4.5, colour: DUST[s.soft || 'ground'], a: 0.3 });
        rideCam.jolt = Math.max(rideCam.jolt || 0, 0.12 * smooth(12, o.lift, s.v));
      }
      // (full power, and no room before it to roll till it lifts: straight up)
      if (jet) { s.gas = gas > 0.5 ? (s.gas || 0) + dt : 0; s.look = (s.look || 0) - dt; if (s.gas > 0.25 && s.look <= 0) { s.look = 0.2; if (!openRun(player.x, player.z, player.rot, 7, 12 + Math.max(0, o.lift ** 2 - s.v ** 2) / (1.7 * o.push), o.r)) { Object.assign(s, { air: true, jump: true, vy: 2, off: s.t, rolling: false, gas: 0, spot: null, held: 0, alt: 0 }); lay(s, dt, 0); return; } } }
      s.alt = 0; s.vy = 0; if (s.v > o.lift && !s.rolling) { s.air = true; s.wet = false; s.vy = 1; s.rolling = false; s.off = s.t; if (o.sea) wakeOff(); }
      if (!live) s.note = dryTank(s); else if (s.shut) s.note = `${s.shut.why === 'shore' ? 'The shore is' : 'What stands on the shore is'} too near to lift off this way. Turn to the open water: it lies ${side(s.shut)}.`;
      else if (G && Math.abs(off) > 0.5) s.note = `It turns to the nearest shore, ${whither(G)}.`; else if (s.t < 9 && s.v < 2) s.note = o.sea ? `${UP}: full power, straight on, till it lifts.` : `${UP}: full power. It lifts by itself, and straight up where there is no room.`;
      else if (o.sea && s.t - s.came < 14 && s.v < 12 && s.rowed < 1.5 && !shoreNear(s)) s.note = `${say('Space', 'The stick a little way up')}: slowly, to the shore.`; // (you have come down on the water; till you know it)
      lay(s, dt, 0); return;
    }
    // ── in the air
    s.alt = Math.max(0, player.y - topAt(player.x, player.z)); s.dry = live ? 0 : (s.dry || 0) + dt;
    // The way down: S held (not with Shift) low over the land; or the tank is empty, which is the same. It slows by itself, and goes on till S is let go. But once it is low, with a place to stand before it (`sets`), it goes on down by itself till it
    // stands there, S or no S, unless you pull up (W) or go off (Shift). What stands on the ground is led to a spot meanwhile; A and D choose another.
    if (s.sets) { s.lost = s.can ? 0 : s.lost + dt; if (c.z > 0.1 || c.fast || s.lost > 9) { s.sets = false; s.let = 6; } }
    s.held = !live || s.sets || (c.z < -0.1 && !c.fast && s.alt < 220) ? (s.held || 0) + dt : 0; const down = s.held > 0.6, steers = Math.abs(c.x) > 0.3; if (s.held > 1.2) s.let = 6; else if (s.let > 0 && !down) s.let = c.z > 0.1 || c.fast ? 0 : s.let - dt; const young = s.t - (s.off || 0) < 4 && !down, slow = s.v < o.lift * 1.7 && s.alt < 130;
    s.look = (s.look || 0) - dt; if (s.look <= 0) {
      s.look = 0.25; if (!jet) {
        s.can = s.alt < 160 && s.v < o.lift * 2.2 && ((down && s.can) || !live || seaAhead(s.alt)) && waterAhead(down && s.can ? 26 : 70); if (s.can) { s.next = null; s.asked = 0; } else if ((slow || down) && s.t > s.asked) { // (it keeps to the water it goes for till it is there, or there is some much nearer: between two of them it flew in a circle)
          s.asked = s.t + 2; const q = waterNear(player.x, player.z), far = (p) => Math.hypot(p.x - player.x, p.z - player.z), f = s.next ? far(s.next) : 0; if (!s.next || !q || f < 70 || f > s.reach || far(q) < 0.6 * f) { s.next = q; s.reach = q ? far(q) * 1.3 + 120 : 0; } }
        s.pond = slow || down ? pondBy() : '';
        s.land = down && !steers && !s.can ? s.next : null; // (over land: it turns to the nearest water)
      } else {
        const p = s.spot, far = p ? Math.hypot(p.x - player.x, p.z - player.z) : 0; if (steers || s.alt > 170 || s.v > o.lift * 1.75 || far > 900) s.spot = null; else if (!p || !down) s.spot = spotFor(s, null);
        else if (s.alt > 3) { const rot = far > 6 ? Math.atan2(p.x - player.x, p.z - player.z) : player.rot; if (!clearAt(s.kind, p.x, p.z, rot) || treesAt(s.kind, p.x, p.z, rot, performance.now() + 5)) { s.spot = spotFor(s, p); s.seek = 9; } }
        // (out over the sea: it turns to the nearest land)
        const sea = !s.spot && down && !steers && s.seek > 1 && seaAt(player.x, player.z) > 0.4, q = sea && !s.land && coasts(player.x, player.z).next().value; s.land = !sea ? null : q ? keep({ x: q[0], z: q[1] }) : s.land;
        // (none ahead: the nearest there is, to any side. It is told, and with S held for a moment it goes there)
        const off = s.next ? Math.hypot(s.next.x - player.x, s.next.z - player.z) : 0; if (s.spot || off > s.reach) { s.next = null; s.round = s.none = 0; }
        if (!s.spot && !s.next && slow) { s.round = s.round ? s.round + RINGS[1] : RINGS[0]; if (s.round > RINGS[2]) { s.round = RINGS[0]; s.none = 1; } s.next = spotFor(s, null, s.round); if (s.next) { s.reach = s.round * 1.5 + 100; s.none = 0; } }
        if (!s.spot && s.next && down && !steers && s.seek > 0.8) { s.spot = s.next; s.next = null; }
        s.can = !!s.spot; if (s.can) s.seen = s.spot; s.open = s.can && openRun(player.x, player.z, Math.atan2(s.spot.x - player.x, s.spot.z - player.z), 0, Math.min(far, 60), 3); }
    }
    const lands = s.can && (jet ? down : (live || s.sets ? down : c.z < -0.1 || s.dry > 25) && s.alt < 90), led = lands && jet ? s.spot : null, D = led ? Math.hypot(led.x - player.x, led.z - player.z) : 0;
    if (lands && !s.sets && s.alt < (jet ? HOVER * 2 : 36)) { s.sets = true; s.lost = 0; }
    s.seek = !down ? 0 : (s.seek || 0) + (s.can || s.v > o.slow * 1.15 ? 0 : dt); // (no spot for a while: slower still, so that the trees about you are there one by one, and a clearing can be found)
    if (s.jump && (down || s.alt > HOVER + 3)) s.jump = false; else if (jet && !down && s.v < 24 && s.alt < HOVER) s.jump = true;
    // how fast: Shift for all of it, Space to go slowly
    let aim = down ? (jet && s.seek > 2.5 && D < 200 && !s.land ? 30 : o.slow) : c.fast ? o.fast : c.slow ? o.slow : o.cruise; if (o.thin) aim = Math.min(aim, lerp(200, o.fast, smooth(o.thin * 0.8, o.thin * 1.15, s.alt))); if (led) aim = Math.min(aim, Math.sqrt(20 * D), 1.5 + 1.7 * D); if (s.jump) aim = Math.min(aim, 2 + s.alt * 0.4);
    s.v = aim > s.v ? Math.min(aim, s.v + o.push * (c.fast ? 0.85 : 0.6) * dt) : Math.max(aim, s.v - Math.max(led || s.jump ? 16 : 0, down || c.slow ? 0.24 * s.v + 5 : 0.12 * s.v + 2) * dt);
    // how high: W and S, and never into the land: it sees the hills coming and climbs in time. With an empty tank the height it keeps shrinks to nothing, in 40 seconds
    const quick = clamp(s.v / o.cruise, 0.45, 1.4), z = s.sets ? -1 : live ? c.z : Math.min(c.z, -0.6); let want = z > 0.1 ? o.climb * z * quick : z < -0.1 ? o.sink * z * quick : 0; if (young && want < o.climb * 0.6) want = o.climb * 0.6; want = Math.min(want, (o.high - s.alt) * 0.4);
    if (led) { // (over whatever lies between, and down over the last of it: along a slope if nothing stands there, else straight down)
      let top = led.h; for (let i = 1; i < 5; i++) top = Math.max(top, landUnder(lerp(player.x, led.x, i / 5), lerp(player.z, led.z, i / 5))); want = clamp(((D < 3 ? led.h - 1 : top + HOVER * clamp((D - 2) / (s.open ? 38 : 9), 0, 1)) - player.y) * 1.4, -o.sink * quick, o.climb * 0.4);
    } else if (s.jump) want = 9; else if (!lands) {
      const secs = 4.5, clear = down && jet ? HOVER : o.clear * clamp(s.v / o.cruise, 0.35, 1.2), over = landAhead(s, secs) + clear - (clear + 40) * clamp((s.dry - 8) / 32, 0, 1), need = (over - player.y) / secs * 2.2; if (player.y + want * 1.6 < over) want = Math.max(want, Math.min(need, Math.max(s.v * 0.75, jet ? o.climb * 0.8 : 0)));
    }
    if (lands && s.alt < 26) want = Math.max(want, jet ? -2 - s.alt * 1.1 : -1.4 - s.alt * 0.65); s.vy = damp(s.vy, want, jet && s.v < 30 ? 4 : want > s.vy + 4 ? 2.6 : 1.7, dt);
    // which way: as you steer; to its spot, or to land, by itself, at last whichever way it points
    const go = Math.min(s.v * dt, led ? D : 1e9), w = led ? smooth(70, 25, D) : 0, mark = led || (down && !steers && s.land), to = mark ? Math.atan2(mark.x - player.x, mark.z - player.z) : 0; s.steer = damp(s.steer, mark ? (led && D < 5 ? 0 : clamp(-angDiff(player.rot, to) * 2.4, -1, 1)) : c.x, 3.2, dt);
    player.rot -= s.steer * o.turn * lerp(1.25, 0.85, smooth(o.slow, o.cruise, s.v)) * dt; player.x += lerp(Math.sin(player.rot), Math.sin(to), w) * go; player.z += lerp(Math.cos(player.rot), Math.cos(to), w) * go; player.y += s.vy * dt; const floor = topAt(player.x, player.z), over = lands ? 0 : clamp((s.t - (s.off || 0)) * 1.5, 0, 1.2);
    if (player.y < floor + over + 0.02) {
      if (lands ? (led ? D < 9 : s.v < o.lift * 1.5) : !live && o.sea && waterAhead(14)) {
        s.air = s.sets = false; s.rolling = true; s.came = s.t; s.mine = -99; s.spot = null; s.held = 0; s.bump = clamp(-s.vy / 4, 0.2, 1); s.level = o.sea ? floor : undefined; if (o.sea) for (let i = 0; i < 26; i++) { const q = Math.random() < 0.5 ? -1 : 1; puff(player.x + fz * q, floor + 0.2, player.z - fx * q, fz * q * (3 + Math.random() * 4) + fx * s.v * 0.4, 2 + Math.random() * 3.5, -fx * q * (3 + Math.random() * 4) + fz * s.v * 0.4, { life: 1.1, from: 0.6, to: 2.8, colour: '#ffffff', a: 0.55, drop: 7 }); } else rideCam.jolt = 0.4;
      } else if (s.dry > 20) { comeDown(); s.v = Math.max(6, s.v - 34 * dt); } // (into the woods, or the sea: the picture closes meanwhile)
      player.y = Math.max(player.y, floor + over); s.vy = Math.max(0, s.vy);
    }
    s.alt = Math.max(0, player.y - floor); s.wet = false; const hangs = jet && s.v < 26; s.gear = lands || hangs || (s.can && s.v < o.lift * 1.6) || s.t - (s.off || 0) < 2.2;
    if (hangs && s.alt < 13 && Math.random() < dt * 34) { const q = Math.random() * Math.PI * 2, n = Math.sin(q), m = Math.cos(q), e = 1.6 + Math.random() * 1.6, u = 5 + Math.random() * 4; puff(player.x + n * e, floor + 0.2, player.z + m * e, n * u, 0.5 + Math.random(), m * u, { life: 1.3, from: 0.7, to: 3.4, colour: DUST[s.soft = footing(player.x, player.z)], a: 0.34 * (1 - s.alt / 15) }); } // (what holds it up blows the dust away under it)
    s.power = damp(s.power, live ? (hangs ? 0.75 : clamp(0.35 + 0.45 * s.v / o.fast + (c.fast ? 0.35 : 0) + clamp(s.vy / o.climb, -0.4, 1) * 0.25 - (down || c.slow ? 0.3 : 0), 0.12, 1)) : 0, 2.2, dt); s.fast = damp(s.fast || 0, live && o.fire && (c.fast || aim > s.v + 12) ? 1 : 0, 3, dt); s.idle = false;
    s.pitch = damp(s.pitch, -Math.atan2(s.vy, Math.max(12, s.v)) * 0.95 * smooth(8, 36, s.v) - 0.09 * (1 - smooth(o.slow, o.cruise * 0.8, s.v)), 3.2, dt); s.roll = damp(s.roll, s.steer * o.bank * smooth(4, 40, s.v), 3.4, dt);
    lay(s, dt, Math.max(o.white ? smooth(o.white, o.white * 1.6, s.alt) * smooth(0.5, 0.9, s.v / o.cruise) : 0, 0.8 * smooth(0.75, 1, Math.abs(s.steer)) * smooth(0.6, 0.95, s.v / o.cruise)));
    if (o.after) o.after(s, dt);
    const S = say('S', 'the stick down'), low = s.alt < 90 && s.v < o.lift * 2.2; s.good = s.can ? 1 : Math.max(0, (s.good || 0) - dt); s.note = // (`good`: for a second after the last look that found one, or the words would come and go)
      !s.air ? '' : !live ? (jet ? `No fuel: it comes down by itself, where it can. ${say('A and D choose', 'The stick chooses')} which way.` : s.can ? `No fuel. Hold ${S}, and it comes down here.` : `No fuel: it glides. Look for water, and hold ${S} to come down.`)
      : s.sets ? `It comes down by itself. ${say('W takes', 'The stick up takes')} it up again.` : lands ? `It comes down: keep holding ${S}.`
      : down && s.land ? (jet ? 'The sea is under you: it turns to the nearest land.' : s.pond ? `${s.pond} is too small to come down on: it turns to open water, ${whither(s.land)}.` : s.alt > 60 && seaAt(player.x, player.z) > 0.9 ? `From so high it needs more water before it: it goes lower, and on to where the sea is wide, ${whither(s.land)}.` : `It turns to the nearest open water, ${whither(s.land)}.`)
      : down && low && !s.can && (o.sea ? s.asked && !s.next : s.none) ? (o.sea ? 'It can only come down on open water, and there is none near.' : 'No level, open ground near to come down on. Fly on a little.')
      : down ? (s.can ? `Open water: it goes lower. Keep holding ${S}.` : `It slows down, and looks for ${o.sea ? 'open water' : 'level ground'}. Keep holding ${S}.`)
      : c.z < -0.1 ? (c.fast ? `Down, and fast. To land, hold ${S} alone.` : `${Math.round(s.alt / 10) * 10} m up. Keep holding ${S}: under 220 m it looks for ${o.sea ? 'open water' : 'level ground'}.`)
      : s.let > 0 && s.alt < 130 ? `It flies on, ${Math.max(1, Math.round(s.alt))} m up. Hold ${S} till it says that it comes down by itself.`
      : young || !slow ? '' : s.good ? (o.sea ? `Open water: hold ${S}, and it comes down.` : s.seen && Math.hypot(s.seen.x - player.x, s.seen.z - player.z) > 45 ? `Level ground ${whither(s.seen)}: hold ${S}, and it comes down there.` : `Level ground under you: hold ${S}, and it comes down.`)
      : s.next ? `${s.pond && o.sea ? `${s.pond} is too small to come down on. The nearest open water` : o.sea ? 'No open water here. The nearest' : 'No level ground here. The nearest'}: ${whither(s.next)}. Hold ${S}, and it goes there.` : s.pond && o.sea ? `${s.pond} is too small to come down on, and there is no open water near.` : '';
  };
}
const UP = say('W', 'Stick up'), FLY = say('W up, S down, A and D turn, Shift faster, Space slower. To land, hold S', 'Then the stick is your height and your turn. To land, hold the stick down'), LOW = ', till it comes down by itself.';
const ALOFT = say('You are in the air: hold S, and it comes down', 'You are in the air: hold the stick down, and it comes down');
const winged = (o, more) => machineKind(Object.assign({ flies: true, paces: true, closed: true, long: Math.max(...more.blocks.map(([, q, r]) => Math.abs(q) + r)), step: wings(o), stop() { trailsOff(); wakeOff(); }, start(s) { Object.assign(s, { rolling: false, can: false, spot: null, seen: null, next: null, land: null, jump: false, sets: false, lost: 0, came: -99, rowed: 0, held: 0, seek: 0, round: 0, none: 0, reach: 0, asked: 0, good: 0, dry: 0, gas: 0, look: 0, off: -9, gear: true, fast: 0, cone: 0, level: undefined, let: 0, pond: '', shut: null, looks: 0, coast: 0, shoreTo: null, mine: -99 }); steam = 0; } }, more));

winged({ lift: 27, slow: 32, cruise: 56, fast: 70, push: 5.2, climb: 9, sink: 9, turn: 0.55, bank: 0.62, clear: 17, high: 900, sea: true, white: 0 }, {
  id: 'seaplane', name: 'Seaplane', the: 'the seaplane', says: 'A flying boat with two engines. Every bay is its airfield, and its hull holds what an island gives.', home: 'water', verb: 'Board', off: 'Step ashore', blocks: [[0, 3, 0.7], [0, 1.4, 0.95], [0, -0.4, 0.9], [0, -2.4, 0.7], [0, -4.2, 0.6]], wings: [6.4, -0.7, 1.2], show: 900, hold: 24, out: 4.9,
  tank: 20, range: 80000, usual: 0.75, cruise: 56, top: 70, view: { dist: 15, up: 2.6, pitch: 0.2, lead: 22 }, sink: seaplane.sink, rims: seaplane.rims, seats: seaplane.seats, make: seaplane.make, move: seaplane.move, rest: { on: false }, keys: `${UP}: full power, till it lifts off the water. ${FLY} over water${LOW} ${say('On the water Space goes slowly', 'On the water, a little way up goes slowly')}.`,
  canLeave: (s) => { if (s.air) return ALOFT; if (Math.abs(s.v) > 3) return STOP; return shoreNear(s) ? true : say('No land within reach. Point it at the shore and hold Space', 'No land within reach. Point it at the shore, the stick a little way up'); },
});
const still = (s) => (s.air ? ALOFT : Math.abs(s.v) > 2.5 ? STOP : true);
winged({ lift: 46, slow: 52, cruise: 200, fast: 230, push: 19, climb: 48, sink: 42, turn: 0.42, bank: 1.0, clear: 42, high: 1500, r: 1.2, stand: [3.7, 0.7], fire: true, white: 420 }, {
  id: 'jet', name: 'Jet', the: 'the jet', says: 'Over a sea in the time it takes to boil an egg. It comes down wherever there is a level clearing, and rises from it again.', verb: 'Climb into', off: 'Climb out', blocks: [[0, 4.6, 0.6], [0, 3, 0.8], [0, 1.2, 1], [0, -0.6, 1.1], [0, -2.4, 0.9], [0, -4, 0.8]], show: 900, wide: 6, span: 4.4, wings: [4.1, -2.5, 0.6], strip: 85,
  tank: 30, range: 120000, usual: 0.78, cruise: 200, top: 230, base: 2.2, view: { dist: 17, up: 2.4, pitch: 0.17, lead: 30 }, seats: jet.seats, make: jet.make, move: jet.move, rest: { gear: true }, keys: `${UP}: full power along level ground, till it lifts. ${FLY} over level ground${LOW}`, canLeave: still,
});
winged({ lift: 58, slow: 66, cruise: 335, fast: 345, push: 23, climb: 70, sink: 60, turn: 0.32, bank: 0.95, clear: 75, high: 2600, r: 1.4, stand: [5.4, 2.4], fire: true, white: 380, thin: 300,
  after(s, dt) { // (the mist stands round it as it comes to the speed of sound and for a moment after; then you leave it behind, with your sound)
    const M = 333; if (s.v > M && !s.through) { s.through = true; s.past = 0; boom(); rideCam.jolt = 1; } if (s.v < M - 30) s.through = false;
    s.past = (s.past || 0) + dt; s.cone = Math.exp(-(((s.v - M) / 7) ** 2)) * smooth(200, 330, s.v) * (s.through ? 1 - smooth(1, 3.4, s.past) : 1);
  } }, {
  id: 'supersonic', name: 'Supersonic', the: 'the supersonic', says: 'Titanium and two great engines. High up, where the air is thin, it outruns its own sound: once round the world in a few minutes.', verb: 'Climb into', off: 'Climb out', blocks: [[0, 7.4, 0.5], [0, 5.4, 0.8], [0, 3, 0.9], [0, 0.6, 1], [0, -2, 1.2], [1.7, -4, 1.1], [-1.7, -4, 1.1], [0, -6, 1]], show: 1200, wide: 7, span: 4.6, wings: [4.3, -6.6, -3], strip: 110,
  tank: 40, range: 160000, usual: 0.82, cruise: 335, top: 345, base: 3.9, view: { dist: 26, up: 3.2, pitch: 0.16, lead: 48 }, seats: supersonic.seats, make: supersonic.make, move: supersonic.move, rest: { gear: true, cone: 0 }, keys: `${UP}: full power along level ground, till it lifts. ${FLY} over level ground${LOW} Over 300 m it goes faster than sound.`, canLeave: still,
});
