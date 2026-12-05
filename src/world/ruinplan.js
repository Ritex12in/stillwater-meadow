// The blueprint of a building as it stood, before it fell (docs/ruins.md, step 2): plain data, no drawing, so it can be
// made and checked anywhere. A plan is its walls as runs, all on one course height so they bond: a straight run from
// (x0, z0) to (x1, z1) along its centre line, its outer face to the left of that way, along (dz, -dx); or a round one
// (kind 'arc') about (cx, cz) at radius r from angle a0 to a1, its outer face outward. Heights are in courses. A run's
// ends: 'bond' (a corner, quoined, the two walls taking turns through it: `parity` says on which courses this one does),
// 'butt' (it stops against another wall) or 'wrap' (a round tower closed on itself). An opening: { u0, u1 } metres along
// the run, { c0, c1 } its sill's course and the first course of its head, `head` 'flat' (a lintel), 'round' or
// 'pointed' (an arch), `kind` 'door', 'window', 'slit' or 'arch', and maybe a mullion or a hood mould.
//
// A type is a main block and parts chosen and placed by the number (the owner, 2026-12-05: buildings of a type should
// differ before they fall): a tower house may have a stair turret, a lower wing, a walled yard; a chapel a chancel or an
// apse, a porch, a bell gable, buttresses. Styles are picked apart from the type. Everything stays within 7.5 m of the
// middle, inside the trails' ring (core/shape.js ringOf, 8.5 m).
import { mulberry32 } from '../core/math.js';

export const REACH = 7.5;

/** Building styles, picked apart from the type. */
function styleFor(R) {
  const masonry = ['rubble', 'coursed', 'ashlar'][Math.floor(R() * 3)];
  return {
    masonry,
    courseH: masonry === 'ashlar' ? 0.45 + R() * 0.15 : masonry === 'coursed' ? 0.38 + R() * 0.14 : 0.3 + R() * 0.12,
    stoneLen: masonry === 'ashlar' ? [0.8, 1.4] : masonry === 'coursed' ? [0.5, 1.2] : [0.35, 0.9], // (a face stone's length)
    arch: R() < 0.55 ? 'round' : 'pointed',
    face: 0.36 + R() * 0.1, // (how deep a face stone goes into the wall; the rubble core between)
    heavy: R() < 0.5, // (thick walls or thin)
    framed: R() < 0.5, // (windows with hood moulds and mullions, or plain)
    buttress: R() < 0.55,
    band: R() < 0.35 ? -1 : 0, // (a string course of dressed stone round the building: its course, set by the type)
  };
}

/** Four runs round a rectangle (centre lines from x0 to x1, z0 to z1), corners bonded; returns them south, east, north, west. */
function rect(x0, z0, x1, z1, t, courses, id) {
  const cs = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  return cs.map(([ax, az], i) => { const [bx, bz] = cs[(i + 1) % 4]; return line(id + i, ax, az, bx, bz, t, courses, i % 2, ['bond', 'bond']); });
}
function line(id, x0, z0, x1, z1, t, courses, parity, ends) { return { id, kind: 'line', x0, z0, x1, z1, len: Math.hypot(x1 - x0, z1 - z0), t, courses, parity, ends, openings: [], buttresses: [] }; }
function arc(id, cx, cz, r, a0, a1, t, courses, ends) { return { id, kind: 'arc', cx, cz, r, a0, a1, len: (a1 - a0) * r, t, courses, parity: 0, ends, openings: [], buttresses: [] }; }
/** A gable on a run: the wall rising from `body` courses to a point over its middle, at `slope`. */
function gable(run, body, slope, ch) {
  const mid = run.len / 2, half = run.len / 2 + run.t / 2, k = Math.tan(slope) / ch;
  run.gable = { mid, half, body, slope }; run.courses = body;
  run.top = (u) => body + Math.max(0, half - Math.abs(u - mid)) * k;
  return run;
}

