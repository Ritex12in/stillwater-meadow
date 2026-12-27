// Flowers (G): their seeds go into your backpack, to be sown (features/sowing.js), or taken along to the land the rocket brings you to (features/crew.js counts them).
// Flowers grow wherever the land says (world/wilds.js, square by square); the ones near you are
// kept here. Picked flowers grow back after a few minutes; there are fewer in autumn and none in winter.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { lerp, smooth, turnTo } from '../core/math.js';
import { coarsePointer } from '../core/env.js';
import { wayFrom } from '../core/fold.js';
import { yearOf } from '../core/shape.js';
import { glowTex } from '../core/materials.js';
import { STEM_H } from '../world/detail.js';
import { clock } from '../core/clock.js';
import { hooks, seasonState, world } from '../core/state.js';
import { player, hero } from '../characters/player.js';
import { activity } from '../systems/activity.js';
import { registerAction } from '../systems/actions.js';
import { store } from '../systems/save.js';
import { toast } from '../ui/hud.js';
import { itemKind, add, roomFor } from '../systems/pack.js';
import { ICONS } from '../ui/icons.js';
import { flowerColour, flowerName } from '../world/vegetation.js';
import { flown } from '../systems/flown.js';
import { flowersOut } from '../core/year.js';
import { coldAt, height, moistAt, groveAt, biomesAt, snowCold, treeless, highGround, walkable } from '../core/shape.js';
import { wayTo } from './discovery.js';

const REGROW = 240;
/** How far off a flower may stand to be picked, before you and behind you (m), and from how far you need not step nearer first. */
const REACH = 1.9, BEHIND = 0.9, HAND = 0.75;
let debugView = () => [];
/** For tests: every flower with whether it is currently shown. */
export const flowerView = () => debugView();
itemKind('flower', {
  name: (it) => `${flowerName(it.key)} seeds`, max: 32, holdable: true,
  icon: (it) => ICONS.flower(it.list && it.list.length ? it.list[it.list.length - 1] : '#' + flowerColour(+it.key).getHexString()),
  detail: (it) => `Seeds of ${it.n} ${it.n === 1 ? 'flower' : 'flowers'}. Sow them on open ground, and they bloom in about three days${flown() ? '' : ', or take them along in the rocket, for the new land'}.`,
});
/** A name for the kind of country at a spot, for the log. */
export function countryName(x, z) {
  const h = height(x, z), c = coldAt(x, z, h), w = moistAt(x, z), B = biomesAt(x, z, h);
  if (B.enchanted > 0.5) return 'the enchanted wood';
  if (B.desert > 0.5) return 'the desert';
  if (B.swamp > 0.5) return 'the swamp';
  if (groveAt(x, z) > 0.6) return 'a blossom grove';
  if (snowCold(c, w) > 0.55) return 'the snowfields';
  if (treeless(c) > 0.5) return highGround(h) > 0.3 ? 'the bare heights' : 'the tundra';
  if (c < -0.25) return w < 0.42 ? 'the warm dry hills' : 'the warm woods';
  if (w < 0.4) return 'the heath';
  if (w > 0.6) return 'the lush woods';
  return 'the meadows';
}

