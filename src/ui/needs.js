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
import { needs, NEEDS, COSY, here, raised, beat, busy, calm, setCalm, lowest, startNeeds, veil, onFaint, faintsIn } from '../systems/needs.js';
import { DAY } from '../systems/clock.js';
import { have } from '../systems/items.js';
import { has } from '../systems/pack.js';
import { nearestBerries } from '../world/wilds.js';
import { ride } from '../systems/ride.js';
import { store } from '../systems/save.js';
import { burst } from '../systems/audio.js';
import { wx } from '../systems/weather.js';
import { onQualityChange } from '../systems/quality.js';
import { friend, friendNear, friendPose, friendLines, saidWith } from '../features/friend.js';
import { fireNear } from '../features/campfire.js';
import { tentNear } from '../features/camp.js';
import { waterNear, freshWater, foodNear, ownHelp, rainOn } from '../features/meals.js';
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
  water: ['I am thirsty. Is there a stream near here?', 'My mouth is like sand. We need water.', 'You are getting thirsty. Any lake or river will do, and rain does too, but not the sea.'],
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
/** What helps: what you carry, or the way to the nearest fresh water or berries, as soon as it is known (undefined: it is still being looked for). */
const way = (q) => wayText(q).replace(/^[THA]/, (c) => c.toLowerCase());
const helps = (k) => {
  const own = ownHelp(k); if (own) return own;
  if (k === 'food') { const b = nearestBerries(player.x, player.z); const raw = have('fish') ? 'Your fish can be cooked at a fire.' : have('grain') > 1 ? 'Of your grain you can bake bread at a fire.' : ''; return b === undefined ? undefined : [b ? `Berries: ${way(b)}.` : '', raw].filter(Boolean).join(' '); }
  if (k !== 'water' || atHand('water')) return ''; const q = freshWater(); return q === undefined ? undefined : q ? `Fresh water: ${way(q)}.` : 'There is no stream or lake about here: rain can be drunk.';
};
/**
 * Is it high time to go for water, or for berries: will you only just get there, at the pace of somebody thirsty, with a third of the way to spare? With water in your flask, in the rain, or with something to eat upon you there is no hurry. Looked at now and then.
 * (The last word came at nothing left. Then one has an hour, fifty seconds of play: the lake was 350 m away, and somebody fainted in sight of it, 2026-12-27.)
 */
