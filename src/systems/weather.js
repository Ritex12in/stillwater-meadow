// Weather: clear, rain, thunderstorm, fog and snow. On its own (Auto) it is the land's: the field in
// systems/weatherfield.js, felt where you stand, the same for everyone in a world at the same
// moment of the game's clock. Or picked by hand.
// Owns the precipitation, lightning, mist banks and the rainbow, reshapes the sky palette, and turns the one wind that all
// goes by (core/materials.js WIND_DIR) to blow as it does where you are.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { TAU, clamp, lerp, damp, smooth, rnd } from '../core/math.js';
import { query } from '../core/env.js';
import { lakePoint, HOME, rawHeight } from '../core/shape.js';
import { glowTex, wxU, windU, turnWind, WIND_DIR } from '../core/materials.js';
import { seasonState, hooks } from '../core/state.js';
import { makeFalling } from '../world/particles.js';
import { waterU } from '../world/water.js';
import { voice, audio } from './audio.js';
import { weatherAt, windAt, leanAt } from './weatherfield.js';
import { cloudU, rainLid } from '../world/skyclouds.js';
import { daysGone, DAY } from './clock.js';

export const WX_TYPES = {
  clear: { cloud: 0.08, rain: 0, storm: 0, fog: 0, snow: 0, wind: 0.3 },
  rain: { cloud: 0.78, rain: 0.6, storm: 0, fog: 0.12, snow: 0, wind: 0.5 },
  storm: { cloud: 1, rain: 1, storm: 1, fog: 0.2, snow: 0, wind: 1 },
  fog: { cloud: 0.35, rain: 0, storm: 0, fog: 1, snow: 0, wind: 0.08 },
  snow: { cloud: 0.34, rain: 0, storm: 0, fog: 0.08, snow: 1, wind: 0.25 }, // gentle snowfall under a breaking sky: moon and stars still show
};
const WX_KEYS = ['cloud', 'rain', 'storm', 'fog', 'snow', 'wind'];
export const WX_LABEL = { clear: '', rain: 'Rain', storm: 'Thunderstorm', fog: 'Fog', snow: 'Snow' };
let said = 'clear';
/** What is falling just now, or lies in the air, in a word: not what is on its way. (The corner of the screen said "Rain" under a blue sky, and nothing while it still poured.) */
export function weatherSaid() {
  const is = (k, v, from) => v > (said === k ? from * 0.6 : from);
  said = is('storm', wx.storm, 0.45) ? 'storm' : is('snow', wx.snow, 0.2) ? 'snow' : is('rain', wx.rain, 0.18) ? 'rain' : is('fog', wx.fog, 0.4) ? 'fog' : 'clear'; return WX_LABEL[said];
}
export const WX_ORDER = ['auto', 'clear', 'rain', 'storm', 'fog', 'snow'];
const RAINBOW_SECONDS = 80;

export const wx = { auto: true, type: 'clear', rate: 0.12, nextChange: rnd(240, 420), wet: 0, cover: 0, fresh: 0, flash: 0, reflash: 0, nextBolt: 6, rainedRecently: false, rainbowT: 0, fromUrl: false };
WX_KEYS.forEach((k) => { wx[k] = WX_TYPES.clear[k]; });
const urlWeather = query.get('weather');
if (WX_TYPES[urlWeather]) { wx.auto = false; wx.type = urlWeather; wx.fromUrl = true; WX_KEYS.forEach((k) => { wx[k] = WX_TYPES[urlWeather][k]; }); }

const listeners = new Set();
export const onWeatherChange = (fn) => listeners.add(fn);
const changed = () => listeners.forEach((fn) => fn());

export function setWeather(type, manual) {
  if (!WX_TYPES[type]) return;
  wx.type = type;
  if (manual) { wx.auto = false; wx.rate = 0.45; } else wx.rate = 0.12;
  changed();
}
export function goAutoWeather() {
  wx.auto = true;
  wx.rate = 0.12;
  wx.nextChange = 0; // (look at the land's weather straight away)
  changed();
}
let fairTill = 0;
/** Fair weather from now for a part of a day, at once (the first morning: features/arrival.js), if it is left to itself. */
export function fairFor(days) { if (!wx.auto) return; fairTill = daysGone() + days; wx.nextChange = 0; WX_KEYS.forEach((k) => { wx[k] = WX_TYPES.clear[k]; }); }
/** Restore a saved weather choice without the slow fade. */
export function restoreWeather(saved) {
  if (!saved || wx.fromUrl) return;
  if (saved.auto) { wx.auto = true; return; }
  if (!WX_TYPES[saved.type]) return;
  wx.auto = false; wx.type = saved.type;
  WX_KEYS.forEach((k) => { wx[k] = WX_TYPES[saved.type][k]; });
  changed();
}

