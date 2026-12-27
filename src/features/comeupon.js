// The small things of the wild answer (world/curios.js: a scarecrow, a hand cart, a little door in a stump): stand beside one and E looks
// closer. There is a line to it, now and then something to take along, or a little comfort. (Somebody new walked all the way round the house in
// the stump and wrote down: "Sweet, but a pity.") What lies about to be taken by the armful, wood, grain, a picnic, is features/gather.js's, and
// the well is there to drink from (features/meals.js).
//
// Each thing answers once in a world, and no line is said twice: once a kind has said all it has, it only gives, or keeps quiet.
// `store.looked`: `{ seen: { id: day }, n: { kind: how many }, bowed, thanked, shrine: { day (of the last gift), gave, rang } }`.
import { hooks, world } from '../core/state.js';
import { angDiff } from '../core/math.js';
import { curiosNear } from '../world/curios.js';
import { ringShrine } from '../world/shrine.js';
import { shipBy } from '../world/landmarks.js';
import { player, hero } from '../characters/player.js';
import { activity } from '../systems/activity.js';
import { registerAction } from '../systems/actions.js';
import { burst, voice } from '../systems/audio.js';
import { dayNow } from '../systems/clock.js';
import { noRock } from '../systems/doom.js';
import { busy, feed, needs } from '../systems/needs.js';
import { costText } from '../systems/items.js';
import { packSlots, take } from '../systems/pack.js';
import { ride } from '../systems/ride.js';
import { store, saveSoon } from '../systems/save.js';
import { toast } from '../ui/hud.js';
import { friend, friendNear, friendPose } from './friend.js';
import { takeGoods } from './gather.js';
import { soon } from './omens.js';
import { onMorning } from './sleep.js';

/**
 * What each kind says: `does` (what E is for), `snd` (a sound of SOUNDS), `within` (you have to stand in it), and its lines, the first for the first of its kind you
 * come upon. With a line may go: `gives` (goods), `feed` ([food, water, warmth]), `sleep`, `face` (his), `she` ([what your friend says to it, with what face]),
 * and `rock`: only where there is a rock.
 */
