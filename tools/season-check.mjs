// Dev tool: what the year is like. Prints every tenth of the 80 days at home, on the equator, in a desert, at 60 degrees north and south and near the poles: the word for the season,
// the warmth, the hours of sun, the leaves, how many flowers are out, snow, ice on the lakes, and how much it rains (0 desert .. 1 rainforest).
//   node tools/season-check.mjs        (dev server running; SEED=1, URL=http://127.0.0.1:8080)
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage();
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto((process.env.URL || 'http://127.0.0.1:8080') + '/?seed=' + (process.env.SEED || 1) + '&weather=clear#12');
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
console.log(await p.evaluate(async () => {
  const url = (name) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/' + name + '.js'));
  const [F, S, Y, L, M, T, C] = await Promise.all(['core/fold', 'core/shape', 'core/year', 'core/lie', 'core/measures', 'systems/time', 'systems/clock'].map((f) => import(url(f)))), H = S.HOME, out = [], spots = { home: [F.latLon(H.x, H.z).lat, F.latLon(H.x, H.z).lon] };
  // the first low land near a latitude, going round; the desert is the driest place found on the way
  let least = 9;
  for (const [name, lat] of [['equator', 0], ['north 60', 60], ['south 60', -60], ['far north', 82], ['far south', -82], ['desert', null]]) {
    for (let k = 0; k < 400 && (lat === null || !spots[name]); k++) {
      const la = lat === null ? 40 - (k % 9) * 10 : lat + (k % 5 - 2) * Math.floor(k / 60) * 0.8, lo = k * 7.3 % 360 - 180, q = F.spotOf(F.placeAt(la, lo)); if (L.shoreAt(q.x, q.z) < 0.15) continue;
      const wet = S.rainAt(q.x, q.z); if (lat === null) { if (wet < least) { least = wet; spots[name] = [la, lo]; } } else if (S.height(q.x, q.z) > 2) spots[name] = [la, lo];
    }
  }
  for (const [name, [lat, lon]] of Object.entries(spots)) {
    const q = F.spotOf(F.placeAt(lat, lon)), h = Math.max(0, S.height(q.x, q.z)), c = S.coldAt(q.x, q.z, h), y = Object.assign({}, S.yearAt(q.x, q.z)), wet = S.moistAt(q.x, q.z);
    out.push(`${name} (${lat.toFixed(0)}, ${lon.toFixed(0)}; ${h.toFixed(0)} m high; ${(22 * y.A).toFixed(0)} degrees between its warmest and its coldest month)`);
    for (let day = 1; day <= C.DAYS; day += 10) {
      const year = (M.YEAR_FROM + (day - 1) / C.DAYS) % 1, ph = Y.seasonPhase(year), s = Y.seasonValue(ph), cool = Y.isCooling(ph), dec = -T.TILT * Math.cos(2 * Math.PI * year) * Math.PI / 180, la = lat * Math.PI / 180;
      const sun = 24 / Math.PI * Math.acos(Math.max(-1, Math.min(1, (Math.sin(-0.0145) - Math.sin(la) * Math.sin(dec)) / Math.max(1e-6, Math.cos(la) * Math.cos(dec)))));
      out.push(`  day ${String(day).padStart(2)}  ${S.seasonName(q.x, q.z, ph, year).padEnd(10)} ${(18 - 30 * Y.chillNow(c, s, y)).toFixed(0).padStart(4)} C  sun ${sun.toFixed(1).padStart(4)} h  leaves of ${Y.leavesAt(c, s, cool, y).padEnd(6)} flowers ${Y.flowersOut(c, s, cool, y).toFixed(2)}  snow ${Y.snowFrom(S.snowCold(c, wet), s, y).toFixed(2)}  ice ${Y.iceFrom(c, Y.seasonValue(ph - Y.ICE_LAG), y).toFixed(2)}  rain ${S.rainNow(q.x, q.z, year).toFixed(2)}`);
    }
  }
  return out.join('\n');
}));
await b.close();
