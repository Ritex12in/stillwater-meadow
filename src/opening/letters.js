// The letters that the opening's picture draws on the globe and its ring, made by the page (which has the fonts) as
// pictures for the scene (opening/scene.js: { numbers }, { names }).
import { GOODS } from '../core/goods.js';
import { NAMED } from './stage.js';

/** 10 to 80 in one row, white, to be coloured by the ring. */
export function numbersPicture(face) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1024; c.height = 64; g.font = `italic 500 47px ${face}`; g.textAlign = 'center'; g.fillStyle = '#fff'; for (let n = 1; n <= 8; n++) g.fillText(String(n * 10), (n - 0.5) * 128, 48);
  return createImageBitmap(c, { premultiplyAlpha: 'none' });
}
/** What the lands hold, one name under another, each on a small dark plate: over desert and cloud pale letters alone could not be read. */
export function namesPicture(face) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), H = 96, R = 36; c.width = 512; c.height = H * NAMED.length; g.font = `700 54px ${face}`; g.textBaseline = 'middle';
  NAMED.forEach((k, i) => {
    const y = (i + 0.5) * H, w = g.measureText(GOODS[k]).width + 56; g.fillStyle = 'rgba(7, 10, 19, 0.74)'; g.beginPath(); g.arc(4 + R, y, R, Math.PI / 2, Math.PI * 1.5); g.arc(4 + w - R, y, R, -Math.PI / 2, Math.PI / 2); g.closePath(); g.fill();
    g.fillStyle = '#fff3da'; g.fillText(GOODS[k], 32, y + 3);
  });
  return createImageBitmap(c, { premultiplyAlpha: 'premultiply' });
}
