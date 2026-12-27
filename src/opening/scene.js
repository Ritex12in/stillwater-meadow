// The picture behind the opening: your own planet turning in the sun, a ring of 80 marks round it like the dial of a
// watch, one for each day there is, and the rock that is on its way. Plain WebGL2, so that it can run in a worker
// (opening/scene.worker.js) and go on turning while the page is busy building the world; where a browser cannot do
// that, the page runs it itself (opening/opening.js).
//
// It is told what to show by name (SHOTS): where the planet stands and how large, which side of it faces you, where
// the sun is, how near the rock has come. Everything glides from what it is to what is asked, so a story can be hurried
// along without a jump.
//
// Lengths on the picture are in half its height, x to the right, y up, from its middle.
import { setPlanet, outAt, CW, CH } from '../core/planet.js';
import { goodSpots } from '../core/goods.js';
import { YEAR_FROM } from '../core/measures.js';
import { program, whenDone, remember, blank, table, mesh, WHOLE } from '../core/gl2.js';
import { GLOBE, NOISE3, CLOUDS } from '../world/globelook.js';
import { paintProgram, paintGlobe, NEAR_SPAN } from '../world/globepaint.js';
import { rockMesh, ROCK_VERT, ROCK_FRAG } from './rock.js';
import { TITLE, fit, COUNT_FROM, COUNT_RATE, NAMED, NAME_SIZE, FAR_OFF, NEARER } from './stage.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, LENS = 3.7;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };

/**
 * The shots. x, y: the planet's middle; r: its radius; lat, lon: which spot of it faces you (degrees, east of home);
 * roll: how far its pole leans; spin: how fast it turns (degrees a second); sun: how far round from behind you the sun is, high: how high;
 * rx, ry, rs: the rock's place and size; spark: how much of a star it still is; ring: how plain the marks are; count: how many are drawn; marks: what the lands hold; spot: home's; path: the rock's way here;
 * white: how deep in cloud you are; light: the whole picture's; pace: how quickly it all gets there.
 */
export const SHOTS = {
  dark: { ...TITLE, lat: 24, lon: -52, roll: -17, spin: 1.6, sun: 172, high: 8, rx: 1.24, ry: 0.62, rs: 0.0035, spark: 0.75, ring: 0.9, count: 0, marks: 0, spot: 0, path: 0, white: 0, light: 0, pace: 3 },
  title: { ...TITLE, lat: 24, lon: -34, roll: -17, spin: 1.6, sun: 62, high: 20, rx: 1.24, ry: 0.62, rs: 0.0035, spark: 0.75, ring: 1, count: 80, marks: 0, spot: 0, path: 0, white: 0, light: 1, pace: 1.1 },
  small: { x: 0.62, y: 0.10, r: 0.70, lat: 20, lon: 10, roll: -14, spin: 5, sun: 48, high: 22, rx: 1.9, ry: 1.2, rs: 0.003, spark: 0, ring: 0, count: 0, marks: 0, spot: 0, path: 0, white: 0, light: 1, pace: 1.3 },
  // come in a rocket: nothing but stars, and one of them is it; then it comes nearer (opening.js, WAY and THERE)
  way: { ...FAR_OFF, lat: 14, lon: -40, roll: -14, spin: 3, sun: 44, high: 22, rx: 1.9, ry: 1.2, rs: 0.003, spark: 0, ring: 0, count: 0, marks: 0, spot: 0, path: 0, white: 0, light: 1, pace: 1.4 },
  near: { x: 0.56, y: 0.08, r: 0.76, lat: 18, lon: 10, roll: -14, spin: 5, sun: 44, high: 22, rx: 1.9, ry: 1.2, rs: 0.003, spark: 0, ring: 0, count: 0, marks: 0, spot: 0, path: 0, white: 0, light: 1, pace: NEARER },
  star: { x: 1.12, y: -0.62, r: 0.86, lat: 6, lon: 60, roll: -10, spin: 1.4, sun: 96, high: 12, rx: -0.42, ry: 0.40, rs: 0.006, spark: 1, ring: 0, count: 0, marks: 0, spot: 0, path: 0, white: 0, light: 1, pace: 1.2 },
  rock: { x: -1.18, y: 0.56, r: 0.13, lat: 6, lon: 110, roll: -10, spin: 1.4, sun: 78, high: 26, rx: 0.52, ry: 0.10, rs: 0.62, spark: 0, ring: 0, count: 0, marks: 0, spot: 0, path: 0, white: 0, light: 1, pace: 1.15 },
  days: { x: 0.56, y: 0.06, r: 0.54, lat: 20, lon: 170, roll: -14, spin: 2, sun: 66, high: 20, rx: -1.02, ry: 0.70, rs: 0.02, spark: 0.55, ring: 1, count: 80, marks: 0, spot: 0, path: 1, white: 0, light: 1, pace: 1.5 },
  lands: { x: 0.52, y: 0.06, r: 0.68, lat: 16, lon: 240, roll: -12, spin: 11, sun: 46, high: 22, rx: -1.5, ry: 1.2, rs: 0.004, spark: 0.4, ring: 0.35, count: 80, marks: 1, spot: 0, path: 0, white: 0, light: 1, pace: 1.3 },
  home: { x: 0.40, y: 0.04, r: 0.84, lat: null, lon: 0, roll: 0, spin: 0, sun: 40, high: 22, rx: -2, ry: 1.4, rs: 0.003, spark: 0, ring: 0, count: 80, marks: 0, spot: 1, path: 0, white: 0, light: 1, pace: 1.6 },
  dive: { x: 0, y: 0, r: 9.5, lat: null, lon: 0, roll: 0, spin: 0, sun: 40, high: 22, rx: -4, ry: 2.4, rs: 0.003, spark: 0, ring: 0, count: 80, marks: 0, spot: 0.6, path: 0, white: 1, light: 1, pace: 1.35 },
};

