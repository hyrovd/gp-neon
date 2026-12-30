import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fotoStoff } from '../utils/foto.js?v=20261231001257';
import { belebt, neuUhr } from '../world/Leute.js?v=20261231001257';
import { Car } from '../car/Car.js?v=20261231001257';
import { TEAMS } from '../config.js?v=20261231001257';

// Apex Arena: F1-Stadion mitten in Apex City. Tribünen rundherum, eine kurze Rennstrecke und die Boxengarage im Innenfeld.
// Das Rennen läuft direkt in der Stadt, ohne Ladebild. Örtlich: x nach Osten, z nach Süden, Mitte = (0, 0).
const T = THREE;
export const ST = { x: -148, z: 266, hx: 132, hz: 50, tief: 12, tor: 8 };
export const RAUM = { x0: ST.x - ST.hx - 3, x1: ST.x + ST.hx + 3, z0: ST.z - ST.hz - 6, z1: ST.z + ST.hz + 4 };
const BREIT = 11, RUNDEN = 3, START = 0.02;
const PUNKTE = [[-80, 30.5], [-40, 30.5], [0, 30.5], [45, 30.5], [80, 29], [102, 18], [110, 0], [103, -17], [86, -25], [69, -21], [57, -12], [44, -15], [30, -26], [10, -30.5], [-30, -30.5], [-62, -30], [-86, -27], [-104, -16], [-110, 1], [-101, 19]];

// Mittellinie: n gleich weit entfernte Punkte mit Richtung und Krümmung
export const BAHN = (() => {
  const c = new T.CatmullRomCurve3(PUNKTE.map(([x, z]) => new T.Vector3(x, 0, z)), true, 'catmullrom', 0.5); c.arcLengthDivisions = 1200; const len = c.getLength(), n = Math.round(len / 2), P = c.getSpacedPoints(n).slice(0, n).map((p) => ({ x: p.x, z: p.z }));
  P.forEach((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; p.dx = (b.x - a.x) / l; p.dz = (b.z - a.z) / l; p.yaw = Math.atan2(p.dx, p.dz); });
  P.forEach((p, i) => { const a = P[(i + n - 2) % n], b = P[(i + 2) % n]; p.k = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)) / (4 * len / n); });
  return { P, n, len, d: len / n };
})();

// ------------------------------------------------------------ Stadtplan: Platz räumen und feste Teile eintragen
export function stadionPlan(L, grid, roof, cells, solid) {
  const drin = (x, z, r = 0) => x > RAUM.x0 - r && x < RAUM.x1 + r && z > RAUM.z0 - r && z < RAUM.z1 + r, W = 2 * (ST.hx + 3), D = RAUM.z1 - RAUM.z0;
  for (const [x, z, w, d] of L.towers) if (drin(x, z, 0) || Math.abs(x - ST.x) < W / 2 + w / 2 && Math.abs(z - (RAUM.z0 + RAUM.z1) / 2) < D / 2 + d / 2) { cells(x, z, w + 1, d + 1, 0, (o) => { grid[o] = 0; roof[o] = 0; }); L.weg = (L.weg || new Set()).add(`${x},${z}`); }
  L.towers = L.towers.filter(([x, z]) => !L.weg?.has(`${x},${z}`)); L.tops = L.tops.filter(([x, z]) => !L.weg?.has(`${x},${z}`));
  for (const [k, l] of Object.entries(L)) if (Array.isArray(l) && !['towers', 'tops', 'pads'].includes(k)) L[k] = l.filter((o) => { const x = Array.isArray(o) ? o[0] : o?.x, z = Array.isArray(o) ? o[k === 'boxes' ? 2 : 1] : o?.z; return typeof x !== 'number' || typeof z !== 'number' || !drin(x, z); });
  cells(ST.x, (RAUM.z0 + RAUM.z1) / 2, W, D, 0, (o) => { grid[o] = 0; roof[o] = 0; });
  const { x, z, hx, hz, tief: t, tor } = ST, h = 11.5;
  solid(x, z + hz - t / 2, hx * 2, t, 0, h); for (const s of [-1, 1]) { solid(x + s * (tor + hx) / 2, z - hz + t / 2, hx - tor, t, 0, h); solid(x + s * (hx - t / 2), z, t, hz * 2, 0, h); }
}

