// The slow machines: the bicycle, the sailing boat, the balloon (docs/around-the-world.md, section 5). How each looks is in looks/; how you get on and off, and
// what they all share, in systems/ride.js; here is how each goes.
import { damp, clamp, smooth, lerp } from '../core/math.js';
import { obstacles } from '../core/state.js';
import { groundAt, walkable, brink, slopeAt, onDock } from '../core/shape.js';
import { latAt } from '../core/lie.js';
import { player } from '../characters/player.js';
import { pace } from '../systems/needs.js';
import { windAt } from '../systems/weatherfield.js';
import { paceBy, paddled, DEAD, CALM } from '../systems/course.js';
import { steer, letGo, sayOf } from '../systems/helm.js';
import { machineKind, machinesView, rollOn, wayAt, waterAt, topAt, shoreNear, landAhead, pushedOff, say } from '../systems/ride.js';
import { aloft } from '../world/aloft.js';
import { fenceAhead } from '../world/pathside.js';
import { footing } from './footing.js';
import { noneWith } from './words.js';
import { ribbon, puff } from './wake.js';
import { ring } from './sound.js';
import * as bicycle from './looks/bicycle.js';
import * as sailboat from './looks/sailboat.js';
import * as balloon from './looks/balloon.js';

const G = 9.8, sign = (v) => (v < 0 ? -1 : 1);