const SPACE = `#version 300 es
precision highp float; precision highp int; precision highp samplerCube; precision highp sampler2D;
in vec2 vAt; out vec4 o;
uniform vec4 uView; // the picture's shape, a dot's size, the planet's middle
uniform vec3 uRight, uUp, uEye; uniform float uFar, uReady, uLight, uWhite, uTime; uniform sampler2D uMist;
${NOISE3}
${GLOBE}
void main() {
  vec2 p = vec2(vAt.x * uView.x, vAt.y), at = p - uView.zw; vec3 col = texture(uMist, vec2(at.x / 6.4, at.y / 3.6) + 0.5).rgb; col *= col * uLight / 16.0;
  if (uReady > 0.0 && uWhite < 0.995) { // (deep in the cloud nothing of it is seen: the graphics card is wanted by the world that waits below)
    vec3 ray = normalize(uRight * at.x + uUp * at.y - uEye * ${LENS.toFixed(3)}), eye = uEye * uFar; float b = dot(eye, ray), gap = length(eye - ray * b) - 1.0, dotSize = uView.y * uFar / ${LENS.toFixed(3)}, over = smoothstep(dotSize, -dotSize, gap);
    vec3 near = normalize(eye - ray * b); float inside = max(b * b - uFar * uFar + 1.0, 0.0); vec3 h = normalize(eye + ray * (-b - sqrt(inside)));
    vec3 ball = globe(h, -ray), sky = col * exp(-max(gap, 0.0) * 0.0) + airPast(near, max(gap, 0.0)); col = mix(col, mix(sky, ball, over), uReady);
  }
  // down through the cloud: it comes towards you and goes by, lighter and darker, for as long as the world below takes
  if (uWhite > 0.0) {
    float k = 1.0; if (uWhite < 0.995) { float puff = fbm3(vec3(at * 2.2, uTime * 0.35), 5) * 0.7 + fbm3(vec3(at * 6.0, uTime * 0.6 + 9.0), 3) * 0.3; k = smoothstep(1.02 - uWhite * 1.25, 1.35 - uWhite * 1.1, puff + 0.2); }
    float off = length(p) + 0.16; vec2 to = p / off; float drift = fbm3(vec3(to * 1.7, log(off) * 1.5 - uTime * 0.9), 4) * 0.68 + fbm3(vec3(to * 4.2 + 7.0, log(off) * 3.4 - uTime * 1.9), 3) * 0.32;
    col = mix(col, mix(vec3(0.70, 0.83, 1.05), vec3(1.55, 1.66, 1.82), smoothstep(0.32, 0.62, drift)), k);
  }
  col = 1.0 - exp(-col * 1.25); col = pow(col, vec3(0.4545)) * mix(uLight, 1.0, 0.0);
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0; o = vec4(col, 1.0);
}`;
/** The faint band of far stars behind everything, once. */
const MIST = `#version 300 es
precision highp float; precision highp int; in vec2 vAt; out vec4 o; ${NOISE3}
void main() {
  vec3 d = normalize(vec3(vAt.x * 3.2, vAt.y * 1.8, -${LENS.toFixed(3)})); float across = dot(d, normalize(vec3(0.34, 0.86, 0.28))) + 0.02, band = exp(-across * across * 42.0), cloud = fbm3(d * 7.0 + 3.0, 6), lane = smoothstep(0.42, 0.62, fbm3(d * 11.0 - 8.0, 6)) * exp(-across * across * 240.0);
  vec3 c = vec3(0.0009, 0.0013, 0.0028) + band * (0.2 + 1.5 * cloud * cloud * 2.0) * mix(vec3(0.0042, 0.0056, 0.0098), vec3(0.0110, 0.0082, 0.0074), smoothstep(0.35, 0.65, fbm3(d * 4.0 + 20.0, 4))) * (1.0 - 0.85 * lane);
  o = vec4(sqrt(c * 16.0) + (h31(ivec3(gl_FragCoord.xy, 7)) - 0.5) / 255.0, 1.0);
}`;
const STAR_VERT = `#version 300 es
layout(location=0) in vec3 aAt; layout(location=1) in vec4 aLook; uniform vec4 uView; uniform float uBall, uDot, uLight; out vec4 vLook;
void main() { vec2 p = aAt.xy / -aAt.z * ${LENS.toFixed(3)}, q = p + uView.zw; float hid = smoothstep(uBall * 1.012, uBall * 1.05, length(p)); vLook = vec4(aLook.rgb, hid * uLight); gl_Position = vec4(q.x / uView.x, q.y, 0.0, 1.0); gl_PointSize = aLook.a * uDot + 1.0; }`;
const STAR_FRAG = `#version 300 es
precision highp float; in vec4 vLook; out vec4 o; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float d = dot(p, p), a = exp(-d * 3.4) - 0.033; o = vec4(vLook.rgb * vLook.a * max(a, 0.0), 0.0); }`;
/** A square of the picture round a point: `vAt` in the picture's own lengths from that point. */
const PATCH_VERT = `#version 300 es
uniform vec4 uView, uPatch; out vec2 vAt; void main() { vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0; vAt = c * uPatch.zw; gl_Position = vec4((uPatch.x + vAt.x) / uView.x, uPatch.y + vAt.y, 0.0, 1.0); }`;
const RING_FRAG = `#version 300 es
precision highp float; in vec2 vAt; out vec4 o; uniform vec4 uView; uniform vec4 uRing; // the planet's radius, how plain, how many marks are drawn, how many days are gone
uniform sampler2D uNumbers; uniform float uNumbered, uPulse;
float line(float d, float w) { return clamp((w - abs(d)) / uView.y + 0.5, 0.0, 1.0); }
void main() {
  float r = length(vAt), R = uRing.x, turn = atan(vAt.x, vAt.y) / 6.2831853; turn = turn < 0.0 ? turn + 1.0 : turn; float k = floor(turn * 80.0 + 0.5), n = mod(k, 80.0), side = (turn * 80.0 - k) / 80.0 * 6.2831853 * r, dotW = uView.y;
  float five = mod(n, 5.0) < 0.5 ? 1.0 : 0.0, ten = mod(n, 10.0) < 0.5 ? 1.0 : 0.0, in0 = R * (1.165 - 0.012 * five - 0.012 * ten), out0 = R * 1.205, thick = max(dotW * (0.55 + 0.35 * five + 0.35 * ten), R * (0.0016 + 0.0012 * five + 0.001 * ten));
  float along = clamp((r - in0) / dotW + 0.5, 0.0, 1.0) * clamp((out0 - r) / dotW + 0.5, 0.0, 1.0), mark = line(side, thick) * along;
  float drawn = smoothstep(-0.5, 0.5, uRing.z - n - 0.25), gone = step(n, uRing.w - 0.5), today = uRing.w >= 0.0 && abs(n - uRing.w) < 0.5 ? 1.0 : 0.0; // (the marks go round from the top, clockwise, day by day)
  float fresh = exp(-max(uRing.z - n, 0.0) * 0.35) * step(n, uRing.z) * step(uRing.z, 79.5);
  vec3 brass = vec3(0.96, 0.83, 0.60), ember = vec3(1.0, 0.42, 0.20); float a = mark * mix(0.13, mix(0.92, 0.20, gone), drawn); vec3 c = mix(brass, vec3(1.0, 0.95, 0.86), fresh); c = mix(c, ember, today * drawn); a = mix(a, mark, fresh);
  float hair = line(r - R * 1.222, max(dotW * 0.4, R * 0.0011)) * 0.34 + line(r - R * 1.135, max(dotW * 0.4, R * 0.0009)) * 0.16; a = max(a, hair * (0.4 + 0.6 * smoothstep(0.0, 80.0, uRing.z)));
  if (uNumbered > 0.0) { float t = floor(turn * 8.0 + 0.5), m = mod(t, 8.0), g = m < 0.5 ? 8.0 : m, ang = t / 8.0 * 6.2831853; vec2 q = (vAt - vec2(sin(ang), cos(ang)) * R * 1.298) / (R * vec2(0.105, 0.0525)); if (max(abs(q.x), abs(q.y)) < 1.0) { float s = texture(uNumbers, vec2((g - 1.0 + q.x * 0.5 + 0.5) / 8.0, 0.5 - q.y * 0.5)).a, dayOf = g * 10.0; a = max(a, s * uNumbered * mix(0.16, mix(0.86, 0.24, step(dayOf, uRing.w)), smoothstep(-1.0, 1.0, uRing.z - (m < 0.5 ? 79.0 : m * 10.0)))); } }
  a *= uRing.y; o = vec4(c * a, a);
}`;
const SPARK_FRAG = `#version 300 es
precision highp float; in vec2 vAt; out vec4 o; uniform vec4 uSpark; uniform vec2 uAway; uniform float uTime; // its size, how bright, how much tail
void main() {
  float d = length(vAt) / uSpark.x, core = exp(-d * d * 2.2), halo = exp(-d * 0.62) * 0.22, beat = 0.88 + 0.12 * sin(uTime * 2.1) * sin(uTime * 0.7 + 1.0); vec2 p = abs(vAt) / uSpark.x; float ray = exp(-p.y * 5.5 - p.x * 0.20) + exp(-p.x * 5.5 - p.y * 0.26);
  float back = dot(vAt, uAway) / uSpark.x, off = abs(dot(vAt, vec2(-uAway.y, uAway.x))) / uSpark.x, tail = back > 0.0 ? exp(-back * 0.105) * exp(-off * off / (0.16 + back * 0.09)) * (1.0 - exp(-back * 2.0)) : 0.0;
  vec3 c = vec3(1.0, 0.93, 0.84) * core * 1.3 + vec3(1.0, 0.52, 0.26) * (halo + ray * 0.42) * beat + vec3(1.0, 0.58, 0.36) * tail * 0.34 * uSpark.z; float edge = smoothstep(1.0, 0.6, max(p.x, p.y) * uSpark.x / uSpark.w); o = vec4(c * uSpark.y * edge, 0.0);
}`;
const PATH_VERT = `#version 300 es
layout(location=0) in vec2 aAt; uniform vec4 uView, uFrom, uTo; uniform vec2 uBend; out vec2 vAt; out float vLong;
void main() { float t = aAt.x; vec2 a = uFrom.xy, c = uTo.xy, b = uBend, p = mix(mix(a, b, t), mix(b, c, t), t), d = normalize(mix(b - a, c - b, t)); vAt = vec2(t, aAt.y); vLong = length(c - a); p += vec2(-d.y, d.x) * aAt.y * uView.y * 1.6; gl_Position = vec4(p.x / uView.x, p.y, 0.0, 1.0); }`;
const PATH_FRAG = `#version 300 es
precision highp float; in vec2 vAt; in float vLong; out vec4 o; uniform float uShown, uTime;
void main() { float k = vAt.x * vLong * 34.0 - uTime * 0.7, dash = smoothstep(0.0, 0.12, abs(fract(k) - 0.5) - 0.16), a = (1.0 - vAt.y * vAt.y) * dash * smoothstep(0.02, 0.1, vAt.x) * smoothstep(uShown + 0.02, uShown - 0.02, vAt.x) * 0.85; o = vec4(vec3(1.0, 0.46, 0.24) * a, a); }`;
/** The marks on the ball: a dot in a circle that opens; home's (the first) sends out rings. */
const MARK_VERT = `#version 300 es
layout(location=0) in vec4 aAt; uniform vec4 uView; uniform vec3 uRight, uUp, uEye; uniform vec2 uShown; uniform float uFar, uDot; out vec2 vLook; out float vK;
void main() { vec3 h = aAt.xyz * 1.004; float x = dot(h, uRight), y = dot(h, uUp), z = uFar - dot(h, uEye); vec2 p = vec2(x, y) / z * ${LENS.toFixed(3)} + uView.zw; float face = smoothstep(0.12, 0.35, dot(aAt.xyz, uEye) - 1.0 / uFar); vK = aAt.w == 0.0 ? uShown.y : clamp(uShown.x * 1.8 - aAt.w * 0.8, 0.0, 1.0); vLook = vec2(face * vK, aAt.w); gl_Position = vec4(p.x / uView.x, p.y, 0.0, 1.0); gl_PointSize = (aAt.w == 0.0 ? 120.0 : 34.0) * uDot; }`;
const MARK_FRAG = `#version 300 es
precision highp float; in vec2 vLook; in float vK; out vec4 o; uniform float uDot, uTime;
float hoop(float d, float r, float w) { return smoothstep(1.0 + w, 1.0 - w, abs(d - r) + 0.35); }
void main() {
  bool home = vLook.y == 0.0; vec2 p = (gl_PointCoord * 2.0 - 1.0) * (home ? 60.0 : 17.0); float d = length(p), w = 0.9 / uDot, dotA = smoothstep(2.6 + w, 2.6 - w, d), a = max(dotA, hoop(d, mix(2.0, 9.0, vK), w) * 0.85); vec3 c = vec3(1.0, 0.92, 0.74);
  if (home) { a = max(smoothstep(3.6 + w, 3.6 - w, d), hoop(d, 9.0, w)); for (int k = 0; k < 2; k++) { float t = fract(uTime * 0.36 + float(k) * 0.5); a = max(a, hoop(d, 9.0 + 48.0 * t, w) * (1.0 - t) * (1.0 - t) * 0.8); } c = vec3(1.0, 0.52, 0.27); }
  a *= vLook.x; float dark = smoothstep(home ? 22.0 : 15.0, 0.0, d) * 0.42 * vLook.x * (1.0 - a); o = vec4(c * a, a + dark);
}`;
/** What a mark says, out of a picture of all their names (opening/opening.js). */
const NAME_FRAG = `#version 300 es
precision highp float; in vec2 vAt; out vec4 o; uniform vec4 uPatch, uName; uniform sampler2D uNames; // uName: which, of how many, how plain
void main() { vec2 q = vAt / uPatch.zw * 0.5 + 0.5; o = texture(uNames, vec2(q.x, (uName.x + 1.0 - q.y) / uName.y)) * uName.z; }`;

