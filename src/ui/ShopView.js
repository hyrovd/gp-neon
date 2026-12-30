// Item-Shop: tägliche Angebote, Spind (gekaufte Sachen ausrüsten) und Glücksrad.
import { COS_TYPES, RARITY, RARITY_ODDS, COSMETICS, cosById, cosState, equipped, shopToday, shopResetIn, WHEEL, EXTRA_SPIN_COST, canSpin, spin } from '../progress/Cosmetics.js?v=20261230143950';
import { writeSave } from '../utils/storage.js?v=20261230143950';
import { esc } from './Menu.js?v=20261230143950';
import { icon } from './icons.js?v=20261230143950';

const BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// kleines Vorschaubild je Item (reines CSS)
function swatch(c) {
  const SPECIAL = {
    ice: 'linear-gradient(135deg,#bff6ff,#3ec9ff,#e8fbff)', toxic: 'radial-gradient(circle,#c8ff3d,#1fd655 60%,#0a5)',
    aurora: 'linear-gradient(160deg,#39ff88,#00e5ff 50%,#9b5cff)', galaxy: 'radial-gradient(circle at 35% 35%,#fff 2%,transparent 4%),radial-gradient(circle at 70% 60%,#fff 1.5%,transparent 3%),linear-gradient(135deg,#2a0a6b,#9b2cff 50%,#ff2e88)',
    plasma: 'conic-gradient(#00e5ff,#ff2eff,#ffffff,#00e5ff)',
  };
  if (SPECIAL[c.color]) return `<span class="sh-sw ${c.type}" style="--sw:${SPECIAL[c.color]}"></span>`;
  const col = c.color === 'rainbow' ? 'conic-gradient(#ff2e88,#ffc83d,#39ff88,#00e5ff,#9b5cff,#ff2e88)'
    : c.color === 'fire' ? 'linear-gradient(0deg,#ff3d00,#ffc83d)' : c.color === 'storm' ? 'linear-gradient(135deg,#4d8bff 40%,#fff 50%,#4d8bff 60%)' : c.color;
  if (c.type === 'horn') return `<span class="sh-sw horn">${icon('music')}</span>`;
  return `<span class="sh-sw ${c.type}" style="--sw:${col}"></span>`;
}

export class ShopView {
  constructor(game) {
    this.game = game;
    this.tab = 'shop';
    this.spinning = false;
    this.wheelAngle = 0;
    this.lastWin = null;
  }

