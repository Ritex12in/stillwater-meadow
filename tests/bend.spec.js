// The world drawn on a ball (core/bend.js): what is far sinks behind the curve, in the picture and nowhere else.
import { test, expect } from './harness.js';
import { open } from './helpers.js';

test('the ball in numbers: how far things sink, where the horizon lies, and what is behind the curve is left out', async () => {
  // (needs no page: plain sums)
  const THREE = await import('three'), B = await import('../src/core/bend.js'), { clearAir } = await import('../src/core/atmosphere.js');
  expect(B.sunk(500), 'ten metres down at half a kilometre').toBeCloseTo(-9.7, 1); expect(B.sunk(1000)).toBeCloseTo(-38.9, 1); expect(B.sunk(2000)).toBeCloseTo(-155.5, 1);
  expect(Math.round(B.horizon(2)), 'the horizon from the water\'s edge').toBe(227); expect(Math.round(B.horizon(100)), 'and from a hill').toBe(1602);
  expect(Math.asin(B.dipFrom(100)) * 180 / Math.PI, 'which lies seven degrees below level there').toBeCloseTo(7.1, 1);
  const cam = new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 6000), F = new THREE.Frustum(), M = new THREE.Matrix4(), at = new THREE.Vector3();
  const seen = (eye, off, y, r = 4) => { cam.position.set(0, eye, 0); cam.lookAt(0, eye, -100); cam.updateMatrixWorld(true); F.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); return F.intersectsSphere(new THREE.Sphere(at.set(0, y, -off), r)); };
  expect(seen(2, 200, 2), 'a hull before the horizon').toBe(true); expect(seen(2, 900, 2), 'and far behind it').toBe(false); expect(seen(2, 900, 40), 'whose masthead still shows').toBe(true); expect(seen(60, 900, 2), 'and which a hill lets you see').toBe(true);
  // (looking up from a hill the plane still has a thing two kilometres off at the picture's lower edge; on the ball it has sunk below it)
  cam.position.set(0, 100, 0); cam.lookAt(0, 160, -100); cam.updateMatrixWorld(true); F.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const S = new THREE.Sphere(new THREE.Vector3(0, 230, -2000), 5);
  expect(F.intersectsSphere(S), 'sunk out of the picture').toBe(false); B.setBend(false); expect(F.intersectsSphere(S), 'flat it is in it').toBe(true); expect(seen(2, 900, 2)).toBe(true); expect(B.sunk(1000, 5)).toBe(5); B.setBend(true);
  // (the haze draws back as you climb: how much of the land's colour is lost in it, d metres off, as core/atmosphere.js landHaze reckons it)
  const air = (y, thick, reach) => { const a = { fogNear: 60, fogFar: 360 }; clearAir(a, y, thick, reach); return a; }, lost = (a, d) => { const t = Math.min(1, Math.max(0, (d - a.fogNear) / (a.fogFar - a.fogNear))); return t * t * (3 - 2 * t) * 0.62 + 0.38 * (1 - Math.exp(-d / 3500)); };
  expect(air(2), 'on the ground the haze is as ever').toEqual({ fogNear: 60, fogFar: 360 }); expect(air(24), 'and on a low hill').toEqual({ fogNear: 60, fogFar: 360 }); expect(air(600, 1), 'and above fog').toEqual({ fogNear: 60, fogFar: 360 });
  for (const y of [400, 600, 1000]) { expect(lost(air(y), 1000), `${y} m up: the land a kilometre off has its colours`).toBeLessThan(0.15); expect(lost(air(y), 2000), 'and two off').toBeLessThan(0.4); expect(lost(air(y), B.horizon(y)), 'and is pale at the horizon').toBeGreaterThan(0.75); }
  expect(lost(air(600, 0, 2600), 2600), 'and where the land drawn ends, before the horizon').toBeGreaterThan(0.75);
  let was = 0; for (let y = 0; y < 1500; y += 5) { const a = air(y); expect(a.fogFar, 'the higher the clearer').toBeGreaterThanOrEqual(was); expect(a.fogFar).toBeGreaterThan(a.fogNear); was = a.fogFar; }
});

test('the ball in the picture: a light two kilometres off is drawn where the numbers say, 156 m down; `bend off` lays the world flat', async ({ page }) => {
  const odd = []; page.on('console', (m) => { if (/^The ball:|^Sun haze/.test(m.text())) odd.push(m.text()); });
  const errors = await open(page, 'weather=clear');
  const r = await page.evaluate(async () => {
    const url = (re) => performance.getEntriesByType('resource').map((e) => e.name).filter((x) => re.test(x)).pop(), B = await import(url(/\/src\/core\/bend\.js/)), R = await import(url(/\/src\/core\/render\.js/)), T0 = await import(url(/\/three(\.module)?\.js/)), THREE = T0.default && T0.default.Scene ? T0.default : T0;
    const m = window.__meadow, gl = m.renderer, N = 256, to = new THREE.WebGLRenderTarget(N, N), buf = new Uint8Array(N * N * 4), S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(16, 1, 1, 6000), out = {};
    const light = new THREE.Mesh(new THREE.SphereGeometry(16, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff })); light.position.set(300, 0, -1500); S.add(light); S.onBeforeRender = R.scene.onBeforeRender; S.onAfterRender = R.scene.onAfterRender;
    cam.position.set(300, 200, 500); cam.lookAt(300, -78, -1500); cam.updateMatrixWorld(true); // (200 m up: from sixty the light would lie behind the horizon, and is rightly not drawn at all)
    const drawn = () => { gl.setRenderTarget(to); gl.clear(); gl.render(S, cam); gl.readRenderTargetPixels(to, 0, 0, N, N, buf); gl.setRenderTarget(null); let n = 0, y = 0; for (let k = 0; k < N * N; k++) if (buf[k * 4] > 128) { n++; y += Math.floor(k / N) + 0.5; } return n ? y / n : -1; };
    const told = () => (B.bentPoint(new THREE.Vector3().copy(light.position), cam).project(cam).y + 1) / 2 * N;
    for (let k = 0; k < 200 && drawn() < 0; k++) await new Promise((r) => setTimeout(r, 50)); // (what is new to the game is left out of the picture until its shader is ready: core/ahead.js)
    out.ball = [drawn(), told()]; m.command('bend off'); out.flat = [drawn(), told(), B.bendOn()]; m.command('bend on'); out.back = B.bendOn(); to.dispose(); return out;
  });
  expect(Math.abs(r.ball[0] - r.ball[1]), `drawn at line ${r.ball[0].toFixed(1)}, reckoned at ${r.ball[1].toFixed(1)}`).toBeLessThan(1);
  expect(Math.abs(r.flat[0] - r.flat[1])).toBeLessThan(1); expect(r.flat[2], 'the typed command').toBe(false); expect(r.back).toBe(true);
  expect(r.flat[0] - r.ball[0], 'and that is a good deal lower than on the plane').toBeGreaterThan(50);
  expect(odd, 'three\'s shaders took the change').toEqual([]); expect(errors).toEqual([]);
});