const LOOK = {
  hives: { does: 'Listen at the straw', snd: 'hum', lines: [
    ['A hum, deep and busy. They know nothing of a rock, and you do not tell them.', { rock: true }],
    ['Honey has run down the side. The bees count, and let it pass.', { feed: [0.12, 0, 0] }]] },
  cart: { does: 'Look under the straw', snd: 'rustle', lines: [
    ['Pumpkins on top, two planks and a coil of rope underneath. Whoever pulled it went on with lighter hands.', { gives: { plank: 2, rope: 1 } }],
    ['One wheel squeaks when you lean on it. Somebody has tucked in planks for mending.', { gives: { plank: 2 } }]] },
  scarecrow: { does: 'Shake its hand', snd: 'rustle', lines: [
    ['Straw rustles in the sleeve. The coat has been mended twice, by somebody who cared.'],
    ['You stand beside it for a while and look where it looks. It has a good view.']] },
  stack: { does: 'Hold your breath beside it', snd: 'stone', lines: [
    ['Six stones, one on the other, and nothing that holds them. They stand because nobody has told them that they cannot.'],
    ['You look for the trick. There is none, only patience.']] },
  fold: { does: 'Look over the wall', snd: 'rustle', lines: [
    ['Nobody home. Wool still hangs on the stones, enough for a piece of cloth.', { gives: { cloth: 1 } }],
    ['The grass is thickest inside: the sheep saw to that. They have left some wool, too.', { gives: { cloth: 1 } }]] },
  boat: { does: 'Look under the boat', snd: 'wood', lines: [
    ['Dry as a cupboard. A rope hangs from the bench, and nobody will miss it.', { gives: { rope: 2 } }],
    ['Somebody has cut a notch into the wood for every fish. The last one is very long.', { gives: { rope: 1 } }]] },
  fisher: { does: 'Look into the pail', snd: 'water', lines: [
    ['One small fish, and a note: Back soon. The ink has run.'],
    ['The float does not move. You lift the line a little: there is no hook on it. Somebody only came to sit.']] },
  ring: { does: 'Stand quite still in the middle', within: true, lines: [
    ['Nothing happens. Then, very quietly, nothing happens again.'],
    ['You make a wish, to be on the safe side.', { she: ['I made one too.', 'calm'] }]] },
  glowring: { does: 'Rest on the stone in the middle', within: true, snd: 'hum', lines: [
    ['It hums, just too low to hear. When you get up again you feel as if you had slept.', { sleep: 0.15 }],
    ['The caps grow a little brighter while you are there. You are sure of it.', { sleep: 0.15 }]] },
  sled: { does: 'Look into the sack', snd: 'rustle', lines: [
    ['Food for a long way, packed by somebody who knew how. It would be a pity to leave it to the frost.', { gives: { ration: 1 } }],
    ['Under the food lies a pair of mittens, knitted very small. You leave those.', { gives: { ration: 1 } }]] },
  jars: { does: 'Look into the big jar', snd: 'stone', lines: [
    ['Water, as cool as in a cellar. Whoever carried it here was thinking of whoever comes.', { feed: [0, 0.6, 0] }],
    ['Full to the neck. Out here that is worth more than anything that shines.', { feed: [0, 0.6, 0] }]] },
  camp: { does: 'Feel the ashes', snd: 'rustle', lines: [
    ['Cold on top, warm below: they cannot be far. They have left coal beside the stones, as one does.', { gives: { coal: 2 } }],
    ['Dry wood lies ready under the cloth, for whoever comes next. That is you.', { gives: { wood: 6 } }]] },
  whirligigs: { does: 'Blow on one of them', snd: 'breath', lines: [
    ['It takes your breath and hands it on to the next.'],
    ['They all look the same way, like people waiting for a ship.']] },
  cat: { does: 'Stroke the stone cat', snd: 'stone', lines: [
    ['Warm, though the sun has not been on it.', { face: 'love', she: ['Its ear moved. I saw it.', 'wow'] }],
    ['One of its ears is quite smooth. You are not the first.', { face: 'love' }]] },
  planks: { does: 'Look over the edge', snd: 'water', within: true, lines: [
    ['Black water, and your own face in it, looking braver than you feel.'],
    ['Something with a great many legs looks back.', { face: 'wow' }]] },
  basalt: { does: 'Lay a hand on the stone', snd: 'stone', lines: [
    ['Six sides, nearly every one, and nobody carved them: so rock sets when fire takes its time to cool.'],
    ['You knock on one, and it rings. The one beside it answers a little lower.']] },
  sandcastle: { does: 'Put the flag straight', snd: 'rustle', lines: [
    ['Better. The next tide will have it, and that is all right.'],
    ['There is a door in it, and it is shut. You leave it like that.']] },
  stump: { does: 'Knock at the little door', snd: 'knock', lines: [
    ['Small footsteps, and then none. Nobody opens. But on the step lie berries that were not there before.', { gives: { berries: 4 }, face: 'wow', she: ['Did you hear that too?', 'think'] }],
    ['A curtain moves. The step has been swept this morning, and there are berries on it.', { gives: { berries: 4 }, face: 'wow' }]] },
  ribs: { does: 'Walk along the bones', snd: 'stone', lines: [
    ['A skull as long as you are. It swam here once: all of this was sea.', { face: 'wow' }],
    ['When the wind stands right they hum, one low note, like a ship far out.']] },
  figures: { does: 'Bow to the three of them', lines: [
    ['Two straw hats and a knitted cap. Somebody had a hat too few, and gave their own.', { face: 'calm', bow: true }],
    ['The one in the middle looks as if it had bowed first.', { face: 'calm', bow: true }]] },
  flags: { does: 'Read the flags', snd: 'rustle', lines: [
    ['On each there is a wish, for the wind to take along. Most of them are for somebody else.'],
    ['One is new. It says: Let it miss.', { rock: true, face: 'worried', she: ['Who wrote that?', 'think'] }]] },
  easel: { does: 'Look at the picture', lines: [
    ['It is this very place, nearly done. High up in the blue there is a small orange dot, and it is no slip of the brush.', { rock: true, face: 'think', she: ['So somebody else has seen it.', 'think'] }],
    ['The sky is finished, the flowers are not. The paint on the brush is still soft.']] },
  // (at a ship's side, from a boat, or from a plane afloat: `alongside`)
  ship: { does: 'Look into the basket at her side', snd: 'wood', lines: [
    ['Nobody answers. But there is a note in the basket: For whoever comes by. We have gone to build a ship that needs no water. Take what keeps.', { gives: { ration: 2 }, rock: true, face: 'wow', she: ['So they are building one too.', 'think'] }],
    ['Somebody has written on the lid how many sailed in her: eleven, and a cat. Under it lies food for a long way.', { gives: { ration: 2 }, she: ['I hope the cat has a good seat.', 'happy'] }],
    ['A can of lamp oil, and a line to it: It burns in other things than lamps.', { gives: { fuel: 3 } }],
    ['Rope and sailcloth, neatly folded. On top it says: She was a good ship. Wave to her when you go.', { gives: { rope: 2, cloth: 2 }, face: 'calm' }],
    ['Bread, baked twice, so that it keeps. A gull has tried it, and given up.', { gives: { ration: 1 } }]] },
  igloo: { does: 'Crawl in for a moment', snd: 'breath', lines: [
    ['Not a breath of wind in here, and the light is blue. You come out warm.', { feed: [0, 0, 0.35] }],
    ['Somebody has drawn a fish on the wall, and under it a smaller one.', { feed: [0, 0, 0.35] }]] },
};
/** The kinds that answer here (for tests: with features/gather.js's and the well these are all there are). */
export const ANSWERS = Object.keys(LOOK).filter((k) => k !== 'ship'); // (she is none of the wild's small things)

