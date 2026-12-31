import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildFigure, person } from './Figure.js?v=20261231131609';
import { writeSave } from '../utils/storage.js?v=20261231131609';
import { buildPlane } from './Flieger.js?v=20261231131609';
import { MEHR, Pizza, Rennen, Kart, Skate, Zip, Helme, Auftraege } from './AktivMehr.js?v=20261231131609';

// Aktivitäten in Apex City: Taxi fahren, Körbe werfen, Jetski-Rennen, Fallschirm. Jede hat einen Ort mit Ring, einen Rekord und ein paar Coins.
const T = THREE, V = new T.Vector3();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), klemm = (x, a, b) => Math.max(a, Math.min(b, x)), weich = (a) => { a = klemm(a, 0, 1); return a * a * (3 - 2 * a); };
const zeit = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
const bunt = (g, c) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); const q = new T.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = q.r; a[i + 1] = q.g; a[i + 2] = q.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; };
export const KORB = { x: 75, z: -20, y: 3.05 };   // Ring im Stadtpark, Feld davor (Richtung -z). Aussehen: PARK.korb in Orte.js

export const AKTIV = [
  { id: 'taxi', icon: '🚕', name: 'Taxi fahren', col: '#f2b21c', weg: [-100, 60], text: 'Taxi fahren' },
  { id: 'korb', icon: '🏀', name: 'Basketball', col: '#ff7a1a', fest: [75, -27.5, 0], text: 'Körbe werfen' },
  { id: 'jet', icon: '🌊', name: 'Jetski', col: '#19c3ff', text: 'Jetski-Rennen fahren' },
  { id: 'schirm', icon: '🪂', name: 'Fallschirm', col: '#7dff5a', weg: [-620, 120], text: 'Fallschirm springen' },
  ...MEHR,
];

export class Aktiv {
  constructor(welt) {
    this.W = welt; this.P = welt.P; this.g = welt.g; this.an = null; this.group = new T.Group(); this.group.name = 'Aktiv'; welt.L.group.add(this.group);
    const e = this.el = document.createElement('div'); e.className = 'sta akt'; e.innerHTML = '<b></b><span></span><small></small>'; this.P.el.appendChild(e);
    const b = this.bar = document.createElement('div'); b.className = 'akt-bar'; b.innerHTML = '<i></i><u></u>'; this.P.el.appendChild(b);
    this.spiele = { taxi: new Taxi(this), korb: new Korb(this), jet: new Jet(this), schirm: new Schirm(this), pizza: new Pizza(this), rennen: new Rennen(this), kart: new Kart(this), skate: new Skate(this), zip: new Zip(this) }; this.auftraege = new Auftraege(this); this.helme = new Helme(this);
    // leuchtende Säule am Ziel und Pfeil über dem Kopf
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { k: { value: 1 }, c: { value: new T.Color('#ffd23a') } }, vertexShader: 'varying float h; void main(){ h = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float h; uniform vec3 c; uniform float k; void main(){ gl_FragColor = vec4(c * 1.6, 0.62 * k * pow(clamp(1.0 - h, 0.0, 1.0), 1.6)); }' });
    this.saeule = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0), m); this.saeule.visible = false; this.group.add(this.saeule);
    const f = new T.Shape(); f.moveTo(0, 0.8); f.lineTo(0.55, -0.1); f.lineTo(0.2, -0.1); f.lineTo(0.2, -0.7); f.lineTo(-0.2, -0.7); f.lineTo(-0.2, -0.1); f.lineTo(-0.55, -0.1); f.closePath();
    this.pfeil = new T.Mesh(new T.ExtrudeGeometry(f, { depth: 0.14, bevelEnabled: false }).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: '#ffd23a', depthTest: false, transparent: true, opacity: 0.92 })); this.pfeil.renderOrder = 20; this.pfeil.visible = false; this.group.add(this.pfeil); this.memo = {};
  }
  get rekorde() { return this.g.save.aktiv ||= {}; }
  start(id) {
    const P = this.P, C = P.crew, S = this.spiele[id]; if (this.an || P.life.fading || !['foot', 'car'].includes(C.mode) || C.entering) return;
    if (id === 'jet' && P.duo) { P.banner('GERADE NUR ALLEIN', 'Jetski fährt man im Moment ohne Freund', 2.4); return; }
    P.life.fade(() => { this.auto = C.mode === 'car' ? C.car : null; if (C.mode === 'car') C.exitCar(); this.punkte = 0; this.freundWert = null; this.t = 0; if (S.los() === false) return; this.an = S; this.id = id; P.el.classList.add('sta-an'); this.el.classList.add('an'); });
  }
  // Spiel vorbei: Rekord, Coins, Anzeige weg
  fertig(titel, text, wert, coins, klein = false) {
    const R = this.rekorde, neu = wert > 0 && (R[this.id] == null || (klein ? wert < R[this.id] : wert > R[this.id])); if (neu) R[this.id] = wert;
    if (coins > 0) this.g.wallet.add(coins, AKTIV.find((a) => a.id === this.id).name); writeSave(this.g.save); this.melde(wert, 1); if (!['taxi', 'pizza'].includes(this.id) && wert > 0) this.zaehl(this.id, wert);
    this.P.banner(titel, `${text}${coins > 0 ? ` · +${coins} Coins` : ''}${neu ? ' · REKORD' : ''}`, 4.2); if (neu) this.g.audio.fanfare?.(); this.ende();
  }
  ende() { if (!this.an) return; const S = this.an; this.an = null; this.el.classList.remove('an'); this.bar.classList.remove('an'); this.P.el.classList.remove('sta-an'); this.saeule.visible = this.pfeil.visible = false; this.punkt = null; S.weg?.(); }
  zaehl(id, n = 1) { this.auftraege.zaehl(id, n); }
  zeig(a, b, c) { const E = this.el.children; [a, b, this.freundWert != null && this.P.duo ? `${this.P.duo.name}: ${this.freundWert}` : c].forEach((t, i) => { t = String(t ?? ''); if (E[i].textContent !== t) E[i].textContent = t; }); }
  melde(wert, fertig = 0) { this.P.duo?.send?.('akt', this.id, Math.round(wert * 10) / 10, fertig); }
  freund(a) { if (typeof a[0] !== 'string' || !Number.isFinite(+a[1])) return; const A = AKTIV.find((q) => q.id === a[0]); if (!A) return; if (this.an && this.id === a[0]) this.freundWert = klemm(+a[1], 0, 9999); else if (a[2]) this.P.banner(`${this.P.duo?.name || 'Freund'}: ${klemm(+a[1], 0, 9999)}`, A.name, 2.4); }
  // Ziel zeigen: Säule und Pfeil (auf der Straße entlang des Wegs)
  zielAn(x, z, r = 3, col = '#ffd23a', y = 0, h = 26) { this.punkt = { x, z, r }; this.saeule.visible = true; this.saeule.position.set(x, y, z); this.saeule.scale.set(r, h, r); this.saeule.material.uniforms.c.value.set(col); this.pfeil.material.color.set(col); }
  zeigPfeil(strasse, hoch = 3) {
    const p = this.P.player.physics.position, q = this.punkt; if (!q) { this.pfeil.visible = false; return 0; } const d = Math.hypot(q.x - p.x, q.z - p.z); let x = q.x, z = q.z;
    if (strasse && d > 45) { const f = this.P.player.physics.forward, r = this.P.city.net.route(p.x, p.z, q.x, q.z, 34, this.memo, f.x, f.z); x = r.x; z = r.z; }
    this.pfeil.visible = d > 7; this.pfeil.position.set(p.x, p.y + hoch + Math.sin(this.t * 4) * 0.08, p.z); const w = Math.atan2(x - p.x, z - p.z); this.pfeil.rotation.y += wrap(w - this.pfeil.rotation.y) * 0.2; return d;
  }
  action() { return this.an ? this.an.action?.() || null : this.spiele.zip.nah(); }
  get lenkt() { return !!this.an?.oben; }
  update(dt) {
    this.spiele.zip.sicht(); if (this.nachlauf) this.nachlauf = this.nachlauf.filter((f) => f(dt)); if (dt) this.helme.update(dt); if (!this.an || !dt) return; if (this.P.over) { this.ende(); return; }
    { const c = this.g.camera.position, s = this.saeule; s.material.uniforms.k.value = weich((Math.hypot(c.x - s.position.x, c.z - s.position.z) - s.scale.x * 1.2) / 9); }   // steht man davor, wird die Säule durchsichtig
    this.t += dt; this.an.update(dt); if (this.an && Math.floor(this.t) !== this.sek) { this.sek = Math.floor(this.t); if (this.P.duo) this.melde(this.punkte); }
  }
  spaeter(fn) { (this.nachlauf ||= []).push(fn); }
  draw(x, H, k) { const q = this.an && this.punkt; if (!q) return; x.fillStyle = '#ffd23a'; x.strokeStyle = '#1a1204'; x.lineWidth = 1.5; x.beginPath(); x.arc((q.x + H) * k, (q.z + H) * k, 5, 0, 7); x.fill(); x.stroke(); }
  dispose() { this.auftraege.weg = true; this.ende(); this.el.remove(); this.bar.remove(); }
}

