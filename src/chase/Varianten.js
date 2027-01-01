import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fotoAn, fotoNr, F } from '../utils/foto.js?v=20270101133318';

// Zehn Sorten von allem: Bäume, Autos, Tonnen, Bänke, Kübel, Café-Tische, Hydranten und Hausformen.
// Jede Funktion liefert fertige Geometrien (Farbe in den Eckpunkten); verteilt wird in Details.js.
const T = THREE, PI = Math.PI;

// ------------------------------------------------------------ Echte Fotos (Topf 'stadt') auf verschmolzenen Teilen; auf Niedrig passiert hier nichts
// ein Teil mit seinem Foto markieren
export const mitFoto = (g, foto) => (foto && fotoAn('stadt') ? fotoNr(g, 'stadt', foto) : g);
// verschmelzen: Teile ohne Foto bekommen -1, denn jede Ecke braucht eine Nummer
export const verbinde = (l) => mergeGeometries(fotoAn('stadt') ? l.map((g) => (g.attributes.aFo ? g : fotoNr(g, 'stadt', null))) : l);
// fertiges Netz (z. B. aus dem Topf): Foto nach der Farbe der Ecke, tab = { '#farbe': 'foto' }
export function fotoFarben(geo, tab) {
  if (!fotoAn('stadt')) return geo; const f = geo.attributes.color, a = new Float32Array(f.count), C = new T.Color(), m = new Map(Object.entries(tab).map(([c, n]) => [C.set(c).getHex(), Number(F('stadt', n))])); let r = -1, g = -1, b = -1, nr = -1;
  for (let i = 0; i < a.length; i++) { const x = f.getX(i), y = f.getY(i), z = f.getZ(i); if (x !== r || y !== g || z !== b) { r = x; g = y; b = z; nr = m.get(C.setRGB(x, y, z).getHex()) ?? -1; } a[i] = nr; }
  geo.setAttribute('aFo', new T.BufferAttribute(a, 1)); return geo;
}
// Welche Farbe ist hier welcher Stoff? (Eisen, Glas, Tuch, Lack und Dosen bleiben ohne Foto)
const STOFF = {
  '#a5743f': 'bretterhell', '#c9a06c': 'bretterhell', '#b98a5a': 'bretterhell', '#7d5030': 'bretter', '#6b4e35': 'bretter', '#8a5a38': 'bretter', '#3f5a48': 'bretter',
  '#b8b1a4': 'beton', '#a39c8f': 'beton', '#8d857a': 'beton', '#c9c2b4': 'beton', '#d9d4c8': 'beton', '#5c636b': 'beton', '#a9a59c': 'naturstein', '#b5653a': 'putz', '#a45730': 'putz', '#5e3b22': 'erde', '#35593f': 'fabrikblech', '#2a4632': 'fabrikblech',
};
const farbe = (g, c, foto = STOFF[c]) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k); const k = new T.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); return mitFoto(g, foto); };
const bx = (x, y, z, w, h, d, c, ry = 0, foto) => { const g = new T.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); return farbe(g.translate(x, y + h / 2, z), c, foto); };
const cy = (x, y, z, r0, r1, h, c, n = 12, foto) => farbe(new T.CylinderGeometry(r1, r0, h, n).translate(x, y + h / 2, z), c, foto);
const ku = (x, y, z, r, c, sy = 1, d = 1) => farbe(new T.IcosahedronGeometry(r, d).scale(1, sy, 1).translate(x, y, z), c);
const zuf = (s) => { let q = s * 7919 + 13; return () => (q = (q * 16807) % 2147483647) / 2147483647; };
const merge = verbinde;
// Busch aus einzelnen Blättern mit dunklem Kern; blüte = Farbe der Blüten oder null
function busch(x, y, z, r, c, bluete = null, sy = 0.9, n = 90, s = 1) {
  const q = zuf(Math.round((x * 31 + z * 17 + y * 7) * 50) % 900 + 950 + s), pos = [], nor = [], col = [], k = new T.Color(c), b = new T.Color(bluete || c), A = new T.Vector3(), N = new T.Vector3(), B = new T.Vector3();
  for (let i = 0; i < n; i++) { const u = q() * 1.7 - 0.7, a = q() * 6.283, h = Math.sqrt(Math.max(0, 1 - u * u)), t = 0.8 + q() * 0.3; N.set(h * Math.cos(a), u, h * Math.sin(a)); A.set(q() - 0.5, q() - 0.5, q() - 0.5).cross(N).normalize(); B.crossVectors(N, A).addScaledVector(N, 0.5 + q()).normalize(); const blu = bluete && i % 3 === 0, g = r * (blu ? 0.2 : 0.3) * (0.7 + q() * 0.6), m = blu ? b : k, l = blu ? 0.85 + q() * 0.3 : 0.6 + q() * 0.6;
    for (const [e, f] of [[-0.55, 0], [0.55, 0], [0, 1.4]]) { pos.push(x + N.x * r * t + (A.x * e + B.x * f) * g, y + N.y * r * t * sy + (A.y * e + B.y * f) * g, z + N.z * r * t + (A.z * e + B.z * f) * g); nor.push(N.x, N.y * 0.6 + 0.4, N.z); col.push(m.r * l, m.g * l, m.b * l); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return mergeGeometries([g, ku(x, y, z, r * 0.8, k.clone().multiplyScalar(0.45).getStyle(), sy, 1)]);
}

// ------------------------------------------------------------ Bäume: Stamm mit Ästen, Krone aus dunklem Kern und vielen einzelnen Blättern
// [Name, Stammhöhe, Stammdicke, Stammfarbe, Kronen [x, y, z, r, sy], Blattfarbe [h, s, l], Streuung, Blattgröße, hängend]
const ART = [
  ['Ahorn', 2.6, 0.2, '#6b4e35', [[0, 4.9, 0, 1.9, 0.9], [1.1, 4.2, 0.5, 1.2, 0.85], [-1, 4.3, -0.5, 1.3, 0.85], [0.2, 5.9, -0.3, 1.2, 0.8]], [0.27, 0.45, 0.27], 0.05, 0.2],
  ['Linde', 2.2, 0.22, '#5e4a38', [[0, 4.3, 0, 1.8, 1.1], [0.2, 5.8, 0.1, 1.35, 1.1], [0, 6.9, 0, 0.8, 1.1]], [0.24, 0.5, 0.34], 0.04, 0.17],
  ['Birke', 3.4, 0.11, '#e6e2d8', [[0, 5, 0, 1.15, 1.25], [0.5, 4.2, 0.3, 0.8, 1.1], [-0.4, 6.1, -0.1, 0.8, 1.2]], [0.22, 0.52, 0.42], 0.05, 0.13],
  ['Pappel', 1.6, 0.17, '#74624c', [[0, 3.1, 0, 0.92, 1.7], [0.06, 4.6, 0.05, 0.98, 1.8], [-0.05, 6.1, 0, 0.82, 1.8], [0, 7.6, 0, 0.55, 2]], [0.28, 0.42, 0.24], 0.04, 0.15],
  ['Kirsche', 1.9, 0.16, '#4d342c', [[0, 3.6, 0, 1.55, 0.75], [1.1, 3.3, 0.3, 1.05, 0.7], [-1.1, 3.4, 0.2, 1.1, 0.7], [0.1, 4.2, -0.6, 1, 0.7]], [0.94, 0.62, 0.76], 0.03, 0.15],
  ['Weide', 2.6, 0.27, '#6a5a44', [[0, 4.4, 0, 2, 0.75], [0, 3.4, 0, 2.1, 0.8]], [0.22, 0.45, 0.36], 0.03, 0.3, true],
  ['Platane', 3.1, 0.27, '#a39c84', [[0, 5.6, 0, 2.2, 0.75], [1.5, 5, 0.6, 1.4, 0.75], [-1.5, 5.1, -0.4, 1.5, 0.75], [0.2, 5.1, -1.5, 1.3, 0.75]], [0.25, 0.4, 0.31], 0.05, 0.22],
  ['Eiche', 2.1, 0.34, '#54402f', [[0, 4.3, 0, 2, 0.85], [1.6, 3.9, 0.3, 1.5, 0.8], [-1.5, 3.9, 0.6, 1.5, 0.8], [0.3, 5.3, -0.7, 1.5, 0.8], [-0.4, 3.9, -1.5, 1.4, 0.8]], [0.28, 0.38, 0.2], 0.04, 0.18],
  ['Blutbuche', 2.1, 0.23, '#5b4a40', [[0, 4.3, 0, 1.8, 1], [0.8, 3.6, 0.6, 1.2, 0.9], [-0.5, 5.7, 0, 1.2, 1]], [0.97, 0.42, 0.2], 0.03, 0.17],
  ['Kugelbaum', 2.2, 0.12, '#6d5540', [[0, 3.4, 0, 1.25, 0.95]], [0.3, 0.45, 0.24], 0.03, 0.13],
];
export const BAEUME = ART.length;
export function baum(n) {
  const [, h, r, holz, K, hsl, streu, gross, haengt] = ART[n], rinde = n === 2 ? 'palme' : 'rinde', z = zuf(n + 3), l = [], C = new T.Color();
  l.push(farbe(new T.CylinderGeometry(r * 0.62, r * 1.25, h, 9, 3).translate(0, h / 2, 0), holz, rinde));
  for (const [x, y, zz] of K) { const a = new T.Vector3(0, h * 0.82, 0), b = new T.Vector3(x, y, zz), d = b.clone().sub(a), g = new T.CylinderGeometry(r * 0.2, r * 0.55, d.length(), 6); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize())); const m = a.clone().add(b).multiplyScalar(0.5); l.push(farbe(g.translate(m.x, m.y, m.z), holz, rinde)); }
  if (n === 2) for (let i = 0; i < 12; i++) { const a = z() * 6.28, y = 0.3 + z() * 3; l.push(bx(Math.cos(a) * r * 1, y, Math.sin(a) * r * 1, 0.09, 0.035, 0.05, '#2a2724', a)); }   // Birkenrinde
  for (let i = 0; i < 4; i++) l.push(farbe(new T.ConeGeometry(r * 0.5, r * 1.8, 5).rotateX(1.25).rotateY(i * 1.57 + n).translate(Math.sin(i * 1.57 + n) * r * 1.2, 0.05, Math.cos(i * 1.57 + n) * r * 1.2), holz, rinde));   // Wurzeln
  const fern = K.map(([x, y, q, R, sy]) => ku(x, y, q, R * 1.03, C.setHSL(hsl[0], hsl[1], hsl[2] * 0.95).getStyle(), sy, 1));
  for (const [x, y, q, R, sy] of K) l.push(ku(x, y, q, R * 0.86, C.setHSL(hsl[0], hsl[1], hsl[2] * 0.55).getStyle(), sy, 1));
  // Blätter: Dreiecke rund um die Kronen, unten dunkler
  const pos = [], nor = [], col = [], N = new T.Vector3(), A = new T.Vector3(), B = new T.Vector3();
  for (const [x, y, q, R, sy] of K) for (let i = 0; i < R * R * (haengt ? 150 : 175); i++) {
    const u = z() * 2 - 1, a = z() * 6.283, s = Math.sqrt(1 - u * u), t = 0.84 + z() * 0.24; N.set(s * Math.cos(a), u, s * Math.sin(a)); const px = x + N.x * R * t, py = y + N.y * R * t * sy, pz = q + N.z * R * t, g = gross * (0.75 + z() * 0.7);
    A.set(z() - 0.5, z() - 0.5, z() - 0.5).cross(N).normalize(); if (haengt) B.set(N.x * 0.25, -1.6 - z(), N.z * 0.25); else B.crossVectors(N, A).addScaledVector(N, 0.4 + z() * 0.7).normalize();
    C.setHSL(hsl[0] + (z() - 0.5) * streu * 2, hsl[1], Math.min(0.9, hsl[2] * (0.78 + z() * 0.5) * (0.82 + 0.28 * (u * 0.5 + 0.5)))); const w = haengt ? 0.32 : 0.62;
    for (const [e, f] of [[-w, 0], [w, 0], [0, haengt ? 1.3 : 1.35]]) { pos.push(px + A.x * e * g + B.x * f * g, py + A.y * e * g + B.y * f * g, pz + A.z * e * g + B.z * f * g); nor.push(N.x, N.y * 0.7 + 0.3, N.z); col.push(C.r, C.g, C.b); }
  }
  const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); b.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); b.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return { stamm: merge(l), blatt: b, fern: merge(fern) };
}

