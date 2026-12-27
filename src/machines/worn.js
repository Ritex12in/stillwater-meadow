// What you wear: skates, and the thruster board (docs/around-the-world.md, section 5). You have them with you always and put them on where they go: skates on a trail and on
// ice, the board anywhere you could stand. How you stand, push, lean and jump on them is skater.js, the same rider as on a journey (features/journey.js); here is how they
// go when you steer them yourself. Your friend, if you walk together, skates beside you on wheels of her own.
import { damp, clamp, lerp, smooth } from '../core/math.js';
import { groundAt, walkable, crossingAt } from '../core/shape.js';
import { player } from '../characters/player.js';
import { friend } from '../features/friend.js';
import { pace } from '../systems/needs.js';
import { rideCam } from '../systems/camera.js';
import { machineKind, rollOn, wayAt, getOff, say } from '../systems/ride.js';
import { footing } from './footing.js';
import { fenceAhead } from '../world/pathside.js';
import { J, G, STAIRS, STAIR_V, gradeAt, fresh, clocks, hopStairs, stand, trick, faces, gear, gearBeside, poseBeside, putAway, showBoard } from './skater.js';

// (how fast skates go over what is under you; and the board, over anything)
const ON = 12, OFF = { ground: 5.5, sand: 2.4, snow: 2.9, ice: ON }, JET = 20;