let CH = 0.4; // (the course height of the plan being made: planFor sets it)
const RISE = (head, r) => (head === 'flat' ? 0 : head === 'pointed' ? 1.414 * r : r);
/** The first course clear above an opening's head: over its lintel, or its arch's wedge stones and hood. */
const headTop = (o) => o.c1 + (o.head === 'flat' ? 1 : Math.ceil((RISE(o.head, (o.u1 - o.u0) / 2) + 0.45 + (o.hood ? 0.16 : 0)) / CH));
/** Lowers an opening's head until a course of wall stands over it; false if it cannot. */
function fit(r, o) {
  const top = r.top ? Math.min(r.top(o.u0), r.top(o.u1)) : r.courses;
  while (headTop(o) + 1 > top && o.c1 - o.c0 > 2) o.c1--;
  return headTop(o) + 1 <= top;
}

/**
 * An opening of width w on run r from course c0, c courses high, at `at` (0..1 along what is free) or anywhere it fits:
 * clear of the corners, the buttresses and the other openings. Returns it, or null.
 */
function place(R, r, w, c0, c, head, kind, extra = {}, at = null) {
  const lo = (r.ends[0] === 'butt' ? 0.4 : r.t / 2 + 1.0), hi = r.len - (r.ends[1] === 'butt' ? 0.4 : r.t / 2 + 1.0) - w;
  for (let k = 0; k < 10 && hi > lo; k++) {
    const u0 = lo + (at !== null && k === 0 ? at : R()) * (hi - lo), o = { u0, u1: u0 + w, c0, c1: c0 + c, head, kind, ...extra };
    if (!fit(r, o)) return null;
    if (r.openings.some((q) => q.u0 < o.u1 + 1.0 && o.u0 < q.u1 + 1.0 && q.c0 < headTop(o) + 2 && o.c0 < headTop(q) + 2)) continue;
    if (r.buttresses.some((b) => Math.abs(b.u - (u0 + w / 2)) < b.w / 2 + w / 2 + 0.3)) continue;
    r.openings.push(o); return o;
  }
  return null;
}
/** How far the plan reaches from the middle (its walls' outer faces). */
function reachOf(runs) {
  let m = 0;
  for (const r of runs) {
    if (r.kind === 'arc') m = Math.max(m, Math.hypot(r.cx, r.cz) + r.r + r.t / 2);
    else for (const [x, z] of [[r.x0, r.z0], [r.x1, r.z1]]) m = Math.max(m, Math.hypot(Math.abs(x) + r.t / 2, Math.abs(z) + r.t / 2));
    if (r.kind === 'line') for (const b of r.buttresses) { // (a buttress's outer corners)
      const dx = (r.x1 - r.x0) / r.len, dz = (r.z1 - r.z0) / r.len, n = r.t / 2 + b.proj;
      for (const u of [b.u - b.w / 2, b.u + b.w / 2]) m = Math.max(m, Math.hypot(r.x0 + dx * u + dz * n, r.z0 + dz * u - dx * n));
    }
  }
  return m;
}

/** A tower house: a tall tower, a door at its foot, slits low down, windows above, a parapet; maybe a stair turret at a
 * corner, a lower wing against one side, a walled yard before it. */