const SOUNDS = {
  knock: (x, z) => { for (const [ms, f] of [[0, 420], [190, 460], [380, 400]]) setTimeout(() => burst(x, z, { freq: f, q: 7, attack: 0.002, release: 0.08, vol: 0.5 }), ms); },
  rustle: (x, z) => { for (const [ms, f] of [[0, 3200], [140, 2500]]) setTimeout(() => burst(x, z, { type: 'highpass', freq: f, q: 0.4, attack: 0.03, release: 0.22, vol: 0.09 }), ms); },
  wood: (x, z) => burst(x, z, { freq: 520, q: 3, attack: 0.004, release: 0.16, vol: 0.4 }),
  stone: (x, z) => burst(x, z, { freq: 1700, q: 5, attack: 0.002, release: 0.07, vol: 0.3 }),
  water: (x, z) => burst(x, z, { freq: 1100, q: 1.4, attack: 0.02, release: 0.35, vol: 0.14 }),
  box: (x, z) => { for (const [ms, f] of [[0, 300], [130, 240]]) setTimeout(() => burst(x, z, { freq: f, q: 5, attack: 0.002, release: 0.1, vol: 0.4 }), ms); },
  /** The shrine's bell: one deep, soft note that takes its time. A bell's own tones, the lowest the longest, two of them a hair apart, so that it breathes. */
  bell(x, z) {
    const v = voice(x, z, 80, 0.3, 'ambience'); if (!v) return; const { ctx, out, t } = v; burst(x, z, { freq: 640, q: 1.2, attack: 0.002, release: 0.09, vol: 0.12 });
    for (const [f, vol, secs] of [[98, 0.5, 7.5], [98.7, 0.3, 7], [196, 0.5, 5.4], [234, 0.2, 3.8], [294, 0.17, 3], [392, 0.18, 2.1], [530, 0.07, 1.3], [790, 0.04, 0.7]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.014); g.gain.exponentialRampToValueAtTime(0.0001, t + secs); o.connect(g); g.connect(out); o.start(t); o.stop(t + secs + 0.05);
    }
  },
  breath: (x, z) => burst(x, z, { type: 'lowpass', freq: 700, q: 0.3, attack: 0.25, release: 0.6, vol: 0.12 }),
  /** Bees, or whatever it is in the shining ring: two low notes that beat against each other. */
  hum(x, z) {
    const v = voice(x, z, 14, 0.09); if (!v) return; const { ctx, out, t } = v, g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + 0.4); g.gain.linearRampToValueAtTime(0.0001, t + 2.4); g.connect(out);
    for (const f of [196, 203.5]) { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + 2.5); }
  },
};

