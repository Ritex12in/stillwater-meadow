// How much is left out of the picture right before the lens. The values are set each frame with the camera (systems/camera.js, by core/materials.js openLeaves and openThings); they lie here by themselves
// because the figures' shader reads them too, and that is also put together beside the page (core/beside.worker.js), where nothing of the page may be asked for.
import { Vector4 } from 'three';

/** How far before the lens the picture is open: for leaves, for a trunk, for what is built, and for a figure (m; 0: not at all). */
export const lensU = { value: new Vector4(2, 2, 0, 0) };
/** A fine even grain by the dot of the picture, 0..1: what fades goes dot by dot. */
export const GRAIN = 'fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))';
/** A figure all but in the lens is let go of: a head there was half the picture. For the main() of a standard material's fragment shader, with uLens. */
export const FIGURE_GLSL = `
      if (uLens.w > 0.0 && !isOrthographic) { float gone = smoothstep(uLens.w, uLens.w * 0.68, length(vViewPosition)); if (gone > 0.002 && ${GRAIN} < gone) discard; }`;
