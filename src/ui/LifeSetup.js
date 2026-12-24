// Freies Leben: nur die Stadt aussuchen, dann geht es los (keine Polizei, keine Aufgaben).
const BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export class LifeSetup {
  constructor(game) { this.game = game; }
  render() {
    const best = this.game.save.life?.ski, card = (map, ic, name, list) => `<button class="lf-card ${map}" data-lf="${map}"><i>${ic}</i><b>${name}</b>${list.map((t) => `<small>${t}</small>`).join('')}<em>Los geht’s</em></button>`;
    return `<div class="m-back"><button class="icon-btn" data-go="main" aria-label="Zurück">${BACK}</button><h2>Freies Leben</h2></div>
      <div class="lf-wrap"><p>Keine Polizei, keine Zeit. Fahr herum, steig aus und geh in Häuser.</p><div class="lf-cards">
        ${card('big', '🌴', 'Apex City', ['Strand, Berge und Flugplatz', 'Hubschrauber, Flugzeug und Boot', 'Zuhause, Café, Disco, Laden'])}
        ${card('follower', '🎿', 'Follower City', ['Inseln und Brücken', best ? `Skiberg · Rekord ${String(best).replace('.', ',')} s` : 'Skiberg mit Toren und Schanzen', 'Zuhause, Café, Disco, Laden'])}
      </div></div>`;
  }
  click(b) { if (b.dataset.lf) this.game.startPursuit(true, b.dataset.lf); }
}