// ------------------------------------------------------------ Autos: gewölbter Umriss von der Seite, Radkästen, Glas, Spiegel, Leuchten. Vorn = +z
// L Länge, B Breite, g Gürtellinie, dach, unten; haube/heck = Höhe vorn/hinten; kab = [hinten unten, hinten oben, vorn oben, vorn unten]
const FORM = [
  { n: 'Limousine', L: 4.7, B: 1.84, g: 0.93, dach: 1.45, haube: 0.8, heck: 0.88, kab: [-1.55, -0.95, 0.35, 1.05] },
  { n: 'Kombi', L: 4.75, B: 1.84, g: 0.94, dach: 1.5, haube: 0.82, heck: 0.94, kab: [-2.22, -1.9, 0.35, 1.05], reling: 1 },
  { n: 'Geländewagen', L: 4.65, B: 1.95, g: 1.12, dach: 1.8, haube: 1.04, heck: 1.1, kab: [-2.15, -1.9, 0.4, 0.95], reling: 1, u: 0.36, r: 0.4 },
  { n: 'Kleinwagen', L: 3.7, B: 1.68, g: 0.92, dach: 1.5, haube: 0.84, heck: 0.92, kab: [-1.7, -1.35, 0.35, 1.05], r: 0.3 },
  { n: 'Pickup', L: 5.3, B: 1.98, g: 1.12, dach: 1.82, haube: 1.06, heck: 1.1, kab: [-0.75, -0.6, 0.65, 1.2], pritsche: 1, u: 0.4, r: 0.41 },
  { n: 'Van', L: 4.8, B: 1.92, g: 1.05, dach: 1.86, haube: 0.98, heck: 1.05, kab: [-2.3, -2.12, 0.75, 1.65], r: 0.34 },
  { n: 'Coupé', L: 4.45, B: 1.88, g: 0.86, dach: 1.27, haube: 0.74, heck: 0.88, kab: [-1.75, -0.65, 0.2, 1.0], u: 0.2 },
  { n: 'Cabrio', L: 4.3, B: 1.84, g: 0.88, dach: 1.25, haube: 0.78, heck: 0.88, kab: [-0.9, -0.7, 0.55, 0.95], offen: 1 },
  { n: 'Oldtimer', L: 4.4, B: 1.7, g: 0.98, dach: 1.5, haube: 0.9, heck: 0.92, kab: [-1.35, -0.95, 0.35, 0.72], chrom: 1, r: 0.35 },
  { n: 'Lieferwagen', L: 5.4, B: 2.02, g: 1.25, dach: 2.4, haube: 1.12, heck: 1.25, kab: [-2.62, -2.58, 1.1, 1.95], kasten: 1, r: 0.36 },
];
export const AUTOS = FORM.length, AUTO_L = FORM.map((f) => f.L);
export function wagen(k) {
  const f = FORM[k], { L, B, g, dach } = f, r = f.r || 0.33, u = f.u || 0.25, h = L / 2, zv = h - 0.86, zh = -h + 0.9, lack = [], rest = [], W = '#ffffff', D = '#17181b', GL = '#18242e', CH = '#c9ced4';
  const quer = (pts, b, c, ziel, bev = 0.05, taper = null) => {   // Umriss (z, y) quer zum Auto ausziehen
    const s = pts instanceof T.Shape ? pts : new T.Shape(pts.map(([a, q]) => new T.Vector2(a, q))), e = new T.ExtrudeGeometry(s, { depth: b - bev * 2, bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 2, curveSegments: 9 });
    e.translate(0, 0, -(b - bev * 2) / 2); e.rotateY(-PI / 2); const p = e.attributes.position; if (taper) for (let i = 0; i < p.count; i++) { const t = Math.max(0, Math.min(1, (p.getY(i) - taper[0]) / (taper[1] - taper[0]))); p.setX(i, p.getX(i) * (1 - taper[2] * t)); } e.computeVertexNormals(); ziel.push(farbe(e, c)); };
  // rotateY(-90°): Umriss-x wird Auto-z
  const s = new T.Shape(); s.moveTo(-h + 0.06, u + 0.1); s.lineTo(-h, u + 0.32); s.lineTo(-h + 0.04, f.heck - 0.12); s.quadraticCurveTo(-h + 0.06, f.heck, -h + 0.25, f.heck + 0.01); s.lineTo(f.kab[0], g); s.lineTo(f.kab[3], g); s.quadraticCurveTo((f.kab[3] + h) / 2, f.haube + 0.09, h - 0.28, f.haube); s.quadraticCurveTo(h - 0.02, f.haube - 0.05, h, f.haube - 0.24); s.lineTo(h - 0.02, u + 0.2); s.lineTo(h - 0.1, u + 0.04); const ra = r + 0.07;
  s.lineTo(zv + ra, u + 0.04); s.absarc(zv, r, ra, Math.asin(Math.min(0.9, (u + 0.04 - r) / ra)), PI - Math.asin(Math.min(0.9, (u + 0.04 - r) / ra)), false); s.lineTo(zh + ra, u + 0.04); s.absarc(zh, r, ra, Math.asin(Math.min(0.9, (u + 0.04 - r) / ra)), PI - Math.asin(Math.min(0.9, (u + 0.04 - r) / ra)), false); s.lineTo(-h + 0.06, u + 0.1);
  quer(s, B, W, lack, 0.05, [g - 0.25, g + 0.02, 0.05]);
  rest.push(bx(0, u - 0.06, 0, B * 0.86, 0.2, L * 0.93, D)); const [a, b, c, d] = f.kab, bk = B * 0.9, tap = [g, dach, 0.2];
  if (f.offen) { quer([[d, g - 0.02], [c, dach], [c - 0.05, dach], [d - 0.08, g - 0.02]], bk, GL, rest, 0.01, tap); rest.push(bx(0, g - 0.3, -0.1, B * 0.78, 0.31, 1.7, '#241a16')); for (const q of [-0.38, 0.38]) rest.push(bx(q, g - 0.1, -0.35, 0.46, 0.5, 0.16, '#8a4a2c'), bx(q, g - 0.12, -0.05, 0.46, 0.14, 0.5, '#8a4a2c')); }
  else {
    quer([[a, g - 0.02], [b, dach - 0.05], [c, dach - 0.05], [d, g - 0.02]], bk, f.kasten ? W : GL, f.kasten ? lack : rest, 0.02, tap);
    quer([[b - 0.05, dach - 0.06], [b + 0.1, dach], [c - 0.12, dach], [c + 0.05, dach - 0.06]], bk, W, lack, 0.02, tap);
    const saeule = (z0, z1, w) => quer([[z0 - w, g - 0.02], [z1 - w, dach - 0.05], [z1 + w, dach - 0.05], [z0 + w, g - 0.02]], bk + 0.025, W, lack, 0.005, tap); if (!f.kasten) { saeule(a + 0.06, b + 0.05, 0.06); saeule(d - 0.05, c - 0.04, 0.045); const m = (b + c) / 2; saeule(m, m, 0.045); if (c - b > 1.9) saeule(b + 0.62, b + 0.62, 0.045); }
    else { quer([[c - 0.95, g + 0.02], [c - 0.95, dach - 0.42], [c - 0.05, dach - 0.42], [d - 0.12, g + 0.02]], bk + 0.03, GL, rest, 0.005, tap); quer([[c + 0.02, dach - 0.3], [c + 0.08, dach - 0.3], [d + 0.04, g + 0.03], [d - 0.03, g + 0.03]], bk - 0.12, GL, rest, 0.01, tap); rest.push(bx(0, g + 0.35, -h + 0.06, 1.3, 0.6, 0.05, GL)); }
  }
  if (f.pritsche) rest.push(bx(0, g - 0.42, (a - h) / 2 + 0.02, B * 0.8, 0.44, a + h - 0.35, '#1b1c1f'), bx(0.25, g - 0.1, -h + 0.95, 0.8, 0.35, 0.7, '#9a6a3a')); if (f.reling) for (const q of [-1, 1]) rest.push(bx(q * bk * 0.38, dach - 0.02, (b + c) / 2, 0.04, 0.07, (c - b) * 0.86, CH));
  // Räder mit Felge
  for (const q of [-1, 1]) for (const z of [zv, zh]) { const x = q * (B / 2 - 0.12); rest.push(farbe(new T.CylinderGeometry(r, r, 0.22, 20).rotateZ(PI / 2).translate(x, r, z), '#141518'), farbe(new T.CylinderGeometry(r * 0.64, r * 0.64, 0.23, 14).rotateZ(PI / 2).translate(x, r, z), f.chrom ? '#e9ecef' : '#6d737b')); for (let i = 0; i < 5; i++) rest.push(farbe(new T.BoxGeometry(0.24, r * 1.16, 0.05).rotateX(i * PI / 5).translate(x, r, z), CH)); rest.push(farbe(new T.CylinderGeometry(0.05, 0.05, 0.25, 8).rotateZ(PI / 2).translate(x, r, z), D)); }
  // Leuchten, Grill, Stoßstangen, Kennzeichen, Spiegel, Griffe, Türfugen
  const y1 = f.haube - 0.2, y2 = f.heck - 0.24; for (const q of [-1, 1]) {
    if (f.chrom) rest.push(farbe(new T.SphereGeometry(0.12, 12, 8).scale(1, 1, 0.5).translate(q * B * 0.34, y1 + 0.02, h + 0.01), '#fdf6dd')); else rest.push(bx(q * B * 0.35, y1, h - 0.01, 0.4, 0.13, 0.07, '#f7f4e6')); rest.push(bx(q * B * 0.37, y2, -h + 0.01, f.kasten || f.reling ? 0.16 : 0.36, f.kasten || f.reling ? 0.36 : 0.13, 0.07, '#b81c16'), bx(q * B * 0.44, y2 - 0.09, -h + 0.012, 0.1, 0.06, 0.06, '#e8892a'));
    rest.push(bx(q * (B / 2 + 0.08), g + 0.02, d - 0.28, 0.19, 0.13, 0.1, D)); const m = (b + c) / 2; for (const z of [d - 0.35, m, ...(c - b > 0.9 && !f.offen ? [m - 0.95] : [])]) if (z > zh + ra * 0.4) rest.push(bx(q * (B / 2 + 0.001), u + 0.16, z, 0.012, g - u - 0.2, 0.014, '#0c0d0f')); for (const z of [m + 0.16, m - 0.8]) if (z > zh) rest.push(bx(q * (B / 2 + 0.004), g - 0.17, z, 0.03, 0.03, 0.16, f.chrom ? CH : D)); if (f.chrom) rest.push(bx(q * (B / 2 + 0.003), g - 0.28, 0, 0.02, 0.03, L * 0.8, CH)); }
  rest.push(bx(0, y1 - 0.03, h + 0.0, B * 0.36, 0.17, 0.05, '#0f1013'), bx(0, u + 0.1, h + 0.0, B * 0.86, 0.13, 0.07, f.chrom ? CH : D), bx(0, u + 0.13, -h - 0.0, B * 0.86, 0.14, 0.07, f.chrom ? CH : D), bx(0, u + 0.26, h + 0.03, 0.5, 0.11, 0.02, '#eeeee8'), bx(0, y2 - 0.12, -h - 0.02, 0.5, 0.11, 0.04, '#eeeee8')); for (let i = 0; i < 3; i++) rest.push(bx(0, y1 - 0.01 + i * 0.045, h + 0.028, B * 0.34, 0.012, 0.01, CH));
  return { lack: merge(lack), rest: merge(rest) };
}
// Farben, wie sie auf echten Straßen vorkommen (viel Weiß, Grau und Schwarz, wenig Bunt)
export const LACKE = ['#e9eaec', '#e9eaec', '#c3c8ce', '#8e959d', '#8e959d', '#4c5259', '#1a1c20', '#1a1c20', '#1f3358', '#2f5c8a', '#8c1d22', '#b3262a', '#2f4a3a', '#6b5a48', '#d7cdb8', '#c98a1e'];

