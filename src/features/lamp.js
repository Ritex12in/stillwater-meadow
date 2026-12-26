// A light in your hand for the dark hours (L). At first a torch: a length of wood, which burns for one night. Later the
// lantern you make at the workbench: it does not run out, and lights itself every evening until you put it out. Its light is
// one of the twelve lamps the land is lit by (core/atmosphere.js), in the place of the one furthest off, so no frame is any
// dearer for it. While your hands are busy, or you ride, the lantern hangs at your belt and shines on.
import * as THREE from 'three';
import { hooks } from '../core/state.js';
import { damp } from '../core/math.js';
import { std, weatherize, glowTex } from '../core/materials.js';
import { player, hero } from '../characters/player.js';
import { reach } from '../characters/couple.js';
import { Shape } from '../world/curioshapes.js';
import { cur } from '../systems/time.js';
import { activity } from '../systems/activity.js';
import { bindKey, registerAction } from '../systems/actions.js';
import { coarsePointer as touch, say } from '../core/env.js';
import { store, saveSoon } from '../systems/save.js';
import { recipe } from '../systems/recipes.js';
import { have, takeOf } from '../systems/items.js';
import { burst } from '../systems/audio.js';
import { friend } from './friend.js';
import { toast } from '../ui/hud.js';
import { registerCommand } from '../ui/console.js';

/** How long one length of wood burns, in hours of the game. */
const NIGHT = 10;
/** `own`: you have made the lantern; `on`: a light is wanted when it is dark; `left`: hours still in the torch. */
const mine = () => store.lamp || (store.lamp = { own: false, on: false, left: 0 });
const dark = () => cur.eve > 0.04;
let lit = 0, hold = 0, swing = 0, clock = 0, offer = 0, was = true;
const spot = new THREE.Vector3(0, -1e4, 0), P = new THREE.Vector3(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), E = new THREE.Euler(), rows = [];

/** The lamps the land is lit by, with yours among them in place of the one furthest from you. */
export function withLamp(spots) {
  if (lit < 0.02) return spots;
  let far = -1, at = spots.length; rows.length = 0; for (const s of spots) { const d = (s.x - spot.x) ** 2 + (s.z - spot.z) ** 2; if (spots.length > 11 && d > far) { far = d; at = rows.length; } rows.push(s); }
  rows[at] = spot; return rows;
}
/** For tests: how it stands. */
export const lampView = () => ({ ...mine(), lit: +lit.toFixed(2), inHand: hold > 0.5, x: spot.x, y: spot.y, z: spot.z });

