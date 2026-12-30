// Verfolgungsjagd auswählen: Karte, Modus und Auto nur antippen – los geht es erst mit "Weiter".
import { FOLLOWER } from '../flags.js?v=20261230153752';
import { icon } from './icons.js?v=20261230153752';
import { kartenBilder } from './kartenBilder.js?v=20261230153752';
import { writeSave } from '../utils/storage.js?v=20261230153752';
import { checkpointsFor, startStarsFor } from '../chase/Mission.js?v=20261230153752';
import { canUpgradeGt } from './GtShop.js?v=20261230153752';
import { gtTotal } from '../progress/ChaseTuning.js?v=20261230153752';
import { COUPS, DIFFS, moneyOf } from '../chase/Coup.js?v=20261230153752';
import { RIVALS, BOSSES } from '../chase/StreetRace.js?v=20261230153752';
import { ownSong } from '../audio/OwnSong.js?v=20261230153752';

// Was fürs Straßenrennen gewählt ist (Gegner, Art) + neue Zufalls-Strecke
export const streetOptions = (save) => { const s = save.pursuit?.street || {}; return { type: s.type === 'drift' ? 'drift' : 'race', place: ['berg', 'hafen'].includes(s.place) ? s.place : 'neon', diff: Math.max(0, Math.min(3, s.diff ?? 0)), boss: s.diff === 4 ? Math.min(BOSSES.length - 1, s.boss || 0) : null, seed: 1 + Math.floor(Math.random() * 1e9) }; };

const BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export class PursuitSetup {
  constructor(game) {
    this.game = game;
    addEventListener('keydown', (e) => {
      if (!game.inMenu || game.menu.view !== 'pursuit' || game.loadingNow || game.settingsMenu?.isOpen) return;
      if (e.code === 'Enter') { e.preventDefault(); this.go(); }
      else if (e.code === 'Digit1') this.set({ car: 'gt' });
      else if (e.code === 'Digit2') this.set({ car: 'f1' });
      else if (e.code === 'KeyK') this.set(this.state.mode === 'street' ? { place: { neon: 'berg', berg: 'hafen', hafen: 'neon' }[this.state.place] } : { map: { neon: 'big', big: 'follower', follower: 'neon' }[this.state.map] });
      else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') this.level(e.code === 'ArrowLeft' ? -1 : 1);
      else return;
      game.audio.click();
    });
  }

  get unlocked() { return Math.max(1, this.game.save.pursuit?.level || 1); }
  get state() {
    const s = this.game.save.pursuit || {};
    return { map: (FOLLOWER ? ['follower', 'big'] : ['big']).includes(s.map) ? s.map : 'neon', type: s.street?.type === 'drift' ? 'drift' : 'race', place: ['berg', 'hafen'].includes(s.street?.place) ? s.street.place : 'neon', rival: Math.max(0, Math.min(4, s.street?.diff ?? 0)), mode: s.mode === 'street' ? 'street' : s.mode === 'coup' && s.map === 'big' ? 'coup' : s.mode === 'mission' ? 'mission' : 'free', car: s.car === 'f1' ? 'f1' : 'gt', lvl: Math.min(this.unlocked, s.playLevel || this.unlocked), coup: Math.min(s.coup || 1, s.playCoup || s.coup || 1), diff: Math.max(0, Math.min(3, s.diff ?? 1)) };
  }

  set(ch) {
    const s = { ...this.state, ...ch }, g = this.game;
    if (ch.mode === 'street') s.map = 'neon'; else if (ch.map && ch.map !== 'neon' && s.mode === 'street') s.mode = 'free';
    if (ch.mode === 'coup') s.map = 'big';                                   // den Coup gibt es nur in Apex City
    else if (ch.map && ch.map !== 'big' && s.mode === 'coup') s.mode = 'free';
    g.save.pursuit = { escapes: 0, best: 0, bestTime: 0, level: 1, ...(g.save.pursuit || {}), map: s.map, mode: s.mode, car: s.car, playLevel: s.lvl, playCoup: s.coup, diff: +s.diff, street: { ...(g.save.pursuit?.street || {}), type: s.type, place: s.place, diff: +s.rival } };
    writeSave(g.save);
    g.menu.render();
  }
  level(d) {
    if (this.state.mode === 'coup') return this.set({ coup: Math.max(1, Math.min(this.game.save.pursuit?.coup || 1, this.state.coup + d)) });
    this.set({ mode: 'mission', lvl: Math.max(1, Math.min(this.unlocked, this.state.lvl + d)) });
  }
  go() { this.set({}); this.game.startPursuit(true, null); }

  render() {
    this.game.warmPursuit(); kartenBilder();
    const s = this.state, st = startStarsFor(s.lvl), coup = s.mode === 'coup', street = s.mode === 'street', n = coup ? s.coup : s.lvl, max = coup ? this.game.save.pursuit?.coup || 1 : this.unlocked;
    const card = (key, val, ic, name, sub, extra = '') => `<button class="ps-card ${s[key] === val ? 'on' : ''}" data-ps="${key}" data-val="${val}" style="--b:var(--b-${val},none)"><i>${ic}</i><span><b>${name}</b><small>${sub}</small>${extra}</span><em>✓</em></button>`;
    return `<div class="m-back"><button class="icon-btn" data-go="play" aria-label="Zurück">${BACK}</button><h2>Verfolgungsjagd</h2></div>
      <div class="ps-wrap">
        <div class="ps-cols">
          <section><h3>${street ? '1. Strecke' : '1. Karte'}</h3>
            ${street ? card('place', 'neon', '🌃', 'Neon-Viertel', 'Kreuz und quer, jedes Mal neu') + card('place', 'berg', '⛰️', 'Bergstraße', 'Enge Kurven im Abendrot') + card('place', 'hafen', '🚢', 'Hafen', 'Zwischen Schiffen und Kränen') : `${card('map', 'neon', '🌃', 'Neon-Viertel', 'Nachtstadt mit Gassen')}
            ${card('map', 'big', '🌴', 'Apex City', 'Große Stadt, Strand, Berge')}
            ${FOLLOWER ? card('map', 'follower', '🏝️', 'Follower City', 'Inseln und Brücken') : ''}`}</section>
          <section><h3>2. Modus</h3>
            ${card('mode', 'free', '🗺️', 'Freie Fahrt', 'Fahr, wohin du willst')}
            ${card('mode', 'mission', '🏁', 'Mission', `${checkpointsFor(s.lvl)} Checkpoints${st ? ` · ${'★'.repeat(st)}` : ''}`)}
            ${card('mode', 'street', '🏁', 'Midnight Drift', 'Straßenrennen 1 gegen 1')}
            ${card('mode', 'coup', '💰', 'Der große Coup', `${COUPS[s.coup - 1].name} · nur in Apex City`)}</section>
          <section><h3>3. Auto</h3>
            ${card('car', 'gt', '🚗', 'Neon GT', 'Tuning-Auto mit Nitro')}
            <button class="btn small ghost ps-shop" data-go="gtshop">${icon('wrench')} Neon GT upgraden · Stufe ${gtTotal(this.game.save)}${canUpgradeGt(this.game.save) ? ' <i>!</i>' : ''}</button>
            ${street ? `<h3>4. Rennen</h3><div class="ps-diff">${[['race', '🏁 Rennen', 'Erster im Ziel'], ['drift', '💨 Drift-Duell', 'Mehr Punkte']].map(([v, a, b]) => `<button class="${s.type === v ? 'on' : ''}" data-ps="type" data-val="${v}"><b>${a}</b><small>${b}</small></button>`).join('')}</div>
            <h3>5. Gegner</h3><div class="ps-diff">${RIVALS.map((q, i) => `<button class="${s.rival === i ? 'on' : ''}" data-ps="rival" data-val="${i}"><b>${q.icon} ${q.name}</b><small>${q.lvl} · ${q.coins}</small></button>`).join('')}${((n) => { const b = BOSSES[Math.min(4, n)]; return `<button class="ps-boss ${s.rival === 4 ? 'on' : ''}" data-ps="rival" data-val="4" style="--bc:${b.col};--bg:${b.glow}"><b>👑 Boss ${Math.min(5, n + 1)}/5: ${b.name}</b><small>${n > 4 ? 'Alle geschlagen! Nochmal' : `${b.title} · ${b.coins} + Lack`}</small></button>`; })(this.game.save.pursuit?.street?.boss || 0)}</div></section>` : `${card('car', 'f1', '🏎️', 'Dein F1-Auto', 'Schneller, aber riskant')}
            <h3>4. ${coup ? 'Ziel und Level' : 'Level'}</h3>
            <div class="ps-lvl ${s.mode === 'free' ? 'off' : ''}"><button data-pslvl="-1" aria-label="Level runter" ${n <= 1 ? 'disabled' : ''}>◀</button><b>${coup ? `${COUPS[n - 1].icon} ${COUPS[n - 1].name}` : `Level ${n}`}</b><button data-pslvl="1" aria-label="Level hoch" ${n >= max ? 'disabled' : ''}>▶</button></div>
            ${coup ? `<div class="ps-diff">${DIFFS.map((q, i) => `<button class="${s.diff === i ? 'on' : ''}" data-ps="diff" data-val="${i}"><b>${q.icon} ${q.name}</b><small>${moneyOf(n - 1, i)}/Tasche</small></button>`).join('')}</div>
            <p class="ps-hint">${'★'.repeat(Math.max(2, Math.min(6, COUPS[n - 1].stars + DIFFS[s.diff].stars)))} · Flucht mit dem ${DIFFS[s.diff].plane ? '✈️ Flugzeug' : '🚁 Hubschrauber'}</p>` : ''}</section>`}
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