// ------------------------------------------------------------ Straßenmöbel, je 10 Sorten
const G1 = '#23272e', HZ = '#a5743f';
const TONNE = [
  () => [cy(0, 0, 0, 0.26, 0.3, 0.88, '#2f5d46', 16), cy(0, 0.88, 0, 0.33, 0.33, 0.06, G1, 16), bx(0, 0.62, 0.28, 0.3, 0.13, 0.04, '#0d0e10')],
  () => { const l = [cy(0, 0.05, 0, 0.24, 0.24, 0.8, '#33373d', 14)]; for (let i = 0; i < 14; i++) l.push(bx(Math.sin(i * 0.449) * 0.3, 0.02, Math.cos(i * 0.449) * 0.3, 0.07, 0.9, 0.03, HZ, i * 0.449)); return [...l, cy(0, 0.9, 0, 0.33, 0.31, 0.05, G1, 16)]; },
  () => [bx(0, 0.1, 0, 0.56, 0.86, 0.6, '#3a3f45'), farbe(new T.BoxGeometry(0.6, 0.07, 0.68).rotateX(0.08).translate(0, 1, 0.01), '#26292e'), cy(-0.22, 0, -0.26, 0.09, 0.09, 0.18, '#0d0e10'), cy(0.22, 0, -0.26, 0.09, 0.09, 0.18, '#0d0e10'), bx(0, 0.92, -0.35, 0.46, 0.04, 0.05, '#26292e')],
  () => ['#2f6db0', '#3f8f4c', '#d9a62a'].flatMap((c, i) => [bx(-0.52 + i * 0.52, 0.06, 0, 0.48, 0.92, 0.5, c), bx(-0.52 + i * 0.52, 0.98, 0, 0.5, 0.08, 0.53, '#2a2d32'), cy(-0.52 + i * 0.52, 1.0, 0.0, 0.11, 0.11, 0.07, '#0d0e10', 12)]),
  () => [cy(0, 0, 0, 0.035, 0.035, 1.25, '#6d737b', 8), farbe(new T.CylinderGeometry(0.21, 0.17, 0.55, 14).translate(0, 0.78, 0.2), '#d0602a'), cy(0, 1.05, 0.2, 0.22, 0.22, 0.03, G1, 14)],
  () => [bx(0, 0, 0, 0.52, 1.18, 0.52, '#9ea4a9'), bx(0, 1.18, 0, 0.58, 0.06, 0.58, '#6d737b'), bx(0, 0.86, 0.262, 0.36, 0.16, 0.01, '#0d0e10'), bx(0, 0.35, 0.262, 0.3, 0.3, 0.01, '#3f8f4c')],
  () => [cy(0, 0, 0, 0.34, 0.38, 0.72, '#b8b1a4', 8), cy(0, 0.72, 0, 0.4, 0.4, 0.09, '#a39c8f', 8), cy(0, 0.79, 0, 0.23, 0.23, 0.03, '#141518', 14)],
  () => { const l = [cy(0, 0, 0, 0.24, 0.27, 0.06, G1, 14), cy(0, 0.8, 0, 0.29, 0.29, 0.05, G1, 14), cy(0, 0.06, 0, 0.2, 0.22, 0.74, '#8d9299', 12)]; for (let i = 0; i < 16; i++) l.push(bx(Math.sin(i * 0.3927) * 0.265, 0.05, Math.cos(i * 0.3927) * 0.265, 0.02, 0.77, 0.02, G1)); return l; },
  () => [bx(0, 0.18, 0, 1.35, 1.0, 1.0, '#35593f'), farbe(new T.CylinderGeometry(0.52, 0.52, 1.37, 14, 1, false, 0, PI).rotateZ(PI / 2).translate(0, 1.17, 0), '#2a4632'), ...[-0.55, 0.55].flatMap((x) => [cy(x, 0, 0.35, 0.1, 0.1, 0.18, '#0d0e10', 10), cy(x, 0, -0.35, 0.1, 0.1, 0.18, '#0d0e10', 10)])],
  () => [cy(0, 0, 0, 0.27, 0.27, 0.95, '#aeb4ba', 18), farbe(new T.SphereGeometry(0.27, 18, 8, 0, 6.29, 0, PI / 2).translate(0, 0.95, 0), '#c9ced3'), bx(0, 0.98, 0.21, 0.3, 0.12, 0.12, '#141518'), cy(0, 0.1, 0, 0.275, 0.275, 0.05, '#6d737b', 18)],
];
const latten = (n, b, y, z0, st, c) => Array.from({ length: n }, (_, i) => bx(0, y, z0 + i * st, b, 0.045, st * 0.78, c));
const BANK = [
  () => [...latten(4, 1.9, 0.44, -0.2, 0.13, HZ), ...[0.6, 0.75, 0.9].map((y) => bx(0, y, -0.27, 1.9, 0.1, 0.045, HZ)), ...[-0.8, 0.8].map((x) => bx(x, 0, 0, 0.07, 0.95, 0.5, G1))],
  () => [bx(0, 0.38, 0, 2, 0.1, 0.5, '#b8b1a4'), bx(-0.75, 0, 0, 0.25, 0.38, 0.42, '#a39c8f'), bx(0.75, 0, 0, 0.25, 0.38, 0.42, '#a39c8f')],
  () => { const l = [...latten(5, 1.8, 0.43, -0.22, 0.11, '#3f5a48')]; for (let i = 0; i < 4; i++) l.push(farbe(new T.BoxGeometry(1.8, 0.09, 0.035).rotateX(-0.25).translate(0, 0.6 + i * 0.12, -0.3 - i * 0.03), '#3f5a48')); for (const x of [-0.85, 0, 0.85]) l.push(bx(x, 0, -0.22, 0.05, 0.98, 0.05, '#1b1e22'), bx(x, 0, 0.24, 0.05, 0.43, 0.05, '#1b1e22')); for (const x of [-0.85, 0.85]) l.push(bx(x, 0.63, 0, 0.05, 0.04, 0.52, '#1b1e22')); return l; },
  () => { const l = [cy(0, 0, 0, 0.42, 0.42, 0.4, '#8d857a', 18)]; for (let i = 0; i < 20; i++) l.push(farbe(new T.BoxGeometry(0.17, 0.05, 0.42).translate(0, 0, 0.62).rotateY(i * PI / 10).translate(0, 0.43, 0), HZ)); for (let i = 0; i < 5; i++) l.push(busch(Math.sin(i * 1.26) * 0.18, 0.6, Math.cos(i * 1.26) * 0.18, 0.22, i % 2 ? '#4a8a3c' : '#5c9c48', null, 1, 60)); return l; },
  () => [...latten(3, 1.6, 0.45, -0.15, 0.15, '#7d5030'), ...[-0.65, 0.65].flatMap((x) => [bx(x, 0, 0, 0.09, 0.45, 0.44, '#aeb4ba')])],
  () => [bx(0, 0.42, 0, 1.9, 0.04, 0.46, '#8d9299'), farbe(new T.BoxGeometry(1.9, 0.42, 0.035).rotateX(-0.2).translate(0, 0.72, -0.27), '#8d9299'), ...[-0.8, 0.8].flatMap((x) => [cy(x, 0, 0, 0.035, 0.035, 0.42, '#6d737b', 8), bx(x, 0, 0, 0.3, 0.03, 0.5, '#6d737b')])],
  () => [...latten(4, 2.2, 0.72, -0.24, 0.17, HZ), ...latten(2, 2.2, 0.43, 0.6, 0.15, HZ), ...latten(2, 2.2, 0.43, -0.76, 0.15, HZ), ...[-0.8, 0.8].flatMap((x) => [farbe(new T.BoxGeometry(0.06, 0.95, 0.07).rotateX(0.5).translate(x, 0.38, 0.12), '#6b4e35'), farbe(new T.BoxGeometry(0.06, 0.95, 0.07).rotateX(-0.5).translate(x, 0.38, -0.12), '#6b4e35'), bx(x, 0.38, 0, 0.06, 0.06, 1.5, '#6b4e35')])],
  () => [farbe(new T.CylinderGeometry(0.21, 0.21, 2, 12, 1, false, 0, PI).rotateZ(PI / 2).translate(0, 0.34, 0), '#8a5a38', 'rinde'), bx(0, 0.3, 0, 1.98, 0.06, 0.4, '#c9a06c'), bx(-0.6, 0, 0, 0.2, 0.3, 0.36, '#6b4e35'), bx(0.6, 0, 0, 0.2, 0.3, 0.36, '#6b4e35')],
  () => { const l = [bx(-1.05, 0, 0, 0.5, 0.62, 0.55, '#c9c2b4'), bx(1.05, 0, 0, 0.5, 0.62, 0.55, '#c9c2b4'), ...latten(4, 1.62, 0.42, -0.2, 0.13, HZ)]; for (const x of [-1.05, 1.05]) for (let i = 0; i < 3; i++) l.push(busch(x - 0.14 + i * 0.14, 0.7, (i - 1) * 0.08, 0.18, '#4f8f3c', i % 2 ? '#e0486a' : null, 1, 50)); return l; },
  () => [bx(0, 0.4, 0, 1.8, 0.05, 0.44, '#c2502c'), farbe(new T.BoxGeometry(1.8, 0.36, 0.04).rotateX(-0.15).translate(0, 0.74, -0.24), '#c2502c'), ...[-0.7, 0.7].map((x) => farbe(new T.TorusGeometry(0.22, 0.025, 6, 16, PI).rotateY(PI / 2).translate(x, 0.18, 0), G1)), ...[-0.7, 0.7].flatMap((x) => [bx(x, 0, 0.21, 0.05, 0.2, 0.05, G1), bx(x, 0, -0.21, 0.05, 0.45, 0.05, G1)])],
];
const gruen = (n, r, y, bunt, s, z = zuf(s)) => Array.from({ length: Math.ceil(n * 0.7) }, (_, i) => busch((z() - 0.5) * r * 2, y + z() * 0.1, (z() - 0.5) * r * 0.9, 0.17 + z() * 0.09, i % 2 ? '#4a8a3c' : '#6aa552', bunt, 0.9, 42, i));
const KUEBEL = [
  () => [bx(0, 0, 0, 1.5, 0.55, 0.7, '#8d857a'), ...gruen(11, 0.6, 0.62, '#e0486a', 1)],
  () => [cy(0, 0, 0, 0.36, 0.5, 0.62, '#b5653a', 16), cy(0, 0.6, 0, 0.54, 0.54, 0.07, '#a45730', 16), ...gruen(8, 0.32, 0.75, '#f0c23a', 2)],
  () => [bx(0, 0, 0, 0.8, 0.8, 0.8, '#3a3f45'), ...[0.95, 1.25, 1.55, 1.85, 2.1].map((y, i) => busch(0, y, 0, 0.4 - i * 0.07, '#2f6a38', null, 1, 80, i))],
  () => [cy(0, 0, 0, 0.3, 0.46, 0.5, '#d9d4c8', 20), cy(0, 0.5, 0, 0.05, 0.05, 0.7, '#6b4e35', 6), busch(0, 1.5, 0, 0.44, '#3f7d3a', null, 1, 260)],
  () => [bx(0, 0, 0, 1.9, 0.4, 0.55, '#7d5030'), bx(0, 0.4, 0, 1.95, 0.04, 0.6, '#5e3b22'), ...gruen(12, 0.8, 0.5, '#8a5ac0', 3)],
  () => [cy(0, 0, 0, 0.62, 0.72, 0.45, '#a9a59c', 24), ...gruen(12, 0.45, 0.55, '#ffffff', 4), busch(0, 0.9, 0, 0.32, '#4a8a3c', '#e07a2a', 1, 90)],
  () => [...[0, 1].flatMap((i) => [bx(-0.42 + i * 0.84, 0, 0, 0.62, 0.7 + i * 0.3, 0.62, '#5c636b'), busch(-0.42 + i * 0.84, 0.92 + i * 0.3, 0, 0.36, i ? '#5c9c48' : '#3f7d3a', null, 1, 170)])],
  () => [cy(0, 0, 0, 0.5, 0.55, 0.65, '#6b4e35', 14), cy(0, 0.14, 0, 0.56, 0.56, 0.05, G1, 14), cy(0, 0.48, 0, 0.575, 0.575, 0.05, G1, 14), ...gruen(9, 0.38, 0.76, '#e07a2a', 5)],
  () => { const l = [bx(0, 0, 0, 0.7, 0.5, 0.7, '#c9c2b4')]; for (let i = 0; i < 14; i++) l.push(farbe(new T.ConeGeometry(0.03, 0.9 + (i % 4) * 0.12, 4).rotateX(Math.sin(i * 2.1) * 0.35).rotateZ(Math.cos(i * 2.7) * 0.35).translate(Math.sin(i) * 0.16, 0.9, Math.cos(i * 1.3) * 0.16), i % 2 ? '#7da04a' : '#93b55c')); return l; },
  () => [cy(0, 0, 0, 0.09, 0.06, 1.7, G1, 8), farbe(new T.TorusGeometry(0.42, 0.03, 6, 18).rotateX(PI / 2).translate(0, 1.35, 0), G1), ...[0, 1, 2, 3].flatMap((i) => [busch(Math.sin(i * 1.57) * 0.42, 1.22, Math.cos(i * 1.57) * 0.42, 0.25, '#5c9c48', i % 2 ? '#e0486a' : '#f0c23a', 1, 70), bx(Math.sin(i * 1.57) * 0.21, 1.34, Math.cos(i * 1.57) * 0.21, 0.42, 0.03, 0.03, G1, i * 1.57 + 1.57)])],
];
const stuhl = (x, z, ry, c, k = 0) => { const l = k === 1 ? [bx(0, 0.44, 0, 0.4, 0.05, 0.4, c), bx(0, 0.49, -0.19, 0.4, 0.42, 0.03, c), ...[-0.17, 0.17].flatMap((q) => [bx(q, 0, 0.17, 0.03, 0.44, 0.03, G1), bx(q, 0, -0.17, 0.03, 0.44, 0.03, G1)])] : k === 2 ? [cy(0, 0.62, 0, 0.17, 0.17, 0.05, c, 14), cy(0, 0, 0, 0.03, 0.03, 0.62, G1, 6), cy(0, 0, 0, 0.17, 0.17, 0.03, G1, 14)] : [cy(0, 0.43, 0, 0.2, 0.21, 0.05, c, 14), farbe(new T.TorusGeometry(0.19, 0.016, 5, 14, PI).translate(0, 0.72, -0.17), G1), ...[-0.18, 0.18].map((q) => bx(q, 0.44, -0.17, 0.025, 0.3, 0.025, G1)), ...[-0.14, 0.14].flatMap((q) => [bx(q, 0, 0.13, 0.025, 0.43, 0.025, G1), bx(q, 0, -0.13, 0.025, 0.43, 0.025, G1)])]; return l.map((g) => g.rotateY(ry).translate(x, 0, z)); };
const tasse = (x, y, z) => [cy(x, y, z, 0.03, 0.04, 0.07, '#ffffff', 8), cy(x, y - 0.004, z, 0.07, 0.07, 0.01, '#ffffff', 12)];
const schirm = (c, r = 1.3, n = 8, eck = false) => [cy(0, 0.7, 0, 0.025, 0.025, 1.75, '#d8d2c4', 6), farbe(new T.ConeGeometry(r, 0.45, eck ? 4 : n).rotateY(eck ? PI / 4 : 0).translate(0, 2.5, 0), c), farbe(new T.CylinderGeometry(r * 0.985, r * 0.985, 0.13, eck ? 4 : n, 1, true).rotateY(eck ? PI / 4 : 0).translate(0, 2.22, 0), c)];
const rund = (c, r = 0.4, y = 0.73) => [cy(0, 0, 0, 0.24, 0.22, 0.03, G1, 14), cy(0, 0, 0, 0.03, 0.03, y, G1, 6), cy(0, y, 0, r, r, 0.035, c, 18)], eckig = (c, w, d) => [bx(0, 0.71, 0, w, 0.04, d, c), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => bx(a * (w / 2 - 0.05), 0, b * (d / 2 - 0.05), 0.045, 0.71, 0.045, G1)))];
const CAFE = [
  () => [...rund('#eae4d6'), ...stuhl(-0.72, 0, PI / 2, HZ), ...stuhl(0.72, 0, -PI / 2, HZ), ...schirm('#b5403a'), ...tasse(0.18, 0.77, 0.1), ...tasse(-0.16, 0.77, -0.1)],
  () => [...rund('#3a3f45'), ...stuhl(-0.7, 0.1, PI / 2, '#8d1f24', 1), ...stuhl(0.7, -0.1, -PI / 2, '#8d1f24', 1), ...tasse(0.1, 0.77, 0)],
  () => [...eckig('#b98a5a', 1.3, 0.75), ...stuhl(-0.35, 0.68, PI, '#6b4e35', 1), ...stuhl(0.35, 0.68, PI, '#6b4e35', 1), ...stuhl(-0.35, -0.68, 0, '#6b4e35', 1), ...stuhl(0.35, -0.68, 0, '#6b4e35', 1), ...schirm('#f1ead8', 1.6, 4, true), cy(0.3, 0.75, 0, 0.04, 0.035, 0.22, '#3f7d3a', 8)],
  () => [...rund('#7d5030', 0.3, 1.05), ...stuhl(-0.55, 0, 0, '#23272e', 2), ...stuhl(0.55, 0, 0, '#23272e', 2), ...tasse(0, 1.09, 0.08)],
  () => [...rund('#d9d4c8', 0.45), ...[0, 1, 2].flatMap((i) => stuhl(Math.sin(i * 2.09) * 0.78, Math.cos(i * 2.09) * 0.78, i * 2.09 + PI, '#4a7c8c')), ...schirm('#2f6d62', 1.4), ...tasse(0.15, 0.77, -0.15)],
  () => [bx(0, 0.38, -0.4, 1.7, 0.12, 0.6, '#8d857a', 0, null), bx(0, 0.5, -0.66, 1.7, 0.45, 0.12, '#8d857a', 0, null), bx(0, 0, -0.4, 1.6, 0.38, 0.5, '#5e4a38', 0, 'bretter'), ...rund('#eae4d6', 0.36, 0.5).map((g) => g.translate(0, 0, 0.4)), ...tasse(0.08, 0.54, 0.42)],
  () => [...eckig('#f1ead8', 0.72, 0.72), ...stuhl(-0.68, 0, PI / 2, '#d9a62a', 1), ...stuhl(0.68, 0, -PI / 2, '#d9a62a', 1), ...schirm('#d9a62a', 1.25, 8), cy(0, 0.75, 0.18, 0.05, 0.03, 0.16, '#b81c16', 8)],
  () => [...rund('#23272e', 0.36), ...stuhl(0, 0.68, PI, '#e9eaec'), ...tasse(0.1, 0.77, 0.05), bx(-0.12, 0.765, 0.02, 0.2, 0.012, 0.28, '#e8edf0', 0.3)],
  () => [...eckig('#8a5a38', 1.8, 0.7), bx(0, 0.42, 0.62, 1.7, 0.05, 0.3, '#8a5a38'), bx(0, 0.42, -0.62, 1.7, 0.05, 0.3, '#8a5a38'), ...[-0.7, 0.7].flatMap((x) => [bx(x, 0, 0.62, 0.06, 0.42, 0.26, G1), bx(x, 0, -0.62, 0.06, 0.42, 0.26, G1)]), ...schirm('#8d1f24', 1.7, 4, true)],
  () => [...rund('#c9ced4', 0.38), ...stuhl(-0.68, 0, PI / 2, '#c9ced4'), ...stuhl(0.68, 0, -PI / 2, '#c9ced4'), cy(0, 0.76, 0, 0.05, 0.04, 0.12, '#ffffff', 8), ku(0, 0.94, 0, 0.09, '#e0486a')],
];
const hyd = (c, k, h = 0.6, d = 0.15) => [cy(0, 0, 0, d * 1.5, d * 1.5, 0.06, '#5b5f64', 12), cy(0, 0.05, 0, d, d * 0.88, h, c, 14), farbe(new T.SphereGeometry(d, 14, 8, 0, 6.29, 0, PI / 2).translate(0, h + 0.05, 0), k), cy(0, h + 0.17, 0, 0.04, 0.03, 0.07, k, 5), farbe(new T.CylinderGeometry(0.06, 0.06, d * 3, 10).rotateZ(PI / 2).translate(0, h * 0.72, 0), k), farbe(new T.CylinderGeometry(0.075, 0.075, d * 1.4, 10).rotateX(PI / 2).translate(0, h * 0.72, d * 0.7), k), cy(0, h * 0.3, 0, d * 1.08, d * 1.08, 0.05, k, 14)];
const HYDRANT = [['#c9302a', '#e3b34a'], ['#c9302a', '#c9302a', 0.72], ['#d9a62a', '#e9eaec'], ['#d9a62a', '#23272e', 0.55, 0.17], ['#2f5c8a', '#e9eaec'], ['#a82a21', '#aeb4ba', 0.85, 0.12], ['#c9ced4', '#c9302a'], ['#3f8f4c', '#d9a62a', 0.62], ['#23272e', '#e3b34a', 0.7], ['#d0602a', '#e9eaec', 0.5, 0.18]].map((a) => () => hyd(...a));
// alles, was sonst am Gehweg steht: Zeitungskästen, Briefkasten, Fahrradständer, Parkuhr, Telefonzelle, Kiosk ...
const rad = (x, c) => [...[-0.5, 0.5].map((z) => farbe(new T.TorusGeometry(0.33, 0.025, 6, 20).rotateY(PI / 2).translate(x, 0.35, z), '#17181b')), farbe(new T.CylinderGeometry(0.02, 0.02, 0.62, 6).rotateX(1.2).translate(x, 0.62, 0.12), c), farbe(new T.CylinderGeometry(0.02, 0.02, 0.6, 6).rotateX(-0.6).translate(x, 0.56, -0.1), c), farbe(new T.CylinderGeometry(0.018, 0.018, 0.72, 6).rotateX(-0.25).translate(x, 0.68, 0.45), c), bx(x, 0.88, -0.24, 0.13, 0.05, 0.26, '#241a16'), bx(x, 1.0, 0.36, 0.5, 0.03, 0.03, G1)];
const ZEITUNG = [
  () => ['#2f6db0', '#d2372c', '#e3b34a'].flatMap((c, i) => [bx(-0.6 + i * 0.6, 0.15, 0, 0.5, 0.9, 0.42, c), bx(-0.6 + i * 0.6, 0.62, 0.215, 0.38, 0.34, 0.01, '#e8edf0'), bx(-0.6 + i * 0.6, 0, 0, 0.08, 0.15, 0.3, G1)]),
  () => [cy(0, 0, 0, 0.05, 0.05, 0.75, G1, 8), bx(0, 0.72, 0, 0.5, 0.62, 0.36, '#e3b428'), farbe(new T.CylinderGeometry(0.18, 0.18, 0.5, 12, 1, false, 0, PI).rotateZ(PI / 2).translate(0, 1.34, 0), '#e3b428'), bx(0, 1.16, 0.185, 0.34, 0.05, 0.01, '#141518'), bx(0, 0.86, 0.185, 0.24, 0.16, 0.01, '#ffffff')],
  () => [...[-0.9, -0.3, 0.3, 0.9].map((x) => farbe(new T.TorusGeometry(0.36, 0.025, 6, 16, PI).rotateY(PI / 2).translate(x, 0.45, 0), '#aeb4ba')), ...[-0.9, -0.3, 0.3, 0.9].flatMap((x) => [cy(x, 0, 0.36, 0.025, 0.025, 0.45, '#aeb4ba', 6), cy(x, 0, -0.36, 0.025, 0.025, 0.45, '#aeb4ba', 6)]), ...rad(-0.75, '#c2502c'), ...rad(0.42, '#2f6db0')],
  () => [...[-0.35, 0.35].flatMap((x) => [cy(x, 0, 0, 0.035, 0.035, 1.1, '#6d737b', 8), bx(x, 1.08, 0, 0.2, 0.3, 0.14, '#4c5259'), farbe(new T.SphereGeometry(0.1, 12, 8, 0, 6.29, 0, PI / 2).translate(x, 1.38, 0), '#4c5259'), bx(x, 1.24, 0.075, 0.12, 0.08, 0.01, '#9fc3a6')])],
  () => [bx(0, 0, 0, 1, 0.12, 1, '#8c1d22'), ...[-1, 1].flatMap((a) => [-1, 1].map((q) => bx(a * 0.46, 0.12, q * 0.46, 0.08, 2.2, 0.08, '#b3262a'))), ...[-1, 1].flatMap((a) => [0, 1, 2, 3].map((i) => bx(a * 0.46, 0.5 + i * 0.5, 0, 0.04, 0.05, 0.88, '#b3262a'))), bx(0, 0.12, -0.46, 0.88, 2.2, 0.03, '#b3262a'), bx(0, 2.3, 0, 1.06, 0.28, 1.06, '#8c1d22'), bx(0, 2.37, 0.535, 0.8, 0.14, 0.01, '#f4efe0'), bx(0, 1.05, -0.34, 0.34, 0.55, 0.16, '#17181b')],
  () => [bx(0, 0, 0, 2.2, 1, 1.4, '#2f5d46', 0, 'bretter'), ...[-1, 1].flatMap((a) => [-1, 1].map((q) => bx(a * 1.04, 1, q * 0.64, 0.08, 1.3, 0.08, '#24473a'))), bx(0, 1, -0.64, 2.1, 1.3, 0.05, '#24473a', 0, 'bretter'), bx(0, 2.3, 0, 2.6, 0.12, 1.9, '#24473a', 0, 'bretter'), ...[0, 1, 2, 3, 4, 5].map((i) => bx(-1.05 + i * 0.42, 2.1, 0.96, 0.4, 0.22, 0.03, i % 2 ? '#f4efe0' : '#2f5d46')), ...[0, 1, 2, 3, 4, 5, 6].map((i) => bx(-0.9 + i * 0.3, 1, 0.45, 0.24, 0.26, 0.05, ['#d2372c', '#e3b34a', '#2f6db0', '#e9eaec', '#c2502c', '#5c9c48', '#8a5ac0'][i])), ...[0, 1, 2, 3, 4].map((i) => bx(-0.8 + i * 0.4, 1.5, -0.6, 0.3, 0.4, 0.03, ['#e9eaec', '#e0486a', '#2f6db0', '#d9a62a', '#4a7c8c'][i]))],
  () => [bx(0, 0, 0, 0.9, 1.35, 0.42, '#5b6b60'), bx(0, 1.35, 0, 0.96, 0.05, 0.48, '#4c5a50'), bx(0, 0.1, 0.212, 0.01, 1.15, 0.01, '#2c332e'), ...[0, 1, 2, 3].map((i) => bx(-0.22, 0.95 + i * 0.06, 0.212, 0.3, 0.025, 0.01, '#2c332e')), bx(0.24, 0.55, 0.212, 0.26, 0.2, 0.006, '#e3b34a')],
  () => [...[-0.3, 0.3].map((x) => cy(x, 0, 0, 0.03, 0.03, 2.1, G1, 6)), bx(0, 0.85, 0, 0.72, 1.15, 0.06, '#24303c'), bx(0, 0.92, 0.035, 0.62, 1.0, 0.01, '#dfe8d8'), bx(-0.1, 1.2, 0.042, 0.03, 0.6, 0.005, '#c9302a'), bx(0.05, 1.35, 0.042, 0.4, 0.03, 0.005, '#2f6db0')],
  () => [cy(0, 0, 0, 0.16, 0.13, 1.1, '#2b2e33', 12), ku(0, 1.16, 0, 0.13, '#2b2e33', 0.7, 1), ...[-1, 1].flatMap((s) => [cy(s * 1.1, 0, 0, 0.1, 0.08, 0.9, '#2b2e33', 12), ku(s * 1.1, 0.94, 0, 0.09, '#2b2e33', 0.7, 1), ...[0, 1, 2, 3, 4, 5].map((i) => { const t = (i + 0.5) / 6; return ku(s * 1.1 * t, 0.84 - Math.sin(t * PI) * 0.2, 0, 0.035, '#6d737b', 1, 0); })])],
  () => [...[0, 1, 2].flatMap((i) => [bx(-0.5 + i * 0.5, 0, (i % 2) * 0.12, 0.42, 0.3 + (i % 2) * 0.1, 0.36, '#b08a5a'), bx(-0.5 + i * 0.5, 0.15, (i % 2) * 0.12, 0.06, 0.26, 0.365, '#d9c6a0')]), bx(-0.2, 0.32, 0.05, 0.36, 0.26, 0.3, '#a37c4c', 0.3), ku(0.95, 0.26, 0, 0.3, '#1c1e22', 0.9, 2), ku(1.0, 0.54, 0, 0.08, '#1c1e22', 1.2, 1)],
];
export const SORTEN = { zeitung: ZEITUNG, tonne: TONNE, bank: BANK, kuebel: KUEBEL, cafe: CAFE, hydrant: HYDRANT };
export const moebel = (art, n) => merge(SORTEN[art][n % SORTEN[art].length]());

