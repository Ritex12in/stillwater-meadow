// What you see of your body's needs (systems/needs.js). Signs come first: breath in the cold air, a shiver, a yawn, slower
// steps, a word from your friend, the picture's edge a little cooler or warmer. The five small rings under the clock show
// only for what is below 0.6 (or has just been filled), each with its word for the first moments, and go again; all five while the backpack is open. The eyelids that close over a night or a faint are
// here too, and the setting that turns all of it off.
import './needs.css';
import * as THREE from 'three';
import { scene, camera } from '../core/render.js';
import { damp, smooth, rnd } from '../core/math.js';
import { glowTex } from '../core/materials.js';
import { hooks } from '../core/state.js';
import { player, hero } from '../characters/player.js';
import { shiverPose, yawnPose } from '../characters/needpose.js';
import { activity } from '../systems/activity.js';
import { needs, NEEDS, COSY, here, raised, beat, busy, calm, setCalm, lowest, startNeeds, veil } from '../systems/needs.js';
import { ride } from '../systems/ride.js';
import { store } from '../systems/save.js';
import { burst } from '../systems/audio.js';
import { wx } from '../systems/weather.js';
import { onQualityChange } from '../systems/quality.js';
import { friend, friendNear, friendPose, friendLines, saidWith } from '../features/friend.js';
import { fireNear } from '../features/campfire.js';
import { tentNear } from '../features/camp.js';
import { waterNear, freshBy, ownHelp } from '../features/meals.js';
import { wayText } from '../features/goals.js';
import { toast } from './hud.js';

