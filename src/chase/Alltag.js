import { F, fotoAn, fotoEinbau, fotoGlsl, fotoKey } from '../utils/foto.js?v=20261231140354';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildShell, buildWheel, section, lerpT, seam, path, clean } from './CarLoft.js?v=20261231140354';
import { echtAn, echtAuto, uBild } from './Modelle.js?v=20261231140354';

// Alltagsautos für Verkehr und Parkplätze: gewölbte Karosserie, eigene Scheinwerfer, Grill, Fugen, Räder.
// Alles steckt in EINER Geometrie. Jede Ecke weiß, wie rau und wie metallisch sie ist (Lack, Glas, Gummi, Chrom) und ob sie zu einem Rad gehört.
const mitte = (a, b, t = 0.5) => a + (b - a) * t;
// steil = Dach geht bis hinten; kab = Kabine [hinten unten, hinten oben, vorn oben, vorn unten]
function form({ L: [z0, z1], W, R, A, sill, haube, g, heck = g, dach, kab: [hu, ho, vo, vu], steil, tw = 0.22, spur = W - tw / 2 - 0.035, rund = 0, ...rest }) {
  const hood = steil ? [[z0, g - 0.12], [z0 + 0.14, g - 0.02], [vu - 0.35, g]] : [[z0, heck - 0.09], [z0 + 0.2, heck], ...(hu - z0 > 0.5 ? [[hu + 0.05, mitte(heck, g, 0.7)]] : []), [vu - 0.35, g - 0.01]];
  hood.push([vu + 0.3, haube + 0.055], [z1 - 0.32, haube - 0.045 - rund], [z1 - 0.1, haube - 0.13 - rund], [z1, haube - 0.24 - rund]);
  const base = steil ? [[hu, 0.8], [ho, 0.88], [mitte(ho, vo), 0.895], [vo + 0.35, 0.87], [vu, 0.74]] : [[hu, 0.64], [ho - 0.2, 0.8], [mitte(ho, vo), 0.86], [vo + 0.4, 0.83], [vu, 0.7]];
  return { ...rest, L: [z0, z1], W, wheelR: R, wheelZ: A, track: spur, tyreW: [tw, tw], bulge: 0.022, haube: haube - rund,
    sill: [[z0, sill + 0.16], [z0 + 0.4, sill + 0.05], [0, sill], [z1 - 0.4, sill + 0.01], [z1, sill + 0.06]], hood, shoulder: hood.map(([z, y]) => [z, y - (z > z1 - 0.2 ? 0.05 : 0.065)]),
    width: [[z0, steil ? 0.9 : 0.86], [z0 + 0.2, 0.955], [A[1], 1], [0, 0.985], [A[0], 1], [z1 - 0.38, 0.955], [z1 - 0.14, 0.905], [z1, 0.85]],
    cab: { z: [hu, vu], h: [[hu, g + 0.01], [mitte(hu, ho), mitte(g, dach, 0.6)], [ho, dach - 0.045], [mitte(ho, vo), dach], [vo, dach - 0.025], [mitte(vo, vu), mitte(g, dach, 0.56)], [vu, g - 0.04]], base, top: steil ? 0.82 : 0.77, screen: vo + 0.03, rear: ho - 0.05, bpillar: steil ? mitte(ho, vo, 0.58) : mitte(ho, vo, 0.5), side: [mitte(hu, ho, steil ? 0.9 : 0.62), mitte(vo, vu, 0.5)] } };
}
export const TYPEN = [
  form({ n: 'Limousine', L: [-2.38, 2.36], W: 0.915, R: 0.335, A: [1.43, -1.38], sill: 0.21, haube: 0.92, g: 0.99, heck: 1.02, dach: 1.45, kab: [-1.78, -0.92, 0.2, 1.18], felge: 5, zwei: true }),
  form({ n: 'Kombi', L: [-2.4, 2.36], W: 0.915, R: 0.335, A: [1.43, -1.38], sill: 0.21, haube: 0.92, g: 1.0, dach: 1.49, kab: [-2.3, -1.85, 0.2, 1.18], steil: 1, reling: 1, felge: 7 }),
  form({ n: 'Geländewagen', L: [-2.32, 2.3], W: 0.96, R: 0.385, A: [1.42, -1.38], sill: 0.32, haube: 1.09, g: 1.16, dach: 1.73, kab: [-2.24, -1.86, 0.25, 1.12], steil: 1, tw: 0.25, reling: 1, schutz: 1, felge: 5, zwei: true }),
  form({ n: 'Kleinwagen', L: [-1.86, 1.84], W: 0.85, R: 0.305, A: [1.17, -1.17], sill: 0.2, haube: 0.94, g: 1.0, dach: 1.5, kab: [-1.79, -1.4, 0.28, 1.2], steil: 1, tw: 0.19, felge: 6 }),
  form({ n: 'Pickup', L: [-2.68, 2.6], W: 0.98, R: 0.41, A: [1.68, -1.55], sill: 0.42, haube: 1.14, g: 1.2, heck: 1.19, dach: 1.83, kab: [-0.98, -0.74, 0.6, 1.36], tw: 0.27, schutz: 1, pritsche: 1, felge: 6 }),
  form({ n: 'Familienvan', L: [-2.36, 2.36], W: 0.95, R: 0.34, A: [1.48, -1.42], sill: 0.24, haube: 1.03, g: 1.09, dach: 1.8, kab: [-2.28, -1.98, 0.68, 1.62], steil: 1, felge: 5 }),
  form({ n: 'Coupé', L: [-2.24, 2.28], W: 0.935, R: 0.345, A: [1.38, -1.32], sill: 0.17, haube: 0.8, g: 0.9, heck: 0.94, dach: 1.27, kab: [-1.88, -0.62, 0.08, 1.02], tw: 0.26, sport: 1, felge: 10, zwei: true }),
  form({ n: 'Kompakt', L: [-2.12, 2.1], W: 0.895, R: 0.325, A: [1.32, -1.3], sill: 0.2, haube: 0.92, g: 0.98, dach: 1.46, kab: [-2.05, -1.55, 0.2, 1.16], steil: 1, felge: 5 }),
  form({ n: 'Lieferwagen', L: [-2.72, 2.46], W: 1.0, R: 0.35, A: [1.6, -1.6], sill: 0.3, haube: 1.16, g: 1.24, dach: 2.02, kab: [0.12, 0.3, 0.98, 1.72], kasten: 2.42, felge: 0 }),
  form({ n: 'Alte Limousine', L: [-2.38, 2.36], W: 0.915, R: 0.335, A: [1.43, -1.38], sill: 0.21, haube: 0.92, g: 0.99, heck: 1.02, dach: 1.45, kab: [-1.78, -0.92, 0.2, 1.18], felge: 5, zwei: true }),
  form({ n: 'Klassiker', L: [-2.38, 2.36], W: 0.915, R: 0.335, A: [1.43, -1.38], sill: 0.21, haube: 0.92, g: 0.99, heck: 1.02, dach: 1.45, kab: [-1.78, -0.92, 0.2, 1.18], felge: 5, zwei: true }),
  form({ n: 'Stufenheck', L: [-2.38, 2.36], W: 0.915, R: 0.335, A: [1.43, -1.38], sill: 0.21, haube: 0.92, g: 0.99, heck: 1.02, dach: 1.45, kab: [-1.78, -0.92, 0.2, 1.18], felge: 5, zwei: true }),
  form({ n: 'Oldtimer-Jeep', L: [-2.32, 2.3], W: 0.96, R: 0.385, A: [1.42, -1.38], sill: 0.32, haube: 1.09, g: 1.16, dach: 1.73, kab: [-2.24, -1.86, 0.25, 1.12], steil: 1, tw: 0.25, reling: 1, schutz: 1, felge: 5, zwei: true }),
  form({ n: 'Doppelkabine', L: [-2.68, 2.6], W: 0.98, R: 0.41, A: [1.68, -1.55], sill: 0.42, haube: 1.14, g: 1.2, heck: 1.19, dach: 1.83, kab: [-0.98, -0.74, 0.6, 1.36], tw: 0.27, schutz: 1, pritsche: 1, felge: 6 }),
  form({ n: 'Koffer-Laster', L: [-2.72, 2.46], W: 1.0, R: 0.35, A: [1.6, -1.6], sill: 0.3, haube: 1.16, g: 1.24, dach: 2.02, kab: [0.12, 0.3, 0.98, 1.72], kasten: 2.42, felge: 0 }),
  form({ n: 'Holz-Kombi', L: [-2.4, 2.36], W: 0.915, R: 0.335, A: [1.43, -1.38], sill: 0.21, haube: 0.92, g: 1.0, dach: 1.49, kab: [-2.3, -1.85, 0.2, 1.18], steil: 1, reling: 1, felge: 7 }),
  form({ n: 'Croissant-Bus', L: [-2.72, 2.46], W: 1.0, R: 0.35, A: [1.6, -1.6], sill: 0.3, haube: 1.16, g: 1.24, dach: 2.02, kab: [0.12, 0.3, 0.98, 1.72], kasten: 2.42, felge: 0 }),
];
// Farbe, Rauheit, Metall
const STOFFE = {
  paint: [[1, 1, 1], 0.2, 0.32], glass: [[0.018, 0.026, 0.032], 0.04, 0.1], pillar: [[0.012, 0.013, 0.016], 0.16, 0.1], black: [[0.02, 0.021, 0.023], 0.62, 0], hole: [[0.005, 0.005, 0.006], 0.95, 0], chrome: [[0.72, 0.74, 0.78], 0.14, 1], rim: [[0.42, 0.44, 0.48], 0.28, 0.9], cap: [[0.2, 0.21, 0.23], 0.35, 0.6], disc: [[0.24, 0.24, 0.25], 0.4, 0.8],
  tyre: [[0.016, 0.016, 0.018], 0.9, 0], plate: [[0.8, 0.8, 0.76], 0.5, 0], linse: [[0.62, 0.68, 0.74], 0.06, 0.55], rot: [[0.42, 0.008, 0.012], 0.1, 0.05], gelb: [[0.8, 0.26, 0.02], 0.15, 0], seat: [[0.05, 0.052, 0.06], 0.85, 0], haut: [[0.55, 0.33, 0.22], 0.7, 0], hemd: [[0.09, 0.14, 0.26], 0.85, 0], holz: [[0.3, 0.17, 0.08], 0.8, 0],
  head: [[2.3, 2.25, 2.05], 0.3, 0], tail: [[2.0, 0.05, 0.05], 0.3, 0],
};
const rbox = (w, h, d, r = 0.02) => { r = Math.min(r, w / 2.01, h / 2.01); const s = new THREE.Shape(), a = w / 2, b = h / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 2 }).translate(0, 0, -d / 2); };