const went = { water: { at: -9, is: false }, food: { at: -9, is: false } };
function timeToGo(k) {
  const W = went[k]; if (!W) return false; if (beat.t - W.at < 1.5) return W.is; W.at = beat.t; W.is = false; if (needs[k] > 0.42 || needs[k] <= 0.002 || (k === 'water' && atHand('water')) || ownHelp(k)) return false;
  const q = k === 'water' ? freshWater() : foodNear(), pace = !player.riding ? 3 : player.carried ? 12 : 4.5; if (q) W.is = faintsIn(k) < 0.35 + (1.35 * q.far) / pace / (DAY / 24); return W.is;
}
const GO = { water: 'Go and drink now: later you will not get there any more.', food: 'Go and eat now: later you will not get there any more.' };
/** What you are when you are very low in something, and that it slows you (systems/needs.js, `pace`; carried by a machine you are as fast as ever). (Somebody ran slower and slower, and nobody said why, 2026-12-27.) */
const VERY = { food: ['You are very hungry', 'it makes you slow'], water: ['You are very thirsty', 'it makes you slow'], warmth: ['You are very cold', 'your legs are stiff and slow'], sleep: ['You are very tired', 'you go slower and slower'], air: ['The air is very thin here', 'you get on slowly'] };
const very = (k) => (player.riding ? `${VERY[k][0]}.` : `${VERY[k][0]}: ${VERY[k][1]}.`);
/** What your friend answers when you talk to them and something of this is low: where it is to be had, or what you two can do. (Asked for water she spoke of copper.) */
function tells(k) {
  const own = ownHelp(k), x = player.x, z = player.z;
  if (k === 'water') { if (rainOn()) return 'It is raining! Hold out your hands, and drink.'; if (own) return 'You have your flask. Drink something!'; if (atHand('water')) return AT_HAND.water; let q; for (let i = 0; i < 5 && (q = freshWater()) === undefined; i++); return q ? `There is fresh water ${way(q)}. Come!` : 'There is no stream here at all. If it rains, we drink the rain.'; }
  if (k === 'food') { if (own) return 'You have something to eat with you. Sit down and eat it!'; if (have('fish')) return 'You have a fish. Let us make a fire, and cook it.'; let b; for (let i = 0; i < 12 && (b = nearestBerries(x, z)) === undefined; i++); return b === undefined ? 'Let us look for berries. They grow where the woods end.' : b ? `I saw berries ${way(b)}. Come!` : has('rod') ? 'Let us catch a fish. You have the rod.' : 'I see nothing here that we can eat. Let us go on, and look.'; }
  if (k === 'warmth') return mending('warmth') ? 'It is getting better. Stay here a while.' : atHand('warmth') ? AT_HAND.warmth : has('tent') ? 'Let us put up the tent, and light its fire.' : needs.clothes ? 'Let us make a fire, quickly.' : 'We need warm coats. They are made at the workbench, of cloth.';
  if (k === 'sleep') return atHand('sleep') ? AT_HAND.sleep : has('tent') ? 'I can hardly stand. Shall we put up the tent?' : WORDS.sleep[1]; return WORDS.air[1];
}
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
/** And while it rains. ("Is there a stream near here?" she asked in the pouring rain.) */
const RAINS = ['I am thirsty. But it is raining: shall we drink that?', 'My mouth is like sand. Quick, let us drink the rain!']; saidWith('happy', [RAINS[0]]); saidWith('worried', [RAINS[1]]);
const wordOf = (k, low) => (k === 'water' && rainOn() ? RAINS[low ? 1 : 0] : sailing(k) ? ABOARD[low ? 1 : 0] : AT_HAND[k] && (!low || k === 'water') && atHand(k) ? AT_HAND[k] : (k === 'water' && waterAbout() ? TO_WATER : WORDS[k])[low ? 1 : 0]);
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
  /** What she says when you talk to her while something is low (and something else if you ask again at once, unless it is very low). */
  const asked = {}; friendLines.push(() => { if (calm()) return null; const k = lowest(); if (needs[k] > 0.45 || (needs[k] > 0.3 && beat.t - (asked[k] || -999) < 40)) return null; asked[k] = beat.t;
    const l = sailing(k) ? wordOf(k, needs[k] < 0.22) : tells(k); saidWith(/^(It is raining|There is fresh|I saw|You have|Let us catch|It is getting)/.test(l) ? 'happy' : needs[k] < 0.22 || k === 'warmth' ? 'worried' : 'think', l); return l; });

  hooks.pose.push((dt) => {
    if (shiver > 0.01) shiverPose(hero, shiver, beat.t);
    if (yawn > 0) { yawn -= dt; yawnPose(hero, smooth(0, 0.35, yawn) * smooth(2.1, 1.7, yawn)); }
  });
  onFaint(() => { for (const q of NEEDS) wasLow[q] = Math.max(wasLow[q] || 0, needs[q] < 0.22 ? 2 : needs[q] < 0.45 ? 1 : 0); saidAt = beat.t; }); // (whoever wakes from a faint knows how it is with them: "I am thirsty" was all she had to say on that beach)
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
    if (urgent && beat.t > urgent.at) { const { of: q, lv } = urgent, go = lv === 2.5, how = needs[q] > 0.25 && !go ? '' : helps(q); if (how !== undefined) { urgent = null; if (go) toast(`${GO[q]} ${how}`.trim(), 8); else if (needs[q] <= 0.25) toast(lv > 2 ? `${LAST[q][0]} ${how && ownHelp(q) ? how : `${LAST[q][1]} ${how}`}`.trim() : `${very(q)} ${how || LAST[q][1].replace(/ now, or.*/, '.')}`, lv > 2 ? 9 : 6); } }
    for (const q of NEEDS) {
      const lv = needs[q] <= 0.002 ? 3 : timeToGo(q) ? 2.5 : needs[q] < 0.22 ? 2 : needs[q] < 0.45 ? 1 : 0; if (needs[q] > 0.55) wasLow[q] = 0; else if (needs[q] > 0.45 && wasLow[q] === 2.5) wasLow[q] = 1; else if (needs[q] > 0.12 && wasLow[q] > 2.5) wasLow[q] = went[q] ? 2.5 : 2; // (2.5: it is time to go for it)
      if (lv <= (wasLow[q] || 0) || mending(q)) continue; if (lv < 3 && beat.t - saidAt < 9) break; wasLow[q] = lv; saidAt = beat.t;
      const by = friend && friendNear(9) && !friend.st.dancing && lv < 3 && Math.hypot(camera.position.x - friend.st.x, camera.position.z - friend.st.z) < 26; if (by) friend.say(wordOf(q, lv > 1), 4.5); // (from farther off nobody sees what she says)
      if (!told[q] && lv < 2) { told[q] = 1; note = { of: q, at: beat.t + (by ? 4.2 : 0) }; } else if (lv > 1) { told[q] = 1; urgent = { of: q, lv, at: beat.t + (by ? 4.4 : 0) }; } break;
    }
  });
}
/** For tests: which rings show, how strong the edge is. */
export const needsView = () => ({ needs: Object.fromEntries(NEEDS.map((k) => [k, +needs[k].toFixed(3)])), here: { air: +here.air.toFixed(1), felt: +here.felt.toFixed(1), fire: +here.fire.toFixed(1), dressed: here.dressed }, rings: [...document.querySelectorAll('.need.on')].map((e) => e.dataset.k), word: (document.querySelector('.need-word') || {}).textContent, stray: store.needs && store.needs.stray ? 1 : 0, breath: +breath.toFixed(2) });
