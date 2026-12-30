import * as THREE from 'three';
import { COUPS } from './Coup.js?v=20261231001257';
import { writeSave } from '../utils/storage.js?v=20261231001257';
import { Smartphone } from './Smartphone.js?v=20261231001257';
import { Auswahl } from './Auswahl.js?v=20261231001257';
import { F1Gelaende, f1Platz } from './F1Gelaende.js?v=20261231001257';
import { StadionRennen, ST } from './Stadion.js?v=20261231001257';
import { Aktiv, AKTIV } from './Aktiv.js?v=20261231001257';

// Eine Welt: Orte in Apex City, an denen Rennen und Coups starten, und das Handy zum Springen (Taste T).
const T = THREE;
const ORTE = [
  { id: 'f1', icon: '🏎️', name: 'F1-Rennen', col: '#ff2e55', weg: [-600, 60], text: 'F1-Rennen fahren', los: (g) => g.menueVonStadt('play') },
  { id: 'drift', icon: '🌙', name: 'Midnight Drift', col: '#b45bff', weg: [720, 200], text: 'Midnight Drift fahren', los: (g) => g.pursuit.wahl.zeige('drift') },
  ...COUPS.map((c, i) => ({ id: c.id, icon: c.icon, name: c.name, col: '#ffd23a', coup: i + 1, text: 'Überfall starten', los: (g) => { merke(g, { map: 'big', mode: 'coup', playCoup: i + 1 }); g.startPursuit(true, null); } })),
  { id: 'strand', icon: '🏖️', name: 'Strand', weg: [90, 510] },
];
function merke(g, o) { g.save.pursuit = { escapes: 0, best: 0, bestTime: 0, level: 1, car: 'gt', ...(g.save.pursuit || {}), ...o }; writeSave(g.save); }

export class Welt {
  constructor(L) {
    this.L = L; this.P = L.P; this.g = L.P.game; this.group = new T.Group(); this.group.name = 'Orte'; L.group.add(this.group);
    const fp = this.P.city.stadion ? { x: ST.x, z: ST.z + 11, yaw: Math.PI } : f1Platz(this.P.city, -600, 60); if (fp) this.f1 = new F1Gelaende(L, fp);   // Boxengarage zum Reingehen
    this.aktiv = this.P.big ? new Aktiv(this) : null;
    this.orte = [...ORTE, ...(this.aktiv ? AKTIV.map((o) => ({ ...o, akt: true, los: () => this.aktiv.start(o.id) })) : [])].map((o) => ({ ...o, ...this.#stelle(o) })).filter((o) => o.x != null);
    for (const o of this.orte) if (o.los && !o.haus) this.#marke(o);
    if (this.P.city.stadion) this.arena = new StadionRennen(this);
    this.tel = new Smartphone(this); this.wahl = this.P.wahl = new Auswahl(this);
  }
  // freie Stelle: vor dem Gebäude oder am Straßenrand
  #stelle(o) {
    if (o.id === 'f1' && this.f1) return { ...this.f1.welt(0, 11.5), yaw: this.f1.v.yaw + Math.PI, haus: true };
    const C = this.P.city, ok = (x, z) => C.isFree(x, z, 0.8) && !C.waterAt(x, z);
    if (o.fest) return { x: o.fest[0], z: o.fest[1], yaw: o.fest[2] }; if (o.id === 'jet') { const k = this.aktiv.spiele.jet.plan(); if (k) return { x: k.land[0], z: k.land[1] - 2, yaw: 0 }; o.weg = [90, 505]; }
    if (o.id === 'kart') return C.freizeit?.kart ? { x: 746, z: 318, yaw: Math.PI / 2 } : {}; if (o.id === 'skate') { const s = C.freizeit?.skate; return s ? { x: s[0], z: s[1] - 6.5, yaw: 0 } : {}; }
    if (o.coup) { const p = C.places[o.id]; if (!p) return {}; for (const dz of [4.5, 6, 3, 8]) for (const dx of [0, 3, -3, 6, -6]) if (ok(p.x + dx, p.z + dz)) return { x: p.x + dx, z: p.z + dz, yaw: Math.PI }; return {}; }
    const q = C.nearest(o.weg[0], o.weg[1]); if (!q?.e) return {};
    for (let k = 0; k < 40; k++) for (const sd of [1, -1]) { const s = q.s + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 4; if (s < 6 || s > q.e.len - 6) continue; const a = C.net.at(q.e, s, sd * (q.e.w / 2 + 2.6)); if (ok(a.x, a.z)) return { x: a.x, z: a.z, yaw: a.yaw }; }
    return {};
  }
  #marke(o) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const c = cv.getContext('2d'); c.fillStyle = 'rgba(8,11,22,.86)'; c.beginPath(); c.roundRect(6, 14, 500, 100, 50); c.fill(); c.strokeStyle = o.col; c.lineWidth = 6; c.stroke(); c.fillStyle = '#fff'; c.font = '800 50px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(`${o.icon} ${o.name}`, 256, 66);
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; const G = new T.Group(), s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(2.8, 0.7, 1); s.position.y = 3.6; o.schild = s;
    const ring = new T.Mesh(new T.RingGeometry(1.25, 1.55, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: o.col, transparent: true, opacity: 0.85, depthWrite: false, side: T.DoubleSide })); ring.position.y = 0.12;
    G.add(s, ring); G.position.set(o.x, 0, o.z); this.group.add(G); o.G = G; o.ring = ring;
  }
  frei(o) { return !o.coup || o.coup <= Math.max(1, this.g.save.pursuit?.coup || 1); }
  // F an einem Ort (zu Fuß oder langsam im Auto)
  action(p, r = 2) {
    const a = r < 3 && this.f1?.action(p); if (a) return a;   // zu Fuß im F1-Gelände
    for (const o of this.orte) if (o.los && !o.haus && Math.hypot(o.x - p.x, o.z - p.z) < r) return { text: this.frei(o) ? o.text : 'Noch gesperrt', go: () => {
      if (o.akt) { o.los(); return; }
      if (!this.frei(o)) { this.P.banner('NOCH GESPERRT', 'Schaffe zuerst den Überfall davor', 2.4); return; }
      if (this.g.treff?.zuzweit) { this.g.treff.vorschlagen(o.coup ? { art: 'coup', n: o.coup } : { art: 'street' }); return; } if (this.g.treff?.an) this.g.friends.leave();
      this.g.heimOrt = o.id; o.los(this.g);
    } };
    return null;
  }

