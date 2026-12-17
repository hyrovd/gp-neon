// Boxenfunk: kurze Nachrichten vom Renningenieur, mit Funk-Knacken und Wellenform.
// Nachrichten kommen in eine Warteschlange, damit sie sich nicht überlappen.
export class Radio {
  constructor(audio) {
    this.audio = audio;
    this.queue = [];
    this.busy = false;
    this.el = document.createElement('div');
    this.el.id = 'radio';
    this.el.innerHTML = `<div class="rd-head"><span class="rd-dot"></span>TEAM RADIO<span class="rd-wave">${'<i></i>'.repeat(9)}</span></div><div class="rd-text"></div>`;
    document.body.appendChild(this.el);
    this.text = this.el.querySelector('.rd-text');
    this.lastSaid = new Map();
  }

  // key verhindert, dass dieselbe Art Nachricht zu oft kommt (cooldown in Sekunden)
  say(text, { key = text, cooldown = 20 } = {}) {
    if (!this.enabled) return;
    const now = performance.now() / 1000;
    if (now - (this.lastSaid.get(key) ?? -999) < cooldown) return;
    this.lastSaid.set(key, now);
    if (this.queue.length > 2) this.queue.shift();
    this.queue.push(text);
    if (!this.busy) this.#next();
  }

  clear() {
    this.queue = [];
    this.lastSaid.clear();
    clearTimeout(this.timer);
    this.busy = false;
    this.el.classList.remove('show');
  }

  #next() {
    const t = this.queue.shift();
    if (!t) { this.busy = false; this.el.classList.remove('show'); return; }
    this.busy = true;
    this.text.textContent = t;
    this.el.classList.add('show');
    this.audio?.radioClick?.();
    const dur = 1800 + t.length * 45;
    this.timer = setTimeout(() => {
      this.audio?.radioClick?.();
      this.el.classList.remove('show');
      this.timer = setTimeout(() => this.#next(), 350);
    }, dur);
  }
}