// ------------------------------------------------------------ Taxi: Leute abholen und pünktlich hinbringen
class Taxi {
  constructor(A) { this.A = A; this.P = A.P; this.n = 0; }
  los() {
    const P = this.P, C = P.crew, S = P.city, o = this.A.W.orte.find((q) => q.id === 'taxi'), q = S.nearest(o.x, o.z), a = S.net.at(q.e, q.s, -2.6);
    this.car = C.klau.neu('t', new T.Color('#f2b21c'), a.x, a.z, a.yaw); C.enterCar(this.car); this.fahrten = 0; this.coins = 0; this.gast ||= [3, 7, 12, 18].map((k, i) => { const f = buildFigure(person(k, 'guest', i % 2 === 0)); f.root.visible = false; this.A.group.add(f.root); return f; }); this.neu();
    P.banner('TAXI', 'Hol die Leute ab und bring sie pünktlich ans Ziel', 3);
  }
  platz(min, max) {
    const S = this.P.city, p = this.car.physics.position; let b = null;
    for (let i = 0; i < 160; i++) { const q = S.net.randomSpot(16); if (q.e.w > 15) continue; const sd = Math.random() < 0.5 ? 1 : -1, a = S.net.at(q.e, q.s, sd * (q.e.w / 2 + 1.5)), d = Math.hypot(a.x - p.x, a.z - p.z); if (a.z < -330 || Math.abs(a.x) > 560 || a.z > 505 || !S.isFree(a.x, a.z, 0.5) || S.waterAt(a.x, a.z)) continue; b = { x: a.x, z: a.z, d }; if (d > min && d < max) return b; } return b;
  }
  neu() { const z = this.platz(70, 260); this.f = this.gast[this.n++ % 4]; this.f.root.visible = true; this.f.root.position.set(z.x, 0, z.z); this.stufe = 'hin'; this.A.zielAn(z.x, z.z, 2.4, '#ffd23a'); this.zorn = 0; }
  action() { return Math.abs(this.car.physics.speed) < 5 && this.stufe === 'hin' && !(this.nah < 12) ? { text: 'Feierabend machen', go: () => this.schluss() } : { text: '', go() {} }; }
  schluss() { if (this.fahrten) this.A.fertig('FEIERABEND', `${this.fahrten} Fahrten · ${this.coins} Coins verdient`, this.fahrten, 0); else this.A.ende(); }
  tuer(k) { const ph = this.car.physics, s = Math.sin(ph.yaw), c = Math.cos(ph.yaw), r = this.seite * k; return [ph.position.x + r * c - 0.4 * s, ph.position.z - r * s - 0.4 * c]; }
  update(dt) {
    const A = this.A, P = this.P, C = P.crew, f = this.f, r = f.root; if (C.mode !== 'car' || C.car !== this.car) { this.schluss(); return; }
    const ph = this.car.physics, d = this.nah = A.zeigPfeil(true, 2.6), v = Math.abs(ph.speed), p = ph.position; this.zeitT = (this.zeitT || 0) + dt;
    const stoss = Math.hypot(ph.velocity.x - (this.vx || 0), ph.velocity.z - (this.vz || 0)); this.vx = ph.velocity.x; this.vz = ph.velocity.z;
    if (this.stufe === 'hin') {
      const w = Math.atan2(p.x - r.position.x, p.z - r.position.z); if (d < 60) r.rotation.y += wrap(w - r.rotation.y) * Math.min(1, dt * 5); f.animate(dt, 0, d < 60 ? 'handsUp' : null); A.zeig('Taxi', `Fahrten ${this.fahrten}`, `${Math.round(d)} m`);
      if (d < 12 && v < 2) { this.stufe = 'ein'; this.t = 0; this.von = [r.position.x, r.position.z]; const q = r.position, s = Math.sin(ph.yaw), c = Math.cos(ph.yaw); this.seite = (q.x - p.x) * c - (q.z - p.z) * s > 0 ? 1 : -1; this.car.frozen = true; A.saeule.visible = false; }
    } else if (this.stufe === 'ein') {
      this.t += dt; const [x, z] = this.tuer(1.25), l = Math.hypot(x - this.von[0], z - this.von[1]), T0 = Math.max(0.5, l / 3), k = Math.min(1, this.t / T0); r.position.set(this.von[0] + (x - this.von[0]) * k, 0, this.von[1] + (z - this.von[1]) * k); r.rotation.y = k < 1 ? Math.atan2(x - this.von[0], z - this.von[1]) : ph.yaw; f.animate(dt, k < 1 ? 3 : 0, k < 1 ? null : 'carIn'); A.pfeil.visible = false;
      if (this.t > T0 + 0.5) { r.visible = false; this.car.frozen = false; A.g.audio.tuer?.(false); const z2 = this.platz(220, 620); A.zielAn(z2.x, z2.z, 3, '#5affa0'); this.ziel = z2; this.weg = this.laenge(p, z2); this.rest = 9 + this.weg / 12.5; this.stufe = 'fahrt'; P.banner('LOS GEHT’S', `${Math.round(this.weg)} m · ${Math.round(this.rest)} Sekunden Zeit`, 2.2); }
    } else if (this.stufe === 'fahrt') {
      this.rest -= dt; if (stoss > 5 && this.zeitT > 1) { this.zorn++; this.zeitT = 0; P.banner('AUA!', 'Fahr vorsichtiger, sonst gibt es kein Trinkgeld', 1.4); }
      A.zeig(this.rest > 0 ? zeit(this.rest) : 'Zu spät', `Fahrten ${this.fahrten}`, `${Math.round(d)} m`);
      if (d < 12 && v < 2) {
        const tip = (this.rest > 0 ? 3 : 0) + (this.zorn ? 0 : 2), c = 3 + Math.min(5, Math.round(this.weg / 130)) + tip; this.fahrten++; A.punkte = this.fahrten; this.coins += c; A.g.wallet.add(c, 'Taxi'); A.zaehl('taxi'); A.g.audio.coin?.();
        P.banner(tip === 5 ? 'PERFEKTE FAHRT' : tip ? 'DANKE!' : 'NA JA …', `+${c} Coins${tip ? ` · davon ${tip} Trinkgeld` : ''}`, 2.4); this.raus(); this.neu();
      }
    }
  }
  laenge(a, b) { const N = this.P.city.net, m = {}; let x = a.x, z = a.z, l = 0; for (let i = 0; i < 60; i++) { const r = N.route(x, z, b.x, b.z, 30, m); l += Math.hypot(r.x - x, r.z - z); if (r.end || Math.hypot(b.x - r.x, b.z - r.z) < 12) return l + Math.hypot(b.x - r.x, b.z - r.z); x = r.x; z = r.z; } return Math.hypot(b.x - a.x, b.z - a.z) * 1.35; }
  raus() {   // Fahrgast steigt aus und geht zum Gehweg
    const f = this.f, r = f.root, ph = this.car.physics, s = Math.sin(ph.yaw), c = Math.cos(ph.yaw), q = this.ziel; this.seite = (q.x - ph.position.x) * c - (q.z - ph.position.z) * s > 0 ? 1 : -1; const [x, z] = this.tuer(1.3); r.position.set(x, 0, z); r.visible = true; let t = 0; this.A.g.audio.tuer?.(true);
    this.A.spaeter((dt) => { t += dt; const dx = q.x - r.position.x, dz = q.z - r.position.z, d = Math.hypot(dx, dz); if (this.f === f && t > 0.1 && this.stufe !== 'fahrt') return false; if (d > 0.4) { r.rotation.y = Math.atan2(dx, dz); r.position.x += dx / d * 1.6 * dt; r.position.z += dz / d * 1.6 * dt; f.animate(dt, 1.6); } else f.animate(dt, 0, t < 8 ? 'handsUp' : null); if (t > 14) { r.visible = false; return false; } return true; });
  }
  weg() { if (this.car) this.car.frozen = false; for (const f of this.gast || []) f.root.visible = false; }
}