export function initFlowers() {
  // `items`: the flowers of the squares near you (they change as you walk); `shown`: those of them
  // standing just now. A picked flower is remembered by its name until it has grown back, so it
  // stays picked while you are away and its square is forgotten and grown again.
  let items = world.picks || [], shown = [], lastFrac = -1, lastCool = false, nearFlower = null, nearDist = 9;
  const picked = new Map();
  const redraw = () => {
    const now = clock.elapsed, s = seasonState.season, cool = seasonState.cooling;
    for (const [id, t] of picked) if (now - t > REGROW) picked.delete(id);
    shown = (world.sown ? items.concat(world.sown.up) : items).filter((it) => it.keep < flowersOut(it.chill || 0, s, cool, yearOf(it)) && !picked.has(it.id)); // (each by its own place's season)
    world.picksDropped = world.drawPicks ? world.drawPicks(world.sown ? shown.concat(world.sown.young) : shown) : 0; // (those of a bed that are still small cannot be picked yet)
    lastFrac = s; lastCool = cool;
  };
  world.refreshPicks = () => { redraw(); scan(); }; world.setPicks = (list) => { items = list; redraw(); scan(); }; // (looked for at once: the flowers about you are laid anew as you walk, and the offer was gone each time for a tenth of a second)
  debugView = () => { const up = new Set(shown); return (world.sown ? items.concat(world.sown.up) : items).map((it) => ({ id: it.id, x: it.x, z: it.z, shown: up.has(it), kind: it.kind })); };
  /** Once a second: redraw if the season has taken or given flowers, or a picked one has grown back. */
  const refresh = () => {
    let due = Math.abs(seasonState.season - lastFrac) > 0.002 || seasonState.cooling !== lastCool;
    if (!due) for (const t of picked.values()) if (clock.elapsed - t > REGROW) { due = true; break; }
    if (due) redraw();
  };
  redraw();

  const scan = () => {
    nearFlower = null; nearDist = 9; let least = Infinity; const fx = Math.sin(player.rot), fz = Math.cos(player.rot);
    for (const it of shown) {
      const dx = it.x - player.x, dz = it.z - player.z, d = Math.hypot(dx, dz); if (d > REACH) continue;
      const c = (dx * fx + dz * fz) / (d || 1); if (c < 0.2 && d > BEHIND) continue;
      if (d - c * 0.4 < least) { least = d - c * 0.4; nearFlower = it; nearDist = d; } // (of two, the one you look at)
    }
  };
  /** Its seeds go into the backpack. */
  const pickIt = (f) => {
    if (!add('flower', f.kind, '#' + f.color.getHexString())) return;
    picked.set(f.id, clock.elapsed);
    redraw();
    player.pickT = 0.6;
    if (!store.pickedOnce) {
      store.pickedOnce = true;
      toast('You shake its seeds into your backpack (I). Sow them on open ground, here or where the rocket takes you.', 5);
    }
    scan();
  };
  let going = null; // (a step or two to one: { f, t })

  // The carpets of small flowers are not for picking, and nothing about them says so: G among them, with none in reach that can be picked, says it, and for some
  // seconds there is a glint over those that can, or the way to the nearest.
  const glints = []; let glintT = 0, saidAt = -9;
  const showThem = () => {
    if (clock.elapsed - saidAt < 3) return; saidAt = clock.elapsed;
    const by = shown.map((f) => ({ f, d: Math.hypot(f.x - player.x, f.z - player.z) })).sort((a, b) => a.d - b.d), near = by.filter((q) => q.d < 16).slice(0, 12), one = by[0];
    if (!one) { toast('No flower with seeds here.', 3); return; }
    if (!near.length) { toast(`Only the tall flowers have seeds. The nearest stand to the ${wayTo(player.x, player.z, one.f.x, one.f.z)}, ${Math.round(wayFrom(player.x, player.z, one.f.x, one.f.z).far / 5) * 5} m away.`, 4.5); return; }
    toast('Only the tall flowers have seeds: those with a glint over them now.', 4.5); glintT = 6;
    near.forEach(({ f }, i) => {
      const s = glints[i] || (glints[i] = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#fff3c4', transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending })));
      if (!s.parent) scene.add(s); s.position.set(f.x, f.y + STEM_H * f.s * 1.25 + 0.1, f.z); s.userData.id = f.id; s.visible = true;
    });
    for (let i = near.length; i < glints.length; i++) glints[i].visible = false;
  };
  const glow = (dt) => {
    if (glintT <= 0) return; glintT -= dt;
    glints.forEach((s, i) => { if (!s.visible) return; if (glintT <= 0 || picked.has(s.userData.id)) { s.visible = false; return; } const k = smooth(0, 1, glintT) * smooth(6, 5.4, glintT), w = 0.5 + 0.5 * Math.sin(clock.elapsed * 5 + i * 1.7); s.material.opacity = k * (0.55 + 0.45 * w); s.scale.setScalar(0.55 + 0.25 * w); });
  };

  registerAction({ id: 'pick-none', key: 'KeyG', keyLabel: 'G', score: () => -99, quiet: () => true, available: () => activity.free && !coarsePointer && !player.mode && !going, label: () => 'Take flower seeds', run: showThem });
  registerAction({
    id: 'pick', key: 'KeyG', keyLabel: 'G', light: true, score: () => (nearDist < 0.7 ? 20 : 0), // standing on a flower picks it
    available: () => activity.free && !!nearFlower,
    disabled: () => !!nearFlower && !roomFor('flower', nearFlower.kind),
    label: () => (nearFlower && !roomFor('flower', nearFlower.kind) ? 'Backpack is full' : 'Take flower seeds'),
    run: () => {
      const f = nearFlower; if (!f || going) return; if (nearDist <= HAND) { pickIt(f); return; }
      const to = nearDist - 0.5, x = player.x + ((f.x - player.x) / nearDist) * to, z = player.z + ((f.z - player.z) / nearDist) * to; if (walkable(x, z)) player.slide = { x, z, minY: -99, walk: true };
      going = { f, t: to / 3.2 + 0.06 };
    },
  });

  let refreshIn = 0, scanIn = 0;
  hooks.frame.push((dt) => {
    glow(dt);
    if (going) { const { f } = going; player.rot = turnTo(player.rot, Math.atan2(f.x - player.x, f.z - player.z), dt * 10); if ((going.t -= dt) <= 0) { going = null; if (activity.free && shown.includes(f) && Math.hypot(f.x - player.x, f.z - player.z) < 1.3) pickIt(f); } }
    refreshIn -= dt;
    if (refreshIn <= 0) { refresh(); refreshIn = 1; }
    scanIn -= dt;
    if (scanIn <= 0) { scan(); scanIn = 0.1; }
  });

  // crouch to pick
  hooks.pose.push((dt) => {
    if (player.pickT > 0) {
      player.pickT = Math.max(0, player.pickT - dt);
      const e = Math.sin((1 - player.pickT / 0.6) * Math.PI);
      hero.body.rotation.x += 0.7 * e;
      hero.body.position.y -= 0.14 * e;
      hero.elbows[1].rotation.x = lerp(hero.elbows[1].rotation.x, -0.15, e);
      hero.arms[1].rotation.x = lerp(hero.arms[1].rotation.x, -1.3, e); hero.arms[1].rotation.y *= 1 - e;
    }
  });
}
