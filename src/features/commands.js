// The debug commands (ui/console.js: the `/` key). What the World panel's pickers and lists used to
// do, and a few things more:
//   help                      the commands
//   time 14 | 14:30 | +2 | -1 | live     the time of day
//   weather clear|rain|storm|fog|snow|auto
//   season spring|summer|autumn|winter|auto
//   pos                       where you are: the spot, its height, continent, belt, biome
//   tp <x> <z> | tp home      go to a spot
//   goto                      the kinds of country and things there are to go to, and how far each is
//   goto <kind>               go to the nearest: a kind of country (desert, swamp, snow ...), or
//                             waystone, harbour, cairn, castle (any building), glider, lake; or a small thing
//                             to come upon (hives, well, igloo ... within 1500 m; "curio" for any of them)
//   lakes | lake <n>          the lakes about you; go to one of them
//   give <item> [n] | take <item>     glider, rod, tent, lantern, cone
//   map | map <km>            show the map of the continent you are on, or that far about you
//   wake | wake all | wake <km>       wake the waystones and make the harbours known: within 3 km, on the
//                             continent you are on, or that far about you
//   speed <x>                 how fast you walk and run, times x
//   tick rate <x> | tick freeze | tick unfreeze | tick step [n]     how fast the game runs: faster or
//                             slower than real time, stopped, or stepped on by sixtieths of a second
//   report [what is wrong]    saves a picture of the view and a file of how everything stands (the seed,
//                             where you are, the time, the weather, what you carry, what is drawn, the
//                             machine, the errors seen) to your downloads, to hand over with a complaint
//   seed [text]               this world's seed; or go to another world
//   trees | trees off         the new kinds of tree (world/newtrees.js, not in the world yet) set in a ring
//                             round you, to be judged in the game's own light; or taken away again
import * as THREE from 'three';
import { registerCommand, commandList } from '../ui/console.js';
import { scene } from '../core/render.js';
import { fit } from '../core/assets.js';
import { std, col, weatherize, addWind, softEdges, cutoutDepth } from '../core/materials.js';
import { timeCtl, setManual, goLive, formatHour } from '../systems/time.js';
import { dayNow, daysLeft, setDays, daysGone } from '../systems/clock.js';
import { wx, setWeather, goAutoWeather, WX_ORDER } from '../systems/weather.js';
import { setSeasonMode, seasonMode, SEASON_MODES } from './seasons.js';
import { HOME, SPAWN, heartLayout, sitesNear, harboursNear, continentAt, latitudeAt, beltOf, height, biomeAt, lakesNear, walkable } from '../core/shape.js';
import { player } from '../characters/player.js';
import { clock } from '../core/clock.js';
import { nearestCountries } from '../ui/countries.js';
import { store, saveSoon, worldSeedText, seedOf, goToWorld } from '../systems/save.js';
import { placeName, setWaystoneAwake } from '../world/landmarks.js';
import { isAwake, knownHarbours, harbourKnown } from './waypoints.js';
import { add as addToPack, count as countInPack, takeAll, kindOf } from '../systems/pack.js';
import { reveal, CELL } from '../systems/explored.js';
import { gliderView } from './glider.js';
import { hereText } from '../ui/world-panel.js';
import { nearestCurio } from '../world/wilds.js';
import { callWhale } from './whales.js';
import { callStag } from './whitestag.js';
import { CURIOS, CURIO_KINDS } from '../world/curios.js';

const far = (m) => (m < 60 ? 'here' : m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);
let lastReport = null;
/** For tests: the last report made ({ name, info, picture: whether a picture was taken }). */
export const lastReportView = () => lastReport;
const SITES = ['heart', 'waystone', 'pagoda', 'castle', 'ruin', 'hut', 'windmill', 'circle', 'cairn', 'tower', 'spring', 'icecastle', 'palace', 'lavabridge', 'grotto', 'volcano', 'beachhut', 'ship'];

