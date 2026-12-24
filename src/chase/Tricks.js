// Tricks in der Luft (Ski und Motorrad): Backflip, Frontflip, 360 und Kombinationen.
// Ein Tastendruck startet eine ganze Drehung, Halten hängt weitere an. Wer mitten in einer Drehung aufkommt, stürzt.
const TAU = Math.PI * 2, MAL = ['', '', 'DOPPEL-', 'DREIFACH-', 'VIERFACH-'];
export class Tricks {
  constructor(flip = 0.95, spin = 0.75) { this.T = { f: flip, s: spin }; this.reset(); }
  reset() { this.cur = { f: null, s: null }; this.nb = this.nf = this.ns = 0; this.block = { f: 0, s: 0 }; }
  // Beim Abheben gehaltene Tasten zählen erst nach dem Loslassen, sonst macht man ungewollt Saltos. Mit der Sprungtaste gewollt -> sofort.
  start(f, s, wanted = false) { this.reset(); this.block.f = f > 0 || !wanted ? Math.sign(Math.round(f)) : 0; this.block.s = wanted ? 0 : Math.sign(Math.round(s)); }
  // f: -1 = Backflip, 1 = Frontflip · s: Drehung um die Hochachse
  // left = Sekunden bis zur Landung: Beim Halten kommt nur noch eine Drehung dazu, wenn sie sich ausgeht
  tick(dt, f, s, left = 9) {
    for (const [k, v] of [['f', f], ['s', s]]) {
      const d = Math.abs(v) > 0.5 ? Math.sign(v) : 0; if (this.block[k] && d !== this.block[k]) this.block[k] = 0;
      let c = this.cur[k]; if (!c && d && !this.block[k] && !(this.nb + this.nf + this.ns && left < this.T[k] * 0.85)) c = this.cur[k] = { d, t: 0 };
      if (!c) continue; c.t += dt / this.T[k];
      if (c.t >= 1) { if (k === 's') this.ns++; else if (c.d < 0) this.nb++; else this.nf++; this.cur[k] = d === c.d && left > this.T[k] * 0.85 ? { d, t: c.t - 1 } : null; }
    }
  }
  get busy() { return !!(this.cur.f || this.cur.s); }
  get flip() { const c = this.cur.f; return c ? c.d * c.t * TAU : 0; }
  get spin() { const c = this.cur.s; return c ? c.d * c.t * TAU : 0; }
  // Landung: fast fertige Drehungen zählen noch, halb fertige führen zum Sturz
  land() {
    let crash = false, { nb, nf, ns } = this;
    for (const k of ['f', 's']) { const c = this.cur[k]; if (!c) continue; if (c.t > 0.76) { if (k === 's') ns++; else if (c.d < 0) nb++; else nf++; } else if (c.t > 0.16) crash = true; }
    const L = [], m = (n, t) => n && L.push((MAL[Math.min(4, n)] || '') + t); m(nb, 'BACKFLIP'); m(nf, 'FRONTFLIP'); if (ns) L.push(String(ns * 360));
    const n = nb + nf + ns, pts = (nb + nf) * 300 + ns * 200 + (n > 1 ? (n - 1) * 150 : 0); this.reset();
    return { crash, name: L.join(' + '), pts: crash ? 0 : pts };
  }
}
