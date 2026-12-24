// Coin-Zähler oben rechts + Meldungen ("+50 Runde", "-30 Crash!") + fliegende Münzen.
const $ = (s) => document.querySelector(s);

export class CoinDisplay {
  constructor() {
    this.box = $('#coins');
    this.valueEl = $('#coins .value');
    this.feed = $('#coin-feed');
    this.shown = 0;
    this.target = 0;
    this.raf = null;
  }

  show(on) {
    this.box.classList.toggle('hidden', !on);
  }

  set(total) {
    this.shown = this.target = total;
    this.valueEl.textContent = total.toLocaleString('de-DE');
  }

  // Wird bei jeder Buchung aufgerufen
  change({ amount, wanted, reason, total }) {
    const plus = wanted > 0;
    this.#feedItem(plus ? `+${amount}` : `${amount || wanted}`, reason, plus);
    this.box.classList.remove('gain', 'loss');
    void this.box.offsetWidth;
    this.box.classList.add(plus ? 'gain' : 'loss');
    clearTimeout(this.cls);
    this.cls = setTimeout(() => this.box.classList.remove('gain', 'loss'), 700);
    if (plus) this.#flyCoins(Math.min(10, 3 + Math.floor(amount / 40)));
    else this.#dropCoins(Math.min(8, 2 + Math.floor(-wanted / 20)));
    this.#countTo(total);
  }

  #feedItem(amt, reason, plus) {
    const el = document.createElement('div');
    el.className = `item ${plus ? 'plus' : 'minus'}`;
    el.innerHTML = `<span>${reason}</span><span class="amt">${amt}</span><span class="coin-icon small"></span>`;
    this.feed.prepend(el);
    setTimeout(() => el.remove(), 3200);
    while (this.feed.children.length > 5) this.feed.lastChild.remove();
  }

  // Zahl läuft hoch/runter
  #countTo(total) {
    this.target = total;
    cancelAnimationFrame(this.raf);
    const from = this.shown, start = performance.now(), dur = 700;
    const step = (now) => {
      const t = Math.max(0, Math.min(1, (now - start) / dur));
      const e = 1 - (1 - t) ** 3;
      this.shown = Math.round(from + (total - from) * e);
      this.valueEl.textContent = this.shown.toLocaleString('de-DE');
      if (t < 1) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  // Münzen fliegen von der Bildmitte in den Zähler
  #flyCoins(n) {
    const target = this.box.querySelector('.coin-icon').getBoundingClientRect();
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div');
      c.className = 'coin-icon fly-coin';
      const sx = innerWidth / 2 + (Math.random() - 0.5) * 260, sy = innerHeight * 0.55 + (Math.random() - 0.5) * 120;
      c.style.left = `${sx}px`;
      c.style.top = `${sy}px`;
      document.body.appendChild(c);
      const dx = target.left - sx, dy = target.top - sy;
      c.animate([
        { transform: 'translate(0,0) scale(0.2)', opacity: 0 },
        { transform: `translate(${dx * 0.1}px, ${dy * 0.1 - 60}px) scale(1.2)`, opacity: 1, offset: 0.25 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.7)`, opacity: 1 },
      ], { duration: 700 + i * 70, delay: i * 50, easing: 'cubic-bezier(.5,0,.8,.4)' }).onfinish = () => c.remove();
    }
  }

  // Münzen fallen aus dem Zähler heraus
  #dropCoins(n) {
    const r = this.box.querySelector('.coin-icon').getBoundingClientRect();
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div');
      c.className = 'coin-icon fly-coin';
      c.style.left = `${r.left}px`;
      c.style.top = `${r.top}px`;
      c.style.filter = 'hue-rotate(-40deg) saturate(1.6)';
      document.body.appendChild(c);
      const dx = (Math.random() - 0.7) * 300, dy = 250 + Math.random() * 200;
      c.animate([
        { transform: 'translate(0,0) rotate(0)', opacity: 1 },
        { transform: `translate(${dx * 0.5}px, -40px) rotate(180deg)`, opacity: 1, offset: 0.3 },
        { transform: `translate(${dx}px, ${dy}px) rotate(540deg)`, opacity: 0 },
      ], { duration: 900, delay: i * 40, easing: 'ease-in' }).onfinish = () => c.remove();
    }
  }
}