/** `go(x, z, faceX, faceZ)` takes you to a spot; `visitLake(id)` to a lake's shore; `report()` gives the view and how things stand. */
export function initCommands({ go, visitLake, report }) {
  registerCommand('help', 'the commands', () => commandList().map((c) => `${c.name.padEnd(8)} ${c.help}`));

  registerCommand('time', 'time 14 | 14:30 | +2 | -1 | live', (a) => {
    const v = (a[0] || '').toLowerCase();
    if (!v) return `It is ${formatHour(timeCtl.target)} (${timeCtl.live ? 'live' : 'held'}).`;
    if (v === 'live') { goLive(); return 'The clock runs.'; }
    const m = /^([+-]?)(\d{1,2})(?::(\d{2}))?(\.\d+)?$/.exec(v);
    if (!m) return 'time 14 | 14:30 | +2 | -1 | live';
    const h = +m[2] + (m[3] ? +m[3] / 60 : 0) + (m[4] ? +m[4] : 0);
    setManual(m[1] ? timeCtl.target + (m[1] === '-' ? -h : h) : h);
    return `It is ${formatHour(timeCtl.target)}.`;
  });

  registerCommand('day', 'day 12 | +1', (a) => {
    const m = /^(\+?)(\d{1,2})$/.exec(a[0] || ''); if (a[0] && !m) return 'day 12 | +1';
    if (m) { setDays(m[1] ? daysGone() + +m[2] : Math.max(1, +m[2]) - 1 + (daysGone() % 1)); goLive(); }
    return `Day ${dayNow()}, ${daysLeft()} left.`;
  });

  registerCommand('weather', WX_ORDER.join(' | '), (a) => {
    const v = (a[0] || '').toLowerCase();
    if (!v) return `The weather is ${wx.type}${wx.auto ? ' (on its own)' : ' (held)'}.`;
    if (!WX_ORDER.includes(v)) return 'weather ' + WX_ORDER.join(' | ');
    if (v === 'auto') goAutoWeather(); else setWeather(v, true);
    return v === 'auto' ? 'The weather changes on its own.' : `The weather is ${v}.`;
  });

  registerCommand('season', SEASON_MODES.join(' | '), (a) => {
    const v = (a[0] || '').toLowerCase();
    if (!v) return `${seasonMode() === 'auto' ? 'Each place keeps its own season (auto)' : 'Held everywhere at ' + seasonMode() + ', for a look (season auto to let go)'}. ${hereText()}`;
    if (!SEASON_MODES.includes(v)) return 'season ' + SEASON_MODES.join(' | ');
    setSeasonMode(v);
    return v === 'auto' ? 'The year turns on its own.' : `The season is ${v}.`;
  });

  registerCommand('pos', 'where you are', () => {
    const c = continentAt(player.x, player.z), L = latitudeAt(player.x, player.z), b = biomeAt(player.x, player.z, height(player.x, player.z));
    return [`x ${player.x.toFixed(1)}  z ${player.z.toFixed(1)}  height ${player.y.toFixed(1)} m  ·  ${far(Math.hypot(player.x - HOME.x, player.z - HOME.z))} from home`,
      `${c ? c.name : 'open sea'} · ${beltOf(L)} belt (latitude ${L.toFixed(2)})${b ? ' · ' + b.id : ''}`, hereText()];
  });

  registerCommand('tp', 'tp <x> <z> | tp home', (a) => {
    if ((a[0] || '').toLowerCase() === 'home') { go(SPAWN.x, SPAWN.z, HOME.x, HOME.z); return 'Home.'; }
    const x = +a[0], z = +a[1];
    if (!Number.isFinite(x) || !Number.isFinite(z)) return 'tp <x> <z> | tp home';
    go(x, z);
    return `At ${player.x.toFixed(0)}, ${player.z.toFixed(0)}${walkable(x, z) ? '' : ' (the nearest ground to stand on)'}.`;
  });

  // the nearest of a kind of thing: { name, x, z, faceX, faceZ } or null
  const nearest = (kind) => {
    const x = player.x, z = player.z;
    if (kind === 'harbour') { const h = harboursNear(x, z, 12000)[0]; return h && { name: h.name, x: h.ax, z: h.az, faceX: h.x, faceZ: h.z }; }
    if (kind === 'glider') { const s = gliderView().spot; return s && { name: 'the glider, by the ' + s.name, x: s.x + 1.2, z: s.z, faceX: s.x, faceZ: s.z }; }
    if (kind === 'lake') { const L = lakesNear(x, z, 3000).filter((q) => Math.hypot(q.x - x, q.z - z) > q.rmax + 20)[0]; return L && { name: L.name, lake: L.id }; }
    if (SITES.includes(kind) && !['grotto', 'volcano'].includes(kind)) { const s = sitesNear(x, z, 6000, kind).filter((q) => Math.hypot(q.x - x, q.z - z) > 12)[0]; if (!s) return null; if (kind === 'heart') { const L = heartLayout(s); return { name: placeName(s), x: L.view.x, z: L.view.z, faceX: L.fall.x, faceZ: L.fall.z }; } /* (a heart: to its front door, looking up at the fall) */ const r = (s.out || 2) + 3, d = Math.hypot(x - s.x, z - s.z) || 1; return { name: placeName(s), x: s.x + (x - s.x) / d * r, z: s.z + (z - s.z) / d * r, faceX: s.x, faceZ: s.z }; }
    if (kind === 'curio' || CURIO_KINDS.includes(kind)) { const q = nearestCurio(x, z, kind === 'curio' ? null : kind); if (!q) return null; const r = q.r + 4; return { name: CURIOS[q.kind].name, x: q.x + Math.sin(q.ry) * r, z: q.z + Math.cos(q.ry) * r, faceX: q.x, faceZ: q.z }; } // (to its front)
    const c = nearestCountries(x, z).find((q) => q.id === kind);
    return c && c.far !== null ? { name: c.name, x: c.x, z: c.z, faceX: c.faceX, faceZ: c.faceZ } : null;
  };
  registerCommand('goto', 'goto (lists what there is) | goto <kind>', (a) => {
    const kind = (a[0] || '').toLowerCase();
    if (!kind) return [...nearestCountries(player.x, player.z).map((c) => `${c.id.padEnd(10)} ${c.name} · ${c.far === null ? 'none within 6 km' : far(c.far)}`), 'also: ' + ['lake', 'harbour', 'glider', ...SITES.filter((s) => !['grotto', 'volcano'].includes(s))].join(' '), 'small things: curio (any) ' + CURIO_KINDS.join(' ')];
    const t = nearest(kind);
    if (!t) return `Nothing of that kind within reach: ${kind}.`;
    if (t.lake) visitLake(t.lake); else go(t.x, t.z, t.faceX, t.faceZ);
    return `${t.name}.`;
  });

  // the rare creatures, called up now
  registerCommand('whale', 'whale [leap]: one comes up off the shore before you', (a) => (callWhale((a[0] || '').toLowerCase() === 'leap' ? 'leap' : 'roll') ? 'There, out at sea.' : 'No deep water before you: go to a beach and look out to sea.'));
  registerCommand('stag', 'the white stag, before you', () => (callStag() ? 'Between the trees.' : 'No place for it here.'));

  const lakes = () => lakesNear(player.x, player.z, 1500).slice(0, 9);
  registerCommand('lakes', 'the lakes about you', () => lakes().map((L, i) => `${i + 1}  ${L.name} · ${far(Math.hypot(L.x - player.x, L.z - player.z))}${L.frozen ? ' · frozen' : ''}`));
  registerCommand('lake', 'lake <n>: go to one of them (see lakes)', (a) => {
    const L = lakes()[(+a[0] || 0) - 1];
    if (!L) return 'lake <n>: a number from the list (lakes)';
    return visitLake(L.id) ? `${L.name}.` : `No shore to stand on at ${L.name}.`;
  });

  // things to carry: the glider (kept apart from the backpack), and what the backpack holds one kind to a stack
  const ITEMS = { rod: 'the fishing rod', tent: 'a tent', lantern: 'lanterns', cone: 'pine cones' };
  const itemsHelp = 'glider ' + Object.keys(ITEMS).join(' ');
  registerCommand('give', `give <item> [how many]: ${itemsHelp}`, (a) => {
    const it = (a[0] || '').toLowerCase(), n = Math.max(1, Math.min(99, Math.floor(+a[1]) || 1));
    if (it === 'glider') { store.glider = true; saveSoon(); return 'The glider is yours.'; }
    if (!ITEMS[it]) return `give <item> [how many]: ${itemsHelp}`;
    let got = 0;
    for (let i = 0; i < n; i++) { if ((kindOf(it).max === 1 && countInPack(it)) || !addToPack(it)) break; got++; } // (one is enough of what does not stack)
    saveSoon();
    const have = countInPack(it);
    return got ? `${kindOf(it).name}: ${got} given (you carry ${have}).` : have && kindOf(it).max === 1 ? `You already carry ${ITEMS[it]}.` : 'No room in the backpack.';
  });
  registerCommand('take', `take <item>: ${itemsHelp} (all of it)`, (a) => {
    const it = (a[0] || '').toLowerCase();
    if (it === 'glider') { delete store.glider; saveSoon(); return 'The glider is gone (it lies where it lay).'; }
    if (!ITEMS[it]) return `take <item>: ${itemsHelp}`;
    const had = countInPack(it);
    takeAll(it); saveSoon();
    return had ? `${kindOf(it).name}: ${had} taken away.` : `You carry none.`;
  });

  // the map: show the land without walking it
  registerCommand('map', 'map (the continent you are on) | map <km> (that far about you)', (a) => {
    const km = +a[0], c = continentAt(player.x, player.z);
    if (a[0] && !(km > 0)) return 'map | map <km>';
    const at = km > 0 || !c ? { x: player.x, z: player.z, r: Math.min(km > 0 ? km : 3, 15) * 1000 } : { x: c.x, z: c.z, r: Math.min(c.R * c.s * 1.25 + 1500, 8000) };
    const n = reveal(at.x, at.z, at.r);
    saveSoon();
    return `${(n * CELL * CELL / 1e6).toFixed(1)} km² more of the map shown${km > 0 || !c ? '' : ' (' + c.name + ')'}. Open it with M.`;
  });

  // waystones and harbours: woken and visited without going to them
  const wake = (x, z, r) => {
    const list = Array.isArray(store.waypoints) ? store.waypoints : (store.waypoints = []);
    let stones = 0, ports = 0;
    for (const s of sitesNear(x, z, r, 'waystone')) if (!isAwake(s.id)) { list.push({ id: s.id, name: placeName(s), x: Math.round(s.x * 10) / 10, z: Math.round(s.z * 10) / 10 }); stones++; }
    for (const h of harboursNear(x, z, r)) if (!harbourKnown(h.id)) { knownHarbours().push({ id: h.id, name: h.name, x: Math.round(h.x * 10) / 10, z: Math.round(h.z * 10) / 10, ax: h.ax, az: h.az }); ports++; }
    saveSoon(); setWaystoneAwake(isAwake);
    return `${stones} ${stones === 1 ? 'waystone' : 'waystones'} woken, ${ports} ${ports === 1 ? 'harbour' : 'harbours'} made known. Travel to them from the map (M).`;
  };
  registerCommand('wake', 'wake (within 3 km) | wake all (the continent you are on) | wake <km>: waystones and harbours', (a) => {
    const v = (a[0] || '').toLowerCase(), c = continentAt(player.x, player.z);
    if (v === 'all') return c ? wake(c.x, c.z, Math.min(c.R * c.s * 1.25 + 1500, 8000)) + ` (${c.name})` : wake(player.x, player.z, 3000);
    if (v && !(+v > 0)) return 'wake | wake all | wake <km>';
    return wake(player.x, player.z, Math.min(+v > 0 ? +v : 3, 12) * 1000);
  });

  // how fast you go, and how fast the game runs
  const num = (v, lo, hi) => { const n = +v; return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
  registerCommand('speed', 'speed <x>: how fast you walk and run, times x (0.1 to 20; speed 1 is as usual)', (a) => {
    if (!a[0]) return `You go at ${clock.walk} times your usual speed (${(2.7 * clock.walk).toFixed(1)} m/s walking, ${(5.4 * clock.walk).toFixed(1)} running).`;
    const n = num(a[0], 0.1, 20);
    if (n === null) return 'speed <x>: 0.1 to 20';
    clock.walk = n;
    return n === 1 ? 'You go at your usual speed.' : `You go at ${n} times your usual speed (${(2.7 * n).toFixed(1)} m/s walking, ${(5.4 * n).toFixed(1)} running).`;
  });
  registerCommand('tick', 'tick | tick rate <x> (0.05 to 10) | tick freeze | tick unfreeze | tick step [n]: how fast the game runs', (a) => {
    const v = (a[0] || '').toLowerCase();
    const now = () => (clock.frozen ? `The game is frozen${clock.steps ? ` (${clock.steps} steps to go)` : ''}. tick step [n] moves it on; tick unfreeze lets it run.` : `The game runs at ${clock.rate} times real time (${Math.round(60 * clock.rate)} sixtieths of a second each second).`);
    if (!v) return now();
    if (v === 'rate') { const n = num(a[1], 0.05, 10); if (n === null) return 'tick rate <x>: 0.05 to 10 (1 is real time)'; clock.rate = n; clock.frozen = false; clock.steps = 0; return now(); }
    if (v === 'freeze') { clock.frozen = true; clock.steps = 0; return now(); }
    if (v === 'unfreeze' || v === 'run') { clock.frozen = false; clock.steps = 0; return now(); }
    if (v === 'step') { const n = a[1] === undefined ? 1 : num(a[1], 1, 6000); if (n === null) return 'tick step [n]: 1 to 6000 sixtieths of a second'; clock.frozen = true; clock.steps += Math.floor(n); return `Stepping on ${Math.floor(n)} ${Math.floor(n) === 1 ? 'sixtieth' : 'sixtieths'} of a second (${(Math.floor(n) / 60).toFixed(2)} s), then frozen.`; }
    return 'tick | tick rate <x> | tick freeze | tick unfreeze | tick step [n]';
  });

  // a report to hand over when something is wrong: the view as a picture, and how everything stands
  registerCommand('report', 'report [what is wrong]: saves a picture of the view and a file of how things stand, to your downloads', (a, raw) => {
    const r = report(), d = new Date(), two = (n) => String(n).padStart(2, '0');
    const name = `stillwater-report-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
    r.info.note = raw || '';
    lastReport = { name, info: r.info, picture: typeof r.picture === 'string' && r.picture.startsWith('data:image/png') };
    const save = (href, file) => { const el = document.createElement('a'); el.href = href; el.download = file; document.body.appendChild(el); el.click(); el.remove(); };
    const text = URL.createObjectURL(new Blob([JSON.stringify(r.info, null, 2)], { type: 'application/json' }));
    save(text, name + '.json');
    setTimeout(() => URL.revokeObjectURL(text), 10000);
    if (lastReport.picture) setTimeout(() => save(r.picture, name + '.png'), 300); // (a moment apart: a browser may hold back two downloads at once)
    return [`Saved to your downloads: ${name}.json${lastReport.picture ? ' and ' + name + '.png' : ' (the picture could not be taken)'}.`, 'If the browser asks whether this site may download several files, allow it.'];
  });

  registerCommand('seed', 'seed | seed <text>: this world, or go to another', (a, raw) => {
    if (!raw) return `Seed ${worldSeedText}.`;
    const s = seedOf(raw);
    if (!s) return 'seed <any word, phrase or number>';
    goToWorld(s.text);
    return `To world ${s.text}…`;
  });
  // the new kinds of tree, to be seen in the game's light before any goes into the world: world/newtrees.js
  // is loaded only when asked for. Each stands on the land in a ring round you, in the materials the
  // meadow's trees are drawn with (world/kitplants.js crownStd: wind, weather, soft edges), tinted as its kind.
  let shown = null;
  registerCommand('trees', 'trees | trees off: the new kinds of tree (not in the world yet) in a ring round you', (a) => {
    if (shown) { scene.remove(shown); shown = null; }
    if (a[0] === 'off') return 'The new trees are taken away.';
    const at = { x: player.x, z: player.z };
    import('../world/newtrees.js').then(({ newTrees, KINDS }) => {
      const gen = newTrees(), g = new THREE.Group(), names = Object.keys(KINDS), R = 30;
      names.forEach((name, i) => {
        const K = KINDS[name], t = name.toLowerCase(), an = (i / names.length) * Math.PI * 2;
        // (on dry ground: out along its bearing from 30 m until the land is walkable, or a little to either side)
        let x = at.x + Math.cos(an) * R, z = at.z + Math.sin(an) * R;
        find: for (let d = R; d <= R + 60; d += 4) for (const da of [0, 0.08, -0.08, 0.16, -0.16]) { const qx = at.x + Math.cos(an + da) * d, qz = at.z + Math.sin(an + da) * d; if (walkable(qx, qz)) { x = qx; z = qz; break find; } }
        g.userData[name] = [x, z];
        const parts = fit(Object.fromEntries(Object.entries(gen.models[name + '_2']).map(([k, geo]) => [k, geo.clone()])), K.h, 0.15);
        for (const [part, geo] of Object.entries(parts)) {
          const flower = /Flowers$/.test(part), leafy = flower || /Leaves$/.test(part), map = gen.tex[t + (flower ? '_flowers' : leafy ? '_leaves' : '_bark')];
          const mat = leafy ? softEdges(weatherize(addWind(std('#ffffff', { map, alphaTest: 0.5, side: THREE.DoubleSide, flatShading: false, vertexColors: true }), 0.0022, null, null, 0.07), 'std'))
            : weatherize(std('#ffffff', { map, flatShading: false, vertexColors: true }), 'std');
          const m = new THREE.InstancedMesh(geo, mat, 1);
          m.setMatrixAt(0, new THREE.Matrix4().makeTranslation(x, height(x, z), z));
          m.setColorAt(0, leafy ? col(flower ? K.flowers : K.leaf) : col('#ffffff'));
          m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
          if (leafy) m.customDepthMaterial = cutoutDepth(map);
          m.userData.newTree = name; g.add(m);
        }
      });
      scene.add(g); shown = g; window.__newTrees = g.userData;
    });
    return 'The new kinds of tree, in a ring 30 m round you (trees off takes them away).';
  });
}