// ------------------------------------------------------------ Basketball: 60 Sekunden, im richtigen Moment werfen
class Korb {
  constructor(A) { this.A = A; this.P = A.P; }
  #ball() {
    if (this.ball) return; const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#d9692a'; x.fillRect(0, 0, 256, 128); for (let i = 0; i < 1500; i++) { x.fillStyle = i % 2 ? 'rgba(120,45,10,.28)' : 'rgba(255,180,120,.22)'; x.fillRect(Math.random() * 256, Math.random() * 128, 1.5, 1.5); } x.strokeStyle = '#1c1310'; x.lineWidth = 3; for (const u of [0, 64, 128, 192, 256]) { x.beginPath(); x.moveTo(u, 0); x.lineTo(u, 128); x.stroke(); } x.beginPath(); x.moveTo(0, 64); x.lineTo(256, 64); x.stroke();
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; this.ball = new T.Mesh(new T.SphereGeometry(0.13, 20, 14), new T.MeshStandardMaterial({ map: t, roughness: 0.75 })); this.ball.castShadow = true; this.A.group.add(this.ball); this.v = new T.Vector3();
  }
  los() {
    this.#ball(); const C = this.P.crew, w = C.walker.physics; this.rest = 60; this.fliegt = 0; this.serie = 0; this.ball.visible = true; w.reset(V.set(KORB.x, 0, KORB.z - 4.6), 0); C.lastX = w.position.x; C.lastZ = w.position.z; C.camYaw = 0; C.camPitch = 0.05; C.jy = 0; this.A.bar.classList.add('an');
    this.P.banner('60 SEKUNDEN', 'Wirf, wenn der Strich im grünen Feld ist. Von weiter weg gibt es 3 Punkte', 3.4);
  }
  get weite() { const p = this.P.crew.walker.physics.position; return Math.hypot(p.x - KORB.x, p.z - KORB.z); }
  action() { return this.fliegt || this.P.crew.busy ? { text: '', go() {} } : { text: 'Werfen', go: () => this.wurf() }; }
  wurf() {
    const C = this.P.crew, w = C.walker.physics, p = w.position, d = this.weite; if (d > 13) { this.P.banner('ZU WEIT WEG', 'Geh näher an den Korb', 1.2); return; }
    const e = (this.nadel - 0.5) / this.gut, dx = KORB.x - p.x, dz = KORB.z - p.z, l = d || 1; this.drei = d > 6.2; w.yaw = Math.atan2(dx, dz); C.busy = true; C.busyPose = 'handsUp'; this.arm = 0.45;
    this.rein = Math.abs(e) < 1 || Math.abs(e) < 1.7 && Math.random() < 0.3; this.sauber = Math.abs(e) < 0.45; const f = this.rein ? 0 : klemm(e * 0.24, -0.9, 0.9) + (e > 0 ? 0.12 : -0.12), tx = KORB.x + dx / l * f, tz = KORB.z + dz / l * f, t = this.T = 0.75 + d * 0.045;
    this.ball.position.set(p.x + dx / l * 0.3, 2.15, p.z + dz / l * 0.3); this.v.set((tx - this.ball.position.x) / t, (KORB.y + 0.05 - this.ball.position.y + 4.9 * t * t) / t, (tz - this.ball.position.z) / t); this.fliegt = 1; this.ft = 0; this.A.g.audio.wusch?.(0.4);
  }
  update(dt) {
    const A = this.A, C = this.P.crew, w = C.walker.physics, p = w.position, d = this.weite, b = this.ball; if (C.mode !== 'foot' || d > 24) { this.schluss(); return; }
    this.rest -= dt; this.gut = Math.max(0.07, 0.15 - d * 0.0075); this.nt = (this.nt || 0) + dt * (2.5 + d * 0.16); this.nadel = 0.5 + 0.5 * Math.sin(this.nt); A.bar.children[0].style.cssText = `left:${(50 - this.gut * 100).toFixed(1)}%;width:${(this.gut * 200).toFixed(1)}%`; A.bar.children[1].style.left = `${(this.nadel * 100).toFixed(1)}%`; A.bar.classList.toggle('aus', !!this.fliegt);
    if (this.arm > 0 && (this.arm -= dt) <= 0) { C.busy = false; C.busyPose = null; }
    if (this.fliegt === 1) {
      this.ft += dt; this.v.y -= 9.8 * dt; b.position.addScaledVector(this.v, dt); b.rotation.x -= dt * 9;
      if (this.ft >= this.T) {
        this.fliegt = 2; this.ft = 0; if (this.rein) { const n = this.drei ? 3 : 2; A.punkte += n; this.serie++; b.position.set(KORB.x, KORB.y, KORB.z); this.v.set(0, -2.4, 0); A.g.audio.coin?.(); this.P.banner(this.sauber ? 'PERFEKT!' : `+${n}`, this.serie > 2 ? `${this.serie} Treffer hintereinander` : '', 0.9); }
        else { this.serie = 0; A.g.audio.crash?.(0.12); this.v.set((Math.random() - 0.5) * 3, 2.2, (this.v.z > 0 ? -1 : 1) * (1.2 + Math.random() * 1.6)); }
      }
    } else if (this.fliegt === 2) { this.ft += dt; this.v.y -= 9.8 * dt; b.position.addScaledVector(this.v, dt); b.rotation.x -= dt * 5; if (b.position.y < 0.15) { b.position.y = 0.15; this.v.y = Math.abs(this.v.y) * 0.62; this.v.x *= 0.8; this.v.z *= 0.8; } if (this.ft > (this.rein ? 0.85 : 1.15)) this.fliegt = 0; }
    else {   // Ball in der Hand oder dribbeln
      const s = Math.sin(w.yaw), c = Math.cos(w.yaw), lauf = w.speed > 0.7, y = lauf ? 0.15 + Math.abs(Math.cos(this.nt * 2.6)) * 0.85 : 1.14; b.position.set(p.x + s * 0.42 - c * (lauf ? 0.3 : 0.05), p.y + y, p.z + c * 0.42 + s * (lauf ? 0.3 : 0.05));
      if (this.rest <= 0) { this.schluss(); return; }
    }
    A.zeig(`${A.punkte} Punkte`, zeit(Math.ceil(this.rest)), A.rekorde.korb ? `Rekord ${A.rekorde.korb}` : '');
  }
  schluss() { const n = this.A.punkte; this.A.fertig('ZEIT IST UM', `${n} Punkte`, n, Math.min(15, Math.round(n / 3))); }
  weg() { const C = this.P.crew; this.ball.visible = false; C.busy = false; C.busyPose = null; this.arm = 0; }
}

