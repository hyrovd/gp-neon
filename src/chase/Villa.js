import { villaInnen } from './VillaInnen.js?v=20261228220001';
import { flaeche, laubwerk } from './Details.js?v=20261228220001';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildStreetCar } from './StreetCar.js?v=20261228220001';
import { gtLook } from '../progress/ChaseTuning.js?v=20261228220001';
import { fotoAn, fotoLaden, fotoStoff } from '../utils/foto.js?v=20261228220001';
import { einkleiden, innenFertig, innenNr, innenStoff, nachFarbe } from './Raeume.js?v=20261228220001';

// Deine Villa im Freien Leben: drei Stockwerke mit Säulen, Garage, Pool und Garten. Sie steht auf einem freien Platz an der Straße.
const T = THREE, W = 26, D = 24, FRONT = 9.5;   // Grundstück und Abstand der Hauswand zur Straße
const RECTS = [[-2, -6, 9.2, 6.2, 11.6], [10.2, -6.4, 2, 4.6, 0.4], [-5.4, 2.7, 0.3, 0.3, 4], [5.4, 2.7, 0.3, 0.3, 4]];   // feste Teile: Mitte x/z, halbe Breite/Tiefe, Höhe

// Garten: dünne Hecken, Säulen, Blumentöpfe, Bäume und Laternen (Mitte x/z, halbe Breite/Tiefe). Einfahrt, Weg zur Tür und Weg zum Pool bleiben frei.
const GARTEN = [[-12.45, -2.5, 0.45, 11.1], [12.55, -2.5, 0.45, 11.1], [0.05, -13.55, 12.95, 0.45], [-3.35, 8.25, 1.05, 0.35], [7.35, 8.25, 5.05, 0.35], ...[-5.4, -2.6, 2.6, 5.4].map((x) => [x, 2.7, 0.26, 0.26]), ...[-3.2, 3.2].map((x) => [x, 1, 0.38, 0.38]), ...[-11.2, 7.4, 9.4, 11.3].map((x) => [x, 5.4, 0.12, 0.12]), ...[-2.2, 2.2].flatMap((x) => [4.4, 7.4].map((z) => [x, z, 0.07, 0.07]))];

// Kleine feste Teile genau eintragen (das Raster der Stadt ist für Hecken und Pfosten zu grob). L: [Mitte x, Mitte z, halbe Breite, halbe Tiefe], gedreht um yaw.
// Liefert eine Funktion, die sie wieder herausnimmt (in umgekehrter Reihenfolge aufrufen).
export function festeTeile(C, x0, z0, yaw, L) {
  const eigen = Object.hasOwn(C, 'push'), alt = C.push, c = Math.cos(yaw), s = Math.sin(yaw), weit = Math.max(...L.map(([a, b, w, l]) => Math.hypot(Math.abs(a) + w, Math.abs(b) + l)));
  C.push = function (x, z, r) {
    const h = alt.call(this, x, z, r), dx = x - x0, dz = z - z0; if (Math.hypot(dx, dz) > weit + r) return h;
    const lx = dx * c - dz * s, lz = dx * s + dz * c; let best = h, tief = h ? h.depth : 0;
    for (const [a, b, w, l] of L) {
      const px = lx - a, pz = lz - b, qx = Math.abs(px) - w, qz = Math.abs(pz) - l; if (qx >= r || qz >= r) continue;
      const sx = px < 0 ? -1 : 1, sz = pz < 0 ? -1 : 1; let d, nx, nz;
      if (qx > 0 || qz > 0) { const ex = Math.max(qx, 0), ez = Math.max(qz, 0); d = Math.hypot(ex, ez); nx = sx * ex / d; nz = sz * ez / d; } else if (qx > qz) { d = qx; nx = sx; nz = 0; } else { d = qz; nx = 0; nz = sz; }
      if (r - d > tief) { tief = Math.min(1.5, r - d); best = { nx: nx * c + nz * s, nz: nz * c - nx * s, depth: tief }; }
    }
    return best;
  };
  return () => { if (eigen) C.push = alt; else delete C.push; };
}

// Startpunkt der Karte (wie in Pursuit.js). Fester Punkt statt Spieler-Ort: so rechnen zu zweit beide dasselbe aus.
export function startPunkt(C) { const n = C.net, e = n.edges.find((q) => q.name === 'nord') || n.edges[0]; return n.at(e, e.len * 0.25, -2.6); }

