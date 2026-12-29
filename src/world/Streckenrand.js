import * as THREE from 'three';
import { Topf, box, cyl, kugel } from './Topf.js?v=20261229171901';
import { belebt, fest, neuUhr } from './Leute.js?v=20261229171901';
import { teile } from './F1Foto.js?v=20261229171901';

// Leben rund um die ganze Runde (nicht nur an der Zielgeraden): Kameratürme, Fotografen, Lounges, Zelte, Leinwände, Rettungswagen,
// Fahnen, Kurvennummern und Campingplätze hinter den Kurven. Nachts dazu Lichtmasten mit hellen Flecken auf der Straße.
const BUNT = ['#ff2e88', '#00c2e8', '#ffb800', '#e2182c', '#19b35a', '#ff7a1a', '#3657ff'], PI = Math.PI;
const rng = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

let WAND = null;   // Bilder für die Leinwände
function wand() {
  if (WAND) return WAND; const c = document.createElement('canvas'); c.width = 1024; c.height = 1152; const x = c.getContext('2d');
  const B = [['LIVE', '#e2182c'], ['APEX RUSH', '#ff2e88'], ['TURBO TYRES', '#ffb800'], ['NEON COLA', '#00c2e8']];
  B.forEach(([t, f], k) => { const X = (k % 2) * 512, Y = (k >> 1) * 288 * 2; x.save(); x.beginPath(); x.rect(X, Y, 512, 576); x.clip(); const g = x.createLinearGradient(X, Y, X + 512, Y + 576);
    if (k === 0) {   // Rennbild: Himmel, Wiese, Straße, Auto
      x.fillStyle = '#7fc4ff'; x.fillRect(X, Y, 512, 576); x.fillStyle = '#5fa844'; x.fillRect(X, Y + 230, 512, 346); x.fillStyle = '#3a3d45'; x.beginPath(); x.moveTo(X + 215, Y + 230); x.lineTo(X + 297, Y + 230); x.lineTo(X + 560, Y + 576); x.lineTo(X - 48, Y + 576); x.fill();
      x.fillStyle = '#14161c'; for (const [a, b, w, h] of [[118, 350, 70, 84], [324, 350, 70, 84], [150, 290, 50, 58], [312, 290, 50, 58]]) x.fillRect(X + a, Y + b, w, h); x.fillStyle = '#e2182c'; x.beginPath(); x.moveTo(X + 236, Y + 262); x.lineTo(X + 276, Y + 262); x.lineTo(X + 312, Y + 430); x.lineTo(X + 200, Y + 430); x.fill(); x.fillStyle = '#ffffff'; x.fillRect(X + 130, Y + 430, 252, 26); x.fillStyle = '#ffd23a'; x.beginPath(); x.arc(X + 256, Y + 306, 20, 0, 7); x.fill();
      x.fillStyle = '#e2182c'; x.fillRect(X + 24, Y + 26, 132, 54); x.fillStyle = '#fff'; x.font = '900 40px system-ui'; x.textBaseline = 'middle'; x.fillText('LIVE', X + 42, Y + 55); x.fillStyle = 'rgba(8,10,18,.78)'; x.fillRect(X + 24, Y + 480, 464, 66); x.fillStyle = '#fff'; x.font = '800 36px system-ui'; x.fillText('P1  APEX RUSH GP', X + 46, Y + 514);
    } else { g.addColorStop(0, f); g.addColorStop(1, '#0c0d18'); x.fillStyle = g; x.fillRect(X, Y, 512, 576); x.globalAlpha = 0.3; x.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(X + i * 130 - 60, Y + 576); x.lineTo(X + i * 130 + 90, Y); x.lineTo(X + i * 130 + 130, Y); x.lineTo(X + i * 130 - 20, Y + 576); x.fill(); } x.globalAlpha = 1; x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = 'italic 900 118px system-ui'; t.split(' ').forEach((w, i, a) => x.fillText(w, X + 256, Y + 288 + (i - (a.length - 1) / 2) * 130, 470)); x.textAlign = 'left'; }
    x.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return (WAND = t);
}

export class Streckenrand {
  constructor(track, decor, { quality = 'high', scenery = 'park', night = false, rain = false } = {}) {
    Object.assign(this, { track, D: decor, q: quality, kind: scenery, night }); this.group = new THREE.Group(); this.group.name = 'Streckenrand'; this.r = rng(991 + Math.round(track.length)); this.zellen = new Map(); this.leute = []; this.bilder = []; this.zahl = {}; this.t = 0; this.cullT = 0;
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 }); if (night) { this.mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor * 0.13;'); }; this.mat.customProgramCacheKey = () => 'randNacht'; } teile(this.mat); this.licht = new THREE.MeshBasicMaterial({ vertexColors: true, color: night ? new THREE.Color(2.2, 2.2, 2.2) : new THREE.Color(1, 1, 1) });
    if (scenery === 'coast' || scenery === 'harbor') { let m = -Infinity; for (const s of track.samples) m = Math.max(m, s.pos.z); this.ufer = m + 18; }
    if (scenery !== 'follower') this.#kurven(rain); if ((night || rain) && quality !== 'ultra') this.#masten();   // Ultra hat eigenes Flutlicht
    this.#fertig();
  }
  #in(pos) { const k = Math.floor(pos.x / 240) + '|' + Math.floor(pos.z / 240); if (!this.zellen.has(k)) this.zellen.set(k, [new Topf(), new Topf()]); return this.zellen.get(k); }
  #tunnel(s) { const t = this.track.layout.tunnel, u = s / this.track.length; return t && u > t[0] - 0.02 && u < t[1] + 0.02; }

  #kurven(rain) {
    const tr = this.track, r = this.r, n = tr.samples.length, L = []; let a = null;
    for (let i = 0; i < n; i++) { const k = Math.abs(tr.at(i).curvature); if (k > 1 / 130) { if (!a) a = { s0: i, s1: i, k, i }; a.s1 = i; if (k > a.k) { a.k = k; a.i = i; } } else if (a && (i - a.s1) * tr.ds > 24) { L.push(a); a = null; } } if (a) L.push(a);
    this.kurven = L.length; const arten = ['kamera', 'fotos', 'leinwand', 'lounge', 'fahnen', 'rettung', 'zelte', 'kamera', 'fahnen']; let q = 0;
    L.forEach((c, nr) => {
      const p = tr.at(c.i), v = tr.at(c.i - Math.round(25 / tr.ds)).pos.clone().add(tr.at(c.i + Math.round(25 / tr.ds)).pos).multiplyScalar(0.5), aus = p.pos.clone().sub(v).dot(p.side) > 0 ? 1 : -1, m = c.i * tr.ds;
      this.#stell('nummer', m, aus, 1.3, 2, 1, nr + 1);
      for (let d = -70; d <= 90; d += 5) { const art = arten[q % arten.length], [w, t] = { kamera: [5, 5], fotos: [11, 2.6], leinwand: [11, 3], lounge: [17, 9], fahnen: [12, 1.2], rettung: [14, 6], zelte: [18, 7] }[art]; if (this.#stell(art, m + d, aus, art === 'fotos' ? 1.2 : 2.6, w, t, q)) { q++; d += w * 0.5; } }
      for (const d of [-40, 25]) this.#stell(r() < 0.5 ? 'fahnen' : 'kamera', m + d, -aus, 2.4, 12, 2, q++);
      if (this.kind !== 'city' && this.kind !== 'harbor') this.#stell('camping', m + 20, aus, 24, 34, 18, nr);
    });
    // Lange Geraden: Fahnenreihen und Zelte auf beiden Seiten
    for (let s = 260; s < tr.length - 60; s += 74) this.#stell(['fahnen', 'zelte', 'leinwand', 'fahnen', 'rettung'][(s / 74 | 0) % 5], s, r() < 0.5 ? 1 : -1, 2.6, 17, 6, s | 0);
  }

  #stell(art, s, sign, weg, w, t, nr) {
    s = (s + this.track.length) % this.track.length; if (this.#tunnel(s)) return false; const D = this.D, { pos, yaw } = D.besideTrack(s, sign, weg); pos.y = 0; const fp = D.footprint(pos, yaw, w, t);
    if (!D.isFree(fp, art === 'nummer' ? 0.4 : 1) || (this.ufer && fp.some((p) => p.z > this.ufer))) return false;
    if (art !== 'nummer') for (const p of D.footprint(pos, yaw, w * 0.8, t)) D.occupy(p, Math.min(4, 1 + t * 0.35)); const [m, l] = this.#in(pos); m.ort(pos.x, 0, pos.z, yaw); l.ort(pos.x, 0, pos.z, yaw);
    this['_' + art](m, l, nr, pos, yaw); this.zahl[art] = (this.zahl[art] || 0) + 1; (this.orte ||= []).push([art, pos.x, pos.z, yaw]); return true;
  }
  // Mensch an lokaler Stelle (bewegt sich auf Hoch und Ultra)
  #mensch(pos, yaw, x, y, z, o = {}) { const r = this.r, c = Math.cos(yaw), s = Math.sin(yaw); this.leute.push({ x: pos.x + c * x + s * z, y, z: pos.z - s * x + c * z, yaw: yaw + (o.dreh ?? (r() - 0.5) * 0.8), shirt: o.shirt || (r() < 0.4 ? '#f4f6fa' : BUNT[(r() * 7) | 0]), hose: ['#2c3a55', '#1b1b1d', '#8b7d5e', '#46597a'][(r() * 4) | 0], art: (r() * 4) | 0, tun: o.tun ?? [0, 1, 1, 2, 4][(r() * 5) | 0], kraft: 0.3 + r() * 0.5, kurz: r() < 0.4 ? 1 : 0 }); }

  _nummer(m, l, nr) { m.add(box(0.09, 2.6, 0.09), '#c9ced8', 0, 1.3, 0); m.add(box(1.15, 1.15, 0.08), '#ffb800', 0, 2.75, 0); m.add(box(1.0, 1.0, 0.1), '#14161c', 0, 2.75, 0); const S = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' }, z = String(nr), P = { a: [0, 0.3, 1], g: [0, 0, 1], d: [0, -0.3, 1], f: [-0.13, 0.15, 0], b: [0.13, 0.15, 0], e: [-0.13, -0.15, 0], c: [0.13, -0.15, 0] }; [...z].forEach((ch, i) => { const X = (i - (z.length - 1) / 2) * 0.42; for (const k of S[ch]) { const [x, y, q] = P[k]; l.add(q ? box(0.3, 0.07, 0.03) : box(0.07, 0.32, 0.03), '#ffffff', X + x, 2.75 + y, 0.06); } }); }
  _kamera(m, l, nr) {
    const H = 5.4 + (nr % 3) * 1.1, g = '#aab2c0'; for (const x of [-1.2, 1.2]) for (const z of [-0.4, -2.8]) m.add(box(0.1, H + 1.1, 0.1), g, x, (H + 1.1) / 2, z);
    for (let y = 0; y < H - 1; y += 1.9) for (const s of [-1, 1]) { m.add(box(0.05, 0.05, 2.4), g, s * 1.2, y + 0.25, -1.6); m.add(box(2.4, 0.05, 0.05), g, 0, y + 0.25, s > 0 ? -0.4 : -2.8); m.add(box(3.0, 0.05, 0.05), g, 0, y + 1.15, s > 0 ? -0.4 : -2.8, 0, 0, s * 0.66); m.add(box(0.05, 0.05, 3.0), g, s * 1.2, y + 1.15, -1.6, s * 0.66); }
    m.mit('riffel').add(box(2.9, 0.12, 2.9), '#565d6a', 0, H, -1.6).mit(); for (const y of [0.55, 1.05]) { for (const s of [-1, 1]) m.add(box(0.05, 0.05, 2.5), g, s * 1.25, H + y, -1.6); m.add(box(2.5, 0.05, 0.05), g, 0, H + y, -0.35); } m.add(box(2.5, 1.5, 0.05), BUNT[nr % 7], 0, H - 1.0, -0.3); m.add(box(2.5, 0.2, 0.06), '#ffffff', 0, H - 1.5, -0.3);
    m.add(box(3.1, 0.08, 3.1), '#f4f6fa', 0, H + 2.7, -1.6, 0.05); for (const x of [-1.4, 1.4]) m.add(box(0.05, 2.7, 0.05), g, x, H + 1.35, -3);
    for (let k = 0; k < 3; k++) m.add(box(0.05, 1.5, 0.05), '#22252c', Math.cos(k * 2.1) * 0.3, H + 0.7, -0.85 + Math.sin(k * 2.1) * 0.3, Math.sin(k * 2.1) * 0.3, 0, -Math.cos(k * 2.1) * 0.3); m.add(box(0.32, 0.36, 0.8), '#1a1c22', 0, H + 1.6, -0.9); m.add(cyl(0.16, 0.13, 0.5, 12), '#2b2e37', 0, H + 1.6, -0.3, PI / 2); l.add(kugel(0.045, 6, 5), '#ff2a2a', 0.12, H + 1.82, -0.52);
    m.fertig(fest({ pose: 'tragen', shirt: '#23262e', kappe: BUNT[(nr + 2) % 7], kopfhoerer: '#15171c' }), 0, H + 0.06, -1.6, 0);
  }
  _fotos(m, l, nr) {
    m.mit('bretter').add(box(10, 0.55, 1.8), '#7a6348', 0, 0.28, -1.2).mit(); m.add(box(10, 0.1, 0.06), '#ffb800', 0, 0.5, -0.28);
    for (let k = 0; k < 6; k++) { const x = -4.2 + k * 1.7 + ((nr + k) % 3) * 0.15, knie = (k + nr) % 3 === 0, h = knie ? 0.95 : 1.42; m.fertig(fest({ pose: 'block', shirt: k % 2 ? '#ff7a1a' : '#2f6fe0', hose: ['#23262e', '#8b7d5e', '#2c3a55'][k % 3], haut: ['#eec1a0', '#a8693e', '#d29a6e'][(k + nr) % 3], kappe: k % 2 ? '#15171c' : null }), x, 0.55 - (knie ? 0.45 : 0), -1.3, 0, 1); m.add(cyl(0.09, 0.07, 0.55, 10), '#e9ebef', x, 0.55 + h, -0.75, PI / 2); m.add(cyl(0.1, 0.1, 0.12, 10), '#15171c', x, 0.55 + h, -0.5, PI / 2); m.add(box(0.2, 0.17, 0.14), '#15171c', x, 0.55 + h, -1.05); m.add(cyl(0.02, 0.02, h, 5), '#15171c', x, 0.55 + h / 2, -0.8); }
  }
  _leinwand(m, l, nr, pos, yaw) {
    const g = '#4a5160'; for (const x of [-4.4, 4.4]) { for (const z of [-0.5, -2]) m.add(box(0.16, 8.6, 0.16), g, x, 4.3, z); for (let y = 1; y < 8; y += 1.8) m.add(box(0.08, 0.08, 2.1), g, x, y, -1.25, 0.8); m.mit('beton').add(box(1.2, 0.5, 2.4), '#a3a39e', x, 0.25, -1.3).mit(); }
    m.add(box(9.4, 5.5, 0.35), '#14161c', 0, 5.6, -0.42); m.add(box(9.6, 0.25, 0.6), BUNT[nr % 7], 0, 8.45, -0.4); const p = new THREE.PlaneGeometry(9.0, 5.1), u = p.attributes.uv, k = (this.zahl.leinwand || 0) % 4; for (let i = 0; i < 4; i++) u.setXY(i, ((k % 2) + u.getX(i)) / 2, 1 - ((k >> 1) + 1 - u.getY(i)) / 2);
    p.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw).setPosition(pos.x + Math.sin(yaw) * -0.22, 5.6, pos.z + Math.cos(yaw) * -0.22)); this.bilder.push(p);
  }
  _lounge(m, l, nr, pos, yaw) {
    const c = BUNT[nr % 7]; m.mit('bretter').add(box(16, 0.4, 8), '#a98d6b', 0, 0.2, -4.4).mit('putz').add(box(15, 2.9, 5), '#f4f6fa', 0, 1.85, -5.6).mit(); m.add(box(14, 2.1, 0.1), '#16283a', 0, 1.85, -3.06); m.add(box(16, 0.3, 8), '#e6eaf0', 0, 3.45, -4.4); m.add(box(16.1, 0.35, 0.12), c, 0, 3.45, -0.38); m.mit('putz').add(box(15, 2.7, 3.2), '#f4f6fa', 0, 4.95, -6.6).mit(); m.add(box(14.2, 2.0, 0.1), '#16283a', 0, 4.95, -4.97); m.add(box(16.6, 0.22, 7), '#ffffff', 0, 6.4, -5, -0.05); m.add(box(16.6, 0.4, 0.14), c, 0, 6.35, -1.5);
    for (let k = 0; k <= 8; k++) { m.add(box(0.08, 3.1, 0.08), '#c9ced8', -7.8 + k * 1.95, 1.9, -0.6); m.add(box(0.05, 1, 0.05), '#c9ced8', -7.8 + k * 1.95, 4.1, -0.5); m.add(box(0.09, 2.1, 0.13), '#c9ced8', -7 + k * 1.75, 1.85, -3.03); } for (const y of [4.15, 4.6]) m.add(box(15.7, 0.05, 0.05), '#c9ced8', 0, y, -0.5);
    for (let k = 0; k < 7; k++) l.add(box(1.5, 0.06, 0.2), this.night ? '#ffe9c0' : '#ccd0d6', -6.6 + k * 2.2, 6.22, -3); for (let k = 0; k < 4; k++) { const x = -5.4 + k * 3.6; m.add(cyl(0.45, 0.45, 0.06, 14), '#ffffff', x, 4.6, -2.4); m.add(cyl(0.05, 0.05, 1, 8), '#9aa2ae', x, 4.1, -2.4); m.add(cyl(0.04, 0.06, 0.16, 7), '#8fd8ff', x + 0.15, 4.7, -2.4); }
    for (let k = 0; k < 12; k++) this.#mensch(pos, yaw, -7 + k * 1.25, 3.6, k % 3 === 0 ? -1.6 : -1.0); for (const x of [-7.6, 7.6]) { m.add(cyl(0.45, 0.32, 0.75, 10), '#3a4150', x, 0.75, 0.1); m.add(kugel(0.62, 8, 6), '#4c8f3a', x, 1.5, 0.1); }
  }
  _zelte(m, l, nr, pos, yaw) {
    for (let k = 0; k < 3; k++) { const x = -6 + k * 6, c = [BUNT[nr % 7], '#f4f6fa', BUNT[(nr + 3) % 7]][k]; m.add(new THREE.ConeGeometry(3.6, 1.1, 4), c, x, 3.2, -3.4, 0, PI / 4); m.add(new THREE.ConeGeometry(1.2, 1.5, 4), c, x, 4.2, -3.4, 0, PI / 4); m.add(box(5.1, 0.35, 5.1), k === 1 ? BUNT[nr % 7] : '#f4f6fa', x, 2.55, -3.4); for (const a of [-2.45, 2.45]) for (const b of [-2.45, 2.45]) m.add(box(0.09, 2.5, 0.09), '#c9ced8', x + a, 1.25, -3.4 + b); m.add(box(5, 2.3, 0.06), '#e6eaf0', x, 1.2, -5.85); m.add(box(4.2, 1.05, 0.7), c === '#f4f6fa' ? '#ffb800' : c, x, 0.53, -1.4); m.add(box(4.4, 0.07, 0.9), '#ffffff', x, 1.08, -1.4); for (let i = 0; i < 5; i++) m.add(k === 1 ? cyl(0.07, 0.05, 0.2, 8) : box(0.35, 0.22, 0.3), k === 1 ? '#e2182c' : BUNT[(i + nr) % 7], x - 1.7 + i * 0.85, 1.22, -1.4); l.add(box(1.8, 0.07, 0.2), this.night ? '#ffe9c0' : '#ccd0d6', x, 2.5, -2.6); this.#mensch(pos, yaw, x - 0.8, 0, -2.4, { dreh: 0, tun: 1 }); this.#mensch(pos, yaw, x + 0.5, 0, -0.5, { dreh: PI }); this.#mensch(pos, yaw, x + 1.4, 0, -0.45, { dreh: PI * 0.8 }); }
  }
  _fahnen(m, l, nr) {
    const F = this.fahne ||= (() => { const N = 14, w = (t) => (0.95 + 0.12 * Math.sin(t * 5)) * Math.sqrt(Math.max(0, 1 - Math.pow(t, 5))), P = [[], [], []], y = (t) => 0.9 + t * 4.35, z = (x, t) => Math.sin(x * 3 + t * 6) * 0.09; for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N, k = i === 5 || i === 8 ? 1 : i === 6 || i === 7 ? 2 : 0; for (let q = 0; q < 2; q++) { const x0 = w(a) * q / 2, x1 = w(a) * (q + 1) / 2, x2 = w(b) * q / 2, x3 = w(b) * (q + 1) / 2, A = [x0, y(a), z(x0, a)], B = [x1, y(a), z(x1, a)], C = [x2, y(b), z(x2, b)], D = [x3, y(b), z(x3, b)]; P[k].push(...A, ...B, ...D, ...A, ...D, ...C, ...A, ...D, ...B, ...A, ...C, ...D); } } return P.map((p) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; }); })();
    for (let k = 0; k < 6; k++) { const x = -5 + k * 2, c = BUNT[(nr + (k % 2) * 3) % 7]; m.add(cyl(0.025, 0.045, 5.3, 6), '#e8ebf0', x, 2.65, -0.4); m.add(box(0.5, 0.12, 0.5), '#3a4150', x, 0.06, -0.4); F.forEach((g, i) => m.add(g.clone(), [c, '#ffffff', '#14161c'][i], x, 0, -0.4, 0, Math.sin(nr + k * 1.7) * 0.25)); }
  }
  _rettung(m, l, nr) {
    const rad = (x, z, r = 0.42) => { for (const s of [-1, 1]) { m.add(cyl(r, r, 0.26, 14), '#14161b', x, r, z + s * 0.92, PI / 2); m.add(cyl(r * 0.5, r * 0.5, 0.28, 10), '#b9bfca', x, r, z + s * 0.92, PI / 2); } };
    // Krankenwagen, quer zur Strecke gestellt (Seite sichtbar)
    m.add(box(3.7, 2.2, 2.05), '#ffffff', -4.6, 1.65, -2.6); m.add(box(1.6, 1.35, 1.95), '#ffffff', -2, 1.2, -2.6); m.add(box(0.75, 0.75, 1.8), '#16283a', -1.95, 1.95, -2.6, 0, 0, -0.35); m.add(box(5.3, 0.34, 2.09), '#ff5a1e', -3.75, 1.25, -2.6); m.add(box(0.75, 0.24, 0.05), '#e2182c', -4.7, 2.1, -1.56); m.add(box(0.24, 0.75, 0.05), '#e2182c', -4.7, 2.1, -1.56); rad(-5.4, -2.6); rad(-1.95, -2.6); l.add(box(0.4, 0.17, 1.5), '#3aa0ff', -3.1, 2.86, -2.6);
    // Teleskoplader mit Haken (holt kaputte Autos)
    const g = '#f2b21c'; m.add(box(3.3, 0.8, 1.5), g, 3.4, 1.15, -2.8); m.add(box(1.25, 1.35, 1.1), '#1c2733', 2.8, 2.15, -3.0); m.add(box(1.35, 0.1, 1.2), g, 2.8, 2.88, -3.0); m.add(box(5.6, 0.34, 0.34), g, 4.7, 3.2, -2.1, 0, 0, 0.42); m.add(box(2.2, 0.24, 0.24), '#d9dde4', 7.6, 4.52, -2.1, 0, 0, 0.42); m.add(cyl(0.02, 0.02, 1.9, 5), '#22252c', 8.4, 3.9, -2.1); m.add(box(0.2, 0.3, 0.2), '#e2182c', 8.4, 2.9, -2.1); rad(2.3, -2.8, 0.62); rad(4.6, -2.8, 0.62);
    for (let k = 0; k < 3; k++) m.fertig(fest({ pose: k === 1 ? 'block' : 'steh', shirt: '#ff6a13', hose: '#ff6a13', helm: k === 2 ? '#ffffff' : null }), 0 + k * 0.9 - 0.4, 0, -1.2, (k - 1) * 0.5); for (let k = 0; k < 3; k++) { m.add(cyl(0.13, 0.13, 0.6, 9), '#d0141e', 6.2 + k * 0.36, 0.3, -0.9); }
  }
  _camping(m, l, nr, pos, yaw) {
    const r = this.r; for (let k = 0; k < 6; k++) { const x = -14 + k * 5.6 + r() * 1.4, z = -3 - (k % 2) * 7 - r() * 2, c = BUNT[(nr + k) % 7];
      if (k % 3 === 0) { m.add(box(4.6, 1.9, 2.1), '#f4f6fa', x, 1.5, z); m.add(box(4.62, 0.3, 2.12), c, x, 1.2, z); m.add(box(1.5, 0.7, 0.05), '#1f2f40', x - 0.9, 1.9, z + 1.06); m.add(box(0.7, 1.6, 0.05), '#d5dae2', x + 1.3, 1.4, z + 1.06); for (const s of [-1, 1]) m.add(cyl(0.33, 0.33, 0.2, 12), '#14161b', x, 0.33, z + s * 0.95, PI / 2); m.add(box(3.2, 0.05, 2), c, x, 2.35, z + 2, 0.12); for (const s of [-1.5, 1.5]) m.add(box(0.05, 2.2, 0.05), '#c9ced8', x + s, 1.1, z + 2.95); }
      else { const w = r() * 0.8 - 0.4; m.add(new THREE.CylinderGeometry(1.35, 1.35, 3, 12, 1, true, 0, PI).rotateZ(PI / 2), c, x, 0, z, 0, w); for (const q of [-1, 1]) { const X = x + Math.cos(w) * 1.5 * q, Z = z - Math.sin(w) * 1.5 * q; m.add(new THREE.CircleGeometry(1.35, 12, 0, PI), '#f4f6fa', X, 0, Z, 0, w + q * PI / 2); m.add(new THREE.CircleGeometry(0.8, 10, 0, PI), '#2c3a55', X + Math.cos(w) * 0.02 * q, 0, Z - Math.sin(w) * 0.02 * q, 0, w + q * PI / 2); } }
      for (const s of [-0.7, 0.7]) { m.add(box(0.5, 0.06, 0.5), BUNT[(k + 2) % 7], x + s, 0.45, z + 3.1); m.add(box(0.5, 0.6, 0.06), BUNT[(k + 2) % 7], x + s, 0.75, z + 2.85, -0.2); m.add(box(0.42, 0.4, 0.42), '#c9ced8', x + s, 0.22, z + 3.1); } if (k % 2) this.#mensch(pos, yaw, x + 1.6, 0, z + 3.2); else { m.add(cyl(0.04, 0.05, 6, 6), '#e8ebf0', x + 2.7, 3, z + 1.5); m.add(box(1.7, 1, 0.03), c, x + 3.55, 5.4, z + 1.5, 0, 0.25); m.add(box(1.7, 0.3, 0.04), '#ffffff', x + 3.55, 5.4, z + 1.5, 0, 0.25); } }
  }

  // Nachts: Lichtmasten auf beiden Seiten, Leuchten über der Bande, weiche helle Flecken auf der Straße
  #masten() {
    const tr = this.track, P = [], U = [], I = []; let sg = 1, n = 0;
    for (let s = 14; s < tr.length - 10; s += 27) {
      sg = -sg; if (this.#tunnel(s)) continue; const a = tr.at(Math.round(s / tr.ds)), w = sg > 0 ? a.wallPlus : a.wallMinus;
      const pos = a.pos.clone().addScaledVector(a.side, sg * (w + 1.1)), pr = tr.project(pos); if (w < 60 && Math.abs(pr.offset) > this.track.halfWidth + 1.5 && a.h < 1) {
        const f = a.side.clone().multiplyScalar(-sg), yaw = Math.atan2(f.x, f.z), [m, l] = this.#in(pos); m.ort(pos.x, a.h, pos.z, yaw); l.ort(pos.x, a.h, pos.z, yaw); n++;
        m.add(cyl(0.1, 0.17, 10, 8), '#4a5160', 0, 5, 0); m.add(box(0.12, 0.12, 4.2), '#4a5160', 0, 10, 1.9, -0.06); m.add(box(2.4, 0.22, 0.6), '#262b36', 0, 10.12, 3.7); for (let k = 0; k < 3; k++) l.add(box(0.66, 0.05, 0.46), '#fff3da', -0.78 + k * 0.78, 9.98, 3.7);
      }
      // Fleck: 5 x 5 Punkte, folgt der Straße
      const v = P.length / 3, B = 17; for (let i = 0; i <= 4; i++) { const b = tr.at(Math.round((s + (i - 2) * B / 2 + tr.length) / tr.ds) % tr.samples.length); for (let j = 0; j <= 4; j++) { const o = (j - 2) / 2 * (tr.halfWidth + 5) + sg * 1.5; P.push(b.pos.x + b.side.x * o, b.h + 0.09, b.pos.z + b.side.z * o); U.push(j / 4, i / 4); if (i && j) { const q = v + i * 5 + j; I.push(q - 6, q - 1, q - 5, q - 5, q - 1, q); } } }
    }
    this.zahl.masten = n; if (!this.night) return;
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,240,214,1)'); g.addColorStop(0.45, 'rgba(255,232,196,.5)'); g.addColorStop(1, 'rgba(255,226,186,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I);
    const o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); o.name = 'Lichtflecken'; o.renderOrder = 2; this.group.add(o);
  }

  #fertig() {
    for (const [m, l] of this.zellen.values()) for (const [t, mat, s] of [[m, this.mat, this.q !== 'medium'], [l, this.licht, false]]) if (!t.leer) { const o = t.mesh(mat, s); o.geometry.computeBoundingSphere(); this.group.add(o); } this.zellen = null;
    if (this.bilder.length) for (const p of this.bilder) { const o = new THREE.Mesh(p, this.bildMat ||= new THREE.MeshBasicMaterial({ map: wand() })); this.group.add(o); }
    if (this.leute.length && this.D.echt) { this.uhr = neuUhr(); this.uhr.uLift.value = this.night ? 0.4 : 0.08; const Z = new Map(); for (const p of this.leute) { const k = Math.floor(p.x / 180) + '|' + Math.floor(p.z / 180); if (!Z.has(k)) Z.set(k, []); Z.get(k).push(p); } this.gruppen = []; for (const a of Z.values()) { const m = belebt(a, this.uhr, this.r); m.userData.dynamic = true; this.group.add(m); this.gruppen.push(m); } }
    this.zahl.leute = this.leute.length; this.leute = null;
  }
  update(dt, cheer = 0, cam = null) {
    this.t += dt; if (!this.uhr) return; this.uhr.uTime.value = this.t; this.uhr.uCheer.value += (Math.min(1, cheer) - this.uhr.uCheer.value) * Math.min(1, dt * 3); if (!cam) return; this.uhr.uCar.value.copy(cam);
    if ((this.cullT -= dt) <= 0) { this.cullT = 0.3; for (const m of this.gruppen) m.visible = m.boundingSphere.center.distanceTo(cam) - m.boundingSphere.radius < 190; }
  }
}
