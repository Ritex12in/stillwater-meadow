// Sky light, a little ambient fill, and the sun (or moon) with shadows.
import * as THREE from 'three';
import { scene, camera, floatShadows } from '../core/render.js';
import { farCasters, farShade } from '../core/materials.js';
import { SIZE, CLOUD_LIGHT_GLSL, placeCloudShade, wantCloudShade, drawCloudShade } from './cloudshade.js';
import { TREE_LIGHT_GLSL, aimTreeShade, drawTreeShade } from './treeshade.js';

// Shadows only cover a square around you; instead of stopping at its edge, they thin out over the
// outer part of it, or on Ultra give way to a second, wider map (below). Every lookup also asks for the clouds' shade (world/cloudshade.js). (Patches three's shadow lookup; the square is set in buildLights.)
const EDGE = 0.15; // fade width, as a share of the square's side (0.15 × 120 m = the outer 18 m)
const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
THREE.ShaderChunk.shadowmap_pars_fragment = chunk.replace(/return shadow;(\s*)\}(\s*)vec2 cubeToUV/, `float near = smoothstep( 0.0, ${EDGE.toFixed(3)}, min( min( shadowCoord.x, 1.0 - shadowCoord.x ), min( shadowCoord.y, 1.0 - shadowCoord.y ) ) ), far = farMapLight( shadowMap, shadowMapSize, near );
\t\tshadow = mix( far, min( shadow, far ), near );
\t\treturn shadow > 0.0 ? shadow * cloudLight( shadowMap ) : 0.0;$1}$2vec2 cubeToUV`);
if (THREE.ShaderChunk.shadowmap_pars_fragment === chunk) console.warn('Shadow edge fade: shadow shader code not as expected.');

