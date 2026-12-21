import { icon } from '../ui/icons.js?v=20261221211652';
import { writeSave } from '../utils/storage.js?v=20261221211652';

// Tägliche Belohnung: jeden Tag einmal abholen. Mehr Coins, je länger die Serie (max. Tag 7).
export const DAILY_REWARDS = [50, 75, 100, 150, 200, 300, 500];

const today = () => new Date().toISOString().slice(0, 10);
const yesterday = () => new Date(Date.now() - 864e5).toISOString().slice(0, 10);

export class Daily {
  constructor(game) {
    this.game = game;
  }

  get available() {
    return this.game.save.daily.last !== today();
  }

  // Serie für heute (ohne abzuholen)
  get nextStreak() {
    const d = this.game.save.daily;
    return d.last === yesterday() ? d.streak + 1 : 1;
  }

  check() {
    if (this.available) this.show();
  }

  show() {
    const box = document.querySelector('#daily');
    if (!box) return;
    const streak = this.nextStreak;
    const days = DAILY_REWARDS.map((c, i) => {
      const day = i + 1, cur = ((streak - 1) % 7) + 1;
      return `<div class="dd ${day < cur ? 'got' : day === cur ? 'now' : ''}"><small>Tag ${day}</small><span class="coin-icon small"></span><b>${c}</b></div>`;
    }).join('');
    box.innerHTML = `<div class="card panel daily-card">
      <div class="label">Tägliche Belohnung</div>
      <h1 class="neon-title" style="font-size:54px">Tag ${streak}</h1>
      <div class="dd-row">${days}</div>
      <p class="muted">Komm jeden Tag wieder – die Belohnung wächst bis Tag 7!</p>
      <button class="btn gold" data-claim>Abholen</button></div>`;
    box.classList.remove('hidden');
    box.querySelector('[data-claim]').addEventListener('click', () => this.claim(), { once: true });
  }

  claim() {
    const g = this.game, d = g.save.daily;
    const streak = this.nextStreak;
    const coins = DAILY_REWARDS[(streak - 1) % 7];
    d.streak = streak;
    d.last = today();
    writeSave(g.save);
    document.querySelector('#daily').classList.add('hidden');
    g.wallet.add(coins, `Tagesbonus (Tag ${streak})`);
    g.audio.fanfare();
    g.checkAchievements();
    if (g.menu.isOpen) g.menu.render();
  }

  bannerHtml() {
    if (!this.available) return `<div class="daily-chip muted">Tagesbonus abgeholt · Serie ${this.game.save.daily.streak} ${icon('fire', 'inl')}</div>`;
    return `<button class="daily-chip on" data-daily>${icon('gift', 'inl')} Tagesbonus abholen</button>`;
  }
}
