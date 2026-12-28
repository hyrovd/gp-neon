import * as THREE from 'three';
import { fotoNachFarbe } from '../chase/Figure.js?v=20261228145448';
import { fotoStoff } from '../utils/foto.js?v=20261228145448';

// Werkstatt rund um den Drehteller der Garage. Alles feste ist zu wenigen Teilen verschmolzen, damit es kaum Leistung kostet.
const C = new THREE.Color(), M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3();
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n), tor = (r, t, n = 28) => new THREE.TorusGeometry(r, t, 10, n), ball = (r) => new THREE.SphereGeometry(r, 18, 12);

class Topf {
  constructor() { this.p = []; this.n = []; this.c = []; }
  add(geo, m, color) {
    const g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(m); C.set(color);
    const a = g.attributes.position.array, b = g.attributes.normal.array; for (let i = 0; i < a.length; i++) { this.p.push(a[i]); this.n.push(b[i]); } for (let i = 0; i < a.length; i += 3) this.c.push(C.r, C.g, C.b);
    g.dispose(); geo.dispose();
  }
  mesh(mat) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); return new THREE.Mesh(g, mat); }
}
function bild(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

// Bildschirm mit Messkurven
const schirm = (k) => bild(320, 200, (x, w, h) => {
  x.fillStyle = '#07101f'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(120,170,255,.16)'; for (let i = 0; i < w; i += 20) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); } for (let i = 0; i < h; i += 20) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
  if (k === 1) { x.strokeStyle = '#00e5ff'; x.lineWidth = 6; x.lineJoin = 'round'; x.beginPath(); [[60, 150], [50, 80], [90, 45], [150, 60], [180, 35], [250, 50], [270, 100], [220, 120], [200, 160], [120, 140], [60, 150]].forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); x.fillStyle = '#ff2e88'; x.beginPath(); x.arc(250, 50, 8, 0, 7); x.fill(); return; }
  ['#00e5ff', '#ff2e88', '#ffc83d'].forEach((c, j) => { x.strokeStyle = c; x.lineWidth = 3; x.beginPath(); for (let i = 0; i <= w; i += 4) { const y = 45 + j * 52 + Math.sin(i * 0.045 * (1 + j * 0.4) + k * 2) * 14 + Math.sin(i * 0.13 + j) * 6; i ? x.lineTo(i, y) : x.moveTo(i, y); } x.stroke(); });
});
const poster = (t, u, a, b) => bild(256, 360, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,.14)'; for (let i = -4; i < 9; i++) { x.beginPath(); x.moveTo(i * 50, h); x.lineTo(i * 50 + 18, h); x.lineTo(i * 50 + 190, 0); x.lineTo(i * 50 + 172, 0); x.fill(); }
  x.fillStyle = '#0a0d16'; x.beginPath(); x.moveTo(24, 232); x.lineTo(60, 206); x.lineTo(110, 178); x.lineTo(160, 184); x.lineTo(228, 214); x.lineTo(234, 236); x.fill(); for (const q of [70, 190]) { x.beginPath(); x.arc(q, 236, 23, 0, 7); x.fill(); x.fillStyle = '#d5dbe8'; x.beginPath(); x.arc(q, 236, 10, 0, 7); x.fill(); x.fillStyle = '#0a0d16'; }
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = 'italic 900 40px sans-serif'; x.fillText(t, w / 2, 72, 226); x.font = 'bold 20px sans-serif'; x.fillText(u, w / 2, 316, 220); x.strokeStyle = '#fff'; x.lineWidth = 6; x.strokeRect(8, 8, w - 16, h - 16);
});

