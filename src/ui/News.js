import { icon } from './icons.js?v=20261220123437';
import { writeSave } from '../utils/storage.js?v=20261220123437';

// "Was ist neu?" – erscheint einmal nach einem Update, damit man neue Sachen findet.
const NEWS_VERSION = 7;
const ITEMS = [
  { ic: 'trophy', title: 'Fahrer des Tages', text: 'Wer die meisten Plätze gutmacht, wird Fahrer des Tages – du bekommst 150 Coins.', go: 'race' },
  { ic: 'crown', title: 'Schlauere Gegner', text: 'Die KI plant Überholmanöver, nutzt die Innenseite und ERS – mehr Action im Feld.', go: 'race' },
  { ic: 'timer', title: 'Rennanalyse', text: 'Nach dem Rennen: dein Positionsverlauf und alle Rundenzeiten als Grafik.', go: 'race' },
  { ic: 'flag', title: 'Blaue Flaggen', text: 'Wer überrundet wird, muss Platz machen – die Gegner auch!', go: 'race' },
  { ic: 'fire', title: 'Glühende Bremsen', text: 'Hart bremsen und die Scheiben glühen orange – nachts besonders schön.', go: null },
  { ic: 'globe', title: 'Luftshow', text: 'Ein Werbe-Zeppelin kreist über jeder Strecke, der TV-Hubschrauber fliegt mit.', go: null },
  { ic: 'crown', title: 'Rivalen', text: 'Jedes Rennen ein Erzfeind (⚔). Schlag ihn für Bonus-Coins – oder er will Revanche.', go: 'race' },
  { ic: 'eye', title: 'TV-Kamera', text: 'Taste C: filmt wie im Fernsehen vom Streckenrand.', go: null },
  { ic: 'fire', title: 'Knockout', text: 'Jede Runde fliegt der Letzte raus – wer bleibt übrig?', go: 'knockout' },
  { ic: 'build', title: 'Strecken-Editor', text: 'Zeichne deine eigene Strecke – und teile sie per Code mit Freunden!', go: 'editor' },
  { ic: 'flag', title: 'Fahrschule', text: 'Bremstest, Kurven, Überholen, Regen – hol dir Gold!', go: 'license' },
  { ic: 'globe', title: 'Polar-Ring', text: 'Neue Winterstrecke mit Schneefall, Nordlichtern und glattem Asphalt.', go: 'race' },
  { ic: 'tyres', title: 'Wetter-Taktik', text: 'Wetter-Radar, Regen hört auf, Strecke trocknet – die Gegner wechseln Reifen.', go: 'race' },
  { ic: 'settings', title: 'Ultra-Grafik', text: 'Sonnenstrahlen, Hitzeflimmern, nasser Asphalt – unter Einstellungen → Grafik.', go: null },
];

export class News {
  constructor(game) {
    this.game = game;
  }

  get pending() {
    return (this.game.save.newsSeen || 0) < NEWS_VERSION;
  }

  // Warten, bis die Tagesbelohnung zu ist, dann zeigen
  check() {
    if (!this.pending) return;
    const wait = () => {
      const daily = document.querySelector('#daily');
      if (daily && !daily.classList.contains('hidden')) return setTimeout(wait, 500);
      if (!this.game.inMenu || this.game.menu?.view !== 'main') return setTimeout(wait, 1500);
      this.show();
    };
    setTimeout(wait, 600);
  }

  show() {
    const g = this.game;
    document.querySelector('#news')?.remove();
    const box = document.createElement('div');
    box.id = 'news';
    box.className = 'screen overlay';
    box.innerHTML = `
      <div class="card panel news-card">
        <div class="label">Update</div>
        <h1 class="neon-title">Was ist neu?</h1>
        <div class="news-list">${ITEMS.slice(0, 8).map((it, i) => `
          <button class="news-item" style="--i:${i}" ${it.go ? `data-newsgo="${it.go}"` : 'data-newsclose'}>
            <span class="news-ic">${icon(it.ic)}</span>
            <span><b>${it.title}</b><small>${it.text}</small></span>
          </button>`).join('')}
        </div>
        <button class="btn go-btn" data-newsclose>Los geht's</button>
      </div>`;
    document.body.appendChild(box);
    const close = (go) => {
      g.save.newsSeen = NEWS_VERSION;
      writeSave(g.save);
      box.remove();
      if (go) { g.showPlayerCar?.(); g.menu.show(go); }
    };
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) { if (e.target === box) close(); return; }
      g.audio.click();
      close(b.dataset.newsgo);
    });
  }
}
