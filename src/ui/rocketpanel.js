// The plan of the rocket: E at its pad. On the left the ship from the side, drawn in chalk, each of its eight sections coloured in
// once it stands; click one, or go through them with the arrow keys. On the right what it is, what it takes, what of that is at hand,
// and where the rest comes from; Enter begins the work. The engine is tried out here, and from here you leave.
//
// The world goes on behind it. Everything it knows it asks of features/rocket.js (`D`).
import './rocketpanel.css';
import { coarsePointer } from '../core/env.js';
import { player } from '../characters/player.js';
import { ITEM, iconOf, nameOf, costText } from '../systems/items.js';
import { makersOf, recipeOf } from '../systems/recipes.js';
import { atHand, shortOf } from '../systems/build.js';
import { machines, kindOf } from '../systems/ride.js';
import * as W from '../features/workshop.js';
import { showLand } from '../features/goals.js';
import { girth, PLACES } from '../world/rocketmodel.js';
import { togglePanel, onPanel, toast } from './hud.js';
import { whoComes } from '../features/crew.js';

let D = null, box = null, chosen = 'pad', slow = 0, was = '';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), f = (v) => (+v).toFixed(2), kbd = (k) => (coarsePointer ? '' : `<kbd>${k}</kbd>`);

// ───────────── the drawing ─────────────
// In metres, as the ship is; up is up. The names stand at the right with a line to what they name.
const X = (x) => f(x), Y = (y) => f(27.6 - y), pts = (L) => L.map(([x, y]) => `${X(x)},${Y(y)}`).join(' '), poly = (L, fill, cls = 'c', more = '') => `<polygon class="${cls}" points="${pts(L)}" ${cls === 'c' ? `fill="${fill}"` : ''} ${more}/>`, line = (L, stroke, w = 0.08) => `<polyline class="fine" points="${pts(L)}" fill="none" stroke="${stroke}" stroke-width="${w}"/>`, disc = (x, y, r, fill, cls = 'c') => `<circle class="${cls}" cx="${X(x)}" cy="${Y(y)}" r="${r}" fill="${fill}"/>`;
const side = (y0, y1, n, out = 0) => { const R = Array.from({ length: n + 1 }, (_, i) => { const y = y0 + ((y1 - y0) * i) / n; return [girth(y) + out, y]; }); return [...R, ...R.slice().reverse().map(([x, y]) => [-x, y])]; };
const FIN = [[2.6, 10.4], [3.5, 8.4], [4.1, 6.4], [4.34, 4], [4.27, 1.9], [4.35, 1.4], [3.6, 1.4], [3.74, 1.9], [3.38, 3.2], [2.96, 4], [2.02, 4.8]], T = PLACES.tower[0], both = (L) => [L, L.map(([x, y]) => [-x, y])];
const DRAW = {
  pad: () => { const t0 = T - 0.72, t1 = T + 0.72, L = []; for (let k = 0; k < 9; k++) { const a = 0.4 + (k * 22.4) / 9, b = a + 22.4 / 9; L.push(line(k % 2 ? [[t0, a], [t1, b]] : [[t1, a], [t0, b]], '#8fa1b0', 0.07), line([[t0, b], [t1, b]], '#8fa1b0', 0.07)); } return poly([[t0, 0.2], [t1, 0.2], [t1, 23], [t0, 23]], '#4a5a69') + L.join('') + poly([[t1, 17.35], [-2.15, 17.35], [-2.15, 17.6], [t1, 17.6]], '#a37c52') + poly([[-3.4, 19.5], [-2.1, 19.5], [-2.75, 20]], '#c9743c') + poly([[-4.6, 0.95], [4.6, 0.95], [4.6, 1.35], [-4.6, 1.35]], '#b3ad9f') + [-4, -1.9, 0.6, 2.7].map((x) => poly([[x, 0], [x + 1.3, 0], [x + 1.3, 0.95], [x, 0.95]], '#8f897d')).join('') + poly([[-8, -0.25], [8, -0.25], [8, 0], [-8, 0]], '#8c867a'); },
  hull: () => both(FIN).map((L) => poly(L, '#bd6838')).join('') + poly(side(4.4, 17.4, 12), '#f1e6d1') + [6, 9.2, 12.4, 14.2, 15.8].map((y) => line([[-girth(y), y], [girth(y), y]], y === 14.2 || y === 6 ? '#bd6838' : 'rgba(90,70,60,0.35)', y === 14.2 || y === 6 ? 0.2 : 0.05)).join(''),
  shield: () => poly([[-2.47, 6.02], [2.47, 6.02], [2.36, 4.9], [2.66, 3.7], [-2.66, 3.7], [-2.36, 4.9]], '#332d3c') + [4.2, 4.8, 5.4].map((y, j) => line(Array.from({ length: 13 }, (_, i) => [-2.42 + i * 0.403, y - (i % 2 ? 0.2 : 0)]), j ? '#6a5f78' : '#b1512f', 0.09)).join(''),
  engine: () => poly([[-0.6, 3.7], [0.6, 3.7], [0.42, 3.42], [0.72, 2.85], [1.16, 2.1], [1.3, 1.75], [-1.3, 1.75], [-1.16, 2.1], [-0.72, 2.85], [-0.42, 3.42]], '#a9572c') + line([[-0.96, 2.45], [0.96, 2.45]], '#d9aa48', 0.12) + line([[-0.6, 3.05], [0.6, 3.05]], '#d9aa48', 0.12),
  tanks: () => [[7.5, 9.75, 1.72, 1, 0.85, '#7fbfe6'], [12.3, 12.72, 1.62, 1.45, 1.1, '#ef9d84']].map(([a, b, r, lo, hi, c]) => `<path class="c" fill="${c}" d="M${X(-r)} ${Y(a)} A${r} ${lo} 0 0 0 ${X(r)} ${Y(a)} L${X(r)} ${Y(b)} A${r} ${hi} 0 0 0 ${X(-r)} ${Y(b)} Z"/>`).join(''),
  cabin: () => poly(side(17.4, 21, 5), '#f7f0e1') + line([[-2.08, 17.5], [2.08, 17.5]], '#bd6838', 0.22) + disc(0, 19.1, 1.0, '#bd6838') + disc(0, 19.1, 0.76, '#4d7f90', 'fine') + `<path class="fine" d="M${X(-0.45)} ${Y(18.75)} L${X(0.1)} ${Y(19.65)}" stroke="#cfe8ea" stroke-width="0.12" fill="none"/>`,
  guidance: () => poly(side(21, 25.4, 8), '#f1e6d1') + poly(side(23.7, 25.4, 4), '#bd6838', 'fine', 'fill="#bd6838"') + `<path class="c" d="M${X(0)} ${Y(25.4)} V${Y(26.9)} M${X(-0.4)} ${Y(26.1)} H${X(0.4)}" stroke-width="0.12" fill="none"/>` + `<path class="c" fill="#f0e8d8" d="M${X(1.3)} ${Y(22.0)} L${X(1.75)} ${Y(22.5)} M${X(1.45)} ${Y(23.05)} A0.6 0.6 0 0 0 ${X(2.2)} ${Y(22.2)} Z"/>` + disc(-0.42, 21.7, 0.17, '#7fbfe6', 'fine') + disc(0.42, 21.7, 0.17, '#7fbfe6', 'fine'),
  fuel: () => [[-0.95, 9.9], [0.9, 8.6], [-0.6, 13.6], [1.1, 13.1]].map(([x, y]) => `<path class="fine" d="M${X(x)} ${Y(y)} m-0.35 0 h0.7 M${X(x)} ${Y(y)} m0 -0.35 v0.7 M${X(x)} ${Y(y)} m-0.25 -0.25 l0.5 0.5 M${X(x)} ${Y(y)} m0.25 -0.25 l-0.5 0.5" stroke="#f4fbff" stroke-width="0.08"/>`).join('') + [9.6, 12.6].map((y, k) => `<path class="c" fill="none" d="M${X(T + 0.72)} ${Y(y + 0.3)} Q${X(-3.9)} ${Y(y - 1.6)} ${X(-girth(y - 0.3))} ${Y(y - 0.3)}" style="fill:none;stroke-width:${k ? 0.2 : 0.2}"/>`).join('') + [[-8.6, '#7fbfe6'], [6.4, '#ef9d84']].slice(0, 1).map(([x, c]) => `<path class="c" fill="${c}" d="M${X(x)} ${Y(0.4)} V${Y(2.6)} Q${X(x + 0.7)} ${Y(3.6)} ${X(x + 1.4)} ${Y(2.6)} V${Y(0.4)} Z"/>`).join(''),
};
const ORDER = ['pad', 'hull', 'tanks', 'engine', 'shield', 'guidance', 'cabin', 'fuel'], NAMED = { guidance: [23, 0.9], cabin: [19.6, 1.8], tanks: [12.6, 1.62], hull: [15.6, 2.35], fuel: [9.4, 1.3], shield: [5.4, 2.4], engine: [2.6, 0.9], pad: [1.1, 4.6] };
/** Places of the names down the right side, none on another. */
const SPOTS = { guidance: 23.4, cabin: 20.4, hull: 16.8, tanks: 13, shield: 7.6, engine: 4.4, pad: 1.2 };
const DOWNWARD = ['guidance', 'cabin', 'hull', 'tanks', 'fuel', 'shield', 'engine', 'pad'], nameIn = (id) => (id === 'pad' ? 'Pad, tower' : id === 'cabin' ? 'Cabin' : id === 'fuel' ? 'Fuel' : D.partOf(id).name), tight = window.matchMedia('(max-width: 620px), (max-height: 500px)');
const cls = (id, R) => `${D.has(id) ? ' done' : ''}${R.job === id ? ' work' : ''}${!D.has(id) && D.partOf(id).after.every(D.has) ? ' next' : ''}${chosen === id ? ' chosen' : ''}`;
/** On a telephone the names stand beside the ship, large enough to read and to touch, and not in the drawing. */
const chips = () => { const R = D.rocketState(); return DOWNWARD.map((id) => `<button type="button" class="rk-chip${cls(id, R)}" data-id="${id}" aria-pressed="${chosen === id}">${esc(nameIn(id))}</button>`).join(''); };
function ship() {
  const R = D.rocketState(), G = []; for (let y = 0; y <= 27; y += 3) G.push(`<path class="grid" d="M-9.4 ${Y(y)} H9.6"/>`); for (let x = -9; x <= 9; x += 3) G.push(`<path class="grid" d="M${x} -0.4 V28.4"/>`);
  return `<svg viewBox="${tight.matches ? '-9 -0.4 14 28.8' : '-9.4 -0.4 19 28.8'}" role="group" aria-label="The rocket from the side">${G.join('')}${ORDER.map((id) => `<g class="part${cls(id, R)}" data-id="${id}">${DRAW[id]()}</g>`).join('')}${ORDER.map((id) => {
    // (the fuel has its name over its own tank, at the foot of the tower: a line across the ship ended at the blue tank, and a click there opened that)
    const fuel = id === 'fuel', [y, x] = NAMED[id], s = fuel ? 4.5 : SPOTS[id], at = fuel ? -8.95 : 5.35;
    return `<g class="tag${chosen === id ? ' on' : ''}" data-id="${id}"><rect x="${f(at - 0.3)}" y="${f(27.6 - s - 0.85)}" width="${fuel ? 2 : 4.3}" height="2.1"/>${fuel ? '' : `<path class="lead" d="M${X(x)} ${Y(y)} L${X(4.9)} ${Y(s)} H5.15"/>`}<text class="name" x="${at}" y="${f(27.6 - s + 0.26)}">${esc(nameIn(id))}</text>${D.has(id) ? `<path class="tick" d="M${f(at + 0.05)} ${f(27.6 - s + 0.75)} l0.22 0.22 l0.42 -0.46"/>` : ''}</g>`;
  }).join('')}</svg>`;
}

