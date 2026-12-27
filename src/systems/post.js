// Post-processing, High and up (below that, and whenever nothing here is on, the scene is drawn straight to the canvas).
// The scene is drawn once into a target with four samples to a pixel. From it come, each at half size or less, a glow (at dusk, so
// lanterns, lamps, the campfire and the moon shine; a gentle one by day on Ultra), sunbeams when you look toward a low sun, and on
// Ultra soft shade in the creases. One last pass puts them together, grades the colour and draws the canvas: until 2026-12-25 each
// was a pass of its own over the whole picture, into a target with four samples again.
// On Ultra the scene is drawn in half floats, so what is brighter than the screen can show is kept until the glow is in, and the
// bright end is rolled off last (core/atmosphere.js GRADE_GLSL; on every other level each material does that for itself).
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BokehShader } from 'three/examples/jsm/shaders/BokehShader.js';
import { END_GLSL, brightEnd } from '../core/atmosphere.js';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (uniforms, fragmentShader, defines = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending });

// What glows. Once the lamps are lit, the whole colour of whatever is bright (`whole` 1, as before). By day only the part of it that is
// over the bend: a wide bright place (snow, sand, cloud) taken whole laid half its own brightness over itself, and lost its form.
// So too in the evening with the sky (its alpha is 0 while the sun is up: world/sky.js): taken whole, all that was bright about a low sun
// shone as one white bell with a hard edge, and once more on the horizon under it.
const SHINE = `uniform sampler2D tScene; uniform float whole; varying vec2 vUv;
  void main() {
    vec4 p = texture2D(tScene, vUv); vec3 c = p.rgb; float l = dot(c, vec3(0.299, 0.587, 0.114));
    gl_FragColor = vec4(min(c, 2.0) * mix(max(l - 0.82, 0.0) / max(l, 0.001) * (1.0 + whole), smoothstep(0.82, 0.83, l), whole * min(1.0, p.a * 2.0)), 1.0);
  }`;
/** three's bloom, stopped before it is laid over the picture: the last pass does that. */
class Glow extends UnrealBloomPass {
  constructor(wide) {
    super(size, 1, 0.5, 0);
    this.shine = pass(values(['tScene', 'whole']), SHINE);
    for (const t of [this.renderTargetBright, ...this.renderTargetsHorizontal, ...this.renderTargetsVertical]) { t.depthBuffer = false; if (wide) t.texture.type = THREE.HalfFloatType; } // (in bytes, so faint a glow would show in steps)
    for (const m of [this.compositeMaterial, ...this.separableBlurMaterials]) m.depthTest = m.depthWrite = false;
  }
  make(input, strength, whole) {
    const quad = this.fsQuad, draw = (material, to) => { quad.material = material; renderer.setRenderTarget(to); quad.render(renderer); };
    this.shine.uniforms.tScene.value = input; this.shine.uniforms.whole.value = whole;
    draw(this.shine, this.renderTargetBright);
    let from = this.renderTargetBright;
    this.separableBlurMaterials.forEach((m, i) => {
      m.uniforms.colorTexture.value = from.texture; m.uniforms.direction.value = UnrealBloomPass.BlurDirectionX; draw(m, this.renderTargetsHorizontal[i]);
      m.uniforms.colorTexture.value = this.renderTargetsHorizontal[i].texture; m.uniforms.direction.value = UnrealBloomPass.BlurDirectionY; draw(m, this.renderTargetsVertical[i]);
      from = this.renderTargetsVertical[i];
    });
    const u = this.compositeMaterial.uniforms; u.bloomStrength.value = strength; u.bloomRadius.value = this.radius;
    draw(this.compositeMaterial, this.renderTargetsHorizontal[0]);
    return this.renderTargetsHorizontal[0].texture;
  }
}

// Sunbeams, at half size: bright sky seen through gaps (between leaves, over ridges) smeared toward the sun.
const RAYS = `uniform sampler2D tScene; uniform vec2 sunPos; uniform float aspect; varying vec2 vUv;
  void main() {
    // fade with distance from the sun on screen, so the rays fan out from it and die away
    float fall = 1.0 - smoothstep(0.0, 1.1, length((vUv - sunPos) * vec2(aspect, 1.0))), decay = 1.0, sum = 0.0;
    vec2 delta = (vUv - sunPos) / 40.0 * 0.85, c = vUv;
    for (int i = 0; i < 40; i++) {
      c -= delta;
      sum += max(dot(min(texture2D(tScene, clamp(c, 0.0, 1.0)).rgb, 1.0), vec3(0.3, 0.59, 0.11)) - 0.66, 0.0) * decay;
      decay *= 0.955;
    }
    gl_FragColor = vec4(vec3(sum * 0.16 * fall), 1.0);
  }`;