function towerHouse(R, S, k) {
  const ch = S.courseH, t = S.heavy ? 1.3 + R() * 0.3 : 1.0 + R() * 0.2, storeys = 3 + Math.floor(R() * 2), storeyC = Math.round(3.1 / ch), body = storeys * storeyC;
  const parts = { turret: R() < 0.5, wing: R() < 0.45, yard: R() < 0.35 };
  if (parts.wing && parts.yard) parts[R() < 0.5 ? 'wing' : 'yard'] = false;
  const W = (5.8 + R() * 1.8) * k, D = (5 + R() * 1.4) * k;
  // (the tower set off the middle so the whole, with its wing or yard, is centred)
  const extra = parts.wing ? 4.2 * k : parts.yard ? 4.6 * k : 0, ox = -extra / 2;
  const runs = rect(ox - W / 2, -D / 2, ox + W / 2, D / 2, t, body, 0);
  const [south, east, north, west] = runs, ids = { n: 10 };
  const door = R() < 0.5 ? south : north;
  place(R, door, 1.1 + R() * 0.3, 1, Math.round(2.2 / ch), S.arch, 'door', { hood: S.framed });
  for (const r of runs) if (r !== door && R() < 0.8) place(R, r, 0.3, Math.round(1.1 / ch), Math.round(1.1 / ch), 'flat', 'slit');
  for (let s = 1; s < storeys; s++) for (const r of runs) {
    if (R() < 0.3) continue;
    const big = s === 1 && R() < 0.6; // (the hall, one floor up, has the larger windows)
    const w = big ? 0.95 + R() * 0.35 : 0.6 + R() * 0.2;
    place(R, r, w, s * storeyC + Math.round(0.9 / ch), Math.round((big ? 1.9 : 1.3) / ch), big ? S.arch : 'flat', 'window', { mullion: S.framed && w > 1.05, hood: S.framed && big });
  }
  const parapet = { courses: 2 + Math.floor(R() * 2), t: 0.5 + R() * 0.12, merlon: 0.8 + R() * 0.3, crenel: 0.5 + R() * 0.15 };
  for (const r of runs) r.parapet = parapet;
  if (parts.turret) { // (a round stair turret at a corner, rising a little above the parapet, lit by slits)
    const sx = (R() < 0.5 || parts.wing || parts.yard) ? -1 : 1, sz = (R(), door === south ? 1 : -1), cx = ox + sx * W / 2, cz = sz * D / 2, rr = 1.3 + R() * 0.3;
    // (on a corner away from a wing or yard and from the door; its wall the three quarters outside the tower's corner, butting into the
    // tower's two walls)
    const inward = Math.atan2(-sz, -sx), a0 = inward + Math.PI / 4;
    const tu = arc(ids.n++, cx, cz, rr, a0, a0 + 1.5 * Math.PI, 0.7, body + parapet.courses, ['butt', 'butt']);
    tu.parapet = { courses: 2, t: 0.45, merlon: 0.7, crenel: 0.45 };
    for (let s = 0; s < storeys; s++) { const u = (0.75 + (R() - 0.5) * 0.5) * Math.PI * rr; tu.openings.push({ u0: u - 0.14, u1: u + 0.14, c0: s * storeyC + Math.round(1.4 / ch), c1: s * storeyC + Math.round(2.4 / ch), head: 'flat', kind: 'slit' }); }
    runs.push(tu);
  }
  if (parts.wing) { // (a lower wing against the east side: its side walls butt against the tower, its far end gabled)
    const x0 = ox + W / 2 + t / 2, x1 = x0 + 4.2 * k - t / 2, d = D * (0.7 + R() * 0.25), wc = 2 * storeyC, wt = t * 0.75;
    const ws = line(ids.n++, x0, -d / 2, x1, -d / 2, wt, wc, 0, ['butt', 'bond']), we = line(ids.n++, x1, -d / 2, x1, d / 2, wt, wc, 1, ['bond', 'bond']), wn = line(ids.n++, x1, d / 2, x0, d / 2, wt, wc, 0, ['bond', 'butt']);
    gable(we, wc, 0.8 + R() * 0.2, ch);
    place(R, ws, 1.0, 1, Math.round(2.1 / ch), S.arch, 'door');
    for (const r of [ws, wn]) place(R, r, 0.7, storeyC + Math.round(0.9 / ch), Math.round(1.3 / ch), 'flat', 'window');
    place(R, we, 0.7, Math.round(1.0 / ch), Math.round(1.2 / ch), 'flat', 'window', {}, 0.5);
    runs.push(ws, we, wn);
  }
  if (parts.yard) { // (a walled yard against the east side, a thin wall with a coped top and an arched gate)
    const x0 = ox + W / 2 + t / 2, x1 = x0 + 4.6 * k, d = D + 1.2 * k, yc = Math.round(3.2 / ch), yt = 0.7;
    const ys = line(ids.n++, x0, -d / 2, x1, -d / 2, yt, yc, 0, ['butt', 'bond']), ye = line(ids.n++, x1, -d / 2, x1, d / 2, yt, yc, 1, ['bond', 'bond']), yn = line(ids.n++, x1, d / 2, x0, d / 2, yt, yc, 0, ['bond', 'butt']);
    place(R, ye, 1.6, 0, Math.round(2.3 / ch), S.arch, 'door', {}, 0.5);
    runs.push(ys, ye, yn);
  }
  if (S.band === 0) S.band = storeyC; // (a string course at the first floor)
  return { runs, parts: Object.keys(parts).filter((p) => parts[p]) };
}