  render() {
    const g = this.game, save = g.save, cs = cosState(save);
    const tabs = [['shop', 'Shop'], ['locker', 'Spind'], ['wheel', 'Glücksrad']].map(([id, n]) =>
      `<button class="${this.tab === id ? 'on' : ''}" data-shtab="${id}">${n}${id === 'wheel' && canSpin(save) ? '<i class="sh-dot"></i>' : ''}</button>`).join('');
    let body = '';
    if (this.tab === 'shop') {
      body = `<div class="sh-head"><span>Neue Angebote in <b>${shopResetIn()}</b></span><span class="muted">${cs.owned.length} / ${COSMETICS.length} gesammelt</span></div>
        <div class="sh-rar">${Object.entries(RARITY).map(([k, r]) => `<span style="--rc:${r.color}" class="${k}"><i></i>${r.name} <b>${k === 'mythic' ? 'sehr selten' : RARITY_ODDS[k] + ' %'}</b></span>`).join('')}</div>
        ${shopToday().some((c) => c.rarity === 'mythic') ? '<div class="sh-myth-banner">MYTHISCHES ITEM IM SHOP – nur heute!</div>' : ''}
        <div class="sh-grid">${shopToday().map((c, i) => this.#card(c, i)).join('')}</div>`;
    } else if (this.tab === 'locker') {
      body = Object.entries(COS_TYPES).map(([type, t]) => {
        const own = COSMETICS.filter((c) => c.type === type && cs.owned.includes(c.id));
        const eq = equipped(save, type);
        return `<div class="sh-row"><div class="sh-row-h">${icon(t.icon)}<b>${t.name}</b><span class="muted">${eq ? esc(eq.name) : 'Nichts ausgerüstet'}</span></div>
          <div class="sh-row-items">${own.length ? own.map((c) => `<button class="sh-mini ${eq?.id === c.id ? 'on' : ''}" data-sheq="${c.id}" style="--rc:${RARITY[c.rarity].color}">${swatch(c)}<span>${esc(c.name)}</span></button>`).join('')
            + (eq ? `<button class="sh-mini off" data-shoff="${type}"><span class="sh-sw none">✕</span><span>Ablegen</span></button>` : '')
            : '<span class="muted sh-empty">Noch nichts – schau in den Shop oder dreh am Glücksrad!</span>'}</div></div>`;
      }).join('') + `<p class="muted sh-tip">Hupe: Taste <b>H</b> oder der Hupen-Knopf im Rennen. Im Freunde-Modus hören dich alle!</p>`;
    } else {
      const total = WHEEL.length, seg = 360 / total;
      const grad = WHEEL.map((w, i) => `${w.color} ${i * seg}deg ${(i + 1) * seg}deg`).join(',');
      const labels = WHEEL.map((w, i) => `<span class="${w.item ? 'it' : ''}" style="--r:${i * seg + seg / 2}deg">${w.label}</span>`).join('');
      const can = canSpin(save);
      body = `<div class="sh-wheel-wrap">
          <div class="sh-wheel-box"><i class="sh-pin"></i>
            <div class="sh-wheel ${this.spinning ? 'spinning' : ''}" style="background:conic-gradient(${grad});transform:rotate(${this.shownAngle ?? 0}deg)">${labels}</div>
            <div class="sh-hub">${icon('coin')}</div></div>
          <div class="sh-wheel-side panel">
            <h3>Glücksrad</h3>
            <p class="muted">Einmal am Tag gratis drehen. Gewinne Coins oder Items – auf den bunten Feldern gibt es ein Item dieser Seltenheit!</p>
            ${this.lastWin ? `<div class="sh-win">${this.lastWin}</div>` : ''}
            ${can ? `<button class="btn gold" data-shspin ${this.spinning ? 'disabled' : ''}>${this.spinning ? 'Dreht …' : 'Gratis drehen!'}</button>`
              : `<button class="btn ${save.coins >= EXTRA_SPIN_COST ? 'gold' : 'ghost'}" data-shspin="paid" ${this.spinning || save.coins < EXTRA_SPIN_COST ? 'disabled' : ''}>${this.spinning ? 'Dreht …' : `Nochmal drehen · <span class="coin-icon small"></span> ${EXTRA_SPIN_COST}`}</button>
                 <small class="muted">Gratis-Drehung wieder in ${shopResetIn()}</small>`}
          </div></div>`;
    }
    return `
      <div class="m-back"><button class="icon-btn" data-go="main" aria-label="Zurück">${BACK}</button><h2>Item-Shop</h2></div>
      <div class="shop">
        <div class="seg sh-tabs">${tabs}</div>
        <div class="sh-body">${body}</div>
      </div>`;
  }

