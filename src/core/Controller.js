// Controller (Xbox, PlayStation, Switch Pro …). Er drückt dieselben Tasten wie die Tastatur, dadurch geht er überall: Auto, zu Fuß, Luft, Karte, Handy, Menüs.
// Sticks und Schultertasten sind stufenlos.
const TOT = 0.16, weich = (v, h = 1.35) => { const a = Math.abs(v); return a < TOT ? 0 : Math.sign(v) * Math.min(1, (a - TOT) / (0.96 - TOT)) ** h; };
const WAHL = 'button, a[href], input[type=range], input[type=checkbox], input[type=radio], input[type=text], select, label.btn, [role=button], [tabindex="0"]';
const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, ZURUECK = 8, START = 9, L3 = 10, HOCH = 12, RUNTER = 13, LINKS = 14, RECHTS = 15;

export class Controller {
  constructor(spiel) {
    this.g = spiel; this.da = false; this.halt = new Map(); this.war = []; this.fokus = null; this.wdh = 0; this.stick = false; this.lenkt = false; this.rennt = false;
    addEventListener('gamepadconnected', (e) => { if (e.gamepad.mapping !== 'standard' && !e.gamepad.buttons?.length) return; spiel.toast?.('🎮 Controller verbunden', 'Belegung: Einstellungen → Steuerung'); });
    addEventListener('gamepaddisconnected', () => this.los());
    for (const n of ['pointerdown', 'keydown']) addEventListener(n, (e) => { if (e.isTrusted) this.#markiere(null); }, true);
  }
  #taste(code, an) {
    if (an === this.halt.has(code)) return; if (an) this.halt.set(code, 1); else this.halt.delete(code);
    document.body.dispatchEvent(new KeyboardEvent(an ? 'keydown' : 'keyup', { code, key: code === 'Escape' ? 'Escape' : code === 'Enter' ? 'Enter' : code, bubbles: true, cancelable: true }));
  }
  #tipp(code) { this.#taste(code, true); this.#taste(code, false); }
  #code(aktion) { return (this.g.input.bindings[aktion] || []).find((c) => c !== 'Space'); }
  // alles loslassen
  los() {
    for (const c of [...this.halt.keys()]) this.#taste(c, false); const i = this.g.input;
    if (this.stick) { i.stick = null; this.stick = false; } if (this.lenkt) { i.analogSteer = null; this.lenkt = false; } i.gas = i.bremse = null; this.rennt = false;
  }
  get #menue() {
    const g = this.g, p = g.pursuit; if (g.settingsMenu?.isOpen || g.inMenu || g.paused) return true;
    if (!p) return g.race?.state === 'finished' || !g.race;
    return !!(p.wahl?.offen || p.life?.welt?.tel?.offen || p.over || p.choosing);
  }
  update(dt) {
    const pad = [...(navigator.getGamepads?.() || [])].find((q) => q && q.connected && q.buttons.length > 9 && q.axes.length > 1);
    if (!pad || !document.hasFocus() && !window.__padTest) { if (this.da) { this.los(); this.da = false; } return; }
    const w = (n) => pad.buttons[n]?.value || 0, an = (n) => w(n) > 0.35 || !!pad.buttons[n]?.pressed, neu = (n) => an(n) && !this.war[n], ax = pad.axes, lx = weich(ax[0]), ly = weich(ax[1]), rx = weich(ax[2] || 0, 1.6), ry = weich(ax[3] || 0, 1.6);
    const g = this.g, p = g.pursuit, C = p?.crew, i = g.input; this.da = true;
    const karte = !!p?.karte?.offen, menue = !karte && this.#menue, art = menue ? 'menue' : karte ? 'karte' : !p ? 'auto' : C.mode === 'car' || C.mode === 'ride' ? 'auto' : C.airKind === 'plane' ? 'flugzeug' : C.aloft ? 'heli' : 'fuss';
    if (art !== this.art) { this.los(); this.art = art; this.sperre = new Set(pad.buttons.map((_, n) => n).filter(an)); if (!menue) this.#markiere(null); }   // was beim Wechsel noch gedrückt ist, zählt erst nach dem Loslassen
    for (const n of [...this.sperre]) if (!an(n)) this.sperre.delete(n);
    const h = (n) => an(n) && !this.sperre.has(n), t = (n) => neu(n) && !this.sperre.has(n);
    if (menue) this.#imMenue(dt, t, h, lx, ly, ry);
    else if (karte) {
      this.#taste('KeyA', lx < -0.35 || h(LINKS)); this.#taste('KeyD', lx > 0.35 || h(RECHTS)); this.#taste('KeyW', ly < -0.35 || h(HOCH)); this.#taste('KeyS', ly > 0.35 || h(RUNTER));
      this.#taste('KeyE', h(RT)); this.#taste('KeyQ', h(LT)); if (t(A)) this.#tipp('Enter'); else if (t(B) || t(ZURUECK) || t(START)) this.#tipp('Escape');
    } else {
      const film = p?.cine?.locked;
      if (t(START)) this.#tipp('Escape');
      else if (film) { if (t(A) || t(B)) this.#tipp('Enter'); }
      else {
        if (p) { if (t(ZURUECK)) this.#tipp('KeyM'); if (t(HOCH)) this.#tipp('KeyT'); this.#taste(this.#code('enter'), h(X)); }
        if (t(Y)) this.#tipp(this.#code('camera'));
        this[art === 'auto' ? 'auto' : art](h, w, lx, ly, i);
        if (C && art !== 'auto' && (rx || ry)) { C.camYaw -= rx * 2.9 * dt; C.camPitch = Math.max(-0.35, Math.min(1.1, C.camPitch + ry * 1.8 * dt)); C.dragT = 0; }
      }
    }
    this.war = pad.buttons.map((_, n) => an(n));
  }
  #lenke(i, x) { if (x) { i.analogSteer = x; this.lenkt = true; } else if (this.lenkt) { i.analogSteer = null; this.lenkt = false; } }
  #laufe(i, x, y, run) { if (x || y) { i.stick = { x, y, run }; this.stick = true; } else if (this.stick) { i.stick = null; this.stick = false; } }
  auto(h, w, lx, ly, i) {
    this.#lenke(i, lx); const rad = this.g.pursuit?.crew?.driveCar?.streetKind === 'bike' || this.g.player?.streetKind === 'bike';
    this.#taste(this.#code('throttle'), h(RT)); this.#taste(this.#code('brake'), h(LT)); i.gas = h(RT) ? Math.min(1, w(RT) * 1.1) : null; i.bremse = h(LT) ? Math.min(1, w(LT) * 1.1) : null;
    this.#taste(this.#code('boost'), h(A) || h(RB)); this.#taste(this.#code('drs'), h(LB)); this.#taste('Space', h(B)); this.#taste(this.#code('horn'), h(L3)); void rad;
    if (!this.g.pursuit) { this.#taste(this.#code('reset'), h(ZURUECK)); }
  }
  fuss(h, w, lx, ly, i) {
    if (h(L3)) this.rennt = true; if (Math.hypot(lx, ly) < 0.3) this.rennt = false; const l = Math.max(1, Math.hypot(lx, ly));
    this.#laufe(i, lx / l, -ly / l, h(RT) || this.rennt); this.#taste('Space', h(A)); this.#taste(this.#code('boost'), h(B) || h(LT)); this.#taste('KeyG', h(RB));
  }
  heli(h, w, lx, ly, i) { this.#laufe(i, lx, -ly, false); this.#taste('Space', h(RT)); this.#taste(this.#code('boost'), h(LT)); this.#taste(this.#code('drs'), h(A) || h(RB)); }
  flugzeug(h, w, lx, ly, i) { this.#laufe(i, lx, -ly, false); this.#taste(this.#code('boost'), h(RT) || h(A)); }

  // ------------------------------------------------------------ Menüs: mit Stick oder Kreuz zum nächsten Knopf, A drückt, B geht zurück
  #imMenue(dt, t, h, lx, ly, ry) {
    if (t(B) || t(START)) { this.#tipp('Escape'); this.#markiere(null); return; }
    if (this.fokus && !this.#sichtbar(this.fokus)) this.#markiere(null);
    const x = h(LINKS) || lx < -0.5 ? -1 : h(RECHTS) || lx > 0.5 ? 1 : 0, y = h(HOCH) || ly < -0.5 ? -1 : h(RUNTER) || ly > 0.5 ? 1 : 0;
    if (Math.abs(ry) > 0.2) { const r = this.#rolle(this.fokus || document.elementFromPoint(innerWidth / 2, innerHeight / 2)); if (r) r.scrollTop += ry * 900 * dt; }
    if (!x && !y) this.wdh = 0; else if ((this.wdh -= dt) <= 0) { this.wdh = this.zuletzt ? 0.13 : 0.34; this.zuletzt = true; this.#weiter(x, y); } if (!x && !y) this.zuletzt = false;
    if (t(A)) { if (!this.fokus) this.#weiter(0, 0); else { const f = this.fokus; f.click(); if (f.tagName === 'INPUT' && f.type === 'text') f.focus(); requestAnimationFrame(() => { if (!f.isConnected) this.#wieder(f); }); } }
  }
  #sichtbar(e) {
    if (!e.isConnected || e.disabled) return false; const r = e.getBoundingClientRect(); if (r.width < 6 || r.height < 6) return false;
    for (const [a, b] of [[0.5, 0.5], [0.15, 0.5], [0.85, 0.5]]) { const q = document.elementFromPoint(r.left + r.width * a, r.top + r.height * b); if (q && (q === e || e.contains(q) || q.contains(e) && q.matches('label,button'))) return true; } return false;
  }
  #rolle(e) { for (let q = e; q && q !== document.body; q = q.parentElement) if (q.scrollHeight > q.clientHeight + 8 && /auto|scroll/.test(getComputedStyle(q).overflowY)) return q; return null; }
  #weiter(x, y) {
    const f = this.fokus;
    if (f && x && f.type === 'range') { f.value = +f.value + x * (+f.step || 1); f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true })); return; }
    const L = [...document.querySelectorAll(WAHL)].filter((e) => this.#sichtbar(e)); if (!L.length) return;
    if (!f) { this.#markiere(L.find((e) => e.matches('.primary, .btn.go, .on')) || L[0]); return; }
    const m = (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [fx, fy] = m(f); let best = null, bd = 1e9;
    for (const e of L) { if (e === f) continue; const [ex, ey] = m(e), dx = ex - fx, dy = ey - fy, vor = x ? dx * x : dy * y, quer = x ? Math.abs(dy) : Math.abs(dx); if (vor < 4) continue; const d = vor + quer * 2.4; if (d < bd) { bd = d; best = e; } }
    const r = y ? this.#rolle(f) : null; if (r && (!best || !r.contains(best))) { const v = r.scrollTop; r.scrollTop += y * 140; if (r.scrollTop !== v) { this.wdh = 0.08; return; } }
    if (best) this.#markiere(best);
  }
  // Seite wurde neu gebaut: denselben Knopf wiederfinden
  #wieder(alt) { const k = Object.entries(alt.dataset), e = k.length && [...document.querySelectorAll(alt.tagName)].find((q) => k.every(([n, v]) => q.dataset[n] === v)); this.#markiere(e && this.#sichtbar(e) ? e : null); }
  #markiere(e) { if (this.fokus === e) return; this.fokus?.classList.remove('pad-fokus'); this.fokus = e; if (e) { e.classList.add('pad-fokus'); e.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); } }
}

export const CONTROLLER_HILFE = [
  ['Auto', 'RT Gas · LT Bremse · linker Stick lenken · A Boost · B Handbremse · X aussteigen · Y Kamera'],
  ['Zu Fuß', 'Linker Stick laufen · RT sprinten · A springen · B ducken · X benutzen · rechter Stick umschauen · RB Münze'],
  ['Hubschrauber', 'Linker Stick fliegen · RT hoch · LT runter · A Boost'],
  ['Flugzeug', 'Linker Stick: zurück = hoch, vor = runter · RT Boost'],
  ['Überall', 'Kreuz hoch = Handy · Zurück-Taste = Karte · Start = Pause · im Menü A = OK, B = zurück'],
];
