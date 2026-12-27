// Settings, a page of the menu (ui/menu.js): sound and music, volumes per kind of sound, mouse sensitivity, graphics quality
// and a frame-rate readout. (What the needs and the asteroid have to be set hangs itself into #playOptions.)
import { audio, setSoundEnabled, setVolume, onSoundChange } from '../systems/audio.js';
import { camState } from '../systems/input.js';
import { quality, setQuality, setOption, onQualityChange, OPTIONS, PRESETS } from '../systems/quality.js';
import { store, saveSoon, onSave } from '../systems/save.js';

const $ = (id) => document.getElementById(id);

export function initSettings() {
  const s = store.settings;
  Object.entries(s.volumes || {}).forEach(([k, v]) => setVolume(k, v));
  camState.sensitivity = s.sensitivity || 1;

  // Sound button: the first press creates the audio context
  const soundBtn = $('sound'), soundLabel = $('soundLabel');
  const syncSound = (on) => { soundBtn.setAttribute('aria-pressed', String(on)); soundLabel.textContent = 'Sound'; }; // (the switch beside it says whether it is on)
  soundBtn.addEventListener('click', () => {
    if (!setSoundEnabled(!audio.enabled)) soundLabel.textContent = 'Sound: this browser gives none';
  });
  onSoundChange((on) => { syncSound(on); store.sound = on; saveSoon(); });

  // Sound was on last time: switch it back on with the first click or key press anywhere.
  // A click on the Sound or Music button itself is left to that button, so it isn't toggled twice.
  if (store.sound) {
    const resume = (e) => {
      if (e.target && e.target.closest && e.target.closest('#sound, #musicBtn')) return;
      window.removeEventListener('pointerdown', resume, true);
      window.removeEventListener('keydown', resume, true);
      if (!audio.enabled) setSoundEnabled(true);
    };
    window.addEventListener('pointerdown', resume, true);
    window.addEventListener('keydown', resume, true);
  }

  document.querySelectorAll('input[data-volume]').forEach((input) => {
    const name = input.dataset.volume;
    input.value = String(Math.round(audio.volumes[name] * 100));
    input.addEventListener('input', () => { setVolume(name, +input.value / 100); saveSoon(); });
  });
  onSave((st) => { st.settings.volumes = Object.assign({}, audio.volumes); });

  const sens = $('sensitivity');
  sens.value = String(camState.sensitivity);
  sens.addEventListener('input', () => { camState.sensitivity = +sens.value; s.sensitivity = camState.sensitivity; saveSoon(); });

  // a preset list, and one control per option; changing an option makes the preset "Custom"
  const qual = $('quality'), box = $('gfxOptions'), selects = {};
  Object.entries(OPTIONS).forEach(([key, opt]) => {
    const label = document.createElement('label'), sel = document.createElement('select');
    label.textContent = opt.label + ' ';
    Object.entries(opt.choices).forEach(([v, [name]]) => sel.add(new Option(name, v)));
    sel.addEventListener('change', () => { s.gfx = setOption(key, sel.value); s.quality = 'custom'; sync(); saveSoon(); });
    label.appendChild(sel); box.appendChild(label);
    selects[key] = sel;
  });
  const sync = () => {
    qual.value = quality.setting;
    Object.entries(selects).forEach(([key, sel]) => { sel.value = quality.choice[key]; });
  };
  qual.addEventListener('change', () => { setQuality(qual.value, s.gfx || quality.choice); s.quality = qual.value; if (qual.value === 'custom') s.gfx = Object.assign({}, quality.choice); sync(); saveSoon(); });
  sync(); onQualityChange(sync); // (and again when the choice of the last visit is read, which is later: systems/quality.js)
  const qualNow = $('qualityNow');
  setInterval(() => {
    if (quality.setting === 'auto') sync(); // auto may have moved the options
    qualNow.textContent = `${PRESETS[quality.level] ? PRESETS[quality.level].label : 'Custom'} · ${quality.fps} fps`;
  }, 1000);
}