const mine = () => { const L = store.looked && typeof store.looked === 'object' ? store.looked : (store.looked = {}); L.seen = L.seen || {}; L.n = L.n || {}; return L; };
/** The line a kind has next: `[text, with it]`; null when all have been said. */
function nextLine(kind) { const L = LOOK[kind].lines, n = mine().n[kind] || 0; for (let k = n; k < L.length; k++) if (!(L[k][1] && L[k][1].rock && noRock())) return [k, L[k]]; return null; }
/** What it still has for you when there is nothing left to say. */
const still = (kind) => { const more = LOOK[kind].lines[LOOK[kind].lines.length - 1][1] || {}; return more.gives || more.feed || more.sleep ? [Infinity, ['', more]] : null; };
const answerOf = (q) => (mine().seen[q.id] !== undefined ? null : nextLine(q.kind) || still(q.kind));

let near = null, lookIn = 0, facing = null, bow = 0, hinted = '';
/** How far off a ship's basket may hang (m, from the middle of your boat, which is six metres long): you are at her side. And from where you see that there is one. */
const AT_HER_SIDE = 7.5, SEEN = 48;
/** The ship at anchor at whose side you lie, or have come to stand on the ice, if there is still something in her basket for you. (Coming near, you are told of it.) */
function alongside() {
  const afloat = activity.is('ride') && ride.on && ride.wet && !ride.air; if (!afloat && !activity.free) return null; const s = shipBy(player.x, player.z, SEEN); if (!s || !answerOf({ id: s.id, kind: 'ship' })) return null;
  if (s.d < (afloat ? AT_HER_SIDE : 2.6)) return afloat && Math.abs(ride.v) > 4.5 ? null : Object.assign(s, { kind: 'ship', r: 0.3, aboard: afloat }); if (afloat && hinted !== s.id && !busy()) { hinted = s.id; toast('A basket hangs at her side, just over the water.', 4.5); } return null;
}
const BOW = 1.9, bent = (k) => { const e = Math.sin(Math.min(1, (1 - bow / BOW) * 1.25) * Math.PI); k.body.rotation.x += 0.8 * e; k.body.position.y -= 0.03 * e; k.head.rotation.x += 0.15 * e; };
/** The nearest that has something for you, within an arm's length of its edge. */
function lookAbout() {
  near = alongside(); if (near) return; let bd = Infinity; if (!activity.free || player.mode || player.seat || player.move > 3.4) return;
  for (const q of curiosNear(player.x, player.z, 0.9)) { const K = LOOK[q.kind]; if (!K) continue; const D = Math.hypot(q.x - player.x, q.z - player.z), d = D - q.r; if ((K.within ? d > -0.25 : false) || d >= bd || !answerOf(q)) continue; near = q; bd = d; }
}
function look(q) {
  const A = answerOf(q); if (!A) return; const K = LOOK[q.kind], S = mine(), [k, [says, more = {}]] = A;
  if (more.gives && !takeGoods(more.gives, q.x, q.z)) return; // (no room: it stays there for you)
  S.seen[q.id] = Math.floor(dayNow()); if (k < Infinity) S.n[q.kind] = k + 1;
  if (more.feed) feed(...more.feed); if (more.sleep) needs.sleep = Math.min(1, needs.sleep + more.sleep);
  if (more.bow && !S.thanked) S.bowed = 1;
  if (K.snd) SOUNDS[K.snd](q.x, q.z);
  if (!K.within && !q.aboard) facing = { a: Math.atan2(q.x - player.x, q.z - player.z), t: 0.5 }; if (more.bow) bow = BOW; else if (!q.aboard) player.pickT = 0.6;
  const got = more.gives ? `You take ${costText(more.gives)}.` : '', text = [says, got].filter(Boolean).join(' '); // (what it gave went into the backpack without a word, and was looked for in vain)
  hero.face.flash(more.face || 'happy', 3); if (text) toast(text, Math.max(5, text.length * 0.075));
  if (more.she) { const [text, mood] = more.she; soon(2.8, () => { if (friendNear(9)) friend.say(text, 5, mood); }); }
  near = null; lookIn = 0.4; saveSoon();
}

