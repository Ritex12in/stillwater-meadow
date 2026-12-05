// Ruins a building by rule (docs/ruins.md, step 3): plain data, no drawing. From the stones of a building as it stood
// (world/masonry.js) and an age (0 as built, 1 long fallen) it says which stones are left, which fell (and so lie in a
// heap at the wall's foot) and which were carried away, and how deep the ground has risen against the walls.
// - Weather: each wall keeps a broken top line, lower and more ragged with age, with breaches cut down into it; above
//   it the stones have gone, and near it many. Gable ends and stair turrets often stand taller than the walls between; a chimney stack taller still.
//   Here and there a face stone has dropped out, showing the core.
// - Robbing: people took the good facing stone they could reach, 0.4 to 3 m up, the dressed stone most, in patches;
//   the core behind is left bare.
// - Then what is left must be held up (masonry.js supportOf, the ruin's rule): what is not falls, with all on it.
import { mulberry32 } from '../core/math.js';
import { supportSteps } from './masonry.js';

/** A site's ruin's age, from its building's number: from fairly whole to nearly gone. */
export const ageOf = (plan) => 0.3 + 0.7 * mulberry32((plan.seed ^ 0x0a9e) >>> 0)();

/** A smooth wobble along a wall, -1..1, its bumps about `step` metres apart. */
function wobble(R, len, step) {
  const k = Math.ceil(len / step) + 2, v = Array.from({ length: k }, () => R() * 2 - 1);
  return (u) => { const x = Math.max(0, u) / step, i = Math.min(k - 2, Math.floor(x)), f = x - i, s = (1 - Math.cos(f * Math.PI)) / 2; return v[i] * (1 - s) + v[i + 1] * s; };
}

/** The ruin of a building's stones at an age: { keep, fell, robbed, bury }, keep and fell per stone. */
export function decay(plan, stones, age) { const it = decaySteps(plan, stones, age); let r; while (!(r = it.next()).done); return r.value; }
/** decay a little at a time: a generator that stops every 150 stones and through the support pass (world/ruins.js
 * buildingSteps makes a building over frames). The same ruin as decay(). */
export function* decaySteps(plan, stones, age) {
  const keep = stones.map(() => true), fell = stones.map(() => false), robbedBy = stones.map(() => false);
  if (!(age > 0)) return { keep, fell, robbed: 0, bury: 0 };
  const R = mulberry32((plan.seed ^ 0xdeca) >>> 0), ch = plan.style.courseH, r = (a, b) => a + (b - a) * R();
  const lines = {}, rob = {};
  for (const run of plan.runs) {
    const H = (Math.max(...stones.filter((s) => s.run === run.id && s.c >= 0).map((s) => s.c)) + 1) * ch;
    let stand = 1 - age * r(0.3, 0.9);
    if ((run.gable || run.kind === 'arc') && R() < 0.5) stand = Math.max(stand, 1 - age * r(0, 0.3)); // (a gable end, a turret, standing)
    const big = wobble(R, run.len, r(1.5, 3)), small = wobble(R, run.len, 0.6), amp = age * r(0.5, 1.6);
    const dips = Array.from({ length: Math.floor(age * R() * 2.6) }, () => ({ u: r(0, run.len), w: r(0.8, 1.8), d: age * r(0.4, 1) * H }));
    lines[run.id] = (u) => H * stand + amp * big(u) + 0.35 * amp * small(u) - dips.reduce((m, q) => m + q.d * Math.exp(-(((u - q.u) / q.w) ** 2)), 0);
    if (run.stack) { // (a chimney stack, the last of a house to stand: its column kept nearly whole)
      const wall = lines[run.id], st = run.stack, keepTo = H * (1 - age * r(0, 0.22));
      lines[run.id] = (u) => (Math.abs(u - st.u) < st.w / 2 + 0.05 ? Math.max(wall(u), keepTo) : wall(u));
    }
    rob[run.id] = { much: Math.min(1, age * r(0.3, 1.8)), patch: wobble(R, run.len, r(1, 2.5)) };
  }
  for (let i = 0; i < stones.length; i++) {
    if (i % 150 === 149) yield;
    const s = stones[i], slant = s.c < 0, u = slant ? s.cu : (s.a + s.b) / 2, y0 = slant ? s.cy : s.c * ch, y1 = slant ? s.cy + s.h : y0 + ch;
    const line = lines[s.run](u) + (R() - 0.5) * ch;
    // weather: gone above the broken top, and many near it; a face stone dropped out here and there
    if (y1 > line || (y1 > line - 0.5 && R() < 0.2 * age) || (s.kind === 'face' && R() < 0.05 * age * (0.4 + y0 / 6))) { keep[i] = false; fell[i] = true; continue; }
    // robbing: facing within reach, in patches; the core left (a through-stone of a thin wall taken less)
    const B = rob[s.run], through = s.n1 - s.n0 > plan.runs.find((q) => q.id === s.run).t - 0.05;
    if (!slant && s.kind !== 'core' && y0 > 0.4 && y0 < 3) {
      const want = s.dressed ? (s.kind === 'jamb' ? 0.5 : 1) : through ? 0.25 : 0.85;
      if (R() < B.much * want * Math.min(1, Math.max(0, B.patch(u) * 1.2 + 0.5))) { keep[i] = false; robbedBy[i] = true; }
    }
  }
  // then what is left must stand: what is not held up falls
  const sp = yield* supportSteps(plan, stones, { keep, half: true });
  stones.forEach((_, i) => { if (keep[i] && !sp.held[i]) { keep[i] = false; fell[i] = true; } });
  // a narrow stack left standing free is cut down to 3 m (the owner, 2026-12-06), and what it held falls with it
  yield;
  if (capStacks(plan, stones, keep, fell)) { const sp2 = yield* supportSteps(plan, stones, { keep, half: true }); stones.forEach((_, i) => { if (keep[i] && !sp2.held[i]) { keep[i] = false; fell[i] = true; } }); }
  return { keep, fell, robbed: robbedBy.filter(Boolean).length, bury: age * r(0.15, 0.6) };
}