/** Set off, or stand. */
function start(s, kind) {
  fresh(kind, 1 + Math.floor(Math.random() * 1e6)); J.free = true; J.base = J.heading = s.head; J.push = 0; if (kind === 'board') showBoard(true);
  Object.assign(s, { look: 0, soft: footing(player.x, player.z), made: wayAt(player.x, player.z) }); s.way = s.made; takeFriend();
}
function step(s, c, dt) {
  const jet = J.gear === 'board'; clocks(dt); J.base = s.head;
  s.look -= dt; if (s.look <= 0) { s.look = 0.15; s.made = wayAt(player.x, player.z); s.soft = footing(player.x, player.z); J.surface = s.soft === 'ice' ? 'ground' : s.soft; } s.way = damp(s.way, s.soft === 'ice' ? 1 : s.made, 4, dt);
  // the forces: your push (or the jet), the slope, what the ground holds back, the air
  const press = s.leaving ? 0 : Math.max(0, c.z), grade = gradeAt(J.s - 0.7, 2), hill = grade / Math.hypot(1, grade), stop = s.leaving || c.z < -0.1, tired = jet ? 1 : pace();
  const top = jet ? JET * (c.fast ? 1.2 : 1) : lerp(OFF[s.soft], ON, s.way) * tired * (c.fast ? 1.15 : 1);
  let a = press && s.v < top ? press * (jet ? 6 * (1 - 0.8 * s.v / top) + 0.4 : 3.6 * (1 - 0.72 * s.v / top) + 0.4) : 0;
  a -= G * (jet ? 0.45 : 0.75) * hill + (jet ? 0.25 : 0.12 + 0.6 * (1 - s.way)) * Math.min(1, s.v) + (jet ? 0.0016 : 0.0034) * s.v * s.v; if (!jet && s.way < 0.4 && s.v > top * 1.05) a -= (s.v - top) * 0.9;
  if (stop) a = -9; else if (!press && s.v < 0.7 && Math.abs(grade) < 0.35) a = -s.v * 6;
  s.v = clamp(s.v + a * dt, 0, jet ? 27 : 21); if (press && hill > 0.05) s.v = Math.max(s.v, (jet ? 5 : 1.5) * press); // (up a steep slope: step by step, toes turned out)
  // steering: on the spot as you stand, wider the faster you go
  const bend = c.x * Math.min(2.7, (jet ? 11 : 9) / Math.max(1, s.v)); s.steer = damp(s.steer, bend, 7, dt); s.head -= s.steer * dt; J.base = s.head; J.turn = s.v > 1 ? -s.steer : 0; J.lat = Math.abs(s.steer) * s.v;
  if (J.hop || (!J.trick && s.way > 0.5 && Math.abs(gradeAt(J.s - 1, 4)) > STAIRS && J.surface === 'ground')) { s.v = Math.min(s.v, STAIR_V); if (!J.hop && !J.swap && !J.trick && s.v > 1.8 && crossingAt(player.x, player.z) === null) hopStairs(); }
  // a fence across your way: over it, high enough for its upper rail by the time you come to it
  if (s.v > 0.8 && !J.hop && !(J.trick && J.trick.h) && fenceAhead(player.x, player.z, Math.sin(s.head), Math.cos(s.head), Math.max(2.2, s.v) * 0.34 + 0.3) !== null) { s.v = Math.max(s.v, 2.2); J.moment = null; J.trick = { kind: 'jump', t: 0, dur: 0.76, h: 1.3 }; }
  player.rot = s.head; const v0 = s.v, x0 = player.x, z0 = player.z;
  if (rollOn(s, dt, 0.3, false, true) && v0 > 3) { s.bump = clamp(v0 / 16, 0.2, 0.8); rideCam.jolt = Math.max(rideCam.jolt, clamp(v0 / 30, 0, 0.5)); if (v0 > 7) J.moment = { kind: 'wobble', t: 0, dur: 0.9, stop: false, dir: null }; }
  s.v = Math.max(0, s.v); const went = Math.hypot(player.x - x0, player.z - z0); J.s += went; J.v = s.v; s.gone += went;
  // over a crest you leave the ground; and a leap has its end
  if (!J.trick && !J.hop && s.v > 9.5 && gradeAt(J.s - 2, 4) > 0.02 && gradeAt(J.s + 3, 5) < -0.08) trick(jet ? (Math.random() < 0.5 ? 'boost360' : 'boostgrab') : Math.random() < 0.5 ? 'grab' : 'jump');
  if (J.trick) { J.trick.t += dt; if (J.trick.t >= J.trick.dur) { if (J.trick.h > 0.6) { J.land = 0.3; s.bump = jet ? 0.25 : 0.35; } J.trick = null; } }
  if (J.hop) { J.hop.t += dt; if (J.hop.t >= J.hop.dur) { J.land = 0.22; J.hop = null; } }
  if (J.moment) { J.moment.t += dt; if (J.moment.t >= J.moment.dur) J.moment = null; }
  J.manual = jet && J.boardK > 0.95 && !J.trick && !J.hop && crossingAt(player.x, player.z) !== null;
  // how you look at it
  const boost = J.trick && J.trick.boost ? Math.sin(Math.PI * clamp(J.trick.t / J.trick.dur, 0, 1)) : 0, going = smooth(0.2, 1.5, s.v);
  J.push = damp(J.push, !jet && press && s.v < top && !J.hop ? 1 : 0.3 * going, 3, dt); J.tuck = damp(J.tuck, grade < -0.05 && s.v > (jet ? 18 : 13) && !J.hop ? 1 : 0, 3, dt); J.phase += dt * (2.2 + s.v * 0.08) * J.push;
  J.thrust = damp(J.thrust, jet ? Math.max(boost * 1.8, press ? (c.fast ? 1.35 : 1) : 0.2) : 0, 6, dt); J.hover = damp(J.hover, jet && (J.surface !== 'ground' || s.way < 0.5) ? 1 : 0, 3, dt); s.power = J.thrust; s.air = !!(J.trick && J.trick.h) || !!J.hop;
  stand(dt); faces(grade); gear(dt); beside(dt);
  if (s.leaving && s.v < 2.2 && !s.air) getOff(true);
}

