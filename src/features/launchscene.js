// What is seen from the rocket's window (features/launch.js): this very planet falling away below you, painted by the same rules as the
// land you walked on (world/globepaint.js, world/globelook.js), the black, the stars, and the rock as large as it is on the day you leave.
// Plain WebGL2 on a canvas of its own over the game's, whose world stands still meanwhile.
//
// It begins in the cloud the ship has gone into, over the place where it stood, and ends far out, the whole ball before you. Where it
// ends is chosen by the sun: whoever leaves at night comes round into the light. Everything goes by the time that is given to draw(),
// so it can be hurried along, and a picture of any moment can be made. Lengths on the picture are in half its height, x to the
// right, y up; ways and places in space are in home's own axes and in the planet's radius, as everything of the painted globe is.
import * as fold from '../core/fold.js';
import * as lie from '../core/lie.js';
import { CW, CH, LW, LH, outAt } from '../core/planet.js';
import { program, whenDone, blank, table, mesh, WHOLE } from '../core/gl2.js';
import { GLOBE, NOISE3, GRAIN3, CLOUDS } from '../world/globelook.js';
import { paintProgram, paintSteps, CUBE } from '../world/globepaint.js';
import { rockMesh, ROCK_VERT, ROCK_FRAG } from '../opening/rock.js';

const { HOME_AXES, PLANET, wayOut } = fold, TAU = Math.PI * 2, LENS = 1 / Math.tan((25 * Math.PI) / 180);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); }, mix = (a, b, t) => a + (b - a) * t;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return a.map((v) => v / l); };
const sum = (...L) => [0, 1, 2].map((k) => L.reduce((s, [v, m]) => s + v[k] * m, 0)), about = (v, k, a) => sum([v, Math.cos(a)], [cross(k, v), Math.sin(a)], [k, dot(k, v) * (1 - Math.cos(a))]), aside = (v, n) => unit(sum([v, 1], [n, -dot(v, n)]));
/** From the planet's frame into home's axes, and back. */
export const toHome = (d) => HOME_AXES.map((A) => dot(A, d)); const toPlanet = (h) => sum([HOME_AXES[0], h[0]], [HOME_AXES[1], h[1]], [HOME_AXES[2], h[2]]);

/** How long the way out is (s), from how high to how high (in radii: the first is 3.6 km), and how far off the near picture of the land round the pad reaches (a share of a face of the cube). */
export const FLIGHT = 27; const LOW = 0.28, HIGH = 3.5, NEAR = 0.3;
/** When the rock comes by, and how long it takes to come down when it does (s). */
const ROCK_FROM = 14.5, FALLS = 7, FALL_FROM = FLIGHT - 6.5;
/** When it strikes, for whoever is still there to see (s of the way out). */
export const STRIKES = FALL_FROM + FALLS;