/** How high (m) a narrow stack may stand; how narrow (m) is narrow; how wide (m) the wall must have been laid. */
const CAP = 3, NARROW = 0.75, WIDE = 1.5;
/**
 * Narrow stacks capped (docs/ruins.md): a stone above CAP is taken where what is left of its wall at its course is
 * under NARROW wide though laid WIDE or wider there, and stays that narrow 1.5 m or more down (a column, not a stone
 * left on a ragged top), with nothing wider standing on it (not a pier still carrying wall), away from a wall's ends
 * (a corner is bonded to the next wall) and from a chimney stack (kept standing on purpose). A gable's peak or a
 * merlon, laid narrow, is never taken. No random numbers: the ruin is otherwise the same. Returns how many it took.
 */
function capStacks(plan, stones, keep, fell) {
  const ch = plan.style.courseH, key = (r, c) => r * 1000 + c, built = new Map(), left = new Map(), topC = {};
  const merge = (list) => { list.sort((p, q) => p[0] - q[0]); const out = []; for (const [a, b] of list) { const m = out[out.length - 1]; if (m && a < m[1] + 0.05) m[1] = Math.max(m[1], b); else out.push([a, b]); } return out; };
  stones.forEach((s, i) => {
    if (s.c < 0) return;
    const k = key(s.run, s.c); topC[s.run] = Math.max(topC[s.run] ?? -1, s.c);
    if (!built.has(k)) built.set(k, []); built.get(k).push([s.a, s.b]);
    if (keep[i]) { if (!left.has(k)) left.set(k, []); left.get(k).push([s.a, s.b]); }
  });
  for (const m of [built, left]) for (const [k, l] of m) m.set(k, merge(l));
  const runs = Object.fromEntries(plan.runs.map((r) => [r.id, r]));
  const span = (m, r, c, a, b) => (m.get(key(r, c)) || []).find(([p, q]) => p <= a + 1e-6 && q >= b - 1e-6);
  let cut = 0;
  stones.forEach((s, i) => {
    if (!keep[i] || s.c < 0 || (s.c + 1) * ch <= CAP) return;
    const r = runs[s.run], L = span(left, s.run, s.c, s.a, s.b), B = span(built, s.run, s.c, s.a, s.b);
    if (!L || !B || L[1] - L[0] >= NARROW || B[1] - B[0] < WIDE) return;
    if (r.kind !== 'arc' && (L[0] < 0.5 || L[1] > r.len - 0.5)) return;
    if (r.stack && Math.abs((s.a + s.b) / 2 - r.stack.u) < r.stack.w / 2 + 0.1) return;
    for (let c = s.c + 1; c <= topC[s.run]; c++) if ((left.get(key(s.run, c)) || []).some(([p, q]) => q > L[0] && p < L[1] && q - p >= NARROW)) return;
    let d = 1, I = L;
    for (let c = s.c - 1; c >= 0; c--) { const n = (left.get(key(s.run, c)) || []).find(([p, q]) => q > I[0] + 0.05 && p < I[1] - 0.05); if (!n || n[1] - n[0] >= NARROW) break; d++; I = n; }
    if (d * ch < 1.5) return;
    keep[i] = false; fell[i] = true; cut++;
  });
  return cut;
}
