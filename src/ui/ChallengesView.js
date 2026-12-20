import { icon } from './icons.js?v=20261220012028';
import { esc } from './Menu.js?v=20261220012028';

const BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// Tagesaufgaben: 3 Karten mit Fortschrittsbalken und Belohnung
export class ChallengesView {
  constructor(game) {
    this.game = game;
  }

  render() {
    const ch = this.game.challenges;
    const cards = ch.list.map((c, i) => `
      <div class="chl-card panel ${c.done ? 'done' : ''}" style="--i:${i}">
        <div class="chl-ic">${icon(c.done ? 'check' : 'flag')}</div>
        <div class="chl-body">
          <b>${esc(ch.text(c))}</b>
          <div class="chl-bar"><i style="width:${(c.progress / c.goal) * 100}%"></i></div>
          <small>${c.done ? 'Geschafft!' : `${Math.floor(c.progress)} / ${c.goal}`}</small>
        </div>
        <div class="chl-reward"><span class="coin-icon small"></span>${c.reward}</div>
      </div>`).join('');
    return `
      <div class="m-back"><button class="icon-btn" data-go="main" aria-label="Zurück">${BACK}</button><h2>Tagesaufgaben</h2></div>
      <div class="chl">
        <p class="muted chl-info">Jeden Tag 3 neue Aufgaben. Neue Aufgaben in <b>${ch.resetIn}</b>.</p>
        ${cards}
        <button class="btn go-btn" data-go="race">Jetzt fahren</button>
      </div>`;
  }

  click() {}
}