// ------------------------------------------------------------ Bau
const FARBEN = ['#d8263b', '#f4f6fa', '#1f4fbf', '#ffb81c'];
function tafel(text, bg, fg, w, h) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.max(32, Math.round(1024 * h / w)); const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 1024, c.height); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `italic 900 ${Math.round(c.height * 0.72)}px system-ui`; x.fillText(text, 512, c.height * 0.54, 990);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function stadionBauen(city) {
  const G = new T.Group(), q = city.quality, low = q === 'low', hi = q === 'high' || q === 'ultra', { hx, hz, tief, tor } = ST; G.name = 'Stadion'; G.position.set(ST.x, 0, ST.z);
  const teile = { bau: [], weg: [], licht: [] }, F = new T.Color();
  const put = (k, g, col) => { g = g.index ? g.toNonIndexed() : g; for (const a of Object.keys(g.attributes)) if (!['position', 'normal'].includes(a)) g.deleteAttribute(a); const n = g.attributes.position.count, c = new Float32Array(n * 3); F.set(col); for (let i = 0; i < n; i++) c.set([F.r, F.g, F.b], i * 3); g.setAttribute('color', new T.BufferAttribute(c, 3)); teile[k].push(g); };
  const box = (k, x0, x1, y0, y1, z0, z1, col) => put(k, new T.BoxGeometry(Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0)).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), col);
  // Tribünen: jede Seite in eigenen Koordinaten (u entlang, v von innen nach außen)
  const sitze = [], leute = [], R = (() => { let s = 77; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const tribuene = (u0, u1, lage, dach, haupt) => {
    const B = (a, b, y0, y1, v0, v1, col, k = 'bau') => { const [p, r] = [lage(a, v0), lage(b, v1)]; box(k, p[0], r[0], y0, y1, p[1], r[1], col); };
    B(u0, u1, 0, 1.15, 0, 0.35, '#e9ecf2'); B(u0, u1, 1.15, 1.22, -0.02, 0.4, '#d8263b'); B(u0, u1, 0, 1.0, 0.35, 1.6, '#8d929b');
    const N = 10; for (let k = 0; k < N; k++) B(u0, u1, 0.6 + k * 0.5, 1.2 + k * 0.55, 1.6 + k * 0.92, 2.6 + k * 0.92, '#a4a9b2');
    B(u0, u1, 0, dach ? 11 : 8.2, tief - 0.5, tief, '#c9ced7'); B(u0, u1, 7.4, 8.1, tief - 0.02, tief + 0.12, haupt ? '#d8263b' : '#1f4fbf');
    const lang = u1 - u0; for (let u = u0 + 1.5; u < u1; u += 6) { B(u, u + 0.5, 0, dach ? 12 : 8.6, tief - 0.1, tief + 0.6, '#5a6270'); if (dach) { B(u, u + 0.3, 11.2, 11.6, 2.2, tief, '#5a6270'); } }
    // Fassade: Glasband, bunte Felder zwischen den Stützen, Eingänge
    for (let u = u0 + 1.5, i = 0; u + 6 < u1; u += 6, i++) {
      B(u + 0.9, u + 5.6, 4.1, 7.1, tief - 0.02, tief + 0.1, i % 4 === 3 ? '#d8263b' : i % 4 === 1 ? '#f4f6fa' : '#24405c'); if (i % 4 !== 3 && i % 4 !== 1) for (let q = 1; q < 4; q++) B(u + 0.9 + q * 1.17, u + 0.98 + q * 1.17, 4.1, 7.1, tief, tief + 0.16, '#c9ced7');
      if (i % 3 === 1) { B(u + 1.6, u + 4.9, 0, 3, tief - 0.02, tief + 0.08, '#171b24'); B(u + 1.3, u + 5.2, 3, 3.35, tief - 0.1, tief + 1.5, '#d8263b'); } else B(u + 0.9, u + 5.6, 0.9, 3, tief - 0.02, tief + 0.07, '#8f97a4');
      if (dach && i % 2) { B(u + 3.2, u + 3.32, 11.8, 16.4, tief - 0.2, tief - 0.08, '#d5dae2'); B(u + 3.32, u + 5.4, 15, 16.3, tief - 0.17, tief - 0.11, FARBEN[i % 4]); }
    }
    if (dach) { B(u0, u1, 11.6, 11.85, 2, tief + 0.7, '#eef1f6'); B(u0, u1, 11.35, 11.85, 1.8, 2.05, '#d8263b'); for (let u = u0 + 4; u < u1 - 3; u += 8) B(u, u + 3, 11.5, 11.58, 3, 3.5, '#fff', 'licht'); }
    for (let a = u0 + 10; a < u1 - 5; a += 22) for (let k = 0; k < N; k++) B(a, a + 1.4, 1.2 + k * 0.55, 1.225 + k * 0.55, 1.6 + k * 0.92, 2.5 + k * 0.92, '#e6c94a');   // Treppen
    const [n0x, n0z] = lage(0, 0), [n1x, n1z] = lage(0, 1), yaw = Math.atan2(n0x - n1x, n0z - n1z), dicht = low ? 1.7 : 0.62;
    for (let k = 0; k < N; k++) for (let u = u0 + 0.5; u < u1 - 0.4; u += dicht) {
      if ((u - u0 - 10) % 22 < 1.6 && u > u0 + 10) continue; const [x, z] = lage(u, 1.95 + k * 0.92), y = 1.2 + k * 0.55, block = Math.floor((u - u0) / 22 + (haupt ? 0 : 1)); sitze.push([x, y, z, yaw, FARBEN[(block + (k > 6 ? 1 : 0)) % 4]]);
      if (R() < (haupt ? 0.82 : 0.6)) leute.push([x, y, z, yaw, k, u]);
    } void lang;
  };
  const sued = (u, v) => [u, hz - tief + v], nord = (u, v) => [u, -(hz - tief) - v], ost = (u, v) => [hx - tief + v, u], west = (u, v) => [-(hx - tief) - v, u], X = hx - tief, Z = hz - tief;
  tribuene(-X, X, sued, true, true); tribuene(-X, -tor, nord, true); tribuene(tor, X, nord, true); tribuene(-Z, Z, ost, false); tribuene(-Z, Z, west, false);
  // Ecken: Treppenhäuser, darauf die Flutlichtmasten
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    box('bau', a * X, a * hx, 0, 12.6, b * Z, b * hz, '#d5dae2'); box('bau', a * (X - 0.05), a * (hx + 0.1), 9, 10, b * (Z - 0.05), b * (hz + 0.1), '#d8263b'); box('bau', a * (X + 5.6), a * (X + 6.4), 12.6, 31, b * (Z + 5.6), b * (Z + 6.4), '#6b7380');
    const g = new T.BoxGeometry(8, 4.6, 0.4).rotateX(b > 0 ? 0.35 : -0.35).rotateY(0); const w = a > 0 ? -1 : 1; g.rotateY(-w * b * 0.5).translate(a * (X + 6), 31.5, b * (Z + 5.4)); put('bau', g, '#3b424e');
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const l = new T.BoxGeometry(1.5, 1.5, 0.1).translate(-2.85 + i * 1.9, -1 + j * 2, -b * 0.26).rotateX(b > 0 ? 0.35 : -0.35).rotateY(-w * b * 0.5).translate(a * (X + 6), 31.5, b * (Z + 5.4)); put('licht', l, '#ffffff'); }
  }
  // Tor im Norden: Bogen mit Schrift, Zufahrt von der Straße
  for (const s of [-1, 1]) { box('bau', s * tor, s * (tor + 1.6), 0, 13.6, -hz - 0.8, -Z, '#2a2f3b'); box('bau', s * (tor + 1.62), s * (tor - 0.02), 1, 1.6, -hz - 0.85, -Z, '#d8263b'); }
  box('bau', -tor - 1.6, tor + 1.6, 8.6, 13.6, -hz - 0.8, -Z, '#2a2f3b');
  box('weg', -tor, tor, 0, 0.05, -62, -Z + 2, '#4a4d54'); box('weg', -5, 5, 0, 0.045, -Z + 2, -3.5, '#4a4d54');
  // Fahrbahn: Asphalt, weiße Ränder, rot-weiße Randsteine in Kurven, Startlinie
  const { P, n } = BAHN, band = (a, b, y, von = 0, bis = n, col) => { const v = [], c = []; for (let i = von; i < bis; i++) { const p = P[i % n], r = P[(i + 1) % n], e = (o, l) => [o.x - o.dz * l, y, o.z + o.dx * l]; const A = e(p, a), B = e(p, b), C = e(r, a), D = e(r, b); v.push(...A, ...B, ...C, ...B, ...D, ...C); F.set(typeof col === 'function' ? col(i) : col); for (let k = 0; k < 6; k++) c.push(F.r, F.g, F.b); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { for (let i = 0; i < v.length; i += 9) for (let k = 0; k < 3; k++) { const t = v[i + 3 + k]; v[i + 3 + k] = v[i + 6 + k]; v[i + 6 + k] = t; } g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); } g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); teile.weg.push(g); };
  const h = BREIT / 2; band(-h - 3.2, h + 3.2, 0.035, 0, n, '#8f8a80'); band(-h, h, 0.07, 0, n, '#3c3e43'); band(-h, -h + 0.18, 0.085, 0, n, '#f4f6fa'); band(h - 0.18, h, 0.085, 0, n, '#f4f6fa');
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) if (Math.abs(P[i].k) > 0.012) band(s > 0 ? h : -h - 1, s > 0 ? h + 1 : -h, 0.1, i, i + 1, i % 2 ? '#d8263b' : '#f4f6fa');
  const s0 = P[Math.round(START * n)]; for (let a = 0; a < 11; a++) for (let b = 0; b < 3; b++) box('weg', s0.x + b * 0.7, s0.x + b * 0.7 + 0.7, 0.07, 0.092, s0.z - h + a, s0.z - h + a + 1, (a + b) % 2 ? '#101217' : '#f4f6fa');
  for (let k = 0; k < 6; k++) { const o = P[(Math.round(START * n) + n - 4 - k * 4) % n], s = k % 2 ? 1 : -1; box('weg', o.x + 2.6, o.x + 2.75, 0.07, 0.09, o.z + s * 2.6 - 1.3, o.z + s * 2.6 + 1.3, '#f4f6fa'); }
  for (const s of [-1, 1]) box('bau', s0.x + 0.6, s0.x + 1.2, 0, 7.4, s0.z + s * 7.2 - 0.3, s0.z + s * 7.2 + 0.3, '#2a2f3b'); box('bau', s0.x + 0.5, s0.x + 1.3, 6.2, 7.6, s0.z - 7.2, s0.z + 7.2, '#2a2f3b');
  // Reifenstapel in den Kurven
  if (!low) for (let i = 0; i < n; i += 1) { const p = P[i]; if (Math.abs(p.k) < 0.026 || Math.abs(p.x) < 70) continue; const s = p.k > 0 ? 1 : -1, x = p.x - p.dz * -s * (h + 4.1), z = p.z + p.dx * -s * (h + 4.1); if (Math.abs(x) > X - 0.6 || Math.abs(z) > Z - 0.6) continue; put('bau', new T.CylinderGeometry(0.55, 0.55, 1.1, 9).translate(x, 0.55, z), i % 3 ? '#1a1b1f' : '#d8263b'); }
  const bau = new T.Mesh(mergeGeometries(teile.bau), fotoStoff(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }), 'stadt', 'putz', { m: 3.5, r: 0.4, k: 0.55 })), weg = new T.Mesh(mergeGeometries(teile.weg), fotoStoff(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 }), 'stadt', 'asphalt', { m: 3, r: 0.7 })), licht = new T.Mesh(mergeGeometries(teile.licht), new T.MeshBasicMaterial({ color: new T.Color(2.4, 2.4, 2.2), toneMapped: false }));
  bau.castShadow = bau.receiveShadow = weg.receiveShadow = true; G.add(bau, weg, licht);
  // Sitze
  const M = new T.Matrix4(), Q = new T.Quaternion(), UP = new T.Vector3(0, 1, 0), S = new T.Vector3(1, 1, 1), V = new T.Vector3(), sg = mergeGeometries([new T.BoxGeometry(0.46, 0.08, 0.4).translate(0, 0.4, 0), new T.BoxGeometry(0.46, 0.42, 0.06).translate(0, 0.62, -0.2)]), bloecke = [], feld = (geo, mat, l) => {   // in Blöcke von 44 m geteilt: nur was im Bild ist, wird gezeichnet. Weiter weg reicht die einfache Form (geo[1])
      const K = new Map(); l.forEach((o) => { const e = o.m.elements, k = `${Math.floor(e[12] / 44)},${Math.sign(e[14])}`; if (!K.has(k)) K.set(k, []); K.get(k).push(o); });
      for (const q of K.values()) { const nahM = new T.InstancedMesh(geo[0], mat, q.length); q.forEach((o, i) => { nahM.setMatrixAt(i, o.m); nahM.setColorAt(i, o.c); }); nahM.computeBoundingSphere(); let fernM = null; if (geo[1]) { fernM = new T.InstancedMesh(geo[1], mat, q.length); fernM.instanceMatrix = nahM.instanceMatrix; fernM.instanceColor = nahM.instanceColor; fernM.boundingSphere = nahM.boundingSphere; G.add(fernM); } G.add(nahM); bloecke.push({ nahM, fernM, m: nahM.boundingSphere.center, r: nahM.boundingSphere.radius }); }
    };
  const breit = low ? 2.6 : 1; feld([sg], new T.MeshStandardMaterial({ roughness: 0.6 }), sitze.map(([x, y, z, yaw, c]) => ({ m: M.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, yaw), S.set(breit, 1, 1)).clone(), c: F.set(c).clone() })));
  // Zuschauer: weit weg einfache Figuren, auf Hoch und Ultra in den vorderen Reihen der Haupttribüne echte Menschen
  const uhr = neuUhr(), SHIRT = ['#e8eaee', '#d8263b', '#1f4fbf', '#ffb81c', '#23262e', '#2f8f5b', '#e87722', '#8fc3ea', '#7a3fb0'], pick = (a) => a[Math.floor(R() * a.length)], echt = hi ? leute.filter(([, , z, , k, u]) => z > 0 && k < 5 && Math.abs(u) < 62 && R() < 0.75) : [], E = new Set(echt), einfach = leute.filter((l) => !E.has(l));
  const teil = (g, c) => { g = g.toNonIndexed(); g.deleteAttribute('uv'); const a = new Float32Array(g.attributes.position.count * 3); F.set(c); for (let i = 0; i < a.length; i += 3) a.set([F.r, F.g, F.b], i); g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; };
  const pg = mergeGeometries([teil(new T.CapsuleGeometry(0.19, 0.36, 2, 6).scale(1.15, 1, 0.8).translate(0, 0.82, 0), '#ffffff'), teil(new T.BoxGeometry(0.34, 0.16, 0.5).translate(0, 0.52, 0.2), '#262a35'), teil(new T.IcosahedronGeometry(0.13, 1).translate(0, 1.33, 0.02), '#d9a27c'), teil(new T.SphereGeometry(0.14, 7, 4, 0, 6.3, 0, 1.5).translate(0, 1.36, -0.01), '#2a1d14')]);
  const pf = mergeGeometries([teil(new T.BoxGeometry(0.42, 0.7, 0.28).translate(0, 0.82, 0), '#ffffff'), teil(new T.BoxGeometry(0.34, 0.16, 0.5).translate(0, 0.52, 0.2), '#262a35'), teil(new T.BoxGeometry(0.21, 0.2, 0.22).translate(0, 1.3, 0.02), '#d9a27c'), teil(new T.BoxGeometry(0.25, 0.11, 0.26).translate(0, 1.44, -0.01), '#2a1d14')]);
  const pm = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), jubel = { value: 0 }; pm.onBeforeCompile = (s) => { s.uniforms.uT = uhr.uTime; s.uniforms.uJ = jubel; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT, uJ;').replace('#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\nif (min(color.r, min(color.g, color.b)) > 0.99) vColor = instanceColor;\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float a = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3; transformed.y += max(0.0, sin(uT * 7.0 + a)) * 0.22 * uJ * step(0.4, fract(a * 3.7)); transformed.x += sin(uT * 1.3 + a) * 0.03 * position.y; }'); }; pm.customProgramCacheKey = () => 'stadionLeute';
  feld([pg, pf], pm, einfach.map(([x, y, z, yaw]) => ({ m: M.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, yaw + (R() - 0.5) * 0.5), S.setScalar(0.94 + R() * 0.14)).clone(), c: F.set(pick(SHIRT)).clone() })));
  const nah = echt.length ? belebt(echt.map(([x, y, z, yaw]) => ({ x, y, z: z - 0.1, yaw, shirt: pick(SHIRT), hose: pick(['#23262e', '#33476b', '#5a5346']), kappe: pick(SHIRT), art: Math.floor(R() * 3), tun: pick([0, 0, 1, 2, 2, 3, 4]), kraft: 0.4 + R() * 0.6, kurz: R() < 0.3 })), uhr, R) : null; if (nah) G.add(nah);
  // Werbung, Anzeigetafel, Schrift am Tor
  const W = [['VOLT', '#0b0e18', '#ffd23a'], ['APEX RACING', '#d8263b', '#ffffff'], ['NITRO COLA', '#1f4fbf', '#ffffff'], ['CAFÉ LUNA', '#f4f6fa', '#7a3b1c'], ['APEX BANK', '#10382a', '#ffe08a']].map(([t, a, b]) => new T.MeshStandardMaterial({ map: tafel(t, a, b, 9, 0.9), roughness: 0.6 })), pl = W.map(() => []);
  const wer = (x, z, yaw, k) => pl[k % W.length].push(new T.PlaneGeometry(9, 0.9).rotateY(yaw).translate(x, 0.6, z)); let k = 0;
  for (let u = -X + 6; u < X - 4; u += 10) { wer(u, Z - 0.03, Math.PI, k++); if (Math.abs(u) > tor + 5) wer(u, -Z + 0.03, 0, k++); } for (let u = -Z + 6; u < Z - 4; u += 10) { wer(X - 0.03, u, -Math.PI / 2, k++); wer(-X + 0.03, u, Math.PI / 2, k++); } W.forEach((m, i) => G.add(new T.Mesh(mergeGeometries(pl[i]), m)));
  const schrift = (t, bg, fg, w, hh, x, y, z, yaw) => { const m = new T.Mesh(new T.PlaneGeometry(w, hh), new T.MeshBasicMaterial({ map: tafel(t, bg, fg, w, hh), toneMapped: false })); m.position.set(x, y, z); m.rotation.y = yaw; G.add(m); return m; };
  schrift('APEX ARENA', '#2a2f3b', '#ffffff', 16.5, 3.2, 0, 11, -hz - 0.84, Math.PI); schrift('APEX ARENA', '#2a2f3b', '#ffffff', 16.5, 3.2, 0, 11, -Z + 0.04, 0); schrift('START · ZIEL', '#2a2f3b', '#ffffff', 13, 1.2, s0.x + 0.46, 6.9, s0.z, -Math.PI / 2); schrift('START · ZIEL', '#2a2f3b', '#ffffff', 13, 1.2, s0.x + 1.34, 6.9, s0.z, Math.PI / 2); for (const u of [-72, 72]) schrift('APEX ARENA', '#d8263b', '#ffffff', 34, 3.6, u, 5, hz + 0.75, 0);
  // Bildschirm über der Osttribüne
  const tv = document.createElement('canvas'); tv.width = 768; tv.height = 320; const tt = new T.CanvasTexture(tv); tt.colorSpace = T.SRGBColorSpace; box; const rahmen = new T.Mesh(new T.BoxGeometry(0.8, 9.2, 21), new T.MeshStandardMaterial({ color: '#171a22', roughness: 0.5 })); rahmen.position.set(hx - 4, 14.4, 0); const bild = new T.Mesh(new T.PlaneGeometry(20.2, 8.4), new T.MeshBasicMaterial({ map: tt, toneMapped: false })); bild.position.set(hx - 4.42, 14.4, 0); bild.rotation.y = -Math.PI / 2; G.add(rahmen, bild);
  { // Masten und Streben: tragen den Bildschirm bis hinunter zum Boden
    const l = [], st = (x0, y0, z0, x1, y1, z1, r) => { const v = new T.Vector3(x1 - x0, y1 - y0, z1 - z0), n = v.length(); l.push(new T.CylinderGeometry(r, r, n, 12).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize())).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); }, xm = hx - 3.2;
    for (const q of [-1, 1]) { st(xm, 0, q * 7, xm, 18.6, q * 7, 0.32); st(xm, 9.2, q * 7, xm, 12.6, q * 3.6, 0.14); for (const y of [11.4, 17.4]) st(xm, y, q * 7, hx - 3.7, y, q * 7, 0.2); } st(xm, 9.2, -7, xm, 9.2, 7, 0.2);
    const m = new T.Mesh(mergeGeometries(l), new T.MeshStandardMaterial({ color: '#3a404c', roughness: 0.45, metalness: 0.7 })); m.castShadow = true; G.add(m);
  }
  const zeig = (a, b, c) => { const x = tv.getContext('2d'); x.fillStyle = '#0b0e18'; x.fillRect(0, 0, 768, 320); x.fillStyle = '#d8263b'; x.fillRect(0, 0, 768, 70); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = 'italic 900 46px system-ui'; x.fillText(a, 384, 38, 740); x.font = '900 104px system-ui'; x.fillText(b, 384, 166, 740); x.fillStyle = '#ffd23a'; x.font = '800 44px system-ui'; x.fillText(c, 384, 270, 740); tt.needsUpdate = true; }; zeig('APEX ARENA', 'F1 LIVE', '3 RUNDEN · 6 AUTOS');
  city.group.add(G);
  city.stadion = { G, zeig, uhr, jubel, update(dt, time, cam) { const d = cam ? Math.max(0, Math.abs(cam.x - ST.x) - hx, Math.abs(cam.z - ST.z) - hz) : 0; uhr.uTime.value = time % 1000; uhr.uCheer.value = jubel.value = Math.max(0.12, jubel.value - dt * 0.12); G.visible = d < 1500; const da = d < (low ? 140 : 320) && (d < 50 || !cam || cam.y > 10);   /* von draußen verdeckt die Außenwand die Ränge */ for (const b of bloecke) { const n = da && (!b.fernM || !cam || Math.hypot(cam.x - ST.x - b.m.x, cam.z - ST.z - b.m.z) - b.r < (city.mobil ? 6 : 24)); b.nahM.visible = n; if (b.fernM) b.fernM.visible = da && !n; } if (nah) nah.visible = d < 60; } };
}

