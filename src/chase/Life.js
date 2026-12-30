import { LAEDEN, Stadtteile } from './Stadtteile.js?v=20261230232346';
import { Laden, angezogen, autohaus } from './Laden.js?v=20261230232346';
import * as THREE from 'three';
import { Aufzuege } from './Hoehen.js?v=20261230232346';
import { buildFigure, person, stillFigure } from './Figure.js?v=20261230232346';
import { People } from './Venue.js?v=20261230232346';
import { rng } from './NetCity.js?v=20261230232346';
import { STRAND } from './BigCity.js?v=20261230232346';
import { SOMMER, Strandleute } from './Strandleute.js?v=20261230232346';
import { Ski, SKI_ORT, SKI_LEN } from './Ski.js?v=20261230232346';
import { fein } from './Details.js?v=20261230232346';
import { einrichten, wandBild } from './Raeume.js?v=20261230232346';
import { villaSite, villaWalls, buildVilla, furnishVilla, padSite, buildPad, festeTeile, startPunkt } from './Villa.js?v=20261230232346';
import { writeSave } from '../utils/storage.js?v=20261230232346';
import { Welt } from './Welt.js?v=20261230232346';
import { vorwaermen } from '../utils/vorwaermen.js?v=20261230232346';
import { lade } from '../ui/Lade.js?v=20261230232346';
import { Tuer, blatt, tuerProbe } from './Tuer.js?v=20261230232346';
import { Stadtleben } from './Stadtleben.js?v=20261230232346';
import { NACHBARN } from './Viertel.js?v=20261230232346';

// Freies Leben: keine Polizei. Herumfahren, aussteigen, in Häuser gehen, in der Follower City Ski fahren.
const T = THREE, ROOM_H = 3.4;
const KINDS = {
  home: { name: 'Meine Villa', icon: '🏰', col: '#ffb347', wall: '#ece3d4', floor: ['#f3efe8', '#dcd3c4'], w: 24, d: 18, h: 4.6 },
  cafe: { name: 'Café', icon: '☕', col: '#c98f4a', wall: '#7c4f36', floor: ['#d8cbb8', '#bfae97'], w: 14, d: 11 },
  disco: { name: 'Disco', icon: '🪩', col: '#ff2e88', wall: '#1b1630', floor: ['#241c3c', '#19132b'], w: 16, d: 14 },
  shop: { name: 'VOLT Sports', icon: '👟', col: '#27c7ff', wall: '#e9edf2', floor: ['#cfd4da', '#e3e7eb'], w: 13, d: 10 },
  flat: { name: 'Wohnung', icon: '🚪', col: '#7be08a', wall: '#a9bfae', floor: ['#6b4a30', '#5d3f28'], w: 12, d: 10 },
  auto: { name: 'Autohaus', icon: '🚗', col: '#ff8a2a', wall: '#dfe3e9', floor: ['#8d939d', '#868c96'], w: 20, d: 18, h: 4.6 },
};
export const OUTFITS = [
  { name: 'Teamfarben' }, { name: 'Schwarz-Gold', shirt: '#15161b', trim: '#e8c34a', pants: '#15161b' }, { name: 'Sommer', shirt: '#ffd23a', trim: '#ff5b7a', pants: '#3d6fb0' },
  { name: 'Winter', shirt: '#d8dfe8', trim: '#c22a4a', pants: '#2b3a55' }, { name: 'Neon', shirt: '#27e7a0', trim: '#ff2e88', pants: '#1a1330' }, { name: 'Rot und Grün', shirt: '#b3162d', trim: '#ffffff', pants: '#1d4a34' },
];
// Feste Türen in Apex City: müssen auf jeder Grafikstufe am selben Platz sein, sonst passt es zu zweit nicht (die Suche hängt von den Hausmodellen ab)
const TUEREN = [['cafe', -127, -13.93, 0], ['shop', -179.5, -13.93, 0], ['shop', 110.5, 211.93, 3.142], ['disco', 173, 86.07, 0], ['flat', 161.5, -19.93, 0], ['auto', -227, -19.93, 0], ['flat', -338.52, 29.9, 3.142], ['flat', -240.39, -211.93, 0], ['cafe', 11.9, 455.5, -1.571], ['flat', 200.89, -336.06, 3.142], ['flat', 525.09, -9.94, 0], ['flat', 607.92, 86.47, -1.571], ['flat', 587.93, -174.42, -1.571]];
const TALK = ['Schön, dass du vorbeikommst!', 'Bist du nicht der Star aus der Formel 1?', 'Heute ist ein guter Tag zum Skifahren.', 'Im Café gibt es den besten Kakao.', 'Hast du schon in der Disco getanzt?', 'Dein Auto ist ja richtig cool!'];

