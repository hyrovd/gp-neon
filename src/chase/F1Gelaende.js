import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { festeTeile } from './Villa.js?v=20261230163028';
import { buildFigure } from './Figure.js?v=20261230163028';
import { TEAMS } from '../config.js?v=20261230163028';
import { innenFertig, innenStoff } from './Raeume.js?v=20261230163028';

// F1-Gelände in Apex City: Tor, Vorplatz und offene Boxengarage. Man läuft hinein und steigt ins eigene F1-Auto.
// Örtlich: z zeigt zur Straße (0 = Garagentor), x nach rechts.
const T = THREE, W = 36, D = 30, FRONT = 17, HALL = { w: 12, d: 11, h: 5.4 };
const WAND = [[-12.2, -5.5, 0.25, 5.7], [12.2, -5.5, 0.25, 5.7], [0, -11.1, 12.4, 0.25], [-4.1, -8.2, 0.12, 2.8], [4.1, -8.2, 0.12, 2.8]];
const KRAM = [[-8.2, -5.4, 1.05, 2.7], [8.2, -5.4, 1.05, 2.7], [-3.2, -10.2, 0.6, 0.5], [3.2, -10.2, 0.6, 0.5], [-16.2, 5.6, 1.35, 5.4], [-5.6, 15.4, 0.35, 0.35], [5.6, 15.4, 0.35, 0.35], [-11.6, 15.4, 5.6, 0.18], [11.6, 15.4, 5.6, 0.18], [14.5, 2.2, 1.1, 0.5], [10.4, 1.4, 0.5, 0.5]];

export function f1Platz(C, x0, z0) {
  const n = C.net, frei = (x, z) => (C.bauFrei ? C.bauFrei(x, z, 1) : C.isFree(x, z, 1)) && !C.waterAt(x, z) && C.sample(C.roadF, x, z) < -0.3 && Math.abs(C.roofAt(x, z)) < 1; let best = null;
  for (const e of n.edges) if (e.name !== 'tunnel') for (let s = 26; s < e.len - 26; s += 5) for (const sd of [-1, 1]) {
    const o = n.at(e, s, sd * (e.w / 2 + 1.5)), q = n.at(e, s, sd * (e.w / 2 + 16)), d = Math.hypot(q.x - x0, q.z - z0); if (best && d >= best.d) continue;
    if (C.runway && Math.abs(q.x - C.runway.x) < 60) continue;
    const L = Math.hypot(q.x - o.x, q.z - o.z) || 1, ux = (q.x - o.x) / L, uz = (q.z - o.z) / L; let ok = true;
    for (let a = -W / 2; a <= W / 2 && ok; a += 2) for (let b = 0; b <= D; b += 2) if (!frei(o.x + ux * b - uz * a, o.z + uz * b + ux * a)) { ok = false; break; }
    if (ok) best = { d, x: o.x + ux * FRONT, z: o.z + uz * FRONT, yaw: Math.atan2(-ux, -uz) };
  }
  return best;
}
function schild(text, col, w, h, unter) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); const x = c.getContext('2d'), H = c.height; x.fillStyle = '#0b0e18'; x.fillRect(0, 0, 1024, H); x.fillStyle = col; x.fillRect(0, H - 14, 1024, 14); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `italic 900 ${Math.round(H * (unter ? 0.46 : 0.62))}px system-ui`; x.fillText(text, 512, H * (unter ? 0.36 : 0.48), 980); if (unter) { x.fillStyle = col; x.font = `800 ${Math.round(H * 0.2)}px system-ui`; x.fillText(unter, 512, H * 0.74, 960); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t, toneMapped: false }));
}