  // ------------------------------------------------------------ Orte zum Springen
  get ziele() {
    const tuer = (k) => this.L.doors.find((d) => d.kind === k), L = [{ id: 'home', icon: '🏰', name: 'Meine Villa', tuer: tuer('home') }, ...this.orte, ...[['cafe', '☕', 'Café'], ['shop', '👟', 'VOLT Sports'], ['auto', '🚗', 'Autohaus'], ['disco', '🪩', 'Disco'], ['ski', '🎿', 'Skigebiet']].map(([id, icon, name]) => ({ id, icon, name, tuer: tuer(id) }))];
    return L.filter((o) => o.tuer || o.x != null);
  }
  zeige(an) { if (an && this.aktiv?.an) { this.P.banner('GERADE NICHT', 'Mach zuerst hier fertig', 1.6); return; } this.tel.zeige(an); }
  zumFreund(nochmal = true) {
    const D = this.P.duo, d = D?.d, C = this.P.crew, L = this.L; this.zeige(false); if (!d || L.fading) return;
    if (d.in || L.ski?.on || d.k?.[3] || !['foot', 'boat', 'car', 'ride'].includes(d.m) || !['foot', 'car'].includes(C.mode) || C.entering) { this.P.banner('GERADE NICHT', 'Ihr müsst beide draußen in der Stadt sein', 2.2); return; }
    L.fade(() => { if (L.seat) L.stand(); if (L.inside) L.raus(); if (C.mode === 'car') C.exitCar(); const p = D.d ? { x: D.d.x, z: D.d.z } : D.body.position, c = this.P.city; let z = null; for (let r = 2.5; r < 9 && !z; r += 1) for (let k = 0; k < 10; k++) { const x = p.x + Math.sin(k * 0.63) * r, y = p.z + Math.cos(k * 0.63) * r; if (c.isFree(x, y, 0.6) && !c.waterAt(x, y)) { z = [x, y]; break; } } if (z) this.hin({ name: D.name, x: z[0], z: z[1], yaw: Math.atan2(p.x - z[0], p.z - z[1]) }, false);
      // Ist der Freund genau in dem Moment selbst weggesprungen, noch einmal hinterher
      if (nochmal && z) { const nach = (k) => setTimeout(() => { const n = D.d, w = C.walker.physics.position; if (!n || this.P.duo !== D || D.left || this.P.over || C.mode !== 'foot' || L.inside || Math.hypot(w.x - z[0], w.z - z[1]) > 4) return; if (Math.hypot(n.x - p.x, n.z - p.z) > 80) this.zumFreund(false); else if (k < 7) nach(k + 1); }, 1000); nach(1); } });
  }
  // An einen Ort springen. Das Auto kommt mit, wenn man gerade fährt.
  spring(id) {
    const o = this.ziele.find((q) => q.id === id), L = this.L, C = this.P.crew; if (!o || L.fading) return; this.zeige(false); this.aktiv?.ende();
    if (this.P.tuer?.aktiv && !L.inside) this.P.tuer.ende(); if (L.ski?.on || !['foot', 'car'].includes(C.mode) || C.entering) { this.P.banner('ERST AUSSTEIGEN', 'Zum Springen musst du zu Fuß sein oder Auto fahren', 2); return; }
    if (L.holdT > 0) return;
    if (id !== 'home') { const d = o.tuer; this.P.karte.fliegt({ x: d ? d.sx + Math.sin(d.yaw) * 0.6 : o.x, z: d ? d.sz + Math.cos(d.yaw) * 0.6 : o.z, yaw: (d ? d.yaw : o.yaw) || 0, name: o.name, o }); return; }
    L.fade(() => { if (L.seat) L.stand(); if (L.inside) L.raus(); const auto = C.mode === 'car'; if (auto) C.exitCar(); this.hin(o, auto); });
  }
  hin(o, auto) {
    const C = this.P.crew, w = C.walker.physics, d = o.tuer;
    if (auto) this.#auto(d ? d.sx : o.x, d ? d.sz : o.z);
    if (d?.kind === 'home') { L_enter(this.L, d); return; }
    if (d) this.L.vor(d); else { w.reset(new T.Vector3(o.x, 0, o.z), o.yaw || 0); C.lastX = o.x; C.lastZ = o.z; }
    this.P.banner(o.haus ? 'APEX ARENA' : o.name.toUpperCase(), o.haus ? 'Dein Auto steht in der Garage. Lauf hin und steig ein' : o.los && this.frei(o) ? (document.body.classList.contains('touch-mode') ? 'Tipp auf den Knopf, dann geht es los' : 'Drück F, dann geht es los') : '', 2.4);
  }
  autoHin(x, z) { this.#auto(x, z); const D = this.P.duo, c = this.P.crew.car, p = c.physics; D?.send('park', D.cars.indexOf(c), +p.position.x.toFixed(1), +p.position.z.toFixed(1), +p.yaw.toFixed(2)); }
  angekommen(t) { if (t.dann) { t.dann(); return; } const o = t.o; this.P.banner((t.name || '').toUpperCase(), o?.los && !o.haus && this.frei(o) ? (document.body.classList.contains('touch-mode') ? 'Tipp auf den Knopf, dann geht es los' : 'Drück F, dann geht es los') : '', 2); }
  #auto(x, z) {   // Auto an den Straßenrand neben dem Ziel
    const P = this.P, C = P.city, q = C.nearest(x, z), c = P.crew.car; if (!q?.e) return;
    for (let k = 0; k < 30; k++) for (const sd of [1, -1]) { const s = q.s + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 5; if (s < 8 || s > q.e.len - 8) continue; const a = C.net.at(q.e, s, sd * (q.e.w / 2 - 1.3)); if (Math.hypot(a.x - x, a.z - z) < 4 || !C.isFree(a.x, a.z, 1.3) || (P.crew.fleet || []).some((f) => f !== c && Math.hypot(f.physics.position.x - a.x, f.physics.position.z - a.z) < 6)) continue; P.crew.netPark(c, a.x, a.z, a.yaw + (sd > 0 ? Math.PI : 0)); return; }
  }
  // Beim Betreten der Stadt: im Haus oder dort, wo man zuletzt gestartet ist
  ankommen(id) { const o = this.ziele.find((q) => q.id === id) || this.ziele[0]; if (o) this.hin(o, id && id !== 'home'); }