// Soft shade in the creases (Ultra, docs/beauty-and-discovery.md steps C and U1): ambient occlusion from the depth buffer alone, so
// the grass and leaves placed in their shaders shade and are shaded as they are drawn; normals from the depth's own slopes; twelve
// samples on a spiral, wider near, fading out by 150 m and on the sky. Worked out at half size, the spiral turned another way in
// each of sixteen neighbours, and those sixteen then averaged: until 2026-12-25 it was turned at random at every pixel of the full
// picture, which lay as a grain over everything smooth. How far off a point is goes with its shade (two bytes, by its logarithm),
// so no shade is spread from a thing to what is behind it.
const DEPTH = `uniform highp sampler2D tDepth; uniform vec2 px; uniform vec4 lens; // (px: the picture's size; lens: near, far, the tangent of half the view's height, its width over its height)
  float distAt(ivec2 p) { return lens.x * lens.y / (lens.y - (lens.y - lens.x) * texelFetch(tDepth, clamp(p, ivec2(0), ivec2(px) - 1), 0).x); }
  float logOf(float d) { return log2(1.0 + d) / 12.0; }
  float logIn(vec4 s) { return s.g + s.b / 255.0; }`;
const SHADE = DEPTH + `
  vec3 place(ivec2 p) { float d = distAt(p); return vec3(((vec2(p) + 0.5) / px * 2.0 - 1.0) * vec2(lens.z * lens.w, lens.z) * d, -d); }
  void main() {
    ivec2 me = ivec2(gl_FragCoord.xy), at = me * 2;
    vec3 p = place(at); float dist = -p.z, e = logOf(dist), ao = 0.0, far = floor(e * 255.0) / 255.0;
    gl_FragColor = vec4(1.0, far, (e - far) * 255.0, 1.0);
    if (dist > 150.0) return;
    // (the slope from the nearer neighbour on each side, so an edge does not bend it)
    vec3 l = place(at - ivec2(1, 0)), r = place(at + ivec2(1, 0)), d = place(at - ivec2(0, 1)), u = place(at + ivec2(0, 1));
    vec3 n = normalize(cross(abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p, abs(d.z - p.z) < abs(u.z - p.z) ? p - d : u - p));
    float reach = RADIUS / max(dist, 0.5) / (2.0 * lens.z), a0 = fract(float((me.x & 3) + (me.y & 3) * 4) * 0.618034) * 6.2832;
    for (int i = 0; i < 12; i++) {
      float a = a0 + float(i) * 2.39996;
      vec3 q = place(at + ivec2(vec2(cos(a), sin(a)) * px.x * min(reach, 0.3) * (float(i) + 0.5) / 12.0)) - p; float qq = dot(q, q);
      ao += max(0.0, dot(q, n) - 0.02 * dist) / (qq + 0.05) * (1.0 - smoothstep(RADIUS * 1.5, RADIUS * 3.0, sqrt(qq)));
    }
    gl_FragColor.r = mix(1.0, clamp(1.0 - 0.9 * ao / 12.0 * 1.6, 0.0, 1.0), 1.0 - smoothstep(60.0, 150.0, dist));
  }`;
const SMOOTH = DEPTH + `uniform sampler2D tShade;
  void main() {
    ivec2 me = ivec2(gl_FragCoord.xy), most = textureSize(tShade, 0) - 1; vec4 c = texelFetch(tShade, me, 0);
    float e = logIn(c), room = (0.04 + 0.001 * exp2(e * 12.0)) * 0.12, sum = 0.0, n = 0.0;
    for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) { vec4 s = texelFetch(tShade, clamp(me + ivec2(x, y), ivec2(0), most), 0); float w = max(0.0, 1.0 - abs(logIn(s) - e) / room); sum += s.r * w; n += w; }
    gl_FragColor = vec4(sum / max(n, 0.001), c.gba);
  }`;

