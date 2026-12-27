// Lays the stones of a plan (world/ruinplan.js): plain data, no drawing (docs/ruins.md, step 2). Each wall is two faces
// of stone with a rubble core between, laid course by course on the building's one course height; at a corner the two
// walls take it in turns, course by course, to run through it with a long dressed quoin; openings have dressed jambs
// (long and short), sills, lintels or arches of wedge stones, a mullion in a wide window and a hood mould over an arch;
// the top is a course of through-stones, a parapet with merlons, or a gable stepped up under sloping coping stones;
// buttresses stand against the outside, set back as they rise. Walls run straight or round (a turret, an apse). Each
// stone records its wall (run), its course and where it lies along and through the wall, so what holds it up is exact
// (step 3 ruins it by that), and world/ruins.js turns it into a box to draw.
import { mulberry32 } from '../core/math.js';

/**
 * A run's geometry: pos(u, n) the point u along it and n out from its centre line (out: its outer face's way), un(x, z)
 * the reverse, ry(u) how a stone there is turned, and wide(n) how much longer a stretch is n out (for a round wall).
 */
export function geometry(r) {
  if (r.kind === 'arc') {
    const th = (u) => r.a0 + u / r.r;
    return {
      pos: (u, n) => [r.cx + (r.r + n) * Math.cos(th(u)), r.cz + (r.r + n) * Math.sin(th(u))],
      un: (x, z) => { let a = Math.atan2(z - r.cz, x - r.cx) - r.a0; a = ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); return [a * r.r, Math.hypot(x - r.cx, z - r.cz) - r.r]; },
      ry: (u) => -th(u) - Math.PI / 2,
      wide: (n) => (r.r + n) / r.r,
    };
  }
  const dx = (r.x1 - r.x0) / r.len, dz = (r.z1 - r.z0) / r.len, nx = dz, nz = -dx;
  return { pos: (u, n) => [r.x0 + dx * u + nx * n, r.z0 + dz * u + nz * n], un: (x, z) => [(x - r.x0) * dx + (z - r.z0) * dz, (x - r.x0) * nx + (z - r.z0) * nz], ry: () => Math.atan2(-dz, dx), wide: () => 1 };
}

/** An arch's curve: from its foot at -r (t = 0) over to its foot at +r (t = 1): [u, y, the way out from the curve] from its springing's middle. */
export function archCurve(head, r) {
  if (head !== 'pointed') return (t) => { const a = (1 - t) * Math.PI; return [Math.cos(a) * r, Math.sin(a) * r, a]; };
  const R2 = r * 1.5, d = R2 - r, thMax = Math.acos(d / R2); // (two arcs, each centred d toward the other side, meeting at a point)
  return (t) => { if (Math.abs(t - 0.5) < 1e-9) return [0, R2 * Math.sin(thMax), Math.PI / 2]; // (the keystone, upright at the point)
    const th = (t < 0.5 ? t : 1 - t) * 2 * thMax; return t < 0.5 ? [d - R2 * Math.cos(th), R2 * Math.sin(th), Math.PI - th] : [-d + R2 * Math.cos(th), R2 * Math.sin(th), th]; };
}
/** How far either side of its middle an arch's outer edge (a ring `ring` thick) reaches at height h above its springing. */
function archHalf(head, r, ring, h) {
  if (h < 0) return r + ring;
  if (head !== 'pointed') return h < r + ring ? Math.sqrt((r + ring) ** 2 - h * h) : 0;
  const R2 = r * 1.5, d = R2 - r, q = (R2 + ring) ** 2 - h * h;
  return q > 0 ? Math.max(0, Math.sqrt(q) - d) : 0;
}
const RING = 0.45; // (an arch's wedge stones, this deep from its inner curve)
const archLen = (head, r) => (head === 'pointed' ? 2 * r * 1.5 * Math.acos(1 / 3) : Math.PI * r);
/** A run's height in courses at u: its own profile (a gable) or its number of courses. */
const topAt = (run, u) => (run.top ? run.top(u) : run.courses);

/** Cuts the spans `cuts` out of the stretches `parts` ([[a, b]]). */
const cutOut = (parts, cuts) => { for (const [p, q] of cuts) parts = parts.flatMap(([u, w]) => (q <= u || p >= w ? [[u, w]] : [[u, Math.min(w, p)], [Math.max(u, q), w]].filter(([m, n]) => n - m > 0.02))); return parts; };

