import { QUELLEN } from './quellen.js?v=20261231140354';
import { ownSong } from '../audio/OwnSong.js?v=20261231140354';
import { CONTROLLER_HILFE } from '../core/Controller.js?v=20261231140354';
import { ACTION_NAMES, keyName, DEFAULT_SETTINGS, angepasst, mobil } from '../core/Settings.js?v=20261231140354';

// Einstellungs-Menü mit Reitern. Jede Zeile ist in TABS beschrieben – neue Einstellungen einfach dort ergänzen.
const TABS = [
  { id: 'controls', name: 'Steuerung', rows: [
    { type: 'choice', path: 'lang', label: 'Sprache', options: [['de', 'Deutsch'], ['en', 'English']] },
    { type: 'device', label: 'Modus', hint: 'PC = Tastatur, Handy = Touch-Knöpfe. Jederzeit umschaltbar.' },
    { type: 'range', path: 'touch.sensitivity', label: 'Lenk-Empfindlichkeit', hint: 'Gilt für Tastatur und Touch. Weniger = sanfter und langsamer lenken.', min: 0.1, max: 2, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
    { type: 'pad' },
    { type: 'keys' },
  ] },
  { id: 'touch', name: 'Touch', rows: [
    { type: 'choice', path: 'touch.steering', label: 'Lenken', options: [['buttons', 'Tasten'], ['slider', 'Schieber'], ['tilt', 'Kippen']] },
    { type: 'range', path: 'touch.size', label: 'Knopfgröße', min: 0.7, max: 1.4, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
    { type: 'range', path: 'touch.opacity', label: 'Sichtbarkeit', min: 0.3, max: 1, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
  ] },
  { id: 'camera', name: 'Kamera', rows: [
    { type: 'choice', path: 'camera.mode', label: 'Start-Kamera', options: [[0, 'Verfolger'], [1, 'Weit'], [2, 'T-Cam'], [3, 'Cockpit'], [4, 'TV']] },
    { type: 'range', path: 'camera.distance', label: 'Abstand', min: 0.6, max: 1.6, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
    { type: 'range', path: 'camera.height', label: 'Höhe', min: 0.5, max: 1.8, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
    { type: 'range', path: 'camera.fov', label: 'Sichtfeld', min: -15, max: 20, step: 1, fmt: (v) => `${v > 0 ? '+' : ''}${v}°` },
    { type: 'range', path: 'camera.smooth', label: 'Kamera-Trägheit', min: 0.4, max: 2, step: 0.05, fmt: (v) => (v < 0.8 ? 'weich' : v > 1.3 ? 'direkt' : 'normal') },
    { type: 'toggle', path: 'camera.shake', label: 'Kamera-Wackeln' },
  ] },
  { id: 'audio', name: 'Ton', rows: [
    { type: 'range', path: 'audio.master', label: 'Gesamt', min: 0, max: 1, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
    { type: 'range', path: 'audio.engine', label: 'Motor', min: 0, max: 1, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
    { type: 'range', path: 'audio.effects', label: 'Effekte & Coins', min: 0, max: 1, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
    { type: 'range', path: 'audio.music', label: 'Musik', min: 0, max: 1, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
    { type: 'song', label: 'Eigenes Lied', hint: 'Läuft im Straßenrennen. Bleibt nur auf deinem Gerät.' },
    { type: 'range', path: 'audio.ambience', label: 'Publikum & Wind', min: 0, max: 1, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
    { type: 'test-sound', label: 'Ton testen' },
  ] },
  { id: 'graphics', name: 'Grafik', rows: [
    { type: 'choice', path: 'graphics.quality', label: 'Qualität', hint: 'Stellt alles hier unten passend ein. Danach kannst du Einzelnes ändern.', options: [['low', 'Niedrig'], ['medium', 'Mittel'], ['high', 'Hoch'], ['ultra', 'Ultra']] },
    { type: 'choice', path: 'graphics.bilder', label: 'Bilder pro Sekunde (FPS)', hint: 'Ungefähr, passend zu deinem Bildschirm. Auto läuft am ruhigsten.', options: [['auto', 'Auto'], [30, '30'], [60, '60'], [100, '100'], [144, '144'], [0, 'Max']] },
    { type: 'toggle', path: 'graphics.auto', label: 'Automatisch flüssig (Auflösung anpassen)' },
    { type: 'range', path: 'graphics.aufl', label: 'Auflösung', min: 50, max: 100, step: 10, fmt: (v) => `${v} %` },
    { type: 'choice', path: 'graphics.schatten', label: 'Schatten', options: [['aus', 'Aus'], ['mittel', 'Mittel'], ['hoch', 'Hoch'], ['ultra', 'Ultra']] },
    { type: 'toggle', path: 'graphics.spiegel', label: 'Live-Spiegelung im Autolack', nur: (g) => g.quality === 'ultra' && !mobil() },
    { type: 'toggle', path: 'graphics.crowd', label: 'Zuschauer' },
    { type: 'toggle', path: 'graphics.speedEffects', label: 'Tempo-Effekte' },
    { type: 'toggle', path: 'graphics.fps', label: 'FPS anzeigen' },
    { type: 'toggle', path: 'graphics.ms', label: 'ms anzeigen' },
  ] },
  { id: 'hud', name: 'Anzeige', rows: [
    { type: 'toggle', path: 'hud.radio', label: 'Team-Funk' },
    { type: 'toggle', path: 'hud.minimap', label: 'Streckenkarte' },
    { type: 'toggle', path: 'hud.minimapRotate', label: 'Karte dreht mit' },
    { type: 'toggle', path: 'hud.positionTower', label: 'Positionsliste' },
    { type: 'choice', path: 'hud.units', label: 'Tempo-Einheit', options: [['kmh', 'km/h'], ['mph', 'mph']] },
  ] },
  { id: 'race', name: 'Rennen', rows: [
    { type: 'range', path: 'race.laps', label: 'Runden', min: 1, max: 10, step: 1, fmt: (v) => `${v}` },
    { type: 'range', path: 'race.opponents', label: 'Gegner', min: 0, max: 10, step: 1, fmt: (v) => `${v}` },
    { type: 'choice', path: 'race.difficulty', label: 'KI-Stärke', options: [['easy', 'Leicht'], ['normal', 'Normal'], ['hard', 'Schwer'], ['pro', 'Profi']] },
    { type: 'choice', path: 'race.grid', label: 'Startplatz', options: [['quali', 'Quali'], ['back', 'Hinten'], ['middle', 'Mitte'], ['front', 'Pole'], ['random', 'Zufall']] },
    { type: 'toggle', path: 'race.assistSteer', label: 'Lenkhilfe', hint: 'Lenkt in Kurven ein bisschen mit und verhindert Dreher.' },
    { type: 'toggle', path: 'race.racingLine', label: 'Ideallinie zeigen' },
    { type: 'toggle', path: 'race.flyover', label: 'Kameraflug vor dem Rennen' },
  ] },
  { id: 'quellen', name: 'Mitwirkende', rows: [{ type: 'quellen' }] },
];

export class SettingsMenu {
  constructor(settings, { onClose, onTestSound, onTilt } = {}) {
    this.settings = settings;
    this.onClose = onClose;
    this.onTestSound = onTestSound;
    this.onTilt = onTilt;
    this.root = document.querySelector('#settings');
    this.tab = 'controls';
    this.capture = null;
    ownSong.load();
    this.root.addEventListener('change', async (e) => { if (!('song' in e.target.dataset)) return; this.songMsg = 'Wird geladen …'; const f = e.target.files[0]; this.render(); this.songMsg = await ownSong.set(f); this.render(); this.songMsg = null; });
    this.root.addEventListener('click', (e) => this.#click(e));
    this.root.addEventListener('input', (e) => this.#input(e));
    // Tastenbelegung: nächste Taste abfangen (vor allen anderen Listenern)
    addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (this.capture) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.code !== 'Escape') this.#bind(this.capture.action, this.capture.slot, e.code);
        this.capture = null;
        this.render();
      } else if (e.code === 'Escape') {
        e.stopImmediatePropagation();
        this.close();
      }
    }, true);
  }

  get isOpen() {
    return !this.root.classList.contains('hidden');
  }

  open(tab) {
    if (tab) this.tab = tab;
    this.root.classList.remove('hidden');
    this.render();
  }

  close() {
    this.capture = null;
    this.root.classList.add('hidden');
    this.onClose?.();
  }

  #bind(action, slot, code) {
    const c = this.settings.data.controls;
    // Taste von anderen Aktionen entfernen, damit nichts doppelt belegt ist
    for (const a of Object.keys(c)) c[a] = c[a].filter((k) => k !== code);
    const list = c[action];
    list[slot] = code;
    c[action] = list.filter(Boolean);
    this.settings.set('controls', c);
  }

  render() {
    const tabs = TABS.map((t) => `<button class="tab ${t.id === this.tab ? 'on' : ''}" data-tab="${t.id}">${t.name}</button>`).join('');
    const tab = TABS.find((t) => t.id === this.tab);
    const rows = tab.rows.map((r) => this.#row(r)).join('');
    this.root.innerHTML = `
      <div class="settings-card panel">
        <div class="settings-head">
          <h2 class="neon-title">Einstellungen</h2>
          <button class="icon-btn" data-close aria-label="Schließen"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg></button>
        </div>
        <div class="settings-body">
          <nav class="tabs">${tabs}</nav>
          <div class="rows">${rows}
            <div class="row foot"><button class="btn ghost small" data-reset="${tab.id}">Standard wiederherstellen</button></div>
          </div>
        </div>
      </div>`;
  }

  #row(r) {
    const s = this.settings;
    if (r.type === 'pad') return `<div class="row pad-hilfe"><span class="row-label">🎮 Controller<small>Einfach anstecken oder per Bluetooth verbinden und eine Taste drücken.</small>${CONTROLLER_HILFE.map(([a, b]) => `<small><b>${a}</b>: <span>${b}</span></small>`).join('')}</span></div>`;
    if (r.type === 'keys') {
      const c = s.data.controls;
      return Object.keys(ACTION_NAMES).filter((a) => c[a]).map((a) => {
        const slots = [0, 1].map((i) => {
          const cap = this.capture && this.capture.action === a && this.capture.slot === i;
          const k = c[a][i];
          return `<button class="keybind ${cap ? 'capturing' : ''} ${k ? '' : 'empty'}" data-bind="${a}" data-slot="${i}">${cap ? 'Taste drücken…' : k ? keyName(k) : '+'}</button>`;
        }).join('');
        return `<div class="row"><span class="row-label">${ACTION_NAMES[a]}</span><span class="row-ctl keys">${slots}</span></div>`;
      }).join('');
    }
    if (r.type === 'device') {
      const v = s.data.device;
      const opt = [['auto', 'Automatisch'], ['pc', 'PC'], ['touch', 'Handy / Tablet']];
      return `<div class="row"><span class="row-label">${r.label}<small>${r.hint}</small></span><span class="row-ctl seg">${opt.map(([k, n]) => `<button class="${v === k ? 'on' : ''}" data-set="device" data-val="${k}">${n}</button>`).join('')}</span></div>`;
    }
    if (r.type === 'quellen') {
      const art = (k, t) => `<h4>${t}</h4>${QUELLEN.filter((q) => q[0] === k).map((q) => `<p><a href="${q[3]}" target="_blank" rel="noopener" data-orig>${q[1]}</a> <span data-orig>${q[2]}</span></p>`).join('')}`;
      return `<div class="quellen"><p>Danke an alle, deren Modelle und Fotos im Spiel sind. Für das Spiel wurden sie verkleinert und angepasst.</p>${art('auto', 'Autos (CC BY 4.0)')}${art('haus', 'Häuser (CC BY 4.0)')}<h4>Menschen (MIT)</h4><p><a href="https://github.com/microsoft/Microsoft-Rocketbox" target="_blank" rel="noopener">Microsoft Rocketbox Avatar Library</a> <span>© Microsoft Corporation</span></p><h4>Foto-Texturen (CC0)</h4><p><a href="https://polyhaven.com" target="_blank" rel="noopener">Poly Haven</a></p><p><a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> · <a href="assets/models/leute/LICENSE.txt" target="_blank" rel="noopener">MIT</a></p></div>`;
    }
    if (r.type === 'song') {
      const n = document.createElement('i'); n.textContent = ownSong.name || '';
      return `<div class="row"><span class="row-label">${r.label}<small class="song-hint">${this.songMsg || (ownSong.name ? `🎵 ${n.innerHTML}` : r.hint)}</small></span><span class="row-ctl song-ctl"><label class="btn cyan small">${ownSong.name ? 'Ändern' : 'Datei wählen'}<input type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg" data-song hidden></label>${ownSong.name ? '<button class="btn ghost small" data-songdel>Löschen</button>' : ''}</span></div>`;
    }
    if (r.type === 'test-sound') {
      return `<div class="row"><span class="row-label">${r.label}</span><span class="row-ctl"><button class="btn cyan small" data-test-sound>Abspielen</button></span></div>`;
    }
    if (r.nur && !r.nur(s.data.graphics)) return '';
    const v = s.get(r.path), eigen = r.path === 'graphics.quality' && angepasst(s.data.graphics) ? '<small class="eigen">Angepasst</small>' : '';
    if (r.type === 'toggle') {
      return `<div class="row"><span class="row-label">${r.label}${r.hint ? `<small>${r.hint}</small>` : ''}</span><span class="row-ctl"><button class="switch ${v ? 'on' : ''}" data-toggle="${r.path}" role="switch" aria-checked="${v}"><i></i></button></span></div>`;
    }
    if (r.type === 'choice') {
      return `<div class="row"><span class="row-label">${r.label}${eigen}${r.hint ? `<small>${r.hint}</small>` : ''}</span><span class="row-ctl seg">${r.options.map(([k, n]) => `<button class="${v === k ? 'on' : ''}" data-set="${r.path}" data-val="${k}" data-num="${typeof k === 'number'}">${n}</button>`).join('')}</span></div>`;
    }
    if (r.type === 'range') {
      const pct = ((v - r.min) / (r.max - r.min)) * 100;
      return `<div class="row"><span class="row-label">${r.label}${r.hint ? `<small>${r.hint}</small>` : ''}</span><span class="row-ctl range"><input type="range" min="${r.min}" max="${r.max}" step="${r.step}" value="${v}" data-range="${r.path}" style="--p:${pct}%"><output>${r.fmt(v)}</output></span></div>`;
    }
    return '';
  }

  #click(e) {
    const t = e.target.closest('button');
    if (!t) {
      if (e.target === this.root) this.close();
      return;
    }
    const d = t.dataset;
    if ('close' in d) return this.close();
    if ('songdel' in d) { ownSong.remove(); return this.render(); }
    if (d.tab) { this.tab = d.tab; this.capture = null; return this.render(); }
    if (d.bind) { this.capture = { action: d.bind, slot: +d.slot }; return this.render(); }
    if (d.toggle) { this.settings.set(d.toggle, !this.settings.get(d.toggle)); return this.render(); }
    if (d.set) {
      const val = d.num === 'true' ? +d.val : d.val;
      this.settings.set(d.set, val);
      if (d.set === 'touch.steering' && val === 'tilt') this.onTilt?.();
      return this.render();
    }
    if ('testSound' in d) return this.onTestSound?.();
    if (d.reset) {
      if (d.reset === 'controls') {
        this.settings.data.controls = structuredClone(DEFAULT_SETTINGS.controls);
        this.settings.set('device', 'auto');
      } else this.settings.reset(d.reset);
      return this.render();
    }
  }

  #input(e) {
    const el = e.target;
    if (!el.dataset.range) return;
    const tab = TABS.find((t) => t.id === this.tab);
    const r = tab.rows.find((x) => x.path === el.dataset.range);
    const v = +el.value;
    this.settings.set(r.path, v);
    el.style.setProperty('--p', `${((v - r.min) / (r.max - r.min)) * 100}%`);
    el.nextElementSibling.textContent = r.fmt(v);
  }
}
