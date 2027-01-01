import { FOLLOWER } from '../flags.js?v=20270101230446';
import { TRACK_LAYOUTS } from '../track/TrackLayouts.js?v=20270101230446';
import { TIMES, WEATHER } from '../world/Environment.js?v=20270101230446';
import { formatTime } from '../utils/format.js?v=20270101230446';
import { trackSvg } from './trackSvg.js?v=20270101230446';
import { COMPOUNDS, lapMultiplier } from '../config.js?v=20270101230446';

// Erklärung zum Flügel-Setup (wie beim echten Renningenieur)
function wingHint(w, rec, auto) {
  const txt = { '-2': 'Kaum Abtrieb: sehr schnell auf Geraden, rutschig in Kurven.', '-1': 'Wenig Abtrieb: schnell auf Geraden.', 0: 'Ausgewogen.', 1: 'Mehr Abtrieb: mehr Grip in Kurven, etwas langsamer auf Geraden.', 2: 'Maximaler Abtrieb: klebt in Kurven, aber langsam auf Geraden.' }[w];
  const r = { '-2': 'Min', '-1': 'Wenig', 0: 'Mittel', 1: 'Viel', 2: 'Max' }[rec];
  return auto ? `${txt} (Empfehlung für diese Strecke: ${r})` : w === rec ? `${txt} Passt perfekt zu dieser Strecke.` : `${txt} Empfehlung hier: ${r}.`;
}

// ungefähre Streckenlänge aus den Kontrollpunkten (Kurve ist etwas länger als die Verbindungslinien)
function layoutLength(t) {
  const p = t.points;
  let L = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  return L * 1.03;
}

const BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const DIFF = { easy: 'Leicht', normal: 'Normal', hard: 'Schwer', pro: 'Profi' };

// Rennen / Zeitfahren vorbereiten: Strecke, Tageszeit, Wetter, Runden, Gegner-Stärke
export class RaceSetupView {
  constructor(game, mode) {
    this.game = game;
    this.mode = mode;
    this.sel = { track: game.save.f1?.track || 'neonRing', time: 'auto', weather: 'auto', tyre: 'medium', wing: 'auto', medalGhost: '0' };
  }