// ── your friend, beside you ──
let mate = null; const P = { x: 0, y: 0, z: 0, side: 1 };
function takeFriend() { const f = friend; mate = null; if (!f || !f.st.together || Math.hypot(f.st.x - player.x, f.st.z - player.z) > 14) return; mate = f; f.st.dancing = true; Object.assign(P, { x: f.st.x, z: f.st.z, y: groundAt(f.st.x, f.st.z), side: 1 }); }
/** A step to your left and a little behind; to your right, or straight behind you, where there is no room. */
function beside(dt) {
  if (!mate) return; const fx = Math.sin(J.base), fz = Math.cos(J.base), spot = (q, b) => [player.x + fz * q - fx * b, player.z - fx * q - fz * b], ok = (q) => walkable(...spot(q, 0.7));
  if (!ok(1.25 * P.side)) P.side = ok(-1.25 * P.side) ? -P.side : P.side; const [x, z] = ok(1.25 * P.side) ? spot(1.25 * P.side, 0.7) : spot(0, 1.7), k = 1 - Math.exp(-dt * 9);
  P.x += (x - P.x) * k + fx * J.v * dt * (1 - k); P.z += (z - P.z) * k + fz * J.v * dt * (1 - k); P.y = groundAt(P.x, P.z);
}
/** Once you are where you will be this frame: she too (called after your own pose, machines/index.js). */
export function friendBeside(dt) {
  if (!mate || !J.free) return; const f = mate, k = f.k, up = player.y - groundAt(player.x, player.z); f.st.dancing = true;
  Object.assign(f.st, { x: P.x, z: P.z, y: P.y, rot: player.rot, move: 0, sitAmt: 0, idleT: 0 }); mated(k, f.st, dt); k.root.rotation.order = 'YXZ'; k.root.rotation.x = k.root.rotation.z = 0; k.root.position.set(P.x, P.y + up, P.z); k.root.rotation.y = player.rot; k.root.visible = true; k.root.updateMatrixWorld(true);
  gearBeside(k, P, dt); poseBeside(k); k.root.updateMatrixWorld(true);
}
let mated = () => {};
/** The plain standing pose that hers is laid over (machines/index.js: characters/kidpose.js). */
export const matePoseIs = (fn) => { mated = fn; };
function stop() { J.free = false; putAway(); if (!mate) return; const f = mate; mate = null; putAway(f.k); f.st.dancing = false; f.st.x = P.x; f.st.z = P.z; f.st.y = P.y; }

const worn = (o) => machineKind(Object.assign({ home: 'worn', own: true, blocks: [], seats: [], off: 'Take them off', canLeave: () => (J.trick && J.trick.h ? 'Land first' : true), step, stop }, o));
worn({
  id: 'skates', name: 'Skates', the: 'the skates', says: 'Four wheels under each foot, twice as fast as you run. You have them with you wherever you go: on any trail, on the path round a lake and on ice you are asked whether to put them on.', cruise: ON, top: 18, nodial: true, view: { dist: 5.4, up: 1.2, pitch: 0.24, lead: 4 }, start: (s) => start(s, 'skates'),
  fits: (x, z) => wayAt(x, z) > 0.5 || footing(x, z) === 'ice', keys: `${say('W to push, Shift to push hard, S to brake, A and D to lean into a bend. Space jumps, R spins', 'Stick up to push, to its rim to push hard, down to brake, sideways to lean into a bend')}. They like trails, and ice.`,
  made: `The skates are with you now: walk a trail and ${say('press E to put them on', 'tap “Put on the skates”')}. The map offers you a journey on them.`,
});
worn({
  id: 'board', name: 'Thruster board', the: 'the board', says: 'A small engine under a wide deck. It carries you over grass, sand, snow and up steep hills, and never asks for fuel.', verb: 'Step onto', off: 'Step off', engine: true, cruise: JET, top: 26, view: { dist: 6.2, up: 1.3, pitch: 0.24, lead: 6 }, start: (s) => start(s, 'board'),
  keys: say('W for the jet, Shift for more of it, S to brake, A and D to lean into a bend. Space jumps, R flips or spins.', 'Stick up for the jet, to its rim for more of it, down to brake, sideways to lean into a bend.'), made: `The board is with you now: ${say('press E as you walk to step onto it', 'tap “Step onto the board” as you walk')}. The map offers you a journey on it.`,
});