// ------------------------------------------------------------ Zehn Hausformen: Dach und Fassade für einen Baukörper w x d x h. Alles bleibt über dem Grundriss.
const dachform = (pts, w, d, laengs) => { const s = new T.Shape(pts.map(([a, b]) => new T.Vector2(a * (laengs ? d : w), b))), g = new T.ExtrudeGeometry(s, { depth: laengs ? w : d, bevelEnabled: false }); g.translate(0, 0, -(laengs ? w : d) / 2); if (laengs) g.rotateY(PI / 2); return g; };
const pyr = (w, d, h, top = 0, n = 4) => { const g = new T.CylinderGeometry(top / Math.SQRT2, 1 / Math.SQRT2, h, n, 1).rotateY(PI / 4); g.scale(w, 1, d); return g.translate(0, h / 2, 0); };
const ZIEGEL = ['#8d4630', '#6e3a2c', '#4a4d54', '#5d6b5e', '#7a4a36', '#39404a'], ZFOTO = ['dachrot', 'dachrot', 'dachgrau', 'schindel', 'schindel', 'dachgrau'];
// Satteldach aus einem Stück: die senkrechten Giebel sind Putz statt Dachziegel
const giebel = (g, c) => { const a = g.attributes.aFo; if (!a) return g; const N = g.attributes.normal, f = g.attributes.color, k = new T.Color(c), p = Number(F('stadt', 'putz')); for (let i = 0; i < a.count; i++) if (Math.abs(N.getY(i)) < 0.05) { a.setX(i, p); f.setXYZ(i, k.r, k.g, k.b); } return g; };
export const HAEUSERFORMEN = 10;
export function hausform(n, w, d, h, s) {
  const l = [], zi = Math.floor(s * 97) % ZIEGEL.length, z = ZIEGEL[zi], zf = ZFOTO[zi], st = '#b8ae9b', q = Math.min(w, d), auf = (g, c, y = h, foto = null) => l.push(farbe(g.translate(0, y, 0), c, foto)), leiste = (y, t, a, c = st, foto = 'beton') => l.push(bx(0, y, 0, w + a, t, d + a, c, 0, foto));
  if (n === 0) { auf(dachform([[-0.53, 0], [0.53, 0], [0, q * 0.3]], w, d, w > d), z, h, zf); giebel(l[0], st); leiste(h - 0.3, 0.3, 0.7); for (const x of [-0.25, 0.28]) l.push(bx(x * w * 0.8, h + 1, x * d * 0.6, 0.9, q * 0.24, 0.7, '#8d5a45', 0, 'ziegelrot')); }              // Satteldach mit Kaminen
  if (n === 1) { auf(pyr(w + 0.6, d + 0.6, 3.6, 0.78), z, h, zf); auf(pyr(w * 0.78, d * 0.78, 1.2, 0.2), z, h + 3.6, zf); leiste(h - 0.35, 0.4, 0.9); for (let i = 0; i < 5; i++) for (const f of [-1, 1]) l.push(bx((i - 2) * w * 0.18, h + 0.6, f * (d / 2 - 0.35), 1.3, 1.9, 1.1, st, 0, 'putz'), bx((i - 2) * w * 0.18, h + 0.85, f * (d / 2 + 0.21), 0.9, 1.3, 0.03, '#1b2a36')); }   // Mansarde mit Gauben
  if (n === 2) { auf(pyr(w + 0.8, d + 0.8, q * 0.24), z, h, zf); leiste(h - 0.3, 0.3, 0.9); l.push(bx(w * 0.2, h + 0.8, d * 0.1, 0.9, q * 0.22, 0.9, '#8d5a45', 0, 'ziegelrot')); }                                                               // Walmdach
  if (n === 3) for (let i = 0; i < 3; i++) { const k = 0.8 - i * 0.2; l.push(bx(0, h + i * 2.4, 0, w * k, 2.4, d * k, ['#d9cfba', '#cdbfa6', '#c0b093'][i], 0, 'ziegelhell')); l.push(bx(0, h + i * 2.4 + 2.3, 0, w * k + 0.5, 0.2, d * k + 0.5, st, 0, 'beton')); for (let a = -2; a <= 2; a++) for (const f of [-1, 1]) l.push(bx(a * w * k * 0.18, h + i * 2.4 + 0.5, f * (d * k / 2 + 0.01), 1.1, 1.3, 0.04, '#22323f')); }   // Stufen nach oben
  if (n === 4) { const r = Math.min(3.2, q * 0.14); for (const [a, b] of [[-1, 1], [1, 1]]) { const x = a * (w / 2 - r * 0.9), y = b * (d / 2 - r * 0.9); l.push(cy(x, h, y, r, r, 2.6, '#e4dac5', 18, 'putz'), cy(x, h + 2.6, y, r * 1.12, r * 1.12, 0.3, st, 18, 'beton'), farbe(new T.SphereGeometry(r * 1.02, 18, 9, 0, 6.29, 0, PI / 2).scale(1, 1.15, 1).translate(x, h + 2.9, y), '#4f8a78', 'dachgrau'), cy(x, h + 2.9 + r * 1.1, y, 0.06, 0.03, 1.5, '#c9a24a', 6)); } leiste(h - 0.4, 0.45, 1); }                     // Ecktürme mit Kuppeln
  if (n === 5) { l.push(bx(0, h, 0, w * 0.86, 3, d * 0.86, '#2a4658')); l.push(bx(0, h + 3, 0, w * 0.92, 0.25, d * 0.92, '#aaa59a', 0, 'beton')); for (let i = -4; i <= 4; i++) for (const f of [-1, 1]) l.push(bx(i * w * 0.095, h, f * d * 0.432, 0.1, 3, 0.08, '#8f9296')); leiste(h - 0.2, 0.3, 0.5, '#aaa59a'); }                       // Glas-Penthouse
  if (n === 6) { const m = Math.max(2, Math.floor(w / 6)); for (let i = 0; i < m; i++) { const g = dachform([[-0.5, 0], [0.5, 0], [0.5, 2.6]], w / m, d * 0.98, false); l.push(farbe(g.translate((i + 0.5) * w / m - w / 2, h, 0), '#7c8288', 'wellblech')); l.push(farbe(new T.BoxGeometry(0.05, 2.1, d * 0.9).translate((i + 1) * w / m - w / 2 + 0.02, h + 1.25, 0), '#9fc3d6')); } leiste(h - 0.25, 0.3, 0.4, '#8d4630', 'ziegelrot'); }     // Fabrik mit Sägezahndach
  if (n === 7) { leiste(h - 0.5, 0.55, 1.6); leiste(h - 1.1, 0.3, 0.8); for (let i = 0; i < Math.floor(w / 1.2); i++) for (const f of [-1, 1]) l.push(bx(-w / 2 + 0.6 + i * 1.2, h - 0.8, f * (d / 2 + 0.42), 0.35, 0.35, 0.6, st, 0, 'beton')); l.push(farbe(dachform([[-0.18, 0], [0.18, 0], [0, 2]], w, 0.6, false).translate(0, h, d / 2 - 0.1), st, 'putz')); leiste(4.15, 0.35, 0.6); }     // Altbau mit Kranzgesims und Giebel
  if (n === 8) { const g = new T.CylinderGeometry(0.5, 0.5, 1, 20, 1, false, -PI / 2, PI).rotateX(-PI / 2).scale(w * 0.98, q * 0.34, d * 0.98); auf(g, '#5f8a80', h, 'fabrikblech'); leiste(h - 0.3, 0.35, 0.6); for (const f of [-1, 1]) l.push(farbe(new T.CircleGeometry(q * 0.13, 18, 0, PI).rotateY(f > 0 ? 0 : PI).translate(0, h + 0.1, f * d * 0.495), '#1b2a36')); }                                              // Tonnendach
  if (n === 9) { l.push(bx(0, h, 0, w * 0.42, 5, d * 0.42, '#e4dac5', 0, 'ziegelhell')); for (const f of [-1, 1]) l.push(farbe(new T.CircleGeometry(1.35, 24).rotateY(f > 0 ? 0 : PI).translate(0, h + 3, f * (d * 0.21 + 0.03)), '#f7f4e8'), bx(0, h + 3, f * (d * 0.21 + 0.05), 0.12, 1, 0.03, '#1b1e22'), bx(0.35, h + 2.95, f * (d * 0.21 + 0.05), 0.7, 0.1, 0.03, '#1b1e22')); auf(pyr(w * 0.46, d * 0.46, 4.6), '#4f8a78', h + 5, 'dachgrau'); leiste(h - 0.35, 0.4, 0.9); }   // Uhrturm
  return merge(l);
}
export const DACH_H = (n, q) => [q * 0.3, 4.8, q * 0.24, 7.4, 7.5, 3.3, 2.6, 2, q * 0.17, 9.6][n];
