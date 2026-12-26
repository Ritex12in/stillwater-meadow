// The backpack (I, or the menu): a grid of the slots in systems/pack.js, each with a picture of
// what is in it and how many. Click a thing to see what it is, what it is for, and what can be done with it (what can be
// held is held, or put away; features add more: eat it, put it down). Drag one slot onto another to swap them.
import { togglePanel, onPanel, toast } from './hud.js';
import { bindKey } from '../systems/actions.js';
import { packSlots, onPack, kindOf, held, hold, swap, tidy, SLOTS } from '../systems/pack.js';
import { ITEM, TOOL, iconOf as picture } from '../systems/items.js';
import { recipes } from '../systems/recipes.js';
import './itemicons.js';
import './backpack.css';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const nameOf = (it) => { const k = kindOf(it.type); return typeof k.name === 'function' ? k.name(it) : k.name; };
const iconOf = (it) => { const k = kindOf(it.type); return typeof k.icon === 'function' ? k.icon(it) : k.icon || ''; };
const detailOf = (it) => { const k = kindOf(it.type); return k.detail ? k.detail(it) : ''; };
/** Extra buttons for the chosen item: [{ label, run }] (features add them, e.g. tying flowers into a bouquet). */
const actionsFor = [];
export const packActions = (fn) => actionsFor.push(fn);

const SORTS = ['part', 'tool', 'station', 'food', 'machine', 'rocket'];
/** What a good or a part goes into, small things first: `[{ name, icon (SVG text, or ''), gives (the id of what it makes, or null) }]` (from the recipes that ask for it: systems/recipes.js). */
export function usesOf(id) {
  const out = []; for (const r of recipes()) { if (!r.cost || !r.cost[id] || (r.hidden && r.hidden()) || out.some((q) => q.name === r.name)) continue; const gives = r.gives ? Object.keys(r.gives)[0] : TOOL[r.id] ? r.id : null; out.push({ name: r.name, icon: gives && (ITEM[gives] || TOOL[gives]) ? picture(gives) : '', gives, at: SORTS.indexOf(r.sort) }); }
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
  const cells = Array.from({ length: SLOTS }, (_, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'slot'; b.dataset.slot = String(i); b.draggable = true;
    b.addEventListener('click', () => { chosen = packSlots()[i] ? packSlots()[i].uid : null; render(); });
    b.addEventListener('dblclick', () => { const it = packSlots()[i]; if (it && kindOf(it.type).holdable) hold(held() && held().uid === it.uid ? null : it.uid); });
    b.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', String(i)); });
    b.addEventListener('dragover', (e) => e.preventDefault());
    b.addEventListener('drop', (e) => { e.preventDefault(); swap(+e.dataTransfer.getData('text/plain'), i); });
    grid.appendChild(b);
    return b;
  });
  const neat = el('button', 'btn tidy', 'Tidy'); neat.type = 'button'; neat.addEventListener('click', () => tidy(orderOf)); if (sum) sum.after(neat);
  let open = false, chosen = null, tall = 0, roomy = false;
  const settle = () => { tall = Math.max(tall, info.offsetHeight); info.style.minHeight = `${tall}px`; }; // (while it is open it only grows: with the words under the grid gone it sprang down, and the next click missed)
  const render = () => {
    if (!open) return;
    const s = packSlots(), h = held();
    let used = 0;
    s.forEach((it, i) => {
      const b = cells[i];
      if (it) used++;
      const key = it ? `${it.uid}:${it.n}:${it.list ? it.list.length : 0}:${h && h.uid === it.uid}:${chosen === it.uid}` : 'empty';
      if (b.dataset.key === key) return;
      b.dataset.key = key;
      b.classList.toggle('full', !!it);
      b.classList.toggle('held', !!(it && h && h.uid === it.uid));
      b.classList.toggle('chosen', !!(it && chosen === it.uid));
      b.title = it ? nameOf(it) : 'Empty';
      b.setAttribute('aria-label', it ? `${nameOf(it)}${it.n > 1 ? ', ' + it.n : ''}` : 'Empty slot');
      b.innerHTML = it ? iconOf(it) + (it.n > 1 ? `<span class="n">${it.n}</span>` : '') : '';
    });
    sum.textContent = `${used} of ${SLOTS}`; neat.hidden = used < 2;
    // what the chosen thing is, and what can be done with it
    const it = chosen ? s.find((q) => q && q.uid === chosen) : null; info.classList.toggle('one', !!it);
    if (!it) { chosen = null; info.replaceChildren(el('p', 'note', used ? 'Choose something to see what it is.' : 'Nothing yet. What you gather, flowers you pick, fish you keep and what people give you go in here.')); settle(); return; }
    const pic = el('div', 'pic'), what = el('div', 'what'), all = it.type === 'item' ? s.reduce((n, q) => n + (q && q.type === it.type && q.key === it.key ? q.n : 0), 0) : it.n;
    pic.innerHTML = iconOf(it); what.append(el('b', '', nameOf(it) + (all > 1 ? ` × ${all}` : '')));
    const text = [detailOf(it), feeds(it), it.type === 'tool' ? 'Q takes the next tool in your hand.' : ''].filter(Boolean).join(' '); if (text) what.append(el('span', '', text));
    const uses = it.type === 'item' ? usesOf(it.key) : [];
    if (uses.length) { const list = el('span', 'uses'); list.append(el('i', '', 'For')); for (const u of uses.slice(0, 7)) { const c = el('span', 'use'); c.innerHTML = u.icon; c.append(u.name); list.append(c); } if (uses.length > 7) list.append(el('i', '', `and ${uses.length - 7} more`)); what.append(list); }
    const row = el('div', 'row');
    const buttons = [];
    if (kindOf(it.type).holdable) buttons.push(h && h.uid === it.uid ? { label: 'Put away', run: () => hold(null) } : { label: 'Hold', run: () => hold(it.uid) });
    for (const fn of actionsFor) buttons.push(...(fn(it) || []));
    for (const a of buttons) {
      const b = el('button', 'btn' + (a.primary ? ' primary' : ''), a.label);
      b.type = 'button'; b.disabled = !!a.disabled;
      b.addEventListener('click', () => { a.run(); render(); });
      row.appendChild(b);
    }
    info.replaceChildren(pic, what, row); settle();
  };
  onPack(() => {
    for (const c of cells) c.dataset.key = ''; render();
    const free = packSlots().filter((q) => !q).length; if (free > 3) roomy = true; else if (roomy && free < 3) { roomy = false; setTimeout(() => toast(`Your backpack is nearly full: ${free === 1 ? 'one place is' : free ? 'two places are' : 'no place is'} left. A chest holds more.`, 5), 1500); }
  });
  onPanel('backpack', (o) => {
    open = o;
    if (o) { tall = 0; info.style.minHeight = ''; if (document.pointerLockElement) document.exitPointerLock(); for (const c of cells) c.dataset.key = ''; render(); } // (the cursor is freed to use the grid)
  });
  bindKey('KeyI', () => togglePanel('backpack'));
}