// ── the two of them, made in code; each hangs or stands from the hand that holds it ──
let made = null, shown = null;
function build() {
  const wood = weatherize(std('#ffffff', { vertexColors: true, roughness: 0.8 }), 'std'), glow = () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffbe74', transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); return s; };
  const lantern = new THREE.Group(), L = new Shape(false, 5), iron = '#4a4038', plain = { foot: false };
  L.add(new THREE.TorusGeometry(0.026, 0.0045, 5, 12), iron, [0, -0.014, 0], undefined, 1, plain);
  L.turned([[0.012, 0.075], [0.016, 0.06], [0.034, 0.045], [0.072, 0.008], [0.072, 0]], 6, iron, [0, -0.115, 0], [0, 0.52, 0], 1, plain);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.52; L.stick([Math.cos(a) * 0.053, -0.262, Math.sin(a) * 0.053], [Math.cos(a) * 0.053, -0.112, Math.sin(a) * 0.053], 0.005, 0.005, 4, iron, plain); }
  L.post(0.066, 0.06, 0.022, 6, iron, [0, -0.284, 0], [0, 0.52, 0], plain); L.lit(() => L.post(0.047, 0.047, 0.15, 6, (x, y) => (y > 0.1 ? '#ffd79a' : y > 0.04 ? '#ffe9bd' : '#ffcf8a'), [0, -0.263, 0], [0, 0.52, 0], { foot: false, jit: 0.05 }));
  const G = L.build(), pane = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, emissive: '#ffb04a', emissiveIntensity: 0 }), body = new THREE.Mesh(G.still, wood); body.castShadow = true;
  const lg = glow(); lg.position.y = -0.19; lg.scale.set(1.5, 1.5, 1); lantern.add(body, new THREE.Mesh(G.lit, pane), lg);
  const torch = new THREE.Group(), T = new Shape(false, 9);
  T.stick([0, -0.2, 0], [0.004, 0.2, 0.004], 0.014, 0.019, 6, '#8a6038', plain); T.stick([0.004, 0.2, 0.004], [0, 0.3, 0], 0.023, 0.03, 6, (x, y) => (y > 0.05 ? '#17110f' : '#3a261a'), plain);
  const stick = new THREE.Mesh(T.build().still, wood); stick.castShadow = true;
  const fire = new THREE.Group(), hot = (pts, c) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(Math.max(0.0005, x), y)), 6), new THREE.MeshBasicMaterial({ color: c, fog: false }));
  fire.add(hot([[0, -0.02], [0.034, 0.012], [0.043, 0.055], [0.03, 0.115], [0.011, 0.185], [0, 0.23]], '#ff8a2a'), hot([[0, 0], [0.046, 0.02], [0.05, 0.045], [0.026, 0.09], [0, 0.135]], '#ffd36a')); fire.position.y = 0.27; fire.children[1].scale.setScalar(0.97);
  const tg = glow(); tg.position.y = 0.36; tg.scale.set(2, 2, 1); torch.add(stick, fire, tg);
  for (const g of [lantern, torch]) g.rotation.order = 'YXZ';
  return { lantern, torch, pane, fire, glows: [lg.material, tg.material] };
}
function show(which) {
  if (which && !made) made = build(); const g = which ? made[which] : null;
  if (shown && shown !== g && shown.parent) shown.parent.remove(shown); shown = g;
}

function press() {
  const s = mine();
  if (s.on) { s.on = false; burst(player.x, player.z, { vol: 0.05, type: 'lowpass', freq: 700, attack: 0.02, release: 0.25 }); saveSoon(); return; }
  if (!dark()) { if (s.own) { s.on = true; saveSoon(); } toast(s.own ? 'Your lantern will light itself when it gets dark.' : 'You can see well enough without a torch.', 3); return; }
  if (!s.own && s.left <= 0) { if (!have('wood')) { toast('A torch takes one wood.', 3); return; } takeOf('wood', 1); s.left = NIGHT; }
  s.on = true; offer = 0; burst(player.x, player.z, { vol: 0.09, type: 'bandpass', freq: 1500, q: 0.6, attack: 0.05, release: 0.5 }); saveSoon();
}

