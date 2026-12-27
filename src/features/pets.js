// Taming (T): the cats and dogs aren't yours until they trust you, and trust is earned with fish: a fish or two.
// A tamed one is good company on the way: whoever follows you, or lies at your feet, gets on a machine with you (two of
// them at most) and off again where you get off; a dog that walks with you smells ore and shows you where; and by whoever lies beside you the night is warmer.
// Every fish adds a fixed amount (more for bigger fish, double for the animal's favourite, which you
// learn the first time you feed it). Nothing here is luck: the same feeding always gives the same
// trust, and trust is never lost. Cats need 4, dogs 2.
//
// Dogs don't run: walk up and feed them by hand, though a dog won't take another for a minute while
// it's chewing (bread works too, worth 1: it is a loaf of yours). Cats bolt when you come near, so you throw them a fish
// and keep your distance, standing still, until they dare to eat it; as they trust you more they
// let you closer, and in the end eat from your hand. At full trust the animal is tamed: you name
// it, you can pet it, and it behaves like your pet (follows, joins you at the fire and the lake).
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { clamp, lerp } from '../core/math.js';
import { groundAt, animalWalkable } from '../core/shape.js';
import { std } from '../core/materials.js';
import { hooks } from '../core/state.js';
import { player, hero } from '../characters/player.js';
import { animals } from '../characters/animals.js';
import { activity } from '../systems/activity.js';
import { registerAction, moving } from '../systems/actions.js';
import { store, saveSoon, worldSeedText } from '../systems/save.js';
import { spawnHeart } from '../world/effects.js';
import { toast, onPanel } from '../ui/hud.js';
import { creel, takeFish, fishValue, speciesName, SPECIES } from './fishing.js';
import { askName } from './names.js';
import { meow, bark } from './voices.js';
import { photoOn } from './photo.js';
import { have, takeOf } from '../systems/items.js';
import { addWarmth } from '../systems/needs.js';
import { ride } from '../systems/ride.js';
import { taken, leftOf } from '../systems/taken.js';
import { keep } from '../systems/kept.js';
import { dayNow } from '../systems/clock.js';
import { VEINS, VEIN_CELL, veinOf } from '../world/veins.js';
import { wayTo } from './discovery.js';

export const NEED = { cat: 4, dog: 2 };
const FAVOURITES = ['perch', 'bluegill', 'carp', 'minnow', 'trout', 'bluegill', 'perch']; // by animal, in build order
const HAND = 1.6, THROW = 8, DOG_CHEW = 12, SMELLS = 190, EAT_WAIT = 3, SAFE = 3;

const label = (a) => a.name || `the ${a.desc}`;
const Label = (a) => { const l = label(a); return l[0].toUpperCase() + l.slice(1); };
/** May this animal take food from your hand (rather than a throw)? */
const handFed = (a) => a.kind === 'dog' || a.tamed;

