// Post-processing: a soft bloom that wakes up at dusk so lanterns, lamps, the campfire and the
// moon glow; sunbeams when you look toward a low sun; and a depth-of-field pass for photo mode.
// All are skipped entirely when idle.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

// Sunbeams: bright sky seen through gaps (between leaves, over ridges) smeared toward the sun.
const RaysShader = {
  uniforms: { tDiffuse: { value: null }, sunPos: { value: new THREE.Vector2(0.5, 0.5) }, strength: { value: 0 }, tint: { value: new THREE.Color(1, 0.9, 0.7) }, aspect: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 sunPos; uniform float strength; uniform vec3 tint; uniform float aspect; varying vec2 vUv;
    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      vec2 delta = (vUv - sunPos) / 40.0 * 0.85;
      vec2 c = vUv;
      float decay = 1.0, sum = 0.0;
      for (int i = 0; i < 40; i++) {
        c -= delta;
        vec3 s = texture2D(tDiffuse, clamp(c, 0.0, 1.0)).rgb;
        sum += max(dot(s, vec3(0.3, 0.59, 0.11)) - 0.66, 0.0) * decay;
        decay *= 0.955;
      }
      // fade with distance from the sun on screen, so the rays fan out from it and die away
      vec2 d = (vUv - sunPos) * vec2(aspect, 1.0);
      float fall = 1.0 - smoothstep(0.0, 1.1, length(d));
      gl_FragColor = vec4(base.rgb + tint * sum * 0.16 * strength * fall, base.a);
    }`,
};

// A colour grade by country (docs/beauty-and-discovery.md step 1): saturation, contrast, and a lift (the shadows' tint) and
// gain (the lights' tint), blended from the moods where you stand (main.js). The full form only (High and up).
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, sat: { value: 1 }, con: { value: 1 }, lift: { value: new THREE.Color(0, 0, 0) }, gain: { value: new THREE.Color(1, 1, 1) } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float sat; uniform float con; uniform vec3 lift; uniform vec3 gain; varying vec2 vUv;
    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      vec3 c = base.rgb;
      c = gain * c + lift * (1.0 - c);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, sat);
      c = (c - 0.5) * con + 0.5;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), base.a);
    }`,
};
// Soft shade in the creases (Ultra, docs/beauty-and-discovery.md step C): ambient occlusion from the depth buffer alone
// (the multisampled target's depth texture, resolved with its colour), so the grass and leaves placed in their shaders
// shade and are shaded as they are drawn; normals from the depth's own slopes; twelve samples on a spiral, wider near,
// fading out by 150 m and on the sky.
const AOShader = {
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, near: { value: 0.1 }, far: { value: 3200 }, tanHalf: { value: 0.55 }, aspect: { value: 1 }, strength: { value: 0.9 }, radius: { value: 0.9 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform sampler2D tDepth; uniform float near; uniform float far; uniform float tanHalf; uniform float aspect; uniform float strength; uniform float radius; varying vec2 vUv;
    float viewZ(vec2 uv) { float d = textureLod(tDepth, uv, 0.0).x; return (near * far) / ((far - near) * d - far); } // (textureLod: no gradients needed inside the loop; WebGL 2 only, as the depth texture is)
    vec3 viewPos(vec2 uv) { float z = viewZ(uv); return vec3((uv * 2.0 - 1.0) * vec2(tanHalf * aspect, tanHalf) * -z, z); }
    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      float d0 = texture2D(tDepth, vUv).x;
      if (d0 > 0.99999) { gl_FragColor = base; return; }
      vec3 p = viewPos(vUv);
      vec3 n = normalize(cross(dFdx(p), dFdy(p)));
      float dist = -p.z, ao = 0.0;
      float r = radius / max(dist, 0.5) / (2.0 * tanHalf);
      float a0 = fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
      for (int i = 0; i < 12; i++) {
        float t = (float(i) + 0.5) / 12.0, a = a0 + float(i) * 2.39996;
        vec2 o = vec2(cos(a), sin(a) * aspect) * r * t;
        vec3 q = viewPos(vUv + o) - p;
        float qq = dot(q, q);
        ao += max(0.0, dot(q, n) - 0.02 * dist) / (qq + 0.05) * (1.0 - smoothstep(radius * 1.5, radius * 3.0, sqrt(qq)));
      }
      ao = clamp(1.0 - strength * ao / 12.0 * 1.6, 0.0, 1.0);
      ao = mix(1.0, ao, 1.0 - smoothstep(60.0, 150.0, dist));
      gl_FragColor = vec4(base.rgb * ao, base.a);
    }`,
};
let composer = null, bloom = null, bokeh = null, rays = null, grade = null, ao = null, renderer, scene, camera;
export const post = { ao: false, dayGlow: 0, bloom: 0, focus: false, focusDist: 8, rays: 0, sunPos: new THREE.Vector2(), raysTint: new THREE.Color(), grade: false, sat: 1, con: 1, lift: new THREE.Color(0, 0, 0), gain: new THREE.Color(1, 1, 1) };

export function initPost(r, s, c) {
  renderer = r; scene = s; camera = c;
  // render into a multisampled target where WebGL 2 allows, so edges stay smooth with effects on
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const target = renderer.capabilities.isWebGL2
    ? new THREE.WebGLMultisampleRenderTarget(size.x, size.y, { format: THREE.RGBAFormat })
    : undefined;
  // (a 24-bit depth buffer: the default for such a target is 16-bit, far too coarse for ground kilometres away)
  if (target) target.depthTexture = new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType);
  composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  ao = new ShaderPass(AOShader);
  ao.material.depthWrite = false; ao.material.depthTest = false; ao.material.extensions = { derivatives: true };
  composer.addPass(ao);
  bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.6, 0.5, 0.82);
  composer.addPass(bloom);
  rays = new ShaderPass(RaysShader);
  composer.addPass(rays);
  grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  bokeh = new BokehPass(scene, camera, { focus: 8, aperture: 0.0012, maxblur: 0.012, width: window.innerWidth, height: window.innerHeight });
  composer.addPass(bokeh);
  resizePost();
}

export function resizePost() {
  if (!composer) return;
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(window.innerWidth, window.innerHeight);
}

/** Render the frame, through the composer only when an effect is actually on. */
export function renderFrame(bloomAllowed) {
  const glowNow = Math.max(post.bloom, post.dayGlow), useBloom = bloomAllowed && glowNow > 0.02, useRays = bloomAllowed && post.rays > 0.02, useGrade = post.grade, useAO = post.ao && !!composer.readBuffer.depthTexture;
  if (!useBloom && !post.focus && !useRays && !useGrade && !useAO) { renderer.render(scene, camera); return; }
  ao.enabled = useAO;
  if (useAO) { const u = ao.uniforms; u.tDepth.value = composer.readBuffer.depthTexture; /* (the target the scene is about to be drawn into: the two share one depth texture) */ u.near.value = camera.near; u.far.value = camera.far; u.tanHalf.value = Math.tan((camera.fov * Math.PI) / 360); u.aspect.value = camera.aspect; }
  grade.enabled = useGrade;
  if (useGrade) { const u = grade.uniforms; u.sat.value = post.sat; u.con.value = post.con; u.lift.value.copy(post.lift); u.gain.value.copy(post.gain); }
  bloom.enabled = useBloom;
  rays.enabled = useRays;
  if (useRays) {
    rays.uniforms.sunPos.value.copy(post.sunPos);
    rays.uniforms.strength.value = post.rays;
    rays.uniforms.tint.value.copy(post.raysTint);
    rays.uniforms.aspect.value = window.innerWidth / window.innerHeight;
  }
  bloom.strength = 0.55 * glowNow;
  bokeh.enabled = post.focus;
  if (post.focus) bokeh.uniforms.focus.value = post.focusDist;
  composer.render();
}