export function initLamp() {
  recipe({ id: 'lantern', name: 'Lantern', says: `Lights itself when it gets dark, and does not run out.${say(' L puts it out.', '')}`, sort: 'tool', at: 'bench', cost: { steel: 2, cloth: 1 }, hours: 0.5, hidden: () => mine().own, picture: () => { if (!made) made = build(); const g = new THREE.Group(), l = made.lantern.clone(); l.position.y = 0.285; l.children[2].visible = false; g.add(l); return g; },
    made: () => { Object.assign(mine(), { own: true, on: true }); saveSoon(); toast(`A lantern. It lights itself when it gets dark${say('; L puts it out', '')}.`, 5); return true; } });
  bindKey('KeyL', press);
  // (offered for a while each evening, and no longer: you know it by then. By touch there is no other way to it)
  registerAction({ id: 'lamp', key: 'KeyL', keyLabel: 'L', score: () => -30, available: () => dark() && !mine().on && (offer > 0 || touch) && activity.free && (mine().own || mine().left > 0 || have('wood') > 0), label: () => (mine().own ? 'Light your lantern' : mine().left > 0 ? 'Light the torch again' : 'Light a torch (1 wood)'), run: press });
  if (touch) registerAction({ id: 'lamp-out', key: 'lamp-out', keyLabel: '', idle: true, score: () => -95, available: () => dark() && mine().on && activity.free, label: () => (mine().own ? 'Put the lantern out' : 'Put the torch out'), run: press }); // (what L does)
  hooks.pose.push((dt) => {
    const free = activity.free && !player.mode && !player.ride && !player.seat && !player.asleep && !(friend && friend.st.hold > 0.2); hold = damp(hold, lit > 0.05 && free ? 1 : 0, 9, dt);
    if (lit < 0.02) { show(null); return; }
    const own = mine().own, belt = hold < 0.12; show(own ? 'lantern' : belt ? null : 'torch'); if (!shown) return;
    if (!belt) { hero.root.updateMatrixWorld(true); if (own) P.set(-0.27, 0.85, 0.23); else P.set(-0.27, 0.95, 0.24); hero.chest.localToWorld(P.setY(P.y - hero.dims.hip)); reach(hero, 0, P, hold); }
    const to = belt ? hero.chest : hero.hands[0]; if (shown.parent !== to) to.add(shown); // (you may have changed your clothes: another figure, with hands of its own)
    shown.position.set(...(belt ? [-0.2, 0.1, 0.05] : [0, 0, 0])); shown.scale.setScalar(belt ? 0.85 : 1);
    // a lantern hangs straight down and swings as you go; a torch stands up, leaning a little outward
    clock += dt; swing = damp(swing, Math.min(1, player.move || 0), 3, dt); hero.root.getWorldQuaternion(R); Q.setFromEuler(own ? E.set(Math.sin(clock * 9) * 0.13 * swing, 0, Math.sin(clock * 4.5) * 0.09 * swing) : E.set(0.16 - 0.1 * swing, 0, 0.2)); to.getWorldQuaternion(shown.quaternion).invert().multiply(R).multiply(Q);
  });
  hooks.frame.push((dt, t) => {
    const s = mine(), night = dark(), go = s.on && night && !activity.is('rest'); if (night !== was) { was = night; offer = night ? 16 : 0; } if (night && offer > 0) offer -= dt;
    if (go && !s.own && (s.left -= dt / 50) <= 0) { s.left = 0; s.on = false; toast('The torch has burnt down.', 3); saveSoon(); }
    if (!night && s.on && !s.own) s.on = false; // (put out in the morning: what is left of it burns another evening)
    lit = damp(lit, go ? 1 : 0, go ? 4 : 7, dt); if (lit < 0.02) { spot.y = -1e4; return; }
    const flick = 1 + Math.sin(t * 11) * 0.05 + Math.sin(t * 17.3) * 0.04 + Math.sin(t * 5.1) * 0.04;
    if (shown && shown.parent) { shown.updateWorldMatrix(true, false); P.set(0, s.own ? -0.19 : 0.36, 0).applyMatrix4(shown.matrixWorld); } else P.set(player.x, player.y + 1, player.z);
    spot.set(P.x, P.y + (1 - lit) * 8 + (s.own ? 0 : (flick - 1) * 3), P.z); // (how bright it is goes by how near it is: core/atmosphere.js)
    if (!made) return; made.pane.emissiveIntensity = lit * 1.5 * (1 + (flick - 1) * 0.4); made.glows.forEach((m) => { m.opacity = lit * 0.5 * cur.eve * flick; }); made.fire.scale.set(0.8 + 0.2 * lit, lit * (0.9 + (flick - 1) * 2.4), 0.8 + 0.2 * lit); made.fire.rotation.y = t * 1.7;
  });
  registerCommand('lamp', 'lamp torch | lamp lantern | lamp off: a light in your hand', (a) => { const s = mine(), q = (a[0] || '').toLowerCase(); if (q === 'off') s.on = false; else if (q === 'lantern' || q === 'torch') Object.assign(s, { own: q === 'lantern', left: q === 'torch' ? NIGHT : 0, on: true }); return `${s.own ? 'The lantern' : 'A torch'}: ${s.on ? 'on' : 'off'}${s.own ? '' : `, ${s.left.toFixed(1)} hours left`}${s.on && !dark() ? ' (it is not dark)' : ''}.`; });
}