export function initPets() {
  // restore trust, taming and favourites (older saves: a named or bonded animal counts as tamed)
  animals.forEach((a, i) => { a.fav = FAVOURITES[i % FAVOURITES.length]; a.favKnown = false; a.chewT = 0; a.tamedAt = ''; });
  (store.animals || []).forEach((s, i) => {
    const a = animals[i];
    if (!a || !s) return;
    a.trust = s.trust || 0;
    a.favKnown = !!s.favKnown;
    a.tamed = s.tamed !== undefined ? !!s.tamed : !!(s.name || (s.bond || 0) > 0.3);
    a.tamedAt = s.tamedAt || '';
    if (a.tamed) a.trust = Math.max(a.trust, NEED[a.kind]);
  });
  // (saved with the names, in features/names.js)

  // ── fish thrown on the ground for a cat ──
  const food = []; // { a, fish, mesh, x, z, t, wait, eating }
  const drop = (f) => { scene.remove(f.mesh); f.mesh.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); };
  const fishMesh = (id) => {
    const sp = SPECIES.find((s) => s.id === id) || SPECIES[0];
    const g = new THREE.Group(), mat = std(sp.color, { metalness: 0.2, roughness: 0.5 });
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), mat); body.scale.set(0.03, 0.05, 0.13);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.06, 4).rotateX(Math.PI / 2), mat); tail.position.z = -0.15;
    g.add(body, tail); g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    scene.add(g);
    return g;
  };

  const gain = (a, amount, what) => {
    const before = a.trust;
    a.trust = Math.min(NEED[a.kind], a.trust + amount);
    for (let i = 0; i < Math.min(4, amount + 1); i++) setTimeout(() => spawnHeart(a), i * 260);
    if (a.kind === 'cat') meow(a.x, a.z, 1.2); else bark(a.x, a.z, a.scale || 1, 1);
    const fav = !a.favKnown ? ` Its favourite fish, you notice, is the ${speciesName(a.fav)}.` : '';
    a.favKnown = true;
    if (a.trust >= NEED[a.kind] && !a.tamed) {
      a.tamed = true;
      a.tamedAt = { day: dayNow(), world: worldSeedText }; // (the day of the journey, and on which planet: it may come along to another)
      a.bond = Math.max(a.bond, 0.35);
      toast(`${Label(a)} eats the ${what} and trusts you now. ${a.kind === 'dog' ? 'It comes along, and smells ore from far off.' : 'It comes along, and keeps you warm at night.'}${fav}`, 6);
      hero.face.flash('love', 5);
      askName(a);
    } else if (a.tamed) {
      toast(`${Label(a)} happily eats the ${what}.`, 3);
      hero.face.flash('happy', 2.5);
    } else {
      toast(`${Label(a)} eats the ${what}. Trust ${a.trust}/${NEED[a.kind]}.${before === 0 ? ' Keep feeding it.' : ''}${fav}`, 4.5);
      hero.face.flash('happy', 2.5);
    }
    saveSoon(); refreshMarker(a);
  };
  /** Pick the fish to give this animal: its favourite once you know it, otherwise the best you have. */
  const fishFor = (a) => takeFish(a.favKnown ? a.fav : null);
  const worth = (a, f) => fishValue(f) * (f.id === a.fav ? 2 : 1);

  // the animal to feed: someone within reach by hand, else an untamed cat within a throw
  const target = () => {
    let hand = null, hd = HAND, busy = null, cat = null, cd = THROW;
    for (const a of animals) {
      const d = Math.hypot(a.x - player.x, a.z - player.z);
      if (d < hd && handFed(a)) { if (a.kind === 'dog' && a.chewT > 0) busy = busy || a; else { hd = d; hand = a; } }
      if (!a.tamed && a.kind === 'cat' && !handFed(a) && d < cd && !food.some((f) => f.a === a)) { cd = d; cat = a; }
    }
    // a dog still chewing never gets in the way of anyone else
    return hand ? { a: hand, how: 'hand' } : cat ? { a: cat, how: 'throw' } : busy ? { a: busy, how: 'hand' } : null;
  };
  const haveFood = (a) => creel().length > 0 || (a.kind === 'dog' && !a.tamed && have('bread') > 0); // a dog you're winning over takes bread too

  const handFeed = (a) => {
    if (a.kind === 'dog' && a.chewT > 0) { toast(`${Label(a)} is still chewing. Try again in a little while.`); return; }
    const f = fishFor(a);
    if (!f && (a.kind === 'cat' || !takeOf('bread', 1))) return;
    const amount = f ? worth(a, f) : 1, what = f ? speciesName(f.id) : 'bread';
    a.heading = Math.atan2(player.x - a.x, player.z - a.z);
    if (a.kind === 'dog') a.chewT = DOG_CHEW;
    player.pickT = 0.6;
    gain(a, a.tamed ? 0 : amount, what);
  };
  const throwFish = (a) => {
    const f = fishFor(a);
    if (!f) return;
    // it lands a little in front of the cat, on your side
    const ang = Math.atan2(player.x - a.x, player.z - a.z);
    let x = a.x + Math.sin(ang) * 1.2, z = a.z + Math.cos(ang) * 1.2;
    if (!animalWalkable(x, z)) { x = a.x; z = a.z; }
    const mesh = fishMesh(f.id);
    food.push({ a, fish: f, mesh, x, z, from: new THREE.Vector3(player.x, player.y + 0.95, player.z), t: 0, wait: 0, eating: -1, age: 0 });
    player.pickT = 0.5;
    toast(`You toss the ${speciesName(f.id)} near ${label(a)}. Back off and keep still so it dares to eat.`, 4.5);
  };

  registerAction({
    id: 'feed', key: 'KeyT', keyLabel: 'T', idle: true, score: () => 5,
    available: () => activity.free && target() && haveFood(target().a),
    disabled: () => { const t = target(); return t && t.a.kind === 'dog' && t.a.chewT > 0; },
    label: () => {
      const t = target(), a = t.a, f = creel().length;
      if (a.kind === 'dog' && a.chewT > 0) return `${Label(a)} is still chewing (${Math.ceil(a.chewT)} s)`;
      const what = f ? 'a fish' : 'some bread';
      return t.how === 'throw' ? `Throw ${label(a)} a fish` : `Feed ${label(a)} ${what}`;
    },
    run: () => { const t = target(); if (!t) return; if (t.how === 'hand') handFeed(t.a); else throwFish(t.a); },
  });
  // near an untamed animal with nothing to give: say how
  registerAction({
    id: 'feed-hint', key: 'KeyT', keyLabel: 'T', score: () => -5,
    available: () => activity.free && creel().length === 0 && animals.some((a) => !a.tamed && a.kind === 'cat' && Math.hypot(a.x - player.x, a.z - player.z) < 2.6), // (when you walk up to one: not as the first words of the game)
    disabled: () => true,
    label: () => 'Cats want fish: catch some first',
    run: () => {},
  });

  // ── trust markers: a paw and a bar over an animal you've started to win over ──
  const markers = new Map();
  const drawMarker = (a) => {
    const c = document.createElement('canvas'); c.width = 192; c.height = 48;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(16, 24, 28, 0.72)';
    g.beginPath(); g.roundRect(0, 4, 192, 40, 20); g.fill();
    g.fillStyle = '#ffcf7a';
    g.beginPath(); g.ellipse(26, 30, 7, 6, 0, 0, Math.PI * 2); g.fill();
    [[16, 19], [23, 15], [31, 15], [38, 19]].forEach(([x, y]) => { g.beginPath(); g.ellipse(x, y, 3.2, 4, 0, 0, Math.PI * 2); g.fill(); });
    g.fillStyle = 'rgba(255, 255, 255, 0.18)'; g.beginPath(); g.roundRect(52, 18, 124, 12, 6); g.fill();
    g.fillStyle = '#ffcf7a'; g.beginPath(); g.roundRect(52, 18, Math.max(12, 124 * a.trust / NEED[a.kind]), 12, 6); g.fill();
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    s.scale.set(0.6, 0.15, 1); s.renderOrder = 5;
    return s;
  };
  const refreshMarker = (a) => {
    const old = markers.get(a);
    if (old) { a.head.remove(old); old.material.map.dispose(); old.material.dispose(); markers.delete(a); }
    if (a.tamed || a.trust <= 0) return;
    const s = drawMarker(a);
    s.position.set(0, 0.5 / (a.scale || 1), 0);
    a.head.add(s);
    markers.set(a, s);
  };
  animals.forEach(refreshMarker);

  // ── pets page in the journal ──
  const petList = document.getElementById('petList');
  const since = (t) => (!t || !t.day ? 'Your pet' : `With you since day ${t.day}${t.world === worldSeedText ? '' : ` of World ${t.world}`}`);
  const renderPets = () => {
    petList.replaceChildren(...animals.map((a) => {
      const li = document.createElement('li');
      li.className = a.tamed ? 'got' : '';
      const sw = document.createElement('span'); sw.className = 'sw'; sw.textContent = a.kind === 'cat' ? '🐈' : '🐕';
      const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = a.name ? `${a.name}, the ${a.desc}` : `The ${a.desc}`;
      const st = document.createElement('span'); st.className = 'st';
      const fav = a.favKnown ? ` · loves ${speciesName(a.fav)}` : '';
      st.textContent = a.tamed ? `${since(a.tamedAt)}${fav}` : `Trust ${a.trust}/${NEED[a.kind]}${fav}${a.kind === 'cat' ? ' · keeps its distance' : ''}`;
      li.append(sw, nm, st);
      return li;
    }));
  };
  onPanel('journal', (open) => { if (open) renderPets(); });

  // ── your pets keep you company ──
  // Sit down, or lie back, and the tamed animals nearby come and settle round you.
  // Stand idle for a while and your cats come to wind round your legs. Now and then one gives you a heart.
  hooks.frame.push((dt) => {
    const settled = player.sitAmt > 0.6 || player.downAmt > 0.6 || player.lieAmt > 0.6, idle = player.idleT > 4 && activity.free;
    let slot = 0;
    for (const a of animals) {
      if (!a.tamed) continue;
      const mine = a.goal && a.goal.src === 'you';
      const d = Math.hypot(a.x - player.x, a.z - player.z);
      const wanted = (settled || (idle && a.kind === 'cat')) && d < 14 && a.state !== 'shelter' && !a.petted && a !== fetch.dog && (!a.goal || mine);
      if (wanted) {
        const close = a.kind === 'cat' && !settled;                     // a cat at your feet
        const ang = player.rot + (slot % 2 ? 1 : -1) * (0.75 + 0.55 * Math.floor(slot / 2)), rad = close ? 0.5 : 1.3; slot++;
        if (!mine) { const x = player.x + Math.sin(ang) * rad, z = player.z + Math.cos(ang) * rad; if (animalWalkable(x, z)) a.goal = { x, z, faceX: player.x, faceZ: player.z, src: 'you', hearts: 1.5 }; }
        else {
          a.goal.faceX = player.x; a.goal.faceZ = player.z;
          if (Math.hypot(a.goal.x - a.x, a.goal.z - a.z) < 0.55) { a.goal.hearts -= dt; if (a.goal.hearts <= 0) { spawnHeart(a); a.goal.hearts = 4 + (a.x * 7.3 % 1 + 1) * 2; if (a.kind === 'cat') meow(a.x, a.z, 1.3); } }
        }
      } else if (mine) a.goal = null;
    }
  });

  // ── on the way with you ──
  // (whoever comes on a machine is out of sight meanwhile, and where you are: features/crew.js and main.js take it along as one that follows)
  let riding = false, noseIn = 3, cell = 0, quietFor = 20;
  const by = (a) => Math.hypot(a.x - player.x, a.z - player.z), worn = () => ride.on && ride.kind.home === 'worn';
  hooks.frame.push((dt) => {
    const on = ride.on && !worn();
    if (on !== riding) {
      riding = on;
      if (on) animals.filter((a) => a.tamed && by(a) < 9 && (a.state === 'follow' || a.state === 'rest' || (a.goal && a.goal.src === 'you') || by(a) < 3)).sort((a, b) => by(a) - by(b)).slice(0, 2).forEach((a) => { a.aboard = true; a.goal = null; a.state = 'follow'; a.timer = 60; a.root.visible = false; });
      else for (const a of animals) if (a.aboard) {
        a.aboard = false; a.root.visible = true; a.speed = 0; let x = player.x, z = player.z;
        for (let k = 0; k < 12; k++) { const w = player.rot + Math.PI + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5, q = { x: player.x + Math.sin(w) * 1.6, z: player.z + Math.cos(w) * 1.6 }; if (animalWalkable(q.x, q.z) && !animals.some((o) => o !== a && Math.hypot(o.x - q.x, o.z - q.z) < 0.7)) { x = q.x; z = q.z; break; } }
        Object.assign(a, { x, z, home: { x, z }, hasTarget: false, state: 'follow', timer: 60 }); a.root.position.set(x, groundAt(x, z), z);
      }
    }
    for (const a of animals) if (a.aboard) { a.x = player.x; a.z = player.z; }
    // a dog beside you smells what lies in the ground about you: one square of the land at a time, and one find in half a minute
    quietFor -= dt; if (ride.on || !activity.free || (noseIn -= dt) > 0) return; noseIn = 0.4;
    const dog = animals.find((a) => a.kind === 'dog' && a.tamed && a.state === 'follow' && by(a) < 12); if (!dog || quietFor > 0) return;
    const n = cell++ % 9, v = veinOf(Math.floor(player.x / VEIN_CELL) + n % 3 - 1, Math.floor(player.z / VEIN_CELL) + Math.floor(n / 3) - 1), d = v ? Math.hypot(v.x - player.x, v.z - player.z) : Infinity;
    if (d > SMELLS || d < 18 || taken.known.some((k) => k.id === v.id) || leftOf(v.id, v.all) <= 0) return;
    taken.known.push(keep({ id: v.id, good: v.good, x: v.x, z: v.z, all: v.all, day: dayNow() })); saveSoon(); quietFor = 30;
    dog.heading = Math.atan2(v.x - dog.x, v.z - dog.z); bark(dog.x, dog.z, dog.scale || 1, 2); spawnHeart(dog);
    toast(`${Label(dog)} has a scent: ${VEINS[v.good].name.replace(/^./, (c) => c.toLowerCase())}, ${Math.round(d / 10) * 10} m to the ${wayTo(player.x, player.z, v.x, v.z)}. It is on your map.`, 5);
  });
  addWarmth((x, z) => { let n = 0; for (const a of animals) if (a.tamed && !a.aboard && Math.hypot(a.x - x, a.z - z) < 2.6) n++; return n ? 7 + 3 * Math.min(2, n - 1) : 0; });

  // ── fetch (Y): throw a stick for a tamed dog; it runs it down and brings it back ──
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.5, 6).rotateZ(Math.PI / 2), std('#7a5230'));
  stick.castShadow = true; stick.visible = false; scene.add(stick);
  const fetch = { dog: null, phase: 'none', t: 0, from: new THREE.Vector3(), x: 0, z: 0, age: 0, lastX: 0, lastZ: 0, stuck: 0 };
  fetchPhase = () => fetch.phase;
  const headAt = new THREE.Vector3();
  const fetchDog = () => {
    let best = null, bd = 9;
    for (const a of animals) { const d = Math.hypot(a.x - player.x, a.z - player.z); if (a.kind === 'dog' && a.tamed && !a.petted && a.state !== 'shelter' && (!a.goal || a.goal.src === 'you') && d < bd) { bd = d; best = a; } }
    return best;
  };
  const endFetch = () => { if (fetch.dog && fetch.dog.goal && fetch.dog.goal.src === 'fetch') fetch.dog.goal = null; fetch.dog = null; fetch.phase = 'none'; };
  // the throwing arm: wound up, then flung straight
  hooks.pose.push((dt) => {
    if (!player.throwT) return; player.throwT = Math.max(0, player.throwT - dt); const k = player.throwT / 0.5, e = Math.sin((1 - k) * Math.PI);
    hero.arms[1].rotation.x = lerp(hero.arms[1].rotation.x, -2.2 + (1 - k) * 1.4, e); hero.arms[1].rotation.y *= 1 - e; hero.elbows[1].rotation.x = lerp(hero.elbows[1].rotation.x, -0.9 * k, e);
  });
  registerAction({
    id: 'fetch', key: 'KeyY', keyLabel: 'Y', idle: true, score: () => 2,
    available: () => activity.free && fetch.phase === 'none' && !!fetchDog(),
    label: () => `Throw a stick for ${label(fetchDog())}`,
    run: () => {
      const dog = fetchDog(); if (!dog) return;
      let land = null;
      // ahead of you if there's ground there; otherwise off to one side, or behind (never into the lake)
      for (const off of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, Math.PI]) {
        for (let dist = 9; dist >= 4 && !land; dist -= 1) {
          // the dog must be able to run straight there: clear ground all the way out
          let clear = true;
          for (let k = 1; k <= dist && clear; k++) clear = animalWalkable(player.x + Math.sin(player.rot + off) * k, player.z + Math.cos(player.rot + off) * k);
          if (clear) land = { x: player.x + Math.sin(player.rot + off) * dist, z: player.z + Math.cos(player.rot + off) * dist };
        }
        if (land) break;
      }
      if (!land) { toast('No room to throw a stick here.'); return; }
      Object.assign(fetch, { dog, phase: 'air', t: 0, x: land.x, z: land.z, age: 0 });
      fetch.from.set(player.x, player.y + 1.0, player.z);
      stick.visible = true; player.throwT = 0.5;
      bark(dog.x, dog.z, dog.scale || 1, 1);
    },
  });
  hooks.frame.push((dt) => {
    const f = fetch, dog = f.dog;
    if (f.phase === 'none') { if (stick.visible) { f.age += dt; if (f.age > 6) stick.visible = false; } return; }
    f.age += dt;
    // call it off if it drags on, or the dog can't get anywhere (stuck against water or a fence)
    f.stuck = Math.hypot(dog.x - f.lastX, dog.z - f.lastZ) < 0.02 && f.phase !== 'air' ? f.stuck + dt : 0; f.lastX = dog.x; f.lastZ = dog.z;
    if (f.age > 30 || f.stuck > 2.5 || !dog.tamed) { endFetch(); f.age = 0; f.stuck = 0; return; }
    if (f.phase === 'air') {
      f.t = Math.min(1, f.t + dt / 0.85);
      stick.position.set(lerp(f.from.x, f.x, f.t), lerp(f.from.y, groundAt(f.x, f.z) + 0.04, f.t) + Math.sin(f.t * Math.PI) * 2.2, lerp(f.from.z, f.z, f.t));
      stick.rotation.set(f.t * 14, f.t * 5, 0);
      dog.goal = { x: f.x, z: f.z, src: 'fetch', fast: true, sit: false };   // off after it at once
      if (f.t >= 1) f.phase = 'out';
    } else if (f.phase === 'out') {
      dog.goal = { x: f.x, z: f.z, src: 'fetch', fast: true, sit: false };
      if (Math.hypot(dog.x - f.x, dog.z - f.z) < 0.7) f.phase = 'back';
    } else if (f.phase === 'back') {
      // carried in its mouth, back to you
      dog.head.getWorldPosition(headAt);
      stick.position.set(headAt.x + Math.sin(dog.heading) * 0.22, headAt.y - 0.06, headAt.z + Math.cos(dog.heading) * 0.22);
      stick.rotation.set(0, dog.heading, 0);
      const d = Math.hypot(dog.x - player.x, dog.z - player.z);
      dog.goal = { x: player.x, z: player.z, src: 'fetch', fast: d > 3, sit: false };
      if (d < 1.35) {
        stick.position.set(dog.x + Math.sin(dog.heading) * 0.4, groundAt(dog.x, dog.z) + 0.03, dog.z + Math.cos(dog.heading) * 0.4);
        spawnHeart(dog); bark(dog.x, dog.z, dog.scale || 1, 2);
        hero.face.flash('happy', 2.5);
        endFetch(); f.age = 0;
      }
    }
  });

  // ── every frame: thrown fish fly, wait, and get eaten (or not) ──
  hooks.frame.push((dt) => {
    for (const a of animals) {
      if (a.chewT > 0) a.chewT -= dt;
      a.beg = a.kind === 'dog' && !a.tamed && !(a.chewT > 0);
    }
    for (let i = food.length - 1; i >= 0; i--) {
      const f = food[i], a = f.a;
      f.age += dt;
      if (f.t < 1) { // in the air
        f.t = Math.min(1, f.t + dt / 0.6);
        const y = lerp(f.from.y, groundAt(f.x, f.z) + 0.04, f.t) + Math.sin(f.t * Math.PI) * 1.2;
        f.mesh.position.set(lerp(f.from.x, f.x, f.t), y, lerp(f.from.z, f.z, f.t));
        f.mesh.rotation.set(f.t * 9, 0, Math.PI / 2);
        continue;
      }
      f.mesh.rotation.set(0, f.age * 0.1, Math.PI / 2);
      const pd = Math.hypot(player.x - f.x, player.z - f.z), still = !moving() && player.move < 0.3;
      // a curious cat (trust 3) dares to eat sooner and with you closer
      const safe = a.trust >= 3 ? 1.5 : SAFE, waitFor = a.trust >= 3 ? 0.6 : EAT_WAIT;
      if (f.eating >= 0) { // eating: done unless you rush it
        if (pd < safe - 0.8 && player.move > 0.3) { a.goal = null; f.eating = -1; f.wait = 0; continue; }
        f.eating += dt;
        if (f.eating > 1.6) { drop(f); food.splice(i, 1); a.goal = null; gain(a, worth(a, f.fish), speciesName(f.fish.id)); }
        continue;
      }
      if (a.goal && a.goal.src === 'food') { // on its way
        if (pd < safe && !still) { a.goal = null; f.wait = 0; continue; } // you moved in: it thinks better of it
        if (Math.hypot(a.x - f.x, a.z - f.z) < 0.45) { f.eating = 0; a.goal.sit = true; }
        continue;
      }
      // it comes only while you keep your distance and stay still for a few seconds
      const near = Math.hypot(a.x - f.x, a.z - f.z) < 16;
      f.wait = still && pd >= safe && near ? f.wait + dt : 0;
      if (f.wait > waitFor) { a.goal = { x: f.x, z: f.z, faceX: f.x, faceZ: f.z + 0.01, src: 'food' }; a.state = 'goal'; }
      if (f.age > 120) { drop(f); food.splice(i, 1); } // left too long: something else gets it
    }
    // markers face you and fade with distance
    markers.forEach((s, a) => {
      const d = Math.hypot(a.x - player.x, a.z - player.z);
      s.visible = d < 12 && !photoOn();
      s.material.opacity = clamp((12 - d) / 3, 0, 1);
    });
  });

}

/** For tests: each animal's taming state. */
let fetchPhase = () => 'none';
/** For tests: where a game of fetch has got to ('none', 'air', 'out', 'back'). */
export const fetchView = () => fetchPhase();
export const petsView = () => animals.map((a) => ({ kind: a.kind, desc: a.desc, tamed: a.tamed, goal: a.goal ? a.goal.src : null, trust: a.trust, fav: a.fav, favKnown: a.favKnown, x: a.x, z: a.z, state: a.state, name: a.name }));
