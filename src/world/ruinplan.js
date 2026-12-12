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

/** Openings set by hand along a run, each checked to stand under its top (those that cannot are left out). */
const push = (r, list) => { for (const o of list) if (fit(r, o)) r.openings.push(o); };
/** A gable end carried up over its middle as a chimney stack, a little above the apex (the last of a house to stand). */
function stackOn(r, ch) {
  const G = r.gable, apex = G.body + (G.half * Math.tan(G.slope)) / ch, top0 = r.top, w = 0.6;
  r.top = (u) => (Math.abs(u - G.mid) < w ? Math.max(top0(u), Math.ceil(apex) + Math.round(0.9 / ch)) : top0(u));
  r.stack = { u: G.mid, w: 2 * w };
}
/** A run split in two about a gap from u = a to b (a way through a low wall, a flight of steps), its new ends free. */
function gapIn(r, a, b, idA, idB) {
  const dx = (r.x1 - r.x0) / r.len, dz = (r.z1 - r.z0) / r.len;
  return [line(idA, r.x0, r.z0, r.x0 + dx * a, r.z0 + dz * a, r.t, r.courses, r.parity, [r.ends[0], 'butt']), line(idB, r.x0 + dx * b, r.z0 + dz * b, r.x1, r.z1, r.t, r.courses, r.parity, ['butt', r.ends[1]])];
}

/** A farmhouse: one long low range under a pitched roof, gabled at both ends, a chimney stack on a gable (the last of
 * it to stand); maybe a byre on one end, an outshut along the back, a loft lit from the gables, a stack at each end. */
function farmhouse(R, S, k) {
  const ch = S.courseH, t = S.heavy ? 0.8 + R() * 0.15 : 0.66 + R() * 0.1, slope = 0.75 + R() * 0.2;
  const parts = { byre: R() < 0.45, outshut: R() < 0.4, loft: R() < 0.4, 'two stacks': R() < 0.3 };
  const body = Math.round((parts.loft ? 3.5 : 2.6 + R() * 0.4) / ch);
  const L = (7.4 + R() * 1.8) * k, D = (4.6 + R() * 0.8) * k, byreL = parts.byre ? (3.6 + R() * 1.0) * k : 0, xa = -(L + byreL) / 2, xb = xa + L;
  const runs = rect(xa, -D / 2, xb, D / 2, t, body, 0), [south, east, north, west] = runs, ids = { n: 10 };
  for (const r of [east, west]) gable(r, body, slope, ch);
  stackOn(west, ch); if (parts['two stacks']) stackOn(east, ch);
  place(R, south, 1.0 + R() * 0.15, 0, Math.round(2.0 / ch), 'flat', 'door', {}, 0.3 + R() * 0.4);
  for (let i = 0; i < 2; i++) place(R, south, 0.75 + R() * 0.2, Math.round(0.9 / ch), Math.round(1.1 / ch), 'flat', 'window');
  if (R() < 0.7) place(R, north, 0.6, Math.round(1.0 / ch), Math.round(0.9 / ch), 'flat', 'window');
  if (parts.loft) for (const r of [east, west]) place(R, r, 0.55, body, Math.round(0.9 / ch), 'flat', 'window', {}, 0.5);
  if (parts.byre) { // (a byre on the east end, lower, its far end gabled: a wide door, slits for air)
    const x0 = xb + t / 2, x1 = x0 + byreL - t / 2, d = D * (0.85 + R() * 0.1), bc = Math.round(2.4 / ch), bt = t * 0.9;
    const bs = line(ids.n++, x0, -d / 2, x1, -d / 2, bt, bc, 0, ['butt', 'bond']), be = line(ids.n++, x1, -d / 2, x1, d / 2, bt, bc, 1, ['bond', 'bond']), bn = line(ids.n++, x1, d / 2, x0, d / 2, bt, bc, 0, ['bond', 'butt']);
    gable(be, bc, slope, ch);
    place(R, bs, 1.1, 0, Math.round(1.8 / ch), 'flat', 'door', {}, 0.5);
    for (const r of [bn, be]) place(R, r, 0.25, Math.round(1.0 / ch), Math.round(0.8 / ch), 'flat', 'slit');
    runs.push(bs, be, bn);
  }
  if (parts.outshut) { // (a lean-to along the back, its walls low and flat-topped, butting against the house)
    const w = Math.min(3.6, L * 0.5), x0 = xa + t + R() * (L - w - 2 * t), z0 = D / 2 + t / 2, d = 2.0 * k, oc = Math.round(2.0 / ch), ot = 0.6;
    const ow = line(ids.n++, x0, z0, x0, z0 + d, ot, oc, 0, ['butt', 'bond']), on = line(ids.n++, x0, z0 + d, x0 + w, z0 + d, ot, oc, 1, ['bond', 'bond']), oe = line(ids.n++, x0 + w, z0 + d, x0 + w, z0, ot, oc, 0, ['bond', 'butt']);
    // (its outer face away from the house: the runs go round it the other way)
    for (const r of [ow, on, oe]) { [r.x0, r.z0, r.x1, r.z1] = [r.x1, r.z1, r.x0, r.z0]; r.ends = [r.ends[1], r.ends[0]]; }
    place(R, on, 0.5, Math.round(0.9 / ch), Math.round(0.8 / ch), 'flat', 'window', {}, 0.5);
    runs.push(ow, on, oe);
  }
  if (S.band === 0) S.band = -1;
  return { runs, parts: Object.keys(parts).filter((p) => parts[p]) };
}