/**
 * The stones of a plan: [{ run, c, a, b, n0, n1, kind, dressed }] for a stone of a course (c its course, a..b along its
 * run, n0..n1 through it), and { run, c: -1 (an arch's) or -2 (a gable's coping), cu, cy, ang, w, h, n0, n1 } for one
 * set on a slant (its foot's middle at cu along and cy up, turned to `ang`).
 */
export function layMasonry(plan) {
  const R = mulberry32(plan.seed), S = plan.style, ch = S.courseH, stones = [], rnd = (a, b) => a + (b - a) * R();
  for (const run of plan.runs) {
    const L = run.len, t = run.t, P = run.parapet, body = Math.max(...Array.from({ length: 41 }, (_, i) => topAt(run, (i / 40) * L))), total = Math.ceil(body) + (P ? P.courses : 0);
    for (let c = 0; c < total; c++) {
      // (above the eaves a gable has the corner to itself: the walls it bonds with stop there)
      const para = !!P && c >= run.courses, gab = !!run.top && !para && c >= run.courses, owns = c % 2 === run.parity || gab;
      const n0 = para ? t / 2 - P.t : -t / 2, n1 = t / 2, thick = n1 - n0;
      const endAt = (mode, sign) => (mode === 'bond' ? (owns ? -t / 2 : para ? -t / 2 + P.t : t / 2) : mode === 'butt' ? (run.buttIn || 0) : 0) * sign;
      const start = endAt(run.ends[0], 1), end = L - endAt(run.ends[1], 1);
      // (where the wall stands this high: all along it, or under a gable's slope)
      let stand = [[start, end]];
      if (run.top && !para) { stand = []; let s0 = null; for (let u = start; u <= end + 1e-6; u += 0.04) { const up = topAt(run, u) >= c + 1 - 1e-6; if (up && s0 === null) s0 = u; if ((!up || u + 0.04 > end + 1e-6) && s0 !== null) { stand.push([s0, up ? end : u]); s0 = null; } } }
      if (!stand.length) continue;
      const fixed = [], open = [];
      const put = (a, b, kind, extra) => { // (trimmed to what is not already set, so no two stones share a place)
        let parts = [[Math.max(start, a), Math.min(end, b)]];
        for (const f of fixed) parts = parts.flatMap(([u, w]) => (f.b <= u || f.a >= w ? [[u, w]] : [[u, Math.min(w, f.a)], [Math.max(u, f.b), w]]));
        for (const [u, w] of parts) if (w - u > 0.05) fixed.push({ a: u, b: w, kind, ...extra });
      };
      // (quoins at the corners; none in a gable above the eaves, where the wall's edge is its slope, stepped)
      const quoins = () => { if (owns && !gab) { const q = (para ? P.t : t) + rnd(0.3, 0.6); if (run.ends[0] === 'bond') put(start, start + q, 'quoin'); if (run.ends[1] === 'bond') put(end - q, end, 'quoin'); } };
      if (!run.quoinsLast) quoins(); // (a colonnade's corner piers: its lintels and jambs set first, the quoins cut to them)
      if (!para) for (const o of run.openings) {
        const mid = (o.u0 + o.u1) / 2, r = (o.u1 - o.u0) / 2;
        if (c >= o.c0 && c < o.c1) {
          const j = (c - o.c0) % 2 ? 0.32 : 0.58; open.push([o.u0, o.u1]); put(o.u0 - j, o.u0, 'jamb'); put(o.u1, o.u1 + j, 'jamb');
          if (o.mullion) fixed.push({ a: mid - 0.1, b: mid + 0.1, kind: 'mullion', keep: true });
        }
        if (c === o.c0 - 1 && o.kind !== 'door') put(o.u0 - 0.22, o.u1 + 0.22, 'sill');
        if (o.head === 'flat' && c === o.c1) put(o.u0 - 0.36, o.u1 + 0.36, 'lintel');
        // (a hood mould stands proud over the face stones' outer edge, so no slot is cut for it through the wall)
        if (o.head !== 'flat' && c >= o.c1) { const h = archHalf(o.head, r, RING, (c + 1) * ch - o.c1 * ch); if (h > 0) open.push([mid - h, mid + h]); }
      }
      if (run.quoinsLast) quoins();
      const kept = [];
      for (const f of fixed) {
        // (cut to where the wall stands this high, under a gable's slope; one that meets an opening: a quoin is cut back
        // to it, anything else goes)
        const within = stand.map(([p, q]) => [Math.max(p, f.a), Math.min(q, f.b)]).filter(([p, q]) => q - p > 0.05);
        const cut = within.length !== 1 || within[0][0] > f.a + 0.01 || within[0][1] < f.b - 0.01;
        if (!within.length || (cut && f.kind !== 'quoin')) continue;
        const hits = !f.keep && open.some(([p, q]) => f.a < q - 0.01 && p + 0.01 < f.b);
        if (hits && f.kind !== 'quoin') continue;
        for (const [a, b] of hits ? cutOut(within, open) : within) if (b - a > (hits || cut ? 0.15 : 0.05)) { stones.push({ run: run.id, c, a, b, n0, n1, kind: f.kind, dressed: true }); kept.push([a, b]); }
      }
      const free = cutOut(stand, [...kept, ...open]);
      // the rest: through-stones at the top (under the parapet, or the topmost course of a gable's step), in a thin wall
      // and the parapet; else two faces and the core between. Merlons and crenels on the parapet's last course.
      const crenel = para && c === total - 1 && P.crenel > 0;
      for (const [a, b] of free) {
        if (crenel) {
          const k = Math.max(1, Math.round((b - a + P.merlon) / (P.crenel + P.merlon))), unit = (b - a + P.merlon) / k, cw = unit * P.crenel / (P.crenel + P.merlon);
          for (let i = 0; i < k - 1; i++) { const m0 = a + i * unit + cw, m1 = Math.min(b, m0 + unit - cw); if (m1 - m0 > 0.1) stones.push({ run: run.id, c, a: m0, b: m1, n0, n1, kind: 'merlon', dressed: true }); }
          continue;
        }
        // (split where the course is the top one here, for a gable's steps)
        const segs = [];
        if (run.top && !para) { let s0 = a, tp = topAt(run, a) < c + 2; for (let u = a + 0.04; u < b; u += 0.04) { const q = topAt(run, u) < c + 2; if (q !== tp) { segs.push([s0, u, tp]); s0 = u; tp = q; } } segs.push([s0, b, tp]); }
        else segs.push([a, b, c === run.courses - 1 || para]);
        for (const [sa, sb, topmost] of segs) {
          const through = topmost || thick < 0.85, bands = through ? [[n0, n1, 'face']] : [[t / 2 - S.face, t / 2, 'face'], [-t / 2, -t / 2 + S.face, 'face'], [-t / 2 + S.face, t / 2 - S.face, 'core']];
          for (const [p0, p1, kind] of bands) {
            const [lo, hi] = kind === 'core' ? [0.4, 0.8] : S.stoneLen;
            let u = sa;
            while (sb - u > 0.02) {
              let w = rnd(lo, hi) * (u === sa ? rnd(0.4, 1) : 1); // (the first stone of a stretch a part length: the joints stagger)
              if (sb - (u + w) < lo * 0.5) w = sb - u; // (no sliver at the end)
              stones.push({ run: run.id, c, a: u, b: u + w, n0: p0, n1: p1, kind: through ? (topmost ? 'coping' : 'face') : kind, dressed: false, band: S.band === c && p1 > 0 });
              u += w;
            }
          }
        }
      }
    }
    // buttresses against the outside: through-stones course by course, set back at each offset, a weathered top
    for (const b of run.buttresses || []) for (let c = 0; c < b.c1; c++) {
      const k = Math.floor((c / b.c1) * b.steps), proj = b.proj * (1 - k / (b.steps + 0.5)), w = b.w * (1 - k * 0.12);
      stones.push({ run: run.id, c, a: b.u - w / 2, b: b.u + w / 2, n0: t / 2 - 0.05, n1: t / 2 + proj, kind: c === b.c1 - 1 ? 'coping' : 'buttress', dressed: true });
    }
    // the arches over the openings: wedge stones round the curve, through the wall, springing from the head's course;
    // a hood mould round the outside of some, a thin dressed ring standing proud of the face
    for (const o of run.openings) {
      if (o.head === 'flat') continue;
      const r = (o.u1 - o.u0) / 2, mid = (o.u0 + o.u1) / 2, y1 = o.c1 * ch, curve = archCurve(o.head, r), along = archLen(o.head, r), n = Math.max(7, Math.round(along / 0.3)), id = `${run.id}:${o.u0.toFixed(2)}`;
      for (let k = 0; k < n; k++) {
        const [du, dy, ang] = curve((k + 0.5) / n);
        stones.push({ run: run.id, c: -1, cu: mid + du, cy: y1 + dy, ang, w: (along * (r + RING / 2)) / r / n - 0.03, h: RING, n0: -t / 2, n1: t / 2, kind: 'voussoir', dressed: true, arch: id });
        if (o.hood) { const hx = Math.cos(ang) * RING, hy = Math.sin(ang) * RING; stones.push({ run: run.id, c: -1, cu: mid + du + hx, cy: y1 + dy + hy, ang, w: (along * (r + RING)) / r / n - 0.01, h: 0.15, n0: t / 2 - 0.1, n1: t / 2 + 0.09, kind: 'hood', dressed: true, arch: id }); }
      }
    }
    // a gable's coping: sloping stones up each side, on the steps' corners, meeting at the top
    if (run.gable) {
      const G = run.gable, y0 = G.body * ch, rise = G.half * Math.tan(G.slope), n = Math.max(3, Math.round(G.half / Math.cos(G.slope) / 0.8)), len = G.half / Math.cos(G.slope) / n;
      for (const side of [-1, 1]) for (let k = 0; k < n; k++) {
        // (each reaching a course down under the slope, over the steps' corners, so no saw edge shows under it)
        const f = (k + 0.5) / n, u = G.mid + side * G.half * (1 - f), y = y0 + rise * f - ch;
        stones.push({ run: run.id, c: -2, cu: u, cy: y, ang: Math.PI / 2 - side * G.slope, w: len - 0.02, h: ch * Math.cos(G.slope) + 0.3, n0: -t / 2 - 0.06, n1: t / 2 + 0.06, kind: 'skew', dressed: true, side, k });
      }
    }
  }
  return stones;
}

