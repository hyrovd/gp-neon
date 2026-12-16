import { TRACK_LAYOUTS } from '../track/TrackLayouts.js';
import { TIMES, WEATHER } from '../world/Environment.js';
import { formatTime } from '../utils/format.js';
import { trackSvg } from './trackSvg.js';

const BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const DIFF = { easy: 'Leicht', normal: 'Normal', hard: 'Schwer', pro: 'Profi' };

// Rennen / Zeitfahren vorbereiten: Strecke, Tageszeit, Wetter, Runden, Gegner-Stärke
export class RaceSetupView {
  constructor(game, mode) {
    this.game = game;
    this.mode = mode;
    this.sel = { track: 'neonRing', time: 'auto', weather: 'auto' };
  }

  render() {
    const g = this.game, rs = g.settings.data.race, sel = this.sel;
    const best = g.save.bestLaps;
    const cards = Object.entries(TRACK_LAYOUTS).map(([id, t], i) => `
      <button class="trk ${id === sel.track ? 'on' : ''}" data-track="${id}" style="--i:${i}">
        ${trackSvg(id)}
        <b>${t.name}</b>
        <small>${TIMES[t.theme?.time || 'day'].name} · ${WEATHER[t.theme?.weather || 'clear'].name}${best[id] ? ` · Beste ${formatTime(best[id])}` : ''}</small>
      </button>`).join('');
    const seg = (key, opts) => `<div class="seg">${Object.entries(opts).map(([v, n]) => `<button class="${sel[key] === v ? 'on' : ''}" data-set="${key}" data-val="${v}">${n}</button>`).join('')}</div>`;
    const segS = (path, opts, cur) => `<div class="seg">${Object.entries(opts).map(([v, n]) => `<button class="${String(cur) === v ? 'on' : ''}" data-setting="${path}" data-val="${v}">${n}</button>`).join('')}</div>`;
    const title = this.mode === 'timetrial' ? 'Zeitfahren' : 'Rennen';
    return `
      <div class="m-back"><button class="icon-btn" data-go="main" aria-label="Zurück">${BACK}</button><h2>${title}</h2></div>
      <div class="setup">
        <div class="trk-grid">${cards}</div>
        <div class="setup-opts panel">
          <div class="opt"><div class="label">Tageszeit</div>${seg('time', { auto: 'Strecke', day: 'Tag', sunset: 'Abend', night: 'Nacht' })}</div>
          <div class="opt"><div class="label">Wetter</div>${seg('weather', { auto: 'Strecke', clear: 'Sonne', cloudy: 'Wolken', rain: 'Regen' })}</div>
          <div class="opt"><div class="label">Runden</div>${segS('race.laps', { 1: '1', 3: '3', 5: '5', 10: '10' }, rs.laps)}</div>
          ${this.mode === 'race' ? `<div class="opt"><div class="label">Gegner</div>${segS('race.difficulty', DIFF, rs.difficulty)}</div>` : '<div class="opt muted">Im Zeitfahren fährst du gegen dein Geister-Auto (deine Bestzeit).</div>'}
          <button class="btn go-btn" data-startrace>Los geht's</button>
        </div>
      </div>`;
  }

  click(b, menu) {
    const d = b.dataset;
    if (d.track) { this.sel.track = d.track; return menu.render(); }
    if (d.set) { this.sel[d.set] = d.val; return menu.render(); }
    if (d.setting) {
      const v = d.setting === 'race.laps' ? +d.val : d.val;
      this.game.settings.set(d.setting, v);
      return menu.render();
    }
    if ('startrace' in d) {
      const t = TRACK_LAYOUTS[this.sel.track].theme || {};
      this.game.startFromMenu(this.mode, {
        track: this.sel.track,
        time: this.sel.time === 'auto' ? t.time : this.sel.time,
        weather: this.sel.weather === 'auto' ? t.weather : this.sel.weather,
        laps: null, championship: false,
      });
    }
  }
}