// ------------------------------------------------------------ Jetski: durch die Bojen-Tore am Strand, gegen die Zeit
function jetForm(col) {
  // Rumpf aus Querschnitten [z, halbe Breite, Kiel, Knick, Bordwand oben, Trittfläche], jeder Streifen für sich glatt
  const S = [[-1.55, 0.5, 0.05, 0.16, 0.46, 0.3], [-0.9, 0.57, -0.1, 0.12, 0.5, 0.29], [-0.1, 0.6, -0.15, 0.1, 0.54, 0.29], [0.45, 0.57, -0.13, 0.13, 0.6, 0.34], [0.9, 0.46, -0.06, 0.2, 0.66, 0.66], [1.35, 0.28, 0.08, 0.33, 0.7, 0.7], [1.72, 0.05, 0.38, 0.52, 0.7, 0.7]];
  const quer = ([, w, k, c, d, f]) => [[0, k], [w * 0.9, c], [w, c + 0.09], [w * 0.97, d - 0.07], [w * 0.88, d], [w * 0.74, d], [w * 0.68, f], [0, f]], l = [], B = (g, c) => l.push(bunt(g, c));
  const loft = (Q, farbe) => { for (const q of [1, -1]) for (let n = 0; n < Q[0].length - 1; n++) { const v = [], ix = []; Q.forEach((R, i) => { for (const a of [0, 1]) v.push(R[n + a][0] * q, R[n + a][1], R.z); if (i) { const o = i * 2; ix.push(...(q > 0 ? [o - 2, o - 1, o, o - 1, o + 1, o] : [o - 2, o, o - 1, o - 1, o, o + 1])); } }); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); g.setIndex(ix); g.computeVertexNormals(); B(g, farbe[n]); } };
  loft(S.map((q) => Object.assign(quer(q), { z: q[0] })), ['#f4f6f8', '#f4f6f8', col, col, '#23262d', '#23262d', '#33373f']);
  B(new T.BoxGeometry(0.96, 0.32, 0.03).translate(0, 0.25, -1.54), '#e2e5ea'); B(new T.CylinderGeometry(0.11, 0.13, 0.22, 16).rotateX(Math.PI / 2).translate(0, 0.14, -1.6), '#23262d');
  // Verkleidung vorn, Sitz, Lenker
  const V2 = [[0.1, 0.17, 0.72], [0.3, 0.21, 0.92], [0.55, 0.24, 0.98], [0.9, 0.22, 0.88], [1.3, 0.13, 0.76], [1.62, 0.03, 0.7]]; loft(V2.map(([z, w, y]) => Object.assign([[w * 1.25, 0.3], [w * 1.1, y - 0.12], [w * 0.7, y], [0, y + 0.03]], { z })), [col, '#f4f6f8', '#f4f6f8']);
  B(new T.CapsuleGeometry(0.17, 1.0, 6, 16).rotateX(Math.PI / 2).scale(1, 0.62, 1).translate(0, 0.64, -0.62), '#1b1d22'); B(new T.BoxGeometry(0.27, 0.34, 1.2).translate(0, 0.45, -0.62), '#f4f6f8'); B(new T.CapsuleGeometry(0.15, 0.2, 4, 14).rotateX(Math.PI / 2).scale(1, 0.6, 1).translate(0, 0.73, -1.12), col);
  B(new T.CylinderGeometry(0.045, 0.06, 0.3, 12).rotateX(-0.45).translate(0, 1.0, 0.22), '#23262d'); B(new T.CylinderGeometry(0.022, 0.022, 0.8, 10).rotateZ(Math.PI / 2).translate(0, 1.1, 0.14), '#4a4e57'); for (const q of [-1, 1]) { B(new T.CylinderGeometry(0.034, 0.034, 0.17, 12).rotateZ(Math.PI / 2).translate(q * 0.36, 1.1, 0.14), '#101114'); B(new T.BoxGeometry(0.11, 0.08, 0.05).translate(q * 0.36, 0.99, 0.62), '#23262d'); B(new T.CylinderGeometry(0.018, 0.018, 0.2, 8).rotateZ(Math.PI / 2).translate(q * 0.28, 0.98, 0.62), '#4a4e57'); }
  B(new T.SphereGeometry(0.22, 18, 8, 0, 6.3, 0, 1.2).scale(1, 0.75, 0.35).rotateX(-0.5).translate(0, 0.98, 0.52), '#25313d'); const G = new T.Group(), m = new T.Mesh(mergeGeometries(l), new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.05, clearcoat: 0.8, clearcoatRoughness: 0.12, side: T.DoubleSide })); m.castShadow = true; G.add(m); return G;
}
class Jet {
  constructor(A) { this.A = A; this.P = A.P; }
  // Startplatz: Ufer mit Wasser davor; Tore im Meer
  plan() {
    const B = this.P.crew.boats, C = this.P.city; if (!B) return null; if (this.kurs) return this.kurs;
    for (const x of [40, 60, 20, 90, -20, 130, -60, 200]) for (let z = 520; z < 640; z += 1) {
      if (!B.water(x, z, 2.2)) continue; const land = B.land({ x, z }); if (!land) break; const L = []; const tor = (a, b) => { let zz = b; for (let k = 0; k < 14 && !B.water(a, zz, 10); k++) zz += 6; L.push([a, zz]); };
      for (let i = 0; i < 8; i++) tor(x + 48 + i * 46, z + 34 + Math.sin(i * 2) * 20); tor(x + 440, z + 92); for (let i = 7; i >= 0; i -= 1) tor(x + 20 + i * 50, z + 118 + Math.sin(i * 2.2) * 20); tor(x + 4, z + 40); return (this.kurs = { x, z, land, L });
    } return null;
  }
  los() {
    const P = this.P, C = P.crew, K = this.plan(), B = C.boats; if (!K) { P.banner('GERADE NICHT', 'Hier geht es im Moment nicht', 2); return false; }
    if (!this.b) { const c = P.game.playerCarInfo().colors || {}, G = jetForm(c.primary || '#e0342b'), f = this.f = buildFigure({ shirt: c.primary || '#c22a4a', trim: c.accent || '#ffffff', kind: 'driver', zivil: 1 }); f.root.position.set(0, 0.28, -0.5); G.add(f.root); this.b = B.jet(G); this.#bojen(K); }
    this.b.object.visible = true; this.tore.visible = true; if (!B.own.includes(this.b)) B.own.push(this.b); this.b.physics.reset(V.set(K.x, -1.55, K.z + 3), Math.PI / 2 * 0.6); this.b.ers = 1; C.enterBoat(this.b); C.camYaw = this.b.physics.yaw; this.i = 0; this.zeit = -3.2; this.strafe = 0; this.zahl = 9; this.#naechstes();
  }
  #bojen(K) {
    const L = K.L, g = mergeGeometries([bunt(new T.CylinderGeometry(0.55, 0.75, 0.9, 14), '#ffffff'), bunt(new T.ConeGeometry(0.55, 1.5, 14).translate(0, 1.2, 0), '#ffffff'), bunt(new T.TorusGeometry(0.76, 0.14, 8, 18).rotateX(Math.PI / 2).translate(0, -0.1, 0), '#ffffff')]), m = this.tore = new T.InstancedMesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), L.length * 2), M = new T.Matrix4();
    this.T = L.map(([x, z], i) => { const a = L[i - 1] || [K.x, K.z], b = L[i + 1] || [2 * x - a[0], 2 * z - a[1]], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, t = { x, z, dx: dx / l, dz: dz / l }; for (const s of [0, 1]) { const q = s ? 7 : -7; m.setMatrixAt(i * 2 + s, M.makeTranslation(x - t.dz * q, -1.35, z + t.dx * q)); m.setColorAt(i * 2 + s, new T.Color(s ? '#ff3b30' : '#22c55e')); } return t; }); m.frustumCulled = false; this.A.group.add(m);
  }
  #naechstes() { const t = this.T[this.i]; if (t) this.A.zielAn(t.x, t.z, 2.2, '#19e3ff', -1.5, 18); }
  action() { return Math.abs(this.b.physics.speed) < 5 && this.zeit > 1 ? { text: 'Aufhören', go: () => this.A.ende() } : { text: '', go() {} }; }
  update(dt) {
    const A = this.A, P = this.P, C = P.crew, ph = this.b.physics, p = ph.position; if (C.mode !== 'boat' || C.boats.active !== this.b) { A.ende(); return; } this.zeit += dt; this.f.animate(dt, 0, 'steer'); C.boats.sperre = this.zeit < 0;
    if (this.zeit < 0) { const k = Math.ceil(-this.zeit); if (k !== this.zahl && k <= 3) { this.zahl = k; P.banner(String(k), '', 0.8); A.g.audio.coin?.(); } } else if (this.zahl) { this.zahl = 0; P.banner('LOS!', '', 1); A.g.audio.go?.(); }
    const t = this.T[this.i], vor = (p.x - t.x) * t.dx + (p.z - t.z) * t.dz, quer = Math.abs((p.x - t.x) * -t.dz + (p.z - t.z) * t.dx);
    if (vor > 0 && vor < 14 && this.war < 0.01 && quer < 30) { const ok = quer < 7.4; if (ok) { A.g.audio.coin?.(); } else { this.strafe += 3; P.banner('TOR VERPASST', '+3 Sekunden', 1.1); } this.i++; A.punkte = this.i; this.war = 1; if (this.i >= this.T.length) { const s = +(this.zeit + this.strafe).toFixed(1); A.fertig('IM ZIEL', `${s.toFixed(1).replace('.', ',')} Sekunden`, s, s < 41 ? 14 : s < 52 ? 10 : 6, true); return; } this.#naechstes(); } else this.war = vor;
    A.zeig(`Tor ${this.i}/${this.T.length}`, `${Math.max(0, this.zeit + this.strafe).toFixed(1).replace('.', ',')} s`, A.rekorde.jet ? `Rekord ${String(A.rekorde.jet).replace('.', ',')} s` : ''); A.zeigPfeil(false, 2.6);
  }
  weg() {   // zurück ans Ufer
    const C = this.P.crew, K = this.kurs; if (C.boats) C.boats.sperre = false; const auf = C.mode === 'boat' && C.boats.active === this.b; this.tore.visible = false; if (auf && !this.P.over) this.P.life.fade(() => { this.b.physics.reset(V.set(K.x, -1.55, K.z), 0); C.exitBoat(); this.b.object.visible = false; }); else this.b.object.visible = false; C.boats.own = C.boats.own.filter((q) => q !== this.b);
  }
}