// freier Platz: nah am Start, nicht auf dem Flugplatz und nicht vor Bank, Wache oder Hubschrauber (geparkte Autos macht Life.js danach weg)
export function villaSite(P) {
  const C = P.city, n = C.net, pp = startPunkt(C), bad = [...Object.values(C.places || {}).map((q) => [q.x, q.z]), ...(C.pads || []).map((q) => [q.x ?? q[0], q.z ?? q[1]])];
  const free = (x, z) => (C.bauFrei ? C.bauFrei(x, z, 1) : C.isFree(x, z, 1)) && !C.waterAt(x, z) && C.sample(C.roadF, x, z) < -0.3; let best = null;
  for (const e of n.edges) for (let s = 24; s < e.len - 24; s += 4) for (const sd of [-1, 1]) {
    const o = n.at(e, s, sd * (e.w / 2 + 1)), q = n.at(e, s, sd * (e.w / 2 + 1 + D / 2)), d0 = Math.hypot(q.x - pp.x, q.z - pp.z); if (best && d0 >= best.d) continue;
    if (C.runway && q.x < -520 && Math.abs(q.z) < 440 || bad.some((b) => Math.hypot(b[0] - q.x, b[1] - q.z) < 30)) continue;
    const L = Math.hypot(q.x - o.x, q.z - o.z) || 1, ux = (q.x - o.x) / L, uz = (q.z - o.z) / L; let ok = true;
    for (let a = -W / 2; a <= W / 2 && ok; a += 2) for (let b = 0; b <= D; b += 2) if (!free(o.x + ux * b - uz * a, o.z + uz * b + ux * a)) { ok = false; break; }
    if (!ok) continue; let roof = 0; for (let a = 0; a < 6.28; a += 0.4) for (const r of [20, 28, 36]) roof = Math.max(roof, C.roofAt(q.x + Math.sin(a) * r, q.z + Math.cos(a) * r)); const d = d0 + Math.max(0, roof - 11) * 25;
    if (!best || d < best.d) best = { d, e, s, sd, x: o.x + ux * FRONT, z: o.z + uz * FRONT, yaw: Math.atan2(-ux, -uz) };
  }
  return best;
}

// Wände in die Stadt eintragen (und beim Verlassen wieder herausnehmen)
export function villaWalls(C, v, xmas) {
  const zu = C.moebelWeg?.(v.x, v.z, 27);   // zuerst räumen, dann die Villa-Wände eintragen
  const F = C.sdf, c = Math.cos(v.yaw), s = Math.sin(v.yaw), cell = C.cell, undo = []; C.roofAt(v.x, v.z); const R = C.roofF, n = Math.round(Math.sqrt(R.length)), half = C.rc ? n * C.rc / 2 : null;
  const loc = (x, z) => { const dx = x - v.x, dz = z - v.z; return [dx * c - dz * s, dx * s + dz * c]; };
  const i0 = Math.floor((v.x - 40 - C.ox) / cell), j0 = Math.floor((v.z - 40 - C.oz) / cell), m = Math.ceil(80 / cell);
  for (let j = Math.max(0, j0); j < Math.min(C.h, j0 + m); j++) for (let i = Math.max(0, i0); i < Math.min(C.w, i0 + m); i++) {
    const [x, z] = loc(C.ox + (i + 0.5) * cell, C.oz + (j + 0.5) * cell), o = j * C.w + i; let d = 1e9;
    for (const [a, b, hw, hl] of RECTS) { const qx = Math.abs(x - a) - hw, qz = Math.abs(z - b) - hl; d = Math.min(d, Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(0, Math.max(qx, qz))); }
    if (d < F[o]) { undo.push([F, o, F[o]]); F[o] = d; } if (C.sdf0 && d < C.sdf0[o]) { undo.push([C.sdf0, o, C.sdf0[o]]); C.sdf0[o] = d; }
  }
  if (half) for (let x = -24; x <= 24; x++) for (let z = -24; z <= 24; z++) { const wx = v.x + x, wz = v.z + z, [a, b] = loc(wx, wz), i = Math.floor((wx + half) / C.rc), j = Math.floor((wz + half) / C.rc); if (i < 0 || j < 0 || i >= n || j >= n) continue; for (const q of RECTS) if (Math.abs(a - q[0]) <= q[2] && Math.abs(b - q[1]) <= q[3] && R[j * n + i] < q[4]) { undo.push([R, j * n + i, R[j * n + i]]); R[j * n + i] = q[4]; } }
  const gras = C.gras?.weg(v.x, v.z, 25);
  const garten = festeTeile(C, v.x, v.z, v.yaw, xmas ? [...GARTEN, [10.2, 2.4, 0.9, 0.9]] : GARTEN);
  return () => { garten(); gras?.(); for (let k = undo.length - 1; k >= 0; k--) undo[k][0][undo[k][1]] = undo[k][2]; zu?.(); };
}