// ── Palette ────────────────────────────────────────────────────
const greyTmp = new THREE.Color(), flashC = new THREE.Color();
export const white = new THREE.Color(1, 1, 1);
function toGrey(c, amt, dark) {
  const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
  greyTmp.setRGB(l, l, l * 1.04);
  c.lerp(greyTmp, amt).multiplyScalar(dark);
}
/** Overcast, fog, snow and lightning reshape the sampled time-of-day palette. */
export function weatherModify(cur) {
  const oc = wx.cloud, st = wx.storm;
  const dark = 1 - oc * 0.28 - st * 0.25;
  toGrey(cur.top, oc * 0.8, dark);
  toGrey(cur.horizon, oc * 0.7, 1 - oc * 0.18 - st * 0.25);
  toGrey(cur.cloud, oc * 0.6, 1 - oc * 0.35 - st * 0.3);
  toGrey(cur.deep, oc * 0.5, dark);
  toGrey(cur.shallow, oc * 0.5, dark);
  cur.glow.multiplyScalar(1 - oc * 0.85);
  const lightLevel = 0.25 + 0.75 * Math.max(cur.day, 0.05);
  if (wx.snow > 0.001) cur.horizon.lerp(greyTmp.setRGB(0.74, 0.82, 1.0).multiplyScalar(lightLevel), wx.snow * 0.3);
  if (wx.fog > 0.001) cur.horizon.lerp(greyTmp.setRGB(0.8, 0.82, 0.84).multiplyScalar(lightLevel), wx.fog * 0.6);
  cur.lightI *= 1 - oc * 0.62 - st * 0.15;
  cur.hemiI *= 1 + oc * 0.25;
  cur.fogNear = lerp(cur.fogNear, 4, wx.fog) * (1 - wx.rain * 0.4);
  cur.fogFar = lerp(cur.fogFar, 55, wx.fog) * (1 - wx.rain * 0.35 - wx.snow * 0.3);
  cur.stars *= (1 - oc) * (1 - smooth(0.35, 0.75, oc)) * Math.exp(-2.5 * wx.fog * wx.fog); // (none through rain clouds or thick fog; a breaking sky in snow still shows them)
  if (wx.flash > 0.001) {
    flashC.setRGB(0.55, 0.6, 0.75).multiplyScalar(wx.flash);
    cur.top.add(flashC); cur.horizon.add(flashC); cur.cloud.add(flashC);
    cur.hemiI += wx.flash * 1.4;
    cur.amb += wx.flash * 0.5;
  }
}

