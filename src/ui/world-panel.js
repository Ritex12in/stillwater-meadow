// "This world", a page of the menu (ui/menu.js): how it is where you stand (the time of the year, the belt, the weather), this
// world's name (its seed), the way to another, and starting over. (Its pickers for the time, the weather and the season, and its lists that took you anywhere, were
// debugging tools: they are commands now, ui/console.js and features/commands.js.)
import { wx } from '../systems/weather.js';
import { seasonState } from '../core/state.js';
import { phaseName } from '../core/year.js';
import { worldSeed, worldSeedText, seedOf, randomSeed, goToWorld, worldAddress, beginAgain, resetSave } from '../systems/save.js';

const $ = (id) => document.getElementById(id);

/** This world's seed, a link to share it, and the way to another (by any seed you type, or a new one at random). */
function initSeed() {
  const no = $('seedNo'), note = $('seedNote'), form = $('seedForm'), input = $('seedInput');
  if (!no) return;
  no.textContent = worldSeedText;
  const say = (t) => { note.textContent = t; note.hidden = !t; };
  $('seedCopy').addEventListener('click', async () => {
    const link = location.origin + worldAddress(worldSeedText).replace(/#.*$/, '');
    try { await navigator.clipboard.writeText(link); say('Link copied: ' + link); } catch (e) { say(link); }
  });
  // (it lies beside "Copy link", and a slip of the finger was a whole world: the first press asks)
  const fresh = $('seedNew'), word = fresh.textContent; let sure = -1e9;
  fresh.addEventListener('click', () => {
    const now = performance.now(); if (now - sure < 350) return;
    if (now - sure > 6000) { sure = now; fresh.textContent = 'Leave this one?'; say(`Press once more to go. This world is kept: its name, ${worldSeedText}, brings you back.`); setTimeout(() => { fresh.textContent = word; }, 6000); return; }
    let s; do { s = randomSeed(); } while (s === worldSeed); goToWorld(String(s), true);
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const s = seedOf(input.value);
    if (!s) { say('Type a name: any word, phrase or number.'); return; }
    if (s.seed === worldSeed) { say('You are in that world.'); return; }
    goToWorld(s.text);
  });
}

/** What it is like where you stand: the time of the year, and the season and weather here. */
export function hereText() {
  const st = seasonState, p = typeof st.phaseHere === 'number' ? st.phaseHere : 0.5; // (the year where you stand: by latitude)
  const into = ((((p + 0.125) % 1) + 1) % 1) * 4 % 1, part = into < 0.34 ? 'Early' : into < 0.67 ? 'Mid' : 'Late';
  const tropic = st.beltHere === 'tropical', local = phaseName(p);
  const bits = [tropic ? st.nameHere : `${part} ${local.toLowerCase()}`, `${st.beltHere} belt`]; // (in the tropics the rainy season or the dry one: features/seasons.js)
  const sky = { rain: 'rain', storm: 'a thunderstorm', fog: 'fog', snow: 'snowing' }[wx.type];
  if (sky) bits.push(sky);
  if (st.winterHere && local !== 'Winter') bits.push('snow lies here');
  else if (!st.winterHere && local === 'Winter' && !tropic) bits.push('mild here');
  else if (st.leavesHere === 'autumn' && local !== 'Autumn') bits.push('the leaves have turned here');
  return 'Here: ' + bits.join(' · ');
}

export function initWorldPanel() {
  initSeed();
  const sure = $('resetConfirm'), ask = (yes) => { sure.hidden = !yes; $('resetBtn').hidden = yes; if (yes) sure.scrollIntoView({ block: 'nearest' }); };
  $('resetBtn').addEventListener('click', () => ask(true)); $('resetNo').addEventListener('click', () => ask(false)); $('againYes').addEventListener('click', beginAgain); $('resetYes').addEventListener('click', resetSave);
  const here = $('hereNow'), panel = $('menuWorld');
  if (here) { const say = () => { if (!panel.hidden) here.textContent = hereText(); else ask(false); }; setInterval(say, 2000); new MutationObserver(say).observe(panel, { attributes: true, attributeFilter: ['hidden'] }); }
}