export function buildVilla(xmas, hi = false) {
  const fo = fotoAn('innen'), G = new T.Group(), parts = {}, std = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.75, ...o }), M = {
    wall: std('#f5f1ea'), dark: std('#2b2e35', { roughness: 0.45, metalness: 0.3 }), wood: std('#8a5a34', { roughness: 0.6 }), stone: std('#c9c2b4', { roughness: 0.9 }), lawn: std('#5fa044', { roughness: 1 }), hedge: std('#2f7a3c', { roughness: 1 }), gold: std('#e0b552', { metalness: 0.85, roughness: 0.25 }),
    glass: std('#ffdca6', { emissive: '#ffb765', emissiveIntensity: 0.75, roughness: 0.12, metalness: 0.2 }), rail: new T.MeshStandardMaterial({ color: '#bfe4ff', transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.2 }), water: std('#23b4dc', { roughness: 0.06, metalness: 0.15, emissive: '#0c6f95', emissiveIntensity: 0.55 }), lamp: new T.MeshBasicMaterial({ color: new T.Color(2.4, 2, 1.3), toneMapped: false }), red: std('#c2303a', { roughness: 0.8 }) };
  const put = (m, g, x, y, z) => { g.translate(x, y, z); (parts[m] ||= []).push(g.index ? g.toNonIndexed() : g); }, box = (m, x0, x1, y0, y1, z0, z1) => put(m, new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), cyl = (m, r, r2, h, x, y, z, n = 20) => put(m, new T.CylinderGeometry(r, r2, h, n), x, y + h / 2, z);
  // Garten, Wege, Hecke
  box('lawn', -13, 13, 0, 0.06, -14, 9); box('stone', -10.4, -4.8, 0.02, 0.1, 0, 9.4); box('stone', -1.7, 1.7, 0.02, 0.11, 0, 9.4); box('stone', 7.4, 13, 0.02, 0.12, -12.4, -0.6);
  box('hedge', -12.9, -12, 0, 1.3, -13.6, 8.6); box('hedge', 12.1, 13, 0, 1.3, -13.6, 8.6); box('hedge', -12.9, 13, 0, 1.3, -14, -13.1); box('hedge', -4.4, -2.3, 0, 0.9, 7.9, 8.6); box('hedge', 2.3, 12.4, 0, 0.9, 7.9, 8.6);
  // Erdgeschoss
  box('wall', -11, 7, 0, 4.4, -12, 0); box('dark', -11.5, 7.5, 4.4, 4.75, -12.5, 0.6); box('wood', -4, -1.9, 0.1, 4.3, 0, 0.08); box('wood', 1.9, 2.3, 0.1, 4.3, 0, 0.08);
  box('dark', -10.3, -4.9, 0, 3.3, 0, 0.07); for (let k = 0; k < 5; k++) box(hi ? 'wood' : 'stone', -10.1, -5.1, 0.12 + k * 0.62, 0.66 + k * 0.62, 0.05, 0.12);
  for (const x of [2.9, 4.9]) { box('dark', x - 0.1, x + 1.9, 0.5, 3.9, 0, 0.07); box('glass', x, x + 1.8, 0.6, 3.8, 0.05, 0.1); }
  // Vordach mit Säulen
  box('dark', -6, 6, 4.05, 4.45, 0, 3.3); box('gold', -6.02, 6.02, 4.2, 4.28, 3.28, 3.34); for (const x of [-5.4, -2.6, 2.6, 5.4]) { cyl('wall', 0.22, 0.26, 3.95, x, 0.1, 2.7); cyl('gold', 0.34, 0.34, 0.14, x, 0.1, 2.7); cyl('gold', 0.32, 0.28, 0.14, x, 3.92, 2.7); } for (const x of [-4, 0, 4]) cyl('lamp', 0.16, 0.16, 0.05, x, 4.02, 1.7);
  box('stone', -2.2, 2.2, 0, 0.12, 0, 2.2);
  // erster Stock mit Balkon
  box('wall', -10.4, 4.4, 4.75, 8.2, -11.4, -1.8); box('dark', -11, 5, 8.2, 8.5, -12, -1); for (const x of [-9.8, -6.9, -4, -1.1, 1.8]) { box('dark', x - 0.1, x + 2.2, 5, 7.9, -1.82, -1.74); box('glass', x, x + 2.1, 5.1, 7.8, -1.78, -1.7); }
  box('rail', -11.3, 7.3, 4.75, 5.75, 0.42, 0.48); box('gold', -11.35, 7.35, 5.75, 5.82, 0.4, 0.5); box('rail', 7.24, 7.3, 4.75, 5.75, -12.3, 0.48); box('gold', 7.22, 7.34, 5.75, 5.82, -12.3, 0.48);
  // Dachterrasse mit Glaspavillon
  box('wall', -9, -1.5, 8.5, 11.2, -10.4, -4.2); box('dark', -9.8, -0.7, 11.2, 11.5, -11.2, -3.2); box('glass', -8.6, -1.9, 8.7, 11, -4.24, -4.12); for (const x of [-6.4, -4.1]) box('dark', x - 0.05, x + 0.05, 8.6, 11.1, -4.2, -4.06);
  box('rail', -10.8, 4.8, 8.5, 9.4, -1.2, -1.14); box('gold', -10.85, 4.85, 9.4, 9.46, -1.22, -1.12); for (const s of [0, 1]) { box('red', 0.3 + s * 1.9, 1.5 + s * 1.9, 8.5, 8.85, -5.6, -3.4); box('wall', 0.35 + s * 1.9, 1.45 + s * 1.9, 8.85, 8.95, -5.5, -3.5); }
  // Seitenfenster und Rückseite
  for (const z of [-9.6, -6.4, -3.2]) { box('glass', 6.98, 7.06, 0.8, 3.6, z - 1, z + 1); box('glass', -11.06, -10.98, 1.6, 3.4, z - 0.8, z + 0.8); } for (const x of [-9, -5, -1, 3]) { box('glass', x, x + 2.2, 1, 3.5, -12.06, -11.98); }
  // Pool mit Liegen, Schirm und Licht
  box('wall', 8.1, 12.3, 0.1, 0.42, -11.1, -1.7); box('water', 8.45, 11.95, 0.36, 0.45, -10.75, -2.05); for (const z of [-9.5, -6.4, -3.3]) for (const x of [8.27, 12.13]) cyl('lamp', 0.07, 0.07, 0.1, x, 0.42, z, 8);
  // Laternen, Büsche, Kugelbäume
  for (const x of [-2.2, 2.2]) for (const z of [4.4, 7.4]) { cyl('dark', 0.05, 0.07, 1.1, x, 0.1, z, 8); put('lamp', new T.SphereGeometry(0.17, 14, 10), x, 1.3, z); } for (const x of [-11.2, 7.4, 9.4, 11.3]) { cyl('wood', 0.09, 0.12, 1.5, x, 0, 5.4, 8); put('hedge', new T.IcosahedronGeometry(0.95, 2), x, 2.1, 5.4); } for (const x of [-3.2, 3.2]) { cyl('gold', 0.42, 0.3, 0.6, x, 0.1, 1, 16); put('hedge', new T.IcosahedronGeometry(0.55, 2), x, 1.05, 1); }
  if (xmas) { const c = [['#ff3b5c', 'x1'], ['#ffd23a', 'x2'], ['#3b9bff', 'x3']]; c.forEach(([k, m]) => { M[m] = new T.MeshBasicMaterial({ color: new T.Color(k).multiplyScalar(1.8), toneMapped: false }); }); for (let k = 0; k < 36; k++) put(c[k % 3][1], new T.SphereGeometry(0.085, 8, 6), -11.3 + k * 0.53, 4.36 - Math.abs(Math.sin(k * 0.55)) * 0.16, 0.68); for (let k = 0; k < 3; k++) put('hedge', new T.ConeGeometry(1.25 - k * 0.33, 1.5, 16), 10.2, 1 + k * 0.95, 2.4); for (let k = 0; k < 26; k++) { const u = k / 26, r = 1.2 * (1 - u) + 0.08; put(c[k % 3][1], new T.SphereGeometry(0.08, 8, 6), 10.2 + Math.sin(k * 2.4) * r, 0.5 + u * 3, 2.4 + Math.cos(k * 2.4) * r); } }
  if (hi) {   // Marmor, Holz, Naturstein, echte Blätter und Halme
    M.wall.color.set('#f3eee4'); for (const [k, a] of [['wall', 'putz'], ['wood', 'holz'], ['stone', 'stein'], ['lawn', 'rasen'], ['hedge', 'laub']]) if (!fo || k === 'lawn' || k === 'hedge') flaeche(M[k], a); M.hedge.color.set('#3f8040'); M.marble = std('#f7f3ec', { roughness: 0.16 }); if (!fo) flaeche(M.marble, 'marmor');
    // Sockel aus Naturstein, Holzlamellen neben dem Eingang, Marmorstufen, Fensterbänke, Efeu
    box('stone', -11.12, 7.12, 0, 0.75, -12.12, 0.05); box('marble', -2.6, 2.6, 0, 0.06, 0, 2.7); box('marble', -2.3, 2.3, 0.12, 0.2, 0, 1.9); box('marble', -1.9, 1.9, 0.2, 0.27, 0, 1.3);
    for (let k = 0; k < 9; k++) box('wood', -4.02 + k * 0.24, -3.9 + k * 0.24, 0.1, 4.3, 0.08, 0.17); for (const x of [2.9, 4.9]) box('marble', x - 0.2, x + 2, 0.36, 0.5, 0, 0.24); for (const x of [-9.8, -6.9, -4, -1.1, 1.8]) box('marble', x - 0.2, x + 2.3, 4.86, 5, -1.8, -1.55);
    for (let k = 0; k < 12; k++) box('wood', -8.9 + k * 0.62, -8.75 + k * 0.62, 11.5, 11.68, -11.2, -2.6);   // Pergola auf dem Dach
    const buesche = [-11.2, 7.4, 9.4, 11.3].map((x) => [x, 2.1, 5.4, 0.95]).concat([-3.2, 3.2].map((x) => [x, 1.05, 1, 0.55]));
    G.add(laubwerk([[-12.9, -12, 0, 1.3, -13.6, 8.6], [12.1, 13, 0, 1.3, -13.6, 8.6], [-12.9, 13, 0, 1.3, -14, -13.1], [-4.4, -2.3, 0, 0.9, 7.9, 8.6], [2.3, 12.4, 0, 0.9, 7.9, 8.6], [-11.1, -10.3, 0, 4.1, -0.02, 0.1]], buesche, [-12, 12, -13, 8.9], [[-11.3, 7.3, -12.3, 0.4], [-10.4, -4.8, 0, 9.4], [-2.7, 2.7, 0, 9.4], [7.3, 13, -12.5, -0.5]]));
  }
  // echte Fotos: Putz, Holz, Naturstein (Wege: Steinplatten), Marmor; der Rasen nimmt das Gras der Stadt
  const FO = fo ? { wall: ['wandputz', { m: 1.5, r: 1.2 }], wood: ['edelholz'], stone: ['naturstein'], marble: ['marmor', { g: 0.5 }], dark: ['beton'], red: ['wolle'] } : {}; for (const [k, [n, o]] of Object.entries(FO)) if (M[k]) innenStoff(M[k], n, o); fotoStoff(M.lawn, 'stadt', 'gras', { m: 2.6, k: 0.9, natur: true });
  for (const [k, L] of Object.entries(parts)) { const q = new T.Mesh(mergeGeometries(L), M[k]); if (FO[k]) { const a = q.geometry.attributes; innenNr(q.geometry, k === 'stone' ? (i) => (a.normal.getY(i) > 0.5 && a.position.getY(i) < 0.3 ? 'fliesen' : 'naturstein') : FO[k][0]); } q.castShadow = !['lamp', 'rail', 'water', 'lawn', 'x1', 'x2', 'x3'].includes(k); q.receiveShadow = true; G.add(q); }
  return G;
}