// ───────────── the bicycle ─────────────
// Quick on a trail, half as quick beside it; it coasts, so a hill you climbed is paid back on the way down; it leans into a bend, and the faster you go the wider the bend.
const TRAIL = 14, GRASS = 7, HARDER = 1.12, track = () => ribbon({ n: 90, gap: 0.7, life: 26, colour: '#5d4c3a' });
let mark = null;
/** Why it does not go on, or hardly, though you pedal: one line beside the dial. */
function heldBy(grade) {
  const fx = Math.sin(player.rot), fz = Math.cos(player.rot), back = say('S rolls back, A and D turn it.', 'Stick down rolls back, sideways turns it.');
  const it = machinesView().find((m) => { const dx = m.x - player.x, dz = m.z - player.z; return Math.hypot(dx, dz) < 2.6 && dx * fx + dz * fz > 0.4; }); if (it) return `Your ${it.name.toLowerCase()} stands in the way. ${back}`;
  if (fenceAhead(player.x, player.z, fx, fz, 1.6) !== null) return `A fence is in the way: go round its end. ${back}`;
  const wet = (d) => { const x = player.x + fx * d, z = player.z + fz * d; return waterAt(x, z) !== null || groundAt(x, z) <= brink(x, z) + 0.01; }; // (as low as that nobody walks: the brink of a lake, or of the sea)
  for (const d of [0.5, 1, 1.5]) if (!walkable(player.x + fx * d, player.z + fz * d)) return [0, 1, 2, 3].some((k) => wet(d + k)) ? `The water begins here. ${back}` : groundAt(player.x + fx * (d + 0.5), player.z + fz * (d + 0.5)) > player.y + 0.4 ? `Too steep to ride: ${say('S rolls back.', 'stick down rolls back.')} On foot you can climb it.` : `It is too steep here. ${back}`;
  return grade > 0.3 ? `Too steep to pedal. ${say('Ride up at a slant, or get off (E) and walk.', 'Ride up at a slant, or get off and walk.')}` : `Something stands in the way. ${back}`;
}
machineKind({
  id: 'bicycle', name: 'Bicycle', the: 'the bicycle', says: 'Oak and steel, with a cushion behind for a friend. Twice as fast as you run, on a trail.', verb: 'Ride', blocks: [[0, 0.42, 0.28], [0, 0.03, 0.34], [0, -0.35, 0.28]], show: 170,
  base: 0.51, lean: -0.15, cruise: TRAIL, top: 20, view: { dist: 5.8, up: 1.25, pitch: 0.25, lead: 5 }, seats: bicycle.seats, make: bicycle.make, move: bicycle.move, rest: { crank: 0.6, bar: 0.4, push: 0 },
  keys: say('W to pedal, Shift to stand on the pedals, S to brake and to roll back, A and D to steer. Space rings the bell.', 'Stick up to pedal, to its rim to stand on the pedals, down to brake and to roll back, sideways to steer.'),
  tap: { say: 'Ring the bell', secs: 0.15, icon: '<path d="M6.500 16v-5a5.500 5.500 0 0 1 11 0v5l1.500 2H5zM10 20.500a2 2 0 0 0 4 0M12 5.500V4"/>' },
  start(s) { Object.assign(s, { crank: 0.6, bar: 0, push: 0, way: wayAt(player.x, player.z), soft: footing(player.x, player.z), look: 0, rang: true, stood: 1, grade: 0, held: 0, since: 0, was: { x: player.x, z: player.z }, stuck: false, note: '' }); if (!mark) mark = track(); },
  step(s, c, dt) {
    // what it rolls on, looked at a few times a second
    s.since += dt; s.look -= dt; if (s.look <= 0) { s.look = 0.15; s.made = wayAt(player.x, player.z); s.soft = footing(player.x, player.z);
      const made = Math.hypot(player.x - s.was.x, player.z - s.was.z) / s.since; s.was.x = player.x; s.was.z = player.z; s.since = 0; // (the way it really made: against a parked machine the wheels would go round and it stays where it is)
      const hard = c.z > 0.1 && (made < 0.6 || (s.grade > 0.34 && made < 1.7)); s.stuck = hard && s.held > 0.4 && made < 0.4 * Math.abs(s.v); s.held = clamp(s.held + (hard ? 0.15 : -0.25), 0, 1.7); if (hard && s.held > 0.8) s.note = heldBy(s.grade); else if (!s.held) s.note = ''; // (the line stays a moment longer than what it speaks of)
    }
    s.way = damp(s.way, s.made, 4, dt);
    const L = 0.51, fx = Math.sin(player.rot), fz = Math.cos(player.rot), deck = onDock(player.x, player.z) ? groundAt(player.x, player.z) : null, under = (x, z) => (deck !== null && !walkable(x, z) ? deck : groundAt(x, z)), front = under(player.x + fx * L, player.z + fz * L), back = under(player.x - fx * L, player.z - fz * L), grade = s.grade = clamp((front - back) / (2 * L), -1, 1);
    const top = lerp(GRASS * (s.soft === 'sand' ? 0.55 : s.soft === 'snow' ? 0.65 : 1), TRAIL, s.way) * pace() * (c.fast ? HARDER : 1), press = Math.max(0, c.z);
    let a = press * (s.v < top ? 3.4 * (1 - 0.72 * s.v / top) + 0.4 : 0) - G * 0.55 * grade / Math.hypot(1, grade) - (0.1 + 0.35 * (1 - s.way)) * sign(s.v) * Math.min(1, Math.abs(s.v)) - 0.0032 * s.v * Math.abs(s.v);
    if (s.v > top * 1.05 && s.way < 0.4) a -= (s.v - top) * 0.5; // (off the trail the grass holds it)
    if (c.z < -0.1) a = s.v > 0.4 ? -8.5 : s.v > -1.1 ? -2.4 : 0; else if (!press && Math.abs(s.v) < 0.5 && Math.abs(grade) < 0.3) a = -s.v * 5; // (standing, your foot holds it)
    s.v = clamp(s.v + a * dt, -1.2, s.stuck ? 0.13 : 22);
    const bend = c.x * Math.min(2.1, 6.4 / Math.max(1, Math.abs(s.v))) * clamp(0.28 + Math.abs(s.v) / 1.4, 0, 1) * (s.v < -0.15 ? -1 : 1); // (at a stop you shuffle it round on your foot)
    s.steer = damp(s.steer, bend, 6, dt); player.rot -= s.steer * dt;
    s.bar = damp(s.bar, clamp(Math.atan(1.02 * s.steer / Math.max(1.6, Math.abs(s.v))) * 1.5 + (Math.abs(s.v) < 1.4 ? c.x * 0.5 : 0), -0.7, 0.7), 9, dt); s.stood = damp(s.stood, Math.abs(s.v) < 0.5 && !press ? 1 : 0, 6, dt); s.roll = damp(s.roll, clamp(Math.atan(s.v * s.steer / G), -0.62, 0.62) - 0.12 * s.stood, 8, dt); // (at a stop it leans on your foot)
    if (rollOn(s, dt, 0.32, true)) s.bump = 1;
    s.gone += s.v * dt; s.push = damp(s.push, press && s.v < top * 1.02 ? (c.fast ? 1 : 0.55) + clamp(grade * 3, 0, 0.45) : 0, 5, dt); s.crank += (press ? clamp(s.v / 0.31 * 0.42, 1.2, 9.5) : 0) * dt * (press ? 1 : 0); s.power = s.push;
    player.y = (front + back) / 2; s.pitch = damp(s.pitch, -Math.atan(grade), 14, dt); s.alt = 0; s.air = false;
    if (c.slow && !s.rang) ring(); s.rang = c.slow;
    // the line it presses into soft ground, a little dust behind
    const soft = s.soft === 'ground' ? 0 : s.soft === 'snow' ? 0.5 : 0.42; mark.tint = s.soft === 'snow' ? [0.36, 0.44, 0.56] : [0.42, 0.3, 0.2]; mark.lay(player.x - fx * L, back + 0.03, player.z - fz * L, 0.035, soft, fz, -fx);
    if (s.soft !== 'ground' && s.v > 5 && Math.random() < dt * 9) puff(player.x - fx * 0.6, back + 0.08, player.z - fz * 0.6, -fx * 0.8, 0.5, -fz * 0.8, { life: 0.9, from: 0.2, to: 0.9, colour: s.soft === 'snow' ? '#ffffff' : '#d9c08d', a: 0.35 });
  },
  stop() { if (mark) mark.lay(0, 0, 0, 0, 0, 0, 0); },
});