// The last pass: the scene, shaded, with the glow and the sunbeams laid over it; then the colour grade by country (docs/beauty-and-
// discovery.md step 1): saturation, contrast, and a lift (the shadows' tint) and gain (the lights' tint), blended from the moods where
// you stand (main.js); then, for a scene in half floats, the bright end. (And half a step of noise, so no soft change of colour shows in bands.)
const LAST = END_GLSL + `#ifdef SHADED
  ` + DEPTH + `uniform sampler2D tShade;
  /** The shade here, from the four half-size points about it, those as far off as this counting most. */
  float shadeHere() {
    ivec2 p = ivec2(gl_FragCoord.xy), b = p / 2, most = textureSize(tShade, 0) - 1; float e = logOf(distAt(p)), sum = 0.0, n = 0.0;
    if (e > 0.603) return 1.0; // (150 m)
    vec2 f = vec2(p - b * 2) * 0.5;
    for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { vec4 s = texelFetch(tShade, min(b + ivec2(x, y), most), 0); float w = (x == 0 ? 1.0 - f.x : f.x) * (y == 0 ? 1.0 - f.y : f.y) / (0.0004 + abs(logIn(s) - e)) + 0.001; sum += s.r * w; n += w; }
    return sum / n;
  }
  #endif
  uniform sampler2D tScene; uniform sampler2D tGlow; uniform sampler2D tRays; uniform vec4 on; uniform vec3 raysTint; uniform float sat; uniform float con; uniform vec3 lift; uniform vec3 gain; varying vec2 vUv; // (on: the soft shade, the glow, how strong the sunbeams, the bright end)
  void main() {
    vec3 c = texture2D(tScene, vUv).rgb;
    #ifdef SHADED
    if (on.x > 0.5) c *= shadeHere();
    #endif
    // (light over light: what is bright already takes little more. Until 2026-12-26 both were simply added, and over a clear horizon the sun was a white blot across a quarter of the sky)
    float full = on.w > 0.5 ? 1.2 : 1.0;
    if (on.y > 0.5) c += texture2D(tGlow, vUv).rgb * max(1.0 - c / full, 0.0);
    if (on.z > 0.0) c += raysTint * texture2D(tRays, vUv).r * on.z * max(1.0 - c / full, 0.0);
    c = gain * c + lift * max(1.0 - c, 0.0);
    c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, sat);
    c = (c - 0.5) * con + 0.5;
    if (on.w > 0.5) c = meadowEnd(c);
    c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
    gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
  }`;

let renderer, scene, camera, shown = null, target = null, glow = null, wideOk = null;
const size = new THREE.Vector2(), quad = new FullScreenQuad(null), kept = {}, half = {};
export const post = { ao: false, dayGlow: 0, bloom: 0, focus: false, focusDist: 8, rays: 0, sunPos: new THREE.Vector2(), raysTint: new THREE.Color(), grade: false, sat: 1, con: 1, lift: new THREE.Color(0, 0, 0), gain: new THREE.Color(1, 1, 1) };

export function initPost(r, s, c) { renderer = r; scene = s; camera = c; }
/** The picture has another size (or the level changed): the targets go, and come back at the right size when next they are needed. */
export function resizePost() {
  shown = null;
  if (target) { target.dispose(); target = null; }
  Object.values(half).forEach((t) => t.dispose());
  if (glow) glow.dispose();
}
/** The scene as it was drawn last: where its alpha is under 0.7 the sky shows (world/sky.js). Null when it went straight onto the page. */
export const lastPicture = () => shown;
/** Whether the scene can be drawn in half floats with four samples. */
function wideColour() {
  if (wideOk === null) {
    const gl = renderer.getContext(), ext = renderer.extensions;
    wideOk = renderer.capabilities.isWebGL2 && (ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'));
    if (wideOk) { const s = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES); wideOk = !!s && s[0] >= 4; }
  }
  return wideOk;
}
/** The scene's own target, with four samples where WebGL 2 allows, so edges stay smooth, and with its depth to be read afterwards. */
function sceneTarget(wide) {
  if (target && target.wide === wide) return target;
  if (target) target.dispose(); shown = null;
  const gl2 = renderer.capabilities.isWebGL2, o = { format: THREE.RGBAFormat, type: wide ? THREE.HalfFloatType : THREE.UnsignedByteType };
  target = gl2 ? new THREE.WebGLMultisampleRenderTarget(size.x, size.y, o) : new THREE.WebGLRenderTarget(size.x, size.y, o);
  target.wide = wide;
  // (a 24-bit depth buffer: the default for such a target is 16-bit, far too coarse for ground kilometres away)
  if (gl2 || renderer.extensions.has('WEBGL_depth_texture')) target.depthTexture = new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType);
  return target;
}
/** A target without depth, kept by name: half the picture's size, or all of it. */
function plain(name, share, o = {}) {
  const w = Math.ceil(size.x * share), h = Math.ceil(size.y * share), t = half[name] || (half[name] = new THREE.WebGLRenderTarget(w, h, Object.assign({ depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat }, o)));
  t.texture.generateMipmaps = false; t.setSize(w, h);
  return t;
}
/** Draw a pass, made when first it is needed; `set` gives its uniforms their values. */
function draw(name, make, set, to) {
  const m = kept[name] || (kept[name] = make());
  set(m.uniforms); quad.material = m; renderer.setRenderTarget(to); quad.render(renderer);
}
const values = (names) => Object.fromEntries(names.map((n) => [n, { value: null }]));