// ------------------------------------------------------------ Fallschirm: mit dem Flugzeug hoch, abspringen, im Kreis landen
const ZIEL = [-500, 20], HOCH = 620, BAHN = 220, SITZ = [1.0, 0.92, 2.95], LINKS = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI / 2);
// Freund fliegt gerade hoch: sein Flugzeug um ihn herum zeigen (b = Ort und Blickrichtung der Figur, sie schaut zur linken Tür raus)
export function springerFlug(D, b, dt) {
  const m = D.springer; if (!b) { if (m) m.group.visible = false; return; } const n = D.springer ||= (() => { const q = buildPlane({ stripe: '#19a7ff' }); D.P.game.scene.add(q.group); return q; })(), G = n.group, y = b.yaw - Math.PI / 2, s = Math.sin(y), c = Math.cos(y);
  G.visible = true; G.rotation.set(0, y, 0); G.position.set(b.position.x - SITZ[0] * c - SITZ[2] * s, b.position.y - SITZ[1], b.position.z + SITZ[0] * s - SITZ[2] * c); n.pose(dt, G.position.y, 0, 0, false); n.turn(dt, 1);
}
// Gleitschirm mit Leinen (für dich und deinen Freund)
function schirmBau() {
    const G = new T.Group(), N = 9, B = 3.7, col = ['#ff3b5c', '#ffd23a', '#ffffff'], teile = [];
    for (let i = 0; i < N; i++) { const a0 = -0.62 + i * 1.24 / N, a1 = a0 + 1.24 / N, g = new T.BufferGeometry(), p = [], q = (a, z, y) => [Math.sin(a) * 6 * B / 3.7, 6.6 + Math.cos(a) * 6 - 6 + y, z]; const e = [[a0, 1.3, 0.05], [a1, 1.3, 0.05], [a1, 0.6, 0.42], [a0, 0.6, 0.42], [a1, -1.4, 0.05], [a0, -1.4, 0.05]].map((v) => q(...v)), u = [[a0, 1.3, -0.12], [a1, 1.3, -0.12], [a1, -1.4, 0], [a0, -1.4, 0]].map((v) => q(...v)); for (const [a, b, c, d] of [[e[0], e[1], e[2], e[3]], [e[3], e[2], e[4], e[5]], [u[3], u[2], u[1], u[0]]]) p.push(...a, ...b, ...c, ...a, ...c, ...d); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); teile.push(bunt(g, col[i % 3])); }
    const m = new T.Mesh(mergeGeometries(teile), new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.7 })); m.castShadow = true; G.add(m); const l = []; for (let i = 0; i <= N; i += 1.5) for (const z of [1.2, -1.2]) { const a = -0.62 + i * 1.24 / N; l.push(Math.sin(a) * 6, 0.6 + Math.cos(a) * 6, z, (a < 0 ? -1 : 1) * 0.24, 1.55, 0); } const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(l, 3)); G.add(new T.LineSegments(lg, new T.LineBasicMaterial({ color: '#e8ecf4' }))); return G;
}
// Der Schirm über dem Freund, solange er daran hängt
export function freundSchirm(D, b, dt) {
  const m = D.schirm; if (!b) { if (m) { m.visible = false; m.userData.k = 0; } return; } const G = m || (D.schirm = schirmBau()); if (!m) { D.P.game.scene.add(G); G.userData.k = 0; } const k = G.userData.k = Math.min(1, G.userData.k + dt * 1.4), q = weich(k);
  G.visible = true; G.position.copy(b.position); G.rotation.set(0, b.yaw, 0); G.scale.set(0.15 + 0.85 * q, 0.4 + 0.6 * q, 0.3 + 0.7 * q);
}
class Schirm {
  constructor(A) { this.A = A; this.P = A.P; this.oben = false; }
  #form() {
    if (this.s) return; const G = this.s = schirmBau(); G.visible = false; this.A.group.add(G);
    // Zielkreis am Boden und Ringe in der Luft
    const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); for (const [r, f] of [[250, '#ffffff'], [196, '#e2182c'], [140, '#ffffff'], [84, '#e2182c'], [30, '#ffd23a']]) { x.fillStyle = f; x.beginPath(); x.arc(256, 256, r, 0, 7); x.fill(); } const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; this.kreis = new T.Mesh(new T.CircleGeometry(15, 48).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: t, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3 })); this.A.group.add(this.kreis);
    this.ringe = [0, 1, 2, 3].map(() => { const r = new T.Mesh(new T.TorusGeometry(9, 0.6, 10, 40).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: '#19e3ff', transparent: true, opacity: 0.85 })); this.A.group.add(r); return r; });
  }
  #platz() {   // freie Wiese für den Zielkreis
    if (this.z) return this.z; const C = this.P.city, frei = (x, z) => { for (let k = 0; k < 16; k++) for (const r of [0, 7, 14]) { const a = x + Math.cos(k * 0.39) * r, b = z + Math.sin(k * 0.39) * r; if (!C.isFree(a, b, 0.6) || C.waterAt(a, b) || C.sample(C.roadF, a, b) > -0.5) return false; } return true; };
    for (let r = 0; r < 400; r += 12) for (let k = 0; k < 24; k++) { const x = -690 + Math.cos(k * 0.262) * r, z = 60 + Math.sin(k * 0.262) * r; if (x < -860 || x > -540 || Math.abs(z) > 300) continue; if (frei(x, z)) return (this.z = [x, z]); } return (this.z = ZIEL);
  }
  los() {
    this.#form(); const P = this.P, C = P.crew, [zx, zz] = this.#platz(); this.offen = 0; this.vy = 0; this.neig = 0; this.punkteR = 0; this.lande = 0; this.y = 0;
    this.kreis.position.set(zx, 0.06, zz); this.kreis.visible = true; this.A.zielAn(zx, zz, 5, '#ffd23a', 0, 190); for (const r of this.ringe) { r.visible = false; r.da = true; }
    this.#abflug(zx, zz); this.oben = true; C.camFirst = true; C.camPitch = 0.14; C.camYaw = -0.75; C.dragT = 9; this.lenk(0);
    const S = P.city; this.alt = S.umkreis; const v = { low: 520, medium: 800 }[S.quality]; if (v) S.umkreis = v; P.banner('ES GEHT HOCH', C.touch ? 'Gleich springst du ab · Hand = vorspulen' : 'Gleich springst du mit der Leertaste ab · F = vorspulen', 3);
  }
  // Startbahn entlang, dann im Bogen um den Zielkreis bis auf Absprunghöhe
  #abflug(zx, zz) {
    if (!this.fm) {
      const m = this.fm = buildPlane({ stripe: '#19a7ff' }), t = new T.Mesh(new T.PlaneGeometry(0.96, 1.22).rotateY(Math.PI / 2), new T.MeshBasicMaterial({ color: '#0b0e14' })), st = new T.Mesh(new T.BoxGeometry(0.42, 0.07, 1.06), new T.MeshStandardMaterial({ color: '#c3cad4', roughness: 0.5, metalness: 0.5 }));
      t.position.set(SITZ[0] - 0.09, 1.99, SITZ[2]); st.position.set(SITZ[0] - 0.12, 1.36, SITZ[2]); m.group.add(t, st); m.group.rotation.order = 'YXZ'; this.A.group.add(m.group);
    }
    const R = this.P.city.runway || { x: -790, z: -20, l: 640 }, z0 = R.z - R.l / 2 + 40, P = [[R.x, 0.02, z0], [R.x, 0.02, z0 + 110], [R.x, 0.02, z0 + 220], [R.x, 5, z0 + 330], [R.x, 34, z0 + 470]], n = 13;
    for (let i = 0; i <= n; i++) { const a = 0.05 + i * 0.5, u = i / n, r = BAHN; P.push([zx + Math.sin(a) * r, 80 + (HOCH - 80) * (u * 1.18 - 0.18 * u ** 4), zz + Math.cos(a) * r]); }
    const k = this.kurve = new T.CatmullRomCurve3(P.map((q) => new T.Vector3(...q)), false, 'centripetal'); k.arcLengthDivisions = 400; this.flug = { s: 0, v: 0, l: k.getLength(), a: 0.05 + n * 0.5, reif: 0, bank: 0, pitch: 0 }; this.fm.group.visible = true; this.#brumm(true);
  }
  #brumm(an) {   // Motorgeräusch
    const A = this.A.g.audio, c = A.ctx; if (!c || !A.engineBus) return; if (!an) { const b = this.ton; this.ton = null; if (b) { b.g.gain.setTargetAtTime(0, c.currentTime, 0.5); for (const o of b.o) o.stop(c.currentTime + 3); } return; }
    if (this.ton) return; const g = c.createGain(), f = c.createBiquadFilter(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 420; f.connect(g).connect(A.engineBus); this.ton = { g, o: [58, 87.6].map((h) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = h; o.connect(f); o.start(); return o; }) };
  }
  #fliegen(dt) {
    const P = this.P, C = P.crew, W = C.walker, p = W.physics.position, F = this.flug, G = this.fm.group, [zx, zz] = this.z, v0 = F.yaw ?? 0; F.v = Math.min(132, F.v + dt * 29); F.s += F.v * dt;
    if (F.s < F.l) { const u = F.s / F.l; this.kurve.getPointAt(u, G.position); this.kurve.getTangentAt(u, V); }
    else { if (!F.reif) { F.reif = 0.001; P.banner('JETZT SPRINGEN!', C.touch ? 'Sprung-Knopf oder Hand antippen' : 'Leertaste oder F', 2.6); this.A.g.audio.go?.(); } F.v = 105; const a = F.a + (F.s - F.l) / BAHN; G.position.set(zx + Math.sin(a) * BAHN, HOCH, zz + Math.cos(a) * BAHN); V.set(Math.cos(a), 0, -Math.sin(a)); }
    F.yaw = Math.atan2(V.x, V.z); const dreh = dt ? wrap(F.yaw - v0) / dt : 0, k = 1 - Math.exp(-dt * 2.2); F.bank += (Math.max(-0.5, Math.min(0.5, dreh * 0.95)) - F.bank) * k; F.pitch += (Math.asin(Math.max(-1, Math.min(1, V.y))) - F.pitch) * (1 - Math.exp(-dt * 4)); G.rotation.set(-F.pitch, F.yaw, -F.bank);
    this.fm.pose(dt, G.position.y, -F.bank, F.pitch, false); this.fm.turn(dt, Math.min(1, 0.45 + F.v / 90)); this.fm.blink.visible = this.A.t % 1.1 < 0.12; if (this.ton) this.ton.g.gain.setTargetAtTime(0.05 + F.v * 0.0002, this.A.g.audio.ctx.currentTime, 0.2);
    G.updateMatrixWorld(true); this.y = G.position.y; p.set(...SITZ).applyMatrix4(G.matrixWorld); W.physics.yaw = F.yaw + Math.PI / 2; W.physics.velocity.set(0, 0, 0); W.physics.speed = 0; C.lastX = p.x; C.lastZ = p.z; C.jy = 0; C.vy = 0; C.pose = 'luke'; W.fig.animate(dt, 0, 'sit'); W.object.position.copy(p); W.object.quaternion.copy(G.quaternion).multiply(LINKS);
    if (C.dragT > 1.3) { const w = dt ? 1 - Math.exp(-dt * 2) : 1; C.camYaw += wrap(F.yaw - (F.reif ? 0.95 : 0.75) - C.camYaw) * w; C.camPitch += (0.14 - C.camPitch) * w; }
    const i = P.game.input, taste = i.keys.has('Space') || i.virtual.has('jump'); if (F.reif) { F.reif += dt; if (F.reif > 9 || taste && !this.sp) this.#sprung(); } this.sp = taste;
  }
  #sprung() {
    const P = this.P, C = P.crew, w = C.walker.physics, F = this.flug, G = this.fm.group, [zx, zz] = this.z; if (!F) return; const s = Math.sin(F.yaw), c = Math.cos(F.yaw), x = w.position.x + c * 1.2, z = w.position.z - s * 1.2; this.flug = null; this.#brumm(false);
    this.y = w.position.y - 0.8; this.vy = -5; this.vx = s * 34 + c * 6; this.vz = c * 34 - s * 6; w.reset(V.set(x, this.y, z), F.yaw); C.lastX = x; C.lastZ = z; C.camYaw = Math.atan2(zx - x, zz - z); this.sp = true;
    let t = 0; const bank = F.bank; this.A.spaeter((dt) => { t += dt; if (this.flug) return false; G.position.x += s * 105 * dt; G.position.z += c * 105 * dt; G.position.y += 6 * dt; G.rotation.z = -bank * Math.max(0, 1 - t); this.fm.turn(dt, 1); if (t > 9) { G.visible = false; return false; } return true; });
    const a = Math.atan2(x - zx, z - zz); this.ringe.forEach((r, i) => { const u = 0.16 + i * 0.13; r.position.set(x + (zx - x) * u * 1.15 + Math.sin(i * 2.4 + a) * 16, HOCH - 75 - i * 78, z + (zz - z) * u * 1.15 + Math.cos(i * 2.4 + a) * 16); r.visible = true; r.da = false; });
    P.banner('SPRUNG!', C.touch ? 'Lenke mit dem Joystick durch die Ringe · Hand = Schirm öffnen' : 'WASD lenken, durch die Ringe · F öffnet den Schirm', 3.6); this.A.g.audio.wusch?.(3);
  }
  #vor() { const F = this.flug; if (F && !F.reif && F.s < F.l - 200) this.P.life.fade(() => { if (this.flug !== F) return; F.s = F.l - 60; F.v = 132; F.yaw = undefined; F.bank = 0.45; this.#fliegen(0); this.P.crew.camFirst = true; }); }
  action() { if (this.flug) return this.flug.reif ? { text: 'Abspringen', go: () => this.#sprung() } : { text: 'Vorspulen', go: () => this.#vor() }; return this.oben && !this.offen ? { text: 'Schirm öffnen', go: () => this.auf() } : { text: '', go() {} }; }
  auf() { if (this.offen || this.y > 520) { if (!this.offen) this.P.banner('NOCH NICHT', 'Flieg erst noch ein Stück', 1.2); return; } this.offen = 0.01; this.A.g.audio.wusch?.(1.4); this.P.banner('SCHIRM IST OFFEN', this.P.crew.touch ? 'Joystick zur Seite lenkt · nach vorn = schneller runter · zurück = bremsen' : 'A/D lenken · W schneller runter · S bremsen', 3); }
  get dist() { return this.flug ? 17 : 9; }
  // läuft anstelle vom normalen Gehen
  lenk(dt) {
    const P = this.P, C = P.crew, W = C.walker, w = W.physics, p = w.position; dt = Math.min(dt, 0.05); const zu = P.game.paused || P.karte?.offen, K = zu ? { fwd: 0, side: 0 } : C.keys(), i = P.game.input; if (P.game.paused) return; if (this.flug) { this.#fliegen(dt); return; }
    if (!this.offen) {   // freier Fall: mit den Armen steuern
      const s = Math.sin(C.camYaw), c = Math.cos(C.camYaw), tx = (s * K.fwd - c * K.side) * 27, tz = (c * K.fwd + s * K.side) * 27, k = 1 - Math.exp(-dt * 1.5); this.vx += (tx - this.vx) * k; this.vz += (tz - this.vz) * k; this.vy += (-46 - this.vy) * (1 - Math.exp(-dt * 0.55)); w.yaw += wrap(C.camYaw - w.yaw) * Math.min(1, dt * 5); this.neig += (-K.side * 0.4 - this.neig) * Math.min(1, dt * 4);
      if (i.keys.has('Space') || i.virtual.has('jump')) { if (!this.sp) this.auf(); this.sp = true; } else this.sp = false; if (this.y < 150) this.auf(); C.camPitch += (0.62 - C.camPitch) * Math.min(1, dt * 1.5);
    } else {
      this.offen = Math.min(1, this.offen + dt * 1.1); w.yaw = wrap(w.yaw - K.side * 0.95 * dt); this.neig += (-K.side * 0.45 - this.neig) * Math.min(1, dt * 2.5); const v = 9.5 + Math.max(0, K.fwd) * 4 + Math.min(0, K.fwd) * 5.5, k = 1 - Math.exp(-dt * 1.6), sink = -(6.4 + Math.max(0, K.fwd) * 6 + Math.min(0, K.fwd) * 2.6 + Math.abs(this.neig) * 4);
      this.vx += (Math.sin(w.yaw) * v - this.vx) * k; this.vz += (Math.cos(w.yaw) * v - this.vz) * k; this.vy += (sink - this.vy) * (1 - Math.exp(-dt * 1.9)); C.camYaw += wrap(w.yaw - C.camYaw) * Math.min(1, dt * 2.2); C.camPitch += ((this.y < 40 ? 0.3 : 0.5) - C.camPitch) * Math.min(1, dt * 1.2);
    }
    const boden = this.#boden(p.x, p.z), nx = p.x + this.vx * dt, nz = p.z + this.vz * dt; if (this.#boden(nx, nz) > this.y + 0.5) { this.vx *= -0.3; this.vz *= -0.3; } else { p.x = nx; p.z = nz; } this.y += this.vy * dt; p.y = Math.max(boden, this.y); w.velocity.set(this.vx, 0, this.vz); w.speed = 0; C.lastX = p.x; C.lastZ = p.z; C.jy = 0; C.vy = 0;
    const pose = this.offen > 0.25 ? 'handsUp' : 'fly'; C.pose = pose === 'fly' ? pose : 'schirm'; W.fig.animate(dt, 0, pose); W.object.position.copy(p); W.object.rotation.set(0, w.yaw, 0); const S = this.s; S.visible = this.offen > 0; if (this.offen) { const k = weich(this.offen); S.position.copy(p); S.rotation.set(0, w.yaw, -this.neig); S.scale.set(0.15 + 0.85 * k, 0.4 + 0.6 * k, 0.3 + 0.7 * k); }
    if (this.y <= boden + 0.05) this.#gelandet(boden);
  }
  #boden(x, z) { const C = this.P.city; if (C.waterAt?.(x, z)) return -0.9; return Math.max(C.groundAt?.(x, z) || 0, C.roofAt?.(x, z) || 0); }
  update(dt) {
    const A = this.A, P = this.P; if (P.crew.mode !== 'foot') { A.ende(); return; } if (!this.oben) return; const p = P.crew.walker.physics.position;
    for (const r of this.ringe) { if (r.da) continue; r.scale.setScalar(1 + Math.sin(A.t * 4) * 0.04); if (p.y < r.position.y) { r.da = true; if (Math.hypot(p.x - r.position.x, p.z - r.position.z) < 10) { this.punkteR += 10; A.g.audio.coin?.(); r.material.color.set('#5affa0'); } else r.material.color.set('#ff5a5a'); } else r.material.color.set('#19e3ff'); if (p.y < r.position.y - 40) r.visible = false; }
    A.saeule.visible = this.y > 75; const d = A.zeigPfeil(false, 2.5); if (this.flug) A.pfeil.visible = false; A.zeig(`${Math.max(0, Math.round(this.y))} m`, this.flug ? (this.flug.reif ? 'Spring!' : 'Steigflug') : `Ringe ${this.punkteR / 10}/4`, `Ziel ${Math.round(d)} m`);
  }
  #gelandet(boden) {
    const P = this.P, C = P.crew, w = C.walker.physics, p = w.position, [zx, zz] = this.z, d = Math.hypot(p.x - zx, p.z - zz), nass = P.city.waterAt?.(p.x, p.z); this.oben = false; p.y = Math.max(0, boden); C.landT = 0.35; w.velocity.set(this.vx * 0.3, 0, this.vz * 0.3); C.camPitch = 0.16;
    const n = this.punkteR + (nass ? 0 : Math.max(0, Math.round(60 * (1 - d / 40)))); this.A.g.audio.crash?.(0.12);
    if (nass || !P.city.isFree(p.x, p.z, 0.4)) { let q = null; for (let r = 2; r < 160 && !q; r += 3) for (let k = 0; k < 18 && !q; k++) { const x = p.x + Math.sin(k * 0.35) * r, z = p.z + Math.cos(k * 0.35) * r; if (P.city.isFree(x, z, 0.6) && !P.city.waterAt(x, z) && !(P.city.roofAt?.(x, z) > 1)) q = [x, z]; } if (q) { w.reset(V.set(q[0], P.city.groundAt?.(q[0], q[1]) || 0, q[1]), w.yaw); C.lastX = q[0]; C.lastZ = q[1]; C.camFirst = true; } }
    this.A.fertig(nass ? 'PLATSCH!' : d < 3 ? 'VOLLTREFFER!' : d < 15 ? 'GUT GELANDET' : 'GELANDET', `${n} Punkte · ${nass ? 'im Wasser' : `${d.toFixed(1).replace('.', ',')} m neben der Mitte`}`, n, Math.round(n / 7));
  }
  weg() { const C = this.P.crew; this.P.city.umkreis = this.alt; for (const r of this.ringe || []) r.visible = false; const war = this.oben; this.oben = false; let t = 0; const S = this.s, K = this.kreis; this.#brumm(false); if (this.flug) this.fm.group.visible = false; this.flug = null; if (war) { S.visible = false; K.visible = false; const w = C.walker.physics, o = this.A.W.orte.find((q) => q.id === 'schirm'); C.walker.object.rotation.set(0, w.yaw, 0); if (o) { w.reset(V.set(o.x, 0, o.z), 0); C.lastX = o.x; C.lastZ = o.z; C.camFirst = true; } else w.position.y = 0; return; } this.A.spaeter((dt) => { t += dt; S.scale.y = Math.max(0.05, 1 - t * 1.6); S.position.y -= dt * 2; if (t > 0.7) S.visible = false; if (t > 6 && !this.oben) { K.visible = false; return false; } return !this.oben; }); }
}