/**
 * What holds each stone up (exact, from the plan): a stone of the first course stands on the ground; any other is held
 * where its foot rests on a held stone of the course below, of any wall, or on an arch; an arch is held if the jambs it
 * springs from are, a gable's coping if the steps under it are. Returns each stone's share of its foot that rests on
 * something, and how many are unheld.
 *
 * As it stood (by default) a stone is held if any of its foot is. For a ruin (`keep`: which stones are left; `half`):
 * - a stone needs half its foot or more on something (a lintel or a sill both its ends);
 * - a face stone is also held where the core of the wall under it stands (bonded to it: so facing stands over a robbed
 *   hole);
 * - an arch stands only whole, every wedge stone left and both its jambs held; else only its springers stay, on a side
 *   whose jamb is held (set into the wall).
 */
export function supportOf(plan, stones, opts = {}) { const it = supportSteps(plan, stones, opts); let r; while (!(r = it.next()).done); return r.value; }
/** supportOf a little at a time: a generator that stops after each course (and every 40 stones in one), for a building
 * made over frames (world/ruins.js buildingSteps). */
export function* supportSteps(plan, stones, { keep = null, half = false } = {}) {
  const ch = plan.style.courseH, runs = Object.fromEntries(plan.runs.map((r) => [r.id, { ...r, g: geometry(r) }]));
  const on = (i) => !keep || keep[i];
  const byC = new Map(), arches = new Map(), skews = [];
  let top = 0;
  stones.forEach((s, i) => {
    if (s.c >= 0) { top = Math.max(top, s.c); if (on(i)) { if (!byC.has(s.c)) byC.set(s.c, []); byC.get(s.c).push(i); } }
    else if (s.c === -1) { if (!arches.has(s.arch)) arches.set(s.arch, []); arches.get(s.arch).push(i); }
    else if (on(i)) skews.push(i);
  });
  const inside = (s, x, z, e = 0.03) => { const [u, n] = runs[s.run].g.un(x, z); return u > s.a - e && u < s.b + e && n > s.n0 - e && n < s.n1 + e; };
  const inArch = (v, x, y, z) => { const [u, dn] = runs[v.run].g.un(x, z), du = u - v.cu, dy = y - v.cy, a = -(v.ang - Math.PI / 2), lx = du * Math.cos(a) - dy * Math.sin(a), ly = du * Math.sin(a) + dy * Math.cos(a); return Math.abs(lx) < v.w / 2 + 0.06 && ly > -0.06 && ly < v.h + 0.06 && dn > v.n0 - 0.03 && dn < v.n1 + 0.03; };
  const held = new Array(stones.length).fill(false), share = new Array(stones.length).fill(0);
  const archOpen = new Map(); for (const r of plan.runs) for (const o of r.openings) if (o.head !== 'flat') archOpen.set(`${r.id}:${o.u0.toFixed(2)}`, o);
  // (over an arch: the spandrel between its back and the course above, filled with rubble, carries what is laid on it;
  // a stone cut round the arch's back rests on it)
  const archList = [...arches.values()];
  const spandrel = (x, z, c) => archList.some((vs) => vs.some((j) => held[j] && [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].some((f) => inArch(stones[j], x, c * ch - 0.02 - f * (ch + 0.16), z))));
  for (let c = 0; c <= top; c++) {
    yield;
    const below = byC.get(c - 1) || [];
    for (const [id, vs] of arches) { // (an arch whose springing course this is)
      const o = archOpen.get(id), run = stones[vs[0]].run;
      if (o.c1 !== c) continue;
      const jamb = (u) => below.some((i) => held[i] && stones[i].run === run && u > stones[i].a && u < stones[i].b);
      const left = jamb(o.u0 - 0.1), right = jamb(o.u1 + 0.1), whole = left && right && vs.every(on), mid = (o.u0 + o.u1) / 2, r = (o.u1 - o.u0) / 2;
      for (const i of vs) {
        if (!on(i)) continue;
        const v = stones[i], springer = v.kind === 'voussoir' && (v.cu < mid ? left : right) && v.cy - c * ch < Math.max(0.3, r * 0.35); // (a hood mould's ends go with its arch)
        held[i] = whole || (half && springer); share[i] = held[i] ? 1 : 0;
      }
    }
    const here = byC.get(c) || [];
    let nh = 0;
    for (const i of here) {
      if (++nh % 40 === 0) yield;
      const s = stones[i], g = runs[s.run].g;
      if (c === 0) { held[i] = true; share[i] = 1; continue; }
      const pts = [0.12, 0.5, 0.88].map((f) => g.pos(s.a + (s.b - s.a) * f, (s.n0 + s.n1) / 2));
      const hit = pts.map(([x, z]) => below.some((j) => held[j] && inside(stones[j], x, z)) || spandrel(x, z, c));
      const n = hit.filter(Boolean).length;
      share[i] = n / 3;
      if (!half) { held[i] = n > 0; continue; }
      held[i] = s.kind === 'lintel' || s.kind === 'sill' ? hit[0] && hit[2] : n >= 2;
      if (!held[i] && s.kind === 'face' && s.n1 - s.n0 < runs[s.run].t - 0.05) { // (a face stone, bonded to the core: held where the wall's core under it stands)
        const mid = [0.12, 0.5, 0.88].map((f) => g.pos(s.a + (s.b - s.a) * f, 0)).map(([x, z]) => below.some((j) => held[j] && inside(stones[j], x, z)));
        held[i] = mid[1] && (mid[0] || mid[2]);
      }
    }
  }
  const chain = new Map();
  for (const i of skews) { // (a gable's coping stone: held if steps stand under both its ends and its middle, and one of them reaches up to it)
    const s = stones[i], side = Math.sign(Math.PI / 2 - s.ang), sl = Math.abs(Math.PI / 2 - s.ang), lo = s.cu + side * (s.w / 2) * Math.cos(sl);
    const step = (u, y) => { const cb = Math.floor(y / ch + 1e-6) - 1; return [cb, cb - 1].some((c) => (byC.get(c) || []).some((j) => held[j] && stones[j].run === s.run && u > stones[j].a - 0.15 && u < stones[j].b + 0.15)); };
    const up = s.cu - side * (s.w / 2) * Math.cos(sl), dy = (s.w / 2) * Math.sin(sl);
    const meets = (u, y) => (byC.get(Math.ceil((y - 0.1) / ch) - 1) || []).some((j) => held[j] && stones[j].run === s.run && u > stones[j].a - 0.15 && u < stones[j].b + 0.15);
    // (and the coping runs up from the eaves: one stands only on the one below it)
    const prev = s.k ? chain.get(`${s.run}|${s.side}|${s.k - 1}`) : true;
    held[i] = !!prev && step(s.cu, s.cy) && step(lo, s.cy - dy) && step(up, s.cy + dy) && (meets(s.cu, s.cy) || meets(lo, s.cy - dy) || meets(up, s.cy + dy));
    chain.set(`${s.run}|${s.side}|${s.k}`, held[i]);
    share[i] = held[i] ? 1 : 0;
  }
  let unheld = 0; stones.forEach((_, i) => { if (on(i) && !held[i]) unheld++; });
  return { held, share, unheld };
}