const SPACE = `#version 300 es
precision highp float; precision highp int; precision highp samplerCube; precision highp sampler2D;
in vec2 vAt; out vec4 o;
uniform vec4 uView; // the picture's shape, a dot's size, the lens, how much air is still about you
uniform vec2 uMid; uniform vec3 uRight, uUp, uFront, uEye, uPale; uniform mat3 uSky, uNearWays; uniform vec2 uNearMid; uniform vec4 uHit; uniform float uWhite, uTime, uStars; uniform sampler2D uMist;
${NOISE3}
${GRAIN3}
vec3 nearAt(vec3 h) { vec3 q = uNearWays * h; return vec3(q.xy - uNearMid * q.z, q.z); }
#define NEAR_AT(h) nearAt(h)
${GLOBE}
// the rock has struck: what it throws up goes round the ball, and the ground glows through its cracks
vec3 struck(vec3 h, vec3 c) {
  float a = acos(clamp(dot(h, uHit.xyz), -1.0, 1.0)), T = uHit.w, front = 2.4 * (1.0 - exp(-T * 0.17)), n = fbm3(h * 8.0 + 3.0, 4), up = max(dot(h, uSun), 0.0);
  float dust = smoothstep(front + 0.02, front - 0.3, a + (n - 0.5) * 0.3) * exp(-a * 1.15) * smoothstep(0.0, 1.6, T); c = mix(c, vec3(0.21, 0.135, 0.10) * (0.10 + 2.1 * up) * (0.5 + n), clamp(dust * (0.55 + 0.9 * n), 0.0, 0.94));
  float v = abs(grain3(h * 13.0 + 0.7 * grain3(h * 29.0))), w = (a - front) / (0.014 + 0.035 * front), still = 0.4 + 0.6 * exp(-T * 0.14), on = smoothstep(0.0, 0.3, T);
  c += (vec3(1.0, 0.27, 0.05) * smoothstep(0.085, 0.0, v) * exp(-a / 0.17) * 1.5 + vec3(1.0, 0.68, 0.32) * exp(-a * a / 0.0032) * 2.2 + vec3(1.0, 0.22, 0.04) * exp(-a / 0.10) * 0.6) * still * on;
  return c + vec3(1.0, 0.74, 0.50) * exp(-w * w) * 0.8 * exp(-T * 0.30) * on;
}
void main() {
  vec2 at = vec2(vAt.x * uView.x, vAt.y) - uMid; vec3 ray = normalize(uRight * at.x + uUp * at.y + uFront * uView.z), n = normalize(uEye); float b = dot(uEye, ray), day = smoothstep(-0.12, 0.3, dot(n, uSun));
  vec3 s = ray * uSky, col = texture(uMist, vec2(atan(s.y, s.x) / 6.2831853 + 0.5, acos(clamp(s.z, -1.0, 1.0)) / 3.1415927)).rgb; col *= col * uStars / 16.0;
  bool down = b < 0.0; vec3 pass = uEye - ray * b; float gap = (down ? length(pass) : length(uEye)) - 1.0, dotSize = uView.y / uView.z * max(-b, 0.0) + 1e-5, over = down ? smoothstep(dotSize, -dotSize, gap) : 0.0;
  col += airPast(down ? normalize(pass) : n, max(gap, 0.0)) + (vec3(0.055, 0.17, 0.48) + vec3(0.30, 0.32, 0.27) * exp(-max(gap, 0.0) * 26.0)) * uView.w * day;
  // the sun, where nothing is before it
  float c = dot(ray, uSun); col += (vec3(26.0, 24.0, 21.0) * smoothstep(0.99986, 0.99992, c) + vec3(1.5, 1.22, 0.86) * pow(max(c, 0.0), 2600.0) + vec3(0.20, 0.155, 0.11) * pow(max(c, 0.0), 260.0)) * (1.0 - over);
  if (over > 0.0) {
    vec3 h = normalize(uEye + ray * (-b - sqrt(max(1.0 - dot(pass, pass), 0.0)))), ball = globe(h, -ray); float near = smoothstep(1.5, 0.35, distance(uEye, h)), dark = smoothstep(0.10, -0.16, dot(h, uSun));
    if (dark > 0.0) { vec3 g = texture(uColour, h).rgb; ball += mix(g * g, vec3(0.6), texture(uClouds, aboutPole(h, uTurn)).r * uCloudy * 0.9) * vec3(0.027, 0.040, 0.078) * dark * (0.3 + 0.7 * max(dot(h, n), 0.0)); } // (the night side by the light of the stars, as the nights down there are)
    if (near > 0.0) ball *= 1.0 + (grain3(h * 420.0) * 0.6 + grain3(h * 1060.0) * 0.4) * 0.26 * near * (1.0 - texture(uClouds, aboutPole(h, uTurn)).r * uCloudy); // (woods and fields, finer than they are painted)
    if (uHit.w > 0.0) ball = struck(h, ball); col = mix(col, ball, over);
  }
  col = pow(1.0 - exp(-col * 1.25), vec3(0.4545));
  // out of the cloud: it is the colour of the game's own just now
  if (uWhite > 0.0) { float puff = fbm3(vec3(at * 1.9 + vec2(0.0, uTime * 1.5), uTime * 0.3), 5) * 0.7 + fbm3(vec3(at * 5.0 + vec2(0.0, uTime * 3.4), uTime * 0.5 + 9.0), 3) * 0.3; col = mix(col, uPale * (0.86 + 0.22 * puff), smoothstep(1.02 - uWhite * 1.35, 1.34 - uWhite * 1.2, puff + 0.2)); }
  o = vec4(col + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0, 1.0);
}`;
/** The faint band of far stars, once, all round. */
const MIST = `#version 300 es
precision highp float; precision highp int; in vec2 vAt; out vec4 o; ${NOISE3}
void main() {
  float g = vAt.x * 3.1415927, z = cos((vAt.y * 0.5 + 0.5) * 3.1415927), r = sqrt(max(1.0 - z * z, 0.0)); vec3 d = vec3(r * cos(g), r * sin(g), z); float across = dot(d, normalize(vec3(0.42, 0.80, -0.16))), band = exp(-across * across * 30.0), cloud = fbm3(d * 5.0 + 3.0, 6), lane = smoothstep(0.42, 0.62, fbm3(d * 8.0 - 8.0, 6)) * exp(-across * across * 150.0);
  vec3 c = vec3(0.0009, 0.0013, 0.0028) + band * (0.2 + 3.0 * cloud * cloud) * mix(vec3(0.0042, 0.0056, 0.0098), vec3(0.0110, 0.0082, 0.0074), smoothstep(0.35, 0.65, fbm3(d * 3.0 + 20.0, 4))) * (1.0 - 0.85 * lane);
  o = vec4(sqrt(c * 16.0) + (h31(ivec3(gl_FragCoord.xy, 7)) - 0.5) / 255.0, 1.0);
}`;
const STAR_VERT = `#version 300 es
layout(location=0) in vec3 aAt; layout(location=1) in vec4 aLook; uniform vec4 uView; uniform vec2 uMid; uniform mat3 uWays; uniform vec3 uBall; uniform float uDot, uLight; out vec4 vLook;
void main() { vec3 d = uWays * aAt; float b = dot(d, uBall), hid = b > 0.0 ? smoothstep(1.004, 1.03, sqrt(max(dot(uBall, uBall) - b * b, 0.0))) : 1.0; vLook = vec4(aLook.rgb, hid * uLight); vec2 p = d.xy / max(d.z, 0.02) * uView.z + uMid; gl_Position = d.z > 0.05 ? vec4(p.x / uView.x, p.y, 0.0, 1.0) : vec4(3.0, 3.0, 0.0, 1.0); gl_PointSize = aLook.a * uDot + 1.0; }`;
const STAR_FRAG = `#version 300 es
precision highp float; in vec4 vLook; out vec4 o; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float a = exp(-dot(p, p) * 3.4) - 0.033; o = vec4(vLook.rgb * vLook.a * max(a, 0.0), 0.0); }`;
/** A square of the picture round a point: `vAt` in the picture's own lengths from that point. */
const PATCH_VERT = `#version 300 es
uniform vec4 uView, uPatch; out vec2 vAt; void main() { vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0; vAt = c * uPatch.zw; gl_Position = vec4((uPatch.x + vAt.x) / uView.x, uPatch.y + vAt.y, 0.0, 1.0); }`;
/** The rock while it is still a star with a tail, and the flash where it comes down. */
const SPARK_FRAG = `#version 300 es
precision highp float; in vec2 vAt; out vec4 o; uniform vec4 uSpark; uniform vec2 uAway; uniform float uTime; uniform vec3 uTint; // its size, how bright, how much of a tail, how far the picture of it reaches
void main() {
  float d = length(vAt) / uSpark.x, core = exp(-d * d * 2.2), halo = exp(-d * 0.62) * 0.22, beat = 0.88 + 0.12 * sin(uTime * 2.1) * sin(uTime * 0.7 + 1.0); vec2 p = abs(vAt) / uSpark.x; float rays = exp(-p.y * 5.5 - p.x * 0.20) + exp(-p.x * 5.5 - p.y * 0.26);
  float back = dot(vAt, uAway) / uSpark.x, off = abs(dot(vAt, vec2(-uAway.y, uAway.x))) / uSpark.x, tail = back > 0.0 ? exp(-back * 0.105) * exp(-off * off / (0.16 + back * 0.09)) * (1.0 - exp(-back * 2.0)) : 0.0;
  vec3 c = vec3(1.0, 0.93, 0.84) * core * 1.3 + uTint * ((halo + rays * 0.42) * beat + tail * 0.34 * uSpark.z); o = vec4(c * uSpark.y * smoothstep(1.0, 0.6, max(p.x, p.y) * uSpark.x / uSpark.w), 0.0);
}`;
/** What flies up where it struck: bright grains, each on its own way out and back. */
const GRAIN_VERT = `#version 300 es
layout(location=0) in vec4 aAt; uniform vec4 uView; uniform vec2 uMid; uniform vec3 uRight, uUp, uFront, uEye, uSpot; uniform float uAge, uDot; out float vK;
void main() { vec3 a = normalize(cross(uSpot, vec3(0.31, 0.77, -0.55))), b = cross(uSpot, a); float g = aAt.x * 6.2831853, t = uAge, up = aAt.z * (0.10 * t - 0.0085 * t * t), out1 = aAt.y * 0.075 * t; vec3 p = normalize(uSpot + (a * cos(g) + b * sin(g)) * out1) * (1.0 + max(up, 0.0)) - uEye; float z = dot(p, uFront); vec2 q = vec2(dot(p, uRight), dot(p, uUp)) / z * uView.z + uMid; vK = step(0.0, up) * exp(-t * 0.16) * aAt.w; gl_Position = vec4(q.x / uView.x, q.y, 0.0, 1.0); gl_PointSize = (1.2 + 2.6 * aAt.w) * uDot + 1.0; }`;
const GRAIN_FRAG = `#version 300 es
precision highp float; in float vK; out vec4 o; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float a = max(exp(-dot(p, p) * 3.0) - 0.05, 0.0) * vK; o = vec4(vec3(1.0, 0.62, 0.30) * a * 1.5, 0.0); }`;
/** The others: ships that go up from other shores while you look, each a flame with a thread of light behind it. Every point of a thread goes the same way, only later. */
const THREAD = 3.6, DOTS = 84;
const OTHER_VERT = `#version 300 es
layout(location=0) in vec3 aFrom; layout(location=1) in vec3 aLean; layout(location=2) in vec3 aWhen; uniform vec4 uView; uniform vec2 uMid; uniform vec3 uRight, uUp, uFront, uEye; uniform float uTime, uDot; out vec4 vLook; // aWhen: when it goes up (s), how long it is since the ship was here (s), 1 for the flame itself
void main() {
  float age = uTime - aWhen.x, t = max(age - aWhen.y, 0.0), h = 0.10 * t * t / (t + 2.6), a = 0.42 * h, old = aWhen.y / ${THREAD.toFixed(2)}; vec3 p = (aFrom * cos(a) + aLean * sin(a)) * (1.0 + h), d = p - uEye;
  float far = length(d), past = -dot(uEye, d) / far, gap = sqrt(max(dot(uEye, uEye) - past * past, 0.0)), k = step(aWhen.y, age) * (past > 0.0 && past < far ? smoothstep(0.985, 1.0, gap) : 1.0) * exp(-max(age - 12.0, 0.0) * 0.06), z = dot(d, uFront);
  vec2 q = vec2(dot(d, uRight), dot(d, uUp)) / max(z, 0.02) * uView.z + uMid; float beat = 0.86 + 0.14 * sin(uTime * 23.0 + aWhen.x * 9.0); vLook = vec4(mix(mix(vec3(1.0, 0.70, 0.38), vec3(0.66, 0.80, 1.0), sqrt(old)) * (1.0 - old) * (1.0 - old) * 0.62, vec3(1.0, 0.88, 0.68) * 1.5 * beat, aWhen.z), k);
  gl_Position = z > 0.02 ? vec4(q.x / uView.x, q.y, 0.0, 1.0) : vec4(3.0, 3.0, 0.0, 1.0); gl_PointSize = mix(3.4 - 1.2 * old, 4.0 + 8.5 * smoothstep(0.0, 2.0, t), aWhen.z) * uDot + 1.0;
}`;
/** The cabin round the window, and who looks out of it: two children from behind, and a pet between them. */
const CABIN = `#version 300 es
precision highp float; precision highp int; in vec2 vAt; out vec4 o; uniform vec4 uView, uRim, uWho; uniform vec3 uGlow; uniform float uTime, uGone; // uRim: the window's middle and radius; uWho: your hair and your friend's (0 spikes, 1 a bun, -1 nobody), the pet's ears (0: no pet), a shake
${NOISE3}
float oval(vec2 p, vec2 c, vec2 r) { return (length((p - c) / r) - 1.0) * min(r.x, r.y); }
float join(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
float tuft(vec2 p, vec2 a, vec2 b, float r) { vec2 d = b - a; float t = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0); return length(p - a - d * t) - r * (1.0 - 0.96 * t); }
float child(vec2 p, float hair) {
  float x = abs(p.x), d = join(min(oval(p, vec2(0.0, -0.39), vec2(0.262, 0.185)), max(x - 0.26, p.y + 0.39)), oval(p, vec2(0.0, -0.176), vec2(0.132, 0.052)), 0.03);
  if (hair > 0.5) { d = min(d, oval(p, vec2(0.0, 0.0), vec2(0.162, 0.160))); d = min(d, oval(p, vec2(0.010, 0.214), vec2(0.082, 0.074))); d = min(d, oval(p, vec2(0.004, 0.150), vec2(0.058, 0.022))); d = min(d, tuft(vec2(x, p.y), vec2(0.128, -0.05), vec2(0.128, -0.168), 0.026)); }
  else { d = min(d, oval(p, vec2(0.0, -0.022), vec2(0.144, 0.142))); d = min(d, oval(p, vec2(0.0, 0.040), vec2(0.166, 0.126))); d = min(d, length(vec2(x, p.y) - vec2(0.146, -0.055)) - 0.028); d = min(d, tuft(vec2(x, p.y), vec2(0.132, 0.03), vec2(0.192, -0.052), 0.042)); d = min(d, tuft(p, vec2(-0.105, 0.092), vec2(-0.232, 0.098), 0.044)); d = min(d, tuft(p, vec2(0.11, 0.085), vec2(0.215, 0.052), 0.044)); d = min(d, tuft(p, vec2(-0.020, 0.13), vec2(-0.090, 0.232), 0.040)); d = min(d, tuft(p, vec2(0.040, 0.14), vec2(0.060, 0.248), 0.044)); }
  return d;
}
float pet(vec2 p, float ears) {
  float d = join(oval(p, vec2(0.0), vec2(0.092, 0.080)), oval(p, vec2(0.0, -0.17), vec2(0.10, 0.12)), 0.03); vec2 q = vec2(abs(p.x), p.y);
  if (ears < 1.5) d = min(d, tuft(q, vec2(0.052, 0.045), vec2(0.082, 0.150), 0.036)); else if (ears < 2.5) d = min(d, length(vec2(q.x - 0.040 - 0.16 * max(q.y - 0.05, 0.0), max(abs(q.y - 0.14) - 0.085, 0.0))) - 0.024);
  else if (ears < 3.5) d = min(d, oval(q, vec2(0.086, 0.030), vec2(0.036, 0.056))); else if (ears > 4.5) { d = min(d, tuft(q, vec2(0.036, 0.06), vec2(0.105, 0.225), 0.018)); d = min(d, tuft(q, vec2(0.070, 0.135), vec2(0.155, 0.170), 0.013)); }
  return d;
}
float box(vec2 p, vec2 c, vec2 h, float r) { vec2 d = abs(p - c) - h + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
float crew(vec2 p) { float s = sin(uTime * 0.5) * 0.006, d = 9.0; if (uWho.x > -0.5) d = child(p - vec2(uWho.y > -0.5 ? -0.30 : -0.02, -0.735 + s * 0.4) - vec2(s, 0.0), uWho.x); if (uWho.y > -0.5) d = min(d, child((p - vec2(0.31, -0.765 - s * 0.4) + vec2(s, 0.0)) * 1.04, uWho.y)); if (uWho.z > 0.5) d = min(d, pet(p - vec2(uWho.y > -0.5 ? 0.012 : 0.33, -0.845 + s), uWho.z)); return max(d, -1.6 - p.y); }
void main() {
  vec2 p = vec2(vAt.x * uView.x, vAt.y) - uRim.xy, q = p / uRim.z; float r = length(q), e = uView.y / uRim.z, a = smoothstep(1.0 - e, 1.0 + e, r); vec3 c = vec3(0.0), add = vec3(0.0);
  if (r > 0.97) {
    // the wall: panels in the dark, a warm lamp somewhere above you
    vec2 w = p + vec2(0.31, 0.12); float lamp = 0.22 + 0.78 * smoothstep(1.55, -0.2, length(p - vec2(-0.95, 0.95))), seam = min(abs(fract(w.x / 0.86) - 0.5) * 0.86, abs(fract(w.y / 1.02 + 0.5) - 0.5) * 1.02); vec2 g = vec2(abs(fract(w.x / 0.86) - 0.5) * 0.86 - 0.030, (fract(w.y / 0.17) - 0.5) * 0.17);
    c = vec3(0.058, 0.037, 0.024) * lamp * (0.9 + 0.2 * fbm3(vec3(p * 9.0, 2.0), 3)); c *= 0.35 + 0.65 * smoothstep(0.003, 0.009, seam); c += vec3(0.05, 0.034, 0.020) * lamp * smoothstep(0.0085, 0.0070, length(g)) * (0.4 + 0.6 * smoothstep(-0.006, 0.006, g.y)); c += uGlow * 0.020 * exp(-(r - 1.0) * 3.2);
    // small lamps on a shelf below, out of the eye's focus
    for (int k = 0; k < 7; k++) { float f = float(k); vec2 l = vec2(-1.62 + f * 0.105, -0.79 + 0.02 * sin(f * 2.4)) - p; vec3 tint = k == 2 || k == 5 ? vec3(0.95, 0.30, 0.16) : k == 3 ? vec3(0.30, 0.85, 0.80) : vec3(1.0, 0.66, 0.28); float on = 0.55 + 0.45 * step(0.2, fract(sin(floor(uTime * (0.7 + f * 0.13)) * 12.9 + f * 7.0) * 437.5)); c += tint * on * (0.16 * smoothstep(0.026, 0.010, length(l)) + 0.025 * exp(-dot(l, l) * 380.0)); }
    // the ring: copper, round in its section, lit by the lamp and by what is outside; its bolts
    float x = clamp((r - 1.085) / 0.085, -1.0, 1.0); vec2 d = q / max(r, 1e-4); vec3 n = normalize(vec3(d * x, sqrt(max(1.0 - x * x, 0.0)) + 0.12)); float turn = (atan(q.y, q.x) / 6.2831853 + 0.02) * 16.0; vec2 bolt = vec2((fract(turn) - 0.5) / 16.0 * 6.2831853 * 1.085, r - 1.085); float bd = length(bolt) / 0.026;
    if (bd < 1.0) n = normalize(vec3((d * bolt.y + vec2(-d.y, d.x) * bolt.x) / 0.026, sqrt(1.0 - bd * bd) + 0.25));
    vec3 key = normalize(vec3(-0.45, 0.62, 0.55)), ring = vec3(0.50, 0.215, 0.095) * (0.10 + 0.55 * max(dot(n, key), 0.0)) + vec3(1.0, 0.72, 0.44) * pow(max(dot(n, normalize(key + vec3(0.0, 0.0, 1.0))), 0.0), 26.0) * 0.42; ring += vec3(0.62, 0.36, 0.22) * uGlow * (max(-dot(n.xy, d), 0.0) * 0.9 + 0.03); ring *= mix(0.35, 1.0, smoothstep(0.98, 1.10, bd) + step(bd, 1.0)) * (0.35 + 0.65 * smoothstep(1.0, 0.90, abs(x)));
    c = mix(ring, c, smoothstep(1.17 - e, 1.17 + e, r));
  }
  // the glass: darker toward its rim, a lamp's soft streak on it
  { float g = atan(q.y, q.x), dim = 0.34 * smoothstep(0.80, 1.0, r), all = a + (1.0 - a) * dim; add = vec3(1.0, 0.86, 0.66) * 0.030 * (1.0 - a) * (smoothstep(0.022, 0.0, abs(r - 0.885)) * smoothstep(1.75, 2.0, g) * smoothstep(2.75, 2.45, g) + 0.5 * smoothstep(0.010, 0.0, abs(r - 0.835)) * smoothstep(1.95, 2.1, g) * smoothstep(2.55, 2.35, g)); c *= a / max(all, 1e-4); a = all; }
  // who looks out, dark against it, the light of the planet round their edges
  if (q.y < -0.35 && abs(q.x) < 0.75) { float d = crew(q), k = smoothstep(e, -e, d); if (k > 0.0) {
    vec2 g = vec2(crew(q + vec2(0.004, 0.0)) - d, crew(q + vec2(0.0, 0.004)) - d) / 0.004; float rim = smoothstep(-0.028, 0.0, d) * max(dot(g, normalize(vec2(0.0, 0.25) - q)), 0.0) * smoothstep(1.12, 0.92, r), lamp = smoothstep(-0.07, 0.0, d) * max(dot(g, normalize(vec2(-0.6, 0.8))), 0.0);
    vec3 body = vec3(0.0085, 0.0062, 0.0052) + vec3(0.012, 0.0095, 0.0075) * smoothstep(-0.88, -1.0, q.y) + vec3(0.030, 0.020, 0.012) * lamp; c = mix(c, body + uGlow * vec3(0.95, 0.86, 0.80) * rim * rim * 0.75, k); a = mix(a, 1.0, k); add *= 1.0 - k; } }
  // the bench they sit on: on a tall narrow picture there is room under the window
  if (q.y < -1.2 && abs(q.x) < 1.2) {
    float feet = min(box(q, vec2(-0.78, -2.05), vec2(0.055, 0.42), 0.02), box(q, vec2(0.78, -2.05), vec2(0.055, 0.42), 0.02)), back = box(q, vec2(0.0, -1.60), vec2(0.98, 0.30), 0.085), k = smoothstep(e, -e, min(back, feet)); float seam = abs(fract((q.x + 0.98) / 0.392) - 0.5) * 0.392, pad = smoothstep(0.0, 0.09, 0.196 - seam);
    vec3 cloth = vec3(0.060, 0.022, 0.014) * (0.45 + 0.55 * pad) * (0.65 + 0.35 * smoothstep(-1.95, -1.35, q.y)) * (0.9 + 0.2 * fbm3(vec3(q * 14.0, 5.0), 2)) + vec3(0.075, 0.045, 0.026) * smoothstep(-0.045, -0.004, back) * smoothstep(-1.42, -1.30, q.y); c = mix(c, back < feet ? cloth : vec3(0.030, 0.019, 0.013), k); a = mix(a, 1.0, k);
  }
  o = vec4(pow(1.0 - exp(-c * 1.25), vec3(0.4545)) * a + pow(1.0 - exp(-add * 1.25), vec3(0.4545)), a) * (1.0 - uGone);
}`;
/** One face of a cube map at a time, the way out at every point of it (the planet's own axes). */
const CUBE_VERT = `#version 300 es
uniform vec3 uM, uS, uT; uniform mat3 uAxes; out vec3 vOut; void main() { vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); vOut = uAxes * (uM + uS * p.x + uT * p.y); gl_Position = vec4(p, 0.0, 1.0); }`;
const FACE = [[[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[-1, 0, 0], [0, 0, 1], [0, -1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, -1]], [[0, 0, 1], [1, 0, 0], [0, -1, 0]], [[0, 0, -1], [-1, 0, 0], [0, -1, 0]]];
const lots = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Where the window stands on the picture (its middle, its radius), for a picture `A` times as wide as high: to the right, so that words have room at the left; on a narrow one above them. */
export const windowAt = (A) => (A > 1.32 ? { x: Math.min(0.46, A / 2 - 0.42), y: 0.03, r: 0.83 } : { x: 0, y: 0.28, r: Math.min(0.66, A * 0.86) });

/** Begin on a canvas. The shaders are put together on the side; `paint()` paints the planet, and then `course()` lays the way. */
export function openFlight(canvas, { low = false } = {}) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, depth: true, powerPreference: 'high-performance' }); if (!gl) throw new Error('No WebGL2');
  const flat = gl.TEXTURE_2D, cube = gl.TEXTURE_CUBE_MAP, P = { space: program(gl, WHOLE, SPACE, 'space'), mist: program(gl, WHOLE, MIST, 'mist'), star: program(gl, STAR_VERT, STAR_FRAG, 'stars'), spark: program(gl, PATCH_VERT, SPARK_FRAG, 'spark'), rock: program(gl, ROCK_VERT, ROCK_FRAG, 'rock'), grain: program(gl, GRAIN_VERT, GRAIN_FRAG, 'grains'), other: program(gl, OTHER_VERT, STAR_FRAG, 'others'), cabin: program(gl, WHOLE, CABIN, 'cabin'), paint: paintProgram(gl), clouds: program(gl, CUBE_VERT, CLOUDS, 'clouds') };
  const none = gl.createVertexArray(), fb = gl.createFramebuffer(); let W = 2, H = 2, alive = true, painted = null, clouds = null, mist = null, ask = null, coarse = 1, slow = 0, way = null, threads = null, cost = 0;
  const R = lots(43), stars = (() => { const n = 11000, a = new Float32Array(n * 7); for (let k = 0; k < n; k++) { const z = 1 - 2 * R(), g = R() * TAU, s = Math.sqrt(1 - z * z), m = Math.min(1, 0.09 / (R() + 0.012)) * 0.9 + 0.1, h = R(), c = h < 0.55 ? [0.86, 0.91, 1] : h < 0.85 ? [1, 0.96, 0.89] : [1, 0.82, 0.64]; a.set([s * Math.cos(g), s * Math.sin(g), z, ...c.map((v) => v * (0.18 + 0.82 * m)), 0.7 + 2.6 * m], k * 7); } return mesh(gl, [3, 4], a); })();
  const grains = (() => { const n = 150, a = new Float32Array(n * 4); for (let k = 0; k < n; k++) a.set([R(), 0.2 + 0.8 * R(), 0.25 + 0.75 * R() ** 1.6, 0.25 + 0.75 * R() ** 2], k * 4); return mesh(gl, [4], a); })(), rock = rockMesh(gl, 5, low ? 40 : 64);
  function sized() { if (!ask) return; const [w, h, dots] = ask, ratio = Math.min(dots || 1, Math.sqrt((low ? 1.5e6 : 3.2e6) / (w * h))) * coarse; W = canvas.width = Math.max(2, Math.round(w * ratio)); H = canvas.height = Math.max(2, Math.round(h * ratio)); }

  /** Paint this planet, with the country round a spot of it (world metres) finer than the rest. A piece at a time: `wait()` is awaited between them. Gives how long it took (ms). */
  async function paint(x, z, { year = 0, hush = () => new Promise((r) => setTimeout(r, 0)) } = {}) {
    const n = toHome(wayOut(x, z, [])), axis = n.reduce((m, v, k) => (Math.abs(v) > Math.abs(n[m]) ? k : m), 0), side = axis * 2 + (n[axis] < 0 ? 1 : 0), at = CUBE[side](n).map((v) => clamp(v / Math.abs(n[axis]), NEAR - 1, 1 - NEAR)), size = Math.min(low ? 512 : 1024, gl.getParameter(gl.MAX_CUBE_MAP_TEXTURE_SIZE));
    await whenDone(P.paint, P.mist, P.clouds); if (!alive) return 0; const from = performance.now();
    mist = blank(gl, flat, 1024, false); gl.texParameteri(flat, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, flat, mist, 0); gl.viewport(0, 0, 1024, 1024); P.mist.use(); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const steps = paintSteps(gl, P.paint, fold, lie, size, 72, { side, x: at[0], y: at[1], span: NEAR }); for (;;) { const s = steps.next(); if (s.done) { painted = Object.assign(s.value, { side, at }); break; } await hush(); if (!alive) return 0; }
    // the clouds: this month's rain says where they lie thick; a few storms wind them up, none near the place you leave
    const rain = new Float32Array(CW * CH * 4), storm = new Float32Array(40), L = lots(PLANET.seed | 0), home = wayOut(x, z, []), month = Math.floor((((year % 1) + 1) % 1) * 12) % 12; for (let k = 0; k < CW * CH; k++) rain[k * 4] = PLANET.P[month][k];
    for (let k = 0; k < 10; k++) { const tight = k < 2, half = k % 2 ? 1 : -1, lat = half * (tight ? 13 + L() * 9 : 38 + L() * 24), lon = k * 36 + L() * 50; let d = outAt(lat, lon); for (let m = 1; m < 8 && dot(d, home) > 0.87; m++) d = outAt(lat, lon + (m % 2 ? 1 : -1) * 15 * m); storm.set([...d, (tight ? -0.07 : 0.14) * (0.7 + L() * 0.7)], k * 4); }
    const S = P.clouds, T = table(gl, CW, CH, rain), c = blank(gl, cube, size);
    for (let k = 0; k < 6; k++) {
      S.use(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + k, c, 0); gl.viewport(0, 0, size, size); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(flat, T); gl.uniform1i(S.u('uRain'), 0); gl.uniformMatrix3fv(S.u('uAxes'), false, HOME_AXES.flat()); gl.uniform4fv(S.u('uStorm'), storm); gl.uniform1f(S.u('uSeed'), (PLANET.seed % 997) * 0.37); ['uM', 'uS', 'uT'].forEach((u, i) => gl.uniform3fv(S.u(u), FACE[k][i]));
      gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); await hush(); if (!alive) return 0;
    }
    gl.bindTexture(cube, c); gl.generateMipmap(cube); clouds = c; gl.deleteTexture(T); await whenDone(...Object.values(P).filter((q) => q !== P.paint)); return (cost = performance.now() - from);
  }

  /**
   * Lay the way out. `at`: the pad (world metres); `sun`: the way to the sun; `hit`: where the rock comes down, if you are to see it (both in home's axes), else null; `left`: days till then (Infinity: no rock);
   * `year`: the time of the year; `pale`: the colour of the cloud you are in (0..1 each); `who`: hair of the two and ears of the pet (see CABIN); `still`: as little movement as can be.
   */
  function course({ at, sun, hit = null, left = Infinity, size = 0, year = 0, pale = [0.9, 0.93, 0.97], who = [0, -1, 0], still = false }) {
    const s = unit(sun), n0 = toHome(wayOut(at.x, at.z, []));
    // where it ends: the sun from the left and a little behind you, and the place where it strikes well in sight; as near the pad as that allows
    let n1 = n0, best = -1e9; for (let k = 0; k < 900; k++) { const y = 1 - (2 * k + 1) / 900, r = Math.sqrt(1 - y * y), g = k * 2.399963, n = [r * Math.cos(g), y, r * Math.sin(g)], w = -Math.abs(Math.acos(dot(n, s)) - 1.12) - (hit ? 1.3 * Math.abs(Math.acos(dot(n, hit)) - 0.72) : 0) - 0.16 * Math.acos(clamp(dot(n, n0), -1, 1)); if (w > best) { best = w; n1 = n; } }
    const a = aside(s, n1), f1 = sum([n1, -1]), c = Math.cos(0.38), q = Math.sin(0.38), u1 = unit(sum([a, q], [cross(a, n1), c])), u2 = unit(sum([a, q], [cross(a, n1), -c])), leftOf = (u) => -dot(s, cross(u, f1)), up1 = leftOf(u1) > leftOf(u2) ? u1 : u2;
    const turn = Math.acos(clamp(dot(n0, n1), -1, 1)), axis = turn > 0.01 ? unit(cross(n0, n1)) : up1, up0 = about(up1, axis, -turn);
    // which way the window looks at first: over land and sea both, in the light, the sun not in your eyes; by night to where it will come up
    let swing = 0; best = -1e9; const land = (h) => { const d = toPlanet(h), j = clamp(Math.floor(90 - Math.asin(clamp(d[1], -1, 1)) / TAU * 360), 0, LH - 1), i = clamp(Math.floor(Math.atan2(d[2], d[0]) / TAU * 360 + 180), 0, LW - 1); return PLANET.shore[j * LW + i] > 0 ? 1 : 0; };
    for (let k = -11; k <= 12; k++) { const h = about(up0, n0, (k * TAU) / 24), r = cross(h, n0); let on = 0, lit = 0, m = 0; for (const d of [0.10, 0.2, 0.32, 0.46]) for (const b of [-0.5, -0.17, 0.17, 0.5]) { const p = sum([n0, Math.cos(d)], [h, Math.sin(d) * Math.cos(b)], [r, Math.sin(d) * Math.sin(b)]); on += land(p); lit += Math.max(0, dot(p, s)); m++; } on /= m; const w = 4 * on * (1 - on) + 1.1 * lit / m + (dot(n0, s) > 0 ? -0.9 * Math.max(0, dot(h, aside(s, n0)) - 0.2) : 1.4 * dot(h, aside(s, n0))) - 0.012 * Math.abs(k); if (w > best) { best = w; swing = (k * TAU) / 24; } }
    // the others, if there is a rock to flee from: where they go up, and when. On land, in sight of where you end, well away from the pad and from where it strikes, and none beside another; they lean the way the ball turns
    const others = [], L = lots((PLANET.seed | 0) ^ 0x5eed), most = left < 1e3 ? 5 + Math.floor(L() * 4) : 0; for (const apart of [0.42, 0.3, 0.2]) for (let k = 0; k < 500 && others.length < most; k++) { const y = 2 * L() - 1, g = L() * TAU, r = Math.sqrt(1 - y * y), n = [r * Math.cos(g), y, r * Math.sin(g)], off = Math.acos(clamp(dot(n, n1), -1, 1)); if (off > 0.3 && off < 1.2 && dot(n, n0) < 0.92 && !(hit && dot(n, hit) > 0.95) && land(n) && !others.some((o) => dot(o.n, n) > Math.cos(apart))) others.push({ n, lean: unit(cross(toHome([0, 1, 0]), n)), when: (hit ? 12.5 : 14) + others.length * 0.75 + 0.5 * L() }); }
    if (threads) threads.free(); threads = null; if (others.length) { const a = new Float32Array(others.length * DOTS * 9); others.forEach((o, i) => { for (let k = 0; k < DOTS; k++) a.set([...o.n, ...o.lean, o.when, (k / DOTS) * THREAD, k ? 0 : 1], (i * DOTS + k) * 9); }); threads = mesh(gl, [3, 3, 3], a); }
    way = { s, hit, left, size, n0, n1, up0, axis, turn, swing, year, pale, who, still, others, first: about(up0, n0, swing) }; const e = stand(FLIGHT); way.eye1 = e.eye; way.right1 = e.right; way.up1 = e.up; way.front1 = e.front;
  }
  /** Where the eye is at a moment, and which way it looks. */
  function stand(t) {
    const w = way, k = clamp(t / FLIGHT, 0, 1), go = mix(k, smooth(0, 1, k), 0.72), alt = LOW * (HIGH / LOW) ** go * (1 + 0.0035 * Math.max(0, t - FLIGHT)), a = w.turn * smooth(0.02, 0.98, k), n = about(w.n0, w.axis, a), h = about(about(w.up0, w.axis, a), n, w.swing * (1 - smooth(0.12, 0.8, k)));
    const dip = Math.acos(1 / (1 + alt)), p = mix(dip + 0.13, Math.PI / 2, smooth(0.1, 0.78, k)), sway = w.still ? 0 : 0.02 * Math.sin(t * 0.31) * (1 - smooth(0.7, 1, k)), front = sum([h, Math.cos(p)], [n, -Math.sin(p)]); let up = sum([h, Math.sin(p)], [n, Math.cos(p)]); up = about(up, front, sway); return { eye: sum([n, 1 + alt]), right: cross(up, front), up, front, alt, n };
  }

  let last = -1;
  /** One picture: `t` seconds after the ship has gone into the cloud. `out`: 0 in the cabin, 1 out among the stars; `dt`: how long the last one took. */
  function draw(t, { out = smooth(FLIGHT - 4.5, FLIGHT - 0.5, t), dt = 0 } = {}) {
    if (!alive || !way || !clouds) return; const w = way, A = W / H, V = stand(t), { eye, right, up, front, alt } = V, win = windowAt(A), dots = Math.max(1, H / 1080), mid = [win.x, win.y], view = [A, 2 / H, LENS * Math.min(1, A / 1.1), Math.exp(-(alt - 0.1) / 0.16)];
    if (dt > 0 && t > 1 && t !== last) { slow = clamp(slow + clamp((dt * 1000 / 16.7 - 1.7) * dt * 1000, -400, 400), 0, 1e4); if (slow > 1500 && coarse > 0.4) { coarse *= 0.75; slow = 0; sized(); } } last = t;
    const local = (v) => [dot(v, right), dot(v, up), dot(v, front)], tex = (S, name, n, kind, q) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(kind, q); gl.uniform1i(S.u(name), n); }, put3 = (S, list) => { for (const k in list) gl.uniform3fv(S.u(k), list[k]); };
    const white = w.still ? 0 : 1 - smooth(0.5, 3.4, t), since = w.hit ? t - STRIKES : -1, strike = since > 0 ? since : -1;
    gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(none);
    { const S = P.space, N = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((q) => { const c = CUBE[painted.side](q), ax = painted.side >> 1; return [c[0], c[1], q[ax] * (painted.side & 1 ? -1 : 1)]; });
      S.use(); gl.uniform4fv(S.u('uView'), view); gl.uniform2fv(S.u('uMid'), mid); put3(S, { uRight: right, uUp: up, uFront: front, uEye: eye, uSun: w.s, uPole: toHome([0, 1, 0]), uPale: w.pale }); gl.uniformMatrix3fv(S.u('uSky'), false, [...w.right1, ...w.up1, ...w.front1]); gl.uniformMatrix3fv(S.u('uNearWays'), false, N.flat()); gl.uniform2fv(S.u('uNearMid'), painted.at); gl.uniform1f(S.u('uNearSpan'), NEAR);
      gl.uniform4f(S.u('uHit'), ...(w.hit || [0, 0, 1]), strike); gl.uniform1f(S.u('uWhite'), white); gl.uniform1f(S.u('uTime'), t); gl.uniform1f(S.u('uStars'), 1 - 0.9 * view[3]); gl.uniform1f(S.u('uYear'), w.year); gl.uniform1f(S.u('uTurn'), t * 0.0035); gl.uniform1f(S.u('uCloudy'), 1);
      tex(S, 'uMist', 0, flat, mist); tex(S, 'uColour', 1, cube, painted.colour); tex(S, 'uData', 2, cube, painted.data); tex(S, 'uClouds', 3, cube, clouds); tex(S, 'uNear', 4, flat, painted.near); tex(S, 'uNearData', 5, flat, painted.nearData); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const clear = (1 - white) * smooth(0.45, 1.5, alt);
    if (clear > 0) { const S = P.star; S.use(); gl.uniform4fv(S.u('uView'), view); gl.uniform2fv(S.u('uMid'), mid); gl.uniformMatrix3fv(S.u('uWays'), false, [...local(w.right1), ...local(w.up1), ...local(w.front1)]); gl.uniform3fv(S.u('uBall'), local(sum([eye, -1]))); gl.uniform1f(S.u('uDot'), dots); gl.uniform1f(S.u('uLight'), clear); stars.draw(gl.POINTS); }
    if (threads && t > w.others[0].when) { const S = P.other; S.use(); gl.uniform4fv(S.u('uView'), view); gl.uniform2fv(S.u('uMid'), mid); put3(S, { uRight: right, uUp: up, uFront: front, uEye: eye }); gl.uniform1f(S.u('uTime'), t); gl.uniform1f(S.u('uDot'), clamp(H / 1080, 0.6, 3)); threads.draw(gl.POINTS); }
    // the rock: a star with a tail while it is far off; later a stone that comes past, the larger the later you leave; and on the last day it goes down behind you
    const sunV = local(w.s), away = unit([-sunV[0], -sunV[1], 0]), patch = (S, cx, cy, h) => { S.use(); gl.uniform4fv(S.u('uView'), view); gl.uniform4f(S.u('uPatch'), cx, cy, h, h); gl.bindVertexArray(none); }, spark = (cx, cy, z, bright, tail, tint, reach) => { const S = P.spark; patch(S, cx, cy, reach); gl.uniform4f(S.u('uSpark'), z, bright, tail, reach); gl.uniform2f(S.u('uAway'), away[0], away[1]); gl.uniform1f(S.u('uTime'), t); gl.uniform3fv(S.u('uTint'), tint); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    let x = 0, y = 0, rs = 0, far = 0;
    if (w.hit) { const k = clamp((t - FALL_FROM) / FALLS, 0, 1), u = k * k * (0.45 + 0.55 * k), from = sum([w.eye1, 1], [w.right1, 0.40], [w.up1, 0.27], [w.front1, 0.46]), at = sum([from, 1 - u], [w.hit, u], [w.up1, 0.5 * u * (1 - u)]), v = local(sum([at, 1], [eye, -1])); if (k > 0 && k < 1 && v[2] > 0.1) { x = v[0] / v[2] * view[2] + mid[0]; y = v[1] / v[2] * view[2] + mid[1]; rs = 0.17 / v[2] * view[2] * (1 - 0.35 * u); far = 0; } }
    else if (w.left < 1e3) { const k = smooth(ROCK_FROM, ROCK_FROM + (w.left < 12 ? 11 : 7), t), big = w.size * view[2] * 0.62, wide = Math.min(1, A / 1.6); far = 1 - smooth(26, 50, 80 - w.left); rs = big > 0.012 ? big * (1.5 - 0.5 * k) : 0; const near = smooth(0.05, 0.3, big); x = mid[0] + mix(mix(0.95, 1.35, near), mix(0.80, 0.86 + big * 0.35, near), k) * wide; y = mix(mix(0.74, 1.55, near), mix(0.60, 0.56 + big * 0.3, near), k); if (k <= 0) rs = far = 0; else far = Math.max(far, 0.25) * k; }
    if (far > 0.01) spark(x, y, 0.011 + 0.016 * far * far, 0.95 * Math.min(1, far * 1.4) * clear, 1, [1, 0.54, 0.28], 0.75);
    if (rs > 0.012) { const S = P.rock, q = t * 0.13, c = Math.cos(q), n = Math.sin(q), c2 = Math.cos(0.5), n2 = Math.sin(0.5); S.use(); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.uniform4f(S.u('uPlace'), x, y, rs, A); gl.uniform3fv(S.u('uSun'), [sunV[0], sunV[1], -sunV[2]]); gl.uniform1f(S.u('uTime'), t); gl.uniform1f(S.u('uLight'), 1); gl.uniformMatrix3fv(S.u('uTurn'), false, [c, n * n2, -n * c2, 0, c2, n2, n, -c * n2, c * c2]); rock.draw(); gl.disable(gl.DEPTH_TEST); }
    if (strike > 0) { const v = local(sum([w.hit, 1.004], [eye, -1])), fx = v[0] / v[2] * view[2] + mid[0], fy = v[1] / v[2] * view[2] + mid[1]; spark(fx, fy, 0.012 + 0.07 * Math.exp(-strike * 1.5), 1.9 * Math.exp(-strike * 0.9) + 0.10, 0, [1, 0.72, 0.44], 1.3); const S = P.grain; S.use(); gl.uniform4fv(S.u('uView'), view); gl.uniform2fv(S.u('uMid'), mid); put3(S, { uRight: right, uUp: up, uFront: front, uEye: eye, uSpot: w.hit }); gl.uniform1f(S.u('uAge'), strike); gl.uniform1f(S.u('uDot'), dots); grains.draw(gl.POINTS); }
    if (out < 1) { const S = P.cabin, day = 0.12 + 0.88 * smooth(-0.15, 0.45, dot(V.n, w.s)), g = (day * 1.15 * (1 + 1.6 * white)) / (1 + alt * 0.42), rim = win.r * (1 + 2.4 * smooth(0, 1, out)), jolt = w.still ? 0 : 0.0035 * (1 - smooth(6.5, 8, t)); S.use(); gl.bindVertexArray(none); gl.uniform4fv(S.u('uView'), view); gl.uniform4f(S.u('uRim'), mid[0] + jolt * Math.sin(t * 61), mid[1] + jolt * Math.sin(t * 53 + 1), rim, 0); gl.uniform4f(S.u('uWho'), ...w.who, 0); gl.uniform3f(S.u('uGlow'), 0.62 * g, 0.74 * g, 0.92 * g); gl.uniform1f(S.u('uTime'), t); gl.uniform1f(S.u('uGone'), smooth(0.55, 1, out)); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  }
  return {
    paint, course, draw, stand: (t) => stand(t),
    /** When each of the others goes up (s of the way out). */
    get others() { return way ? way.others.map((o) => o.when) : []; },
    /** The size of the page, in its own points, and how many dots a point has. */
    size(w, h, dotsEach) { ask = [w, h, dotsEach]; sized(); },
    get ready() { return !!clouds; }, get view() { return { W, H, coarse, cost: Math.round(cost), ready: !!clouds, lost: gl.isContextLost() }; }, finish: () => gl.finish(),
    stop() { alive = false; const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); },
  };
}
