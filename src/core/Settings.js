import { CONTROLS } from '../config.js?v=20270101133318';

// Alle Einstellungen des Spielers. Werden im Browser gespeichert.
// settings.get('camera.distance'), settings.set('camera.distance', 1.2), settings.onChange(fn)
const KEY = 'f1spiel.settings.v1';

export const DEFAULT_SETTINGS = {
  controls: structuredClone(CONTROLS),
  lang: 'de',                           // 'de' | 'en'
  device: 'auto',                       // 'auto' | 'pc' | 'touch'  (Handy-/Tablet-Modus)
  camera: { mode: 0, distance: 1, height: 1, fov: 0, shake: true, smooth: 1 },
  audio: { master: 0.8, engine: 0.8, effects: 0.9, ambience: 0.7, music: 0.6 },
  graphics: { auto: true, quality: 'high', bilder: 'auto', aufl: 100, schatten: 'hoch', spiegel: false, crowd: true, speedEffects: true, fps: false, ms: false },
  hud: { radio: true, minimap: true, minimapRotate: false, units: 'kmh', positionTower: true },
  race: { laps: 3, difficulty: 'normal', grid: 'middle', opponents: 10, assistBrake: false, assistSteer: true, racingLine: true, flyover: true },
  touch: { steering: 'buttons', sensitivity: 1, size: 1, opacity: 0.85 },
};

// Handy oder iPad (Finger ist die Haupteingabe): weniger Grafikleistung, dafür sehr viele Bildpunkte
export const mobil = () => typeof matchMedia !== 'undefined' && (matchMedia('(pointer: coarse)').matches || IPAD);

// Voreinstellungen: die Qualität stellt alles andere passend um. Danach darf man Einzelnes ändern.
export const VOREINSTELLUNG = {
  low: { aufl: 100, schatten: 'aus', spiegel: false, crowd: true, speedEffects: true },
  medium: { aufl: 100, schatten: 'mittel', spiegel: false, crowd: true, speedEffects: true },
  high: { aufl: 100, schatten: 'hoch', spiegel: false, crowd: true, speedEffects: true },
  ultra: { aufl: 100, schatten: 'ultra', spiegel: true, crowd: true, speedEffects: true },
};
export const angepasst = (g) => Object.entries(VOREINSTELLUNG[g.quality] || {}).some(([k, v]) => g[k] !== v);

// iPad, auch mit angesteckter Tastatur oder Maus (meldet sich dann wie ein Mac)
const IPAD = /iPad/.test(navigator.userAgent) || /Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1;
function guessQuality() {
  const touch = matchMedia('(pointer: coarse)').matches || IPAD;
  const small = Math.min(screen.width, screen.height) < 600;
  const weak = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  if (touch && small && weak) return 'low';
  if (touch || weak) return 'medium';
  return 'high';
}

function deepMerge(base, over) {
  const out = structuredClone(base);
  for (const k of Object.keys(over || {})) {
    if (over[k] && typeof over[k] === 'object' && !Array.isArray(over[k]) && typeof out[k] === 'object') out[k] = deepMerge(out[k], over[k]);
    else if (k in out) out[k] = over[k];
  }
  return out;
}