const icon = (b) => `<g fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" transform="translate(9 9) scale(0.750)">${b}</g>`;
/** (Filled in the need's own colour: as outlines the drop and the flame were one and the same thing at this size.) */
const FULL = 'style="fill: var(--c)"';
/** Each need: its colour, its picture, what it is, the word when it is low, the colour the picture's edge takes. */
const LOOK = {
  food: { c: '#f2ab52', is: 'Food', name: 'Hungry', edge: '70, 40, 10', pic: icon(`<path ${FULL} d="M3 11.500h18c0 4.800-3.400 8.500-9 8.500s-9-3.700-9-8.500z"/><path d="M9 8c0-1.700 1.700-1.700 1.700-3.400M14 8c0-1.700 1.700-1.700 1.700-3.400"/>`) },
  water: { c: '#62bdf2', is: 'Water', name: 'Thirsty', edge: '196, 126, 58', pic: icon(`<path ${FULL} d="M12 2.500c4 5.100 6.800 8.400 6.800 11.900a6.800 6.800 0 0 1-13.600 0c0-3.500 2.800-6.800 6.800-11.900z"/>`) },
  warmth: { c: '#ff7a4a', is: 'Warmth', name: 'Cold', edge: '112, 170, 226', pic: icon(`<path ${FULL} stroke-width="1.300" d="M12.600 1.500c.6 3.300 4.800 4.700 4.800 9 0 3-2.200 5-5.200 5s-5.200-1.900-5.200-4.900c0-2.500 1.700-3.500 2-5.900 1.100.7 1.900 1.600 2.200 2.800.8-1.500 1.500-3.500 1.400-6z"/><path stroke-width="2.600" d="M3.500 22l17-4.500M3.500 17.500l17 4.500"/>`) },
  sleep: { c: '#b3a5f7', is: 'Sleep', name: 'Tired', edge: '16, 14, 40', pic: icon(`<path ${FULL} d="M20 14.500A8.600 8.600 0 1 1 10 4a7 7 0 0 0 10 10.500z"/>`) },
  air: { c: '#93e4d3', is: 'Air', name: 'Thin air', edge: '150, 160, 190', pic: icon('<path d="M3 9h11a2.700 2.700 0 1 0-2.700-2.700M3 13h15a2.700 2.700 0 1 1-2.700 2.700M3 17h7"/>') },
};
/** Your friend's words as each gets low, and then lower; and what a note says the first time, if she is not there to say it. */
const WORDS = {
  food: ['I could eat a whole pike by myself.', 'I am so hungry. Have we got anything?', 'You are getting hungry. Fish, berries and grain are food, best cooked over a fire.'],
  water: ['I am thirsty. Is there a stream near here?', 'My mouth is like sand. We need water.', 'You are getting thirsty. Any lake or river will do, not the sea.'],
  warmth: ['Brr. Shall we light a fire?', 'I cannot feel my fingers. A fire, quickly!', 'You are getting cold. A fire, a tent or warm clothes will help.'],
  sleep: ['I am yawning so much. Shall we camp soon?', 'I can hardly keep my eyes open.', 'You are getting tired. Sleep by a fire, or in your tent.'],
  air: ['It is hard to breathe up here.', 'My head is spinning. Let us go down again.', 'The air is thin up here. Further down it is better.'],
};
/** At nothing you faint within the hour: what is the matter, and what to do now. (Somebody fainted of thirst in the air: the one word "Thirsty" had stood there for seven hours, 2026-12-27.) */
const LAST = {
  food: ['You are faint with hunger.', 'Eat something now, or you will fall down.'],
  water: ['Your head is swimming with thirst.', 'Drink now, or you will faint.'],
  warmth: ['You are freezing.', 'Get to a fire or into your tent now, or you will faint.'],
  sleep: ['Your eyes are falling shut.', 'Lie down now, or you will fall asleep where you are.'],
  air: ['There is next to no air up here.', 'Go down now, or you will faint.'],
};
/** What helps: what you carry, or the way to the nearest fresh water, as soon as it is known (undefined: it is still being looked for). */
const helps = (k) => { const own = ownHelp(k); if (own || k !== 'water') return own; if (atHand('water')) return ''; const q = freshBy(); return q === undefined ? undefined : q ? `Fresh water: ${wayText(q).replace(/^T/, 't')}.` : ''; };
/** What she says instead where it is close by: a fire that burns, your tent, a shore. */
const AT_HAND = { water: 'I am thirsty. Let us drink here.', warmth: 'Brr. Come closer to the fire.', sleep: 'I am yawning so much. Shall we turn in?' };
const atHand = (k) => { if (k !== 'water') return !!(tentNear(12) || fireNear(player.x, player.z, 12)); const w = waterNear(player.x, player.z); return !!w && w.kind !== 'sea'; };
/** Is it getting better by itself: cold, but warm where you are? Then nobody says a word about it. */
const mending = (k) => k === 'warmth' && here.felt >= COSY;
/** Fresh water within some forty metres? (She asked for a stream with the lake behind her.) */
const TO_WATER = ['I am thirsty. Let us go down to the water.', 'My mouth is like sand. Quick, down to the water!'];
const waterAbout = () => [8, 17, 28, 40].some((r) => { for (let i = 0; i < 12; i++) { const a = i * 0.5236 + r, w = waterNear(player.x + Math.sin(a) * r, player.z + Math.cos(a) * r); if (w && w.kind !== 'sea') return true; } return false; });
/** Tired on a boat with a sail: it goes on while you sleep (features/sleep.js), and she can steer. */
const ABOARD = ['You are yawning so much. Sleep a little, I can steer.', 'Your eyes are shut already. Give me the tiller!', 'You are getting tired. With the sail up the boat goes on while you sleep.'];
const sailing = (k) => k === 'sleep' && ride.on && !!ride.kind.onBy;
const wordOf = (k, low) => (sailing(k) ? ABOARD[low ? 1 : 0] : AT_HAND[k] && (!low || k === 'water') && atHand(k) ? AT_HAND[k] : (k === 'water' && waterAbout() ? TO_WATER : WORDS[k])[low ? 1 : 0]);
saidWith('think', [WORDS.food[0], WORDS.water[0], TO_WATER[0], AT_HAND.water]); saidWith('worried', [WORDS.food[1], WORDS.water[1], TO_WATER[1], WORDS.warmth[0], WORDS.warmth[1], AT_HAND.warmth, WORDS.air[0], WORDS.air[1]]); saidWith('yawn', [WORDS.sleep[0], WORDS.sleep[1], AT_HAND.sleep]); saidWith('happy', [ABOARD[0]]); saidWith('worried', [ABOARD[1]]);
const C = 2 * Math.PI * 15;
let breath = 0; // (how much of it is to be seen just now: for tests)