/** A chapel: a nave with gable ends, a door in the west end or the south side, windows down its sides; maybe a chancel or
 * an apse beyond a chancel arch, a porch, a bell gable on the west end, buttresses between the windows. */
function chapel(R, S, k) {
  const ch = S.courseH, t = S.heavy ? 1.0 + R() * 0.2 : 0.8 + R() * 0.15, body = Math.round((4.2 + R() * 1.6) / ch), slope = 0.8 + R() * 0.25;
  const parts = { east: ['chancel', 'apse', 'none'][Math.floor(R() * 3)], porch: R() < 0.5, bell: R() < 0.5 };
  const Wn = (5 + R() * 1.2) * k, east = parts.east === 'chancel' ? (3 + R() * 1) * k : parts.east === 'apse' ? (Wn - 1.4) / 2 + 0.4 : 0;
  const Ln = Math.min((8.6 + R() * 2.4) * k, 13 * k - east), xa = -(Ln + east) / 2, xb = xa + Ln;
  const runs = rect(xa, -Wn / 2, xb, Wn / 2, t, body, 0), [south, eastW, north, west] = runs, ids = { n: 10 };
  for (const r of [eastW, west]) gable(r, body, slope, ch);
  // bays along the long walls: a window in each, buttresses between
  const bays = Math.max(2, Math.round(Ln / 3.2)), bay = (Ln - t) / bays, lancet = S.arch === 'pointed', wc0 = Math.round(1.8 / ch);
  for (const r of [south, north]) {
    if (S.buttress) for (let i = 1; i < bays; i++) r.buttresses.push({ u: t / 2 + i * bay, w: 0.75, proj: 0.8, c1: body - 1, steps: 2 });
    for (let i = 0; i < bays; i++) { const w = lancet ? 0.55 + R() * 0.2 : 0.8 + R() * 0.25; if (r === south && parts.porch && i === 1) continue; if (R() < 0.85) place(R, r, w, wc0, Math.round((lancet ? 2.6 : 2.0) / ch), S.arch, 'window', { hood: S.framed }, (i + 0.5) / bays); }
  }
  // the doors: in the west end, or in the south side under a porch
  if (!parts.porch) place(R, west, 1.3 + R() * 0.3, 0, Math.round(2.6 / ch), S.arch, 'door', { hood: S.framed }, 0.5);
  if (parts.porch) {
    const d = place(R, south, 1.2 + R() * 0.2, 0, Math.round(2.4 / ch), S.arch, 'door', { hood: false }, 1.5 / bays);
    if (d) {
      const pw = 2.8, pd = 2.3, mid = xa + (d.u0 + d.u1) / 2, z0 = -Wn / 2 - t / 2, pt = 0.7, pc = Math.round(2.9 / ch);
      const pwst = line(ids.n++, mid - pw / 2, z0, mid - pw / 2, z0 - pd, pt, pc, 0, ['butt', 'bond']), ps = line(ids.n++, mid - pw / 2, z0 - pd, mid + pw / 2, z0 - pd, pt, pc, 1, ['bond', 'bond']), pe = line(ids.n++, mid + pw / 2, z0 - pd, mid + pw / 2, z0, pt, pc, 0, ['bond', 'butt']);
      gable(ps, pc, slope, ch);
      place(R, ps, 1.2, 0, Math.round(2.2 / ch), S.arch, 'door', {}, 0.5);
      runs.push(pwst, ps, pe);
    }
  }
  // the east end: a chancel (a narrower room beyond an arch) or an apse (a half-round end), or a great window
  // (the arch into it springs at 2.4 m or so, as wide as will stand under the east wall's top)
  const archAt = (top, head) => { const c1 = Math.round(2.4 / ch); let w = Wn - t - 1.6; const o = () => ({ u0: Wn / 2 - w / 2, u1: Wn / 2 + w / 2, c0: 0, c1, head, kind: 'arch' }); while (w > 1.4 && headTop(o()) + 1 > top) w -= 0.1; return o(); };
  if (parts.east === 'chancel') {
    const Wc = Wn - 1.4, x0 = xb + t / 2, x1 = xb + east, cc = body - 2;
    const cs = line(ids.n++, x0, -Wc / 2, x1, -Wc / 2, t, cc, 0, ['butt', 'bond']), ce = line(ids.n++, x1, -Wc / 2, x1, Wc / 2, t, cc, 1, ['bond', 'bond']), cn = line(ids.n++, x1, Wc / 2, x0, Wc / 2, t, cc, 0, ['bond', 'butt']);
    gable(ce, cc, slope, ch);
    place(R, ce, 1.2 + R() * 0.5, Math.round(1.6 / ch), Math.round(2.6 / ch), S.arch, 'window', { mullion: S.framed, hood: S.framed }, 0.5);
    eastW.openings.push(archAt(body, S.arch));
    runs.push(cs, ce, cn);
  } else if (parts.east === 'apse') {
    const ra = (Wn - 1.4) / 2, ac = body - 1, ap = arc(ids.n++, xb + t / 2, 0, ra, -Math.PI / 2, Math.PI / 2, t, ac, ['butt', 'butt']);
    for (const f of [0.3, 0.7]) { const o = { u0: ap.len * f - 0.3, u1: ap.len * f + 0.3, c0: Math.round(1.8 / ch), c1: Math.round(1.8 / ch) + Math.round(2 / ch), head: S.arch, kind: 'window' }; if (fit(ap, o)) ap.openings.push(o); }
    eastW.openings.push(archAt(body, 'round'));
    runs.push(ap);
  } else place(R, eastW, 1.4 + R() * 0.6, Math.round(1.6 / ch), Math.round(2.8 / ch), S.arch, 'window', { mullion: S.framed, hood: S.framed }, 0.5);
  if (parts.bell) { // (a bell gable: the west end's point carried up as a little wall with an arched opening for a bell)
    const G = west.gable, apex = body + G.half * Math.tan(slope) / ch, base = Math.floor(apex) - 1, top0 = west.top;
    west.top = (u) => (Math.abs(u - G.mid) < 0.75 ? Math.max(top0(u), base + Math.round(1.6 / ch) + 2) : top0(u));
    west.openings.push({ u0: G.mid - 0.3, u1: G.mid + 0.3, c0: base + 1, c1: base + 1 + Math.round(0.9 / ch), head: 'round', kind: 'arch' });
    west.bellcote = G.mid;
  }
  if (S.band === 0) S.band = wc0 - 1; // (a string course under the windows)
  return { runs, parts: [parts.east !== 'none' && parts.east, parts.porch && 'porch', parts.bell && 'bell gable', S.buttress && 'buttresses'].filter(Boolean) };
}

const TYPES = { towerhouse: towerHouse, chapel };

/** The plan for the building of a site's number, of a type (any, if not given). */
export function planFor(variant, sandy = false, type = null) {
  const seed = (Math.imul(variant + 7, 0x9E3779B1) ^ (sandy ? 0x51ab : 0x2c1)) >>> 0;
  let R = mulberry32(seed);
  const style = styleFor(R);
  type = type || Object.keys(TYPES)[Math.floor(R() * Object.keys(TYPES).length)];
  // (made smaller until it fits within REACH of the middle)
  const s0 = R() * 2 ** 31;
  for (let k = 1; ; k *= 0.93) {
    R = mulberry32(s0 >>> 0);
    CH = style.courseH;
    const S = { ...style }, plan = TYPES[type](R, S, k), reach = reachOf(plan.runs);
    if (reach <= REACH || k < 0.6) return { type, style: S, sandy, seed: Math.floor(R() * 2 ** 31), ...plan, reach };
  }
}
export const PLAN_TYPES = Object.keys(TYPES);
