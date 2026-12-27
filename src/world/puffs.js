// Soft puffs that face you, all of a cloud in one draw: the steam over a hot spring, the smoke of a volcano. As sprites each was a draw of its own: a volcano a kilometre off
// took as many as a third of the wood before it.
import * as THREE from 'three';
import { glowTex } from '../core/materials.js';

/**
 * `most` puffs of one colour, as `mesh`. `put(i, x, y, z, size, thick)`: the i-th, in the frame of what the mesh hangs on: how wide (m), and how much of its thickness (0..1).
 * `done()` after the last one of a frame.
 */
export function softPuffs(most, { color, opacity }) {
  const mat = new THREE.MeshBasicMaterial({ map: glowTex, color, opacity, transparent: true, depthWrite: false });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying float vThick;\n' + sh.vertexShader.replace('#include <project_vertex>', `vThick = instanceMatrix[3].w;
	vec4 mvPosition = modelViewMatrix * vec4( instanceMatrix[3].xyz, 1.0 ); mvPosition.xy += position.xy * instanceMatrix[0].x;
	gl_Position = projectionMatrix * bent( mvPosition );`);
    sh.fragmentShader = 'varying float vThick;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n\tdiffuseColor.a *= vThick;');
  };
  mat.customProgramCacheKey = () => 'soft-puffs';
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, most), m = mesh.instanceMatrix.array;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.userData.mine = true;
  return {
    mesh,
    put(i, x, y, z, size, thick) { const o = i * 16; m[o] = size; m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = thick; }, // (the last number of a matrix is always 1: here it says how thick)
    done() { mesh.instanceMatrix.needsUpdate = true; },
  };
}