export function initNeeds() {
  startNeeds(player);
  // ── the rings ──
  const row = document.createElement('div'); row.className = 'needs'; row.setAttribute('role', 'status');
  row.innerHTML = NEEDS.map((k) => `<span class="need" data-k="${k}" style="--c:${LOOK[k].c}"><svg viewBox="0 0 36 36" aria-hidden="true"><circle class="t" cx="18" cy="18" r="15"/><circle class="a" cx="18" cy="18" r="15" transform="rotate(-90 18 18)" stroke-dasharray="${C}" stroke-dashoffset="0"/>${LOOK[k].pic}</svg><em>${LOOK[k].is}</em></span>`).join('') + '<span class="need-word"></span>';
  const clockEl = document.getElementById('clock'); clockEl.parentNode.insertBefore(row, clockEl.nextSibling);
  const rings = NEEDS.map((k) => { const el = row.querySelector(`[data-k="${k}"]`); return { k, el, arc: el.querySelector('.a'), at: 1, on: false, says: 0 }; }), word = row.querySelector('.need-word');
  const packEl = document.getElementById('backpack');
  // ── the picture's edge, and the eyelids ──
  const edge = document.createElement('div'); edge.className = 'needs-edge'; edge.hidden = true; document.body.appendChild(edge);
  const lids = document.createElement('div'); lids.className = 'lids'; lids.hidden = true; lids.innerHTML = '<i class="up"></i><i class="low"></i><p aria-live="polite"></p>'; document.body.appendChild(lids);
  let cheap = false; onQualityChange((o) => { cheap = o.grass < 0.65; lids.classList.toggle('plain', cheap); }); // (Low: the same signs, for less to draw)
  const [up, low, line] = lids.children;
  veil.set = (k, text) => {
    lids.hidden = !(k > 0.002); if (lids.hidden) { line.classList.remove('on'); return; }
    const s = Math.min(1, k); up.style.transform = `translateY(${-100 + s * 100}%)`; low.style.transform = `translateY(${100 - s * 100}%)`; lids.style.background = `rgba(8, 9, 14, ${(s * s * 0.75 + (s > 0.99 ? 0.25 : 0)).toFixed(3)})`;
    if (text && s > 0.98) { if (line.textContent !== text) line.textContent = text; line.classList.add('on'); } else line.classList.remove('on');
  };
  // ── the setting ──
  const options = document.getElementById('playOptions');
  if (options) {
    const l = document.createElement('label'); l.innerHTML = 'Hunger, cold, thirst <select id="calmMode"><option value="on">On</option><option value="calm">Off: a calm journey</option></select>'; options.prepend(l);
    const s = l.querySelector('select'); s.value = calm() ? 'calm' : 'on'; s.addEventListener('change', () => { setCalm(s.value === 'calm'); s.blur(); });
  }

  // ── breath: each a few small clouds, one after another, that rise from the mouth, spread and thin out ──
  const puffs = Array.from({ length: 12 }, () => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#f2f6fb', transparent: true, opacity: 0, depthWrite: false })); m.visible = false; scene.add(m); return { m, t: 9, v: new THREE.Vector3() }; }), P = new THREE.Vector3(), F = new THREE.Vector3();
  const breaths = [{ k: null, left: 0, wait: 0, cold: 0 }, { k: null, left: 0, wait: 0, cold: 0 }], breathe = (i, k, cold) => { if (!cheap || !i) Object.assign(breaths[i], { k, cold, left: cheap ? 1 : 3, wait: 0 }); };
  const puff = (k, cold) => { const p = puffs.find((q) => q.t > 1); if (!p) return; k.head.getWorldPosition(P); F.set(0, 0, 1).applyQuaternion(k.head.getWorldQuaternion(new THREE.Quaternion())); p.m.position.copy(P).addScaledVector(F, 0.36); p.m.position.y += 0.09; p.v.copy(F).multiplyScalar(0.34).setY(0.1); p.v.x += wx.wind * 0.3; p.t = 0; p.k = cold; p.m.visible = true; };
  let breathIn = 2, herIn = 3, shiver = 0, yawn = 0, yawnIn = 12, saidAt = -99, growlIn = 20, tint = 0, tintOf = '', note = null; // (note: what a note is about, and when it is to be shown)
  friendPose.push((k, dt, t) => { if (shiver > 0.01 && friendNear(20) && !here.dressed) shiverPose(k, shiver * (friend.st.move < 0.4 && friend.st.lie < 0.3 && friend.st.hold < 0.3 ? 1 : 0), t + 1.7); });
  /** What she says when you talk to her while something is low (each need once in two minutes). */
  const spoken = {}; friendLines.push(() => { if (calm()) return null; const k = lowest(); if (needs[k] > 0.45 || beat.t - (spoken[k] || -999) < 120) return null; spoken[k] = beat.t; return wordOf(k, needs[k] < 0.22); });

  hooks.pose.push((dt) => {
    if (shiver > 0.01) shiverPose(hero, shiver, beat.t);
    if (yawn > 0) { yawn -= dt; yawnPose(hero, smooth(0, 0.35, yawn) * smooth(2.1, 1.7, yawn)); }
  });
  let every = 0, urgent = null; const wasLow = {}; // (urgent: what the last word is about, till it is known what helps)
  hooks.frame.push((dt) => {
    const off = calm(), still = player.move < 0.3 && activity.free;
    // breath in the air below about 5 degrees (faster when you run), hers too
    const cold = smooth(6, -4, here.air) * (here.shelter && here.shelter.air ? 0 : 1), near = Math.hypot(camera.position.x - player.x, camera.position.z - player.z) < 24;
    if (cold > 0.02 && near) { if ((breathIn -= dt) < 0) { breathIn = player.move > 3.6 ? 1.05 : 2.7 + rnd(); breathe(0, hero, cold); } if ((herIn -= dt) < 0) { herIn = 2.9 + rnd(); if (friend && friendNear(16)) breathe(1, friend.k, cold); } }
    for (const b of breaths) if (b.left && (b.wait -= dt) < 0) { b.wait = 0.13; b.left--; puff(b.k, b.cold * (0.7 + 0.15 * b.left)); }
    breath = 0; for (const p of puffs) { if (p.t > 1) { if (p.m.visible) p.m.visible = false; continue; } p.t += dt / 1.7; p.m.position.addScaledVector(p.v, dt); p.v.multiplyScalar(1 - 1.4 * dt); p.v.y += 0.05 * dt; p.m.scale.setScalar(0.12 + 0.4 * Math.sqrt(p.t)); p.m.material.opacity = 0.62 * p.k * smooth(0, 0.1, p.t) * (1 - smooth(0.25, 1, p.t)); breath = Math.max(breath, p.m.material.opacity); }
    shiver = damp(shiver, !off && still && !busy() && needs.warmth < 0.4 && here.felt < 8 ? smooth(0.4, 0.2, needs.warmth) : 0, 3, dt); if (shiver > 0.3 && hero.face.state.name === 'calm') hero.face.flash('worried', 0.6);
    if (!off && needs.sleep < 0.4 && !busy() && player.move < 3.4 && (activity.free || activity.is('sit')) && (yawnIn -= dt) < 0) { yawnIn = 16 + rnd() * 22; yawn = 2.1; hero.face.flash('yawn', 1.9); burst(player.x, player.z, { range: 12, vol: 0.05, type: 'bandpass', freq: 420, q: 3, attack: 0.5, release: 1.1 }); }
    if (!off && needs.food < 0.3 && !busy() && (growlIn -= dt) < 0) { growlIn = 28 + rnd() * 40; for (let i = 0; i < 4; i++) setTimeout(() => burst(player.x, player.z, { range: 9, vol: 0.16, type: 'lowpass', freq: 130 + rnd() * 70, q: 3, attack: 0.03, release: 0.12 }), i * 120); }
    // the edge of the picture takes the colour of what you lack most
    const k = lowest(), hot = k === 'water', want = off || busy() ? 0 : smooth(cheap ? 0.25 : 0.42, 0.04, needs[k]) * (hot ? 0.55 : k === 'sleep' ? 0.8 : 0.62);
    if (want > 0.01 && tintOf !== k && tint < 0.03) { tintOf = k; edge.style.setProperty('--edge', LOOK[k].edge); }
    tint = damp(tint, tintOf === k ? want : 0, 1.2, dt); if ((every -= dt) > 0) return; every = 0.12;
    edge.hidden = tint < 0.012; if (!edge.hidden) edge.style.opacity = (tint * (cheap || k === 'sleep' ? 1 : 0.88 + 0.12 * Math.sin(beat.t * 2))).toFixed(cheap ? 1 : 3);

    // the rings
    let any = 0; const pack = !off && !!packEl && !packEl.hidden; // (you look what you have: then also how you are)
    for (const r of rings) {
      const v = needs[r.k], show = !off && (pack || v < 0.6 || (raised[r.k] !== undefined && beat.t - raised[r.k] < 5) || (r.on && v < 0.64)); r.at = Math.abs(r.at - v) > 0.004 ? r.at + (v - r.at) * 0.3 : v;
      if (show !== r.on) { r.on = show; r.el.classList.toggle('on', show); if (show) r.says = beat.t + 7; } r.el.classList.toggle('says', show && (pack || beat.t < r.says)); if (!show) continue; any++;
      const o = (C * (1 - r.at)).toFixed(1); if (r.o !== o) { r.o = o; r.arc.style.strokeDashoffset = o; } r.el.classList.toggle('low', v < 0.25);
    }
    // a word for the least of them, and how warm the air is where that matters
    const deg = `${Math.round(here.air) < 0 ? '−' : ''}${Math.abs(Math.round(here.air))}°`, minds = here.air < 1 || here.air > 31 || needs.warmth < 0.6, text = off ? '' : [any && needs[k] < 0.36 ? LOOK[k].name : '', minds ? deg : ''].filter(Boolean).join(' · '); if (word.textContent !== text) word.textContent = text;
    row.classList.toggle('any', any > 0 || !!text);
    // a word from her as something gets low; the first time in a world a note says what to do, if she is not by you
    if (note && beat.t > note.at) { const q = note.of; note = null; if (!off && !busy() && needs[q] < 0.5 && !mending(q)) toast((sailing(q) ? ABOARD : WORDS[q])[2], 6); }
    if (off || busy()) { urgent = null; return; } const told = needs.told || (needs.told = {});
    if (urgent && beat.t > urgent.at) { const { of: q, lv } = urgent, how = needs[q] > 0.25 ? '' : helps(q); if (how !== undefined) { urgent = null; if (needs[q] <= 0.25) toast(lv > 2 ? `${LAST[q][0]} ${how && ownHelp(q) ? how : `${LAST[q][1]} ${how}`}`.trim() : `${{ food: 'You are very hungry.', water: 'You are very thirsty.', warmth: 'You are very cold.', sleep: 'You are very tired.', air: 'The air is very thin here.' }[q]} ${how || LAST[q][1].replace(/ now, or.*/, '.')}`, lv > 2 ? 9 : 6); } }
    for (const q of NEEDS) {
      const lv = needs[q] <= 0.002 ? 3 : needs[q] < 0.22 ? 2 : needs[q] < 0.45 ? 1 : 0; if (needs[q] > 0.55) wasLow[q] = 0; else if (needs[q] > 0.12 && wasLow[q] > 2) wasLow[q] = 2; if (lv <= (wasLow[q] || 0) || mending(q)) continue; if (lv < 3 && beat.t - saidAt < 9) break; wasLow[q] = lv; saidAt = beat.t;
      const by = friend && friendNear(9) && !friend.st.dancing && lv < 3 && Math.hypot(camera.position.x - friend.st.x, camera.position.z - friend.st.z) < 26; if (by) { friend.say(wordOf(q, lv > 1), 4.5); spoken[q] = beat.t; } // (from farther off nobody sees what she says)
      if (!told[q] && lv < 2) { told[q] = 1; note = { of: q, at: beat.t + (by ? 4.2 : 0) }; } else if (lv > 1) { told[q] = 1; urgent = { of: q, lv, at: beat.t + (by ? 4.4 : 0) }; } break;
    }
  });
}
/** For tests: which rings show, how strong the edge is. */
export const needsView = () => ({ needs: Object.fromEntries(NEEDS.map((k) => [k, +needs[k].toFixed(3)])), here: { air: +here.air.toFixed(1), felt: +here.felt.toFixed(1), fire: +here.fire.toFixed(1), dressed: here.dressed }, rings: [...document.querySelectorAll('.need.on')].map((e) => e.dataset.k), word: (document.querySelector('.need-word') || {}).textContent, stray: store.needs && store.needs.stray ? 1 : 0, breath: +breath.toFixed(2) });
