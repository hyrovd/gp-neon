import { writeSave } from '../utils/storage.js?v=20261229103805';

// Coins verwalten. Jede Änderung wird gespeichert und an die Anzeige gemeldet (onChange).
export class Wallet {
  constructor(save, onChange) {
    this.save = save;
    this.onChange = onChange || (() => {});
    this.session = [];   // Buchungen im aktuellen Rennen (für die Ergebnisliste)
  }

  get coins() {
    return this.save.coins;
  }

  add(amount, reason) {
    if (!amount) return 0;
    const before = this.save.coins;
    this.save.coins = Math.max(0, before + amount);
    const real = this.save.coins - before;  // nie unter 0
    if (real > 0) this.save.stats.coinsEarned += real;
    this.session.push({ amount: real, reason });
    if (real) { const k = this.save.konto ||= [], v = k[0], t = Date.now(); if (v && v.r === reason && t - v.t < 60000) { v.a += real; v.t = t; } else k.unshift({ a: real, r: String(reason || 'Coins').slice(0, 40), t }); k.length = Math.min(k.length, 30); }   // Bank-App
    writeSave(this.save);
    this.onChange({ amount: real, wanted: amount, reason, total: this.save.coins });
    return real;
  }

  resetSession() {
    this.session = [];
  }

  sessionSummary() {
    const map = new Map();
    for (const { amount, reason } of this.session) {
      const e = map.get(reason) || { reason, amount: 0, count: 0 };
      e.amount += amount;
      e.count++;
      map.set(reason, e);
    }
    return { items: [...map.values()], total: this.session.reduce((a, b) => a + b.amount, 0) };
  }
}