// Farbe -> Foto für die Möbel innen
const VILLA_KARTE = {
  wandputz: '#ece3d4 #e9e1d3 #ece7de', edelholz: '#6b4226 #7d5030 #7d4d2c #6b3f22', eiche: '#8a5e3a #c79f6c #e9e4da #dcd5c6', teppich: '#a3142f', naturstein: '#8d8a86', samt: '#7a5a8a #31486b #3a5680',
  wolle: '#2f4f7a #d8cdb8 #2c3c66 #8f7fb0 #a08a5c #e9d8b8 #e9edf5 #1f7a4d #25935c #ffd23a', leder: '#c22a4a #e4dccb',
};

// Innen: Marmorhalle mit Wohnbereich, Kamin, Küche, Schlafzimmer, Whirlpool, Pokalen und deinem Neon GT auf der Drehscheibe
export function furnishVilla(L, R, { G, W, D, H, px, box, mat, glow, act, sofa, chair, table, plant, lamp, win }) {
  R.fotos = L.fotos = fotoLaden('innen', L.P.game.settings.data.graphics.quality); const fo = fotoAn('innen');
  const gold = mat('#e0b552', { metalness: 0.85, roughness: 0.25 }), white = mat('#f6f3ee', { roughness: 0.3 }), black = mat('#14161b', { roughness: 0.35 }), weiss = fo ? innenStoff(mat('#f6f3ee', { roughness: 0.28 }), 'marmor', { g: 0.5 }) : white, granit = fo ? innenStoff(mat('#1c1f25', { roughness: 0.22 }), 'betonboden', { g: 0.5 }) : black, wood = mat('#6b4226', { roughness: 0.55 }), mesh = (g, m, x, y, z) => { const q = new T.Mesh(g, m); q.position.set(x, y, z); q.receiveShadow = true; G.add(q); return q; };
  for (const z of [-3.2, -6.6, -10, -15]) win(z, -1); for (const z of [-3, -6.4, -9.8]) win(z, 1); for (const x of [-7.5, 7.5]) for (const z of [-5, -14]) lamp(x, z);
  // Säulen, Kronleuchter, roter Teppich
  for (const x of [-2.6, 2.6]) for (const z of [-3.4, -8.4]) { mesh(new T.CylinderGeometry(0.24, 0.28, H, 20), weiss, x, H / 2, z); mesh(new T.CylinderGeometry(0.36, 0.36, 0.16, 20), gold, x, 0.08, z); mesh(new T.CylinderGeometry(0.34, 0.28, 0.16, 20), gold, x, H - 0.1, z); R.solids.push({ x0: x - 0.28 + px, x1: x + 0.28 + px, z0: z - 0.28, z1: z + 0.28, low: false }); }
  box(-0.95, 0.95, -11, -0.6, 0.03, mat('#a3142f', { roughness: 1 }), { deco: true }); for (const s of [-1, 1]) box(s * 0.95 - 0.05, s * 0.95 + 0.05, -11, -0.6, 0.035, gold, { deco: true });
  const ch = new T.Group(); ch.position.set(0, H - 1.1, -6); G.add(ch); for (const [r, y, n] of [[1.1, 0, 14], [0.7, 0.28, 9]]) { const t = new T.Mesh(new T.TorusGeometry(r, 0.035, 8, 36).rotateX(Math.PI / 2), gold); t.position.y = y; ch.add(t); for (let k = 0; k < n; k++) { const q = new T.Mesh(new T.SphereGeometry(0.065, 8, 6), glow('#ffe7b8', 1.9)); q.position.set(Math.sin(k / n * 6.283) * r, y + 0.09, Math.cos(k / n * 6.283) * r); ch.add(q); } } box(-0.02, 0.02, -6.02, -5.98, 0.85, gold, { y: H - 0.85, deco: true });
  // Wohnbereich links: Sofas, riesiger Fernseher, Kamin
  box(-W + 0.9, -4, -7.4, -1.6, 0.025, mat('#d8cdb8', { roughness: 1 }), { deco: true }); sofa(-7.7, -6.4, 0, '#2f4f7a', 'Fernsehen'); sofa(-W + 0.95, -3.9, Math.PI / 2, '#2f4f7a'); table(-7.7, -4.1, 0.75, '#1d2026');
  const cv = document.createElement('canvas'); cv.width = 160; cv.height = 90; R.tv = { c: cv.getContext('2d'), t: new T.CanvasTexture(cv), on: true }; R.tv.t.colorSpace = T.SRGBColorSpace; box(-9.5, -5.9, -0.2, -0.1, 2.1, black, { y: 1.95, deco: true }); const tv = mesh(new T.PlaneGeometry(3.4, 1.92), new T.MeshBasicMaterial({ map: R.tv.t }), -7.7, 3, -0.22); tv.rotation.y = Math.PI;
  box(-9.2, -6.2, -0.6, -0.1, 1.5, mat('#8d8a86', { roughness: 0.95 })); box(-8.6, -6.8, -0.66, -0.58, 0.95, black, { y: 0.15, deco: true }); for (let k = 0; k < 6; k++) { const q = mesh(new T.ConeGeometry(0.13, 0.5 + (k % 3) * 0.14, 8), glow(k % 2 ? '#ff7a1a' : '#ffc23a', 1.7), -8.3 + k * 0.24, 0.5, -0.7); q.name = 'feuer'; } box(-9.3, -6.1, -0.68, -0.1, 0.12, weiss, { y: 1.5, deco: true });
  // Dein Neon GT auf der Drehscheibe
  mesh(new T.CylinderGeometry(3, 3.15, 0.16, 48), black, 7.4, 0.08, -5.4); const ring = mesh(new T.TorusGeometry(3.05, 0.045, 8, 64).rotateX(Math.PI / 2), glow('#27e7ff', 2), 7.4, 0.17, -5.4); ring.name = 'ring'; const spin = new T.Group(); spin.position.set(7.4, 0.17, -5.4); G.add(spin); R.spin.push(spin); R.car = () => { if (spin.children.length) return; const g = L.P.game, m = buildStreetCar('gt', gtLook(g.save, g.playerCarInfo().colors)); spin.add(m.root); }; R.solids.push({ x0: 4.7 + px, x1: 10.1 + px, z0: -7.9, z1: -2.9, low: true, h: 1.2 });
  act(4.1, -5.4, 1.4, 'Auto bewundern', () => L.say('WAS FÜR EIN AUTO!', 'Tunen und lackieren kannst du es in der Garage'));
  // Pokale an der rechten Wand
  box(W - 0.45, W, -11.6, -8.6, 2.4, wood); for (let k = 0; k < 9; k++) { const z = -11.2 + (k % 3) * 1.1, y = 0.75 + Math.floor(k / 3) * 0.72; if (k < 3) box(W - 0.62, W - 0.3, -11.6, -8.6, 0.04, gold, { y: y - 0.05, deco: true }); mesh(new T.CylinderGeometry(0.13, 0.05, 0.24, 14), k % 3 === 1 ? gold : mat('#cfd5de', { metalness: 0.9, roughness: 0.2 }), W - 0.55, y + 0.25, z); mesh(new T.CylinderGeometry(0.09, 0.11, 0.09, 14), black, W - 0.55, y + 0.05, z); }
  // Trennwände hinten: links Schlafzimmer, rechts Küche
  const wall = mat('#e9e1d3'); box(-W, -6, -12.2, -12, H, wall); box(-3.6, -3.4, -D, -12, H, wall); box(-4.2, -3.4, -12.2, -12, H, wall);
  box(-W + 0.4, -W + 3.2, -D + 0.6, -D + 3.4, 0.55, mat('#2c3c66', { roughness: 1 })); box(-W + 0.45, -W + 1.2, -D + 0.8, -D + 3.2, 0.18, white, { y: 0.55, deco: true }); box(-W + 0.05, -W + 0.4, -D + 0.3, -D + 3.7, 1.6, mat('#7a5a8a', { roughness: 1 }), { deco: true }); act(-W + 3.7, -D + 2, 1.3, 'Schlafen', () => L.sleep()); box(-6.8, -4, -D + 0.02, -D + 0.7, 2.6, white); for (const x of [-6, -5.4, -4.8]) box(x - 0.02, x + 0.02, -D + 0.7, -D + 0.74, 0.5, gold, { y: 1.1, deco: true }); act(-5.4, -D + 1.3, 1.2, 'Kleiderschrank: umziehen', () => L.outfit());
  box(4, W - 0.8, -D + 0.05, -D + 0.75, 0.95, white); box(3.95, W - 0.75, -D + 0.05, -D + 0.8, 0.06, granit, { y: 0.95, deco: true }); box(4, W - 0.8, -D + 0.05, -D + 0.45, 0.8, white, { y: 1.9, deco: true }); box(W - 0.8, W, -D + 0.05, -D + 0.95, 2.2, mat('#c9ced6', { metalness: 0.8, roughness: 0.25 })); act(W - 1.2, -D + 1.6, 1.2, 'Kühlschrank: etwas essen', () => L.eat('LECKER!', 'Satt und fit'));
  box(5, 9, -D + 2.6, -D + 3.6, 1, white); box(4.9, 9.1, -D + 2.5, -D + 3.7, 0.07, granit, { y: 1, deco: true }); for (const x of [5.8, 7, 8.2]) { mesh(new T.CylinderGeometry(0.22, 0.22, 0.08, 18), mat('#c22a4a'), x, 0.72, -D + 4.2); mesh(new T.CylinderGeometry(0.03, 0.05, 0.7, 8), gold, x, 0.35, -D + 4.2); mesh(new T.SphereGeometry(0.12, 12, 8), glow('#ffe0a0', 1.8), x, 2.5, -D + 3.1); box(x - 0.01, x + 0.01, -D + 3.09, -D + 3.11, H - 2.6, black, { y: 2.6, deco: true }); }
  for (let k = 0; k < 24; k++) box(4 + k * 0.33, 4.26 + k * 0.33, -0.16, -0.1, H, k % 2 ? wood : mat('#7d5030', { roughness: 0.6 }), { deco: true });
  const art = (x, y, z, w, h, ry, cs) => { const c = document.createElement('canvas'); c.width = 192; c.height = 128; const q = c.getContext('2d'); q.fillStyle = cs[0]; q.fillRect(0, 0, 192, 128); cs.slice(1).forEach((k, i) => { q.fillStyle = k; q.beginPath(); if (i % 2) q.arc(50 + i * 34, 64 + (i % 3 - 1) * 20, 34 - i * 4, 0, 7); else { q.moveTo(0, 128 - i * 18); q.lineTo(96, 40 + i * 20); q.lineTo(192, 110 - i * 14); q.lineTo(192, 128); q.lineTo(0, 128); } q.fill(); }); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.add(new T.Mesh(new T.BoxGeometry(w + 0.16, h + 0.16, 0.06), gold)); const p = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t, color: '#d8d8d8' })); p.position.z = 0.04; g.add(p); G.add(g); };
  art(-9.4, 2.7, -11.94, 2.6, 1.7, 0, ['#ff9a5b', '#c22a4a', '#ffe08a', '#5b2a78', '#ff5bd0']); art(-W + 0.06, 2.9, -8.3, 1.5, 1.9, Math.PI / 2, ['#10203f', '#27c7ff', '#ffffff', '#2f6db0', '#ff2e88']); art(-W + 0.06, 2.9, -12.95, 1, 1.4, Math.PI / 2, ['#f3efe8', '#2f8a4a', '#ffd23a', '#1d4a34']); art(-3.33, 2.8, -15.4, 2.4, 1.7, Math.PI / 2, ['#1b1630', '#ff2e88', '#27e7a0', '#7a3cff', '#ffd23a']); art(W - 0.06, 2.9, -13.6, 1.9, 1.3, -Math.PI / 2, ['#bfe4ff', '#2f6db0', '#ffffff', '#5fa044', '#c22a4a']);
  for (const s of [-1, 1]) box(s * (W - 0.1) - 0.04, s * (W - 0.1) + 0.04, -D + 0.1, -0.2, 0.05, glow('#ffb765', 1.6), { y: H - 0.14, deco: true }); box(-W + 0.1, W - 0.1, -D + 0.05, -D + 0.12, 0.05, glow('#ffb765', 1.6), { y: H - 0.14, deco: true });
  box(-W + 0.3, -W + 5, -D + 0.4, -D + 4.4, 0.025, mat('#8f7fb0', { roughness: 1 }), { deco: true }); for (const z of [-D + 0.35, -D + 3.95]) { box(-W + 0.1, -W + 0.6, z - 0.25, z + 0.25, 0.5, wood); mesh(new T.CylinderGeometry(0.12, 0.17, 0.24, 16), glow('#ffe0a0', 1.5), -W + 0.35, 0.72, z); }
  // Whirlpool hinten in der Mitte
  mesh(new T.CylinderGeometry(1.75, 1.85, 0.6, 36), weiss, 0.2, 0.3, -D + 2.6); mesh(new T.CylinderGeometry(1.5, 1.5, 0.05, 36), mat('#2cc0ea', { emissive: '#1487b4', emissiveIntensity: 0.8, roughness: 0.05 }), 0.2, 0.6, -D + 2.6); mesh(new T.TorusGeometry(1.62, 0.05, 8, 48).rotateX(Math.PI / 2), glow('#ff5bd0', 1.8), 0.2, 0.62, -D + 2.6); const wp = { x0: -1.4 + px, x1: 1.8 + px, z0: -D + 1, z1: -D + 4.2, low: true, h: 0.6 }; R.solids.push(wp); act(0.2, -D + 4.8, 1.3, 'In den Whirlpool', () => L.sit(0.2, -D + 2.1, 0, wp));
  plant(-W + 0.6, -0.8); plant(W - 0.6, -0.8); plant(3.2, -0.7); plant(-3.2, -0.7); plant(W - 0.7, -12.6);
  villaInnen(L, R, { G, W, D, H, px, act, chair });
  if (fo) {   // Boden je Bereich: Dielen im Wohn- und Schlafzimmer, Marmor in Halle und Autoraum, Fliesen in Küche und Bad (gleiche Höhe wie vorher)
    const fl = G.children.find((o) => o.geometry?.type === 'PlaneGeometry' && o.material.map), C = new T.Color(), teil = (x0, x1, z0, z1, foto, farbe) => { const g = new T.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2 + D / 2).toNonIndexed(), n = g.attributes.position.count, c = new Float32Array(n * 3); C.set(farbe); for (let i = 0; i < n; i++) C.toArray(c, i * 3); g.setAttribute('color', new T.BufferAttribute(c, 3)); return innenNr(g, foto); };
    fl.geometry.dispose(); fl.geometry = mergeGeometries([teil(-W, -3.2, -12.1, 0, 'parkett', '#a9794c'), teil(-W, -3.5, -D, -12.1, 'parkett', '#a9794c'), teil(-3.2, W, -12.1, 0, 'marmor', '#ece4d6'), teil(-3.5, W, -D, -12.1, 'fliesen', '#cfd3d2')]);
    const f = fl.material; f.map.dispose(); f.map = null; f.vertexColors = true; f.roughness = 0.3; innenStoff(f, null, { g: 0.6 }); box(-3.22, -3.18, -12, -0.1, 0.024, gold, { deco: true }); box(-3.4, W, -12.12, -12.08, 0.024, gold, { deco: true });
    einkleiden(G, VILLA_KARTE); for (const o of G.children) if (o.name === 'Einrichtung' && o.material.isMeshStandardMaterial && !(o.material.metalness > 0.4)) nachFarbe(o, VILLA_KARTE); innenFertig(G);
  }
}

