import { icon } from './icons.js?v=20261220012028';
import { CALENDAR, POINTS, CHAMPION_BONUS, newChampionship, standings } from '../progress/Championship.js?v=20261220012028';
import { TRACK_LAYOUTS } from '../track/TrackLayouts.js?v=20261220012028';
import { TIMES, WEATHER } from '../world/Environment.js?v=20261220012028';
import { TEAMS } from '../config.js?v=20261220012028';
import { writeSave } from '../utils/storage.js?v=20261220012028';
import { trackSvg } from './trackSvg.js?v=20261220012028';
import { esc } from './Menu.js?v=20261220012028';

const BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// Meisterschaft: Kalender, Tabelle, nächstes Rennen
export class ChampionshipView {
  constructor(game) {
    this.game = game;
  }

  get ch() {
    const s = this.game.save;
    if (!s.championship) {
      s.championship = newChampionship(1);
      writeSave(s);
    }
    return s.championship;
  }

  teamName(id) {
    if (id === 'player') return this.game.playerCarInfo().name;
    return TEAMS[id]?.name || id;
  }

  teamColor(id) {
    if (id === 'player') return (this.game.playerCarInfo().colors || {}).primary;
    return TEAMS[id]?.colors.primary || '#888';
  }

  render() {
    const ch = this.ch;
    const table = standings(ch);
    const rows = table.length
      ? table.map((r) => `<div class="cs-row ${r.id === 'player' ? 'me' : ''}"><b>${r.position}</b><i style="background:${this.teamColor(r.id)}"></i><span>${esc(this.teamName(r.id))}</span><b class="pts">${r.pts}</b></div>`).join('')
      : '<div class="muted">Noch keine Punkte – fahr das erste Rennen!</div>';
    const cal = CALENDAR.map((r, i) => {
      const t = TRACK_LAYOUTS[r.track];
      const res = ch.results[i]?.find((x) => x.id === 'player');
      const state = i < ch.round ? 'done' : i === ch.round && !ch.done ? 'next' : '';
      return `<div class="cal ${state}">${trackSvg(r.track, 'mini')}<div><b>${i + 1}. ${t.short}</b><small>${TIMES[r.time].name} · ${WEATHER[r.weather].name}</small></div>
        <span class="cal-res">${res ? `P${res.position} · +${res.pts}` : state === 'next' ? 'Als Nächstes' : ''}</span></div>`;
    }).join('');
    const me = table.find((r) => r.id === 'player');
    let action;
    if (ch.done) {
      const pos = me?.position || 99;
      action = `<div class="champ-end">${pos === 1 ? `${icon('trophy')} Du bist Weltmeister!` : `Saison beendet – Platz ${pos}`}</div>
        <button class="btn" data-newseason>Neue Saison starten</button>`;
    } else {
      const r = CALENDAR[ch.round];
      action = `<button class="btn go-btn" data-champrace>Rennen ${ch.round + 1}: ${TRACK_LAYOUTS[r.track].short}</button>
        ${ch.round > 0 ? '<button class="btn ghost small" data-newseason>Neu beginnen</button>' : ''}`;
    }
    return `
      <div class="m-back"><button class="icon-btn" data-go="play" aria-label="Zurück">${BACK}</button><h2>Meisterschaft <small class="season">Saison ${ch.season}</small></h2></div>
      <div class="champ">
        <section class="panel"><h3>Kalender</h3><div class="cal-list">${cal}</div></section>
        <section class="panel"><h3>Fahrerwertung</h3><div class="cs-table">${rows}</div>
          <div class="muted small-note">Punkte: ${POINTS.join(' · ')} · +1 schnellste Runde. Meister bekommt ${CHAMPION_BONUS[0].toLocaleString('de-DE')} Coins und einen Pokal.</div></section>
        <div class="champ-action">${action}</div>
      </div>`;
  }

  click(b, menu) {
    const d = b.dataset, g = this.game;
    if ('champrace' in d) {
      const r = CALENDAR[this.ch.round];
      g.startFromMenu('race', { track: r.track, time: r.time, weather: r.weather, laps: null, championship: true });
    }
    if ('newseason' in d) {
      g.save.championship = newChampionship((this.ch.season || 0) + 1);
      writeSave(g.save);
      menu.render();
    }
  }
}