// Work whose answer is known beforehand is left out of three's light code, for every material (the picture stays the same):
const spare = (name, from, to) => { const was = THREE.ShaderChunk[name]; THREE.ShaderChunk[name] = was.replace(from, to); if (THREE.ShaderChunk[name] === was) console.warn(`Lights: ${name} is not as expected.`); };
// - a lamp that is out, or too far off to reach a point, is not worked out there (the campfire's and the boat's are always in the scene)
spare('lights_pars_begin', /(void getPointDirectLightIrradiance\([^{]*\{)/, '$1\n\t\tdirectLight.color = vec3( 0.0 ); directLight.direction = vec3( 0.0, 1.0, 0.0 ); directLight.visible = false;\n\t\tif ( pointLight.color == vec3( 0.0 ) ) return;');
spare('lights_fragment_begin', /(getPointDirectLightIrradiance\([\s\S]*?)RE_Direct\(/, '$1if ( directLight.visible ) RE_Direct(');
// - there are no light probes
spare('lights_fragment_begin', 'irradiance += getLightProbeIrradiance( lightProbe, geometry );', '');
spare('lights_lambert_vertex', /vIndirect(Front|Back) \+= getLightProbeIrradiance\( lightProbe, \w+ \);/g, '');
// - beyond the shadow's square its map is not read. (It was, sixteen times a point: a plain lookup needs its neighbours', so the graphics card may
// not leave it out for some points only; one of a given size may be)
spare('shadowmap_pars_fragment', 'return step( compare, unpackRGBAToDepth( texture2D( depths, uv ) ) );', '#if __VERSION__ >= 300\n\t\treturn step( compare, unpackRGBAToDepth( textureLod( depths, vec2( uv.x * farLook.x, uv.y ), 0.0 ) ) );\n\t\t#else\n\t\treturn step( compare, unpackRGBAToDepth( texture2D( depths, uv ) ) );\n\t\t#endif');
// - four points of the map instead of sixteen for what is too thin to show the difference (core/materials.js fewTaps)
spare('shadowmap_pars_fragment', '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )', `#elif defined( SHADOWMAP_TYPE_PCF_SOFT ) && defined( FEW_TAPS )
			vec2 at = shadowCoord.xy * shadowMapSize - 0.5, f = fract( at ), a = ( at - f + 0.5 ) / shadowMapSize, b = a + 1.0 / shadowMapSize;
			shadow = mix( mix( texture2DCompare( shadowMap, a, shadowCoord.z ), texture2DCompare( shadowMap, vec2( b.x, a.y ), shadowCoord.z ), f.x ),
				mix( texture2DCompare( shadowMap, vec2( a.x, b.y ), shadowCoord.z ), texture2DCompare( shadowMap, b, shadowCoord.z ), f.x ), f.y );
		#elif defined( SHADOWMAP_TYPE_PCF_SOFT )`);

// ── shadows in the middle distance (Ultra; docs/beauty-and-discovery.md U2) ──
// The sun's own map covers 60 m to each side of you. Beside it, in the same picture (the ground has as many textures as a graphics card
// allows), lies a second one at half its fineness: FAR metres to each side, the middle of it ahead of you. three asks a shadow how many
// views it has and where each goes in its picture (a lamp has six); the sun's answers one or two. Both are drawn each time: the far one is little
// work (some 80,000 triangles at home), and the picture can only be wiped whole quickly (wiping the first map's part alone took an Intel Iris Xe 8 ms).
// In the far map stand only big things: every tree in its far form or as a card (core/materials.js farCasters), and what else casts and is wider
// than BIG metres (a castle, a bridge; no child, no flower). Not the ground: a hill in it would lay the whole of a valley in shade each afternoon. And a thing shades only what lies a tree's shadow behind it
// (`farLook.y` metres along the light, paling from half of that): else a wooded hill in front of the sun drew its trees on the valley floor.
// Nearer than 45 to 60 m the trees stand in the first map (lodSet's band); there the far map counts only for what stands further from you than that.
const FAR = 240, DEEP = 1399, BIG = 3, BAND = [45, 60];
const farU = { farLight: { value: new Float32Array(16) }, farLook: { value: { x: 1, y: 60, z: 0, w: 0 } } }; // (farLight: from the view to the far map; farLook: the first map's share of the picture's width, how long a shadow is, on or off, and the square of how near you no far tree's shadow can fall)
Object.assign(THREE.UniformsLib.fog, farU);
Object.values(THREE.ShaderLib).forEach((s) => { if (s.uniforms && s.uniforms.fogColor) Object.assign(s.uniforms, farU); });
spare('shadowmap_pars_fragment', 'float texture2DCompare(', 'uniform mat4 farLight; uniform vec4 farLook;\n\tfloat texture2DCompare(');
spare('shadowmap_pars_fragment', 'float getShadow(', `${CLOUD_LIGHT_GLSL}${TREE_LIGHT_GLSL}#ifdef TREE_SHADE // (past both maps: the ground in the shade of its woods, world/treeshade.js)
	#define PAST( near ) treeLight( map, TREE_SHADE, near )
	#else
	#define PAST( near ) 1.0
	#endif
	#ifndef FAR_AT // (a place as the camera sees it: every material has that for its haze; and from how many metres behind it a thing lies in its shadow. The trees' cards have their own: world/farforest.js)
	#define FAR_AT vFogPos
	#define FAR_GAP( g ) step( 0.5, g )
	#endif
	float farMapLight( sampler2D map, vec2 size, float near ) { // (near: how far the first map holds here)
		#if defined( USE_FOG ) && __VERSION__ >= 300
		if ( farLook.z < 0.5 ) return PAST( near );
		if ( near >= 1.0 && dot( vFogPos, vFogPos ) < farLook.w ) return 1.0;
		vec3 p = ( farLight * vec4( FAR_AT, 1.0 ) ).xyz;
		float edge = min( min( p.x, 1.0 - p.x ), min( p.y, 1.0 - p.y ) );
		if ( edge <= 0.0 ) return PAST( 0.0 );
		vec2 n = size * 0.5, at = p.xy * n - 0.5, f = fract( at ), a = ( at - f + 0.5 ) / n, b = a + 1.0 / n;
		#define FAR( u, v ) unpackRGBAToDepth( textureLod( map, vec2( farLook.x * ( 1.0 + 0.5 * ( u ) ), 0.5 * ( v ) ), 0.0 ) )
		vec4 d = vec4( FAR( a.x, a.y ), FAR( b.x, a.y ), FAR( a.x, b.y ), FAR( b.x, b.y ) ), gap = ( p.z - d ) * ${DEEP.toFixed(1)};
		vec4 s = FAR_GAP( gap ) * ( 1.0 - smoothstep( 0.5 * farLook.y, farLook.y, gap ) );
		if ( near > 0.0 ) { // (how far from you that stands which casts it: the light's way to it is known)
			vec3 eye = farLight[ 3 ].xyz; vec2 off = ( p.xy - eye.xy ) * ${(FAR * 2).toFixed(1)}; vec4 deep = ( d - eye.z ) * ${DEEP.toFixed(1)};
			s *= mix( vec4( 1.0 ), smoothstep( ${BAND[0].toFixed(1)}, ${BAND[1].toFixed(1)}, sqrt( deep * deep + dot( off, off ) ) ), near );
		}
		edge = smoothstep( 0.0, 0.08, edge ); return ( 1.0 - mix( mix( s.x, s.y, f.x ), mix( s.z, s.w, f.x ), f.y ) * edge ) * ( edge < 1.0 ? mix( PAST( 0.0 ), 1.0, edge ) : 1.0 );
		#else
		return 1.0;
		#endif
	}
	float getShadow(`);

export const hemi = new THREE.HemisphereLight(0xffffff, 0x556633, 0.6);
export const ambient = new THREE.AmbientLight(0xffffff, 0.15);
export const sun = new THREE.DirectionalLight(0xffffff, 1.2);

export function buildLights() {
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 320 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(hemi, ambient, sun, sun.target);
}

const nearCam = sun.shadow.camera, farCam = new THREE.OrthographicCamera(-FAR, FAR, FAR, -FAR, 1, 1 + DEEP), farAt = new THREE.Vector3(), farM = new THREE.Matrix4(), farP = new THREE.Matrix4(), farV = new THREE.Matrix4();
const HALF = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), NEAR_VIEW = new THREE.Vector4(0, 0, 1, 1), FAR_VIEW = new THREE.Vector4(1, 0, 0.5, 0.5), size = new THREE.Vector2(1, 1), NEAR_PART = new THREE.Vector4();
let renderer = null, parts = 0, farOn = false; // (size: how many times the first map's width and height the picture is)
/** What the picture holds beside the sun's own map: 0 nothing, 1 the clouds' shade (High), 2 that and the far map (Ultra). */
export function setShadowParts(n, r) {
  renderer = r; n = !r.capabilities.isWebGL2 ? 0 : r.capabilities.maxTextureSize < 8192 ? Math.min(n, 1) : n;
  if (n === parts) return;
  parts = n; farOn = farShade.on = n > 1; farU.farLook.value.z = farOn ? 1 : 0;
  if (!farOn) farCasters.forEach((m) => { m.castShadow = !!m.userData.castsNear; });
  dropMap(); // (another size)
}
/** Once a frame, when the camera has its final place: where the far map and the clouds' shade lie as seen from it (`day` 0..1). */
export function aimShadows(day) { aimFar(); if (parts) wantCloudShade(lz, day); aimTreeShade(renderer, lz, parts === 1); }
function aimFar() { if (farOn) farV.multiplyMatrices(farM, camera.matrixWorld).toArray(farU.farLight.value); }
/** The picture thrown away: it is made anew, at the size now asked, when next drawn. */
function dropMap() {
  if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  const n = sun.shadow.mapSize.x; size.x = farOn ? 1.5 : parts ? 1 + SIZE / n : 1; farU.farLook.value.x = 1 / size.x; placeCloudShade(n, farOn ? n / 2 : 0);
}
/** Does it cast in the far map? A thing that has not said so itself does if it is big. */
function castsFar(o) {
  if (o.userData.castsFar !== undefined) return o.userData.castsFar;
  const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
  return g.boundingSphere.radius * 2 * o.matrixWorld.getMaxScaleOnAxis() > BIG;
}
{
  const sh = sun.shadow, own = sh.updateMatrices, small = []; // (small: what casts in the first map only, set aside while the far one is drawn)
  sh.getFrameExtents = () => { // (asked before three makes the picture)
    if (!sh.map && floatShadows) sh.map = new THREE.WebGLRenderTarget(sh.mapSize.x * size.x, sh.mapSize.y, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RedFormat, type: THREE.FloatType });
    return size;
  };
  sh.getViewportCount = () => (farOn ? 2 : 1);
  sh.getViewport = (i) => (farOn && i === 0 ? FAR_VIEW : NEAR_VIEW); // (the far one first)
  sh.updateMatrices = (light, i) => {
    const far = farOn && i === 0;
    if (farOn) farCasters.forEach((m) => { m.castShadow = !!(far ? m.userData.castsFar : m.userData.castsNear); });
    if (!far) {
      small.forEach((o) => { o.castShadow = true; }); small.length = 0;
      if (parts) { drawCloudShade(renderer); if (!farOn) drawTreeShade(renderer); renderer.state.viewport(NEAR_PART.set(0, 0, sh.mapSize.x, sh.mapSize.y)); }
      sh.camera = nearCam; own.call(sh, light); return;
    }
    scene.traverseVisible((o) => { if (o.castShadow && o.isMesh && !castsFar(o)) { o.castShadow = false; small.push(o); } });
    sh.camera = farCam; farCam.position.copy(farAt).addScaledVector(lz, DEEP / 2); farCam.lookAt(farAt); farCam.updateMatrixWorld();
    farP.multiplyMatrices(farCam.projectionMatrix, farCam.matrixWorldInverse); sh._frustum.setFromProjectionMatrix(farP);
    farM.multiplyMatrices(HALF, farP); aimFar();
  };
}

/** Change the shadow map resolution (quality settings). */
export function setShadowSize(size) {
  if (sun.shadow.mapSize.x === size) return;
  sun.shadow.mapSize.set(size, size); dropMap();
}

// The shadow square follows you. Moved freely, its texel grid slides across the ground and every
// shadow edge crawls as you walk; snapping its centre to whole texels (in the light's own
// right/up axes, the same ones three's lookAt gives the shadow camera) keeps the edges still.
const lx = new THREE.Vector3(), ly = new THREE.Vector3(), lz = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), c = new THREE.Vector3();
/** A place moved to the nearest texel of a map whose texels are `texel` metres wide. */
function snap(p, texel) {
  const sx = Math.round(p.dot(lx) / texel) * texel, sy = Math.round(p.dot(ly) / texel) * texel, sz = p.dot(lz);
  p.copy(lx).multiplyScalar(sx).addScaledVector(ly, sy).addScaledVector(lz, sz);
}
/** Put the sun (or moon) light `dist` away along `lightDir`, aimed at `center`, snapped to the shadow map's texels. */
export function placeSun(center, lightDir, dist = 140) {
  c.copy(center);
  lz.copy(lightDir).normalize();
  lx.crossVectors(UP, lz);
  if (lx.lengthSq() > 1e-6) {
    lx.normalize();
    ly.crossVectors(lz, lx);
    snap(c, (nearCam.right - nearCam.left) / sun.shadow.mapSize.x);
    if (farOn) {
      const e = camera.matrixWorld.elements, flat = Math.hypot(e[8], e[10]) || 1, up = Math.max(lz.y, 0.12), side = Math.hypot(lz.x, lz.z), reach = Math.min(90, 18 * side / up); // (reach: how far a tall tree's shadow falls on level ground)
      farAt.copy(center); farAt.x -= (e[8] / flat) * FAR * 0.5; farAt.z -= (e[10] / flat) * FAR * 0.5; snap(farAt, (FAR * 4) / sun.shadow.mapSize.x); // (half as fine as the first map)
      farU.farLook.value.y = Math.min(140, 24 / up + 12); farU.farLook.value.w = Math.max(0, BAND[0] - reach) ** 2;
      farShade.x = -lz.x / (side || 1) * reach / 2; farShade.z = -lz.z / (side || 1) * reach / 2; farShade.r = reach / 2; farShade.from2 = Math.max(0, 42 - 2 * reach - 6) ** 2;
      farShade.toSun.x = lz.x / (side || 1); farShade.toSun.y = lz.z / (side || 1);
    }
  }
  sun.target.position.copy(c);
  sun.position.copy(c).addScaledVector(lz, dist);
}
