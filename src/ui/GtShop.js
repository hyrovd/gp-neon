import { BOSSES } from '../chase/StreetRace.js?v=20261224161621';
import { icon } from './icons.js?v=20261224161621';
import { writeSave } from '../utils/storage.js?v=20261224161621';
import { garageTabs } from './Garage.js?v=20261224161621';
import { GT_PARTS, GT_MAX, GT_PAINTS, GT_NEONS, gtOf, gtTotal, gtCost } from '../progress/ChaseTuning.js?v=20261224161621';

const BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const canUpgradeGt = (save) => { const t = gtOf(save); return GT_PARTS.some((p) => t[p.id] < GT_MAX && save.coins >= gtCost(t[p.id])); };

// Werkstatt: den Neon GT für die Verfolgungsjagd verbessern und umlackieren
export class GtShop {
  constructor(game) { this.game = game; }

  render() {
    const save = this.game.save, t = gtOf(save), won = BOSSES.slice(0, save.pursuit?.street?.boss || 0), n = gtTotal(save), next = [8, 20, 35, 50].find((q) => n < q);
    const row = (p) => {
      const lv = t[p.id], max = lv >= GT_MAX, cost = gtCost(lv), ok = !max && save.coins >= cost;
      return `<div class="gt-row"><span class="tc-icon">${icon(p.ic)}</span><div class="gt-mid"><div class="gt-name"><b>${p.name}</b><small>${p.desc}</small><em>${p.eff(lv)}</em></div>
        <div class="gt-bar">${Array.from({ length: GT_MAX }, (_, k) => `<i class="${k < lv ? 'on' : ''}"></i>`).join('')}</div></div>
        <button class="btn small ${ok ? 'gold' : 'ghost'}" data-gtup="${p.id}" ${ok ? '' : 'disabled'}>${max ? 'Maximal' : `<span class="coin-icon small"></span> ${cost.toLocaleString('de-DE')}`}</button></div>`;
    };
    const dots = (key, list, name) => `<div class="gt-cols"><b>${name}</b><div>${list.map((c) => `<button class="gt-dot ${(t[key] || '') === c ? 'on' : ''} ${c ? '' : 'team'}" style="${c ? `background:${c}` : ''}" data-gtcol="${key}" data-val="${c}" aria-label="${c ? name : 'Teamfarbe'}">${c ? '' : 'Team'}</button>`).join('')}</div></div>`;
    return `<div class="m-back"><button class="icon-btn" data-go="${this.from || 'garage'}" aria-label="Zurück">${BACK}</button><h2>Garage</h2>${garageTabs(save, 'gt')}</div>
      <div class="gt-shop"><div class="gt-list">
        <div class="gt-sum"><b>Stufen ${n} / ${GT_PARTS.length * GT_MAX}</b><small>${next ? `Neue Felgen ab Stufe ${next}` : 'Alle Felgen freigeschaltet'}</small></div>
        ${dots('paint', [...GT_PAINTS, ...won.map((q) => q.col)], 'Lack')}${dots('neon', [...GT_NEONS, ...won.map((q) => q.glow)], 'Neon')}
        ${GT_PARTS.map(row).join('')}
      </div></div>`;
  }

  click(b, menu) {
    const g = this.game, save = g.save, t = gtOf(save), d = b.dataset;
    if (d.gtcol) { t[d.gtcol] = d.val || ''; writeSave(save); return menu.render(); }
    const p = GT_PARTS.find((q) => q.id === d.gtup); if (!p) return;
    const lv = t[p.id], cost = gtCost(lv); if (lv >= GT_MAX || save.coins < cost) return;
    g.wallet.add(-cost, `Neon GT ${p.name} Stufe ${lv + 1}`);
    t[p.id] = lv + 1; writeSave(save);
    g.audio.upgrade?.((lv + 1) * 5);
    if (lv + 1 === GT_MAX) { g.celebrate?.(`${p.name}: Maximal!`, 'Neon GT'); g.audio.fanfare(); }
    menu.render();
  }
}
