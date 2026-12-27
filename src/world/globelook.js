// How the painted planet (world/globepaint.js) is drawn: its light, snow and ice by the time of the year, clouds,
// air and the shine of the sea. Only shader text, so that whoever draws a globe can use it: the opening
// (opening/scene.js), and later the map, the rocket's window and high flight.
//
// Everything is in home's own axes (x east at home, y south, z out of the ground there), lengths in the planet's radius.

/** The two ways along the ball at a spot that the fall of the land is kept by (world/globepaint.js). */
export const FRAME = `
void ballFrame(vec3 h, out vec3 a, out vec3 b) { float k = 1.0 / (1.0 + max(h.z, -0.9999)), m = -h.x * h.y * k; a = vec3(1.0 - h.x * h.x * k, m, -h.x); b = vec3(m, 1.0 - h.y * h.y * k, -h.y); }`;

/** Soft noise in space (0..1), for clouds and the like. */
export const NOISE3 = `
float h31(ivec3 p) { uint n = uint(p.x) * 374761393u + uint(p.y) * 668265263u + uint(p.z) * 1440662683u; n = (n ^ (n >> 13)) * 1274126177u; return float(n ^ (n >> 16)) / 4294967296.0; }
float noise3(vec3 p) {
  vec3 c = floor(p), t = p - c; ivec3 i = ivec3(c); t = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(h31(i), h31(i + ivec3(1, 0, 0)), t.x), mix(h31(i + ivec3(0, 1, 0)), h31(i + ivec3(1, 1, 0)), t.x), t.y), mix(mix(h31(i + ivec3(0, 0, 1)), h31(i + ivec3(1, 0, 1)), t.x), mix(h31(i + ivec3(0, 1, 1)), h31(i + ivec3(1, 1, 1)), t.x), t.y), t.z);
}
float fbm3(vec3 p, int n) { float s = 0.0, a = 0.5, w = 0.0; for (int k = 0; k < n; k++) { s += a * noise3(p); w += a; a *= 0.5; p = p * 2.03 + vec3(17.3, -9.1, 5.7); } return s / w; }`;

/** A grainless noise in space (about -1..1), its hills not lined up with anything: for ridges and patches. */
export const GRAIN3 = `
vec3 way3(ivec3 p) { uint n = uint(p.x) * 374761393u + uint(p.y) * 668265263u + uint(p.z) * 1440662683u; n = (n ^ (n >> 13)) * 1274126177u; n ^= n >> 16; return vec3(n & 1023u, (n >> 10) & 1023u, (n >> 20) & 1023u) / 511.5 - 1.0; }
float grain3(vec3 p) {
  vec3 c = floor(p), t = p - c, u = t * t * t * (t * (t * 6.0 - 15.0) + 10.0); ivec3 i = ivec3(c);
  #define G(a, b, d) dot(way3(i + ivec3(a, b, d)), t - vec3(a, b, d))
  return 1.4 * mix(mix(mix(G(0, 0, 0), G(1, 0, 0), u.x), mix(G(0, 1, 0), G(1, 1, 0), u.x), u.y), mix(mix(G(0, 0, 1), G(1, 0, 1), u.x), mix(G(0, 1, 1), G(1, 1, 1), u.x), u.y), u.z);
}`;

/** The clouds of a planet, once, into a cube map: r how thick, g a thin high veil. `uRain` is one month's rain on the planet's climate grid. */
export const CLOUDS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
in vec3 vOut; out vec4 o; uniform sampler2D uRain; uniform mat3 uAxes; uniform vec4 uStorm[10]; uniform float uSeed;
${NOISE3}
float rain(vec3 p) { vec2 z = vec2(textureSize(uRain, 0)), q = vec2((degrees(atan(p.z, p.x)) + 180.0) / 360.0 * z.x, (90.0 - degrees(asin(clamp(p.y, -1.0, 1.0)))) / 180.0 * z.y) - 0.5, c = floor(q), t = q - c; ivec2 i = ivec2(c), n = ivec2(z);
  #define R(a, b) texelFetch(uRain, ivec2((i.x + a + n.x) % n.x, clamp(i.y + b, 0, n.y - 1)), 0).r
  return mix(mix(R(0, 0), R(1, 0), t.x), mix(R(0, 1), R(1, 1), t.x), t.y); }