// ── the shrine ──
// Up its steps, before the box: a berry or a flower goes into it, once a day, then the bell is rung, and you bow, and so does whoever is with you. Nobody says what it is good for.
const RITE = {
  give: [['It falls into the dark with a small knock. A great many sleeves have polished the edge of the box.'], ['By the sound of it there are chestnuts in there already, and a button.']],
  ring: [['A low note, and it takes its time. The petals do not hurry either.', ['I wished for good wind.', 'calm']], ['You ask for nothing. It feels like the right thing to ask for.', ['Do not tell me. Then it does not count.', 'think']], ['The rope is worn smooth where the hands go. Yours fit.']],
};
let atBox = false, rite = 0;
/** You stand before the box and look at the hall. */
function beforeBox() { const s = world.shrine; if (!s || !activity.free || player.mode || player.seat) return false; const dx = player.x - s.x, dz = player.z - s.z, a = dx * s.fx + dz * s.fz; return a > 1.9 && a < 3.3 && Math.abs(dx * s.fz - dz * s.fx) < 1.1 && Math.sin(player.rot) * s.fx + Math.cos(player.rot) * s.fz < -0.2; }
const shrineOf = () => { const L = mine(); return L.shrine || (L.shrine = { day: -1, gave: 0, rang: 0 }); };
/** What you have on you for the box, if it has had nothing from you today: a berry, or a flower's seeds; or null. */
const gift = () => (shrineOf().day === Math.floor(dayNow()) ? null : packSlots().find((q) => q && q.type === 'item' && q.key === 'berries') || packSlots().find((q) => q && q.type === 'flower') || null);
function pray() {
  const S = shrineOf(), g = gift(), s = world.shrine, x = s.x + s.fx * 1.7, z = s.z + s.fz * 1.7, ring = !g, L = ring ? RITE.ring[S.rang] : RITE.give[S.gave]; facing = { a: Math.atan2(-s.fx, -s.fz), t: 0.5 }; player.pickT = 0.6;
  if (g) { take(g.type, g.key); S.day = Math.floor(dayNow()); S.gave++; rite = 1.1; SOUNDS.box(x, z); } else { S.rang++; rite = 4; ringShrine(); SOUNDS.bell(x, z); soon(0.9, () => { bow = BOW; }); hero.face.flash('calm', 4); }
  if (L) { toast(L[0], Math.max(4.5, L[0].length * 0.075)); if (L[1]) soon(3.6, () => { if (friendNear(9)) friend.say(L[1][0], 5, L[1][1]); }); } saveSoon();
}

export function initComeUpon() {
  registerAction({ id: 'shrine', key: 'KeyE', keyLabel: 'E', score: () => 4, available: () => atBox && rite <= 0 && activity.free && !busy(), label: () => { const g = gift(); return g ? `Put a ${g.type === 'flower' ? 'flower seed' : 'berry'} in the box` : 'Ring the bell'; }, run: pray });
  registerAction({ id: 'look-closer', key: 'KeyE', keyLabel: 'E', score: () => 3.5, available: () => !!near && (activity.free || near.aboard) && !busy(), label: () => LOOK[near.kind].does, run: () => { if (near) look(near); } });
  hooks.frame.push((dt) => {
    if ((lookIn -= dt) <= 0) { lookIn = 0.25; lookAbout(); atBox = beforeBox(); } if (rite > 0) rite -= dt;
    if (facing) { player.rot += angDiff(player.rot, facing.a) * Math.min(1, dt * 9); if ((facing.t -= dt) <= 0) facing = null; }
  });
  hooks.pose.push((dt) => { if (bow > 0) { bow = Math.max(0, bow - dt); bent(hero); } });
  friendPose.push((k) => { if (bow > 0 && friendNear(5)) bent(k); });
  // (whoever has bowed to the three by the wayside finds, on some morning after, that they have not forgotten it)
  onMorning(() => { const S = mine(); if (!S.bowed || S.thanked) return; soon(5.5, () => { if (S.thanked || !takeGoods({ bread: 3 }, player.x + Math.sin(player.rot) * 0.8, player.z + Math.cos(player.rot) * 0.8)) return; S.thanked = 1; saveSoon(); toast('Beside you lie three loaves, still warm. Round little footprints lead up to them, and none lead away.', 8); hero.face.flash('wow', 4); soon(3, () => { if (friendNear(9)) friend.say('That was not me. Was it you?', 5, 'wow'); }); }); });
}
/** For tests: what E would look at, and what has been seen. */
export const comeUponView = () => ({ near: near && { kind: near.kind, id: near.id, does: LOOK[near.kind].does }, seen: Object.keys(mine().seen).length, n: Object.assign({}, mine().n), atBox, shrine: Object.assign({}, mine().shrine) });
