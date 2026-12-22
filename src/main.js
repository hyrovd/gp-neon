import './i18n/i18n.js?v=20261222230348';
import './ui/noZoom.js?v=20261222230348';
import { Game } from './core/Game.js?v=20261222230348';
import { countVisit } from './online/Counter.js?v=20261222230348';

// Einstiegspunkt: Spiel laden, Ladebalken zeigen, Rennen starten.
const bar = document.querySelector('#loading .bar i');
const game = new Game(document.body);
window.game = game; // zum Ausprobieren in der Browser-Konsole
countVisit();

game.load((p) => (bar.style.width = `${Math.round(p * 100)}%`))
  .then(() => {
    bar.style.width = '100%';
    game.run();
    game.showPressStart();
    setTimeout(() => document.querySelector('#loading').classList.add('hidden'), 300);
  })
  .catch((err) => {
    console.error(err);
    document.querySelector('#loading .hint').textContent =
      'Fehler beim Laden. Bitte über start.command öffnen (nicht direkt die HTML-Datei). ' + err.message;
  });