void main() {
  vec3 p = normalize(vOut), q = p; // (the planet's own axes, y its pole)
  // the storms wind the air up round them, the other way round in the south
  float eye = 1.0, wall = 0.0;
  for (int k = 0; k < 10; k++) { vec3 c = uStorm[k].xyz; float r = abs(uStorm[k].w), d = acos(clamp(dot(q, c), -1.0, 1.0)) / r; if (d > 3.0) continue; float a = 3.0 * exp(-d * d * 1.1) * sign(c.y), s = sin(a), g = cos(a); q = q * g + cross(c, q) * s + c * dot(c, q) * (1.0 - g); wall += exp(-pow((d - 0.55) * 2.4, 2.0)) * 0.5; if (uStorm[k].w < 0.0) eye *= smoothstep(0.04, 0.12, d); }
  // drawn out along the wind, which blows with the belts
  float lat = asin(clamp(p.y, -1.0, 1.0)); vec3 e = vec3(uSeed, uSeed * 0.37, -uSeed * 0.61), w = vec3(fbm3(q * 2.6 + e, 4), fbm3(q * 2.6 + e + 31.0, 4), fbm3(q * 2.6 + e - 47.0, 4)) - 0.5; vec3 s = vec3(q.x, q.y * 1.7, q.z) + w * 0.6;
  float wet = clamp(log2(max(rain(p), 4.0) / 60.0) * 0.16 + 0.5, 0.0, 1.0), big = fbm3(s * 3.1 + e, 6), small = fbm3(s * 13.0 + w * 5.0 - e, 5);
  float bits = fbm3(s * 38.0 + w * 14.0 + e, 4), cover = big * 0.62 + small * 0.26 + bits * 0.12 + (wet - 0.5) * 0.42 + wall * 0.13 - 0.532, thick = smoothstep(0.0, 0.24, cover);
  // fair-weather puffs in rows over the warm sea, and a veil high up
  float puffs = smoothstep(0.52, 0.82, fbm3(q * 52.0 + w * 9.0, 4)) * smoothstep(0.9, 0.35, abs(lat)) * smoothstep(-0.14, 0.02, cover) * 0.55, veil = smoothstep(0.46, 0.78, fbm3(vec3(s.x, s.y * 3.0, s.z) * 5.0 + w * 3.0 + 11.0, 5));
  o = vec4(clamp(max(thick * (0.72 + 0.28 * smoothstep(0.3, 0.7, small * 0.6 + bits * 0.4)), puffs) * eye, 0.0, 1.0), veil * 0.5, 0.0, 1.0);
}`;

/** `vec3 globe(vec3 h, vec3 v)`: the light that comes from a spot `h` of the ball's surface toward `v` (both of length 1). Needs the uniforms at its head. */
export const GLOBE = `
#ifndef NEAR_AT // (where a way out lies on the closer picture, its middle at 0 0 and its depth last: it is of home's own country, unless whoever draws says otherwise, as the rocket's window does)
#define NEAR_AT(h) vec3((h).x, -(h).y, (h).z)
#endif
uniform samplerCube uColour, uData, uClouds; uniform sampler2D uNear, uNearData; uniform float uNearSpan;
uniform vec3 uSun, uPole; // the ways to the sun and to the north pole
uniform float uYear, uTurn, uCloudy; // the time of the year (0 the middle of the north's winter), how far the clouds have gone round (radians), and how far they have come up (0..1)
${FRAME}
vec3 aboutPole(vec3 p, float a) { float s = sin(a), c = cos(a); return p * c + cross(uPole, p) * s + uPole * dot(uPole, p) * (1.0 - c); }
/** Sunlight that has come a long way through the air is red. */
vec3 sunlight(float up) { float way = 1.0 / (max(up, 0.0) + 0.12); return exp(-vec3(0.045, 0.11, 0.24) * way) * smoothstep(-0.09, 0.07, up); }
vec3 globe(vec3 h, vec3 v) {
  vec4 c = texture(uColour, h), d = texture(uData, h);
  { vec3 w = NEAR_AT(h); vec2 q = w.xy / max(w.z, 0.001) / uNearSpan; float in1 = w.z > 0.0 ? 1.0 - smoothstep(0.8, 1.0, max(abs(q.x), abs(q.y))) : 0.0; q = q * 0.5 + 0.5; vec4 c1 = texture(uNear, q), d1 = texture(uNearData, q); c = mix(c, c1, in1); d = mix(d, d1, in1); }
  vec3 a, b; ballFrame(h, a, b); vec2 fall = (d.ba - 0.5) * 2.0; float up = dot(h, uSun), north = dot(h, uPole), land = c.a, nv = max(dot(h, v), 0.0);
  // the year: how far each half of the planet is from winter to summer, and so what lies under snow and ice
  float summer = 0.5 - 0.5 * cos(6.2831853 * (uYear - 0.07)), t = mix(d.g, d.r, north > 0.0 ? summer : 1.0 - summer) * 100.0 - 60.0;
  vec3 g = c.rgb * c.rgb; float grey = dot(g, vec3(0.3, 0.59, 0.11)), cool = smoothstep(9.0, 1.0, t) * land; g = mix(g, vec3(grey) * vec3(1.15, 1.02, 0.78), cool * 0.5);
  float snow = smoothstep(3.6, -0.6, t) * land, ice = smoothstep(-3.0, -8.0, t) * (1.0 - land), steep = smoothstep(0.30, 0.85, length(fall)); g = mix(g, mix(vec3(0.62, 0.67, 0.73), vec3(0.17, 0.17, 0.18), steep * 0.62), max(snow, ice * 0.9)); // (rock shows where snow cannot lie)
  vec3 n = normalize(h - (a * fall.x + b * fall.y) * mix(0.95, 0.55, snow));
  // clouds, their shade on the ground beside them, and the light on them
  vec3 q = aboutPole(h, uTurn), l = normalize(uSun - h * up + 1e-4); vec4 cl = texture(uClouds, q) * uCloudy, cs = texture(uClouds, aboutPole(normalize(h + l * 0.012), uTurn)) * uCloudy; float shade = 1.0 - 0.62 * cs.r * smoothstep(0.0, 0.25, up);
  vec3 sun = sunlight(up) * 2.35, sky = vec3(0.05, 0.085, 0.15) * smoothstep(-0.16, 0.3, up) + vec3(0.0016, 0.0022, 0.0040);
  vec3 lit = g * (sun * max(dot(n, uSun), 0.0) * shade + sky);
  // the sea shines where it throws the sun back
  vec3 half1 = normalize(uSun + v); float nh = max(dot(h, half1), 0.0), wet = (1.0 - land) * (1.0 - ice); lit += sun * wet * shade * (0.42 * pow(nh, 320.0) + 0.045 * pow(nh, 34.0)) * smoothstep(0.0, 0.1, up) + wet * sky * 0.5 * pow(1.0 - nv, 4.0);
  float lump = clamp((cl.r - cs.r) * 1.05 + 0.88, 0.45, 1.12); vec3 white = vec3(0.74, 0.76, 0.80) * (sun * smoothstep(-0.05, 0.5, up) * lump * 0.92 + sky * 1.5);
  lit = mix(lit, white, cl.r * 0.96); lit = mix(lit, white, cl.g * (1.0 - cl.r) * 0.5);
  // northern and southern lights over the dark of the poles
  float ring = exp(-pow((abs(north) - 0.925) * 26.0, 2.0)) * smoothstep(0.02, -0.22, up); lit += vec3(0.10, 0.62, 0.36) * ring * 0.16 * (0.35 + 0.65 * texture(uClouds, h.zxy).g * 2.0);
  // the air between: it takes a little of what is behind it and gives back blue, thickest toward the edge
  float way = 1.0 / (nv + 0.11), haze = 1.0 - exp(-0.052 * way); vec3 day = mix(vec3(1.0, 0.42, 0.16), vec3(0.24, 0.50, 1.0), smoothstep(-0.04, 0.26, up)) * smoothstep(-0.14, 0.22, up);
  return lit * (1.0 - haze * vec3(0.35, 0.6, 1.0) * 0.55) + day * haze * 0.62;
}
/** The air seen past the ball's edge: \`rim\` the spot of the ball it passes nearest to, \`alt\` how far above it (in radii). */
vec3 airPast(vec3 rim, float alt) { float up = dot(rim, uSun); vec3 day = mix(vec3(1.0, 0.40, 0.15), vec3(0.24, 0.50, 1.0), smoothstep(-0.05, 0.3, up)) * smoothstep(-0.16, 0.24, up); return day * (0.40 * exp(-alt / 0.011) + 0.075 * exp(-alt / 0.045)); }`;