// Fläche, die genau auf der Karosserie liegt (beide Seiten): Scheinwerfer, Rückleuchten, Schutzleisten
function fleck(P, z0, z1, v0, v1, off = 0.006, nz = 6, nv = 4, rand = null) {
  const pos = [], ix = [];
  for (const s of [1, -1]) {
    const o = pos.length / 3;
    for (let i = 0; i <= nz; i++) for (let j = 0; j <= nv; j++) {
      const a = i / nz, z = z0 + (z1 - z0) * a, [lo, hi] = rand ? rand(a) : [0, 1], v = v0 + (v1 - v0) * (lo + (hi - lo) * j / nv), [x, y] = section(P, z, v), [x1, y1] = section(P, z, Math.min(1, v + 0.01)); let nx = y1 - y, ny = x - x1; const l = Math.hypot(nx, ny) || 1; pos.push(s * (x + nx / l * off), y + ny / l * off, z);
    }
    for (let i = 0; i < nz; i++) for (let j = 0; j < nv; j++) { const a = o + i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1; s > 0 ? ix.push(a, b, c, b, d, c) : ix.push(a, c, b, b, c, d); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); return clean(g);
}

// k = Typ, fein: 2 nah, 1 Parkplatz, 0 weit weg. licht = Leuchten einzeln zurückgeben (Verkehr), innen = Fahrer und Sitze (Glas einzeln)
export function alltag(k, fein = 2, { licht = false, innen = false, taxi = false } = {}) {
  const P = TYPEN[k], [zr, zf] = P.L, W = P.W, C = P.cab, D = [0.17, 0.2, 0.46][fein], B = buildShell(P, D), raeder = [];
  B.hole.forEach((g, i) => { if (i % 2) return; const p = g.attributes.position, n = g.attributes.normal; for (let t = 0; t < p.count; t += 3) for (const a of [p, n]) for (let k = 0; k < 3; k++) { const q = a.array[t * 3 + 3 + k]; a.array[t * 3 + 3 + k] = a.array[t * 3 + 6 + k]; a.array[t * 3 + 6 + k] = q; } for (let t = 0; t < n.array.length; t++) n.array[t] *= -1; });   // Radkasten von innen sichtbar
  const add = (m, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const n = clean(g); if (rx || ry || rz) n.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))); (B[m] ||= []).push(n.translate(x, y, z)); }, both = (f) => { f(1); f(-1); };
  const at = (z, v) => section(P, z, v), H = (z) => lerpT(P.hood, z), fuge = (l, n = 8, w = 0.01) => (B.hole ||= []).push(seam(P, path(l, n), w));
  const kopf = licht ? 'head' : 'linse', schluss = licht ? 'tail' : 'rot', [fx, fy] = at(zf, 0.3), f0 = at(zf, 0)[1], fh = H(zf) - f0, [bx, ] = at(zr, 0.5), r0 = at(zr, 0)[1], rh = H(zr) - r0;
  // Räder
  both((s) => P.wheelZ.forEach((z) => {
    const w = !fein ? { tyre: [new THREE.CylinderGeometry(P.wheelR, P.wheelR, P.tyreW[0], 12).rotateZ(Math.PI / 2)], rim: [new THREE.CircleGeometry(P.wheelR * 0.7, 10).rotateY(s * Math.PI / 2).translate(s * (P.tyreW[0] / 2 + 0.006), 0, 0)] } : buildWheel(P.wheelR, P.tyreW[0], s, { spokes: P.felge || 5, twin: !!P.zwei && fein > 1, detail: fein > 1 ? 0.52 : 0.34, rr: P.schutz ? 0.68 : 0.73 });
    if (!P.felge && fein) w.black = [new THREE.CylinderGeometry(P.wheelR * 0.66, P.wheelR * 0.66, 0.02, 18).rotateZ(Math.PI / 2).translate(s * P.tyreW[0] * 0.36, 0, 0)];
    for (const [m, l] of Object.entries(w)) for (const q of l) { const n = clean(q).translate(s * P.track, P.wheelR, z); n.rad = [z, P.wheelR]; (B[m] ||= []).push(n); raeder.push(n); }
  }));
  // Leuchten: vorn um die Ecke gezogen, hinten um die Ecke
  const sp = P.sport, hoch = P.schutz || P.kasten;
  if (fein) { (B.black ||= []).push(fleck(P, zf - (sp ? 0.5 : 0.44), zf - 0.008, 0.43, sp ? 0.6 : 0.645, 0.005, 7, 4, (a) => [0.42 * (1 - a), 1 - 0.12 * a])); (B.linse ||= []).push(fleck(P, zf - (sp ? 0.42 : 0.35), zf - 0.02, 0.47, sp ? 0.575 : 0.615, 0.013, 6, 3, (a) => [0.42 * (1 - a), 1 - 0.1 * a])); (B[kopf] ||= []).push(fleck(P, zf - (sp ? 0.4 : 0.33), zf - 0.02, sp ? 0.555 : 0.592, sp ? 0.572 : 0.61, 0.019, 6, 1)); }
  both((s) => {
    const lh = fh * (sp ? 0.16 : 0.24), ly = f0 + fh * 0.72;
    if (!fein) add(kopf, rbox(fx * 0.3, lh * 0.7, 0.03, 0.025), s * fx * 0.74, ly, zf + 0.02, -0.12, s * 0.3);
    else { add('linse', rbox(fx * 0.36, lh, 0.03, 0.025), s * fx * 0.74, ly, zf + 0.02, -0.12, s * 0.3); add(kopf, rbox(fx * 0.33, 0.014, 0.02, 0.005), s * fx * 0.74, ly + lh * 0.36, zf + 0.03, -0.12, s * 0.3); for (const e of [0.64, 0.83]) { const r = Math.min(0.044, lh * 0.34), z = zf + 0.052 - (e - 0.74) * fx * 0.31; add('black', new THREE.CylinderGeometry(r * 1.25, r * 1.25, 0.02, 14).rotateX(Math.PI / 2), s * fx * e, ly - lh * 0.08, z - 0.012, 0, s * 0.3); add(kopf, new THREE.CylinderGeometry(r, r, 0.02, 14).rotateX(Math.PI / 2), s * fx * e, ly - lh * 0.08, z - 0.004, 0, s * 0.3); } }
    if (fein) { add('black', rbox(fx * 0.4, fh * (sp ? 0.22 : 0.3), 0.03, 0.03), s * fx * 0.74, f0 + fh * 0.72, zf + 0.012, -0.12, s * 0.3); add('gelb', rbox(fx * 0.3, 0.012, 0.02, 0.004), s * fx * 0.74, f0 + fh * 0.57, zf + 0.036, -0.12, s * 0.3); add('linse', new THREE.CylinderGeometry(0.036, 0.036, 0.02, 12).rotateX(Math.PI / 2), s * fx * 0.8, f0 + fh * 0.2, zf + 0.018); }
  });
  if (P.steil || P.kasten) both((s) => { const y = P.kasten ? r0 + rh * 0.8 : H(zr) + 0.02, h = P.kasten ? 0.3 : 0.26; add(schluss, rbox(0.12, h, 0.05, 0.03), s * (bx - 0.075), y, zr + 0.01, 0, s * -0.25); if (fein) add('linse', rbox(0.1, 0.05, 0.05, 0.015), s * (bx - 0.075), y - h * 0.36, zr + 0.002, 0, s * -0.25); });
  else { (B[schluss] ||= []).push(fleck(P, zr + 0.012, zr + (sp ? 0.34 : 0.26), 0.44, 0.6, 0.009, 5, 3, (a) => [0.25 * a, 1 - 0.3 * a])); both((s) => { add(schluss, rbox(bx * 0.44, rh * 0.2, 0.03, 0.02), s * bx * 0.72, r0 + rh * 0.74, zr - 0.02, 0, s * -0.12); if (fein) add('linse', rbox(bx * 0.14, rh * 0.09, 0.03, 0.01), s * bx * 0.6, r0 + rh * 0.73, zr - 0.026, 0, s * -0.12); }); if (sp) add(schluss, rbox(bx * 1.2, 0.02, 0.03, 0.006), 0, r0 + rh * 0.76, zr - 0.028); }
  // Kühlergrill mit Lamellen, Stoßstangen, Kennzeichen
  add('hole', rbox(fx * 0.98, fh * (hoch ? 0.4 : 0.24), 0.04, 0.03), 0, f0 + fh * 0.68, zf + 0.018); add('black', rbox(fx * 1.3, fh * 0.22, 0.06, 0.03), 0, f0 + fh * 0.2, zf + 0.012);
  if (fein) { for (let i = 0; i < (fein > 1 ? 4 : 3); i++) add(sp ? 'black' : 'chrome', rbox(fx * 0.92, 0.009, 0.02, 0.003), 0, f0 + fh * (hoch ? 0.54 + i * 0.09 : 0.6 + i * 0.055), zf + 0.036); add('chrome', new THREE.CylinderGeometry(0.036, 0.036, 0.02, 16).rotateX(Math.PI / 2), 0, f0 + fh * 0.7, zf + 0.045); }
  add('black', rbox(bx * 1.66, 0.13, 0.08, 0.03), 0, r0 + 0.06, zr + 0.0); add('plate', rbox(0.5, 0.11, 0.012, 0.008), 0, f0 + fh * 0.37, zf + 0.045); add('plate', rbox(0.5, 0.11, 0.012, 0.008), 0, r0 + rh * (P.steil ? 0.6 : 0.42), zr - 0.045);
  if (P.steil && fein) { add('chrome', rbox(0.5, 0.022, 0.02, 0.006), 0, r0 + rh * 0.74, zr - 0.042); add('black', rbox(W * 1.2, 0.03, 0.2, 0.01), 0, lerpT(C.h, C.rear + 0.1) + 0.02, C.rear - 0.02, 0.12); }
  if (fein) {
    // Fugen, Griffe, Spiegel, Schweller, Scheibenwischer
    const v = C.side[1] - 0.02, m = C.bpillar, h = P.steil || P.pritsche ? Math.max(m - 0.95, P.wheelZ[1] + P.wheelR * 0.75) : m - 0.8; fuge([[v, 0.5], [v + 0.05, 0.3], [v, 0.07]]); if (!P.kasten) { fuge([[m, 0.52], [m, 0.07]]); if (!sp && !P.pritsche) fuge([[h - 0.05, 0.5], [h, 0.34], [h + 0.16, 0.07]]); }
    fuge([[C.z[1] + 0.02, 0.67], [zf - 0.3, 0.67], [zf - 0.1, 0.76]]); if (!P.steil && !P.kasten && !P.pritsche) fuge([[C.z[0] + 0.02, 0.68], [zr + 0.12, 0.68], [zr + 0.05, 0.78]]);
    if (fein > 1) { fuge([[P.wheelZ[0] - P.wheelR - 0.12, 0.245], [P.wheelZ[1] + P.wheelR + 0.12, 0.245]], 8, 0.016); fuge([[zf - 0.02, 0.36], [P.wheelZ[0] + P.wheelR + 0.07, 0.36]], 4); fuge([[zr + 0.02, 0.36], [P.wheelZ[1] - P.wheelR - 0.07, 0.36]], 4); }
    for (const z of P.kasten ? [m + 0.12] : sp ? [m + 0.16] : [m + 0.16, h + 0.2]) both((s) => { const [x, y] = at(z, 0.44); add(sp ? 'paint' : 'chrome', rbox(0.028, 0.026, 0.17, 0.008), s * (x + 0.012), y, z); });
    both((s) => { const z = C.side[1] - 0.04, y = H(z) + 0.12, x = W * 0.985; add('black', new THREE.BoxGeometry(0.15, 0.03, 0.06), s * (x - 0.1), y - 0.05, z, 0, 0, s * 0.35); const q = new THREE.SphereGeometry(0.1, 10, 7).scale(1.0, 0.72 * (P.kasten ? 1.9 : 1), 0.7); add(P.kasten ? 'black' : 'paint', q, s * x, y, z); add('glass', new THREE.CircleGeometry(0.066, 12).scale(1.1, P.kasten ? 1.6 : 0.8, 1), s * x, y, z - 0.072, 0, Math.PI); });
    both((s) => add('black', rbox(0.05, 0.075, P.wheelZ[0] - P.wheelZ[1] - P.wheelR * 2 - 0.2, 0.01), s * W * 0.955, lerpT(P.sill, 0) + 0.02, 0)); const wy = (z) => lerpT(C.h, z);
    { const a = C.z[1] - 0.13, b = mitte(C.screen, C.z[1], 0.45), n = Math.atan2(wy(b) - wy(a), a - b); for (const x of [-0.42, 0.12]) add('hole', new THREE.BoxGeometry(0.016, 0.012, 0.5), x, mitte(wy(a), wy(b)) + 0.028, mitte(a, b), n, x < 0 ? 0.75 : 0.85); }
    add('hole', new THREE.CylinderGeometry(0.004, 0.007, 0.2, 5), 0, wy(C.rear + 0.25) + 0.09, C.rear + 0.2, -0.7); both((s) => (sp || s > 0) && add('chrome', new THREE.CylinderGeometry(0.035, 0.035, 0.14, 12, 1, true).rotateX(Math.PI / 2), s * W * 0.58, r0 + 0.0, zr - 0.02));
  }
  if (P.schutz && fein) for (const z of P.wheelZ) (B.black ||= []).push(...[1, -1].map((s) => new THREE.TorusGeometry(P.wheelR + 0.075, 0.035, 5, 16, Math.PI).rotateY(Math.PI / 2).scale(0.7, 1, 1).translate(s * (W + 0.018), P.wheelR, z)));
  if (P.reling && fein) both((s) => add('chrome', rbox(0.03, 0.035, C.screen - C.rear - 0.25, 0.01), s * W * 0.66, lerpT(C.h, mitte(C.rear, C.screen)) + 0.02, mitte(C.rear, C.screen)));
  if (P.pritsche) { const a = zr + 0.1, b = C.z[0] - 0.05, y = H(mitte(a, b)); add('hole', new THREE.BoxGeometry(W * 1.52, 0.03, b - a), 0, y + 0.012, mitte(a, b)); both((s) => add('black', rbox(0.07, 0.07, b - a, 0.02), s * W * 0.82, y + 0.03, mitte(a, b))); add('black', rbox(W * 1.66, 0.07, 0.06, 0.02), 0, y + 0.03, a - 0.02); add('black', rbox(W * 1.5, 0.36, 0.05, 0.02), 0, y + 0.2, b + 0.03); if (fein) add('holz', new THREE.BoxGeometry(0.7, 0.3, 0.6), 0.2, y + 0.16, b - 0.5); }
  if (P.kasten) {   // Aufbau hinter dem Fahrerhaus
    const a = zr + 0.02, b = C.z[0] + 0.3, y = 1.02, h = P.kasten - y, g = rbox(W * 1.95, h, b - a, 0.12), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = Math.max(0, (p.getY(i) + h / 2) / h); p.setX(i, p.getX(i) * (1 - 0.07 * t * t)); if (p.getZ(i) > 0) p.setZ(i, p.getZ(i) - 0.16 * t * t); } g.computeVertexNormals(); add('paint', g, 0, y + h / 2, mitte(a, b));
    if (fein) { add('hole', new THREE.BoxGeometry(0.012, h * 0.9, 0.014), 0, y + h / 2, a - 0.004); both((s) => { add('glass', rbox(0.56, 0.42, 0.02, 0.05), s * 0.42, y + h * 0.66, a - 0.006); add('hole', new THREE.BoxGeometry(0.014, 0.02, 1.5), s * W * 0.985, y + h * 0.42, -1.0); add('hole', new THREE.BoxGeometry(0.014, h * 0.75, 0.012), s * W * 0.978, y + h * 0.42, -0.28); }); }
  }
  if (taxi) { const y = lerpT(C.h, mitte(C.rear, C.screen)); add('hole', rbox(0.62, 0.05, 0.2, 0.02), 0, y + 0.03, mitte(C.rear, C.screen)); add('plate', rbox(0.54, 0.13, 0.14, 0.03), 0, y + 0.115, mitte(C.rear, C.screen)); }
  if (innen) {   // durch die Scheiben sieht man Sitze, Lenkrad und Fahrer
    const sy = H(0) - 0.24, z = C.bpillar + 0.34; add('seat', new THREE.BoxGeometry(W * 1.5, 0.03, C.z[1] - C.z[0] - 0.55), 0, H(0) - 0.13, mitte(C.z[0], C.z[1])); add('seat', rbox(W * 1.4, 0.13, 0.34, 0.05), 0, H(C.z[1] - 0.45) - 0.03, C.z[1] - 0.5);
    both((s) => { add('seat', rbox(0.44, 0.6, 0.12, 0.06), s * 0.36, sy + 0.32, z - 0.24, -0.2); add('seat', rbox(0.22, 0.14, 0.08, 0.04), s * 0.36, sy + 0.66, z - 0.31, -0.15); }); if (!sp && !P.pritsche && !P.kasten) add('seat', rbox(W * 1.25, 0.5, 0.14, 0.06), 0, sy + 0.26, z - 1.08, -0.2);
    const wer = (m, ...a) => { add(m, ...a); B[m][B[m].length - 1].rad = [0, -1]; };   // Teile des Fahrers: lassen sich ausblenden
    wer('hemd', new THREE.CapsuleGeometry(0.16, 0.26, 3, 10).scale(1.2, 1, 0.8), 0.36, sy + 0.28, z - 0.06, -0.12); wer('haut', new THREE.SphereGeometry(0.1, 12, 9).scale(0.9, 1.15, 1), 0.36, sy + 0.62, z - 0.06); wer('hole', new THREE.SphereGeometry(0.107, 12, 7, 0, Math.PI * 2, 0, 1.45).scale(0.93, 1.1, 1.03), 0.36, sy + 0.64, z - 0.085, -0.3); add('hole', new THREE.TorusGeometry(0.17, 0.016, 6, 18), 0.36, sy + 0.3, z + 0.42, -0.4); both((s) => wer('hemd', new THREE.CapsuleGeometry(0.045, 0.34, 2, 6), 0.36 + s * 0.17, sy + 0.32, z + 0.18, 1.25));
  }
  const teile = (namen, nicht) => { const l = []; for (const [m, gs] of Object.entries(B)) { if (namen ? !namen.includes(m) : nicht.includes(m)) continue; const [c, r, me] = STOFFE[m]; for (const g0 of gs) { const g = clean(g0), n = g.attributes.position.count, f = new Float32Array(n * 3), s = new Float32Array(n * 4); for (let i = 0; i < n; i++) { f.set(c, i * 3); s[i * 4] = r; s[i * 4 + 1] = me; if (g0.rad) { s[i * 4 + 2] = g0.rad[0]; s[i * 4 + 3] = g0.rad[1]; } } g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(f, 3)); g.setAttribute('aStoff', new THREE.BufferAttribute(s, 4)); l.push(g); } } return l.length ? mergeGeometries(l) : null; };
  const lampen = ['head', 'tail'], extra = [...lampen, ...(innen ? ['glass'] : [])]; return { auto: teile(null, extra), licht: licht ? teile(lampen) : null, glas: innen ? teile(['glass']) : null };
}

