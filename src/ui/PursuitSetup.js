// Verfolgungsjagd auswählen: Karte, Modus und Auto nur antippen – los geht es erst mit "Weiter".
import { icon } from './icons.js?v=20261222230348';
import { writeSave } from '../utils/storage.js?v=20261222230348';
import { checkpointsFor, startStarsFor } from '../chase/Mission.js?v=20261222230348';

const BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export class PursuitSetup {
  constructor(game) {
    this.game = game;
    addEventListener('keydown', (e) => {
      if (!game.inMenu || game.menu.view !== 'pursuit' || game.loadingNow || game.settingsMenu?.isOpen) return;
      if (e.code === 'Enter') { e.preventDefault(); this.go(); }
      else if (e.code === 'Digit1') this.set({ car: 'gt' });
      else if (e.code === 'Digit2') this.set({ car: 'f1' });
      else if (e.code === 'KeyK') this.set({ map: this.state.map === 'neon' ? 'follower' : 'neon' });
      else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') this.level(e.code === 'ArrowLeft' ? -1 : 1);
      else return;
      game.audio.click();
    });
  }

  get unlocked() { return Math.max(1, this.game.save.pursuit?.level || 1); }
  get state() {
    const s = this.game.save.pursuit || {};
    return { map: s.map === 'follower' ? 'follower' : 'neon', mode: s.mode === 'mission' ? 'mission' : 'free', car: s.car === 'f1' ? 'f1' : 'gt', lvl: Math.min(this.unlocked, s.playLevel || this.unlocked) };
  }

  set(ch) {
    const s = { ...this.state, ...ch }, g = this.game;
    g.save.pursuit = { escapes: 0, best: 0, bestTime: 0, level: 1, ...(g.save.pursuit || {}), map: s.map, mode: s.mode, car: s.car, playLevel: s.lvl };
    writeSave(g.save);
    g.menu.render();
  }
  level(d) { this.set({ mode: 'mission', lvl: Math.max(1, Math.min(this.unlocked, this.state.lvl + d)) }); }
  go() { this.set({}); this.game.startPursuit(true); }

  render() {
    const s = this.state, st = startStarsFor(s.lvl);
    const card = (key, val, ic, name, sub, extra = '') => `<button class="ps-card ${s[key] === val ? 'on' : ''}" data-ps="${key}" data-val="${val}"><i>${ic}</i><span><b>${name}</b><small>${sub}</small>${extra}</span><em>✓</em></button>`;
    return `<div class="m-back"><button class="icon-btn" data-go="play" aria-label="Zurück">${BACK}</button><h2>Verfolgungsjagd</h2></div>
      <div class="ps-wrap">
        <div class="ps-cols">
          <section><h3>1. Karte</h3>
            ${card('map', 'neon', '🌃', 'Neon-Viertel', 'Nachtstadt mit Gassen')}
            ${card('map', 'follower', '🏝️', 'Follower City', 'Inseln und Brücken')}</section>
          <section><h3>2. Modus</h3>
            ${card('mode', 'free', '🗺️', 'Freie Fahrt', 'Fahr, wohin du willst')}
            ${card('mode', 'mission', '🏁', 'Mission', `${checkpointsFor(s.lvl)} Checkpoints${st ? ` · ${'★'.repeat(st)}` : ''}`)}
            <div class="ps-lvl ${s.mode === 'mission' ? '' : 'off'}"><button data-pslvl="-1" aria-label="Level runter" ${s.lvl <= 1 ? 'disabled' : ''}>◀</button><b>Level ${s.lvl}</b><button data-pslvl="1" aria-label="Level hoch" ${s.lvl >= this.unlocked ? 'disabled' : ''}>▶</button></div></section>
          <section><h3>3. Auto</h3>
            ${card('car', 'gt', '🚗', 'Neon GT', 'Tuning-Auto mit Nitro')}
            ${card('car', 'f1', '🏎️', 'Dein F1-Auto', 'Schneller, aber riskant')}</section>
        </div>
        <button class="btn ps-go" data-psgo>Weiter ${icon('play', 'inl')}</button>
      </div>`;
  }

  click(b) {
    const d = b.dataset;
    if ('psgo' in d) return this.go();
    if (d.ps) return this.set({ [d.ps]: d.val });
    if (d.pslvl) return this.level(+d.pslvl);
  }
}