export class Life {
  constructor(P) {
    this.P = P; this.p = P; this.inside = false; this.level = 2; this.time = 0; this.room = null; this.seat = null; this.fading = false; this.talkI = Math.floor(Math.random() * 7);
    this.group = new T.Group(); this.group.name = 'Leben'; P.game.scene.add(this.group); const sv = P.game.save; this.look = Math.min(OUTFITS.length - 1, Math.max(0, sv.life?.outfit | 0));
    this.black = document.createElement('div'); this.black.className = 'life-fade'; P.el.appendChild(this.black);
    this.lamps = [new T.PointLight('#ffe2b8', 0, 26, 1.5), new T.PointLight('#ffe2b8', 0, 26, 1.5)]; this.hemi = new T.HemisphereLight('#fff4e4', '#6a5c50', 0); for (const l of [...this.lamps, this.hemi]) l.visible = false; this.group.add(...this.lamps, this.hemi);   // nur im Zimmer an, sonst rechnen sie in der ganzen Stadt mit
    this.laden = new Laden(this); this.rooms = {}; Object.keys(KINDS).forEach((k, i) => { this.rooms[k] = this.#build(k, 6000 + i * 60); });
    this.#villa(); this.doors = this.#findDoors(); this.#doorMesh(); if (this.lift) this.unlift = festeTeile(P.city, this.lift.x, this.lift.z, this.lift.yaw, [[-1.9, 0, 0.13, 0.13], [1.9, 0, 0.13, 0.13], [0, 0, 0.95, 0.85]]); if (this.lift || P.big) this.ski = new Ski(this); if (this.ski) this.group.add(this.ski.group);
    if (P.big) this.viertel = new Stadtteile(this);
    if (this.look || Object.keys(sv.life?.an || {}).length) this.#dress();
    // Fußgänger auf den Gehwegen
    const low = P.game.settings.data.graphics.quality === 'low'; const viele = !P.big ? (low ? 4 : 10) : { low: 8, medium: 18, high: 26 }[P.game.settings.data.graphics.quality] || 30; this.folk = Array.from({ length: viele }, (_, k) => { const f = buildFigure(person(k * 3 + 2, 'draussen')); this.group.add(f.root); return { f, k, v: k % 9 === 7 ? 2.9 + (k % 3) * 0.25 : 1.1 + (k % 4) * 0.13, t: 0, off: 0 }; });   // jeder neunte: Jogger
    for (const q of this.folk) this.#place(q, 12, 90);
    this.#spots(low ? 8 : 20); this.#vorab();
    if (P.big) this.welt = new Welt(this); if (P.duo) P.game.heimOrt = null;   // zu zweit trifft man sich vor der Villa
    if (P.big) { this.aufzug = new Aufzuege(this); this.leben = new Stadtleben(this); }
    if (P.big && !P.duo) { this.welt.ankommen(P.game.heimOrt); P.game.heimOrt = null; if (this.inside) setTimeout(() => this.#stadtBereit(), 400); }   // eine Welt: Orte, Handy, Start im Haus
  }
  // Grafik-Programme für das Licht in den Zimmern vorher übersetzen, sonst ruckelt es beim ersten Betreten. Zu zweit entsteht das alles erst nach dem Laden, deshalb dann auch den Rest.
  #vorab() {
    const g = this.P.game, r = g.renderer, L = [...this.lamps, this.hemi], alt = r?.getRenderTarget?.(); if (!r?.compile) return;
    try {
      r.setRenderTarget(g.postfx?.renderPass?.rt || null); if (this.P.duo) r.compile(this.group, g.camera, g.scene);
      for (const l of L) l.visible = true; for (const R of Object.values(this.rooms)) r.compile(R.room, g.camera, g.scene); for (const z of [r.getRenderTarget(), null]) { r.setRenderTarget(z); r.compile(tuerProbe(), g.camera, g.scene); }
    } catch { /* nicht schlimm, dann übersetzt die Grafikkarte erst beim Betreten */ }
    for (const l of L) l.visible = false; r.setRenderTarget(alt || null);
  }
  // Man startet im Haus: die Stadt draußen in dieser Zeit im Hintergrund vorbereiten, ohne die Lampen vom Zimmer (draußen sind sie aus)
  #stadtBereit() {
    if (this.gone) return; const g = this.P.game, L = [...this.lamps, this.hemi]; let an = null; if (g.loadingNow) { setTimeout(() => this.#stadtBereit(), 200); return; }   // erst das Zimmer fertig laden
    lade(vorwaermen(g.renderer, g.scene, g.camera, { haeppchen: true, schirm: !g.postfx, ms: 25000, malen: 40000, weiter: () => !this.gone && !g.loadingNow, vorher: () => { an = L.map((l) => l.visible); for (const l of L) l.visible = false; }, nachher: () => { if (an) L.forEach((l, i) => { l.visible = an[i]; }); an = null; } })).then(() => { this.stadtFertig = true; });
  }
  // Deine Villa auf einem freien Platz; du startest zu Fuß davor
  #villa() {
    const P = this.P, v = this.site = villaSite(P); if (!v) return; this.unwall = villaWalls(P.city, v); const g = this.villa = buildVilla(fein(P.game.settings.data.graphics.quality)); g.position.set(v.x, 0, v.z); g.rotation.y = v.yaw; this.group.add(g);
    // Heliplatz neben der Villa, dein Hubschrauber steht dort
    const pad = this.pad = padSite(P, v); if (pad) { if (P.city.moebelWeg) { const a = P.city.moebelWeg(pad.x, pad.z, 10), b = P.city.gras?.weg?.(pad.x, pad.z, 8.5); this.unpad = () => { b?.(); a(); }; } const h = buildPad(); h.position.set(pad.x, 0, pad.z); h.rotation.y = v.yaw; this.group.add(h); this.padMesh = h; P.crew.netHeli(pad.x, 0, pad.z, v.yaw); P.duo?.helidrop(); }
    this.#platzMachen();
    // Auto in die Einfahrt, du stehst zu Fuß auf dem Weg vor der Haustür (zu zweit nebeneinander)
    const C = P.crew, sn = Math.sin(v.yaw), cs = Math.cos(v.yaw), at = (x, z) => new T.Vector3(v.x + x * cs + z * sn, 0, v.z - x * sn + z * cs), riding = C.mode === 'ride', c = C.ride?.car || P.player; c.physics.reset(at(-7.7, 5.2), v.yaw); c.syncVisual?.(0); const told = C.told; C.told = true;
    if (riding) { C.rideTick(0); C.exitRide(); } else C.exitCar(); C.told = told; C.walker.physics.reset(at(riding ? 1 : P.duo ? -0.7 : 0, 7.4), v.yaw + Math.PI); C.camYaw = v.yaw + Math.PI; C.camFirst = true; const w = C.walker.physics.position; C.lastX = w.x; C.lastZ = w.z;
  }
  // Geparkte Autos vor der Einfahrt oder am Heliplatz woanders hinstellen (zu zweit macht das nur der Host und sagt es dem Freund)
  #platzMachen() {
    const P = this.P, C = P.city, n = C.net, v = this.site, pad = this.pad, F = P.crew.fleet || []; if (P.duo && !P.duo.host) return; let neu = false;
    const im = (x, z) => Math.hypot(x - v.x, z - v.z) < 30 || (pad && Math.hypot(x - pad.x, z - pad.z) < 12);
    for (const c of F) {
      const p = c.physics.position; if (!im(p.x, p.z)) continue;
      for (let t = 0; t < 300; t++) {
        const s = n.randomSpot(14), k = Math.random() < 0.5 ? 1 : -1, a = n.at(s.e, s.s, k * (s.e.w / 2 - 1.15)), d = Math.hypot(a.x - v.x, a.z - v.z);
        if (d > 330 || im(a.x, a.z) || !C.isFree(a.x, a.z, 1.3) || F.some((o) => o !== c && Math.hypot(o.physics.position.x - a.x, o.physics.position.z - a.z) < 30)) continue;
        P.crew.netPark(c, a.x, a.z, a.yaw + (k > 0 ? Math.PI : 0)); neu = true; break;
      }
    }
    if (neu && P.duo) P.duo.send('fleet', P.duo.cars.slice(1).map((c) => { const q = c.physics; return [+q.position.x.toFixed(1), +q.position.z.toFixed(1), +q.yaw.toFixed(2)]; }));
  }
  say(a, b) { this.#hold('talk', 1.2); this.P.banner(a, b, 2.4); }
  eat(a, b) { this.#eat(a, b); }
  #place(q, a, b) {
    const n = this.P.city.net, C = this.P.city, pp = this.P.player.physics.position; q.f.root.visible = false; q.e = null;
    if (!this.nahK || Math.hypot(this.nahK.x - pp.x, this.nahK.z - pp.z) > 25) {   // Straßen in der Nähe, sonst landet fast jeder Versuch am anderen Ende der Stadt
      const E = []; for (const e of n.edges) if (e.name !== 'tunnel' && e.len > 14) for (let s = 7; s < e.len - 6; s += 14) { const p = n.at(e, s, 0); if (Math.hypot(p.x - pp.x, p.z - pp.z) < 105) E.push({ e, s }); } const weit = !this.nahK || Math.hypot(this.nahK.x - pp.x, this.nahK.z - pp.z) > 90; this.nahK = { x: pp.x, z: pp.z, E, sprung: weit ? this.time : this.nahK.sprung }; }
    const E = this.nahK.E, cam = this.P.game.camera, bl = this.P.big && cam ? cam.getWorldDirection(this.blickV ||= new T.Vector3()) : null, frisch = this.time - this.nahK.sprung < 1.5, ab = (p) => (!bl ? a : frisch ? 9 : (p.x - cam.position.x) * bl.x + (p.z - cam.position.z) * bl.z < 0 ? 16 : 52), m = q.k % 4 === 1 ? this.folk?.[q.k - 1] : null; q.neben = 0; q.v0 ??= q.v; q.v = q.v0; if (!E.length) return;
    if (m?.e && !m.h && !m.flee && m.v < 2) { const p = n.at(m.e, m.s, m.side * (m.e.w / 2 + 2.45)), d = Math.hypot(p.x - pp.x, p.z - pp.z); if (d > ab(p) && d < b + 15 && C.isFree(p.x, p.z, 0.5) && !C.waterAt(p.x, p.z)) { Object.assign(q, { e: m.e, s: m.s, side: m.side, dir: m.dir, v: m.v, neben: 0.75, x: p.x, z: p.z, off: 0, stop: 0 }); q.yaw = m.yaw; q.f.root.visible = true; return; } }   // geht neben einem anderen her
    for (let t = 0; t < 24; t++) { const s = { ...E[Math.floor(Math.random() * E.length)] }; s.s += Math.random() * 10 - 5; const side = Math.random() < 0.5 ? -1 : 1, p = n.at(s.e, s.s, side * (s.e.w / 2 + 1.7)), d = Math.hypot(p.x - pp.x, p.z - pp.z); if (d < ab(p) || d > b || !C.isFree(p.x, p.z, 0.5) || C.waterAt(p.x, p.z)) continue; Object.assign(q, { e: s.e, s: s.s, side, dir: Math.random() < 0.5 ? -1 : 1, x: p.x, z: p.z, off: 0, stop: 0 }); q.yaw = p.yaw; q.f.root.visible = true; return; }
  }
  // Angefahren: Der Körper fliegt je nach Tempo, Richtung und Trefferpunkt (Stoß, Schwerkraft, Abprallen, Rutschen), bleibt kurz liegen und steht wieder auf.
  #hit(q, vx, vz, nx, nz, power) {
    const sp = Math.hypot(vx, vz); if (sp > 24) { vx *= 24 / sp; vz *= 24 / sp; } power = Math.min(power, 32); q.flee = 0; q.stop = 0; q.h = { x: q.x, y: 0.95, z: q.z, vx: vx * 0.85 + nx * power * 0.35, vz: vz * 0.85 + nz * power * 0.35, vy: Math.min(8.5, 1.1 + power * 0.2), a: 0, wa: Math.min(11, 1.6 + power * 0.32), ws: (Math.random() - 0.5) * Math.min(7, power * 0.25), t: 0, lie: 0, up: 0, s: 0 };
    if (sp > 0.5) q.yaw = Math.atan2(-vx, -vz); q.h.s0 = q.yaw;   // schaut zum Auto und kippt nach hinten weg
  }
  #fly(q, dt) {
    const h = q.h, C = this.P.city, o = q.f.root; h.t += dt;
    if (!h.lie) {
      for (let left = Math.min(dt, 0.1); left > 1e-4; left -= 0.017) {   // kleine Schritte, damit niemand durch Wände fliegt
        const s = Math.min(left, 0.017), ground = 0.17 + 0.1 * Math.abs(Math.cos(h.a)); h.vy -= 13 * s; const x = h.x + h.vx * s, z = h.z + h.vz * s;
        if (!C.isFree(x, z, 0.35) && C.isFree(h.x, h.z, 0.2)) { if (!C.isFree(x, h.z, 0.35)) h.vx *= -0.35; else h.vz *= -0.35; h.vx *= 0.7; h.vz *= 0.7; h.ws *= -0.6; } else { h.x = x; h.z = z; }
        h.y += h.vy * s; h.a -= h.wa * s; q.yaw += h.ws * s;
        if (h.y <= ground) { h.y = ground; if (h.vy < -2.4) { this.P.game.audio.crash?.(Math.min(0.12, -h.vy * 0.012)); h.vy *= -0.32; h.wa *= 0.62; h.vx *= 0.78; h.vz *= 0.78; } else { h.vy = 0; const v = Math.hypot(h.vx, h.vz), f = Math.max(0, v - 9 * s) / (v || 1); h.vx *= f; h.vz *= f; h.ws *= 1 - 4 * s; const to = Math.round((h.a - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2; h.a += (to - h.a) * Math.min(1, s * 11); h.wa *= 1 - Math.min(1, 9 * s); if (v < 0.35 && Math.abs(to - h.a) < 0.09) { h.lie = 1.9 + Math.random() * 1.6; h.a = to; break; } } }
      }
    } else if (h.lie > 0) { h.lie -= dt; if (h.lie <= 0) { h.lie = -1; const e = Math.PI * 2; h.a = ((h.a % e) + e) % e; if (h.a > Math.PI) h.a -= e; h.a0 = h.a; } }
    else { h.up += dt / 1.15; const k = Math.min(1, h.up), e = k * k * (3 - 2 * k); h.a = h.a0 * (1 - e); h.y = 0.17 + 0.78 * e; }
    q.x = h.x; q.z = h.z; q.f.animate(dt, 0, h.lie < 0 ? (h.up < 0.75 ? 'crouch' : null) : h.y > 0.6 && !h.lie ? 'flail' : 'limp');
    o.rotation.order = 'YXZ'; o.rotation.set(h.a, q.yaw, 0); const c = Math.cos(h.a) * 0.95, s = Math.sin(h.a) * 0.95; o.position.set(q.x - Math.sin(q.yaw) * s, h.y - c, q.z - Math.cos(q.yaw) * s);
    if (h.up >= 1) { o.rotation.set(0, q.yaw, 0); q.h = null; if (q.spot) return; q.home = 14; q.off = 0; const n = this.P.city.nearest?.(q.x, q.z); if (n?.e) { q.e = n.e; q.s = Math.max(3, Math.min(n.e.len - 3, n.s)); const N = this.P.city.net, a = N.at(q.e, q.s, q.e.w / 2 + 1.7), b = N.at(q.e, q.s, -q.e.w / 2 - 1.7); q.side = Math.hypot(a.x - q.x, a.z - q.z) < Math.hypot(b.x - q.x, b.z - q.z) ? 1 : -1; } }
  }
  // Hitbox: Rechteck vom Auto gegen Kreis vom Menschen, auch wenn das Auto in einem Bild weit fährt
  #carHits(q, dt) {
    const P = this.P, ph = P.player.physics, p = ph.position, v = ph.velocity, sp = Math.hypot(v.x, v.z); if (sp < 1.2 || p.y > 1.6) return; const bike = P.player.streetKind === 'bike', hw = (bike ? 0.35 : 1.02) + 0.3, hl = (bike ? 1.1 : 2.35) + 0.3, sy = Math.sin(ph.yaw), cy = Math.cos(ph.yaw);
    const dx = q.x - p.x, dz = q.z - p.z, f = dx * sy + dz * cy, r = dx * cy - dz * sy, vf = v.x * sy + v.z * cy, sweep = Math.abs(vf) * dt; if (Math.abs(r) > hw || f > hl + (vf < 0 ? sweep : 0) || f < -hl - (vf > 0 ? sweep : 0)) return;
    const side = r / hw, nx = cy * side, nz = -sy * side; this.#hit(q, v.x, v.z, nx, nz, sp); q.h.ws += side * Math.min(5, sp * 0.18); const k = bike ? 0.82 : 0.95; v.multiplyScalar(k); ph.speed *= k;
    P.game.audio.crash?.(Math.min(0.4, 0.08 + sp * 0.008)); if (sp > 6 && !(this.upsT > this.time)) { this.upsT = this.time + 6; P.banner('UPS!', 'Alles gut, gleich wieder auf den Beinen. Pass besser auf!', 1.8); }
  }
  #folk(dt) {
    const P0 = this.P, cam = P0.game.camera, bl = cam.getWorldDirection(this.blickV ||= new T.Vector3()), P = P0, n = P.city.net, C = P.city, pp = P.strasse.physics.position, sp = Math.abs(P.player.physics.speed), driving = P.driving; this.near = null; let nd = 2.1;
    for (const q of this.folk) {
      if (this.away) { q.f.root.visible = false; continue; } q.wait = (q.wait || 0) - dt; const d = q.e ? Math.hypot(q.x - pp.x, q.z - pp.z) : 999; if (d > (P.big ? 105 : 130)) { if (q.wait <= 0) { q.wait = P.big && this.time - (this.nahK?.sprung ?? -9) < 1.5 ? 0.05 : 0.5 + Math.random(); this.#place(q, 45, P.big ? 90 : 110); } continue; } q.f.root.visible = true;
      if (q.h) { this.#fly(q, dt); if (q.h && !q.h.lie && Math.hypot(q.h.vx, q.h.vz) > 3.5) for (const o of this.folk) if (o !== q && o.e && !o.h && o.f.root.visible && q.h.y < 1.7 && Math.hypot(o.x - q.x, o.z - q.z) < 0.75) { const a = q.h; this.#hit(o, a.vx * 0.6, a.vz * 0.6, 0, 0, Math.hypot(a.vx, a.vz) * 0.6); a.vx *= 0.55; a.vz *= 0.55; } continue; }
      if (driving && d < 9 + sp * dt) { this.#carHits(q, dt); if (q.h) continue; }
      let v = q.v, pose = null; q.stop = Math.max(0, (q.stop || 0) - dt); if (q.stop > 0) { v = 0; pose = 'talk'; }
      if (driving && d < 13 && sp > 5 && q.k % 3) q.flee = 0.9; q.flee = Math.max(0, (q.flee || 0) - dt); q.off += ((q.flee > 0 ? 2.6 : 0) - q.off) * Math.min(1, dt * (q.flee > 0 ? 4.5 : 1.2)); if (q.flee > 0) { v = 3.4; pose = 'panic'; }   // springt zur Seite, wenn ein Auto kommt
      q.s += q.dir * v * dt; if (q.s < 3 || q.s > q.e.len - 3) { q.dir *= -1; q.s = Math.max(3, Math.min(q.e.len - 3, q.s)); }
      const a = n.at(q.e, q.s, q.side * (q.e.w / 2 + 1.7 + q.off + (q.neben || 0))); let x = a.x, z = a.z; if (!C.isFree(x, z, 0.4)) { const b = n.at(q.e, q.s, q.side * (q.e.w / 2 + 0.5)); x = b.x; z = b.z; if (!C.isFree(x, z, 0.3)) { q.dir *= -1; q.s += q.dir * 1.2; } }
      if (q.home > 0) { q.home -= dt; const ax = x - q.x, az = z - q.z, L = Math.hypot(ax, az); if (L < 0.4) q.home = 0; else { q.s -= q.dir * v * dt; v = 1.5; const m = Math.min(1, v * dt / L); x = q.x + ax * m; z = q.z + az * m; q.x = x; q.z = z; a.yaw = Math.atan2(ax, az) + (q.dir < 0 ? Math.PI : 0); } }   // nach dem Aufstehen zurück auf den Gehweg gehen
      const k = Math.min(1, dt * 6); q.x += (x - q.x) * k; q.z += (z - q.z) * k; const ty = q.stop > 0 ? Math.atan2(pp.x - q.x, pp.z - q.z) : a.yaw + (q.dir < 0 ? Math.PI : 0); q.yaw += Math.atan2(Math.sin(ty - q.yaw), Math.cos(ty - q.yaw)) * Math.min(1, dt * 7);
      const sh = d < 32; if (sh !== q.sh) { q.sh = sh; q.f.root.traverse((o) => { if (o.isMesh) o.castShadow = sh; }); }
      q.f.root.position.set(q.x, 0, q.z); q.f.root.rotation.y = q.yaw; q.acc = (q.acc || 0) + dt; q.n = (q.n || 0) + 1; const hinten = d > 12 && P.big && (q.x - cam.position.x) * bl.x + (q.z - cam.position.z) * bl.z < -4; if (!hinten && (d < 30 || (q.n + q.k) % (d > 60 ? 4 : 3) === 0)) { q.f.animate(Math.min(q.acc, 0.2), v, pose); q.acc = 0; }
      if (!driving && d < 0.7 && d > 0.01) { const w = P.crew.walker.physics.position, m = (0.7 - d) / d; w.x += (w.x - q.x) * m; w.z += (w.z - q.z) * m; } if (!driving && d < nd && !q.flee) { nd = d; this.near = q; }
    }
  }
  // Menschen auf dem Markt und den Plätzen: stehen in kleinen Gruppen, reden, winken; Verkäufer hinter den Ständen
  #spots(n) {
    const E = this.P.city.extra || { people: [], stalls: [] }; this.crowd = []; this.spots = []; if (!this.P.city.extra && !this.P.city.strandOrte) return; const C = this.P.city, left = E.people.map((p) => [...p]), r = rng(77);
    for (const [x, z, yaw] of E.stalls) {   // Verkäufer neben der Theke, davor Kunden
      const s = Math.sin(yaw), c = Math.cos(yaw), at = (f, q) => [x + s * f + c * q, z + c * f - s * q], [vx, vz] = at(1.5, 1.75); this.spots.push({ x: vx, z: vz, yaw: yaw - 0.5, pose: 'talk', stall: true });
      for (const [f, q] of [[2.9, -0.5], [3.3, 0.6]].slice(0, 1 + (r() < 0.6 ? 1 : 0))) { const [kx, kz] = at(f, q); if (C.isFree(kx, kz, 0.3)) this.spots.push({ x: kx, z: kz, yaw: yaw + Math.PI, pose: 'talk' }); }
    }
    while (left.length) {
      const a = left.shift(); let bi = -1, bd = 13; left.forEach((b, i) => { const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < bd) { bd = d; bi = i; } });
      const w = r() * 6.28; this.spots.push({ x: a[0], z: a[1], yaw: w, pose: bi >= 0 ? 'talk' : null }); if (bi < 0) continue; left.splice(bi, 1);
      const x = a[0] + Math.sin(w) * 1.15, z = a[1] + Math.cos(w) * 1.15; if (C.isFree(x, z, 0.3)) this.spots.push({ x, z, yaw: w + Math.PI, pose: 'talk' });
    }
    // Strand: Gäste an der Bar, Volleyball, Rettungsschwimmer, Leute an den Brettern und Spaziergänger am Wasser
    const bei = { bar: [[-2, 3.3, Math.PI, 'talk'], [-1.1, 3.4, Math.PI, 'drink'], [1.6, 3.5, 2.6, 'talk'], [5.2, 1.5, -1.2, 'dance'], [6.3, 0.8, -1.9, 'dance']], volley: [[-2.2, -2.1, 0, 'cheer'], [2, -1.6, 0.3, null], [-1.6, 1.9, 3.1, null], [2.4, 2.3, 3.3, 'clap']], turm: [[1.9, 2.6, 0.2, 'lookup']], bretter: [[-1.4, 1.9, 3, 'talk'], [-0.3, 2, 3.6, 'talk']], decken: [[5, 2.2, 0.3, 'handy']] };
    for (const [x, z, y, art] of C.strandOrte || []) for (const [a, b, w, pose] of bei[art] || []) { const s = Math.sin(y), c = Math.cos(y), px = x + c * a + s * b, pz = z - s * a + c * b; if (C.isFree(px, pz, 0.35) && !C.waterAt(px, pz)) this.spots.push({ x: px, z: pz, yaw: y + w, pose }); }
    this.decken = C.deckenLeute?.length ? new Strandleute(C.deckenLeute, this.group) : null;
    if (C.strandOrte) for (let x = -480, k = 0; x < 480; x += 34, k++) for (const q of k % 2 ? [0] : [0, 1]) this.spots.push({ x, z: STRAND(x) - 3, yaw: 0, pose: null, geh: { x, k, q } });
    this.crowd = Array.from({ length: n }, (_, k) => { const f = buildFigure({ ...person(k * 5 + 1, 'draussen'), ...(C.strandOrte ? { mensch: SOMMER[k % 7] } : {}) }); f.root.visible = false; this.group.add(f.root); return { f, k, x: 0, z: 0, yaw: 0, spot: null }; });
  }
  // Spaziergänger gehen am Wasser hin und her
  #gehweg(s) { const g = s.geh, t = (this.time * 1.15 + g.k * 23) % 120; s.x = g.x + (t < 60 ? t : 120 - t) - 30; s.z = STRAND(s.x) - 3 - g.q * 0.8 - (g.k % 3); }
  #crowdTick(dt) {
    const P = this.P, pp = P.player.physics.position, sp = Math.abs(P.player.physics.speed), driving = P.driving; let nd = 2.1; if (!this.away) this.decken?.tick(dt, pp); if (!this.crowd.length) return;
    if ((this.spotT = (this.spotT || 0) - dt) <= 0) {   // die nächsten Plätze bekommen Menschen
      this.spotT = 0.6; for (const s of this.spots) if (s.geh) this.#gehweg(s);
      for (const s of this.spots) s.d = Math.hypot(s.x - pp.x, s.z - pp.z); const want = this.spots.filter((s) => s.d < 95).sort((a, b) => a.d - b.d).slice(0, this.crowd.length);
      for (const q of this.crowd) if (q.spot && !want.includes(q.spot) && !q.h) { q.spot.q = null; q.spot = null; }
      for (const s of want) if (!s.q) { const q = this.crowd.find((c) => !c.spot); if (!q) break; q.spot = s; s.q = q; q.x = s.x; q.z = s.z; q.yaw = s.yaw; q.stop = 0; }
    }
    for (const q of this.crowd) {
      const s = q.spot, on = !!s && !this.away; q.f.root.visible = on; if (q.far) q.far.visible = false; if (!on) continue; if (q.h) { this.#fly(q, dt); continue; } const d = Math.hypot(q.x - pp.x, q.z - pp.z);
      if (driving && !s.stall && d < 9 + sp * dt) { this.#carHits(q, dt); if (q.h) continue; }
      q.stop = Math.max(0, (q.stop || 0) - dt); if (s.geh) this.#gehweg(s); const ax = s.x - q.x, az = s.z - q.z, L = Math.hypot(ax, az), go = s.geh ? !(q.stop > 0) : L > 0.25; let ty = q.stop > 0 ? Math.atan2(pp.x - q.x, pp.z - q.z) : go ? Math.atan2(ax, az) : s.yaw; if (go) { const m = Math.min(1, 1.4 * dt / (L || 1)); q.x += ax * m; q.z += az * m; }
      if (!go && !s.geh && d > (q.isFar ? 24 : 27) && q.f.root.scale.x) {   // weit weg: stehendes Bild aus einem Teil
        if (!q.far) { q.f.animate(0.5, 0, 'talk'); q.far = stillFigure(q.f); this.group.add(q.far); } q.isFar = true; q.f.root.visible = false; q.far.visible = true; q.far.position.set(q.x, 0, q.z); q.far.rotation.y = q.yaw = s.yaw; continue;
      } q.isFar = false;
      q.yaw += Math.atan2(Math.sin(ty - q.yaw), Math.cos(ty - q.yaw)) * Math.min(1, dt * 6); q.f.root.position.set(q.x, 0, q.z); q.f.root.rotation.set(0, q.yaw, 0); q.acc = (q.acc || 0) + dt; q.n = (q.n || 0) + 1;
      if (d < 25 || (q.n + q.k) % 4 === 0) { const t = Math.floor(this.time / 3.5 + q.k * 0.5) % 3; q.f.animate(q.acc, go ? 1.4 : 0, go ? null : q.stop > 0 ? 'talk' : s.pose && s.pose !== 'talk' ? s.pose : (s.pose && t < 2 && (q.k + t) % 2) ? 'talk' : null); q.acc = 0; }
      if (!driving && !s.stall && d < 0.7 && d > 0.01) { const w = P.crew.walker.physics.position, m = (0.7 - d) / d; w.x += (w.x - q.x) * m; w.z += (w.z - q.z) * m; } if (!driving && d < (s.stall ? 3.2 : nd)) { nd = Math.min(nd, d); this.near = q; }
    }
  }
  get solids() { return this.room?.solids || []; }
  get place() { return this.room?.place; }
  get away() { return (this.inside && !this.P.tuer?.aktiv) || !!(this.ski?.on && !this.ski.welt); }   // bei offener Tür bleibt die Straße sichtbar
  // Stufe vor der Haustür (auch wenn die Tür zu ist)
  stufe(p) { if (this.away || this.inside) return 0; for (const d of this.doors) if (d.kind !== 'ski' && Math.abs(p.x - d.x) < 3 && Math.abs(p.z - d.z) < 3) { const k = d.k || 1, S = Math.sin(d.yaw), C = Math.cos(d.yaw), s = (p.x - d.x) * S + (p.z - d.z) * C, t = (p.x - d.x) * C - (p.z - d.z) * S; if (Math.abs(t) < 1.3 * k && s > -1.4) return 0.14 * k * Math.max(0, Math.min(1, (1.1 * k + 0.3 - s) / 0.3)); } return 0; }

  // ------------------------------------------------------------ Haustüren: an echten Hauswänden neben der Straße
  #findDoors() {
    const C = this.P.city, n = C.net, r = rng(4242), out = [], pp = this.site || startPunkt(C), avoid = [...Object.values(C.places || {}).map((q) => [q.x, q.z]), ...(C.pads || []).map((q) => [q.x ?? q[0], q.z ?? q[1]])], hoch = (x, z) => C.roofAt(x, z);
    // Follower City: nur an echten Haustüren im Modell, gut verteilt und nah an der Straße
    if (C.extra) { const L = C.extra.doors.filter((d) => d.r < 24 && [2.4, 3.2].every((k) => C.isFree(d.x + d.nx * k, d.z + d.nz * k, 0.4) && !C.waterAt(d.x + d.nx * k, d.z + d.nz * k))).sort((a, b) => Math.hypot(a.x - pp.x, a.z - pp.z) - Math.hypot(b.x - pp.x, b.z - pp.z)); for (const gap of [70, 34]) for (const d of L) if (out.length < 15 && !out.some((o) => Math.hypot(o.x - d.x, o.z - d.z) < gap)) out.push({ x: d.x, z: d.z, nx: d.nx, nz: d.nz, yaw: Math.atan2(d.nx, d.nz), k: 1.6 }); }
    // Haustür an dieser Stelle der Straße? (gap = Abstand zu anderen Türen, rand = zu Bank, Casino …)
    const pruef = (q, side, gap, rand) => {
      let hit = null; for (let l = q.e.w / 2 + 1; l < q.e.w / 2 + 26; l += 0.4) { const a = n.at(q.e, q.s, side * l); if (C.waterAt(a.x, a.z)) break; if (!C.isFree(a.x, a.z, 0.06)) { hit = a; break; } } if (!hit) return null;
      const h = C.push(hit.x, hit.z, 1.2); if (!h) return null; for (let k = 0; k < 40 && !C.isFree(hit.x, hit.z, 0.01); k++) hit = { ...hit, x: hit.x + h.nx * 0.02, z: hit.z + h.nz * 0.02 }; const x = hit.x + h.nx * 0.05, z = hit.z + h.nz * 0.05, tx = -h.nz, tz = h.nx, y = hoch(x - h.nx * 2, z - h.nz * 2);
      if (y < 6.5 || y > 90 || hoch(x - h.nx * 2 + tx, z - h.nz * 2 + tz) < 3.6 || hoch(x - h.nx * 2 - tx, z - h.nz * 2 - tz) < 3.6) return null;
      if (C.isFree(x - h.nx * 0.9 + tx, z - h.nz * 0.9 + tz, 0) || C.isFree(x - h.nx * 0.9 - tx, z - h.nz * 0.9 - tz, 0) || [-1.7, 1.7].some((s) => C.isFree(x - h.nx * 1.1 + tx * s, z - h.nz * 1.1 + tz * s, 0) || hoch(x - h.nx * 2 + tx * s, z - h.nz * 2 + tz * s) < 5) || ![1.2, 2.2, 3.2].every((d) => C.isFree(x + h.nx * d, z + h.nz * d, 0.5))) return null;
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < gap) || avoid.some((o) => Math.hypot(o[0] - x, o[1] - z) < rand)) return null;
      return { x, z, nx: h.nx, nz: h.nz, yaw: Math.atan2(h.nx, h.nz) };
    };
    // Apex City: feste Plätze, falls dort noch eine Wand steht. Sonst suchen: Läden in ihrem Viertel, der Rest sind Wohnungen
    const fest = this.P.big && TUEREN.every(([, x, z, y]) => { const a = Math.sin(y), b = Math.cos(y); return C.isFree(x + a * 1.2, z + b * 1.2, 0.5) && !C.isFree(x - a * 0.9, z - b * 0.9, 0); }); if (fest) for (const [kind, x, z, yaw] of TUEREN) out.push({ x, z, nx: Math.sin(yaw), nz: Math.cos(yaw), yaw, kind });
    if (this.P.big && !fest) for (const [kind, wx, wz] of LAEDEN) {
      const L = []; for (const e of n.edges) if (e.name !== 'tunnel') for (let s = 8; s < e.len - 8; s += 2.5) { const a = n.at(e, s, 0), d = Math.hypot(a.x - wx, a.z - wz); if (d < 110) L.push([d, e, s]); }
      L.sort((a, b) => a[0] - b[0]); let d = null; for (const [, e, s] of L) { d = pruef({ e, s }, 1, 13, 20) || pruef({ e, s }, -1, 13, 20); if (d) break; } if (d) out.push({ ...d, kind });
    }
    for (let t = 0; t < 2600 && out.length < 15 && !C.extra && !fest; t++) { const q = n.randomSpot(8, r), d = pruef(q, r() < 0.5 ? -1 : 1, 48, 26); if (d) out.push(d); }
    out.sort((a, b) => Math.hypot(a.x - pp.x, a.z - pp.z) - Math.hypot(b.x - pp.x, b.z - pp.z)); const seq = [this.site ? 'flat' : 'home', 'cafe', 'shop', 'auto', 'disco', 'flat', 'cafe', 'flat', 'flat', 'disco', 'shop', 'flat', 'cafe', 'flat', 'flat'];
    out.forEach((d, i) => { d.kind ||= this.P.big ? 'flat' : seq[i]; });
    if (this.site) { const v = this.site; for (let i = out.length - 1; i >= 0; i--) if (Math.hypot(out[i].x - v.x, out[i].z - v.z) < 22) out.splice(i, 1); out.unshift({ x: v.x, z: v.z, nx: Math.sin(v.yaw), nz: Math.cos(v.yaw), yaw: v.yaw, k: 1.25, kind: 'home' }); }
    // Skifahren gibt es nur in Apex City, weil dort wirklich ein Berg steht (kein Lift ohne Berg am Straßenrand)
    // Apex City: der Skiberg am Nordrand. Die Tür ist der blaue Ring an der Talstation
    if (this.P.big) out.push({ x: SKI_ORT.x + 40, z: SKI_ORT.z + SKI_LEN + 11, yaw: 0, nx: 0, nz: 0, kind: 'ski' });
    return out;
  }
  // Liegt die Tür in einem Laden mit eigenem Schild? Dann kommt ihr Name genau dorthin, sonst hängen zwei Schilder voreinander
  #laden(d) { for (const [k, p] of Object.entries(this.P.city.places || {})) for (const [a, b] of NACHBARN[k] || []) if (Math.abs(d.z - p.z) < 3 && d.x > p.x + a - 0.5 && d.x < p.x + b + 0.5) return { x: p.x + (a + b) / 2, z: p.z + 0.37, w: (b - a) * 0.86 + 0.04 }; return null; }
  #sign(text, col, breit = 512) {
    const cv = document.createElement('canvas'); cv.width = breit; cv.height = 112; const c = cv.getContext('2d'); c.fillStyle = '#10131c'; c.fillRect(0, 0, breit, 112); c.strokeStyle = col; c.lineWidth = 9; c.strokeRect(8, 8, breit - 16, 96); c.fillStyle = '#fff'; c.font = '800 54px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, breit / 2, 60);
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return new T.MeshBasicMaterial({ map: t, side: T.DoubleSide });
  }
  #doorMesh() {
    const frame = new T.MeshStandardMaterial({ color: '#2a2f3a', roughness: 0.45, metalness: 0.3 }), wood = new T.MeshStandardMaterial({ color: '#6b3f22', roughness: 0.55 }), glass = new T.MeshStandardMaterial({ color: '#ffd9a0', emissive: '#ffb45a', emissiveIntensity: 0.9, roughness: 0.2 }), step = new T.MeshStandardMaterial({ color: '#8f949c', roughness: 0.9 }), signs = {}, rings = {};
    for (const d of this.doors) {
      const g = new T.Group(), K = KINDS[d.kind], col = K?.col || '#ffffff', add = (w, h, dp, x, y, z, m) => { const q = new T.Mesh(new T.BoxGeometry(w, h, dp), m); q.position.set(x, y, z); q.castShadow = true; g.add(q); return q; };
      if (d.kind === 'ski' && this.P.big) { /* die Talstation steht schon da, siehe Ski.js */ } else if (d.kind === 'ski') {
        for (const s of [-1, 1]) add(0.25, 3.4, 0.25, s * 1.9, 1.7, 0, frame); add(4.6, 0.25, 2.6, 0, 3.5, 0, new T.MeshStandardMaterial({ color: '#eef4ff', roughness: 0.6 })); add(1.9, 2, 1.7, 0, 1.3, 0, new T.MeshStandardMaterial({ color: '#e0243f', roughness: 0.3, metalness: 0.3 })); add(1.94, 0.75, 1.5, 0, 1.75, 0, glass);
        const s = new T.Mesh(new T.PlaneGeometry(4.4, 0.95), this.#sign('🎿 SKIPARK', '#7fd8ff')); s.material.side = T.FrontSide; s.position.set(0, 4.15, 0.02); g.add(s); const s2 = s.clone(); s2.rotation.y = Math.PI; s2.position.z = -0.02; g.add(s2);
      } else {
        for (const s of [-1, 1]) add(0.16, 2.8, 0.34, s * 0.86, 1.4, 0.1, frame); add(1.9, 0.18, 0.4, 0, 2.83, 0.12, frame); d.blatt = blatt(1.56, 2.6); d.blatt.position.set(0, 0.14, 0.05); g.add(d.blatt);
        add(2.3, 0.14, 1.1, 0, 0.07, 0.55, step); const N = Math.abs(d.yaw) < 0.1 && this.#laden(d); if (N) { const k = d.k || 1, s = new T.Mesh(new T.PlaneGeometry(N.w / k, 0.76 / k), this.#sign(`${K.icon} ${K.name}`, col, Math.round(112 * N.w / 0.76))); s.position.set((N.x - d.x) / k, 3.98 / k, (N.z - d.z) / k); g.add(s); }
        else { const aw = add(2.5, 0.09, 1.15, 0, 3.02, 0.6, new T.MeshStandardMaterial({ color: col, roughness: 0.7 })); aw.rotation.x = 0.22; const s = new T.Mesh(new T.PlaneGeometry(2.7, 0.6), signs[d.kind] ||= this.#sign(`${K.icon} ${K.name}`, col)); s.position.set(0, 3.55, 0.2); g.add(s); }
      }
      const ring = new T.Mesh(new T.RingGeometry(0.75, 0.95, 32).rotateX(-Math.PI / 2), rings[d.kind] ||= new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, depthWrite: false, side: T.DoubleSide })); ring.position.set(0, 0.17, 1.5); if (d.kind === 'ski') ring.position.z = 2.2; g.add(ring);
      const K2 = d.k || 1, far = d.kind === 'ski' ? 2.2 : 1.5 * K2; g.scale.setScalar(K2); g.position.set(d.x, 0, d.z); g.rotation.y = d.yaw; this.group.add(g); d.g = g; d.sx = d.x + Math.sin(d.yaw) * far; d.sz = d.z + Math.cos(d.yaw) * far;
    }
  }