export class F1Gelaende {
  constructor(L, v) {
    const P = this.P = L.P, C = P.city, g = P.game, G = this.group = new T.Group(); this.v = v; G.name = 'F1-Gelände'; G.position.set(v.x, 0, v.z); G.rotation.y = v.yaw; L.group.add(G);
    this.weg = [C.moebelWeg?.(v.x, v.z, 24), C.gras?.weg?.(v.x, v.z, 23), festeTeile(C, v.x, v.z, v.yaw, [...WAND, ...KRAM])];
    const c = g.playerCarInfo().colors || {}, haupt = c.primary || '#e0243f', teile = {}, std = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.7, ...o });
    const M = { asphalt: innenStoff(std('#3a3d44', { roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -3 }), 'betonboden'), linie: std('#f2f4f8', { polygonOffset: true, polygonOffsetFactor: -5 }), boden: innenStoff(std('#8b919c', { roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -4 }), 'betonboden'), wand: std('#b9c0cb'), aussen: std('#2a2f3b', { roughness: 0.5, metalness: 0.35 }), team: std(haupt, { roughness: 0.4 }), stahl: std('#aab2be', { roughness: 0.3, metalness: 0.8 }), gummi: std('#15161a', { roughness: 0.95 }), rot: std('#e0243f'), gelb: std('#ffd23a'), glas: std('#27415f', { roughness: 0.08, metalness: 0.6 }), licht: new T.MeshBasicMaterial({ color: new T.Color(2.3, 2.35, 2.5), toneMapped: false }), schirm: new T.MeshBasicMaterial({ color: new T.Color(0.2, 0.9, 1.2), toneMapped: false }) };
    const put = (m, q, x, y, z) => { q.translate(x, y, z); (teile[m] ||= []).push(q.index ? q.toNonIndexed() : q); }, box = (m, x0, x1, y0, y1, z0, z1) => put(m, new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), rohr = (m, r, h, x, y, z, n = 14) => put(m, new T.CylinderGeometry(r, r, h, n), x, y + h / 2, z);
    const reifen = (x, y, z, f) => { rohr('gummi', 0.35, 0.32, x, y, z, 18); put(f, new T.TorusGeometry(0.29, 0.018, 6, 20).rotateX(Math.PI / 2), x, y + 0.325, z); };
    // Vorplatz und Boden der Garage
    box('asphalt', -W / 2, W / 2, 0, 0.05, 0, FRONT - 1); box('boden', -HALL.w, HALL.w, 0, 0.07, -HALL.d, 0.4);
    for (const x of [-8.2, 0, 8.2]) for (const s of [-1.9, 1.9]) box('linie', x + s - 0.07, x + s + 0.07, 0.05, 0.062, 0.6, 9); box('linie', -HALL.w, HALL.w, 0.05, 0.063, 9, 9.16);
    // Halle: Wände, Dach, Stützen, Teamfarben
    for (const s of [-1, 1]) { box('aussen', s * 12.2 - 0.25, s * 12.2 + 0.25, 0, HALL.h, -HALL.d - 0.3, 0.2); box('wand', s * 11.9 - 0.04, s * 11.9 + 0.04, 0, HALL.h, -HALL.d, 0); box('team', s * 11.84 - 0.02, s * 11.84 + 0.02, 1.1, 1.5, -HALL.d, 0); }
    box('aussen', -12.4, 12.4, 0, HALL.h, -11.35, -11.05); box('wand', -12, 12, 0, HALL.h, -11.05, -10.98); box('team', -12, 12, 1.1, 1.5, -10.98, -10.95); box('aussen', -12.8, 12.8, HALL.h, HALL.h + 0.45, -11.7, 1.6); box('team', -12.8, 12.8, HALL.h + 0.05, HALL.h + 0.2, 1.58, 1.64);
    for (const x of [-4.1, 4.1]) { box('wand', x - 0.1, x + 0.1, 0, 3.2, -11, -5.4); box('team', x - 0.12, x + 0.12, 3.2, 3.32, -11, -5.4); }
    for (const x of [-8.2, 0, 8.2]) for (const z of [-2, -5, -8]) box('licht', x - 1.7, x + 1.7, HALL.h - 0.16, HALL.h - 0.08, z - 0.1, z + 0.1);
    // Obergeschoss: verglaste Lounge
    box('aussen', -9, 9, HALL.h + 0.45, HALL.h + 3.5, -10.5, -2.2); box('glas', -8.7, 8.7, HALL.h + 0.85, HALL.h + 3, -2.2, -2.1); box('team', -9.3, 9.3, HALL.h + 3.5, HALL.h + 3.75, -10.8, -1.7); for (let x = -8; x <= 8; x += 2) box('stahl', x - 0.05, x + 0.05, HALL.h + 0.45, HALL.h + 1.5, 1.3, 1.36); box('stahl', -12.6, 12.6, HALL.h + 1.45, HALL.h + 1.52, 1.29, 1.37);
    // Werkzeug, Reifen, Bildschirme
    for (const s of [-1, 1]) { box('rot', s * 3.2 - 0.6, s * 3.2 + 0.6, 0.1, 1.05, -10.7, -9.7); for (let k = 0; k < 4; k++) box('stahl', s * 3.2 - 0.5, s * 3.2 + 0.5, 0.24 + k * 0.2, 0.27 + k * 0.2, -9.7, -9.67); }
    for (let k = 0; k < 4; k++) { box('aussen', -1.9 + k * 0.98, -1.02 + k * 0.98, 1.9, 2.55, -10.95, -10.88); box('schirm', -1.86 + k * 0.98, -1.06 + k * 0.98, 1.94, 2.51, -10.88, -10.87); }
    ['rot', 'gelb', 'linie'].forEach((f, i) => { for (let k = 0; k < 3; k++) { reifen(10.9, 0.07 + k * 0.33, -2 - i * 0.9, f); reifen(-10.9, 0.07 + k * 0.33, -2 - i * 0.9, f); } }); for (let k = 0; k < 4; k++) reifen(10.4, 0.05 + k * 0.33, 1.4, 'rot');
    // Transporter
