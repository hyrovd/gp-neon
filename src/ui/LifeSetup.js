import { FOLLOWER } from '../flags.js?v=20261231131609';
import { kartenBilder } from './kartenBilder.js?v=20261231131609';
// Freies Leben: nur die Stadt aussuchen, dann geht es los (keine Polizei, keine Aufgaben).
const BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export class LifeSetup {
  constructor(game) { this.game = game; }
  render() {
    kartenBilder();
    const best = this.game.save.life?.ski, card = (map, ic, name, list) => `<button class="lf-card ${map}" data-lf="${map}" style="--b:var(--b-${map === 'big' ? 'villa' : 'follower'},none)"><i>${ic}</i><b>${name}</b>${list.map((t) => `<small>${t}</small>`).join('')}<em>Los geht’s</em></button>`;
    return `<div class="m-back"><button class="icon-btn" data-go="main" aria-label="Zurück">${BACK}</button><h2>Freies Leben</h2></div>
      <div class="lf-wrap"><p>Keine Polizei, keine Zeit. Fahr herum, steig aus und geh in Häuser.</p><div class="lf-cards">
        ${card('big', '🌴', 'Apex City', ['Strand, Berge und Flugplatz', 'Hubschrauber, Flugzeug und Boot', 'Zuhause, Café, Disco, Laden'])}
        ${!FOLLOWER ? '' : card('follower', '🎿', 'Follower City', ['Inseln und Brücken', best ? `Skipark · Rekord ${String(best).replace('.', ',')} s` : 'Skipark mit Lift, Toren und Schanzen', 'Zuhause, Café, Disco, Laden'])}
      </div><button class="btn cyan lf-duo" data-lfduo>👥 Mit einem Freund spielen</button></div>`;
  }
  click(b, menu) { if ('lfduo' in b.dataset) { const m = menu || this.game.menu; m.views.friends.openFor({ fmode: 'life' }, m); return; } if (b.dataset.lf) this.game.startPursuit(true, b.dataset.lf); }
}