  update(dt) {
    this.f1?.update(dt, this.P.auge); this.arena?.update(dt); this.aktiv?.update(dt);
    const c = this.P.auge, k = 1 + Math.sin(this.L.time * 3) * 0.07; this.group.visible = !this.L.away;
    for (const o of this.orte) if (o.G) { const d = Math.hypot(o.x - c.x, o.z - c.z); o.G.visible = d < 260; o.ring.scale.set(k, 1, k); const q = Math.min(2.4, Math.max(1, d / 16)); o.schild.scale.set(2.8 * q, 0.7 * q, 1); o.schild.position.y = 3.2 + q * 0.4; o.schild.visible = d > 7; }
  }
  draw(x, H, k) { for (const o of this.orte) { if (!o.los) continue; x.save(); x.translate((o.x + H) * k, (o.z + H) * k); x.rotate(-(Math.PI + this.P.mapYaw)); x.font = '10px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(o.icon, 0, 0); x.restore(); } this.aktiv?.draw(x, H, k); this.L.aufzug?.draw(x, H, k, this.P.mapYaw); }
  dispose() { this.wahl.dispose(); this.P.wahl = null; this.tel.dispose(); this.aktiv?.dispose(); this.arena?.dispose(); this.f1?.dispose(); }
}
const L_enter = (L, d) => L.enter(d);