// Heliplatz: freie Wiese gleich neben dem Grundstück
export function padSite(P, v) {
  const C = P.city, c = Math.cos(v.yaw), s = Math.sin(v.yaw), R = 7.5;
  for (let r = 18; r < 75; r += 1.5) for (let k = 0; k < 40; k++) {   // zuerst vor und neben der Villa suchen
    const a = v.yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.157, x = v.x + Math.sin(a) * r, z = v.z + Math.cos(a) * r, dx = x - v.x, dz = z - v.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
    if (Math.hypot(Math.max(Math.abs(lx) - 13, 0), Math.max(Math.abs(lz + 2.5) - 11.5, 0)) < R) continue;
    let ok = true; for (let b = 0; b < 6.28 && ok; b += 0.26) for (const q of [0, 2, 4, 6, R]) { const X = x + Math.sin(b) * q, Z = z + Math.cos(b) * q; if (!(C.bauFrei ? C.bauFrei(X, Z, 0.8) : C.isFree(X, Z, 0.8)) || C.waterAt(X, Z) || C.sample(C.roadF, X, Z) > -0.6) { ok = false; break; } }
    if (ok) return { x, z, r };
  }
  return null;
}
export function buildPad() {
  const G = new T.Group(), cv = document.createElement('canvas'); cv.width = cv.height = 512; const q = cv.getContext('2d'); q.fillStyle = '#3b3f47'; q.fillRect(0, 0, 512, 512); for (let k = 0; k < 2600; k++) { q.fillStyle = `rgba(${k % 2 ? 0 : 255},${k % 2 ? 0 : 255},${k % 2 ? 0 : 255},.045)`; q.fillRect(Math.random() * 512, Math.random() * 512, 4, 4); }
  q.lineWidth = 16; q.strokeStyle = '#ffd23a'; q.beginPath(); q.arc(256, 256, 226, 0, 7); q.stroke(); q.lineWidth = 9; q.strokeStyle = '#f4f6fa'; q.beginPath(); q.arc(256, 256, 176, 0, 7); q.stroke(); q.fillStyle = '#f4f6fa'; q.fillRect(172, 146, 40, 220); q.fillRect(300, 146, 40, 220); q.fillRect(172, 236, 168, 40);
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; const top = new T.Mesh(new T.CircleGeometry(7, 56).rotateX(-Math.PI / 2), innenStoff(new T.MeshStandardMaterial({ map: t, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -4 }), 'betonboden')); top.position.y = 0.07; top.receiveShadow = true; G.add(top);
  const rim = new T.Mesh(new T.CylinderGeometry(7.05, 7.3, 0.08, 56, 1, true), innenStoff(new T.MeshStandardMaterial({ color: '#8f949c', roughness: 0.9 }), 'beton')); rim.position.y = 0.03; G.add(rim);
  const n = 16, l = new T.InstancedMesh(new T.SphereGeometry(0.13, 10, 8), new T.MeshBasicMaterial({ color: new T.Color(0.5, 2.6, 1.1), toneMapped: false }), n), M = new T.Matrix4(); for (let k = 0; k < n; k++) l.setMatrixAt(k, M.makeTranslation(Math.sin(k / n * 6.283) * 6.85, 0.14, Math.cos(k / n * 6.283) * 6.85)); G.add(l);
  innenFertig(G); return G;
}
