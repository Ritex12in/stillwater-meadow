// The girl: a friend who lives in the meadow.
//   On her own she strolls round the lake, stops to look about, and waves when you come near.
//   C  say hi, then talk: a line in a speech bubble, about the hour, the weather and what you've done.
//   X  walk together: she takes your hand and walks beside you. While you are together she sits by
//      you on the bench (or on the grass beside a chair or log), lies down to watch the stars with
//      you, and stands by while you fish, cheering a catch. X again and she goes her own way.
//   A lit campfire draws her over to sit by it.
// She keeps out of the water and steps aside if you walk into her; out on the frozen lake only with you
// (alone, or if the ice thaws, she heads back to the shore). Far away she isn't posed or drawn.
// On a machine that seats two she is posed by it (systems/ride.js); `st.dancing` says so.
// Her wandering draws from its own random stream.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { coarsePointer } from '../core/env.js';
import { TAU, clamp, damp, lerp, turnTo, mulberry32 } from '../core/math.js';
import { SPAWN, DOCK_A, lakePoint, lakeAt, rawHeight, groundAt, animalWalkable, walkable, onIce, onDock, nearestShore, ICE_Y } from '../core/shape.js';
import { placeOf, spotOf } from '../core/fold.js';
import { whenNear } from '../core/footing.js';
import { hooks, pushOut, world, seasonState, seats } from '../core/state.js';
import { windU } from '../core/materials.js';
import { makeKid, KIDS, moveAttachments } from '../characters/kid.js';
import { poseKid, poseExtras, gesture, STRIDE_RATE } from '../characters/kidpose.js';
import { player, hero } from '../characters/player.js';
import { animals } from '../characters/animals.js';
import { dwell, settle, farOff } from '../characters/dwell.js';
import { activity } from '../systems/activity.js';
import { registerAction } from '../systems/actions.js';
import { flown } from '../systems/flown.js';
import { camState } from '../systems/input.js';
import { store, saveSoon, onSave } from '../systems/save.js';
import { has, count } from '../systems/pack.js';
import { cur, solar, timeCtl } from '../systems/time.js';
import { wx } from '../systems/weather.js';
import { fenceAhead } from '../world/pathside.js';
import { toast } from '../ui/hud.js';
import { fireNear } from './campfire.js';
import { wave } from './greeting.js';

const WALK = 1.7, RUN = 5.6, GREET = 4.2, TALK = 3.4, SHOW = 95, POSE = 60, SIDE = 0.62, FIRE_R = 2.5, CALL = 16; // (CALL: from so far off she comes when you ask her along)

export let friend = null;
/** Poses to lay over hers, once hers is set (eating, shivering): `fn(kid, dt, t)`. And what else she may have to say when you talk to her: `fn()` gives a line, or null; the first there is comes before all others. */
export const friendPose = [], friendLines = [];
const moods = new Map();
/** With what face she says some lines ('worried', 'think', 'sad', 'calm', 'yawn': characters/kid.js): all others go with whatever she is doing, mostly a laugh. (She spoke of the end of the world waving, her eyes shut with joy.) */
export const saidWith = (mood, lines) => { for (const l of [].concat(lines)) moods.set(l, mood); };
const FOG = 'There you are! I could hardly see you in this fog.'; saidWith('happy', FOG);
/** By the sun, for the stars may be hidden: is it night, and is it evening, not dawn (the sun still in the west, `cur.eve` only says that it is low)? */
const dark = () => solar.sunElev < -10, evening = () => cur.eve > 0.5 && !dark() && timeCtl.hour > 12;
/** What she says on waking beside you, one after the other. */
const WAKING = ['Good morning! I dreamt we were flying.', 'Good morning! You talked in your sleep. Something about rope.', 'Good morning! One more minute. No? No.', 'Good morning! I was awake first. I counted your hiccups.', 'Good morning! An owl asked me something all night, and I did not know the answer.', 'Good morning! My hair has grass in it. Leave it, it is warm.'];
export function morningWords() { const F = store.friend || {}, n = F.mornings = (F.mornings || 0) + 1; return wx.cover > 0.35 ? (n % 2 ? 'Good morning! Is there still some fire?' : 'Good morning! My nose is frozen. Is it still there?') : WAKING[(n - 1) % WAKING.length]; }
/** For tests: where she is and what she is doing. */
export const friendView = () => friend && { x: friend.st.x, z: friend.st.z, state: friend.st.state, mode: friend.st.mode, wave: friend.st.wave, together: friend.st.together,
  hold: friend.st.hold, sit: friend.st.sitAmt, ground: friend.st.ground, lie: friend.st.lie, gest: friend.st.gest, said: friend.bubbleText() };
