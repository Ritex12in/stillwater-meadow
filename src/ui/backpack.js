// The backpack (I, or the menu): a grid of the slots in systems/pack.js, the belt's in a row of their own under the others, each with
// a picture of what is in it and how many. Click a thing, or go to it with the arrow keys, to see what it is, what it is for, and what can
// be done with it (what can be held is held, or put away; features add more: eat it, put it down); Enter holds it, or does
// what its bright button says. Drag one slot onto another to swap them. What rides on top of it (the glider) takes no place in it, and stands beside the belt.
import { togglePanel, onPanel, toast } from './hud.js';
import { ARROWS, beside, typing } from './cells.js';
import { bindKey } from '../systems/actions.js';
import { coarsePointer, say } from '../core/env.js';
import { packSlots, freePlaces, onPack, kindOf, canHold, held, hold, swap, tidy, SLOTS, BELT } from '../systems/pack.js';
import { ITEM, TOOL, iconOf as picture } from '../systems/items.js';
import { recipes } from '../systems/recipes.js';
import './itemicons.js';
import './backpack.css';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const nameOf = (it) => { const k = kindOf(it.type); return typeof k.name === 'function' ? k.name(it) : k.name; };
const iconOf = (it) => { const k = kindOf(it.type); return typeof k.icon === 'function' ? k.icon(it) : k.icon || ''; };
const detailOf = (it) => { const k = kindOf(it.type); return k.detail ? k.detail(it) : ''; };
/** Extra buttons for the chosen item: [{ label, run }] (features add them). With `sure` (its words then) one asks once more before it runs. */
const actionsFor = [];
export const packActions = (fn) => actionsFor.push(fn);
/** What rides on top of your backpack and takes no place in it: `{ id, name, icon (SVG), says, has() }` (features/glider.js). */
const rides = [];
export const onTop = (w) => rides.push(w);

const SORTS = ['part', 'tool', 'station', 'food', 'machine', 'rocket'];
/** What a good or a part goes into, small things first: `[{ name, icon (SVG text, or ''), gives (the id of what it makes, or null) }]` (from the recipes that ask for it: systems/recipes.js). */
export function usesOf(id) {
  const out = []; for (const r of recipes()) { if (!r.cost || !r.cost[id] || (r.hidden && r.hidden()) || out.some((q) => q.name === r.name)) continue; const gives = r.gives ? Object.keys(r.gives)[0] : TOOL[r.id] ? r.id : null; out.push({ name: r.name, icon: gives && (ITEM[gives] || TOOL[gives]) ? picture(gives) : '', gives, sort: r.sort, at: SORTS.indexOf(r.sort) }); }
  return out.sort((a, b) => a.at - b.at);
}
const share = (v) => `${Math.round(v * 100)}%`;
/** What there is to say about food: how much of a day it is. */
const feeds = (it) => { const I = it.type === 'item' && ITEM[it.key]; return I && (I.food || I.water) ? [I.food && `${share(I.food)} of a day's food`, I.water && `${share(I.water)} of a day's water`].filter(Boolean).join(', ') + (it.n > 1 ? ' each.' : '.') : ''; };
/** The order of a tidy backpack: what you hold and use first, then what the land gives, what is made of it, and food. */
const ORDER = ['tool', 'rod', 'tent', 'lantern', 'flask'], KEYS = Object.keys(ITEM);
const orderOf = (it) => (it.type === 'item' ? 200 + KEYS.indexOf(it.key) : it.type === 'tool' ? Object.keys(TOOL).indexOf(it.key) : ORDER.includes(it.type) ? 50 + ORDER.indexOf(it.type) : 400 + it.type.charCodeAt(0));

/** For tests: what the grid shows. */
export const backpackView = () => packSlots().map((it) => (it ? { type: it.type, key: it.key, n: it.n, name: nameOf(it), held: !!held() && held().uid === it.uid } : null));