/** A stretch of curtain wall with its towers: a thick wall with a wall-walk and battlements between two towers, round
 * or square; or a corner tower with the wall running off both ways and broken off; maybe a gate through the wall. */
function curtain(R, S, k) {
  const ch = S.courseH, t = (1.6 + R() * 0.4) * Math.max(0.8, k), wc = Math.round((4.8 + R() * 1.4) / ch), round = R() < 0.5, corner = R() < 0.4, gate = R() < 0.5;
  const tt = 1.1 + R() * 0.2, tr = (round ? 2.0 + R() * 0.3 : 1.9 + R() * 0.3) * k, tc = wc + Math.round((2.0 + R() * 0.8) / ch);
  const parapet = { courses: 2, t: 0.55, merlon: 0.9 + R() * 0.3, crenel: 0.55 + R() * 0.15 }, runs = [], ids = { n: 30 };
  const outer = round ? tr + tt / 2 : tr + tt / 2, endIn = round ? Math.sqrt(outer * outer - (t / 2) ** 2) - 0.02 : outer; // (where the wall meets a tower: its face)
  // (a tower at (cx, cz), its door toward the inside (`door`: which way, or none), slits looking out)
  const tower = (cx, cz, id, door, seam) => {
    if (round) { // (its ring closed where a wall meets it, so no opening lies across the join)
      const a0 = seam, tw = arc(id, cx, cz, tr, a0, a0 + 2 * Math.PI, tt, tc, ['wrap', 'wrap']), at = (th) => (((th - a0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) * tr;
      tw.parapet = { ...parapet, t: 0.5 }; const ud = at(door);
      push(tw, [{ u0: ud - 0.5, u1: ud + 0.5, c0: 0, c1: Math.round(2.1 / ch), head: S.arch, kind: 'door' }, ...[-0.6, 0, 0.6].map((d) => { const u = at(-Math.PI / 2 + d * 1.6); return { u0: u - 0.14, u1: u + 0.14, c0: Math.round(2.6 / ch), c1: Math.round(3.6 / ch), head: 'flat', kind: 'slit' }; })]);
      runs.push(tw);
    } else {
      const sq = rect(cx - tr, cz - tr, cx + tr, cz + tr, tt, tc, id), [s, , n] = sq;
      for (const r of sq) r.parapet = { ...parapet, t: 0.5 };
      if (!corner) place(R, n, 1.0, 0, Math.round(2.1 / ch), S.arch, 'door', {}, 0.5); // (a corner tower's inner faces have the walls against them: it was entered from the wall-walk)
      place(R, s, 0.28, Math.round(2.6 / ch), Math.round(1.0 / ch), 'flat', 'slit', {}, 0.5);
      runs.push(...sq);
    }
  };
  let walls;
  if (!corner) { // (two towers and the wall between, its outer face south)
    const half = (5.2 + R() * 0.6) * k;
    tower(-half, 0, 0, Math.PI / 2, 0); tower(half, 0, 10, Math.PI / 2, Math.PI);
    walls = [line(ids.n++, -half + endIn, 0, half - endIn, 0, t, wc, 0, ['butt', 'butt'])];
  } else { // (a corner tower, the wall running east and north from it, broken off)
    const c = -2.6 * k, arm = (7.6 + R() * 0.8) * k;
    tower(c, c, 0, Math.PI / 4, 0);
    walls = [line(ids.n++, c + endIn, c, c + arm, c, t, wc, 0, ['butt', 'butt']), line(ids.n++, c, c + arm, c, c + endIn, t, wc, 0, ['butt', 'butt'])];
  }
  for (const w of walls) { w.parapet = parapet; runs.push(w); }
  if (gate) place(R, walls[0], 2.4 + R() * 0.4, 0, Math.round(2.4 / ch), 'round', 'door', { hood: S.framed }, 0.5);
  if (S.band === 0) S.band = -1;
  return { runs, parts: [round && 'round towers', corner && 'corner', gate && walls[0].openings.length && 'gate'].filter(Boolean) };
}

/** A gatehouse: a strong block with an arched passage through it, guard rooms either side of the passage, windows over
 * the gate, battlements; maybe two drum towers flanking the gate, stubs of the curtain wall leaving its sides. */
function gatehouse(R, S, k) {
  const ch = S.courseH, t = 1.3 + R() * 0.25, body = Math.round((5.6 + R() * 1.6) / ch), W = (7.6 + R() * 1.2) * k, D = (5.8 + R() * 1.0) * k, gw = 2.4 + R() * 0.4;
  const parts = { 'drum towers': R() < 0.55, 'guard rooms': R() < 0.7, 'curtain stubs': R() < 0.45 };
  const runs = rect(-W / 2, -D / 2, W / 2, D / 2, t, body, 0), [south, east, north, west] = runs, ids = { n: 10 };
  const parapet = { courses: 2, t: 0.55, merlon: 0.85 + R() * 0.3, crenel: 0.5 + R() * 0.15 };
  for (const r of runs) r.parapet = parapet;
  const gc = Math.round(2.6 / ch), gate = (r) => push(r, [{ u0: W / 2 - gw / 2, u1: W / 2 + gw / 2, c0: 0, c1: gc, head: 'round', kind: 'door', hood: S.framed && r === south }]);
  gate(south); gate(north);
  const over = headTop(south.openings[0] || { c1: gc, head: 'round', u0: 0, u1: gw }) + 1;
  for (const r of [south, north]) for (const f of [0.15, 0.85]) place(R, r, 0.7, over, Math.round(1.2 / ch), 'flat', 'window', { mullion: false }, f);
  for (const r of [east, west]) place(R, r, 0.28, Math.round(1.6 / ch), Math.round(1.0 / ch), 'flat', 'slit', {}, 0.5);
  if (parts['guard rooms']) for (const s of [-1, 1]) { // (the passage's side walls, a door from it into each room)
    const x = s * (gw / 2 + 0.45), pw = line(ids.n++, x, -D / 2 + t / 2, x, D / 2 - t / 2, 0.8, Math.round(3.4 / ch), 0, ['butt', 'butt']);
    if (s < 0) { [pw.x0, pw.z0, pw.x1, pw.z1] = [pw.x1, pw.z1, pw.x0, pw.z0]; } // (its outer face into the room)
    place(R, pw, 0.9, 0, Math.round(2.0 / ch), 'flat', 'door', {}, 0.5);
    runs.push(pw);
  }
  if (parts['drum towers']) for (const s of [-1, 1]) { // (half-round towers against the front, either side of the gate)
    const rd = 1.5 + R() * 0.2, cx = s * (gw / 2 + 0.75 + rd), cz = -D / 2 - t / 2, dr = arc(ids.n++, cx, cz, rd, Math.PI, 2 * Math.PI, 1.0, body + Math.round(1.2 / ch), ['butt', 'butt']);
    dr.parapet = { ...parapet, t: 0.45 };
    push(dr, [0.3, 0.7].map((f) => ({ u0: dr.len * f - 0.14, u1: dr.len * f + 0.14, c0: Math.round(1.8 / ch), c1: Math.round(2.8 / ch), head: 'flat', kind: 'slit' })));
    runs.push(dr);
  }
  if (parts['curtain stubs']) for (const s of [-1, 1]) {
    const x0 = s * (W / 2 + t / 2), st = line(ids.n++, x0, 0.4, x0 + s * 2.2 * k, 0.4, 1.4, body - Math.round(1.4 / ch), 0, ['butt', 'butt']);
    if (s < 0) { [st.x0, st.z0, st.x1, st.z1] = [st.x1, st.z1, st.x0, st.z0]; st.ends = ['butt', 'butt']; } // (its outer face south)
    st.parapet = parapet; runs.push(st);
  }
  if (S.band === 0) S.band = gc - 1;
  return { runs, parts: Object.keys(parts).filter((p) => parts[p]) };
}

/** An aqueduct: a row of tall round arches on piers carrying a water channel, one tier or two, a plain parapet along
 * its top; maybe cutwaters against the piers. Its ends broken off. */
function aqueduct(R, S, k) {
  const ch = S.courseH, t = 1.5 + R() * 0.3, n = R() < 0.5 ? 3 : 4, L = (13.4 + R() * 1.0) * k, pier = (n === 3 ? 1.3 : 1.05) * (0.95 + R() * 0.15) * k, span = (L - (n + 1) * pier) / n;
  const parts = { 'two tiers': R() < 0.45, cutwaters: R() < 0.45, parapet: R() < 0.6 };
  const c1 = Math.round((2.4 + R() * 1.0) / ch), proto = { u0: 0, u1: span, c0: 0, c1, head: 'round', kind: 'arch' }, top1 = headTop(proto) + 1;
  let courses = top1 + 1;
  const tier2 = parts['two tiers'] ? { w: span * 0.55, c0: top1 + 1, c1: top1 + 1 + Math.round(1.0 / ch) } : null;
  if (tier2) courses = headTop({ u0: 0, u1: tier2.w, c1: tier2.c1, head: 'round' }) + 2;
  const run = line(0, -L / 2, 0, L / 2, 0, t, courses, 0, ['butt', 'butt']);
  for (let i = 0; i < n; i++) {
    const u0 = pier + i * (span + pier);
    push(run, [{ u0, u1: u0 + span, c0: 0, c1, head: 'round', kind: 'arch' }]);
    if (tier2) { const m = u0 + span / 2; push(run, [{ u0: m - tier2.w / 2, u1: m + tier2.w / 2, c0: tier2.c0, c1: tier2.c1, head: 'round', kind: 'window' }]); }
  }
  if (parts.cutwaters) for (let i = 1; i < n; i++) run.buttresses.push({ u: i * (span + pier) + pier / 2, w: pier * 0.7, proj: 0.6, c1: c1 - 1, steps: 1 });
  if (parts.parapet) run.parapet = { courses: 2, t: 0.45, merlon: 0, crenel: 0 };
  if (S.band === 0) S.band = top1;
  return { runs: [run], parts: Object.keys(parts).filter((p) => parts[p]) };
}

/** A temple: a colonnade of square piers round a stepped platform, a lintel over each bay and a course or two over all;
 * a way in up the middle of the front; maybe a walled room (the cella) inside, low pediments over the ends (not in the
 * desert, where the top is flat and the piers heavier). */
function temple(R, S, k, sandy) {
  const ch = S.courseH, P = 2 + Math.floor(R() * 2), p = (sandy ? 0.9 + R() * 0.25 : 0.72 + R() * 0.12) * Math.max(0.85, k), gap = (sandy ? 1.3 + R() * 0.25 : 1.35 + R() * 0.35) * k, bay = gap + p;
  const nf = 3, ns = 4 + (R() < 0.4 ? 1 : 0), cp = p / 2 + 0.62, W = nf * gap + (nf - 1) * p + 2 * cp, D = ns * gap + (ns - 1) * p + 2 * cp, colC = Math.round((sandy ? 2.6 + R() * 0.8 : 2.8 + R() * 1.0) / ch), body = P + colC + 2;
  const parts = { cella: R() < 0.6, pediments: !sandy && R() < 0.7 };
  // (cp: the corner piers stouter, wider than their quoins)
  const runs = rect(-W / 2, -D / 2, W / 2, D / 2, p, body, 0), [south, east, north, west] = runs, ids = { n: 10 };
  for (const r of runs) { // (a bay between each two piers; the front's middle one open to the ground, the way in)
    r.quoinsLast = true; const bays = r === south || r === north ? nf : ns;
    push(r, Array.from({ length: bays }, (_, i) => { const u0 = cp + i * bay, door = r === south && i === (bays - 1) / 2; return { u0, u1: u0 + gap, c0: door ? 0 : P, c1: P + colC, head: 'flat', kind: door ? 'door' : 'window' }; }));
  }
  if (parts.pediments) for (const r of [south, north]) { gable(r, body, 0.3 + R() * 0.12, ch); }
  // the steps: rings round the platform, each a course lower, open before the way in
  const sw = 0.45 * k;
  for (let s = 1; s < P; s++) {
    const off = p / 2 + (s - 0.5) * sw, ring = rect(-W / 2 - off, -D / 2 - off, W / 2 + off, D / 2 + off, sw, P - s, 100 + s * 10), front = ring[0], mid = front.len / 2;
    runs.push(...gapIn(front, mid - gap / 2, mid + gap / 2, 100 + s * 10 + 4, 100 + s * 10 + 5), ...ring.slice(1));
  }
  if (parts.cella && W - 2 * (cp + gap) > 2.4) { // (the room inside, a bay in from the colonnade, its door facing the way in)
    const cx = W / 2 - cp - gap + p / 2, cz = D / 2 - cp - gap + p / 2, cl = rect(-cx, -cz, cx, cz, 0.7, P + colC - 1, 40);
    place(R, cl[0], 1.3, 0, Math.round(2.4 / ch), sandy ? 'flat' : S.arch, 'door', {}, 0.5);
    runs.push(...cl);
  } else parts.cella = false;
  S.band = P + colC + 1; // (the cornice: a course of dressed stone over the lintels)
  return { runs, parts: Object.keys(parts).filter((p) => parts[p]) };
}

/** A desert gateway: a great block, its two ends risen as towers (pylons) and lower over the gate between, a passage
 * through it; maybe rooms off the passage, walls running off its sides. */
function gateway(R, S, k) {
  const ch = S.courseH, t = 1.4 + R() * 0.3, W = (9.0 + R() * 1.6) * k, D = (4.6 + R() * 1.0) * k, gw = 1.8 + R() * 0.3;
  const high = Math.round((6.4 + R() * 1.8) / ch), low = Math.round((4.2 + R() * 0.8) / ch), parts = { 'passage rooms': R() < 0.5, 'flanking walls': R() < 0.5 };
  const runs = rect(-W / 2, -D / 2, W / 2, D / 2, t, high, 0), [south, east, north, west] = runs, ids = { n: 10 };
  for (const r of [south, north]) { const m = r.len / 2, w = gw / 2 + 1.0; r.top = (u) => (Math.abs(u - m) < w ? low : high); } // (the pylons either side, the portal lower between)
  for (const r of [south, north]) push(r, [{ u0: W / 2 - gw / 2, u1: W / 2 + gw / 2, c0: 0, c1: Math.round(3.0 / ch), head: 'flat', kind: 'door' }]);
  for (const r of [east, west]) place(R, r, 0.3, Math.round(2.2 / ch), Math.round(1.0 / ch), 'flat', 'slit', {}, 0.5);
  if (parts['passage rooms']) for (const s of [-1, 1]) {
    const x = s * (gw / 2 + 0.4), pw = line(ids.n++, x, -D / 2 + t / 2, x, D / 2 - t / 2, 0.7, Math.round(3.4 / ch), 0, ['butt', 'butt']);
    if (s < 0) { [pw.x0, pw.z0, pw.x1, pw.z1] = [pw.x1, pw.z1, pw.x0, pw.z0]; }
    place(R, pw, 0.9, 0, Math.round(2.0 / ch), 'flat', 'door', {}, 0.5);
    runs.push(pw);
  }
  if (parts['flanking walls']) for (const s of [-1, 1]) {
    const x0 = s * (W / 2 + t / 2), fw = line(ids.n++, x0, 0, x0 + s * 1.8 * k, 0, 1.0, Math.round(3.4 / ch), 0, ['butt', 'butt']);
    if (s < 0) { [fw.x0, fw.z0, fw.x1, fw.z1] = [fw.x1, fw.z1, fw.x0, fw.z0]; }
    runs.push(fw);
  }
  S.band = low - 1; // (a cornice of dressed stone at the portal's top)
  return { runs, parts: Object.keys(parts).filter((p) => parts[p]) };
}

/** A walled courtyard in the desert: a high enclosure wall with an arched gate; maybe a range of rooms along the back, a
 * portico of piers down one side, a well in the yard. */
function courtyard(R, S, k) {
  const ch = S.courseH, t = 0.8 + R() * 0.2, W = (10 + R() * 1.4) * k, D = (8.6 + R() * 1.2) * k, hc = Math.round((3.0 + R() * 0.8) / ch);
  const parts = { rooms: R() < 0.6, portico: R() < 0.5, well: R() < 0.45 };
  const runs = rect(-W / 2, -D / 2, W / 2, D / 2, t, hc, 0), [south, east, north, west] = runs, ids = { n: 10 };
  place(R, south, 1.9 + R() * 0.3, 0, Math.round(2.3 / ch), S.arch, 'door', {}, 0.5);
  const back = parts.rooms ? D / 2 - (3.0 + R() * 0.4) * k : D / 2 - t / 2;
  if (parts.rooms) { // (a wall across the back, doors in it, cross walls dividing the rooms behind)
    const pw = line(ids.n++, -W / 2 + t / 2, back, W / 2 - t / 2, back, 0.65, hc, 0, ['butt', 'butt']);
    for (const f of [0.22, 0.78]) place(R, pw, 0.9, 0, Math.round(2.0 / ch), 'flat', 'door', {}, f);
    runs.push(pw);
    for (const f of [0.5]) { const x = -W / 2 + W * f, cw = line(ids.n++, x, back + 0.325, x, D / 2 - t / 2, 0.6, hc, 0, ['butt', 'butt']); runs.push(cw); }
  }
  if (parts.portico) { // (piers down the east side, a lintel over each bay)
    const x = W / 2 - t / 2 - 2.4 * k, z0 = -D / 2 + t / 2, z1 = parts.rooms ? back - 0.325 : D / 2 - t / 2, pc = Math.round(2.6 / ch) + 2;
    const pp = 0.8, po = line(ids.n++, x, z1, x, z0, 0.6, pc, 0, ['butt', 'butt']), bays = Math.max(2, Math.round((po.len - pp) / 2.4)), bay = (po.len - pp) / bays; // (piers broad enough for two lintels' ends)
    push(po, Array.from({ length: bays }, (_, i) => ({ u0: pp + i * bay, u1: (i + 1) * bay, c0: 0, c1: pc - 2, head: 'flat', kind: 'door' })));
    runs.push(po);
  }
  if (parts.well) runs.push(arc(ids.n++, -W * 0.15, -D * 0.12, 0.55, 0, 2 * Math.PI, 0.35, 2, ['wrap', 'wrap']));
  if (S.band === 0) S.band = -1;
  return { runs, parts: Object.keys(parts).filter((p) => parts[p]) };
}

/**
 * A castle as it stands (docs/castles.md): a square of curtain walls with a tower at each corner, round or square, a gate
 * in the south wall between two drum towers, a tall keep inside against the north wall, battlements on the walls. The
 * corner towers either carry battlements or stand under pointed roofs (then their walls stop under the eaves, as a
 * pepperpot turret's do); the keep a hipped roof inside its parapet or a flat lead roof. Maybe a hall in the yard along
 * the west wall, gabled at its ends. Larger stones than a ruin's, cut or coursed (a castle was built by a lord's masons).
 * Its size within `reach` (some 20 m, not the ruins' 7.5). What the coded parts need (roofs, doors, a flag) is in
 * `castle`: towers, keep, hall and gate, heights in metres.
 */
function castle(R, S, k) {
  if (S.masonry === 'rubble') { S.masonry = 'coursed'; S.stoneLen = [0.5, 1.2]; }
  S.courseH = Math.max(0.48, Math.min(0.72, S.courseH * 1.3)); S.stoneLen = S.stoneLen.map((v) => v * 1.35); CH = S.courseH;
  const ch = S.courseH, half = (12.5 + R() * 2.5) * k, t = 1.7 + R() * 0.3, wc = Math.round((6.2 + R() * 1.4) / ch);
  const round = R() < 0.7, coned = R() < 0.65, hall = R() < 0.6, keepRoof = R() < 0.7 ? 'hip' : 'flat';
  const tr = (round ? 2.5 + R() * 0.4 : 2.3 + R() * 0.3), tt = 1.15, tc = wc + Math.round((2.8 + R() * 1.6) / ch), outer = tr + tt / 2;
  const endIn = round ? Math.sqrt(outer * outer - (t / 2) ** 2) - 0.02 : outer;
  const parapet = { courses: 2, t: 0.55, merlon: 0.95 + R() * 0.25, crenel: 0.6 + R() * 0.15 }, runs = [], ids = { n: 40 }, towers = [];
  // the corner towers: a door from the yard, slits looking out; round ones closed where they face out (so no opening
  // lies across a join)
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const cx = sx * half, cz = sz * half;
    if (round) {
      const a0 = Math.atan2(sz, sx), tw = arc(ids.n++, cx, cz, tr, a0, a0 + 2 * Math.PI, tt, tc, ['wrap', 'wrap']);
      const at = (th) => ((((th - a0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) * tr, ud = at(Math.atan2(-sz, -sx));
      if (!coned) tw.parapet = { ...parapet, t: 0.5 };
      push(tw, [{ u0: ud - 0.5, u1: ud + 0.5, c0: 0, c1: Math.round(2.1 / ch), head: S.arch, kind: 'door' }, ...[-0.5, 0.5].flatMap((d) => [1, 2].map((f) => { const u = at(a0 + d * 1.2); return { u0: u - 0.14, u1: u + 0.14, c0: Math.round((f * 3.2 - 0.6) / ch), c1: Math.round((f * 3.2 + 0.4) / ch), head: 'flat', kind: 'slit' }; }))]);
      runs.push(tw);
    } else {
      const sq = rect(cx - tr, cz - tr, cx + tr, cz + tr, tt, tc, ids.n); ids.n += 4;
      if (!coned) for (const r of sq) r.parapet = { ...parapet, t: 0.5 };
      const inner = sq[sz < 0 ? 2 : 0], outerX = sq[sx < 0 ? 3 : 1], outerZ = sq[sz < 0 ? 0 : 2];
      place(R, inner, 1.0, 0, Math.round(2.1 / ch), S.arch, 'door', {}, sx < 0 ? 0.85 : 0.15); // (in its yard face, away from the wall that meets it)
      for (const r of [outerX, outerZ]) place(R, r, 0.28, Math.round(2.6 / ch), Math.round(1.0 / ch), 'flat', 'slit', {}, 0.5);
      runs.push(...sq);
    }
    towers.push({ cx, cz, outer, round, top: tc * ch + (coned ? 0 : parapet.courses * ch) });
  }
  // the curtain walls between them, outer faces out (south, east, north, west), slits here and there
  const walls = [[-half + endIn, -half, half - endIn, -half], [half, -half + endIn, half, half - endIn], [half - endIn, half, -half + endIn, half], [-half, half - endIn, -half, -half + endIn]].map(([x0, z0, x1, z1]) => { const w = line(ids.n++, x0, z0, x1, z1, t, wc, 0, ['butt', 'butt']); w.parapet = parapet; runs.push(w); return w; });
  const [south, east, north, west] = walls, gw = 2.8 + R() * 0.4, gc = Math.round(3.0 / ch);
  // the gate: an arched way through the south wall, a drum tower either side of it
  push(south, [{ u0: south.len / 2 - gw / 2, u1: south.len / 2 + gw / 2, c0: 0, c1: gc, head: 'round', kind: 'door', hood: S.framed, gate: true }]);
  const drums = [];
  for (const s of [-1, 1]) {
    const rd = 1.7 + R() * 0.2, cx = s * (gw / 2 + 0.9 + rd), cz = -half - t / 2, dr = arc(ids.n++, cx, cz, rd, Math.PI, 2 * Math.PI, 1.0, wc + Math.round(1.6 / ch), ['butt', 'butt']);
    dr.parapet = { ...parapet, t: 0.45 };
    push(dr, [0.3, 0.7].map((f) => ({ u0: dr.len * f - 0.14, u1: dr.len * f + 0.14, c0: Math.round(2.0 / ch), c1: Math.round(3.0 / ch), head: 'flat', kind: 'slit' })));
    runs.push(dr); drums.push({ cx, cz, r: rd });
  }
  for (const w of [east, west, north]) for (const f of [0.3, 0.7]) place(R, w, 0.3, Math.round(3.4 / ch), Math.round(1.0 / ch), 'flat', 'slit', {}, f);
  // the keep: a tall square tower inside against the north wall, its door to the yard, windows up its storeys
  const storeys = 4 + Math.floor(R() * 2), storeyC = Math.round(3.2 / ch), kt = 1.5, W = (8 + R() * 2) * k, D = (7.5 + R() * 1.5) * k, kz = half - t / 2 - 1.2 - D / 2, kx = (R() - 0.5) * 4 * k;
  const keep = rect(kx - W / 2, kz - D / 2, kx + W / 2, kz + D / 2, kt, storeys * storeyC, 10);
  const kp = { courses: 2 + Math.floor(R() * 2), t: 0.55, merlon: 0.9, crenel: 0.55 };
  for (const r of keep) r.parapet = kp;
  place(R, keep[0], 1.3, 1, Math.round(2.4 / ch), S.arch, 'door', { hood: S.framed }, 0.5);
  for (let s = 1; s < storeys; s++) for (const r of keep) { if (R() < 0.25) continue; const big = s === 2; place(R, r, big ? 1.1 : 0.7, s * storeyC + Math.round(0.9 / ch), Math.round((big ? 1.9 : 1.3) / ch), big ? S.arch : 'flat', 'window', { mullion: S.framed && big, hood: S.framed && big }); }
  runs.push(...keep);
  // a hall in the yard along the west wall, gabled at its ends, a door and windows to the yard
  let hallOf = null;
  if (hall) {
    const ht = 0.8, hc = Math.round((5.4 + R() * 1.2) / ch), slope = 0.8 + R() * 0.15, x0 = -half + t / 2 + 0.5 + ht / 2, x1 = x0 + (5.6 + R() * 1.0) * k;
    const z0 = -half + Math.max(outer + 1.2, 3.2), z1 = Math.min(kz - D / 2 - kt / 2 - 1.6, z0 + (11 + R() * 3) * k);
    if (z1 - z0 > 6 && (x1 + ht / 2 < kx - W / 2 - kt / 2 - 1 || z1 + ht / 2 < kz - D / 2 - kt / 2 - 1)) {
      const hr = rect(x0, z0, x1, z1, ht, hc, ids.n); ids.n += 4;
      const [hs, he, hn] = hr;
      gable(hs, hc, slope, ch); gable(hn, hc, slope, ch); stackOn(hn, ch); // (its chimney on the north gable)
      place(R, he, 1.2, 0, Math.round(2.2 / ch), S.arch, 'door', {}, 0.35);
      for (const f of [0.12, 0.65, 0.88]) place(R, he, 0.9, Math.round(1.2 / ch), Math.round(1.8 / ch), S.arch, 'window', {}, f);
      place(R, hs, 0.7, hc - Math.round(1.6 / ch), Math.round(1.1 / ch), 'flat', 'window', {}, 0.5);
      runs.push(...hr);
      hallOf = { x0, z0, x1, z1, t: ht, eave: hc * ch, slope };
    }
  }
  if (S.band === 0) S.band = storeyC;
  const castleOf = { round, coned, half, t, wall: wc * ch, parapetH: parapet.courses * ch, towers, drums,
    keep: { x0: kx - W / 2, z0: kz - D / 2, x1: kx + W / 2, z1: kz + D / 2, t: kt, top: storeys * storeyC * ch, parapet: kp.courses * ch, roof: keepRoof },
    hall: hallOf, gate: { u0: south.len / 2 - gw / 2, u1: south.len / 2 + gw / 2, x0: -gw / 2, x1: gw / 2, z: -half, top: gc * ch, w: gw } };
  return { runs, parts: [round ? 'round towers' : 'square towers', coned ? 'roofed towers' : 'battlements', keepRoof === 'hip' ? 'keep roofed' : 'keep flat', hallOf && 'hall'].filter(Boolean), castle: castleOf };
}

const TYPES = { towerhouse: towerHouse, chapel, farmhouse, curtain, gatehouse, aqueduct, temple, gateway, courtyard, castle };
/** Which types stand where: the plains' and the desert's. */
export const PLAINS_TYPES = ['towerhouse', 'chapel', 'farmhouse', 'curtain', 'gatehouse', 'aqueduct', 'temple'], DESERT_TYPES = ['temple', 'gateway', 'courtyard'];

/** The plan for the building of a site's number, of a type (any of its country's, if not given). */
export function planFor(variant, sandy = false, type = null, reach = REACH) {
  const seed = (Math.imul(variant + 7, 0x9E3779B1) ^ (sandy ? 0x51ab : 0x2c1)) >>> 0;
  let R = mulberry32(seed);
  const style = styleFor(R), list = sandy ? DESERT_TYPES : PLAINS_TYPES;
  type = type || list[Math.floor(R() * list.length)];
  // (made smaller until it fits within `reach` of the middle: REACH for a ruin)
  const s0 = R() * 2 ** 31;
  for (let k = 1; ; k *= 0.93) {
    R = mulberry32(s0 >>> 0);
    CH = style.courseH;
    const S = { ...style }, plan = TYPES[type](R, S, k, sandy), got = reachOf(plan.runs);
    if (got <= reach || k < 0.6) return { type, style: S, sandy, seed: Math.floor(R() * 2 ** 31), ...plan, reach: got };
  }
}
export const PLAN_TYPES = Object.keys(TYPES);