// ───────────── the sailing boat ─────────────
// It goes by the wind there is (systems/weatherfield.js): not into it, well across it, a little less before it (how fast: systems/course.js). The sail sets itself; you steer, hoist and lower it, or have the
// course held to the mark on your map (systems/helm.js). A calm, or the wind in your face, and you paddle.
const wind = { x: 0, z: 0, speed: 0 }, byNight = { x: 0, z: 0, speed: 0 };
let foam = null, arms = null;
/** The wake: foam behind, two lines spreading from the bow. `w` how wide the hull is. */
export function wake(s, dt, { stern = 2.6, w = 0.75, full = 8, y = player.y }) {
  if (!foam) { foam = ribbon({ n: 90, gap: 0.8, life: 7, grow: 0.3, soft: true, rough: 0.75 }); arms = [1, -1].map(() => ribbon({ n: 90, gap: 0.8, life: 6, grow: 0.16, soft: true, rough: 0.9 })); }
  const fx = Math.sin(player.rot), fz = Math.cos(player.rot), k = clamp(Math.abs(s.v) / full, 0, 1); foam.lay(player.x - fx * stern, y + 0.05, player.z - fz * stern, w * (0.5 + 0.5 * k), 0.75 * smooth(0.12, 0.9, k), fz, -fx);
  arms.forEach((R, i) => { const q = i ? -1 : 1; R.lay(player.x + fz * q * w * 1.35 - fx * stern * 0.4, y + 0.045, player.z - fx * q * w * 1.35 - fz * stern * 0.4, 0.22, 0.55 * smooth(0.2, 1, k), fz, -fx); for (const p of R.pts) { p.x += p.cx * q * 0.75 * dt * (1 - p.t / R.life); p.z += p.cz * q * 0.75 * dt * (1 - p.t / R.life); } });
}
export function wakeOff() { if (foam) for (const R of [foam, ...arms]) R.lay(0, 0, 0, 0, 0, 0, 0); }
/** The waves lift it: up and down, bow and stern, side to side; higher with the wind. */
export const swell = (t, w) => { const h = 0.02 + 0.011 * w; return { y: h * (Math.sin(t * 1.15) + 0.5 * Math.sin(t * 1.9 + 1)), pitch: h * 0.42 * Math.sin(t * 1.33 + 0.6), roll: h * 0.5 * Math.sin(t * 0.87 + 2) }; };
/** Something stands in the water where its end (x, z) is going, nearer than it was at (px, pz): another ship, a rock. (Your boat sailed through the ships that lie at anchor.) */
const runsInto = (x, z, px, pz) => obstacles.some((o) => { const d = Math.hypot(o.x - x, o.z - z); return d < o.r + 0.8 && d < Math.hypot(o.x - px, o.z - pz); });
/** Move over the water by `v` metres a second; stops at the shore. True if it is held. `ahead`, `astern`: how far its ends are. */
export function floatOn(s, dt, ahead, astern) {
  pushedOff(s, dt);
  const fx = Math.sin(player.rot), fz = Math.cos(player.rot), d = s.v * dt, e = s.v >= 0 ? ahead : -astern, x = player.x + fx * d, z = player.z + fz * d, lv = waterAt(x, z, 5);
  if (d && (lv === null || waterAt(x + fx * e, z + fz * e, 4) === null || runsInto(x + fx * e, z + fz * e, player.x + fx * e, player.z + fz * e))) { const hard = Math.abs(s.v) > 2.5; s.v *= -0.12; return hard ? 2 : 1; }
  player.x = x; player.z = z; if (lv !== null) s.level = s.level === undefined ? lv : damp(s.level, lv, 3, dt); return 0;
}
machineKind({
  id: 'sailboat', name: 'Sailing boat', the: 'the sailing boat', says: 'Six metres of oak with a hold under the foredeck. The wind takes you to the other shores.', home: 'water', verb: 'Board', off: 'Step ashore', blocks: [[0, 1.6, 0.8], [0, 0.2, 1], [0, -1.5, 0.95]], show: 700, hold: 24, helm: true,
  cruise: 8, top: 13, wind: true, view: { dist: 11, up: 2.2, pitch: 0.24, lead: 9 }, sink: sailboat.sink, rims: sailboat.rims, seats: sailboat.seats, make: sailboat.make, move: sailboat.move, alive: false, rest: { sail: 0, boom: 0.06, side: 1, wind: 0.8, luff: 0 },
  keys: `${say('W hoists the sail, S lowers it, A and D steer', 'Stick up hoists the sail, down lowers it, sideways steers')}. Across the wind it goes best, into the wind not at all. ${say('R holds the course to a mark on your map', 'It can hold the course to a mark on your map')}.`,
  start(s) { Object.assign(s, { sail: 0, boom: 0.05, side: 1, swing: 0.05, luff: 0, wind: 0, look: 0, blows: { x: 0, z: 1, speed: 5 }, level: undefined, dip: 0, note: '', told: 0 }); s.up = 0; letGo(); },
  step(s, c, dt) {
    s.look -= dt; if (s.look <= 0) { s.look = 0.25; windAt(player.x, player.z, wind); } const W = s.blows, k = 1 - Math.exp(-dt * 0.8); W.x += (wind.x - W.x) * k; W.z += (wind.z - W.z) * k; W.speed = Math.hypot(W.x, W.z); c = steer(s, c, dt); // (what you press, or what the helmsman does)
    const fx = Math.sin(player.rot), fz = Math.cos(player.rot), along = W.x * fx + W.z * fz, across = W.x * fz - W.z * fx, to = Math.atan2(across, along), off = Math.PI - Math.abs(to);
    // the sail goes up and down, and out as far as the wind wants it
    if (c.z > 0.1 && !c.row) s.up = 1; else if (c.z < -0.1) s.up = 0; s.sail = clamp(s.sail + (s.up ? 0.55 : -0.8) * dt, 0, 1);
    const full = smooth(0.2, 1, s.sail); s.luff = damp(s.luff, full * smooth(DEAD + 0.12, DEAD - 0.1, off), 4, dt);
    const out = off < DEAD ? 0.12 : clamp((off - 0.4) * 0.52, 0.12, 1.32); s.swing = damp(s.swing, (Math.abs(across) < W.speed * 0.06 ? sign(s.swing) : sign(across)) * (s.sail < 0.2 ? 0.05 : out), 2.6, dt); s.side = sign(s.swing); s.boom = Math.abs(s.swing); s.wind = to;
    // how fast: soon under way, slower to lose it; where the wind does little, W is the paddle as well
    const go = paceBy(W, player.rot) * full, row = c.row || (c.z > 0.1 && s.sail > 0.99 * s.up) ? paddled(go) : c.z < -0.1 && s.sail < 0.05 ? -0.9 : 0, want = go + row; s.paddle = damp(s.paddle || 0, Math.abs(row) > 0.35 ? 1 : 0, 3, dt);
    s.v += (want - s.v) * (1 - Math.exp(-dt * (want > s.v ? 0.42 : 0.2 + 0.05 * Math.abs(s.v)))); s.power = 0;
    s.steer = damp(s.steer, c.x, 3.5, dt); player.rot -= s.steer * (0.24 + 0.05 * Math.abs(s.v)) * clamp(0.55 + Math.abs(s.v) / 3, 0, 1) * sign(s.v + 0.01) * dt;
    const held = floatOn(s, dt, 3, 2.6); if (held === 2) s.bump = 1; s.wet = true; s.air = false; s.alt = 0;
    // it lies over from the wind, digs in its bow when a gust takes it, and rides the waves
    const force = full * (off > DEAD ? 1 : 0.2) * clamp(W.speed / 9, 0, 1.4) * Math.abs(across) / Math.max(1, W.speed), sea = swell(s.t, W.speed);
    s.heel = damp(s.heel || 0, -sign(across) * 0.36 * force, 1.6, dt); s.roll = s.heel + sea.roll - s.steer * 0.03 * Math.min(1, s.v / 4); s.pitch = damp(s.pitch, sea.pitch - 0.02 * clamp(s.v / 8, 0, 1), 5, dt);
    player.y = (s.level || 0) + sea.y - sailboat.sink; s.vy = 0; if ((s.told -= dt) <= 0) { s.told = 0.25; s.note = sayOf(s); }
    wake(s, dt, { y: s.level || 0 }); if (s.v > 5.5 && Math.random() < dt * 14) { const q = Math.random() < 0.5 ? 1 : -1; puff(player.x + fx * 2.7 + fz * q * 0.35, player.y + 0.25, player.z + fz * 2.7 - fx * q * 0.35, fz * q * 1.6 + fx * 2, 1.3 + Math.random(), -fx * q * 1.6 + fz * 2, { life: 0.6, from: 0.25, to: 0.8, colour: '#ffffff', a: 0.55, drop: 6 }); }
  },
  /** How fast it goes on by itself, the tiller held straight, by the wind at a place and an hour (m/s): the night under sail, features/sleep.js. */
  onBy: (x, z, rot, t) => paceBy(windAt(x, z, byNight, t), rot),
  canLeave: (s) => (Math.abs(s.v) > 3.2 ? say('Lower the sail first (S)', 'Lower the sail first') : shoreNear(s) ? true : 'No land within reach'), becalmed: (s) => s.v < 1.2 || s.blows.speed < CALM, stop() { letGo(); wakeOff(); },
});

