// The letters that the opening's picture draws on the globe and its ring, made by the page (which has the fonts) as
// pictures for the scene (opening/scene.js: { numbers }, { names }).
import { GOODS } from '../core/goods.js';
import { NAMED } from './stage.js';

/** 10 to 80 in one row, white, to be coloured by the ring. */
export function numbersPicture(face) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1024; c.height = 64; g.font = `italic 500 47px ${face}`; g.textAlign = 'center'; g.fillStyle = '#fff'; for (let n = 1; n <= 8; n++) g.fillText(String(n * 10), (n - 0.5) * 128, 48);
  return createImageBitmap(c, { premultiplyAlpha: 'none' });
}
/** What the lands hold, one name under another, with a little shade round the letters so that they stand out from cloud. */
export function namesPicture(face) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), H = 96; c.width = 512; c.height = H * NAMED.length; g.font = `italic 500 58px ${face}`; g.textBaseline = 'middle';
  NAMED.forEach((k, i) => { const y = (i + 0.5) * H; g.shadowColor = 'rgba(5, 7, 14, 0.95)'; g.shadowBlur = 14; g.fillStyle = 'rgba(5, 7, 14, 0.55)'; g.fillText(GOODS[k], 18, y); g.shadowBlur = 5; g.fillStyle = '#fff3da'; g.fillText(GOODS[k], 18, y); });
  return createImageBitmap(c, { premultiplyAlpha: 'premultiply' });
}