// Sattelzug: Auflieger mit Rahmen und Hecktüren, Fahrerhaus mit schräger Scheibe, Spiegel, Lichter, Räder mit Felgen
    { const tx = -16.2, tb = (m, w, h, d, x, y, z) => box(m, tx + x - w / 2, tx + x + w / 2, y, y + h, z - d / 2, z + d / 2);
      tb('team', 2.45, 2.95, 7.7, 0, 0.98, 4.2); tb('linie', 2.5, 0.12, 7.75, 0, 0.95, 4.2); tb('linie', 2.5, 0.1, 7.75, 0, 3.86, 4.2); for (const z of [0.36, 8.04]) for (const x of [-1.21, 1.21]) tb('stahl', 0.1, 2.95, 0.1, x, 0.98, z); tb('stahl', 0.04, 2.8, 0.05, 0, 1.05, 0.34); for (const x of [-0.35, 0.35]) tb('stahl', 0.05, 2.7, 0.06, x, 1.08, 0.33);
      tb('aussen', 0.9, 0.3, 10, 0, 0.62, 5.4); for (const x of [-1.15, 1.15]) tb('aussen', 0.06, 0.45, 3.6, x, 0.5, 5.4);
      const fh = new T.Shape(); fh.moveTo(8.35, 0.7); fh.lineTo(10.65, 0.7); fh.lineTo(10.7, 1.75); fh.lineTo(10.35, 3.05); fh.lineTo(10, 3.35); fh.lineTo(8.35, 3.45); fh.closePath(); put('team', new T.ExtrudeGeometry(fh, { depth: 2.2, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.08, bevelSegments: 2 }).translate(0, 0, -1.1).rotateY(-Math.PI / 2), tx, 0, 0);
      put('glas', new T.BoxGeometry(2.1, 1.12, 0.04).rotateX(-0.264), tx, 2.42, 10.6); for (const x of [-1.2, 1.2]) { tb('glas', 0.03, 0.8, 1, x, 1.95, 9.55); tb('aussen', 0.1, 0.5, 0.2, x * 1.16, 1.95, 10.35); tb('licht', 0.32, 0.18, 0.05, x * 0.74, 0.95, 10.76); tb('rot', 0.3, 0.16, 0.05, x * 0.8, 0.72, 0.32); tb('gelb', 0.05, 0.14, 0.14, x * 1.03, 1.25, 10.1); }
      tb('aussen', 1.5, 0.5, 0.05, 0, 1.2, 10.74); tb('aussen', 2.3, 0.34, 0.2, 0, 0.42, 10.68);
      for (const z of [1.6, 2.8, 9.55]) for (const x of [-1.03, 1.03]) { put('gummi', new T.CylinderGeometry(0.52, 0.52, 0.34, 24).rotateZ(Math.PI / 2), tx + x, 0.55, z); put('stahl', new T.CylinderGeometry(0.3, 0.3, 0.36, 18).rotateZ(Math.PI / 2), tx + x, 0.55, z); put('aussen', new T.CylinderGeometry(0.1, 0.1, 0.4, 10).rotateZ(Math.PI / 2), tx + x, 0.55, z); } }
    // Tor und Zaun zur Straße, Theke
    for (const s of [-1, 1]) { box('aussen', s * 5.6 - 0.35, s * 5.6 + 0.35, 0, 6, 15.05, 15.75); box('team', s * 5.6 - 0.37, s * 5.6 + 0.37, 0.4, 0.8, 15.03, 15.77); box('rot', s * 11.6 - 5.6, s * 11.6 + 5.6, 0, 0.45, 15.25, 15.55); box('linie', s * 11.6 - 5.6, s * 11.6 + 5.6, 0.45, 0.95, 15.25, 15.55); } box('aussen', -5.9, 5.9, 5.1, 6.4, 15.1, 15.7);
    box('team', 13.4, 15.6, 0, 1.05, 1.7, 2.7); box('linie', 13.3, 15.7, 1.05, 1.12, 1.6, 2.8);
    for (const [k, l] of Object.entries(teile)) { const m = new T.Mesh(mergeGeometries(l), M[k]); m.castShadow = !['licht', 'schirm', 'linie', 'boden', 'asphalt'].includes(k); m.receiveShadow = true; G.add(m); }
    const S = (m, x, y, z, ry = 0) => { m.position.set(x, y, z); m.rotation.y = ry; G.add(m); };
    for (const k of [-1, 1]) S(schild('APEX RACING', haupt, 6.4, 1.5), -16.2 + k * 1.235, 2.5, 4.2, k * Math.PI / 2);
    S(schild('APEX RACING', haupt, 13, 1.6, 'FORMEL 1 · BOXENGASSE'), 0, HALL.h + 4.65, -1.6); S(schild('F1 PADDOCK', haupt, 11, 1.1), 0, 5.75, 15.72); S(schild('F1 PADDOCK', haupt, 11, 1.1), 0, 5.75, 15.08, Math.PI); S(schild('RENNEN ANMELDEN', haupt, 2.1, 0.45), 14.5, 0.6, 2.72);
    // Autos: deins in der Mitte, zwei andere Teams daneben
    this.autos = []; const auto = (x, z, fn) => { const q = new T.Group(); q.position.set(x, 0.07, z); fn(q); q.traverse((o) => { if (o.isMesh) o.castShadow = true; }); G.add(q); this.autos.push(q); };
    try { auto(0, -5.2, (q) => g.showroom.copyCar(q)); } catch (e) { console.warn('F1-Auto', e); }
    const andere = Object.values(TEAMS).filter((t) => t.colors?.primary !== haupt).slice(0, 2); andere.forEach((t, i) => { try { auto(i ? 8.2 : -8.2, -5.4, (q) => q.add(g.showroom.teamAuto(t.colors))); } catch (e) { console.warn('F1-Auto', e); } });
    // Mechaniker und Anmeldung
    this.leute = [[-1.9, -7.3, 0.7, 'type'], [2.2, -3.4, -1.9, 'talk'], [-6.3, -3.8, -1.4, 'talk'], [6.4, -7, 1.8, 'type'], [14.5, 1.1, 0, 'talk']].map(([x, z, ry, pose], k) => { const f = buildFigure({ shirt: k === 4 ? '#ffffff' : haupt, trim: '#ffffff', pants: '#1b1e27', kind: 'driver', mensch: ['Construction_Male_03', 'Male_Adult_01', 'Construction_Male_03', 'Business_Male_02', 'Business_Female_01'][k] }); f.root.position.set(x, z < 0 ? 0.07 : 0.05, z); f.root.rotation.y = ry; G.add(f.root); return { f, pose, k }; });
    innenFertig(G);
  }
  welt(x, z) { const s = Math.sin(this.v.yaw), c = Math.cos(this.v.yaw); return { x: this.v.x + x * c + z * s, z: this.v.z - x * s + z * c }; }
  lokal(p) { const s = Math.sin(this.v.yaw), c = Math.cos(this.v.yaw), dx = p.x - this.v.x, dz = p.z - this.v.z; return [dx * c - dz * s, dx * s + dz * c]; }
  // zu Fuß: ins Auto steigen oder an der Theke alle Rennarten
  action(p) {
    const [x, z] = this.lokal(p), g = this.P.game;
    if (Math.abs(x) < 2.5 && z > -9 && z < -1.4) return { text: this.P.city.stadion ? 'Rennen im Stadion fahren' : 'Ins F1-Auto steigen', go: () => { if (this.P.city.stadion) return this.P.life.welt.arena.start(); if (g.treff?.zuzweit) return g.treff.vorschlagen({ art: 'race' }); g.heimOrt = 'f1'; this.P.life.fade(() => { g.menueVonStadt('race'); }); } };
    if (Math.hypot(x - 14.5, z - 3.6) < 1.9) return { text: 'Große F1-Strecken fahren', go: () => { if (g.treff?.zuzweit) return g.treff.vorschlagen({ art: 'race' }); g.heimOrt = 'f1'; g.menueVonStadt('play'); } };
    return null;
  }
  update(dt, cam) {
    const d = Math.hypot(this.v.x - cam.x, this.v.z - cam.z), an = d < 420 && !this.P.life.away; this.group.visible = an; if (!an) return; const nah = d < 70; for (const q of this.autos) q.visible = d < 160;
    for (const l of this.leute) { l.f.root.visible = d < 120; if (nah) l.f.animate(dt, 0, l.pose); }
  }
  dispose() { for (const f of this.weg.reverse()) f?.(); }
}