// Lack: weiße Ecken bekommen die Wagenfarbe, unten setzt sich Straßenstaub ab. rollt = Räder drehen sich (aRoll je Auto)
export function autoLack({ rollt = false, ...o } = {}) {
  const echt = echtAn();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 1.25, ...o });
  m.onBeforeCompile = (s) => {
    const fo = fotoAn('stadt');
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aStoff;\nvarying vec3 vSt;\nvarying vec3 vOrt, vOrn;\n${echt ? 'varying vec2 vAU; flat varying float vAB;\n' : ''}${rollt ? 'attribute vec3 aRoll;\nvec3 lenk(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }\nvec3 dreh(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }' : ''}`)
      .replace('#include <color_vertex>', 'vColor = color;\nvSt = vec3(fract(aStoff.x), aStoff.y, 0.0);\n' + (echt ? 'vAU = uv; vAB = floor(aStoff.x);\n' : '') + '#ifdef USE_INSTANCING_COLOR\nif (min(color.r, min(color.g, color.b)) > 0.999) { vColor = instanceColor; vSt.z = 1.0; }\n#endif')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvOrt = position; vOrn = normal;${rollt ? '\nif (aStoff.w > 0.0) { vec3 q = vec3(0.0, aStoff.w, aStoff.z); transformed = dreh(transformed - q, aRoll.x); if (aStoff.z > 0.0) { vec3 m = vec3(sign(position.x) * 0.79, 0.0, 0.0); transformed = lenk(transformed - m, aRoll.y) + m; } transformed += q; }\nif (aStoff.w < 0.0 && aRoll.z > 0.5) transformed = vec3(0.0, 0.5, 0.0);' : ''}`);
    if (rollt) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif (aStoff.w > 0.0) { objectNormal = dreh(objectNormal, aRoll.x); if (aStoff.z > 0.0) objectNormal = lenk(objectNormal, aRoll.y); }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSt;\nvarying vec3 vOrt, vOrn;${echt ? '\nvarying vec2 vAU; flat varying float vAB; uniform sampler2DArray uAB;' : ''}${fo ? '\n' + fotoGlsl('stadt') : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
${echt ? 'diffuseColor.rgb *= mix(vec3(1.0), texture(uAB, vec3(vAU, max(vAB - 1.0, 0.0))).rgb, step(0.5, vAB));' : ''}
float staub = smoothstep(0.62, 0.2, vOrt.y + 0.07 * sin(vOrt.z * 5.0) * sin(vOrt.z * 13.0 + 1.0)) * 0.34 * step(vSt.x, 0.85), kratz = 0.0;
${fo ? `if (uFA > 0.5) {   // ohne Verzweigung rechnen, sonst stürzt der Grafiktreiber beim Übersetzen ab
    float la = step(0.5, vSt.z), gu = (1.0 - la) * step(${echt ? 0.82 : 0.7}, vSt.x), wv = length(vViewPosition), nahe = 1.0 - smoothstep(14.0, 34.0, wv), sch = 1.0 - smoothstep(3.0, 8.0, wv);
    fotoWelt(vOrt, vOrn); int nr = la > 0.5 ? ${F('stadt', 'putzkaputt')} : ${F('stadt', 'gummimatte')}; vec3 d = foto(vec3(1.0), nr, la > 0.5 ? 1.7 : 0.42, 1.0, 1.0);
    // Lack: Flocken, Dreck mit echtem Muster, feine Kratzer; jedes Auto verschieden sauber
    float eig = fract(dot(vColor, vec3(17.3, 41.7, 23.9))), mu = clamp(1.6 - dot(d, vec3(0.42)), 0.0, 1.4), hoch = smoothstep(0.95, 0.18, vOrt.y);
    staub = mix(staub, clamp((0.12 + 0.6 * eig * eig) * (0.03 + hoch * hoch) * (0.25 + mu), 0.0, 0.6), la); vec3 q = floor(vOrt * 330.0);
    kratz = la * smoothstep(0.83, 0.9, fNs(vec2(fQ.x * 3.0, fQ.y * 95.0 + fQ.x * 4.0))) * smoothstep(0.55, 0.75, fNs(fQ * 3.3 + eig * 40.0)) * eig * (1.0 - smoothstep(2.0, 6.0, wv));
    diffuseColor.rgb *= 1.0 + la * (fHs(q.xy + q.z * 7.1) - 0.5) * 0.1 * sch; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42), kratz * 0.16);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * d, vec3(0.13, 0.115, 0.095), 0.3 * smoothstep(0.5, 0.05, vOrt.y)), gu);   // Reifen und Kunststoff
    fWN *= gu * nahe; fR = -1.0; }` : ''}
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.14, 0.12), staub);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vSt.x * (1.0 - 0.45 * vSt.z), 0.8, max(staub, kratz * 0.6));').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSt.y * (1.0 - staub);');
    if (echt) s.uniforms.uAB = uBild;
    if (fo) fotoEinbau(s, 'stadt', { glanz: false, lokal: true });
  };
  m.customProgramCacheKey = () => `alltag${rollt ? 1 : 0}${echt ? 'E' : ''}${fotoAn('stadt') ? fotoKey('stadt') : ''}`; return m;
}
// alte Sortennummern der Parkplätze (Varianten.js) auf die neuen Formen: Cabrio und Oldtimer werden Coupé und Kompakt
const VON = [0, 1, 2, 3, 13, 5, 6, 9, 7, 16], P1 = new Map();
export const sorteVon = (n) => VON[n] ?? 0;
export function parkauto(n, fein = 1) { const e = echtAuto(VON[n] ?? 0, fein); if (e) return e.auto; const k = `${VON[n] ?? 0}-${fein}`; if (!P1.has(k)) P1.set(k, alltag(VON[n] ?? 0, fein).auto); return P1.get(k); }
export const ALLTAG_LACK = ['#eceef0', '#eceef0', '#d9dcdf', '#aeb4ba', '#7f868e', '#50565e', '#50565e', '#16181c', '#16181c', '#1d3157', '#2b5c93', '#8f1a20', '#b8232a', '#24483a', '#5d4a3a', '#cdbf9f', '#c76a1c'];