  render() {
    const g = this.game, rs = g.settings.data.race, sel = this.sel;
    const best = g.save.bestLaps;
    const SCENE = { park: 'Park', coast: 'Küste', desert: 'Wüste', mountain: 'Berge', city: 'Stadt', harbor: 'Hafen', polar: 'Winter', follower: 'Follower City' };
    if (!TRACK_LAYOUTS[this.sel.track] || (!FOLLOWER && this.sel.track === 'followerCity')) this.sel.track = 'neonRing';
    const cards = Object.entries(TRACK_LAYOUTS).filter(([id]) => FOLLOWER || id !== 'followerCity').map(([id, t], i) => {
      const th = t.theme || {};
      const tags = [t.custom && 'Eigene', SCENE[th.scenery], t.tunnel && 'Tunnel', th.snow && 'Schnee', th.time === 'night' && 'Nacht'].filter(Boolean);
      return `
      <button class="trk ${id === sel.track ? 'on' : ''}" data-track="${id}" style="--i:${i}">
        ${id === 'followerCity' && !best[id] ? '<em class="trk-new">NEU</em>' : ''}
        ${trackSvg(id)}
        <b>${t.name}</b>
        <span class="trk-tags">${tags.map((x) => `<i>${x}</i>`).join('')}<i class="len">${(layoutLength(t) / 1000).toFixed(1).replace('.', ',')} km</i></span>
        <small>${TIMES[th.time || 'day'].name} · ${WEATHER[th.weather || 'clear'].name}${best[id] ? ` · <span class="trk-best">Beste ${formatTime(best[id])}</span>` : ''}</small>
        ${this.mode === 'timetrial' && t.medals ? `<span class="trk-medals">${[2, 1, 0].map((k) => `<i class="md md${3 - k} ${(g.save.medals?.[id] || 0) >= 3 - k ? 'got' : ''}" title="${['Gold', 'Silber', 'Bronze'][k]}: ${formatTime(t.medals[k])}"></i>`).join('')}</span>` : ''}
      </button>`;
    }).join('');
    const seg = (key, opts) => `<div class="seg">${Object.entries(opts).map(([v, n]) => `<button class="${sel[key] === v ? 'on' : ''}" data-set="${key}" data-val="${v}">${n}</button>`).join('')}</div>`;
    const segS = (path, opts, cur) => `<div class="seg">${Object.entries(opts).map(([v, n]) => `<button class="${String(cur) === v ? 'on' : ''}" data-setting="${path}" data-val="${v}">${n}</button>`).join('')}</div>`;
    const title = { timetrial: 'Zeitfahren', knockout: 'Knockout', drift: 'Drift-Challenge' }[this.mode] || 'Rennen';
    return `
      <div class="m-back"><button class="icon-btn" data-go="play" aria-label="Zurück">${BACK}</button><h2>${title}</h2></div>
      <div class="setup">
        <div class="trk-grid">${cards}</div>
        <div class="setup-opts panel">
          <div class="opt"><div class="label">Tageszeit</div>${seg('time', { auto: 'Strecke', day: 'Tag', sunset: 'Abend', night: 'Nacht' })}</div>
          <div class="opt"><div class="label">Wetter</div>${seg('weather', { auto: 'Strecke', clear: 'Sonne', cloudy: 'Wolken', rain: 'Regen', changing: 'Wechsel' })}</div>
          <div class="opt"><div class="label">Reifen</div><div class="seg tyre-seg">${Object.entries(COMPOUNDS).map(([k, c]) => `<button class="${sel.tyre === k ? 'on' : ''}" data-set="tyre" data-val="${k}" title="${c.name}"><i class="tyre-dot" style="--tc:${c.color}">${c.letter}</i>${k === 'inter' ? 'Regen' : c.name}</button>`).join('')}</div>
            <div class="tyre-hint">${{ soft: 'Am schnellsten, aber nach wenigen Runden abgefahren.', medium: 'Der Allrounder.', hard: 'Etwas langsamer, hält dafür fast ewig.', inter: 'Für nasse Strecken. Im Trockenen rutschig.' }[sel.tyre]}</div></div>
          <div class="opt"><div class="label">Flügel-Setup</div><div class="seg">${[['auto', 'Auto'], ['-2', 'Min'], ['-1', 'Wenig'], ['0', 'Mittel'], ['1', 'Viel'], ['2', 'Max']].map(([v, n]) => `<button class="${String(sel.wing) === v ? 'on' : ''}" data-set="wing" data-val="${v}">${n}</button>`).join('')}</div>
            <div class="tyre-hint">${wingHint(sel.wing === 'auto' ? TRACK_LAYOUTS[sel.track].wing ?? 0 : +sel.wing, TRACK_LAYOUTS[sel.track].wing ?? 0, sel.wing === 'auto')}</div></div>
          ${this.mode === 'drift' ? `<div class="opt ko-info"><b>60 Sekunden – so viele Drift-Punkte wie möglich!</b> Bei Tempo <b>bremsen und voll einlenken</b>, dann <b>Gas geben und gegenlenken</b>. Mauer berühren = Drift-Punkte weg.<br>Rekord hier: <b>${(g.save.driftBest?.[sel.track] || 0).toLocaleString('de-DE')}</b></div>` : this.mode === 'knockout' ? `<div class="opt ko-info"><b>Jede Runde fliegt der Letzte raus.</b> Wer am Ende übrig bleibt, gewinnt. Runden: ${Math.max(2, Math.min(rs.opponents, 10))}</div>
          <div class="opt"><div class="label">Gegner</div>${segS('race.difficulty', DIFF, rs.difficulty)}</div>
          <div class="opt"><div class="label">Fahrerfeld</div>${segS('race.opponents', { 5: '6 Autos', 7: '8 Autos', 10: '11 Autos' }, rs.opponents)}</div>` : `<div class="opt"><div class="label">Runden</div>${segS('race.laps', { 1: '1', 3: '3', 5: '5', 10: '10', 15: '15', 20: '20' }, rs.laps)}
            <div class="tyre-hint lap-bonus">${lapMultiplier(rs.laps) > 1 ? `<b>×${String(lapMultiplier(rs.laps)).replace('.', ',')} Coins</b> im Ziel – Langstrecken-Bonus` : 'Mehr Runden am Stück = mehr Coins im Ziel'}</div></div>`}
          ${this.mode === 'knockout' || this.mode === 'drift' ? '' : this.mode === 'race' ? `<div class="opt"><div class="label">Gegner</div>${segS('race.difficulty', DIFF, rs.difficulty)}</div>
          <div class="opt"><div class="label">Startplatz</div>${segS('race.grid', { quali: 'Qualifying', back: 'Hinten', middle: 'Mitte', front: 'Pole' }, rs.grid)}</div>` : `<div class="opt muted">Im Zeitfahren fährst du gegen dein Geister-Auto (deine Bestzeit) – oder gegen einen Medaillen-Geist.</div>
          ${TRACK_LAYOUTS[sel.track].medals ? `<div class="opt"><div class="label">Medaillen</div><div class="md-list">${[2, 1, 0].map((k) => `<span class="${(g.save.medals?.[sel.track] || 0) >= 3 - k ? 'got' : ''}"><i class="md md${3 - k}"></i>${['Gold', 'Silber', 'Bronze'][k]} <b>${formatTime(TRACK_LAYOUTS[sel.track].medals[k])}</b></span>`).join('')}</div></div>
          <div class="opt"><div class="label">Medaillen-Geist</div>${seg('medalGhost', { 0: 'Aus', 1: 'Bronze', 2: 'Silber', 3: 'Gold' })}</div>` : ''}`}
          ${this.mode === 'drift' ? `<button class="btn ghost tut-btn" data-starttut>🎓 Drift-Tutorial</button>` : ''}
          <button class="btn go-btn" data-startrace>Los geht's</button>
        </div>
      </div>`;
  }

  click(b, menu) {
    const d = b.dataset;
    if (d.track) { this.sel.track = d.track; return menu.render(); }
    if (d.set) { this.sel[d.set] = d.val; return menu.render(); }
    if (d.setting) {
      const v = d.setting === 'race.laps' || d.setting === 'race.opponents' ? +d.val : d.val;
      this.game.settings.set(d.setting, v);
      return menu.render();
    }
    if ('starttut' in d) {
      return this.game.startFromMenu('drift', { track: this.sel.track, time: 'day', weather: 'clear', tyre: this.sel.tyre, wing: 0, tutorial: true });
    }
    if ('startrace' in d) {
      const t = TRACK_LAYOUTS[this.sel.track].theme || {};
      this.game.startFromMenu(this.mode, {
        track: this.sel.track,
        time: this.sel.time === 'auto' ? t.time : this.sel.time,
        weather: this.sel.weather === 'auto' ? t.weather : this.sel.weather,
        laps: null, championship: false, tyre: this.sel.tyre,
        wing: this.sel.wing === 'auto' ? TRACK_LAYOUTS[this.sel.track].wing ?? 0 : +this.sel.wing,
        medalGhost: this.mode === 'timetrial' && TRACK_LAYOUTS[this.sel.track].medals ? +this.sel.medalGhost || 0 : 0,
      });
    }
  }
}
