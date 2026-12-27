// The game's own rules in node, without a browser: just enough of one for its modules to load, and the planet of a seed (SEED=3, else 1).
// Import this first, then what you want of src/ with `await import()`. End with process.exit(): some modules leave timers running.
import { registerHooks } from 'node:module';

registerHooks({ load: (url, ctx, next) => (/\.(css|svg|png|glb)(\?.*)?$/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) });
const none = () => {}, el = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : el()), apply: () => el(), set: () => true }), kept = {};
export const SEED = +(process.env.SEED || 1);
Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener: none }), location: { search: '?seed=' + SEED, hash: '', href: 'http://x/?seed=' + SEED }, addEventListener: none, innerWidth: 1600, innerHeight: 900, devicePixelRatio: 1, requestAnimationFrame: none }); globalThis.window = globalThis;
globalThis.document = { createElement: el, addEventListener: none, getElementById: el, querySelector: el, querySelectorAll: () => [], body: el(), documentElement: el(), head: el(), hidden: false };
globalThis.localStorage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; }, removeItem: none };
const { setPlanet } = await import('../../src/core/planet.js'), { makePlanet } = await import('../../src/core/seedcheck.js');
export const PLANET = setPlanet(makePlanet(SEED));