export class Settings {
  constructor() {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    } catch {}
    this.data = deepMerge(DEFAULT_SETTINGS, saved);
    // Erster Start: Grafikstufe passend zum Gerät wählen (Handy/Tablet/schwacher PC -> Mittel)
    if (!saved.graphics?.quality) this.data.graphics.quality = guessQuality();
    // Tablets starten auf Mittel: einmal zurückstellen, wer danach selbst Hoch oder Ultra wählt, behält es
    else if ((IPAD || matchMedia('(pointer: coarse)').matches) && !saved.tabletMittel && ['high', 'ultra'].includes(saved.graphics.quality)) { this.data.graphics.quality = 'medium'; Object.assign(this.data.graphics, VOREINSTELLUNG.medium); }
    this.data.tabletMittel = true;
    this.#wache();
    const g = this.data.graphics, V = VOREINSTELLUNG[g.quality]; if (V && !saved.graphics?.schatten) { g.schatten = saved.graphics?.shadows === false ? 'aus' : V.schatten; g.spiegel = V.spiegel; }   // Einstellungen von früher übernehmen
    this.listeners = [];
  }

  get(path) {
    return path.split('.').reduce((o, k) => o?.[k], this.data);
  }

  set(path, value) {
    const keys = path.split('.');
    const last = keys.pop();
    const obj = keys.reduce((o, k) => o[k], this.data);
    obj[last] = value;
    if (path === 'graphics.quality') Object.assign(this.data.graphics, VOREINSTELLUNG[value]);
    this.save();
    this.listeners.forEach((fn) => fn(path, value));
  }

  reset(section) {
    if (section) this.data[section] = structuredClone(DEFAULT_SETTINGS[section]);
    else this.data = structuredClone(DEFAULT_SETTINGS);
    if (!section || section === 'graphics') { const g = this.data.graphics; g.quality = guessQuality(); Object.assign(g, VOREINSTELLUNG[g.quality]); }   // passend zum Gerät, nicht immer "Hoch"
    this.save();
    this.listeners.forEach((fn) => fn(section || '*', null));
  }

  // Handy und iPad: Hat der Browser das Spiel beim letzten Mal einfach zugemacht (Speicher voll), geht es eine Grafikstufe tiefer weiter.
  // Merker steht nur, solange das Spiel sichtbar ist; normales Schließen, Wechseln und Neuladen löschen ihn.
  #wache() {
    if (!mobil()) return; const K = 'apex.offen', R = 'apex.runter';
    try {
      const tiefer = { ultra: 'medium', high: 'medium', medium: 'low' }[this.data.graphics.quality];
      if ((localStorage.getItem(K) || localStorage.getItem(R)) && tiefer) { this.data.graphics.quality = tiefer; Object.assign(this.data.graphics, VOREINSTELLUNG[tiefer]); this.abgestuerzt = tiefer; this.save(); }
      localStorage.removeItem(R);
      const an = () => { try { if (document.hidden) localStorage.removeItem(K); else localStorage.setItem(K, '1'); } catch {} }; an();
      document.addEventListener('visibilitychange', an); addEventListener('pagehide', () => { try { localStorage.removeItem(K); } catch {} }); addEventListener('pageshow', an);
    } catch {}
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {}
  }

  onChange(fn) {
    this.listeners.push(fn);
  }

  // Ist gerade der Touch-/Handy-Modus aktiv?
  get touchMode() {
    if (this.data.device === 'touch') return true;
    if (this.data.device === 'pc') return false;
    return matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1;
  }
}

// Anzeigenamen für die Tastenbelegung
export const ACTION_NAMES = {
  throttle: 'Gas', brake: 'Bremse', left: 'Links', right: 'Rechts', drs: 'DRS', boost: 'ERS-Boost',
  reset: 'Zurück auf Strecke', camera: 'Kamera wechseln', pause: 'Pause', mute: 'Ton an/aus',
  photo: 'Fotomodus', map: 'Karte an/aus', line: 'Ideallinie an/aus', enter: 'Benutzen / Einsteigen', horn: 'Hupe',
};

export function keyName(code) {
  const map = {
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Leertaste', Escape: 'Esc',
    ShiftLeft: 'Shift L', ShiftRight: 'Shift R', ControlLeft: 'Strg L', ControlRight: 'Strg R', AltLeft: 'Alt L',
    AltRight: 'Alt R', Enter: 'Enter', Tab: 'Tab', Backspace: '⌫', MetaLeft: 'Cmd L', MetaRight: 'Cmd R',
  };
  if (map[code]) return map[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return code;
}
