import { t } from '../i18n/i18n.js?v=20261231140354';
import { mobil } from './Settings.js?v=20261231140354';

// Controller (Xbox, PlayStation, Switch Pro …). Er drückt dieselben Tasten wie die Tastatur, dadurch geht er überall: Auto, zu Fuß, Luft, Karte, Handy, Menüs.
// Sticks und Schultertasten sind stufenlos.
const TOT = 0.16, weich = (v, h = 1.35) => { const a = Math.abs(v); return a < TOT ? 0 : Math.sign(v) * Math.min(1, (a - TOT) / (0.96 - TOT)) ** h; };
const WAHL = 'button, a[href], input[type=range], input[type=checkbox], input[type=radio], input[type=text], select, label.btn, [role=button], [tabindex="0"]';
const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, ZURUECK = 8, START = 9, L3 = 10, R3 = 11, HOCH = 12, RUNTER = 13, LINKS = 14, RECHTS = 15;

export class Controller {
  constructor(spiel) {
    this.g = spiel; this.da = false; this.halt = new Map(); this.war = []; this.fokus = null; this.wdh = 0; this.stick = false; this.lenkt = false; this.rennt = false;
    addEventListener('gamepadconnected', (e) => { if (e.gamepad.mapping !== 'standard' && !e.gamepad.buttons?.length) return; this.#festhalten(); spiel.toast?.('🎮 Controller verbunden', this.leiste ? 'Tippe einmal auf den Bildschirm: Vollbild' : 'Belegung: Einstellungen → Steuerung'); });
    addEventListener('pointerup', (e) => { if (e.isTrusted && (this.da || navigator.getGamepads?.()?.[0]) && !e.target?.closest?.('input')) this.#vollbild(); }, true);
    addEventListener('gamepaddisconnected', () => this.los());
    for (const n of ['pointerdown', 'keydown']) addEventListener(n, (e) => { if (e.isTrusted) { this.#markiere(null); this.zeigt = false; } }, true);
  }
  #taste(code, an) {
    if (an === this.halt.has(code)) return; if (an) this.halt.set(code, 1); else this.halt.delete(code);
    document.body.dispatchEvent(new KeyboardEvent(an ? 'keydown' : 'keyup', { code, key: code === 'Escape' ? 'Escape' : code === 'Enter' ? 'Enter' : code, bubbles: true, cancelable: true }));
  }
  // iPad: In Safari bedient der Controller auch die Leiste des Browsers (A = Suchleiste). Im Vollbild oder vom Home-Bildschirm gestartet gibt es keine.
  get leiste() { return mobil() && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches && !(document.fullscreenElement || document.webkitFullscreenElement) && !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen); }
  #vollbild() { if (!this.leiste) return; const d = document.documentElement; try { (d.requestFullscreen?.({ navigationUI: 'hide' }) || d.webkitRequestFullscreen?.())?.catch?.(() => {}); } catch {} this.#festhalten(); }
  // Die Seite behält den Fokus, damit Tasten im Spiel landen
  #festhalten() { const c = this.g.renderer?.domElement; if (!c) return; if (c.tabIndex !== -1 || !c.hasAttribute('tabindex')) { c.tabIndex = -1; c.style.outline = 'none'; } if (!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) c.focus({ preventScroll: true }); }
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
  // echte Zeit, denn in der Pause steht die Spielzeit still
  update() { const n = performance.now(), dt = Math.min(0.05, (n - (this.jetzt || n)) / 1000); this.jetzt = n; this.#tick(dt); this.#schilder(dt); }
  #tick(dt) {
    const pad = [...(navigator.getGamepads?.() || [])].find((q) => q && q.connected && q.buttons.length > 9 && q.axes.length > 1);
    if (!pad || !document.hasFocus() && !window.__padTest) { if (this.da) { this.los(); this.da = false; this.g.chase.schau = 0; } return; }
    const w = (n) => pad.buttons[n]?.value || 0, an = (n) => w(n) > 0.35 || !!pad.buttons[n]?.pressed, neu = (n) => an(n) && !this.war[n], ax = pad.axes, lx = weich(ax[0]), ly = weich(ax[1]), rx = weich(ax[2] || 0, 1.6), ry = weich(ax[3] || 0, 1.6);
    const g = this.g, p = g.pursuit, C = p?.crew, i = g.input; if (!this.da) { this.da = this.zeigt = true; this.ps = /054c|dualsense|dualshock|playstation|^wireless controller/i.test(pad.id); }
    if (lx || ly || rx || ry || pad.buttons.some((_, n) => an(n))) this.zeigt = true;
    const karte = !!p?.karte?.offen, menue = !karte && this.#menue, art = menue ? 'menue' : karte ? 'karte' : !p ? 'auto' : C.mode === 'car' || C.mode === 'ride' || C.mode === 'boat' ? 'auto' : C.airKind === 'plane' ? 'flugzeug' : C.aloft ? 'heli' : 'fuss';
    if (art !== this.art) { this.los(); this.art = art; if (!menue && !karte) this.spielArt = art; this.sperre = new Set(pad.buttons.map((_, n) => n).filter(an)); if (!menue) this.#markiere(null); }   // was beim Wechsel noch gedrückt ist, zählt erst nach dem Loslassen
    for (const n of [...this.sperre]) if (!an(n)) this.sperre.delete(n);
    const h = (n) => an(n) && !this.sperre.has(n), tp = (n) => neu(n) && !this.sperre.has(n);
    if (menue) this.#imMenue(dt, tp, h, lx, ly, ry);
    else if (karte) {
      this.#taste('KeyA', lx < -0.35 || h(LINKS)); this.#taste('KeyD', lx > 0.35 || h(RECHTS)); this.#taste('KeyW', ly < -0.35 || h(HOCH)); this.#taste('KeyS', ly > 0.35 || h(RUNTER));
      this.#taste('KeyE', h(RT)); this.#taste('KeyQ', h(LT)); if (tp(A)) this.#tipp('Enter'); else if (tp(B) || tp(ZURUECK) || tp(START)) this.#tipp('Escape');
    } else {
      const film = p?.cine?.locked;
      if (tp(START)) this.#tipp('Escape');
      else if (film) { if (tp(A) || tp(B)) this.#tipp('Enter'); }
      else {
        if (p) { if (tp(ZURUECK)) this.#tipp('KeyM'); if (tp(HOCH)) this.#tipp('KeyT'); this.#taste(this.#code('enter'), h(Y)); } else if (tp(ZURUECK)) this.#tipp(this.#code('map'));
        if (tp(RUNTER)) this.#tipp(this.#code('camera'));
        this[art === 'auto' ? 'auto' : art](h, w, lx, ly, i);
        const um = h(R3), eig = !C || C.mode === 'car'; g.chase.schau = eig ? um ? Math.PI : -rx * 2.6 : 0;   // umschauen im Auto, R3 = nach hinten
        if (!eig && um !== !!this.um) { C.camYaw += Math.PI; C.dragT = 0; } this.um = !eig && um;
        if (!eig && (rx || ry)) { C.camYaw -= rx * 2.9 * dt; C.camPitch = Math.max(-0.35, Math.min(1.1, C.camPitch + ry * 1.8 * dt)); C.dragT = 0; }
      }
    }
    this.war = pad.buttons.map((_, n) => an(n));
  }
  #lenke(i, x) { if (x) { i.analogSteer = x; this.lenkt = true; } else if (this.lenkt) { i.analogSteer = null; this.lenkt = false; } }
  #laufe(i, x, y, run) { if (x || y) { i.stick = { x, y, run }; this.stick = true; } else if (this.stick) { i.stick = null; this.stick = false; } }
  // Belegung wie in GTA 6 (Standard): zu Fuß L3 rennen, A springen, B ducken, Y benutzen · Auto RT/LT, A Handbremse, L3 Nitro · Luft RT/LT hoch/runter, X/B drehen
  auto(h, w, lx, ly, i) {
    this.#lenke(i, lx); const rad = this.g.player?.streetKind === 'bike';
    this.#taste(this.#code('throttle'), h(RT)); this.#taste(this.#code('brake'), h(LT)); i.gas = h(RT) ? Math.min(1, w(RT) * 1.1) : null; i.bremse = h(LT) ? Math.min(1, w(LT) * 1.1) : null;
    this.#taste(this.#code('drs'), h(A)); this.#taste(this.#code('boost'), h(L3)); this.#taste(this.#code('horn'), h(RB)); this.#taste('Space', rad && h(RT) && ly > 0.5);   // Motorrad: Gas und Stick zurück = Wheelie
    if (!this.g.pursuit) this.#taste(this.#code('reset'), h(LINKS));
  }
  fuss(h, w, lx, ly, i) {
    if (h(L3)) this.rennt = true; if (Math.hypot(lx, ly) < 0.3) this.rennt = false; const l = Math.max(1, Math.hypot(lx, ly));
    this.#laufe(i, lx / l, -ly / l, this.rennt); this.#taste('Space', h(A)); this.#taste(this.#code('boost'), h(B)); this.#taste('KeyG', h(RT));
  }
  heli(h, w, lx, ly, i) { this.#laufe(i, this.#dreh(h, lx), -ly, false); this.#taste('Space', h(RT)); this.#taste(this.#code('boost'), h(LT)); this.#taste(this.#code('drs'), h(A)); }
  flugzeug(h, w, lx, ly, i) { this.#laufe(i, this.#dreh(h, lx), -ly, false); this.#taste(this.#code('boost'), h(RT)); }
  satz(s) { const n = this.da && this.zeigt && SATZ[s]; if (!n) return s; const u = t(n); return this.ps ? u.replace(/\b(View|LT|RT|LB|RB|A|B|X|Y)\b/g, (q) => PS[q] || q) : u; }
  #dreh(h, x) { return Math.max(-1, Math.min(1, x + (h(B) ? 1 : 0) - (h(X) ? 1 : 0))); }

  // ------------------------------------------------------------ Tastenhinweise im Spiel: mit Controller stehen dort seine Knöpfe statt M, F, T …
  #schilder(dt) {
    if ((this.schT = (this.schT || 0) - dt) > 0) return; this.schT = 0.2; const an = this.da && this.zeigt, wo = this.spielArt || 'fuss', T = { ...HINWEIS.alle, ...(this.g.pursuit ? {} : { M: null }), ...HINWEIS[wo] };
    if (this.g.paused) T.Esc = 'B';
    for (const k of document.querySelectorAll('kbd')) {
      if (k.dataset.pad && k.textContent !== k.dataset.pad) { delete k.dataset.pad; delete k.dataset.alt; }   // das Spiel hat den Text selbst neu gesetzt
      const alt = k.dataset.alt || k.textContent, neu = an ? T[alt] : null;
      if (neu) { const n = this.ps ? PS[neu] || neu : neu; if (k.dataset.pad !== n) { k.dataset.alt = alt; k.dataset.pad = n; k.textContent = n; } } else if (k.dataset.alt) { k.textContent = alt; delete k.dataset.alt; delete k.dataset.pad; }
    }
  }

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

// ganze Sätze mit Tasten darin → dasselbe für den Controller
const SATZ = {
  "Gleich springst du mit der Leertaste ab · F = vorspulen": "Gleich springst du mit A ab · Y = vorspulen",
  "Leertaste oder F": "A oder Y drücken",
  "WASD lenken, durch die Ringe · F öffnet den Schirm": "Linker Stick lenken, durch die Ringe · A öffnet den Schirm",
  "A/D lenken · W schneller runter · S bremsen": "Linker Stick: lenken · vor = schneller runter · zurück = bremsen",
  "Unten Leertaste = Schwung · in der Luft W/S Salto, A/D drehen": "Unten A = Schwung · in der Luft: linker Stick vor/zurück Salto, zur Seite drehen",
  "Shift = ducken": "B = ducken",
  "Drück F oder tippe, wenn der Zeiger im grünen Feld ist": "Drück Y, wenn der Zeiger im grünen Feld ist",
  "WASD laufen · E sprinten · Leertaste springen · Shift ducken · F einsteigen": "Linker Stick laufen · L3 rennen · A springen · B ducken · Y einsteigen",
  "Leertaste hoch · Shift runter · W vor · S zurück · A/D lenken · E Boost": "RT hoch · LT runter · linker Stick fliegen · X/B drehen · A Boost",
  "Es rollt von selbst los · S halten zum Abheben · W runter · A/D lenken · zweimal schnell A oder D: Fassrolle · Shift Boost": "Es rollt von selbst los · linker Stick zurück = abheben, vor = runter · X/B drehen · RT Boost",
  "WASD fahren · Shift Turbo · ab 2 Sternen kommen Polizeiboote": "RT Gas · LT zurück · L3 Turbo · ab 2 Sternen kommen Polizeiboote",
  "Drück F oder tippe: Bohrer an und aus. Nicht zu heiß werden lassen!": "Drück Y: Bohrer an und aus. Nicht zu heiß werden lassen!",
  "Leertaste halten zum Steigen": "RT halten zum Steigen",
  "Leertaste halten: flieg drüber": "RT halten: flieg drüber",
  "Über die Schanzen! In der Luft: S = Backflip, W = Frontflip, A/D = 360": "Über die Schanzen! In der Luft: Stick zurück = Backflip, vor = Frontflip, zur Seite = 360",
};
// Taste auf der Tastatur → Knopf am Controller (Xbox-Namen), je nachdem, was man gerade macht
const HINWEIS = {
  alle: { M: 'View', T: '✚↑', F: 'Y', Esc: '☰', C: '✚↓', G: 'RT', Maus: 'RS', Mouse: 'RS', 'A/D': 'LS', 'W/S': 'LS', R: '✚←', N: null },
  fuss: { E: 'L3', Shift: 'B', Leertaste: 'A', Space: 'A', W: 'LS ↑', S: 'LS ↓' },
  auto: { E: 'A', Shift: 'L3', Leertaste: 'RT + LS ↓', Space: 'RT + LS ↓', W: 'RT', S: 'LT', A: 'LS ←', D: 'LS →', H: 'RB' },
  heli: { E: 'A', Shift: 'LT', Leertaste: 'RT', Space: 'RT' },
  flugzeug: { S: 'LS ↓', W: 'LS ↑', Shift: 'RT' },
};
const PS = { A: '✕', B: '○', X: '□', Y: '△', LT: 'L2', RT: 'R2', LB: 'L1', RB: 'R1', View: 'Touchpad', '☰': 'Options', 'RT + LS ↓': 'R2 + LS ↓' };

export const CONTROLLER_HILFE = [
  ['Auto', 'RT Gas · LT Bremse · linker Stick lenken · A Handbremse/Drift · L3 Nitro · RB Hupe · Y aussteigen'],
  ['Zu Fuß', 'Linker Stick laufen · L3 rennen · A springen · B ducken · Y benutzen · RT Münze werfen'],
  ['Hubschrauber', 'RT hoch · LT runter · linker Stick fliegen · X/B drehen · A Boost'],
  ['Flugzeug', 'Linker Stick zurück = hoch, vor = runter · X/B drehen · RT Boost'],
  ['Überall', 'Rechter Stick umschauen · R3 nach hinten schauen · Kreuz hoch Handy · Kreuz runter Kamera · View Karte · Menü-Taste Pause'],
  ['PlayStation', 'A = ✕ · B = ○ · X = □ · Y = △ · RT/LT = R2/L2 · RB = R1 · View = Touchpad'],
];