  // ------------------------------------------------------------ Zimmer
  // Steht die Kamera im Zimmer, muss die Stadt nicht mitgezeichnet werden. Gibt zurück, was gerade weg kann.
  nurZimmer(cam) { const R = this.inside && this.room, p = cam.position; if (!R || p.y > 12 || Math.abs(p.x - R.place.x) > R.W + 3 || Math.abs(p.z + R.D / 2) > R.D / 2 + 4) return null; return [this.P.city.group, this.P.traffic.group].filter((o) => o?.visible); }
  #build(kind, px) {
    const K = KINDS[kind], HI = K.h || ROOM_H, W = K.w / 2, D = K.d, G = new T.Group(), R = { p: this.P, kind, room: G, solids: [], acts: [], place: { x: px, z: 0 }, level: Object.keys(KINDS).indexOf(kind), time: 0, D, W, spin: [] }; G.position.set(px, 0.1, 0); G.visible = false; this.group.add(G);
    const mats = {}, mat = (c, o = {}) => (mats[c + JSON.stringify(o)] ||= new T.MeshStandardMaterial({ color: c, roughness: 0.75, envMapIntensity: 0.25, ...o })), glow = (c, k = 2) => new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), toneMapped: false });
    const box = (x0, x1, z0, z1, h, m, o = {}) => { const q = new T.Mesh(new T.BoxGeometry(x1 - x0, h, z1 - z0), m); q.position.set((x0 + x1) / 2, (o.y || 0) + h / 2, (z0 + z1) / 2); q.receiveShadow = true; G.add(q); if (!o.deco) { const s = { x0: x0 + px, x1: x1 + px, z0, z1, low: h < 2, h: h < 1.3 ? h : undefined }; R.solids.push(s); q.userData.s = s; } return q; };
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'); if (kind === 'flat') for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { c.fillStyle = K.floor[(i + j) % 2]; c.fillRect(j * 64 + (i % 2) * 20 - 20, i * 32, 84, 31); } else { c.fillStyle = K.floor[0]; c.fillRect(0, 0, 128, 128); c.fillStyle = K.floor[1]; c.fillRect(0, 0, 64, 64); c.fillRect(64, 64, 64, 64); }
    const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(K.w / 2, D / 2); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    const fl = new T.Mesh(new T.PlaneGeometry(K.w, D).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: t, roughness: 0.4, envMapIntensity: 0.3 })); fl.position.set(0, 0.02, -D / 2); fl.receiveShadow = true; G.add(fl); const ce = box(-W, W, -D, 0, 0.2, mat(kind === 'disco' ? '#0d0a18' : '#ece7de'), { y: HI, deco: true }); ce.castShadow = true;
    const wall = kind === 'home' || kind === 'auto' ? mat(K.wall) : new T.MeshStandardMaterial({ map: wandBild(kind), roughness: 0.85, envMapIntensity: 0.25 }); { // Vorderwand mit echtem Loch für die Tür
      const kT = kind === 'home' && this.P.big ? 1.25 : 1, tw = R.tw = 1.56 * kT, th = R.th = 2.6 * kT, uv = (q) => { const P0 = q.geometry.attributes.position, U = q.geometry.attributes.uv, N = q.geometry.attributes.normal; for (let i = 0; i < P0.count; i++) if (Math.abs(N.getZ(i)) > 0.5) U.setXY(i, (P0.getX(i) + q.position.x + W) / (2 * W), (P0.getY(i) + q.position.y) / HI); q.castShadow = true; };
      uv(box(-W, -tw / 2, -0.1, 0.2, HI, wall)); uv(box(tw / 2, W, -0.1, 0.2, HI, wall)); uv(box(-tw / 2, tw / 2, -0.1, 0.2, HI - th - 0.02, wall, { y: th + 0.02, deco: true })); box(-tw / 2, tw / 2, 0, 0.21, 0.02, mat('#3a2a1e'), { deco: true });
      R.schloss = { x0: px - tw / 2, x1: px + tw / 2, z0: -0.1, z1: 0.2 }; R.solids.push(R.schloss); R.blatt = blatt(tw, th); R.blatt.position.set(0, 0.02, 0.1); G.add(R.blatt); }
    box(-W, W, -D - 0.2, -D, HI, wall).castShadow = true; box(-W - 0.2, -W, -D, 0, HI, wall).castShadow = true; box(W, W + 0.2, -D, 0, HI, wall).castShadow = true;
    for (const s of [-1, 1]) box(s * (W - 0.03) - 0.03, s * (W - 0.03) + 0.03, -D, 0, 0.14, mat('#f4efe6'), { deco: true });
    const lamp = (x, z, col = '#ffe9c8') => { const q = new T.Mesh(new T.SphereGeometry(0.2, 16, 12), glow(col, 1.8)); q.position.set(x, HI - 0.45, z); G.add(q); box(x - 0.01, x + 0.01, z - 0.01, z + 0.01, 0.3, mat('#222'), { y: HI - 0.3, deco: true }); };
    const win = (z, side) => { box(side * (W - 0.02) - 0.03, side * (W - 0.02) + 0.03, z - 0.8, z + 0.8, 1.3, glow('#ffc98a', 1.05), { y: 1.1, deco: true }); for (const q of [-0.8, 0, 0.8]) box(side * (W - 0.05) - 0.04, side * (W - 0.05) + 0.04, z + q - 0.04, z + q + 0.04, 1.4, mat('#f7f4ee'), { y: 1.05, deco: true }); };
    const act = (x, z, r, text, go) => R.acts.push({ x, z, r, text, go });
    const sofa = (x, z, yaw, col, text = 'Hinsetzen') => { const v = Math.abs(Math.sin(yaw)) > 0.5, a = v ? 0.45 : 1.1, b = v ? 1.1 : 0.45, m = mat(col, { roughness: 0.95 }), q = box(x - a, x + a, z - b, z + b, 0.44, m), bx = x - Math.sin(yaw) * 0.42, bz = z - Math.cos(yaw) * 0.42; box(bx - (v ? 0.13 : 1.1), bx + (v ? 0.13 : 1.1), bz - (v ? 1.1 : 0.13), bz + (v ? 1.1 : 0.13), 0.92, m, { deco: true }); for (const s of [-1, 1]) box(x + (v ? 0 : s * 1.18) - (v ? 0.45 : 0.1), x + (v ? 0 : s * 1.18) + (v ? 0.45 : 0.1), z + (v ? s * 1.18 : 0) - (v ? 0.1 : 0.45), z + (v ? s * 1.18 : 0) + (v ? 0.1 : 0.45), 0.62, m, { deco: true }); act(x + Math.sin(yaw) * 0.9, z + Math.cos(yaw) * 0.9, 1.25, text, () => this.sit(x + Math.sin(yaw) * 0.08, z + Math.cos(yaw) * 0.08, yaw, q.userData.s)); };
    const chair = (x, z, yaw, col, seat = true) => { const q = box(x - 0.22, x + 0.22, z - 0.22, z + 0.22, 0.46, mat(col)), bx = x - Math.sin(yaw) * 0.2, bz = z - Math.cos(yaw) * 0.2, v = Math.abs(Math.sin(yaw)) > 0.5; box(bx - (v ? 0.03 : 0.22), bx + (v ? 0.03 : 0.22), bz - (v ? 0.22 : 0.03), bz + (v ? 0.22 : 0.03), 0.95, mat(col), { deco: true }); if (seat) act(x, z, 1, 'Hinsetzen', () => this.sit(x, z, yaw, q.userData.s)); };
    const table = (x, z, r, col) => { const q = new T.Mesh(new T.CylinderGeometry(r, r, 0.06, 26), mat(col, { roughness: 0.35 })); q.position.set(x, 0.74, z); G.add(q); box(x - 0.06, x + 0.06, z - 0.06, z + 0.06, 0.72, mat('#22252c'), { deco: true }); R.solids.push({ x0: x - r * 0.8 + px, x1: x + r * 0.8 + px, z0: z - r * 0.8, z1: z + r * 0.8, low: true, h: 0.78 }); };
    const plant = (x, z) => { box(x - 0.2, x + 0.2, z - 0.2, z + 0.2, 0.4, mat('#c9603a')); for (let k = 0; k < 7; k++) { const q = new T.Mesh(new T.SphereGeometry(0.26, 8, 6).scale(0.5, 1.5, 0.22), mat('#2f8a4a')); q.position.set(x + Math.sin(k * 0.9) * 0.2, 0.75 + (k % 3) * 0.14, z + Math.cos(k * 0.9) * 0.2); q.rotation.set(Math.cos(k * 0.9) * 0.5, 0, -Math.sin(k * 0.9) * 0.5); G.add(q); } };
    const people = R.people = new People(R); act(0, -0.6, 1.25, 'Tür aufmachen', () => this.oeffnen(this.back)); R.acts[R.acts.length - 1].tuer = true;
    if (kind === 'home') { furnishVilla(this, R, { G, W, D, H: HI, px, box, mat, glow, act, sofa, chair, table, plant, lamp, win }); }
    else if (kind === 'flat') {
      const me = kind === 'home', cl = me ? '#2f5f8a' : '#8a3f4a'; win(-D * 0.35, -1); win(-D * 0.7, -1); lamp(-W * 0.4, -D * 0.4); lamp(W * 0.5, -D * 0.65);
      box(-W + 1.2, -W + 4.6, -D * 0.5 - 1.3, -D * 0.5 + 1.3, 0.025, mat(me ? '#c9b38a' : '#5a6f9a', { roughness: 1 }), { deco: true });
      sofa(-W + 0.75, -D * 0.5, Math.PI / 2, cl, 'Fernsehen'); const tx = -W + 5.2; box(tx - 0.25, tx + 0.25, -D * 0.5 - 1, -D * 0.5 + 1, 0.45, mat('#3a2a1e')); const cvT = document.createElement('canvas'); cvT.width = 160; cvT.height = 90; R.tv = { c: cvT.getContext('2d'), t: new T.CanvasTexture(cvT), on: true }; R.tv.t.colorSpace = T.SRGBColorSpace;
      const tv = new T.Mesh(new T.PlaneGeometry(1.7, 0.96), new T.MeshBasicMaterial({ map: R.tv.t })); tv.rotation.y = -Math.PI / 2; tv.position.set(tx - 0.05, 1.05, -D * 0.5); G.add(tv); box(tx - 0.04, tx + 0.02, -D * 0.5 - 0.9, -D * 0.5 + 0.9, 1.06, mat('#0c0d10'), { y: 0.52, deco: true });
      box(W - 0.7, W, -D + 0.1, -D + 3.6, 0.92, mat('#e9e4da')); box(W - 0.74, W, -D + 0.1, -D + 3.6, 0.05, mat('#3b3f47', { roughness: 0.25 }), { y: 0.92, deco: true }); for (const z of [-D + 0.8, -D + 1.6, -D + 2.4]) box(W - 0.45, W, z - 0.36, z + 0.36, 0.7, mat('#e9e4da'), { y: 1.7, deco: true });
      box(W - 0.75, W, -D + 3.7, -D + 4.5, 1.95, mat('#c9ced6', { metalness: 0.7, roughness: 0.3 })); act(W - 1.2, -D + 4.1, 1.1, 'Kühlschrank: etwas essen', () => this.#eat('LECKER!', 'Satt und fit'));
      if (me) { box(-W + 0.2, -W + 2.3, -D + 0.1, -D + 1.8, 0.5, mat('#3a5f9a', { roughness: 1 })); box(-W + 0.2, -W + 0.8, -D + 0.25, -D + 1.65, 0.14, mat('#f6f4ef'), { y: 0.5, deco: true }); box(-W + 0.1, -W + 0.2, -D + 0.05, -D + 1.85, 1.1, mat('#5a3a22'), { deco: true }); act(-W + 2.7, -D + 1, 1.2, 'Schlafen', () => this.sleep()); box(0.2, 2, -D + 0.02, -D + 0.6, 2.1, mat('#6b4a30')); act(1.1, -D + 1.1, 1.1, 'Kleiderschrank: umziehen', () => this.outfit()); } else { people.add(1.2, -D * 0.5, -1.2, 'talk', 'guest'); people.add(0.3, -D * 0.5 - 0.5, 1.2, 'drink', 'guest'); }
      table(W * 0.45, -D * 0.4, 0.7, '#8a5a34'); chair(W * 0.45 - 1, -D * 0.4, Math.PI / 2, '#5a3a22'); chair(W * 0.45 + 1, -D * 0.4, -Math.PI / 2, '#5a3a22'); plant(-W + 0.6, -0.8);
    } else if (kind === 'cafe') {
      for (const x of [-W * 0.55, 0, W * 0.55]) lamp(x, -D * 0.45); win(-D * 0.35, -1); win(-D * 0.7, 1); box(-W + 0.6, W - 2, -D + 2, -D + 2.7, 1.05, mat('#4a2c1c')); box(-W + 0.55, W - 1.95, -D + 1.95, -D + 2.75, 0.06, mat('#d9c7ab', { roughness: 0.25 }), { y: 1.05, deco: true });
      for (let k = 0; k < 3; k++) box(-W + 0.6, W - 2, -D + 0.02, -D + 0.3, 0.05, mat('#4a2c1c'), { y: 1.2 + k * 0.55, deco: true }); const cup = [mat('#f6f4ef'), mat('#c22a4a'), mat('#2f6db0')]; for (let k = 0; k < 26; k++) { const q = new T.Mesh(new T.CylinderGeometry(0.06, 0.045, 0.13, 10), cup[k % 3]); q.position.set(-W + 1 + (k % 13) * 0.75, 1.32 + Math.floor(k / 13) * 0.55, -D + 0.17); G.add(q); }
      box(-0.6, 0.3, -D + 2.05, -D + 2.6, 0.5, mat('#b9bfca', { metalness: 0.85, roughness: 0.25 }), { y: 1.1, deco: true }); people.add(-1.2, -D + 1.3, 0, 'type', 'clerk'); act(-1, -D + 3.3, 1.5, 'Etwas bestellen', () => this.laden.auf('cafe'));
      [[-W * 0.55, -3], [0.6, -4.2], [W * 0.62, -2.8]].forEach(([x, z], k) => { table(x, z, 0.55, '#8a5a34'); chair(x - 0.95, z, Math.PI / 2, '#3a2a1e', k !== 1); chair(x + 0.95, z, -Math.PI / 2, '#3a2a1e', k === 1); if (k === 1) people.add(x - 0.95, z, Math.PI / 2, 'play', 'guest'); else people.add(x + 0.95, z, -Math.PI / 2, 'play', 'guest'); }); plant(W - 0.6, -0.8); act(0.6, -3, 1.1, 'Reden', () => this.talk());
    } else if (kind === 'disco') {
      R.tiles = []; for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) { const m = new T.MeshBasicMaterial({ toneMapped: false }); box(-4.2 + i * 1.4, -2.86 + i * 1.4, -D * 0.5 - 3.5 + j * 1.4, -D * 0.5 - 2.16 + j * 1.4, 0.04, m, { deco: true }); R.tiles.push(m); }
      const ball = new T.Mesh(new T.IcosahedronGeometry(0.5, 2), new T.MeshStandardMaterial({ color: '#dfe6f5', metalness: 1, roughness: 0.12, flatShading: true, envMapIntensity: 2 })); ball.position.set(0, HI - 0.7, -D * 0.5); G.add(ball); R.spin.push(ball);
      box(-1.6, 1.6, -D + 0.7, -D + 1.5, 1.1, mat('#0f0c1c')); box(-1.6, 1.6, -D + 1.5, -D + 1.53, 0.12, glow('#ff2e88'), { y: 0.5, deco: true }); for (const s of [-1, 1]) { box(s * 3 - 0.55, s * 3 + 0.55, -D + 0.1, -D + 1, 2.2, mat('#0c0b12')); for (const y of [0.55, 1.4]) { const q = new T.Mesh(new T.CylinderGeometry(0.36, 0.36, 0.05, 24).rotateX(Math.PI / 2), mat('#2a2a33', { metalness: 0.5 })); q.position.set(s * 3, y, -D + 1.03); G.add(q); } }
      people.add(0, -D + 0.4, 0, 'dance', 'clerk'); [[-3, -5], [2.6, -4.6], [-1.6, -8.4], [3.2, -8.2], [1, -6.2]].forEach(([x, z], k) => people.add(x, z, k * 1.4, 'dance', 'guest')); act(0, -D * 0.5 + 1.2, 3.4, 'Tanzen', () => this.dance()); sofa(-W + 0.75, -2.6, Math.PI / 2, '#5b2a78'); sofa(W - 0.75, -2.6, -Math.PI / 2, '#5b2a78');
    } else if (kind === 'auto') autohaus(this, R, { G, W, D, H: HI, px, box, mat, glow, act, sofa, plant });
    else {
      act(2.8, -D + 2.6, 1.5, 'Schuhe und Kleidung kaufen', () => this.laden.auf('sport'));
      for (const x of [-W * 0.5, W * 0.5]) lamp(x, -D * 0.5, '#f4f8ff'); const cols = ['#c22a4a', '#2f6db0', '#ffd23a', '#2f8a4a', '#7a3cff', '#ff7a1a', '#f6f4ef', '#22252c']; for (const [x, z] of [[-W + 0.5, -3], [-W + 0.5, -6.2], [W - 0.5, -3], [W - 0.5, -6.2]]) { box(x - 0.3, x + 0.3, z - 1.1, z + 1.1, 0.12, mat('#3b3f47')); box(x - 0.02, x + 0.02, z - 1.1, z + 1.1, 0.04, mat('#c9ced6', { metalness: 0.8, roughness: 0.3 }), { y: 1.7, deco: true }); for (let k = 0; k < 9; k++) box(x - 0.24, x + 0.24, z - 1 + k * 0.24, z - 0.9 + k * 0.24, 0.85, mat(cols[(k * 3 + Math.round(x + z)) & 7], { roughness: 1 }), { y: 0.82, deco: true }); }
      box(-1.5, 1.5, -4.6, -3.6, 0.8, mat('#e3d9c8')); for (let k = 0; k < 8; k++) box(-1.35 + (k % 4) * 0.7, -0.8 + (k % 4) * 0.7, -4.5 + Math.floor(k / 4) * 0.48, -4.12 + Math.floor(k / 4) * 0.48, 0.12, mat(cols[k]), { y: 0.8, deco: true }); box(1.6, 4, -D + 1.3, -D + 1.9, 1.05, mat('#3b3f47')); people.add(2.8, -D + 0.8, 0, 'type', 'clerk'); people.add(-2.6, -5, 1.5, null, 'guest', { walk: [[-2.6, -5.4], [-2.4, -2.2], [2.6, -2.2]] });
      box(-W + 0.6, -W + 2.6, -D + 0.02, -D + 0.12, 2.3, mat('#a3142f', { roughness: 1 }), { deco: true }); const mir = new T.Mesh(new T.PlaneGeometry(1, 2), new T.MeshStandardMaterial({ color: '#dfe9f5', metalness: 1, roughness: 0.05, envMapIntensity: 1.4 })); mir.position.set(-W + 3.4, 1.2, -D + 0.02); G.add(mir); act(-W + 2.2, -D + 1.1, 1.5, 'Neues Outfit anprobieren', () => this.outfit());
    }
    if (kind !== 'disco' && kind !== 'shop' && kind !== 'home' && kind !== 'auto') [[-W * 0.55, '#c9603a', '#f1c27b'], [-W * 0.1 - 1.3, '#2f6db0', '#bfe4ff'], [W * 0.25, '#2f8a4a', '#ffe08a']].forEach(([x, a, b], k) => { const z = -0.12, y = 1.45; box(x - 0.55 + (k > 1 ? 0.9 : 0), x + 0.55 + (k > 1 ? 0.9 : 0), z - 0.03, z, 0.8, mat('#2a1e16'), { y, deco: true }); box(x - 0.49 + (k > 1 ? 0.9 : 0), x + 0.49 + (k > 1 ? 0.9 : 0), z - 0.05, z - 0.02, 0.68, mat(b), { y: y + 0.06, deco: true }); box(x - 0.49 + (k > 1 ? 0.9 : 0), x + 0.49 + (k > 1 ? 0.9 : 0), z - 0.06, z - 0.04, 0.26, mat(a), { y: y + 0.06, deco: true }); });
    if (kind !== 'home' && kind !== 'auto') einrichten(kind, { G, W, D, H: HI, px, R, glow, act, sofa, table, chair, plant, eat: (a, b) => this.#eat(a, b) });
    if (kind === 'flat') act(0.8, -D * 0.5, 1.5, 'Reden', () => this.talk());
    G.traverse((o) => { if (o.isMesh && !o.castShadow) o.castShadow = false; }); return R;
  }
  // ------------------------------------------------------------ was kann ich hier tun? (F)
  action(p) {
    if (this.fading || (this.P.tuer?.aktiv && this.P.tuer.k < 1 && !this.P.tuer.schliesst)) return { text: '', go() {} }; if (this.seat) return { text: 'Aufstehen', go: () => this.stand() };
    if (this.ski?.lift) return { text: 'Überspringen', go: () => this.ski.top() };
    if (this.ski?.atLift) return { text: 'Mit dem Skilift hoch', go: () => this.fade(() => this.ski.ride()) };
    if (this.ski?.on && this.ski.valley) return this.P.crew.walker.physics.speed < 3 ? { text: this.ski.welt ? 'Ski abschnallen' : 'Zurück in die Stadt', go: () => (this.ski.welt ? this.backFromSki() : this.fade(() => this.backFromSki())) } : { text: '', go() {} };
    if (this.ski?.on) return !this.ski.done && this.P.crew.walker.physics.speed < 3 && this.ski.t > 1 ? { text: 'Zurück in die Stadt', go: () => this.fade(() => this.backFromSki()) } : { text: '', go() {} };
    if (this.inside) { let b = null, bd = 1e9; for (const a of this.room.acts) { if (a.tuer && this.P.tuer?.aktiv) continue; const d = Math.hypot(p.x - this.room.place.x - a.x, p.z - a.z); if (d < a.r && d / a.r < bd) { bd = d / a.r; b = a; } } return b || { text: '', go() {} }; }
    if (this.P.tuer?.aktiv) return null; { const a = this.aufzug?.action(p) || this.leben?.action(p); if (a) return a; } for (const d of this.doors) if (Math.hypot(p.x - d.sx, p.z - d.sz) < 1.7) return d.kind === 'ski' ? this.ski.welt ? { text: 'Mit dem Skilift hoch', go: () => { this.back = d; this.ski.ride(); } } : { text: 'Zum Skipark', go: () => this.fade(() => { this.back = d; this.ski.park(); }) } : { text: 'Tür aufmachen', go: () => this.oeffnen(d) };
    const ort = this.welt?.action(p); if (ort) return ort;
    if (this.near && !(this.near.stop > 0)) { const q = this.near; return { text: 'Reden', go: () => { q.stop = 4; this.talk(); } }; }
    return null;
  }
  fade(fn) { if (this.fading) return; this.fading = true; this.black.classList.add('on'); this.P.game.audio.click(); setTimeout(() => { if (this.gone) return; fn(); this.P.crew.camYaw = this.P.crew.walker.physics.yaw; this.P.crew.camFirst = true; setTimeout(() => { this.black.classList.remove('on'); this.fading = false; }, 160); }, 330); }
  // Tür aufmachen: von draußen oder von drinnen. In der Follower City sind die Türen zu groß für die Zimmer, dort bleibt die Blende.
  oeffnen(d) {
    const P = this.P, C = P.crew, R = this.rooms[d.kind], k = d.k || 1; if (P.tuer?.aktiv || this.fading) return; if (!P.big) { if (this.inside) this.leave(); else this.fade(() => this.enter(d)); return; }
    this.#hold('work', 0.3); this.back = d; R.car?.(); this.#licht(R, this.inside); R.room.visible = true; const S = Math.sin(d.yaw), K = Math.cos(d.yaw), low = P.game.settings.data.graphics.quality === 'low';
    P.tuer = new Tuer(P, {
      a: { x: d.x + S * 0.015, y: 0.14 * k, z: d.z + K * 0.015, yaw: d.yaw }, i: { x: R.place.x, y: 0.12, z: 0.2, yaw: 0 }, w: 1.56 * k, h: 2.6 * k, blattA: d.blatt, blattI: R.blatt, schloss: R.schloss, waende: R.solids, guete: low ? 0.8 : 1, lampen: [...this.lamps, this.hemi],
      drin: () => this.inside, licht: (an) => { for (const l of [...this.lamps, this.hemi]) l.visible = an; R.room.visible = an; }, dinge: () => [R.room, P.duo?.fig?.root], ohne: () => [this.villa, this.padMesh, this.welt?.group, ...this.doors.map((q) => q.g)],
      wechsel: (rein) => { if (rein) { this.room = R; this.inside = true; C.solids = R.solids; C.duck = false; P.banner(KINDS[d.kind].name.toUpperCase(), d.kind === 'home' ? 'Alles gehört dir: Whirlpool, Kamin, Kino und dein Auto' : 'Schau dich um', 2.2); if (d.kind === 'disco') this.beat = 0; } else { this.inside = false; this.room = null; C.solids = []; } },
      fertig: () => { if (!this.inside) { R.room.visible = false; for (const l of [...this.lamps, this.hemi]) { l.intensity = 0; l.visible = false; } } else R.room.visible = true; },
    });
  }
  #licht(R, an) {
    const disco = R.kind === 'disco'; this.lamps[0].position.set(R.place.x - R.W * 0.4, 2.7, -R.D * 0.4); this.lamps[1].position.set(R.place.x + R.W * 0.4, 2.7, -R.D * 0.65); this.hemi.visible = an; for (const l of this.lamps) { l.visible = an; l.intensity = disco ? 26 : 17; l.color.set(R.kind === 'shop' ? '#f2f6ff' : '#ffe2b8'); } this.hemi.intensity = disco ? 0.25 : 0.95;
  }
  enter(d) {
    this.P.tuer?.ende(); const R = this.room = this.rooms[d.kind], C = this.P.crew, disco = d.kind === 'disco'; this.back = d; this.inside = true; R.room.visible = true; R.car?.(); C.solids = R.solids; C.walker.physics.reset(new T.Vector3(R.place.x, 0.12, -1.5), Math.PI); C.duck = false; this.#licht(R, true);
    this.P.banner(KINDS[d.kind].name.toUpperCase(), d.kind === 'home' ? 'Alles gehört dir: Whirlpool, Kamin, Kino und dein Auto' : 'Schau dich um', 2.2); if (disco) this.beat = 0;
  }
  leave() { this.fade(() => this.raus()); }
  vor(d) { this.#out(d); }
  // zu tief gefallen: das Bild wird dunkel, dann wacht man zu Hause wieder auf
  umgekippt(nass, h) {
    if (this.fading) return; this.fading = true; this.welt?.aktiv?.ende(); this.P.banner(nass ? 'PLATSCH!' : 'DAS WAR ZU HOCH!', `${Math.round(h)} Meter tief gefallen`, 2.2);
    setTimeout(() => { if (this.gone) return; this.black.classList.add('on', 'lang'); setTimeout(() => { if (this.gone) return; const C = this.P.crew, d = this.doors.find((q) => q.kind === 'home') || this.doors[0]; if (C.mode === 'foot' && d) { this.vor(d); C.walker.object.rotation.set(0, d.yaw, 0); } C.down = 0; C.stamina = 1; C.camFirst = true; this.black.classList.remove('on', 'lang'); this.fading = false; this.P.banner('WIEDER FIT!', 'Du bist zu Hause aufgewacht', 2.6); }, 1900); }, 1500);
  }
  raus() { this.P.tuer?.ende(); const d = this.back, C = this.P.crew; this.room.room.visible = false; this.inside = false; this.room = null; C.solids = []; for (const l of [...this.lamps, this.hemi]) { l.intensity = 0; l.visible = false; } this.#out(d); }
  #out(d) { const w = this.P.crew.walker.physics, ski = d.kind === 'ski', v = ski ? 1.1 : 0.6; w.reset(new T.Vector3(d.sx + Math.sin(d.yaw) * v, 0, d.sz + Math.cos(d.yaw) * v), d.yaw + (ski ? Math.PI : 0)); this.P.crew.lastX = w.position.x; this.P.crew.lastZ = w.position.z; }
  backFromSki() {
    const S = this.ski, w = this.P.crew.walker.physics, x = w.position.x, z = w.position.z, yaw = w.yaw; S.stop();
    if (S.welt && z > -930 && this.P.city.isFree(x, z, 0.5)) { w.reset(new T.Vector3(x, 0, z), yaw); this.P.crew.lastX = x; this.P.crew.lastZ = z; } else this.#out(this.back || this.doors.find((d) => d.kind === 'ski'));
  }
  sit(x, z, yaw, s) { const C = this.P.crew, w = C.walker.physics; this.seat = { s, x: w.position.x, z: w.position.z }; if (s) s.off = true; C.busy = true; C.busyPose = 'sit'; w.velocity.set(0, 0, 0); w.position.x = this.room.place.x + x; w.position.z = z; w.yaw = yaw; C.duck = false; }
  stand() { const C = this.P.crew, w = C.walker.physics, t = this.seat; this.seat = null; if (t.s) t.s.off = false; C.busy = false; C.busyPose = null; w.position.x = t.x; w.position.z = t.z; }
  #hold(pose, sec, fn) { const C = this.P.crew; C.busy = true; C.busyPose = pose; this.holdT = sec; this.holdFn = fn; }
  dance() { this.#hold('dance', 6, () => this.P.banner('SUPER GETANZT!', '', 1.4)); }
  talk() { const t = TALK[this.talkI++ % TALK.length]; this.#hold('talk', 1.8); this.P.banner('„' + t + '“', '', 3); }
  #eat(a, b) { this.#hold('drink', 1.8, () => { this.P.crew.stamina = 1; this.P.game.audio.coin?.(); this.P.banner(a, b, 1.8); }); }
  sleep() { if (this.fading) return; this.fading = true; this.black.classList.add('on', 'lang'); setTimeout(() => { if (this.gone) return; this.black.classList.remove('on', 'lang'); this.fading = false; this.P.crew.stamina = 1; this.P.banner('GUTEN MORGEN!', 'Ausgeschlafen', 2.4); }, 2200); }
  outfit() { this.look = (this.look + 1) % OUTFITS.length; const g = this.P.game; g.save.life = { ...(g.save.life || {}), outfit: this.look, an: {} }; writeSave(g.save); this.#dress(); this.P.banner(OUTFITS[this.look].name.toUpperCase(), 'Nochmal drücken für das nächste Outfit', 1.8); }
  anziehen() { this.#dress(); }
  #dress() {
    const C = this.P.crew, w = C.walker, c = this.P.game.playerCarInfo().colors || {}, o = OUTFITS[this.look], f = buildFigure({ shirt: c.primary || '#c22a4a', trim: c.accent || '#ffffff', kind: 'driver', zivil: 1, ...(this.look ? { shirt: o.shirt, trim: o.trim, pants: o.pants } : {}), ...angezogen(this.P.game.save) });
    f.root.position.copy(w.fig.root.position); f.root.rotation.copy(w.fig.root.rotation); f.root.visible = w.fig.root.visible; w.fig.root.removeFromParent(); C.group.add(f.root); w.fig = f; w.object = f.root;
  }

  update(dt) {
    this.time += dt; const c = this.P.auge, pulse = 1 + Math.sin(this.time * 3) * 0.08; for (const d of this.doors) { d.g.visible = !this.away && Math.hypot(d.x - c.x, d.z - c.z) < 260; const ri = d.g.children[d.g.children.length - 1]; ri.scale.set(pulse, 1, pulse); ri.visible = !(this.P.tuer?.aktiv && this.back === d); }
    this.viertel?.update(c, this.away); if (this.padMesh) this.padMesh.visible = !this.away;
    this.ski?.fern(dt, c); this.welt?.update(dt); this.laden.update(); this.aufzug?.update(c); if (!this.P.game.paused) this.leben?.update(dt, c, this.away);
    if (this.villa) this.villa.visible = !this.away && Math.hypot(this.site.x - c.x, this.site.z - c.z) < 520;
    const w = this.away; if (w !== this.awayWas) { this.awayWas = w; this.P.el.classList.toggle('away', w); }
    if (this.holdT > 0 && !this.P.game.paused && (this.holdT -= dt) <= 0) { const C = this.P.crew; C.busy = false; C.busyPose = null; const f = this.holdFn; this.holdFn = null; f?.(); }
    if (!this.P.game.paused) { this.#folk(dt); this.#crowdTick(dt); }
    const tuer = this.P.tuer?.aktiv; if (!this.inside && !tuer) return; const R = this.room || this.rooms[this.back.kind], ph = this.P.crew.walker.physics; R.time += dt; R.people.tick(dt, ph.position.x - R.place.x, ph.position.z, true, ph.speed, false); for (const s of R.spin) s.rotation.y += dt * 0.8; R.tick?.(dt);
    if (R.tiles) { const b = Math.floor(R.time * 2.1), q = 1 - (R.time * 2.1) % 1; R.tiles.forEach((m, i) => m.color.setHSL(((i * 7 + b * 5) % 12) / 12, 0.9, 0.12 + 0.42 * q * ((i * 5 + b * 3) % 4 === 0 ? 1 : 0.35))); this.lamps[0].color.setHSL((b % 6) / 6, 0.9, 0.6); this.lamps[1].color.setHSL(((b + 3) % 6) / 6, 0.9, 0.6); if (b !== this.beat) { this.beat = b; this.P.game.audio.discoBeat?.(b); } }
    if (R.tv && (this.tvT = (this.tvT || 0) - dt) <= 0) {   // im Fernsehen läuft ein Rennen
      this.tvT = 0.08; const x = R.tv.c, t = R.time; x.fillStyle = '#7fc4ff'; x.fillRect(0, 0, 160, 40); x.fillStyle = '#4b8f4a'; x.fillRect(0, 40, 160, 50); const s = Math.sin(t * 0.7) * 26; for (let y = 40; y < 90; y += 2) { const k = (y - 40) / 50, m = 80 + s * (1 - k) ** 2, h = 4 + k * 62; x.fillStyle = Math.sin(18 / (k + 0.08) + t * 14) > 0 ? '#e8e8ea' : '#d32a3f'; x.fillRect(m - h * 1.12, y, h * 2.24, 2); x.fillStyle = '#4a4d55'; x.fillRect(m - h, y, h * 2, 2); }
      const cars = ['#e0243f', '#27c7ff', '#ffb01f']; cars.forEach((c2, i) => { const k = 0.25 + i * 0.24 + Math.sin(t * 0.9 + i * 2) * 0.05, y = 40 + k * 50, m = 80 + s * (1 - k) ** 2 + Math.sin(t + i * 2) * 14 * k, z = 4 + k * 15; x.fillStyle = '#111'; x.fillRect(m - z, y - z * 0.35, z * 2, z * 0.4); x.fillStyle = c2; x.fillRect(m - z * 0.55, y - z * 0.7, z * 1.1, z * 0.6); x.fillRect(m - z, y - z * 0.95, z * 2, z * 0.18); }); x.fillStyle = '#ff2e88'; x.fillRect(4, 4, 30, 11); x.fillStyle = '#fff'; x.font = '900 9px system-ui'; x.fillText('LIVE', 8, 13); R.tv.t.needsUpdate = true;
    }
  }
  draw(x, H, k) { this.welt?.draw(x, H, k); this.leben?.draw(x, H, k, this.P.mapYaw); for (const d of this.doors) { x.save(); x.translate((d.x + H) * k, (d.z + H) * k); x.rotate(-(Math.PI + this.P.mapYaw)); x.font = `${d.kind === 'home' || d.kind === 'ski' ? 10 : 7}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(d.kind === 'ski' ? '🎿' : KINDS[d.kind].icon, 0, 0); x.restore(); } }
  showAll(on) { for (const R of Object.values(this.rooms)) R.room.visible = on || R === this.room; if (this.ski) this.ski.group.visible = on || this.ski.on || this.ski.welt; }
  dispose() {   this.laden.dispose(); this.viertel?.dispose(); // alles freigeben, damit der Speicher beim Wechseln nicht voll läuft
    this.gone = true; this.leben?.dispose(); this.welt?.dispose(); this.unlift?.(); this.unpad?.(); this.unwall?.(); this.ski?.dispose(); this.group.removeFromParent();
    this.group.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose(); } });
  }
}