export function baueWerkstatt() {
  const G = new THREE.Group(); G.name = 'Werkstatt'; const matt = new Topf(), glanz = new Topf(), licht = new Topf(), tafeln = [];
  // Platz auf dem Bogen hinter dem Auto: Vorderseite (+z) schaut zur Mitte
  const an = (a, r, f) => {
    const w = new THREE.Matrix4().makeRotationY(a * Math.PI + Math.PI).setPosition(Math.sin(a * Math.PI) * r, 0, Math.cos(a * Math.PI) * r);
    const o = (t) => (geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => t.add(geo, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S).premultiply(w), color);
    const tafel = (tex, bw, bh, x, y, z, k = 1) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(k, k, k), fog: false })); q.applyMatrix4(new THREE.Matrix4().makeTranslation(x, y, z).premultiply(w)); G.add(q); tafeln.push(q); };
    f(o(matt), o(glanz), o(licht), tafel);
  };
  const reifen = (m, g, x, y, z, farbe, liegt) => { const rx = liegt ? Math.PI / 2 : 0; for (const k of [-0.09, 0.09]) m(tor(0.25, 0.12), '#15161a', x, y + (liegt ? k : 0), z + (liegt ? 0 : k), rx); const v = liegt ? [x, y + 0.2, z] : [x, y, z + 0.2]; m(tor(0.27, 0.014, 32), farbe, ...v, rx); g(cyl(0.17, 0.17, 0.3, 18), '#5b626f', x, y, z, liegt ? 0 : Math.PI / 2); g(cyl(0.05, 0.05, 0.34, 8), '#c9ced8', x, y, z, liegt ? 0 : Math.PI / 2); };

  // Werkzeugwagen mit Schubladen
  const wagen = (a, r, col) => an(a, r, (m, g) => {
    g(box(1.7, 1.0, 0.62), col, 0, 0.66, 0); m(box(1.76, 0.06, 0.68), '#17191f', 0, 1.19, 0);
    for (let c = 0; c < 2; c++) for (let k = 0; k < 5; k++) { g(box(0.78, 0.165, 0.03), col, -0.42 + c * 0.84, 0.28 + k * 0.19, 0.32); g(box(0.62, 0.025, 0.035), '#d8dde6', -0.42 + c * 0.84, 0.335 + k * 0.19, 0.345); }
    for (const x of [-0.7, 0.7]) for (const z of [-0.22, 0.22]) m(cyl(0.08, 0.08, 0.06, 12), '#0c0d10', x, 0.08, z, 0, 0, Math.PI / 2);
    g(box(0.34, 0.16, 0.2), '#ffc83d', -0.5, 1.3, 0); g(cyl(0.05, 0.05, 0.3, 10), '#c9ced8', 0.1, 1.27, 0.05, 0, 0.4, Math.PI / 2); g(cyl(0.06, 0.07, 0.24, 12), '#2f6bff', 0.52, 1.34, -0.05); g(cyl(0.05, 0.06, 0.2, 12), '#e8202c', 0.68, 1.32, 0.05);
  });
  wagen(0.83, 8.6, '#c81e2c'); wagen(1.12, 8.8, '#1c4fd0'); wagen(1.37, 9.2, '#e0a21a');

  // Reifenregal, vier breit und drei hoch
  const FARBEN = ['#ff3040', '#ffd23a', '#f2f4f8', '#39d98a'];
  for (const a of [0.94, 1.27]) an(a, 9.6, (m, g) => {
    for (const x of [-1.7, 1.7]) for (const z of [-0.22, 0.22]) g(box(0.07, 2.9, 0.07), '#aab2c0', x, 1.45, z);
    for (let r = 0; r < 3; r++) { for (const z of [-0.2, 0.2]) g(box(3.4, 0.05, 0.05), '#aab2c0', 0, 0.2 + r * 0.95, z); for (let k = 0; k < 4; k++) reifen(m, g, -1.23 + k * 0.82, 0.62 + r * 0.95, 0, FARBEN[(k + r) % 4]); }
  });
  // Reifenstapel am Boden
  for (const [a, r, n] of [[0.76, 7.6, 4], [1.045, 8.2, 3], [1.2, 7.9, 4], [1.33, 8.3, 4], [1.45, 8.6, 3]]) an(a, r, (m, g) => { for (let k = 0; k < n; k++) reifen(m, g, (k % 2) * 0.03, 0.22 + k * 0.42, 0, FARBEN[(n + k) % 4], true); });

  // Werkbank mit Werkzeugwand, Schraubstock und Lampe
  an(1.035, 10.4, (m, g, l) => {
    m(box(3.4, 0.09, 0.8), '#8a5f38', 0, 0.95, 0); for (const x of [-1.55, 1.55]) for (const z of [-0.3, 0.3]) g(box(0.09, 0.92, 0.09), '#59606e', x, 0.46, z); g(box(3.1, 0.05, 0.6), '#59606e', 0, 0.3, 0);
    m(box(3.4, 1.35, 0.05), '#2b3a57', 0, 1.85, -0.36); for (let k = 0; k < 9; k++) { const x = -1.45 + k * 0.36, h = 0.34 + (k % 4) * 0.09; g(box(0.045, h, 0.03), '#d3d8e2', x, 2.3 - h / 2, -0.31); g(tor(0.055, 0.018, 12), '#d3d8e2', x, 2.32, -0.31); }
    for (let k = 0; k < 6; k++) { g(cyl(0.022, 0.022, 0.2, 8), '#c9ced8', -1.3 + k * 0.3, 1.36, -0.3); m(cyl(0.035, 0.03, 0.15, 10), ['#e8202c', '#ffc83d', '#2f6bff'][k % 3], -1.3 + k * 0.3, 1.53, -0.3); }
    g(box(0.22, 0.2, 0.3), '#3667b8', 1.3, 1.1, 0.12); g(box(0.24, 0.14, 0.07), '#aab2c0', 1.3, 1.24, 0.22); g(cyl(0.02, 0.02, 0.34, 8), '#d3d8e2', 1.3, 1.08, 0.34, 0, 0, Math.PI / 2);
    for (const x of [-1.1, -0.4, 0.4]) m(box(0.5, 0.3, 0.42), ['#e87a1c', '#23262e', '#2f6bff'][Math.round(x + 1.1) % 3], x, 0.48, 0); l(box(3.0, 0.05, 0.08), '#fff1d2', 0, 2.62, -0.2); g(box(3.2, 0.09, 0.18), '#23262e', 0, 2.68, -0.22);
  });

  // Motor auf dem Ständer
  an(0.88, 7.5, (m, g) => {
    for (const x of [-0.4, 0.4]) { g(box(0.08, 0.08, 1.1), '#ffc83d', x, 0.12, 0); g(box(0.08, 0.72, 0.08), '#ffc83d', x, 0.46, 0); } g(box(0.9, 0.08, 0.08), '#ffc83d', 0, 0.8, 0); g(box(0.55, 0.45, 0.95), '#8d95a3', 0, 1.05, 0);
    for (const s of [-1, 1]) { g(box(0.28, 0.3, 0.9), '#aab2c0', s * 0.3, 1.38, 0, 0, 0, -s * 0.6); g(box(0.2, 0.08, 0.86), '#e8202c', s * 0.4, 1.54, 0, 0, 0, -s * 0.6); for (let k = 0; k < 4; k++) { g(cyl(0.045, 0.06, 0.26, 12), '#e6e9ef', s * 0.09, 1.64, -0.33 + k * 0.22); g(cyl(0.035, 0.035, 0.4, 10), '#b9773c', s * 0.52, 1.12, -0.33 + k * 0.22, 0, 0, s * 0.5); } }
    g(cyl(0.17, 0.17, 0.07, 24), '#30343e', 0, 1.02, 0.52, Math.PI / 2); g(cyl(0.09, 0.09, 0.09, 18), '#c9ced8', 0.17, 1.3, 0.52, Math.PI / 2);
  });

  // Renningenieur-Platz mit Bildschirmen
  an(1.19, 9.9, (m, g, l, tafel) => {
    g(box(2.7, 0.08, 0.75), '#1a1d26', 0, 0.98, 0); for (const x of [-1.2, 1.2]) g(box(0.1, 0.96, 0.6), '#2a2f3b', x, 0.48, 0); [-0.86, 0, 0.86].forEach((x, k) => { m(box(0.82, 0.54, 0.05), '#0b0c10', x, 1.56, -0.1); tafel(schirm(k), 0.76, 0.475, x, 1.56, -0.07, 1.25); g(box(0.07, 0.3, 0.05), '#59606e', x, 1.17, -0.14); m(box(0.5, 0.025, 0.17), '#30343e', x, 1.035, 0.2); });
    m(box(0.5, 0.1, 0.5), '#c81e2c', 0.3, 0.56, 0.75); m(box(0.48, 0.6, 0.08), '#c81e2c', 0.3, 0.92, 0.98, 0.12); g(cyl(0.035, 0.035, 0.45, 10), '#c9ced8', 0.3, 0.3, 0.75); g(cyl(0.28, 0.3, 0.05, 5), '#30343e', 0.3, 0.07, 0.75);
  });

  // Helmregal, Poster und Leuchtschrift an der Rückwand
  an(0.86, 13.6, (m, g, l) => { for (const y of [2.0, 2.9]) { g(box(3, 0.07, 0.5), '#59606e', 0, y, 0); l(box(2.9, 0.03, 0.03), '#9fe9ff', 0, y - 0.05, 0.25); } ['#ff2e88', '#ffc83d', '#f2f4f8', '#00c2e0', '#e8202c', '#39d98a', '#7a4bff', '#ff8a00'].forEach((c, k) => { const x = -1.08 + (k % 4) * 0.72, y = k > 3 ? 3.2 : 2.3; g(ball(0.26), c, x, y, 0); m(new THREE.SphereGeometry(0.265, 18, 8, 0.45, 2.24, 1.15, 0.6), '#0b0c10', x, y, 0); m(cyl(0.2, 0.22, 0.1, 18), '#15161a', x, y - 0.22, 0); }); });
  an(0.97, 14.2, (m, g, l, tafel) => { tafel(poster('APEX RUSH', 'GRAND PRIX', '#ff2e88', '#5b1fd0'), 1.5, 2.1, -1.0, 3.2, 0, 0.75); tafel(poster('NEON GT', 'MIDNIGHT DRIFT', '#00b7d8', '#1a1460'), 1.5, 2.1, 1.0, 3.2, 0, 0.75); });
  an(1.135, 14.1, (m, g, l, tafel) => { tafel(bild(1024, 256, (x, w, h) => { x.fillStyle = '#0a0d18'; x.fillRect(0, 0, w, h); x.textAlign = 'center'; x.font = 'italic 900 150px sans-serif'; x.shadowColor = '#ff2e88'; x.shadowBlur = 40; x.strokeStyle = '#ff7ab4'; x.lineWidth = 7; for (let k = 0; k < 2; k++) x.strokeText('APEX RUSH', w / 2, 178, 960); }), 3.9, 0.98, 0, 3.35, 0, 1.3); g(box(4.1, 1.14, 0.08), '#1b1f2b', 0, 3.35, -0.08); });
  an(1.24, 14.2, (m, g, l, tafel) => { tafel(poster('APEX CITY', 'NIGHT RACE', '#ff8a00', '#8a1240'), 1.5, 2.1, 0, 3.4, 0, 0.75); });

  // Fässer, Gasflaschen, Hütchen, Wagenheber, Feuerlöscher
  an(0.705, 8.9, (m, g) => { for (const [x, z, c] of [[0, 0, '#1c4fd0'], [0.72, 0.1, '#c81e2c'], [0.3, 0.62, '#e0a21a']]) { g(cyl(0.3, 0.3, 0.9, 24), c, x, 0.46, z); for (const y of [0.18, 0.46, 0.74]) g(tor(0.302, 0.016, 24), c, x, y, z, Math.PI / 2); } });
  an(1.155, 8.0, (m, g) => { for (const x of [-0.17, 0.17]) { g(cyl(0.13, 0.13, 1.2, 18), x < 0 ? '#2f8f5b' : '#d9dde6', x, 0.72, 0); g(ball(0.13), x < 0 ? '#2f8f5b' : '#d9dde6', x, 1.32, 0); g(cyl(0.03, 0.03, 0.16, 8), '#c9a13a', x, 1.5, 0); } g(box(0.7, 0.05, 0.4), '#30343e', 0, 0.09, 0); });
  for (const [a, r] of [[0.8, 6.3], [1.24, 6.5], [1.262, 6.9]]) an(a, r, (m) => { m(box(0.36, 0.03, 0.36), '#e85a12', 0, 0.02, 0); m(cyl(0.03, 0.14, 0.5, 18), '#ff6a1c', 0, 0.28, 0); m(cyl(0.068, 0.092, 0.11, 18), '#f4f4f4', 0, 0.32, 0); });
  an(1.08, 7.0, (m, g) => { g(box(0.36, 0.13, 1.1), '#d6202c', 0, 0.15, 0); for (const x of [-0.2, 0.2]) for (const z of [-0.45, 0.45]) g(cyl(0.08, 0.08, 0.07, 14), '#30343e', x, 0.08, z, 0, 0, Math.PI / 2); g(cyl(0.025, 0.025, 1.1, 8), '#c9ced8', 0, 0.6, -0.72, -0.5); g(cyl(0.1, 0.12, 0.09, 16), '#aab2c0', 0, 0.26, 0.38); });

  // Traversen mit Lichtröhren unter der Decke
  for (const z of [-3.2, -7.2]) { const o = (t, geo, c, x, y, q, rz = 0) => t.add(geo, M.compose(P.set(x, y, q), Q.setFromEuler(E.set(0, 0, rz)), S), c); for (const [y, d] of [[6.2, -0.2], [6.2, 0.2], [6.55, 0]]) o(glanz, box(22, 0.06, 0.06), '#7e8796', 0, y, z + d); for (let k = 0; k < 28; k++) o(glanz, box(0.035, 0.52, 0.035), '#7e8796', -10.6 + k * 0.78, 6.37, z + (k % 2 ? 0.1 : -0.1), k % 2 ? 0.8 : -0.8); for (let k = -3; k <= 3; k++) { o(licht, box(1.9, 0.05, 0.14), '#eaf2ff', k * 2.9, 6.06, z); o(glanz, box(2.0, 0.07, 0.24), '#23262e', k * 2.9, 6.12, z); } }

  const a = matt.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 })), b = glanz.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.35 })), c = licht.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.8, 1.8, 1.8), toneMapped: false, fog: false }));
  a.receiveShadow = b.receiveShadow = true; G.add(a, b, c);
  // Holz, Leder und lackiertes Blech als Foto; der Showroom schaltet je Grafikstufe um
  const BLECH = Object.fromEntries(['#c81e2c', '#1c4fd0', '#e0a21a', '#59606e', '#aab2c0', '#8d95a3', '#1a1d26', '#2a2f3b', '#2f8f5b', '#d6202c', '#7e8796', '#30343e'].map((f) => [f, 'stahl']));
  fotoNachFarbe(a.geometry, 'innen', { '#8a5f38': 'bretterhell', '#2b3a57': 'stahl', '#c81e2c': 'leder', '#17191f': 'riffel' }); fotoNachFarbe(b.geometry, 'innen', BLECH);
  G.userData.foto = [[a, () => fotoStoff(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }), 'innen', null, { m: 1.1, r: 1 })], [b, () => fotoStoff(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.35 }), 'innen', null, { m: 1.6, k: 0.5, r: 0.8 })]];
  // Bodenlinien der Box
  const mark = new THREE.Mesh(new THREE.RingGeometry(5.15, 5.3, 96), new THREE.MeshBasicMaterial({ color: '#d9a51c', transparent: true, opacity: 0.55, depthWrite: false })); mark.rotation.x = -Math.PI / 2; mark.position.y = 0.012; G.add(mark);
  // zwei weiche Lampen nur für die Einrichtung, ohne Schatten
  for (const [x, col] of [[-7, '#ffe2bd'], [-1.5, '#fff1dd'], [4.5, '#d5e4ff']]) { const s = new THREE.SpotLight(col, 210, 24, 0.95, 0.9, 1.6); s.position.set(x, 7.2, -1.5); s.target.position.set(x * 1.25, 0.6, -9.5); G.add(s, s.target); }
  return G;
}