/** Render the frame, through a target only when an effect is actually on. */
export function renderFrame(effects) {
  const glowNow = Math.max(post.bloom, post.dayGlow), useGlow = effects && glowNow > 0.02, useRays = effects && post.rays > 0.02, gl2 = renderer.capabilities.isWebGL2, useShade = post.ao && gl2;
  brightEnd.x = 1;
  if (!useGlow && !post.focus && !useRays && !post.grade && !useShade) { shown = null; renderer.render(scene, camera); return; }
  renderer.getDrawingBufferSize(size);
  const wide = useShade && wideColour(), t = sceneTarget(wide), near = camera.near, far = camera.far, tan = Math.tan((camera.fov * Math.PI) / 360);
  brightEnd.x = wide ? 0 : 1;
  const info = renderer.info, clear = renderer.autoClear, was = info.autoReset; if (was) info.reset(); info.autoReset = false; // (what the frame drew, for the report, is the scene and these passes together)
  const focus = post.focus && !!t.depthTexture;
  renderer.setRenderTarget(t); t.depthBuffer = useShade || focus; // (the samples' depth is merged for the passes only when one of them reads it. The target is set up by now, so it keeps its depth all the same)
  renderer.render(scene, camera); t.depthBuffer = true;
  renderer.autoClear = false; // (each pass covers all of its target)
  const lens = (u) => { u.tDepth.value = t.depthTexture; u.px.value = size; u.lens.value = lensV.set(near, far, tan, camera.aspect); };
  let shaded = null, glowing = null, beams = null;
  if (useShade) {
    const o = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }, a = plain('shade', 0.5, o), b = plain('smooth', 0.5, o);
    draw('shade', () => pass(values(['tDepth', 'px', 'lens']), SHADE, { RADIUS: '0.9' }), lens, a);
    draw('smooth', () => pass(values(['tDepth', 'px', 'lens', 'tShade']), SMOOTH), (u) => { lens(u); u.tShade.value = a.texture; }, b);
    shaded = b.texture;
  }
  if (useGlow) {
    if (!glow) glow = new Glow(wideColour());
    glow.setSize(size.x, size.y);
    glowing = glow.make(t.texture, 0.55 * glowNow, post.dayGlow > 0 ? Math.min(1, post.bloom / 0.6) : 1);
  }
  if (useRays) {
    beams = plain('rays', 0.5, wideColour() ? { type: THREE.HalfFloatType } : {});
    draw('rays', () => pass(values(['tScene', 'sunPos', 'aspect']), RAYS), (u) => { u.tScene.value = t.texture; u.sunPos.value = post.sunPos; u.aspect.value = camera.aspect; }, beams);
  }
  const flat = focus ? plain('flat', 1) : null;
  draw(useShade ? 'last, shaded' : 'last', () => pass(values(['tScene', 'tGlow', 'tRays', 'tShade', 'tDepth', 'px', 'lens', 'on', 'raysTint', 'sat', 'con', 'lift', 'gain']), LAST, useShade ? { SHADED: '' } : {}), (u) => {
    lens(u); u.tScene.value = t.texture; u.tGlow.value = glowing; u.tRays.value = beams && beams.texture; u.tShade.value = shaded; u.raysTint.value = post.raysTint;
    u.on.value = onV.set(useShade ? 1 : 0, useGlow ? 1 : 0, useRays ? post.rays : 0, wide ? 1 : 0);
    const g = post.grade; u.sat.value = g ? post.sat : 1; u.con.value = g ? post.con : 1; u.lift.value = g ? post.lift : NONE; u.gain.value = g ? post.gain : ALL;
  }, flat);
  // photo mode's focus: what is nearer or further than what you look at is blurred, by the scene's own depth
  if (focus) draw('focus', () => new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(BokehShader.uniforms), defines: { DEPTH_PACKING: 0, PERSPECTIVE_CAMERA: 1 }, vertexShader: VERT, fragmentShader: BokehShader.fragmentShader, depthTest: false, depthWrite: false }), (u) => {
    u.tColor.value = flat.texture; u.tDepth.value = t.depthTexture; u.nearClip.value = near; u.farClip.value = far; u.focus.value = post.focusDist; u.aspect.value = camera.aspect; u.aperture.value = 0.0012; u.maxblur.value = 0.012;
  }, null);
  renderer.setRenderTarget(null); renderer.autoClear = clear; info.autoReset = was; shown = t.texture;
}
const lensV = new THREE.Vector4(), onV = new THREE.Vector4(), NONE = new THREE.Color(0, 0, 0), ALL = new THREE.Color(1, 1, 1);