// ───────────── the balloon ─────────────
// It goes where the wind goes, and the wind is another one higher up: stronger, and turned (to the right of the wind below, north of the equator; to the left, south of it). So you steer by going up and down.
const SKY = 900, LIFTS = 3.6, SINKS = 4.2;
/** The wind at `alt` metres over the ground. */
export function windUp(x, z, alt, out) {
  windAt(x, z, out); const more = lerp(0.5, 2.3, smooth(0, 480, alt)), turn = -sign(latAt(x, z)) * 1.05 * smooth(25, 620, alt), c = Math.cos(turn), n = Math.sin(turn), wx = out.x, wz = out.z; // (a turn to the right is toward smaller headings: core/fold.js)
  out.x = (wx * c + wz * n) * more; out.z = (wz * c - wx * n) * more; out.speed = Math.hypot(out.x, out.z); return out;
}
const up = { x: 0, z: 0, speed: 0 };
machineKind({
  id: 'balloon', name: 'Balloon', the: 'the balloon', says: 'Twenty lengths of cloth, a basket and a fire. It goes where the wind goes; you choose the height, and each height has its own wind.', verb: 'Climb into', off: 'Climb out', blocks: [[0, 0, 1]], show: 1500, flies: true,
  tank: 24, burns: { coal: 4, wood: 1 }, burnt: 'coal', range: 30000, cruise: 12, top: 26, wind: true, view: { dist: 17, up: 3.4, pitch: 0.12, lead: 0 }, seats: balloon.seats, make: balloon.make, move: balloon.move, wall: balloon.wall, rest: { burn: 0, blow: [0, 0], tied: true }, wide: 7, free: true,
  keys: say('W burns: you rise. S', 'Stick up burns: you rise. Down') + ' lets the hot air out: you sink. Higher up the wind is stronger, and blows another way. It burns coal or wood.',
  start(s) { Object.assign(s, { burn: 0, blow: [0, 0], tied: true, look: 0, blows: { x: 0, z: 1, speed: 3 }, vx: 0, vz: 0, beat: 0 }); },
  step(s, c, dt) {
    const high = aloft(), ground = Math.max(high ? 0 : groundAt(player.x, player.z), topAt(player.x, player.z)), wet = !high && waterAt(player.x, player.z) !== null; s.alt = Math.max(0, player.y - ground);
    s.look -= dt; if (s.look <= 0) { s.look = 0.3; windUp(player.x, player.z, s.alt, up); } const k = 1 - Math.exp(-dt * 0.7); s.blows.x += (up.x - s.blows.x) * k; s.blows.z += (up.z - s.blows.z) * k; s.blows.speed = Math.hypot(s.blows.x, s.blows.z);
    const hot = s.fuel > 0, sits = s.alt < 0.06; let want = c.z > 0.1 && hot ? LIFTS * c.z : c.z < -0.1 ? SINKS * c.z : hot ? 0 : -1.3;
    // it does not fly into a hillside: it is warmed in time; the last metres down are gentle; the air is thin at the top
    if (hot && !sits) { const top = landAhead(s, 14) + 9; if (player.y < top && c.z > -0.1) want = Math.max(want, clamp((top - player.y) * 0.5, 0, LIFTS * 1.25)); }
    if (want < 0) want = Math.max(want, -0.5 - s.alt * 0.28); want = Math.min(want, (SKY - s.alt) * 0.12);
    s.vy = sits && want <= 0 ? 0 : damp(s.vy, want, 0.9, dt); player.y = Math.max(ground, player.y + s.vy * dt); if (player.y <= ground + 0.02 && s.vy < 0) { if (s.vy < -0.7) s.bump = 1; s.vy = 0; }
    if (!wet && ((sits && s.vy <= 0) || (!hot && s.alt < 0.8))) { s.vx *= Math.exp(-dt * 4); s.vz *= Math.exp(-dt * 4); } else { const g = 1 - Math.exp(-dt * (sits ? 0.25 : 0.5)), f = sits ? 0.12 : smooth(0, 14, s.alt) * 0.6 + 0.4; s.vx += (s.blows.x * f - s.vx) * g; s.vz += (s.blows.z * f - s.vz) * g; }
    player.x += s.vx * dt; player.z += s.vz * dt; s.v = Math.hypot(s.vx, s.vz); s.air = !sits || s.vy > 0; s.wet = wet && sits; s.tied = sits && !wet && s.vy <= 0;
    if (c.x) player.rot -= c.x * 0.5 * dt; // (you turn the basket about, to look round)
    // the flame: a long roar as you rise, a short one now and then to keep the height
    s.beat -= dt; if (s.beat < 0) s.beat = 3.4; const now = want > 0.3 ? 1 : hot && !sits && want > -0.2 && s.beat < 0.8 ? 0.7 : 0; s.burn = damp(s.burn, now, 12, dt); s.power = want > 0.3 ? 1 : hot && !sits && want > -0.2 ? 0.22 : 0; s.idle = sits;
    const fx = Math.sin(player.rot), fz = Math.cos(player.rot), dx = s.blows.x - s.vx, dz = s.blows.z - s.vz; s.blow = [clamp((dx * fz - dz * fx) * 0.35, -2, 2), clamp((dx * fx + dz * fz) * 0.35, -2, 2)]; s.pitch = s.blow[1] * 0.02; s.roll = -s.blow[0] * 0.02;
    s.note = hot ? '' : s.air ? 'The fire is out: it comes down by itself.' : s.wet ? 'It floats. The wind takes it to land.' : noneWith(s) ? `No fire, and ${noneWith(s)}` : say('No fuel: F puts in coal or wood.', 'No fuel: put in coal or wood.'); if (s.tied) s.pitch = s.roll = 0;
  },
  canLeave: (s) => (s.air && (s.fuel > 0 || s.alt > 0.8) ? say('You are in the air: S lets you down', 'You are in the air') : s.wet ? 'It floats on the water' : s.fuel > 0 && (!walkable(player.x, player.z) || slopeAt(player.x, player.z) > 0.9) ? 'It is too steep here' : true), // (with its fire out it goes nowhere else: then you climb down to where you can stand)
});
