import { icon } from './icons.js?v=20261224161621';
import { TUNING_PARTS, MAX_LEVEL, upgradeCost, tuningOf, tierOf, totalLevel, TIERS } from '../progress/Tuning.js?v=20261224161621';
import { writeSave } from '../utils/storage.js?v=20261224161621';
import { esc } from './Menu.js?v=20261224161621';
import { canUpgradeGt } from './GtShop.js?v=20261224161621';

// Reiter oben: welches Auto wird verbessert und lackiert?
export const garageTabs = (save, on) => `<div class="g-tabs"><button class="${on === 'f1' ? 'on' : ''}" data-go="garage">F1-Auto</button><button class="${on === 'gt' ? 'on' : ''}" data-go="gtshop">Neon GT${canUpgradeGt(save) ? ' <i>!</i>' : ''}</button></div>`;

const BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// Garage: das gewählte Auto in 7 Bereichen verbessern (je 50 Stufen).
export class GarageView {
  constructor(game) {
    this.game = game;
  }

  render(menu) {
    const g = this.game, save = g.save, carId = save.selectedCar;
    const info = g.playerCarInfo();
    const tun = tuningOf(save, carId);
    const total = totalLevel(save, carId), max = TUNING_PARTS.length * MAX_LEVEL;
    const rating = Math.round(100 * g.performanceIndex());
    const cards = TUNING_PARTS.map((p, i) => {
      const lv = tun[p.id] || 0, tier = tierOf(lv), maxed = lv >= MAX_LEVEL;
      const cost = upgradeCost(lv);
      const pct = Object.values(p.per)[0] * lv * 100;
      const segs = Array.from({ length: 10 }, (_, k) => {
        const fill = Math.max(0, Math.min(1, (lv - k * 5) / 5));
        return `<i style="--f:${fill}"></i>`;
      }).join('');
      return `
        <div class="tune-card" style="--tier:${tier.color};--i:${i}">
          <div class="tc-head"><span class="tc-icon">${icon(p.id)}</span><div><b>${p.name}</b><small>${p.desc}</small></div>
            <span class="tier-badge">${tier.name}</span></div>
          <div class="tc-level"><span class="lv">${lv}</span><span class="of">/ ${MAX_LEVEL}</span><span class="eff">+${pct.toFixed(1)}%</span></div>
          <div class="tc-bar">${segs}</div>
          <button class="btn ${maxed ? 'ghost' : save.coins >= cost ? 'gold' : 'ghost'} small tc-buy" data-up="${p.id}" ${maxed || save.coins < cost ? 'disabled' : ''}>
            ${maxed ? 'Maximal' : `Stufe ${lv + 1} <span class="coin-icon small"></span> ${cost.toLocaleString('de-DE')}`}
          </button>
        </div>`;
    }).join('');
    const tierAll = tierOf(Math.floor(total / TUNING_PARTS.length));
    return `
      <div class="m-back"><button class="icon-btn" data-go="main" aria-label="Zurück">${BACK}</button><h2>Garage</h2>${garageTabs(save, 'f1')}</div>
      <div class="garage">
        <div class="garage-head panel">
          <div><div class="label">Auto</div><b class="g-car"><i style="background:${(info.livery || info.colors).primary}"></i>${esc(info.name)}</b></div>
          <div><div class="label">Leistung</div><b class="g-rating">${rating}</b></div>
          <div><div class="label">Stufen gesamt</div><b>${total} / ${max}</b></div>
          <div><div class="label">Rang</div><b style="color:${tierAll.color}">${tierAll.name}</b></div>
          <div class="g-hint">Ab Rang <b style="color:${TIERS[1].color}">Bronze</b> leuchtet dein Auto von unten – je höher, desto heller.</div>
        </div>
        <div class="tune-grid">${cards}</div>
      </div>`;
  }

  click(b, menu) {
    const part = b.dataset.up;
    if (!part) return;
    const g = this.game, save = g.save;
    const tun = tuningOf(save, save.selectedCar);
    const lv = tun[part] || 0;
    const cost = upgradeCost(lv);
    if (lv >= MAX_LEVEL || save.coins < cost) return;
    g.wallet.add(-cost, `${TUNING_PARTS.find((p) => p.id === part).name} Stufe ${lv + 1}`);
    tun[part] = lv + 1;
    writeSave(save);
    g.audio.upgrade?.(lv + 1);
    if ((lv + 1) % 10 === 0) {
      const t = tierOf(lv + 1);
      g.celebrate(`${TUNING_PARTS.find((p) => p.id === part).name}: ${t.name}!`, `Stufe ${lv + 1} erreicht`);
      g.audio.fanfare();
    }
    g.showPlayerCar();
    menu.render();
  }
}