/** Is she within `range` of you (for other features' actions)? */
export const friendNear = (range = 2.6) => !!friend && Math.hypot(friend.st.x - player.x, friend.st.z - player.z) < range;
/** Where she is, for the map and the compass: `{ x, z, name, near }` (near: she walks at your hand, or rides with you); null on a planet where you have not met yet. */
export const friendSpot = () => { const F = flown(); return friend && !(F && !F.friend && !F.said) ? { x: friend.st.x, z: friend.st.z, name: 'Your friend', near: friend.st.together || friend.st.dancing } : null; };
let setRigFn = () => {};
/** Change her clothes: another rig takes over. */
export const setFriendRig = (k) => setRigFn(k);

export function initFriend() {
  const r = mulberry32(90417);
  let k = makeKid(KIDS.girl);
  scene.add(k.root);
  store.friend = store.friend || {};
  onSave((s) => { s.friend = Object.assign({}, store.friend); });
  // she starts a little way along the shore from where you do
  let home = lakePoint(DOCK_A, 1.28); const other = { x: SPAWN.x + 6, z: SPAWN.z + 3 }, away = farOff(home), there = placeOf(other.x, other.z);
  if (!away && !animalWalkable(home.x, home.z)) home = other;
  const st = { x: home.x, z: home.z, y: (away ? rawHeight : groundAt)(home.x, home.z), rot: r() * TAU, move: 0, phase: 0, sitAmt: 0, seatTop: 0.44, petAmt: 0, idleT: 0, turn: 0, t: 0, dancing: false, rescue: null,
    state: 'idle', mode: 'alone', timer: 2 + r() * 3, target: null, wave: 0, waveT: 0, greeted: 0, together: false, met: false,
    ground: 0, lie: 0, hold: 0, gest: null, gestAmt: 0, cheerT: 0, fireA: null, line: 0, called: 0 };
  // (she lives by the home lake: set down elsewhere with it, she thinks afresh what to do)
  dwell(st, (to) => {
    const p = to(st.x, st.z); Object.assign(st, { x: p.x, z: p.z, rot: st.rot + p.yaw, state: 'idle', timer: 3, target: null, rescue: null, fireA: null, seat: undefined });
    k.root.position.set(p.x, st.y, p.z); k.root.rotation.y = st.rot;
  });
  if (away) whenNear(home.x, home.z, () => { if (!animalWalkable(st.x, st.z)) { const p = spotOf(there); settle(st, p.x, p.z); } }); // (you begin far from home: whether she can stand there is asked once you come)

  // ── speech bubble: a little card that floats over her head ──
  const bubble = document.getElementById('bubble'), headAt = new THREE.Vector3();
  let bubbleLeft = 0, bubbleText = '';
  const say = (text, secs = 4.5, mood = null) => { bubbleText = text; bubble.textContent = text; bubbleLeft = secs; st.mood = mood || moods.get(text) || null; };
  const tamed = () => animals.filter((a) => a.tamed);
  const species = () => Object.keys(store.journal || {}).length;
  const hello = () => (wx.rain > 0.3 ? 'Hi! You\'re getting soaked out here!' : wx.fog > 0.6 ? FOG : dark() ? 'Hi! Couldn\'t sleep either?' : evening() ? 'Hi! Isn\'t the evening light lovely?' : wx.cover > 0.35 ? 'Hi! Brr. Mind the ice.' : 'There you are! Where do we go today?');
  /** On a planet you flew to alone she is somebody who lives there, and has never seen you: the two things she says first, once. */
  const TO_YOU = ['I saw a light come down, and I ran. Did you come in that?', 'From another world? Then you do not know our lake yet. Come, I will show you.'];
  const stranger = () => { const F = flown(), k = F && !F.friend ? F.said || 0 : 9; if (k >= TO_YOU.length) return null; F.said = k + 1; saveSoon(); return TO_YOU[k]; };
  /** Something to say, picked from what's true right now; each call moves on to the next. */
  const chat = () => {
    { const l = stranger(); if (l) return l; }
    for (const fn of friendLines) { const l = fn(); if (l) return l; }
    const L = [], lit = fireNear(st.x, st.z, 60);
    if (store.rocket && store.rocket.done && store.rocket.done.length > 7) L.push('I went once round our lake this morning, to say goodbye. It took no notice.', 'Is there a lake where we are going? I should like there to be a lake.', 'It is so tall. I have never lived in anything with a point.');
    else if (!has('rod')) L.push('A long stick and a bit of rope: at the workbench that makes a fishing rod. I could eat a fish soup.');
    else if (!species()) L.push('You have a rod now! The fish bite best early, and when the sun goes down.');
    else L.push('Shall we fish a little? A pot of soup keeps us going for a day.');
    const dog = tamed().find((a) => a.kind === 'dog'), cat = tamed().find((a) => a.kind === 'cat');
    if (dog) L.push(`${dog.name || 'Your dog'} smells ore before we see it. Take the nose along!`); else L.push('The dogs by the lake look as if they wanted to come along. A fish would do it.');
    if (cat) L.push(`With ${cat.name || 'your cat'} beside us the nights are only half as cold.`);
    L.push(lit ? 'The fire is so warm. Come and sit.' : 'If you light a fire, I\'ll come and sit by it.');
    const came = flown() && flown().friend; // (she flew here with you; on a planet you came to alone she has always lived there)
    L.push(came && count('flower') ? 'We have seeds with us. Shall we sow a few by the lake?' : 'I want to take seeds of every flower along. One pocket for each.');
    if (cur.stars > 0.5) L.push(came ? 'Lie down and look up. I do not know a single one of them yet.' : 'Lie down and look up. They are all still where they belong. Nearly all.');
    else if (evening()) L.push('It gets dark soon. Have we wood for the night?');
    if (wx.rain > 0.3) L.push('Rain again. In the tent we would be dry.');
    const year = seasonState.nameHere || ''; // (where you are, not at home: it was spring to them at the pole)
    if (wx.cover > 0.35) L.push('My breath makes clouds. Let us not stand still too long.');
    else if (/autumn/i.test(year)) L.push('The leaves are turning. We shall want warm coats before long.');
    else if (/spring/i.test(year)) L.push('Everything grows again, as if nothing were the matter.');
    L.push(st.together ? 'I like walking with you.' : 'Want to walk together? Just ask.');
    return L[st.line++ % L.length];
  };

  /** Where she may step: the ice only while she is with you. */
  const canWalk = (x, z) => animalWalkable(x, z) || (st.together && onIce(x, z));

  // ── what you can do with her ──
  const dist = () => Math.hypot(player.x - st.x, player.z - st.z);
  registerAction({
    id: 'friend-talk', key: 'KeyC', keyLabel: 'C', score: () => 4, light: () => st.together,
    available: () => (activity.free || activity.is('sit') || activity.is('ride')) && dist() < TALK, quiet: () => activity.is('ride'), // (under way as well: it does not stand among the keys of the machine)
    label: () => (st.met ? 'Talk to her' : 'Say hi'),
    run: () => {
      if (!st.met) { st.met = true; st.waveT = 2.4; wave(); say(stranger() || hello()); } else say(chat());
      if (st.mode === 'alone') { st.state = 'greet'; st.greeted = 1; }
    },
  });
  registerAction({
    id: 'friend-walk', key: 'KeyX', keyLabel: 'X', score: () => 3, light: () => st.together,
    available: () => activity.free && (st.together || dist() < CALL), quiet: () => !st.together && dist() >= TALK,
    label: () => (st.together ? 'Walk on your own' : 'Walk together, hand in hand'),
    run: () => { st.together = !st.together; st.met = true; say(st.together ? 'Yes, let\'s!' : 'See you around!', 3); if (!st.together) { st.state = 'idle'; st.timer = 3; st.waveT = 1.8; } },
  });
  /** Somewhere to stroll to: a spot round the lake shore or out in the meadow, reachable in a straight line. */
  const pickTarget = () => {
    for (let i = 0; i < 20; i++) {
      const p = r() < 0.6 ? lakeAt(st.x, st.z).point(r() * TAU, 1.15 + r() * 0.5) : { x: st.x + (r() - 0.5) * 40, z: st.z + (r() - 0.5) * 40 }; // (the shore of the lake nearest her)
      const d = Math.hypot(p.x - st.x, p.z - st.z);
      if (d < 6 || d > 45) continue;
      let ok = true;
      for (let s = 1; s <= 10 && ok; s++) ok = animalWalkable(lerp(st.x, p.x, s / 10), lerp(st.z, p.z, s / 10));
      if (ok) return p;
    }
    return null;
  };
  /** The nearest seat within `range` of a spot that nobody is on. */
  const freeSeat = (x, z, range) => {
    let best = null, bd = range;
    for (const se of seats) { if (se === player.seat) continue; const d = Math.hypot(se.x - x, se.z - z); if (d < bd) { bd = d; best = se; } }
    return best;
  };
  /** Go and sit on a seat, as you would. True once she is seated. */
  const sitOn = (se, dt) => {
    const hx = se.x - Math.sin(se.rot) * 0.1, hz = se.z - Math.cos(se.rot) * 0.1;
    if (goTo(hx, hz, dt, 0.7) >= 0.7) return false;
    st.rot = turnTo(st.rot, se.rot, dt * 6); st.seatTop = se.top;
    return true;
  };
  /** Head for a spot; once within `snap` she glides exactly onto it. Returns how far she still is. */
  const goTo = (tx, tz, dt, snap = 0.3) => {
    const dx = tx - st.x, dz = tz - st.z, d = Math.hypot(dx, dz);
    if (d < snap) { st.x = damp(st.x, tx, 10, dt); st.z = damp(st.z, tz, 10, dt); return d; }
    const sp = clamp(d * 2.2, WALK, RUN);
    st.rot = turnTo(st.rot, Math.atan2(dx, dz), dt * 7);
    const nx = st.x + Math.sin(st.rot) * sp * dt, nz = st.z + Math.cos(st.rot) * sp * dt;
    if (canWalk(nx, nz) || d < 1.5) { st.x = nx; st.z = nz; }
    return d;
  };

  // ── a climb parts you ──
  // She stayed at the foot of the rock, and once you were 45 m on she had let go for good ("we got separated", 2026-12-27). Now she calls that she will find another way, and as soon as you stand on the ground again
  // she comes running, from where you are not looking; so too if anything else has kept her from following for some seconds.
  const outOfView = () => {
    for (const r0 of [12, 15, 9, 18, 6, 3.5, 1.4]) for (const d of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7, 2.3, -2.3, 3.1]) {
      const a = camState.yaw + d, x = player.x + Math.sin(a) * r0, z = player.z + Math.cos(a) * r0; let ok = Math.abs(groundAt(x, z) - player.y) < 1 + r0 * 0.5; // (camState.yaw: the side of you the camera stands on)
      for (let s = 0; s <= 6 && ok; s++) ok = animalWalkable(lerp(x, player.x, s / 9), lerp(z, player.z, s / 9)); if (ok) return { x, z }; // (the last steps are yours to judge: you may stand at the water's edge)
    } return null;
  };
  const parted = (dt, dp, camera) => {
    if (!st.together || st.nap || player.riding) { st.round = null; st.lag = 0; return; }
    const high = player.y - st.y, away = dp > 15 || Math.abs(high) > 4;
    if (!st.round && ((player.mode === 'climb' && high > 1.6) || (player.mode === 'glide' && (high < -1.6 || dp > 6)))) {
      const says = player.mode === 'climb' ? 'I will find another way up!' : 'Go on! I will find a way down!'; st.round = { came: false }; say(says, 4, 'happy');
      k.head.getWorldPosition(headAt).project(camera); if (headAt.z > 1 || dp > 25) toast(`Your friend calls: “${says}”`, 4); // (behind your back a bubble over her head is not to be seen)
    }
    if (!activity.free || player.mode || player.slide) { st.lag = 0; return; }
    if (st.round && dp < 2.6 && Math.abs(high) < 1.5) { if (st.round.came) say('There you are! I found a path.', 4, 'happy'); st.round = null; }
    st.lag = away || (dp > 2.6 && st.move < 0.5) ? (st.lag || 0) + dt : 0;
    if (st.lag > (away && st.round ? 0.4 : 3.5)) { st.lag = 0; const p = outOfView(); if (p) { Object.assign(st, { x: p.x, z: p.z, y: groundAt(p.x, p.z), rot: Math.atan2(player.x - p.x, player.z - p.z), move: RUN, hold: 0, rescue: null }); if (st.round) st.round.came = true; } }
  };

  /** The bubble follows her head, and goes when its time is up or she is out of sight. */
  const bubbleTick = (dt, camera, camD) => {
  if (bubbleLeft > 0) {
    if (document.querySelector(coarsePointer && window.innerHeight < 500 ? '.panel:not([hidden]), .region-card.show.day, .toast.show' : '.panel:not([hidden]), .region-card.show.day')) { bubble.hidden = true; return; } // (the backpack or a book lies over the world, or the new day's name: her words wait till you look up. And on a telephone held sideways a message stands just where they would)
    bubbleLeft -= dt;
    k.head.getWorldPosition(headAt); headAt.y += 0.75; headAt.project(camera);
    const on = bubbleLeft > 0 && headAt.z < 1 && camD < 30;
    bubble.hidden = !on;
    if (on) { const half = bubble.offsetWidth / 2 + 8, W = window.innerWidth, x = (headAt.x * 0.5 + 0.5) * W, at = Math.max(half, Math.min(W - half, x)); bubble.style.setProperty('--tip', `${Math.max(20 - half, Math.min(half - 20, x - at)).toFixed(0)}px`); bubble.style.left = `${at}px`; bubble.style.top = `${Math.max(bubble.offsetHeight + (coarsePointer ? 60 : 8), (-headAt.y * 0.5 + 0.5) * window.innerHeight)}px`; }
  }
  };

  hooks.frame.push((dt, t, camera) => {
    const camD = Math.hypot(camera.position.x - st.x, camera.position.z - st.z);
    k.root.visible = camD < SHOW;
    if (st.dancing) { bubbleTick(dt, camera, camD); return; }
    if (farOff(st)) { parted(dt, 999, camera); if (!st.round) st.met = st.together = false; st.hold = 0; bubbleTick(dt, camera, camD); return; } // (you have lost each other: she waits where she is, or goes home. characters/dwell.js)
    const dxp = player.x - st.x, dzp = player.z - st.z, dp = Math.hypot(dxp, dzp);
    const fx = Math.sin(player.rot), fz = Math.cos(player.rot), rx = Math.cos(player.rot), rz = -Math.sin(player.rot); // your forward, and your left-hand side (where she walks)
    const prevRot = st.rot, px = st.x, pz = st.z;
    let wantSit = 0, wantGround = 0, wantLie = 0, wantHold = 0, attached = false, baseY = null, gest = null, face = 'calm';
    if (dp > 14) st.met = false;                       // a fresh hello next time
    parted(dt, dp, camera); if (st.together && dp > 45 && !st.round) st.together = false;   // lost each other

    const seat = player.seat, hearth = st.together && !player.downAmt ? null : fireNear(st.x, st.z, 60); // (a fire that burns: she sits down by it when you do)
    if (hearth !== st.hearth) { st.hearth = hearth; st.fireA = null; st.seat = undefined; }
    st.mode = st.nap ? 'nap' : !st.together ? (hearth ? 'fire' : 'alone')
      : seat ? 'sit' : activity.is('lie') ? 'lie' : activity.is('fish') ? 'watch' : player.downAmt > 0.2 && hearth ? 'fire' : 'follow';
    if (st.mode !== 'fire') st.fireA = null;
    if (st.mode !== st.seatMode) { st.seatMode = st.mode; st.seat = undefined; } // (a seat is chosen afresh each time)

    // on ice that is thawing, or out on it without you: back to the shore, the straight way
    if (!st.rescue && st.mode !== 'nap' && (!walkable(st.x, st.z) || (!st.together && onIce(st.x, st.z)))) st.rescue = nearestShore(st.x, st.z);
    if (st.rescue) {
      const dx = st.rescue.x - st.x, dz = st.rescue.z - st.z, d = Math.hypot(dx, dz);
      if (d < 0.15) st.rescue = null;
      else { st.rot = turnTo(st.rot, Math.atan2(dx, dz), dt * 8); const s2 = Math.min(d, WALK * 1.6 * dt); st.x += (dx / d) * s2; st.z += (dz / d) * s2; }
    } else if (st.mode === 'nap') {
      st.x = st.nap.x; st.z = st.nap.z; st.rot = st.nap.rot; wantLie = 1; if (st.lie < 0.5) st.lie = 1; // (asleep beside you in the tent, or by the fire: features/sleep.js)
    } else if (st.mode === 'follow') {
      // beside you, hand in hand (on your left); if she has fallen behind she hurries to catch up
      const sd = 1;
      let sx = player.x + rx * SIDE * sd, sz = player.z + rz * SIDE * sd;
      if (!canWalk(sx, sz) || (onDock(player.x, player.z) && !onDock(sx, sz))) { sx = player.x - fx * 0.75; sz = player.z - fz * 0.75; } // (no room at your side, or it is beside the jetty and lower: behind you)
      const d = Math.hypot(sx - st.x, sz - st.z);
      if (d > 1.3) goTo(sx, sz, dt, 0);
      else {
        attached = true;
        st.x = damp(st.x, sx, 16, dt); st.z = damp(st.z, sz, 16, dt);
        st.rot = turnTo(st.rot, player.rot, dt * 9);
        if (d < 0.4) wantHold = 1;
      }
    } else if (st.mode === 'sit') {
      // on the bench beside you; a chair or a log only seats one, so she takes another seat close by
      // (the next log round the fire, the other chair), and sits on the grass only if there is none
      if (seat.name === 'bench') {
        const sx = seat.x + Math.cos(seat.rot) * 0.6, sz = seat.z - Math.sin(seat.rot) * 0.6;
        if (goTo(sx, sz, dt, 0.5) < 0.5) { st.rot = turnTo(st.rot, seat.rot, dt * 6); wantSit = 1; st.seatTop = seat.top; baseY = seat.baseY; }
      } else {
        if (st.seat === undefined) st.seat = freeSeat(seat.x, seat.z, 5);
        if (st.seat) { if (sitOn(st.seat, dt)) { wantSit = 1; baseY = st.seat.baseY; } }
        else if (goTo(seat.x + Math.cos(seat.rot) * 0.85, seat.z - Math.sin(seat.rot) * 0.85, dt, 0.5) < 0.5) { st.rot = turnTo(st.rot, seat.rot, dt * 6); wantGround = 1; }
      }
    } else if (st.mode === 'lie') {
      if (goTo(player.x + rx * 0.8, player.z + rz * 0.8, dt, 0.4) < 0.4) { st.rot = turnTo(st.rot, player.rot, dt * 6); wantLie = 1; }
    } else if (st.mode === 'watch') {
      // (by the sea there is often water on that side of you: then on the other, or behind you)
      const at = [[1, -0.25], [-1, -0.25], [0.6, -1], [-0.6, -1], [0, -1.6]].map(([a, b]) => ({ x: player.x + rx * a + fx * b, z: player.z + rz * a + fz * b })), p = at.find((q) => walkable(q.x, q.z)) || at[0]; if (goTo(p.x, p.z, dt, 0.4) < 0.4) st.rot = turnTo(st.rot, player.rot, dt * 5);
      if (world.caughtAt !== undefined && t - world.caughtAt < 3) { gest = 'cheer'; face = 'love'; }
    } else if (st.mode === 'fire') {
      // a lit campfire: she comes over and takes a free log by it (the grass, if they are all taken)
      if (st.seat === undefined) st.seat = freeSeat(hearth.x, hearth.z, 4);
      if (st.seat && st.seat === player.seat) st.seat = freeSeat(hearth.x, hearth.z, 4); // you took hers: she finds another
      if (st.seat) { if (sitOn(st.seat, dt)) { wantSit = 1; baseY = st.seat.baseY; if (dp < TALK) face = 'happy'; } }
      else {
        if (st.fireA === null) {
          // a free place in the ring round the fire: the nearest to where she is coming from that isn't a log, a rock or you
          const from = Math.atan2(st.x - hearth.x, st.z - hearth.z);
          st.fireA = from;
          for (let i = 0; i < 16; i++) {
            const a = from + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.4, q = { x: hearth.x + Math.sin(a) * FIRE_R, z: hearth.z + Math.cos(a) * FIRE_R }, q0 = { x: q.x, z: q.z };
            pushOut(q, 0.4);
            if (Math.hypot(q.x - q0.x, q.z - q0.z) < 0.02 && !seats.some((se) => Math.hypot(se.x - q.x, se.z - q.z) < 1.1) && Math.hypot(player.x - q.x, player.z - q.z) > 0.9) { st.fireA = a; break; }
          }
        }
        const sx = hearth.x + Math.sin(st.fireA) * FIRE_R, sz = hearth.z + Math.cos(st.fireA) * FIRE_R;
        if (goTo(sx, sz, dt, 0.4) < 0.4) { st.rot = turnTo(st.rot, Math.atan2(hearth.x - st.x, hearth.z - st.z), dt * 6); wantGround = 1; if (dp < TALK) face = 'happy'; }
      }
    } else if (st.called > 0) {
      // you have called: straight to you, whatever they were at (features/waytalk.js)
      st.called -= dt; st.state = 'idle'; st.timer = 6; face = 'happy'; if (goTo(player.x, player.z, dt, 2) < 2.2) { st.called = 0; st.state = 'greet'; st.greeted = 1; }
    } else if (dp < GREET && player.sitAmt < 0.5) {
      // on her own and you're close: she stops, turns to you and waves (once each time you come up to her)
      if (st.state !== 'greet') { st.state = 'greet'; st.greeted = 0; }
      st.rot = turnTo(st.rot, Math.atan2(dxp, dzp), dt * 5);
      st.greeted += dt;
      if (st.greeted < 3.2) gest = 'wave';
      if (st.greeted < 4) face = 'happy';
    } else {
      if (st.state === 'greet') { st.state = 'idle'; st.timer = 2 + r() * 3; }
      if (st.state === 'idle') {
        st.timer -= dt;
        if (st.timer <= 0) { st.target = pickTarget(); if (st.target) st.state = 'walk'; else st.timer = 3; }
      } else if (st.state === 'walk') {
        const dx = st.target.x - st.x, dz = st.target.z - st.z, d = Math.hypot(dx, dz);
        if (d < 0.6) { st.state = 'idle'; st.timer = 5 + r() * 12; }
        else {
          st.rot = turnTo(st.rot, Math.atan2(dx, dz), dt * 4);
          const nx = st.x + Math.sin(st.rot) * WALK * dt, nz = st.z + Math.cos(st.rot) * WALK * dt;
          if (animalWalkable(nx, nz)) { st.x = nx; st.z = nz; } else { st.state = 'idle'; st.timer = 1; } // blocked: think again
        }
      }
    }
    // she steps out of your way, and round trees and rocks (unless she is at your side on purpose)
    if (!attached && st.sitAmt < 0.3 && st.mode !== 'sit' && st.mode !== 'nap') {
      if (dp < 0.55 && dp > 0.01) { st.x -= (dxp / dp) * (0.55 - dp); st.z -= (dzp / dp) * (0.55 - dp); }
      const p = { x: st.x, z: st.z }; pushOut(p, 0.3, st.hop > 0);
      if (canWalk(p.x, p.z)) { st.x = p.x; st.z = p.z; }
    }
    // how fast she actually went (drives her stride), and her height
    const sp = dt > 0 ? Math.hypot(st.x - px, st.z - pz) / dt : 0;
    st.move = attached ? player.move : damp(st.move, Math.min(sp, RUN), 8, dt);
    st.y = damp(st.y, baseY !== null ? baseY : Math.max(groundAt(st.x, st.z), st.rescue ? ICE_Y : -99), 12, dt); // (on thawing ice: across the top of it)
    st.sitAmt = damp(st.sitAmt, wantSit, 5, dt); st.ground = damp(st.ground, wantGround, 5, dt); st.lie = damp(st.lie, wantLie, 4, dt); st.hold = damp(st.hold, wantHold, 7, dt);
    // (a rail fence in the way, or a fallen log: over it in a hop, as you do)
    if (!(st.hop > 0) && sp > 0.6) { const ux = (st.x - px) / (sp * dt), uz = (st.z - pz) / (sp * dt); if (fenceAhead(px, pz, ux, uz, sp * 0.3) !== null || (sp > 2 && world.logAhead && world.logAhead(px, pz, ux, uz, 0.1 + sp * 0.05))) st.hop = 0.001; }
    if (st.hop > 0) st.hop = st.hop + dt / 0.66 < 1 ? st.hop + dt / 0.66 : 0;
    k.root.position.set(st.x, st.y + (st.hop > 0 ? 4.8 * st.hop * (1 - st.hop) : 0), st.z);
    k.root.rotation.y = st.rot;

    bubbleTick(dt, camera, camD);
    if (camD > POSE) return; // too far to see her move

    if (attached) st.phase = player.phase + Math.PI; // in step with you, opposite foot
    else st.phase += dt * st.move * STRIDE_RATE;
    let dr = st.rot - prevRot; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    st.turn = damp(st.turn, dt > 0 ? dr / dt : 0, 8, dt);
    st.idleT = st.move < 0.15 && st.mode === 'alone' && st.state !== 'greet' ? st.idleT + dt : 0;
    st.t = t + 11.3; // (out of step with your own idle sway)
    poseKid(k, st, dt);
    poseExtras(k, { ground: st.ground, lie: st.lie, hold: st.hold, side: 0 });
    // gestures: a wave, or a cheer
    if (st.waveT > 0) { st.waveT -= dt; gest = 'wave'; face = 'happy'; }
    if (st.cheerT > 0) { st.cheerT -= dt; gest = 'cheer'; face = 'love'; }
    if (st.mood && bubbleLeft > 0) { face = st.mood; if (gest === 'wave') gest = null; } // (while she says it)
    if (gest) st.gest = gest;
    st.gestAmt = damp(st.gestAmt, gest ? 1 : 0, gest ? 9 : 6, dt);
    gesture(k, st.gest, st.gestAmt, t);
    st.wave = st.gest === 'wave' ? st.gestAmt : 0;
    for (const fn of friendPose) fn(k, dt, t);
    if (st.state === 'greet' && st.mode === 'alone') k.head.rotation.y = lerp(k.head.rotation.y, 0, 0.8);
    k.face.set(st.lie > 0.5 ? 'sleepy' : st.hold > 0.5 && face === 'calm' ? 'happy' : face);
    k.root.updateMatrixWorld(true);
    k.face.update(dt, t);
    k.sway(dt, t, Math.min(1.5, windU.value));
  });

  // hand in hand: your arm on her side reaches out to hers
  hooks.pose.push(() => { if (st.hold > 0.01) poseExtras(hero, { hold: st.hold, side: 1 }); });

  friend = { k, st, say, bubbleText: () => (bubbleLeft > 0 ? bubbleText : '') };
  setRigFn = (nk) => {
    if (nk === k) return;
    moveAttachments(k, nk);
    nk.root.position.copy(k.root.position); nk.root.rotation.copy(k.root.rotation); nk.root.visible = k.root.visible;
    scene.remove(k.root); scene.add(nk.root);
    k = friend.k = nk;
  };
}