// ── Scene pieces ───────────────────────────────────────────────
let rain, snow, bolt, boltGeo, boltMat, rainbow, rainbowMat;
const mists = [];
export function buildWeather() {
  rain = makeFalling({ count: 2600, box: [40, 26, 40], speed: [0.85, 1.15], lines: true, stretch: 0.6 });
  snow = makeFalling({ count: 2600, box: [44, 24, 44], speed: [0.7, 1.4], size: 0.19, map: glowTex, sway: 0.6 });

  boltGeo = new THREE.BufferGeometry();
  boltGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
  boltMat = new THREE.LineBasicMaterial({ color: '#eef3ff', transparent: true, opacity: 0, fog: false, depthWrite: false });
  bolt = new THREE.Line(boltGeo, boltMat);
  bolt.frustumCulled = false; bolt.visible = false;
  scene.add(bolt);

  const mistTex = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 96;
    const g = c.getContext('2d');
    for (let i = 0; i < 9; i++) {
      const x = 40 + i * 22 + rnd(-10, 10), y = 48 + rnd(-10, 10), r = rnd(26, 44);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.32)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 256, 96);
    }
    return new THREE.CanvasTexture(c);
  })();
  for (let i = 0; i < 16; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, transparent: true, depthWrite: false, opacity: 0 }));
    const a = rnd() * TAU, tt = rnd(0.2, 1.7), pt = lakePoint(a, tt), lift = rnd(0.6, 1.6);
    sp.position.set(pt.x, Math.max(rawHeight(pt.x, pt.z), 0) + lift, pt.z);
    sp.scale.set(rnd(16, 28), rnd(3.5, 6), 1);
    sp.visible = false;
    scene.add(sp);
    mists.push({ sp, bx: pt.x, p: rnd() * TAU, a: a - HOME.ang, tt, lift });
  }
  // you have come to another lake: the mist lies over that one (each wisp at its own place round it)
  hooks.lake.push((lake) => {
    for (const m of mists) { const pt = lake.point(m.a + lake.ang, m.tt); m.bx = pt.x; m.sp.position.set(pt.x, Math.max(rawHeight(pt.x, pt.z), 0) + m.lift, pt.z); }
  });

  rainbowMat = new THREE.ShaderMaterial({
    uniforms: { uAmt: { value: 0 } },
    transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uAmt; varying vec2 vUv;
      float hump(float x, float at) { x = (x - at) / 0.21; return exp(-x * x); }
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float band = (length(p) - 0.86) / 0.1;
        if (band < 0.0 || band > 1.0) discard;
        // red outside, violet inside, each colour running softly into the next: a veil of light on the sky, not a band of paint
        vec3 c = vec3(hump(band, 0.78) + 0.35 * hump(band, 0.12), 0.8 * hump(band, 0.52), hump(band, 0.27));
        float edge = smoothstep(0.0, 0.2, band) * smoothstep(1.0, 0.8, band);
        gl_FragColor = vec4(c * edge * smoothstep(-0.05, 0.3, p.y) * uAmt * 0.23, 1.0);
      }`,
  });
  rainbow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), rainbowMat);
  rainbow.frustumCulled = false; rainbow.visible = false;
  scene.add(rainbow);
}
export const resizeWeather = (h) => { rain.resize(h); snow.resize(h); };

function thunder(delay, dist) {
  const v = voice(0, 0, 1e9, 1, 'ambience'); // thunder is everywhere
  if (!v) return;
  const { ctx, out } = v, t0 = ctx.currentTime + delay;
  const src = ctx.createBufferSource(); src.buffer = audio.brownBuf; src.playbackRate.value = rnd(0.45, 0.75);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = rnd(140, 260);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(0.9 * (1.4 - dist / 260), t0 + 0.12);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + rnd(3, 5.5));
  src.connect(lp).connect(g).connect(out);
  src.start(t0, rnd(0, 3)); src.stop(t0 + 6);
}
function strike(center) {
  wx.flash = 1; wx.reflash = rnd(0.08, 0.2);
  const az = rnd() * TAU, dist = rnd(150, 260);
  let x = center.x + Math.cos(az) * dist, z = center.z + Math.sin(az) * dist, y = Math.max(0, rawHeight(x, z)) - 2; // (from the ground up, as high as that is)
  const arr = boltGeo.attributes.position.array;
  for (let i = 0; i < 16; i++) {
    arr[i * 3] = x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = z;
    x += rnd(-7, 7); z += rnd(-7, 7); y += 97 / 15;
  }
  boltGeo.attributes.position.needsUpdate = true;
  thunder(rnd(0.8, 3.2), dist);
}

const rainStopListeners = new Set();
/** Called once when rain clears, with whether it's light enough for a rainbow. */
export const onRainStopped = (fn) => rainStopListeners.add(fn);

/** The wind where you are (systems/weatherfield.js): metres a second on the plane, and how strong. */
export const blow = { x: 3.6, z: 1.8, speed: 4 };
let blowIn = 0, blowX = NaN, blowZ = NaN;
/** All that bends and drifts comes round to the wind where you are by degrees; in another place, at once. */
function followWind(dt, x, z) {
  const jump = !(Math.hypot(x - blowX, z - blowZ) < 200); blowX = x; blowZ = z;
  if ((blowIn -= dt) <= 0 || jump) { blowIn = 0.5; windAt(x, z, blow); }
  const was = Math.atan2(WIND_DIR[1], WIND_DIR[0]), by = Math.atan2(blow.z, blow.x) - was;
  turnWind(was + Math.atan2(Math.sin(by), Math.cos(by)) * (jump ? 1 : 1 - Math.exp(-dt / 8)), x, z);
}

const lean = { x: 0, z: 0 }, NONE = { x: 0, z: 0 };
/** `env` = { hour, sunElev, center } */
export function updateWeather(dt, env) {
  followWind(dt, env.center.x, env.center.z);
  // on its own: the land's weather where you stand, looked up now and then and eased toward
  if (wx.auto) {
    wx.nextChange -= dt;
    if (wx.nextChange <= 0 || !wx.field) {
      wx.nextChange = 1;
      wx.field = daysGone() < fairTill ? { type: 'clear', ...WX_TYPES.clear } : weatherAt(env.center.x, env.center.z, daysGone() * DAY, env.hour);
      if (wx.field.type !== wx.type) { wx.type = wx.field.type; changed(); }
      if (wx.field.share) leanAt(env.center.x, env.center.z, wx.field.share, lean); // (the sky is darker on the side the rain is on)
    }
  }
  const target = wx.auto && wx.field ? wx.field : WX_TYPES[wx.type];
  WX_KEYS.forEach((k) => { wx[k] = damp(wx[k], target[k], wx.rate, dt); });
  const by = wx.auto && wx.field && wx.field.share ? lean : NONE, L = cloudU.cLean.value; L.set(damp(L.x, by.x, 0.12, dt), damp(L.y, by.z, 0.12, dt));
  wx.wet = clamp(wx.wet + (wx.rain > 0.2 ? dt * 0.05 * wx.rain : -dt * 0.006), 0, 1);
  // snow fallen from the sky, melting by degrees: the ground and the grass take this, and work the season's own snow out spot by spot. (Until 2026-12-25 the season's
  // snow where you stand was counted in with it: a step into the snow country turned all the ground in sight white, and it stayed so for two minutes after you left)
  wx.fresh = clamp(wx.fresh + (wx.snow > 0.4 ? dt * 0.012 * wx.snow : -dt * (0.005 + Math.max(0, env.sunElev) * 0.0003)), 0, 1);
  wxU.fresh.value = smooth(0, 1, wx.fresh);
  wx.cover = damp(wx.cover, Math.max(wx.fresh, seasonState.coverFloor), 0.6, dt); // (the snow where you stand: footprints, steps, the lake's ice. Trees, stones and things each have their own place's: world/snowmap.js)
  waterU.uSnowIce.value = smooth(0, 1, wx.cover);
  wxU.wet.value = wx.wet * (1 - wx.cover);
  windU.value = 0.55 + wx.wind * 1.4;
  waterU.uRain.value = rainLid.value = wx.rain; cloudU.cMist.value = wx.fog;

  if (wx.storm > 0.5) { wx.nextBolt -= dt; if (wx.nextBolt <= 0) { strike(env.center); wx.nextBolt = rnd(5, 14); } }
  if (wx.reflash > 0) { wx.reflash -= dt; if (wx.reflash <= 0) wx.flash = Math.max(wx.flash, 0.75); }
  wx.flash = Math.max(0, wx.flash - dt * 3.5);
  bolt.visible = wx.flash > 0.3;
  boltMat.opacity = wx.flash;

  if (wx.rain > 0.4) wx.rainedRecently = true;
  if (wx.rainedRecently && wx.rain < 0.12 && target.rain < 0.05) {
    wx.rainedRecently = false;
    rainStopListeners.forEach((fn) => fn());
    if (env.sunElev > 4 && wx.type !== 'snow') wx.rainbowT = RAINBOW_SECONDS;
  }
  if (wx.rainbowT > 0) wx.rainbowT -= dt;
}

const antiSun = new THREE.Vector3();
/** Particles, mist and rainbow follow the camera. */
export function updatePrecip(dt, t, camera, cur, sunDir, sunElev) {
  const cam = camera.position;
  const gale = 0.3 + blow.speed * 0.3 + wx.storm * 4.5, lean = gale * (0.035 + wx.storm * 0.05);
  rain.update(dt, t, cam, wx.rain * 1.15, 16.5, gale * WIND_DIR[0], gale * WIND_DIR[1]);
  if (rain.obj.visible) {
    rain.u.uSlant.value.set(lean * WIND_DIR[0], lean * WIND_DIR[1]);
    rain.u.uOpacity.value = 0.32 + wx.storm * 0.25;
    rain.u.uTint.value.copy(cur.horizon).lerp(white, 0.45);
  }
  const flurry = 0.4 + wx.wind * 1.5;
  snow.update(dt, t, cam, wx.snow * 1.15, 1.0, flurry * WIND_DIR[0], flurry * WIND_DIR[1]);
  if (snow.obj.visible) {
    snow.u.uOpacity.value = Math.min(1, wx.snow * 1.4);
    snow.u.uTint.value.setScalar(0.35 + 0.65 * Math.max(cur.day, 0.25));
  }
  for (const m of mists) {
    m.sp.visible = wx.fog > 0.02;
    if (!m.sp.visible) continue;
    m.sp.material.opacity = wx.fog * 0.5;
    m.sp.material.color.copy(cur.horizon).lerp(white, 0.35);
    m.sp.position.x = m.bx + Math.sin(t * 0.05 + m.p) * 4;
  }
  let rb = 0;
  if (wx.rainbowT > 0) {
    rb = clamp((RAINBOW_SECONDS - wx.rainbowT) / 8, 0, 1) * clamp(wx.rainbowT / 12, 0, 1)
      * (1 - clamp(wx.cloud * 1.5 - 0.2, 0, 1)) * smooth(2, 8, sunElev) * smooth(45, 38, sunElev);
  }
  rainbow.visible = rb > 0.01;
  if (rainbow.visible) {
    antiSun.copy(sunDir).negate();
    const D = 420;
    rainbow.position.copy(cam).addScaledVector(antiSun, D);
    rainbow.scale.setScalar((D * Math.tan(THREE.MathUtils.degToRad(42))) / 0.91);
    rainbow.lookAt(cam);
    rainbowMat.uniforms.uAmt.value = rb;
  }
}