export function initBackpack() {
  const grid = $('packGrid'), sum = $('packSummary'), info = $('packInfo');
  if (!grid) return;
  const belt = el('h3', 'sub belt', 'On your belt '), onIt = el('span'); belt.append(onIt);
  const cells = Array.from({ length: SLOTS + BELT }, (_, i) => {
    const b = document.createElement('button'); if (i === SLOTS) grid.appendChild(belt);
    b.type = 'button'; b.className = 'slot'; b.dataset.slot = String(i); b.draggable = true;
    b.addEventListener('click', () => choose(i));
    b.addEventListener('dblclick', () => { const it = packSlots()[i]; if (it && canHold(it)) hold(held() && held().uid === it.uid ? null : it.uid); });
    b.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', String(i)); });
    b.addEventListener('dragover', (e) => e.preventDefault());
    b.addEventListener('drop', (e) => { e.preventDefault(); if (!swap(parseInt(e.dataTransfer.getData('text/plain'), 10), i)) toast('Only gear hangs on your belt: tools, the tent, lanterns, the rod, the flask.', 3.5); });
    grid.appendChild(b);
    return b;
  });
  const neat = el('button', 'btn tidy', 'Tidy'); neat.type = 'button'; neat.addEventListener('click', () => tidy(orderOf)); if (sum) sum.after(neat);
  let open = false, chosen = null, point = -1, tall = 0, roomy = false, asks = null, asked = 0; // (asks: the button that wants to hear it twice, and since when)
  const chips = new Map(); // (the button of each thing that rides on top)
  const tops = () => { for (const w of rides) { let b = chips.get(w); if (!b) { b = el('button', 'on-top'); b.type = 'button'; b.innerHTML = w.icon; b.append(`${w.name}, on top`); b.addEventListener('click', () => { chosen = chosen === w.id ? null : w.id; point = -1; asks = null; render(); }); belt.append(b); chips.set(w, b); } b.hidden = !w.has(); b.classList.toggle('chosen', chosen === w.id); } };
  const settle = () => { tall = Math.max(tall, info.offsetHeight); info.style.minHeight = `${tall}px`; }; // (while it is open it only grows: with the words under the grid gone it sprang down, and the next click missed)
  /** The `i`th place is looked at (it may be empty). */
  const choose = (i) => {
    const s = packSlots(), it = s[i], from = coarsePointer && !it && chosen ? s.findIndex((q) => q && q.uid === chosen) : -1; // (a finger cannot drag: what is chosen goes to the empty place you tap)
    point = i; asks = null; if (from < 0) chosen = it ? it.uid : null; else if (!swap(from, i)) toast('Only gear hangs on your belt: tools, the tent, lanterns, the rod, the flask.', 3.5);
    render();
  };
  const render = () => {
    if (!open) return;
    const s = packSlots(), h = held();
    let used = 0, on = 0; if (chosen) { const i = s.findIndex((q) => q && q.uid === chosen); if (i >= 0) point = i; } // (it may have been moved)
    s.forEach((it, i) => {
      const b = cells[i];
      if (it) { if (i < SLOTS) used++; else on++; }
      const key = (i === point ? 'at:' : '') + (it ? `${it.uid}:${it.n}:${it.list ? it.list.length : 0}:${h && h.uid === it.uid}:${chosen === it.uid}` : 'empty');
      if (b.dataset.key === key) return;
      b.dataset.key = key;
      b.classList.toggle('full', !!it); b.classList.toggle('at', i === point && !it);
      b.classList.toggle('held', !!(it && h && h.uid === it.uid));
      b.classList.toggle('chosen', !!(it && chosen === it.uid));
      b.title = it ? nameOf(it) : 'Empty';
      b.setAttribute('aria-label', it ? `${nameOf(it)}${it.n > 1 ? ', ' + it.n : ''}` : 'Empty slot');
      b.innerHTML = it ? iconOf(it) + (it.n > 1 ? `<span class="n">${it.n}</span>` : '') : '';
    });
    sum.textContent = `${used} of ${SLOTS}`; onIt.textContent = `${on} of ${BELT}`; neat.hidden = used + on < 2;
    // what the chosen thing is, and what can be done with it
    const it = chosen ? s.find((q) => q && q.uid === chosen) : null, top = !it && rides.find((w) => w.id === chosen && w.has()); info.classList.toggle('one', !!it || !!top); tops();
    if (top) { const pic = el('div', 'pic'), what = el('div', 'what'); pic.innerHTML = top.icon; what.append(el('b', '', top.name), el('span', '', top.says)); info.replaceChildren(pic, what); settle(); return; }
    if (!it) { chosen = null; info.replaceChildren(el('p', 'note', used ? 'Choose something to see what it is.' : 'Nothing in it yet. What you gather, flowers you pick, fish you keep and what people give you go in here; gear hangs on your belt.')); settle(); return; }
    const pic = el('div', 'pic'), what = el('div', 'what'), all = it.type === 'item' ? s.reduce((n, q) => n + (q && q.type === it.type && q.key === it.key ? q.n : 0), 0) : it.n;
    pic.innerHTML = iconOf(it); what.append(el('b', '', nameOf(it) + (all > 1 ? ` × ${all}` : '')));
    const text = [detailOf(it), feeds(it), it.type === 'tool' ? say('Q takes the next tool in your hand.', '') : ''].filter(Boolean).join(' '); if (text) what.append(el('span', '', text));
    const uses = it.type === 'item' ? usesOf(it.key) : [];
    if (uses.length) { const list = el('span', 'uses'); list.append(el('i', '', 'For')); for (const u of uses.slice(0, 7)) { const c = el('span', 'use'); c.innerHTML = u.icon; c.append(u.name); list.append(c); } if (uses.length > 7) list.append(el('i', '', `and ${uses.length - 7} more`)); what.append(list); }
    const row = el('div', 'row');
    const buttons = [];
    if (canHold(it)) buttons.push(h && h.uid === it.uid ? { label: 'Put away', main: true, run: () => hold(null) } : { label: 'Hold', main: true, run: () => hold(it.uid) });
    for (const fn of actionsFor) buttons.push(...(fn(it) || []));
    buttons.sort((a, b) => !!b.primary - !!a.primary); // (what it is for comes first)
    for (const a of buttons) {
      const again = !!a.sure && asks === a.label, b = el('button', 'btn' + (a.primary || again ? ' primary' : ''), again ? a.sure : a.label);
      b.type = 'button'; b.disabled = !!a.disabled; if (a.primary || a.main) b.dataset.main = '1';
      b.addEventListener('click', () => { if (a.sure && !again) { asks = a.label; asked = performance.now(); } else if (again && performance.now() - asked < 400) return; else { asks = null; a.run(); } render(); }); // (a double click is one word, not two)
      row.appendChild(b);
    }
    info.replaceChildren(pic, what, row); settle();
  };
  onPack(() => {
    for (const c of cells) c.dataset.key = ''; render();
    const free = freePlaces(); if (free > 3) roomy = true; else if (roomy && free < 3) { roomy = false; setTimeout(() => toast(`Your backpack is nearly full: ${free === 1 ? 'one place is' : free ? 'two places are' : 'no place is'} left. A chest holds 24 more, and counts as at hand within 30 m of it.`, 6), 1500); }
  });
  onPanel('backpack', (o) => {
    open = o;
    if (o) { chosen = asks = null; point = -1; tall = 0; info.style.minHeight = ''; if (document.pointerLockElement) document.exitPointerLock(); for (const c of cells) c.dataset.key = ''; render(); } // (the cursor is freed to use the grid. It opens with nothing chosen: it opened on the tent, whose button stands where others have "Drop", and a camp was moved by mistake)
  });
  /** The arrows and Enter while it is open: ahead of walking and of what else hears them. */
  const keysHere = (e) => {
    if (typing(e) || e.ctrlKey || e.altKey || e.metaKey) return false; const a = ARROWS[e.code];
    if (a) { const i = point < 0 ? 0 : beside(cells, point, a[0], a[1]); if (i >= 0) choose(i); return true; }
    if (e.code !== 'Enter' || point < 0) return false; const f = document.activeElement; if (f && f.tagName === 'BUTTON' && !grid.contains(f)) return false;
    const b = info.querySelector('.row .btn[data-main]:not(:disabled)'); if (b && !e.repeat) b.click(); return true;
  };
  window.addEventListener('keydown', (e) => { if (open && keysHere(e)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  bindKey('KeyI', () => togglePanel('backpack'));
}
