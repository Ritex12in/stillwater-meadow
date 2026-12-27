// The small dial at the edge of the picture while you ride: speed, height over what is under you, fuel, the wind where it is the wind that carries you, and one line when something is to be known.
import './dial.css';
import { underWay } from '../ui/hud.js';
import { camState } from '../systems/input.js';
import { farOf } from '../systems/ride.js';

let box = null, parts = null, wait = 0, was = null, said = {};
const put = (el, k, v) => { if (said[k] !== v) { said[k] = v; el.textContent = v; } };
function build() {
  box = document.createElement('div'); box.className = 'dial glass'; box.setAttribute('role', 'status'); box.setAttribute('aria-label', 'Speed, height and fuel'); box.hidden = true;
  box.innerHTML = '<div class="wind"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21V4M5.500 10.500 12 3.500l6.500 7" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg><small></small></div><div class="tank"><i></i><small></small></div><div class="high"><b></b><small>metres up</small></div><div class="fast"><b></b><small>km/h</small></div><p class="dial-note" hidden></p>';
  document.body.appendChild(box); parts = Object.fromEntries(['wind', 'tank', 'high', 'fast', 'dial-note'].map((c) => [c, box.querySelector('.' + c)]));
}
/** Show how `s` (systems/ride.js `ride`) stands; `null`: put the dial away. Called every frame, redrawn ten times a second. */
export function dial(s) {
  if (!s) { if (box) box.hidden = true; was = null; return; } if (s.wet || s.air || Math.abs(s.v) > 0.6) underWay(); if (s.kind.nodial) return; // (the wind carries you though you hold no key)
  if (!box) build(); const now = performance.now(), K = s.kind; if (was === K && now - wait < 100) return; wait = now;
  if (was !== K) { was = K; said = {}; box.hidden = false; parts.wind.hidden = !K.wind; parts.tank.hidden = !K.tank; parts.high.hidden = !(K.flies || K.bare); }
  put(parts.fast.querySelector('b'), 'v', String(Math.round(Math.abs(s.v) * 3.6)));
  if (K.flies || K.bare) put(parts.high.querySelector('b'), 'h', String(Math.max(0, Math.round(s.alt < 100 ? s.alt : s.alt / 10) * (s.alt < 100 ? 1 : 10))));
  if (K.tank) { const k = Math.max(0, Math.min(1, s.fuel / K.tank)); parts.tank.style.setProperty('--k', k.toFixed(3)); parts.tank.classList.toggle('low', k < 0.18); const f = K.wind || !(s.far > 0) ? '' : farOf(s.far); if (said.f !== f) { said.f = f; parts.tank.querySelector('small').textContent = f ? (parts.tank.clientWidth > 60 ? 'fuel ' : '') + f : K.burnt || 'fuel'; } } // (and how far that still takes you)
  if (K.wind && s.blows) { parts.wind.style.setProperty('--a', (camState.yaw + Math.PI - Math.atan2(s.blows.x, s.blows.z)).toFixed(3) + 'rad'); put(parts.wind.querySelector('small'), 'w', `wind ${Math.round(s.blows.speed * 3.6)}`); parts.wind.classList.toggle('bad', !!s.luff && s.luff > 0.4); }
  const n = s.note || ''; if (said.n !== n) { said.n = n; parts['dial-note'].hidden = !n; parts['dial-note'].textContent = n; }
}