// ───────────── what the chosen one is and takes ─────────────
/** The way to a thing of the land, to click: it is marked, and the page shuts. */
const wayTo = (id) => { const way = W.whereLies(id); return way ? ` <button type="button" class="rk-way" data-do="way" data-id="${id}" title="Show me the way">${esc(way)}</button>.` : ''; };
/** What is missing, maker by maker: how much of it, out of how much, how long that takes where it is made, and where the land has the rest. ("60 hydrogen missing, made at the splitter from 2 clean ice" said neither that it is sixty of them nor that it is sixty hours.) */
function missing(short, it) {
  const { by, raw } = makersOf(short), said = (ids) => ids.map((id) => `${short[id]} ${esc(nameOf(id).toLowerCase())}`).join(' and ');
  /** The machine of yours that has the engine in it that is missing: it can be taken apart where it was made. */
  const inside = (q) => { const m = q.r.hours >= 6 && machines().find((k) => ((recipeOf(k.kind) || {}).cost || {})[q.ids[0]]); return m ? ` Or take ${esc(kindOf(m.kind).the)} apart, at the ${esc(W.stationName(recipeOf(m.kind).at))}.` : ''; };
  const made = by.map((q) => { const lacks = shortOf(q.cost, it.x, it.z), land = Object.keys(lacks).filter((id) => ITEM[id] && ITEM[id].sort === 'raw' && W.whereLies(id)); return `<b>${said(q.ids)}</b> missing: ${esc(costText(q.cost))}, and ${esc(W.longAt(q))}.${land.slice(0, 2).map((id) => ` ${esc(nameOf(id))}:${wayTo(id)}`).join('')}${inside(q)}`; });
  return [...made, ...raw.map((id) => `<b>${short[id]} ${esc(nameOf(id).toLowerCase())}</b> missing. ${esc((ITEM[id] || {}).says || '')}${wayTo(id)}`)];
}
function what() {
  const p = D.partOf(chosen), it = D.thePad(), R = D.rocketState(), stands = D.has(chosen), why = D.heldUp(chosen), short = shortOf(p.cost, it.x, it.z), lacks = Object.keys(short), j = D.jobNow(), queued = it.jobs.findIndex((q) => q.r === 'rocket-' + chosen), out = [];
  out.push(`<div><h3>${esc(p.name)}</h3><p>${esc(p.says)}</p></div><div class="how">${stands ? '<b>It stands</b>' : `${D.hoursText(p.hours)} of work, by itself once it is begun`}</div>`);
  if (!stands && queued < 0) {
    out.push(`<div class="rk-costs">${Object.entries(p.cost).map(([id, n]) => { const h = atHand(id, it.x, it.z); return `<div class="rk-cost${h >= n ? ' all' : ''}" title="${esc(nameOf(id))}: it takes ${n}, and you have ${h}"><span class="pic">${iconOf(id)}</span><b>${h}<i> / ${n}</i></b><small>${esc(nameOf(id))}</small><span class="bar"><i style="width:${Math.round(Math.min(1, h / n) * 100)}%"></i></span></div>`; }).join('')}</div>`);
    if (lacks.length) out.push(`<ul class="rk-from">${missing(short, it).map((t) => `<li>${t}</li>`).join('')}</ul>`);
    out.push(`<div class="rk-do"><button type="button" class="btn primary" data-do="begin"${why || lacks.length ? ' disabled' : ''}>Begin the work${kbd('Enter')}</button>${why ? `<span class="why">${esc(why)}.</span>` : lacks.length ? '<span>What lies in chests within 30 m counts as well.</span>' : ''}</div>`);
  }
  it.jobs.forEach((q, i) => { const id = q.r.slice(7), P = D.partOf(id); out.push(`<div class="rk-job"><span>${i ? 'Then: ' : ''}${esc(P.name)}</span><span class="tm">${i ? D.hoursText(P.hours) : `${D.hoursText(j.left)} left`}</span><span class="bar"><i style="width:${i ? 0 : f(j.k * 100)}%"></i></span><button type="button" data-do="drop" data-n="${i}">Take the work off, and what it cost back</button></div>`); });
  if (chosen === 'engine' && stands) {
    const no = D.noTry(), left = ['Half of all first tries fail.', 'One in four second tries fails.', 'One in ten fails still.', 'It will not fail again.'][Math.min(3, R.tries)];
    out.push(R.broken ? `<div class="rk-try"><h4>The engine is broken</h4><p>It wants ${esc(costText(D.MEND))}.</p><div class="rk-do"><button type="button" class="btn primary" data-do="mend"${Object.keys(shortOf(D.MEND, it.x, it.z)).length ? ' disabled' : ''}>Mend it${kbd('Enter')}</button></div></div>`
      : `<div class="rk-try"><h4>${R.good ? 'It has burned well. You can trust it.' : R.tries ? `Tried ${R.tries === 1 ? 'once' : R.tries === 2 ? 'twice' : R.tries + ' times'}, not well yet` : 'It has never burned'}</h4><p>${R.good ? '' : `${left} A failure costs a day. `}Never tried well, it may fail on the day you leave.</p><div class="rk-do"><button type="button" class="btn${R.good ? '' : ' primary'}" data-do="try"${no ? ' disabled' : ''}>Try it: ${esc(costText(D.TRY))}${R.good ? '' : kbd('Enter')}</button>${no ? `<span class="why">${esc(no)}.</span>` : ''}</div></div>`);
  }
  if (R.done.length === 8) { const who = whoComes(); out.push(`<div class="rk-go"><h4>${R.broken ? 'The engine is broken: mend it first' : 'All is ready'}</h4><ul>${who.map((w) => `<li${w.comes ? '' : ' class="no"'}>${esc(w.says)}</li>`).join('')}${R.good ? '' : '<li class="no">The engine was never tried well: it may fail</li>'}</ul><div class="rk-do"><button type="button" class="btn primary" data-do="go"${R.broken ? ' disabled' : ''}>Climb in${chosen === 'fuel' ? kbd('Enter') : ''}</button></div></div>`); }
  // (once the cabin stands it is said who would come along, while there is time to fetch them: it was told only when all stood, and the ship steamed)
  if (R.done.length < 8 && D.has('cabin')) out.push(`<div class="rk-try"><h4>If you left now</h4><ul>${whoComes().map((w) => `<li${w.comes ? '' : ' class="no"'}>${esc(w.says)}</li>`).join('')}</ul></div>`);
  out.push(`<div class="rk-foot"><span>${coarsePointer ? '' : `${kbd('↑')} ${kbd('↓')} choose a section`}</span>${D.canMove() ? '<button type="button" class="btn quiet" data-do="move">Move the launch site</button>' : ''}</div>`);
  return out.join('');
}
function draw(force) {
  if (!box || box.hidden) return; if (!D.thePad()) { togglePanel('rocket', false); return; }
  const R = D.rocketState(), key = `${chosen}|${R.done.join()}|${R.job}|${tight.matches}`; box.querySelector('.sum').textContent = R.job ? `${D.partOf(R.job).name}: ${D.hoursText(R.left)} left` : `${R.done.length} of 8 stand`;
  { const h = D.hoursToGo(), left = D.daysLeft(), q = box.querySelector('.togo'), late = h > left * 24; q.hidden = h < 1; q.classList.toggle('late', late); q.textContent = `${late ? 'It takes longer than you have: ' : ''}${h < 24 ? D.hoursText(h) : `${+(h / 24).toFixed(1)} days`} of work left at least`; }
  if (force || key !== was) { was = key; box.querySelector('.rk-ship').innerHTML = ship(); box.querySelector('.rk-chips').innerHTML = chips(); }
  const q = box.querySelector('.rk-what'), html = what(); if (q.was !== html) { const top = q.scrollTop, had = document.activeElement && q.contains(document.activeElement) && document.activeElement.dataset.do; q.was = html; q.innerHTML = html; q.scrollTop = top; if (had) { const b = q.querySelector(`[data-do="${had}"]`); if (b) b.focus(); } }
}
function act(what, n) {
  const it = D.thePad(); let why = null;
  if (what === 'begin') { const p = D.partOf(chosen); if (D.has(chosen)) return; why = D.heldUp(chosen) || W.order('rocket-' + chosen, 1, it); if (!why) toast(`${p.name}: ${D.hoursText(p.hours)}, and it stands.`, 3.5); }
  else if (what === 'way') { if (showLand(n)) togglePanel('rocket', false); return; } else if (what === 'drop') W.cancelJob(it, n); else if (what === 'mend') why = D.mendEngine();
  else if (what === 'try') { why = D.tryEngine(); if (!why) { togglePanel('rocket', false); return; } }
  else if (what === 'go') { togglePanel('rocket', false); D.launch(); return; } else if (what === 'move') { togglePanel('rocket', false); D.movePad(); return; }
  if (why) toast(`${why}.`); draw(true);
}
const choose = (id) => { chosen = id; D.look(id); draw(true); };
/** The plan, at the section that comes next. */
export function openRocketPanel() {
  const R = D.rocketState(); chosen = R.job || (R.broken ? 'engine' : (D.PARTS.find((p) => !D.has(p.id) && p.after.every(D.has)) || { id: 'fuel' }).id); if (D.has('engine') && !R.good && !R.job && R.done.length < 8 && !R.tries) chosen = 'engine';
  togglePanel('rocket', true); D.look(chosen); draw(true);
}
export function initRocketPanel(deps) {
  D = deps; box = document.createElement('section'); box.className = 'panel rocket'; box.id = 'rocket'; box.dataset.exclusive = '1'; box.hidden = true; box.setAttribute('aria-label', 'The rocket');
  box.innerHTML = '<header><h2>The rocket</h2><span class="sum"></span><span class="sum togo" title="The work on the pad, one section after another, or what the stations have still to make: whichever is longer" hidden></span><button type="button" class="close" aria-label="Close">×</button></header><div class="rk-ship"></div><div class="rk-chips" role="group" aria-label="Its sections"></div><div class="rk-what"></div>';
  (document.querySelector('.panel') ? document.querySelector('.panel').parentNode : document.body).append(box); box.querySelector('.close').addEventListener('click', () => togglePanel('rocket', false));
  box.addEventListener('click', (e) => { const p = e.target.closest('.part, .tag, .rk-chip'), b = e.target.closest('[data-do]'); if (b && !b.disabled) act(b.dataset.do, b.dataset.id || +b.dataset.n || 0); else if (p) choose(p.dataset.id); });
  onPanel('rocket', (open) => { if (!open) D.look(null); else draw(true); });
  const step = (n) => () => { if (box.hidden) return false; const L = DOWNWARD; choose(L[(L.indexOf(chosen) + n + 8) % 8]); return true; };
  window.addEventListener('keydown', (e) => { if (box.hidden || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return; const go = { ArrowUp: step(-1), ArrowLeft: step(-1), ArrowDown: step(1), ArrowRight: step(1), Enter: () => { if (document.activeElement && document.activeElement.dataset.do) return false; const b = box.querySelector('.rk-what .btn.primary:not(:disabled)'); if (b) act(b.dataset.do); return true; }, KeyE: () => { if (e.repeat) return true; togglePanel('rocket', false); return true; } }[e.code]; if (go && go()) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
}
/** Twice a second while it is open: what you carry changes, and the work goes on. Too far off, it closes. */
export function drawRocketPanel(dt) {
  if (!box || box.hidden || (slow -= dt) > 0) return; slow = 0.5; const it = D.thePad(); if (!it || Math.hypot(it.x - player.x, it.z - player.z) > 34) { togglePanel('rocket', false); return; } draw(false);
}