  #card(c, i) {
    const save = this.game.save, owned = cosState(save).owned.includes(c.id), r = RARITY[c.rarity];
    const can = save.coins >= c.cost;
    const btn = owned ? `<button class="btn small cyan" data-sheq="${c.id}">${equipped(save, c.type)?.id === c.id ? 'Ausgerüstet ✓' : 'Ausrüsten'}</button>`
      : `<button class="btn small ${can ? 'gold' : 'ghost'}" data-shbuy="${c.id}" ${can ? '' : 'disabled'}><span class="coin-icon small"></span> ${c.cost.toLocaleString('de-DE')}</button>`;
    return `<div class="sh-card ${c.rarity} ${owned ? 'owned' : ''}" style="--rc:${r.color};--i:${i}">
      ${c.deal ? '<span class="sh-deal">-30 %</span>' : ''}
      <div class="sh-art">${swatch(c)}</div>
      <small style="color:${r.color}">${r.name} · ${COS_TYPES[c.type].name}</small>
      <b>${esc(c.name)}</b>
      ${c.deal && !owned ? `<s class="muted">${c.price.toLocaleString('de-DE')}</s>` : ''}
      ${c.type === 'horn' ? `<button class="sh-try" data-shtry="${c.horn}">▶ Anhören</button>` : ''}
      ${btn}
    </div>`;
  }

  click(b, menu) {
    const d = b.dataset, g = this.game, save = g.save, cs = cosState(save);
    if (d.shtab) { this.tab = d.shtab; return menu.render(); }
    if (d.shtry) { g.audio.unlock?.(); g.audio.horn(d.shtry); return; }
    if (d.shbuy) {
      const c = shopToday().find((x) => x.id === d.shbuy);
      if (!c || cs.owned.includes(c.id) || save.coins < c.cost) return;
      g.wallet.add(-c.cost, c.name);
      cs.owned.push(c.id);
      cs.eq[c.type] = c.id;
      writeSave(save);
      g.audio.upgrade?.(20);
      g.celebrate(c.name, 'ist jetzt ausgerüstet');
      if (c.type === 'glow') g.showPlayerCar();
      return menu.render();
    }
    if (d.sheq) {
      const c = cosById(d.sheq);
      if (!c || !cs.owned.includes(c.id)) return;
      cs.eq[c.type] = c.id;
      writeSave(save);
      if (c.type === 'horn') { g.audio.unlock?.(); g.audio.horn(c.horn); }
      if (c.type === 'glow') g.showPlayerCar();
      return menu.render();
    }
    if (d.shoff) {
      delete cs.eq[d.shoff];
      writeSave(save);
      if (d.shoff === 'glow') g.showPlayerCar();
      return menu.render();
    }
    if ('shspin' in d && !this.spinning) {
      const paid = d.shspin === 'paid';
      if (paid ? save.coins < EXTRA_SPIN_COST : !canSpin(save)) return;
      if (paid) g.wallet.add(-EXTRA_SPIN_COST, 'Glücksrad-Drehung');
      const res = spin(save, paid);
      if (!res) return;
      const showCoins = res.item ? null : g.bookCoins(res.coins, 'Glücksrad');   // Gewinn gehört sofort dir, gezeigt wird er nach dem Drehen
      if (res.item) { cs.eq[res.item.type] ||= res.item.id; writeSave(save); }
      this.spinning = true;
      this.lastWin = null;
      const seg = 360 / WHEEL.length;
      // Zeiger oben: Feld idx muss nach oben -> Rad so drehen, dass seine Mitte bei 0° landet
      const target = 360 - (res.idx * seg + seg / 2) + (Math.random() - 0.5) * seg * 0.6;
      const from = this.wheelAngle;
      this.wheelAngle = from - (from % 360) + 360 * 6 + target;
      this.shownAngle = from;
      menu.render();
      // Erst mit dem alten Winkel zeichnen, dann im nächsten Bild den Zielwinkel setzen -> CSS dreht sichtbar
      const el = document.querySelector('.sh-wheel');
      if (el) { void el.getBoundingClientRect(); el.style.transform = `rotate(${this.wheelAngle}deg)`; }   // Reflow erzwingen -> Übergang startet
      this.shownAngle = this.wheelAngle;
      g.audio.unlock?.();
      let k = 0;
      const tick = setInterval(() => { g.audio.click?.(); if (++k > 24) clearInterval(tick); }, 150);
      setTimeout(() => {
        this.spinning = false;
        if (res.item) {
          this.lastWin = `Gewonnen: <b style="color:${RARITY[res.item.rarity].color}">${esc(res.item.name)}</b> (${RARITY[res.item.rarity].name} · ${COS_TYPES[res.item.type].name})`;
          g.celebrate(res.item.name, 'aus dem Glücksrad');
        } else {
          showCoins();
          this.lastWin = `Gewonnen: <b>${res.coins.toLocaleString('de-DE')} Coins</b>`;
          g.audio.fanfare?.();
        }
        if (g.menu.view === 'shop') menu.render();
      }, 4200);
    }
  }
}