/** One face of a cube map at a time, the way out at every point of it (the planet's own axes). */
const CUBE_VERT = `#version 300 es
uniform vec3 uM, uS, uT; uniform mat3 uAxes; out vec3 vOut; void main() { vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); vOut = uAxes * (uM + uS * p.x + uT * p.y); gl_Position = vec4(p, 0.0, 1.0); }`;
const FACE = [[[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[-1, 0, 0], [0, 0, 1], [0, -1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, -1]], [[0, 0, 1], [1, 0, 0], [0, -1, 0]], [[0, 0, -1], [-1, 0, 0], [0, -1, 0]]];

/** A number that glides to where it is sent, slow at both ends. */
const glide = (x) => ({ x, v: 0, a: x, av: 0 });
function glideTo(s, to, w, dt) {
  const e = Math.exp(-w * dt); let d = s.a - to, c = s.av + w * d; s.a = to + (d + c * dt) * e; s.av = (s.av - c * w * dt) * e;
  d = s.x - s.a; c = s.v + w * d; s.x = s.a + (d + c * dt) * e; s.v = (s.v - c * w * dt) * e;
}

/** Start drawing on a canvas. Gives `tell(message)`; see its cases for what can be told. `say(message)` is called with what happens. */
export function openScene(canvas, say = () => {}) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, depth: true, powerPreference: 'high-performance' }); if (!gl) throw new Error('No WebGL2');
  let W = 2, H = 2, alive = true, last = 0, time = 0, shot = 'dark', plan = null, planAt = 0, load = 0, loadShown = 0, gone = -1, turned = 0, turnV = 0, tipped = 0, planet = null, ready = 0, cloudy = 0, turn = 0, year = YEAR_FROM, numbers = null, waiting = null, held = null;
  const now = Object.fromEntries(Object.entries(SHOTS.dark).filter(([k]) => k !== 'pace').map(([k, v]) => [k, glide(k === 'r' || k === 'rs' ? Math.log(v) : v === null ? 0 : v)])), lean = [glide(0), glide(0)], leanTo = [0, 0]; let homeLat = 45, since = 0, still = false;
  const flat = gl.TEXTURE_2D, cube = gl.TEXTURE_CUBE_MAP, P = { space: program(gl, WHOLE, SPACE, 'space'), star: program(gl, STAR_VERT, STAR_FRAG, 'stars'), ring: program(gl, PATCH_VERT, RING_FRAG, 'ring'), spark: program(gl, PATCH_VERT, SPARK_FRAG, 'spark'), rock: program(gl, ROCK_VERT, ROCK_FRAG, 'rock'), path: program(gl, PATH_VERT, PATH_FRAG, 'path'), mark: program(gl, MARK_VERT, MARK_FRAG, 'marks'), name: program(gl, PATCH_VERT, NAME_FRAG, 'names'), paint: paintProgram(gl), clouds: program(gl, CUBE_VERT, CLOUDS, 'clouds') };
  const none = gl.createVertexArray(), fb = gl.createFramebuffer(), who = gl.getExtension('WEBGL_debug_renderer_info'), software = /SwiftShader|llvmpipe|Basic Render/i.test(String(who ? gl.getParameter(who.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))); // (no graphics card: the processor draws)
  // where frames take long the picture gets coarser, step by step, never finer again
  let ask = null, coarse = software ? 0.5 : 1, slow = 0;
  function sized() { if (!ask) return; const [w, h, dots] = ask, ratio = Math.min(dots || 1, Math.sqrt(3.2e6 / (w * h))) * coarse; W = canvas.width = Math.max(2, Math.round(w * ratio)); H = canvas.height = Math.max(2, Math.round(h * ratio)); }
  function tooSlow(ms, fair) { slow += clamp((ms / fair - 1.7) * ms, -400, 400); slow = Math.max(0, slow); if (slow > 1500 && coarse > 0.36) { coarse *= 0.75; slow = 0; sized(); } }
  // the far band of stars
  const mist = blank(gl, flat, 1024, false); { const S = program(gl, WHOLE, MIST, 'mist'); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, flat, mist, 0); gl.viewport(0, 0, 1024, 1024); S.use(); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteProgram(S.p); }
  // the near ones
  let seed = 41; const R = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const stars = (() => { const n = 5200, a = new Float32Array(n * 7); for (let k = 0; k < n; k++) { const z = 1 - R() * 0.5, g = R() * TAU, s = Math.sqrt(1 - z * z), m = Math.min(1, 0.09 / (R() + 0.012)) * 0.9 + 0.10, h = R(), c = h < 0.55 ? [0.86, 0.91, 1] : h < 0.85 ? [1, 0.96, 0.89] : [1, 0.82, 0.64]; a.set([s * Math.cos(g), s * Math.sin(g), -z, ...c.map((v) => v * (0.18 + 0.82 * m)), 0.7 + 2.6 * m], k * 7); } return mesh(gl, [3, 4], a); })();
  const way = (() => { const n = 96, a = new Float32Array((n + 1) * 4); for (let k = 0; k <= n; k++) a.set([k / n, -1, k / n, 1], k * 4); return mesh(gl, [2], a); })(), rock = rockMesh(gl);
  const blankCube = blank(gl, cube, 4), blankFlat = blank(gl, flat, 4); let marks = null, spots = [], names = null, paint = null, clouds = blankCube, pole = [0, -1, 0];

  /** The planet has come (core/planet.js): its rules are loaded, and it is painted, a piece at a time so that nothing stops for long. */
  async function take(p) {
    setPlanet(p); const fold = await import('../core/fold.js'), lie = await import('../core/lie.js'), { HOME_AXES } = fold; await whenDone(P.paint, P.space); if (!alive) return; remember(gl, P.space.p); // (the large one now, while there is nothing to be seen yet; the painter sees to its own, and the others follow at the end)
    const toHome = (d) => HOME_AXES.map((A) => dot(A, d)), size = Math.min(software ? 256 : 1024, gl.getParameter(gl.MAX_CUBE_MAP_TEXTURE_SIZE)); pole = toHome([0, 1, 0]); homeLat = p.home.lat;
    paint = Object.assign(paintGlobe(gl, P.paint, fold, lie, size), { span: NEAR_SPAN });
    // the marks: home, and one good place for each thing the rocket needs
    spots = goodSpots(p, NAMED).map((s, k, all) => ({ at: toHome(s.out), late: (k + 1) / all.length, name: NAMED.indexOf(s.key) })); marks = mesh(gl, [4], new Float32Array([0, 0, 1, 0, ...spots.flatMap((s) => [...s.at, s.late])]));
    planet = p; if (shot === 'dark' || (shot === 'way' && waiting)) show(waiting || 'title'); waiting = null; say({ shown: true });
    // its clouds: one month's rain says where they lie thick; a few storms wind them up
    const month = 3, rain = new Float32Array(CW * CH * 4), storm = new Float32Array(40), rnd = (() => { let a = p.seed | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
    for (let n = 0; n < CW * CH; n++) rain[n * 4] = p.P[month][n];
    const atHome = outAt(p.home.lat, p.home.lon);
    for (let k = 0; k < 10; k++) { const tight = k < 2, side = k % 2 ? 1 : -1, lat = side * (tight ? 13 + rnd() * 9 : 38 + rnd() * 24), lon = k * 360 / 10 + rnd() * 50; let d = outAt(lat, lon); for (let m = 1; m < 8 && dot(d, atHome) > 0.87; m++) d = outAt(lat, lon + (m % 2 ? 1 : -1) * 15 * m); storm.set([...d, (tight ? -0.07 : 0.14) * (0.7 + rnd() * 0.7)], k * 4); } // (none within 30 degrees of home, or it would hide the place you go down to)
    const S = P.clouds, T = table(gl, CW, CH, rain), c = blank(gl, cube, size); await whenDone(S); if (!alive) return;
    for (let k = 0; k < 6; k++) {
      S.use(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + k, c, 0); gl.viewport(0, 0, size, size); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(flat, T); gl.uniform1i(S.u('uRain'), 0); gl.uniformMatrix3fv(S.u('uAxes'), false, HOME_AXES.flat()); gl.uniform4fv(S.u('uStorm'), storm); gl.uniform1f(S.u('uSeed'), (p.seed % 997) * 0.37); ['uM', 'uS', 'uT'].forEach((n, i) => gl.uniform3fv(S.u(n), FACE[k][i]));
      gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); await new Promise((r) => setTimeout(r, 12)); if (!alive) return;
    }
    gl.bindTexture(cube, c); gl.generateMipmap(cube); clouds = c; gl.deleteTexture(T);
    say({ clouded: true });
    for (const S of Object.values(P)) { if (S === P.paint || S === P.space) continue; await whenDone(S); await new Promise((r) => setTimeout(r, 250)); if (!alive) return; remember(gl, S.p); } // (for the next visit; one at a time, so that the picture goes on)
  }
  function show(name) { if (!SHOTS[name]) return; if (!planet && name !== 'dark' && name !== 'way') { waiting = name; return; } if (shot !== name) { since = time; shot = name; const at = still || name === 'way'; if (at) { for (const k in now) if (k !== 'light' && k !== 'count') { const v = SHOTS[name][k] === null ? homeLat : SHOTS[name][k], g = k === 'r' || k === 'rs' ? Math.log(v) : v; Object.assign(now[k], glide(g)); } Object.assign(now.light, glide(0)); } } } // (for whoever wants less movement: no gliding, the new picture comes up out of the dark)

  function draw(ms) {
    if (!alive) return; const dt = Math.min(0.05, Math.max(0.001, (ms - last) / 1000)); last = ms; time += dt;
    if (plan) { const t = (performance.now() - planAt) / 1000; while (plan.length && plan[0][0] <= t) show(plan.shift()[1]); if (!plan.length) plan = null; }
    // glide
    const to = held || SHOTS[shot], w = 4.4 / to.pace; for (const k in now) { let v = to[k]; if (k === 'lat' && v === null) v = homeLat; if (k === 'r' || k === 'rs') v = Math.log(v); if (k === 'lon') { const at = now.lon.a; v -= Math.round((v - at) / 360) * 360; if (to.spin) v = at + clamp(v - at, -0, 0); } if (k === 'count') continue; if (still && k === 'spin') v *= 0.3; glideTo(now[k], v, k === 'sun' && shot === 'title' ? w * 0.55 : w, dt); }
    if (to.spin || Math.abs(now.spin.x) > 0.01) { const d = now.spin.x * dt; now.lon.x += d; now.lon.a += d; }
    now.count.x = shot === 'title' || shot === 'dark' ? (loadShown += (load - loadShown) * (1 - Math.exp(-dt * 3.2))) * 80.6 : shot === 'days' ? clamp((time - since - COUNT_FROM) * COUNT_RATE, 0, 80.6) : to.count ? 80.6 : now.count.x;
    turnV *= Math.exp(-dt * 1.6); if (turned) { turned *= Math.exp(-dt * 12); } now.lon.x += turnV * dt; now.lon.a += turnV * dt; tipped *= Math.exp(-dt * 0.5);
    lean.forEach((s, k) => glideTo(s, leanTo[k], 3, dt)); if (planet) ready = Math.min(1, ready + dt / 1.2); if (clouds !== blankCube) cloudy = Math.min(1, cloudy + dt / 1.8); turn += dt * 0.0035;
    const g = (k) => now[k].x, A = W / H, F = fit(A), dotS = 2 / H, r = Math.exp(g('r')) * F, far = Math.sqrt(1 + (LENS / r) ** 2), x = (g('x') + lean[0].x * 0.012) * F, y = (g('y') + lean[1].x * 0.012) * F, light = g('light');
    // which way round the planet is held: the spot that faces you, north up but for its lean
    const la = clamp(g('lat') + tipped + lean[1].x * -2.2, -85, 85) * RAD, lo = (g('lon') + lean[0].x * 3) * RAD, hl = homeLat * RAD;
    // (in home's axes: turned about the pole by the longitude, then up or down to the latitude)
    const eqOut = unit([0, Math.sin(hl), Math.cos(hl)]), eqEast = [1, 0, 0], N = pole, at = eqOut.map((v, k) => v * Math.cos(lo) + eqEast[k] * Math.sin(lo)), eye = at.map((v, k) => v * Math.cos(la) + N[k] * Math.sin(la)); let upv = N.map((v, k) => v * Math.cos(la) - at[k] * Math.sin(la)), right = cross(eye, upv);
    { const q = g('roll') * RAD, c = Math.cos(q), s = Math.sin(q), u2 = upv.map((v, k) => v * c - right[k] * s), r2 = right.map((v, k) => v * c + upv[k] * s); upv = u2; right = r2; }
    const sa = g('sun') * RAD, sh = g('high') * RAD, sunW = [-Math.sin(sa) * Math.cos(sh), Math.sin(sh), Math.cos(sa) * Math.cos(sh)], sun = right.map((v, k) => v * sunW[0] + upv[k] * sunW[1] + eye[k] * sunW[2]);
    gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(none);
    const tex = (S, name, unitN, kind, t) => { gl.activeTexture(gl.TEXTURE0 + unitN); gl.bindTexture(kind, t); gl.uniform1i(S.u(name), unitN); }, view = [A, dotS, x, y];
    if (!P.space.done()) { gl.clearColor(0.012, 0.016, 0.03, 1); gl.clear(gl.COLOR_BUFFER_BIT); } else { const S = P.space; S.use(); gl.uniform4fv(S.u('uView'), view); gl.uniform3fv(S.u('uRight'), right); gl.uniform3fv(S.u('uUp'), upv); gl.uniform3fv(S.u('uEye'), eye); gl.uniform3fv(S.u('uSun'), sun); gl.uniform3fv(S.u('uPole'), pole);
      gl.uniform1f(S.u('uFar'), far); gl.uniform1f(S.u('uReady'), smooth(0, 1, ready)); gl.uniform1f(S.u('uLight'), planet ? Math.max(light, 0.25) : 0.6 + 0.4 * light); gl.uniform1f(S.u('uWhite'), smooth(1.15, 2.1, g('r')) * smooth(0, 0.6, g('white'))); gl.uniform1f(S.u('uTime'), time); gl.uniform1f(S.u('uYear'), year); gl.uniform1f(S.u('uTurn'), turn); gl.uniform1f(S.u('uCloudy'), smooth(0, 1, cloudy)); gl.uniform1f(S.u('uNearSpan'), paint ? paint.span : 0.25);
      tex(S, 'uMist', 0, flat, mist); tex(S, 'uColour', 1, cube, paint ? paint.colour : blankCube); tex(S, 'uData', 2, cube, paint ? paint.data : blankCube); tex(S, 'uClouds', 3, cube, clouds); tex(S, 'uNear', 4, flat, paint ? paint.near : blankFlat); tex(S, 'uNearData', 5, flat, paint ? paint.nearData : blankFlat); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const clear = 1 - smooth(0.9, 1.6, g('r'));
    if (clear > 0 && P.star.done()) { const S = P.star; S.use(); gl.uniform4fv(S.u('uView'), view); gl.uniform1f(S.u('uBall'), planet ? r * ready : 0); gl.uniform1f(S.u('uDot'), Math.max(1, H / 1080)); gl.uniform1f(S.u('uLight'), clear); stars.draw(gl.POINTS); }
    const patch = (S, cx, cy, hx, hy) => { S.use(); gl.uniform4fv(S.u('uView'), view); gl.uniform4f(S.u('uPatch'), cx, cy, hx, hy); gl.bindVertexArray(none); };
    if (g('ring') > 0.004 && P.ring.done()) { const S = P.ring; patch(S, x, y, r * 1.42, r * 1.42); gl.uniform4f(S.u('uRing'), r, g('ring') * (0.4 + 0.6 * smooth(0, 1.6, time)), g('count'), gone); if (numbers) tex(S, 'uNumbers', 0, flat, numbers); gl.uniform1f(S.u('uNumbered'), numbers ? 1 : 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    if (marks && Math.max(g('marks'), g('spot')) > 0.004 && P.mark.done()) { const S = P.mark; S.use(); gl.uniform4fv(S.u('uView'), view); gl.uniform3fv(S.u('uRight'), right); gl.uniform3fv(S.u('uUp'), upv); gl.uniform3fv(S.u('uEye'), eye); gl.uniform1f(S.u('uFar'), far); gl.uniform2f(S.u('uShown'), g('marks'), g('spot')); gl.uniform1f(S.u('uDot'), Math.max(1, H / 1080)); gl.uniform1f(S.u('uTime'), time); marks.draw(gl.POINTS); }
    if (names && g('marks') > 0.004 && P.name.done()) { const S = P.name, [hx, hy] = NAME_SIZE; for (const s of spots) { const h = s.at.map((v) => v * 1.004), z = far - dot(h, eye), shown = smooth(0.14, 0.36, dot(s.at, eye) - 1 / far) * smooth(0.35, 1, clamp(g('marks') * 1.8 - s.late * 0.8, 0, 1)) * (0.3 + 0.7 * smooth(-0.12, 0.12, dot(s.at, sun))); if (shown < 0.01) continue; patch(S, x + dot(h, right) / z * LENS + (hx + 0.034) * F, y + dot(h, upv) / z * LENS, hx * F, hy * F); tex(S, 'uNames', 0, flat, names); gl.uniform4f(S.u('uName'), s.name, NAMED.length, shown, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }
    const rs = Math.exp(g('rs')) * F, rx = g('rx') * F, ry = g('ry') * F, away = unit([-sunW[0], -sunW[1], 0]);
    if (g('path') > 0.004) { const S = P.path; S.use(); gl.uniform4fv(S.u('uView'), view); const d = unit([x - rx, y - ry, 0]); gl.uniform4f(S.u('uFrom'), rx + d[0] * 0.05, ry + d[1] * 0.05, 0, 0); gl.uniform4f(S.u('uTo'), x - d[0] * r * 1.02, y - d[1] * r * 1.02 + r * 0.1, 0, 0); gl.uniform2f(S.u('uBend'), (rx + x) / 2 + 0.08, (ry + y) / 2 + 0.34); gl.uniform1f(S.u('uShown'), g('path') * 1.04); gl.uniform1f(S.u('uTime'), time); way.draw(gl.TRIANGLE_STRIP); }
    if (rs > 0.012 && P.rock.done()) { const S = P.rock; S.use(); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.uniform4f(S.u('uPlace'), rx, ry, rs, A); gl.uniform3fv(S.u('uSun'), sunW); gl.uniform1f(S.u('uTime'), time); gl.uniform1f(S.u('uLight'), light); const q = time * 0.09, c = Math.cos(q), s = Math.sin(q), c2 = Math.cos(0.5), s2 = Math.sin(0.5); gl.uniformMatrix3fv(S.u('uTurn'), false, [c, s * s2, -s * c2, 0, c2, s2, s, -c * s2, c * c2]); rock.draw(); gl.disable(gl.DEPTH_TEST); }
    if (g('spark') > 0.004 && P.spark.done()) { const S = P.spark, z = 0.0105 + 0.02 * g('spark') * g('spark'), b = z * 26; patch(S, rx, ry, b, b); gl.uniform4f(S.u('uSpark'), z, g('spark') * (planet ? 1 : 0.7) * smooth(0.4, 2.2, time), 1, b); gl.uniform2f(S.u('uAway'), away[0], away[1]); gl.uniform1f(S.u('uTime'), time); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  }
  const next = typeof requestAnimationFrame === 'function' ? requestAnimationFrame.bind(globalThis) : (fn) => setTimeout(() => fn(performance.now()), 16);
  let odd = 0; const loop = (ms) => { if (!alive) return; if (load >= 1 || (odd ^= 1)) { if (cloudy >= 1 && ms > last) tooSlow(ms - last, load >= 1 ? 16.7 : 33.4); draw(ms); } next(loop); }; // (every other frame while the world is being built: both want the graphics card)
  next((ms) => { last = ms; loop(ms); }); canvas.addEventListener('webglcontextlost', () => { if (alive) say({ failed: 'the graphics card let go of it' }); alive = false; });

  /** Letters drawn by the page, as a texture. */
  function words(picture) { const t = gl.createTexture(); gl.bindTexture(flat, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(flat, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture); gl.generateMipmap(flat); gl.texParameteri(flat, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(flat, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(flat, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }

  return {
    /** Tell it something: { size: [w, h, pixels to a point] }, { planet }, { load: 0..1 }, { show: a shot }, { plan: [[seconds, shot], ...] }, { gone: days passed }, { lean: [x, y] } (where the pointer is, -1..1), { turn: [degrees, degrees] } (dragged), { numbers: a picture of 10 to 80 }, { names: one of what the marks say }, { stop: true }. */
    tell(m) {
      if (m.size) { ask = m.size; sized(); }
      if (m.planet) take(m.planet).catch((e) => say({ failed: String((e && e.message) || e) }));
      if (m.still !== undefined) still = m.still; if (m.load !== undefined) load = m.load; if (m.gone !== undefined) gone = m.gone; if (m.year !== undefined) year = m.year;
      if (m.show) { plan = null; show(m.show); } if (m.plan) { plan = m.plan.slice(); planAt = performance.now(); }
      if (m.lean) { leanTo[0] = m.lean[0]; leanTo[1] = m.lean[1]; } if (m.turn) { turnV = clamp(turnV + m.turn[0] * 6, -160, 160); tipped = clamp(tipped + m.turn[1], -50, 50); }
      if (m.numbers) numbers = words(m.numbers); if (m.names) names = words(m.names);
      if (m.hold !== undefined) held = m.hold; // (for trying shots out: tools/opening)
      if (m.stop) { alive = false; const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); }
    },
  };
}