// ------------------------------------------------------------ Rennen
const mmss = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const CO = [30, 20, 14, 8, 6, 5];
const TEMPO = (() => { const { P, n, d } = BAHN, v = P.map((p) => Math.min(58, Math.sqrt(19 / Math.max(0.004, Math.abs(p.k))))); for (let r = 0; r < 2; r++) { for (let i = n - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[(i + 1) % n] ** 2 + 2 * 17 * d)); for (let i = 0; i < n; i++) v[(i + 1) % n] = Math.min(v[(i + 1) % n], Math.sqrt(v[i] ** 2 + 2 * 11 * d)); } return v; })();
const stelle = (s, lat) => { const { P, n } = BAHN, f = ((s % n) + n) % n, i = Math.floor(f), u = f - i, a = P[i], b = P[(i + 1) % n], w = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)); return { x: ST.x + a.x + (b.x - a.x) * u - a.dz * lat, z: ST.z + a.z + (b.z - a.z) * u + a.dx * lat, yaw: a.yaw + w * u }; };

export class StadionRennen {
  constructor(welt) {
    this.W = welt; this.P = welt.P; this.g = welt.g; this.an = false;
    const e = this.el = document.createElement('div'); e.className = 'sta'; e.innerHTML = '<b></b><span></span><small></small>'; this.P.el.appendChild(e);
  }
  #auto() {
    if (this.car) return this.car; const g = this.g, i = g.playerCarInfo(), c = this.car = new Car({ livery: i.colors, teamId: 'police', name: 'F1', track: g.track, controller: null, model: { number: i.number || 1, text: '' } });
    Object.assign(c, { niceName: 'F1-Auto', frozen: true, sleep: true, nitroMode: true, ers: 1, noFarLod: true }); c.physics.handbrakeOK = true; c.physics.driftMin = 14; c.proj = g.track.project(); c.object.visible = false; g.scene.add(c.object); return c;
  }
  #bots() {
    if (this.bots) return; this.bots = Object.values(TEAMS).filter((t) => t.colors?.primary !== this.g.playerCarInfo().colors?.primary).slice(0, 5).map((t, k) => { const G = new T.Group(); G.add(this.g.showroom.teamAuto(t.colors)); G.traverse((o) => { if (o.isMesh) o.castShadow = true; }); G.visible = false; this.P.life.group.add(G); return { G, name: t.short || t.name, k: 0.75 + k * 0.034, s: 0, lat: 0, v: 0 }; });
  }
  start() {
    const P = this.P, C = P.crew, L = P.life; if (this.an || L.fading) return;
    L.fade(() => {
      const car = this.#auto(), n = BAHN.n, s0 = Math.round(START * n); this.alt = C.car; this.allein = !!P.duo; if (!this.allein) this.#bots();
      this.an = true; this.t = -3.6; this.runde = 0; this.zeit = 0; this.best = 0; this.aus = 0; this.fertig = 0; this.stand = -1; this.licht = 9;
      const platz = (k) => stelle(s0 - 4 - k * 4, k % 2 ? 2.6 : -2.6), q = platz(this.allein ? 0 : 5); car.physics.reset(new T.Vector3(q.x, 0, q.z), q.yaw); car.ers = 1; C.enterCar(car); car.frozen = true; this.i = ((s0 - 4 - (this.allein ? 0 : 5) * 4) % n + n) % n; this.weit = -4 - (this.allein ? 0 : 5) * 4; car.syncVisual(0); C.camFirst = true; this.g.chase.snap = true;
      (this.allein ? [] : this.bots).forEach((b, k) => { b.s = s0 - 4 - (4 - k) * 4; b.weit = -4 - (4 - k) * 4; b.lat = b.ziel = (4 - k) % 2 ? 2.6 : -2.6; b.v = 0; b.da = 0; b.G.visible = true; this.#setz(b); });
      P.el.classList.add('sta-an'); this.el.classList.add('an'); P.duo?.send?.('f1', 1);
    });
  }
  #setz(b) { const q = stelle(b.s, b.lat); b.G.position.set(q.x, 0.07, q.z); b.G.rotation.y = q.yaw + (b.dreh || 0); b.x = q.x; b.z = q.z; b.yaw = q.yaw; }
  // Taste F im Rennen
  action() { return Math.abs(this.car.physics.speed) < 6 ? { text: this.fertig ? 'Zurück in die Box' : 'Rennen abbrechen', go: () => this.ende() } : { text: '', go() {} }; }

  update(dt) {
    if (!this.an) return; const P = this.P, C = P.crew, car = this.car, ph = car.physics, { P: B, n, d } = BAHN;
    if (C.mode !== 'car' || C.car !== car) { if (!P.life.fading) this.ende(true); return; }
    this.t += dt; const los = this.t >= 0;
    if (!los) { const k = Math.ceil(-this.t); car.frozen = true; if (k !== this.licht && k <= 3) { this.licht = k; P.banner(String(k), '', 0.8); this.g.audio.coin?.(); } } else if (car.frozen) { car.frozen = false; P.banner('LOS!', '', 1); this.g.audio.go?.(); this.jubel(1); }
    // Wo bin ich auf der Strecke? Nur in der Nähe weitersuchen, dann zählt Abkürzen nicht
    const x = ph.position.x - ST.x, z = ph.position.z - ST.z; let best = 1e9, bi = this.i; for (let k = -10; k <= 14; k++) { const i = (this.i + k + n) % n, q = Math.hypot(B[i].x - x, B[i].z - z); if (q < best) { best = q; bi = i; } }
    if (best < 15) { let dl = bi - this.i; if (dl > n / 2) dl -= n; if (dl < -n / 2) dl += n; this.i = bi; this.weit += dl; this.aus = 0; } else if (los) { this.aus += dt; if (this.aus > 2.5) this.zurueck(); }
    if (best > BREIT / 2 + 1.2 && Math.abs(ph.speed) > 17) { const f = Math.exp(-1.5 * dt); ph.velocity.multiplyScalar(f); ph.speed *= f; }   // neben der Strecke bremst der Kies
    if (los && !this.fertig) { this.zeit += dt; const r = Math.floor(this.weit / n); if (r > this.runde) { this.runde = r; const t = this.zeit - (this.anfang || 0); this.anfang = this.zeit; if (!this.best || t < this.best) this.best = t; if (r >= RUNDEN) this.#ziel(); else { P.banner(r === RUNDEN - 1 ? 'LETZTE RUNDE' : `RUNDE ${r + 1}`, mmss(t), 1.6); this.jubel(0.8); } } }
    if (!this.allein) this.#fahren(dt, los, ph);
    this.platz = 1 + (this.allein ? 0 : this.bots.filter((b) => (b.da || 1e9) < (this.fertig || 1e9) && b.da || !this.fertig && b.weit > this.weit).length);
    const z1 = this.allein ? `Runde ${Math.min(RUNDEN, this.runde + 1)}/${RUNDEN}` : `Platz ${this.endPlatz || this.platz}/6`, z2 = this.allein ? '' : `Runde ${Math.min(RUNDEN, this.runde + 1)}/${RUNDEN}`, [a, b, c] = this.el.children; if (a.textContent !== z1) a.textContent = z1; if (b.textContent !== z2) b.textContent = z2; c.textContent = mmss(this.zeit);
    if (this.fertig && this.t - this.fertigT > 5) this.ende();
  }
  #fahren(dt, los, ph) {
    const { n, d } = BAHN, L = this.bots, f = ph.forward, r = ph.right;
    for (const b of L) {
      if (!los) continue; const i = ((Math.floor(b.s) % n) + n) % n, vorn = this.weit - b.weit, zug = Math.max(-0.07, Math.min(0.09, vorn * 0.0011)); let soll = TEMPO[(i + 2) % n] * (b.k + zug);
      if (b.da) soll = Math.min(soll, 22); let ziel = Math.sin(b.s * 0.02 + b.k * 40) * 1.6;
      for (const o of [...L, this]) { if (o === b) continue; const a = o.weit - b.weit, ol = o === this ? this.lat || 0 : o.lat; if (a > 0 && a < 7 && Math.abs(ol - b.lat) < 2.3) { ziel = ol > 0 ? ol - 3 : ol + 3; if (a < 3.4) soll = Math.min(soll, (o === this ? ph.speed : o.v) * 0.97); } }
      b.v += Math.max(-24 * dt, Math.min(15 * dt, soll - b.v)); b.s += b.v * dt / d; b.weit += b.v * dt / d; b.lat += Math.max(-3.2 * dt, Math.min(3.2 * dt, Math.max(-3.9, Math.min(3.9, ziel)) - b.lat)); b.dreh = (b.dreh || 0) * Math.exp(-3 * dt);
      if (!b.da && b.weit >= RUNDEN * n) b.da = this.zeit || 0.01; this.#setz(b);
      // Berührung mit dir: beide werden weggeschoben
      const s = Math.sin(b.yaw), c = Math.cos(b.yaw); for (const u of [1.5, -1.5]) for (const w of [1.5, -1.5]) { const dx = ph.position.x + f.x * w - b.x - s * u, dz = ph.position.z + f.z * w - b.z - c * u, q = Math.hypot(dx, dz); if (q < 1.75 && q > 1e-3) { const nx = dx / q, nz = dz / q, t = 1.75 - q; ph.position.x += nx * t * 0.7; ph.position.z += nz * t * 0.7; b.lat -= (nx * -c + nz * s) * -t * 0.5; const rel = (ph.velocity.x - s * b.v) * nx + (ph.velocity.z - c * b.v) * nz; if (rel < 0) { ph.velocity.x -= nx * rel * 0.8; ph.velocity.z -= nz * rel * 0.8; b.v = Math.max(4, b.v + (nx * s + nz * c) * rel * 0.5); if (rel < -4) { this.g.audio.crash(Math.min(1, -rel / 25)); b.dreh = (Math.random() - 0.5) * 0.25; } } } }
    }
    const p = BAHN.P[this.i]; this.lat = (ph.position.x - ST.x - p.x) * -p.dz + (ph.position.z - ST.z - p.z) * p.dx; void r;
  }
  jubel(k) { const s = this.P.city.stadion; if (s) s.jubel.value = Math.max(s.jubel.value, k); if (k > 0.7) this.g.audio.cheer?.(); }
  zurueck() { const q = stelle(this.i, 0), ph = this.car.physics; ph.reset(new T.Vector3(q.x, 0, q.z), q.yaw); this.aus = 0; this.P.crew.camFirst = true; this.P.banner('ZURÜCK AUF DIE STRECKE', '', 1.4); }
  #ziel() {
    const g = this.g, S = g.save.stadion ||= { best: 0, siege: 0 }; this.fertig = this.zeit; this.fertigT = this.t; const p = this.endPlatz = this.allein ? 1 : 1 + this.bots.filter((b) => b.da).length, neu = !S.best || this.best < S.best; if (neu) S.best = +this.best.toFixed(2); if (p === 1 && !this.allein) S.siege++;
    const c = this.allein ? 5 : CO[p - 1]; g.wallet.add(c, 'Apex Arena'); this.W.aktiv?.zaehl('f1'); this.P.banner(this.allein ? 'IM ZIEL' : p === 1 ? 'GEWONNEN!' : `PLATZ ${p}`, `+${c} Coins · Beste Runde ${mmss(this.best)}${neu ? ' · REKORD' : ''}`, 4.5); this.jubel(1.6); if (p <= 3) g.audio.fanfare?.(); this.P.city.stadion?.zeig(this.allein ? 'IM ZIEL' : `PLATZ ${p}`, mmss(this.best), `BESTE RUNDE · REKORD ${mmss(S.best)}`);
  }
  ende(sofort) {
    if (!this.an || this.geht) return; this.geht = true; const P = this.P, C = P.crew, weg = () => {
      this.geht = false; this.an = false; this.endPlatz = 0; this.anfang = 0; this.el.classList.remove('an'); P.el.classList.remove('sta-an'); for (const b of this.bots || []) b.G.visible = false; const c = this.car;
      if (C.mode === 'car' && C.car === c) C.exitCar(); c.object.visible = false; c.sleep = true; c.frozen = true; this.g.cars = this.g.cars.filter((o) => o !== c); if (this.alt && C.car === c) { C.car = this.alt; const k = C.fleet.indexOf(c); if (k >= 0) C.fleet.splice(k, 1); }
      P.duo?.send?.('f1', 0); if (C.mode === 'foot') { const q = this.W.f1.welt(0, 3.2), w = C.walker.physics; w.reset(new T.Vector3(q.x, 0, q.z), this.W.f1.v.yaw); C.lastX = q.x; C.lastZ = q.z; C.camYaw = w.yaw; C.camFirst = true; }
    }; if (sofort) weg(); else P.life.fade(weg);
  }
  dispose() { this.el.remove(); this.an = false; }
}
