import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Karosserie als gewölbte Fläche (Querschnitte entlang des Autos, wie beim echten Autodesign) statt gestreckter Klötze.
// Jede Form kommt aus Tabellen: Höhe Haube/Heck, Schulterlinie, Breite, Kotflügel-Beulen, Radausschnitte, Glaskuppel.

export const lerpT = (T, z) => {              // weiche Tabelle [[z, wert], …]
  if (z <= T[0][0]) return T[0][1];
  const n = T.length - 1;
  if (z >= T[n][0]) return T[n][1];
  let i = 0; while (z > T[i + 1][0]) i++;
  const [z0, a] = T[i], [z1, b] = T[i + 1], h = z1 - z0, t = (z - z0) / h;
  const m = (k) => (k <= 0 || k >= n ? 0.6 * (T[Math.min(n, k + 1)][1] - T[Math.max(0, k - 1)][1]) / (T[Math.min(n, k + 1)][0] - T[Math.max(0, k - 1)][0]) : (T[k + 1][1] - T[k - 1][1]) / (T[k + 1][0] - T[k - 1][0]));
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * h * m(i) + (-2 * t3 + 3 * t2) * b + (t3 - t2) * h * m(i + 1);
};
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const gauss = (x, s) => Math.exp(-(x * x) / (s * s));

const GT = {
  L: [-2.24, 2.26], W: 0.985, wheelR: 0.345, wheelZ: [1.38, -1.36], track: 0.83, tyreW: [0.27, 0.33],
  sill: [[-2.24, 0.34], [-1.9, 0.24], [0, 0.17], [1.9, 0.17], [2.26, 0.2]],
  hood: [[-2.24, 0.86], [-1.95, 0.93], [-1.5, 0.93], [-0.6, 0.86], [0.8, 0.84], [1.4, 0.765], [1.9, 0.66], [2.26, 0.5]],
  shoulder: [[-2.24, 0.8], [-1.95, 0.88], [-1.4, 0.93], [-0.7, 0.83], [0.2, 0.79], [0.9, 0.8], [1.38, 0.825], [1.85, 0.69], [2.26, 0.46]],
  width: [[-2.24, 0.84], [-2.05, 0.93], [-1.4, 1], [-0.6, 0.955], [0.5, 0.945], [1.38, 0.99], [1.9, 0.9], [2.12, 0.79], [2.26, 0.66]],
  bulge: 0.05,
  cab: { z: [-1.72, 0.98], h: [[-1.72, 0.9], [-1.2, 1.09], [-0.7, 1.215], [-0.25, 1.255], [0.1, 1.235], [0.45, 1.1], [0.98, 0.83]], base: [[-1.72, 0.52], [-1.1, 0.7], [-0.3, 0.76], [0.5, 0.74], [0.98, 0.6]], top: 0.72, screen: 0.1, rear: -0.75, bpillar: -0.62, side: [-1.12, 0.5] },
};
// Neon GT: flacher Keil, Kabine weit vorne, breite Hüften
const HYPER = {
  L: [-2.26, 2.36], W: 1.02, wheelR: 0.35, wheelZ: [1.38, -1.36], track: 0.86, tyreW: [0.28, 0.36], roof: 'pillar',
  sill: [[-2.26, 0.4], [-1.95, 0.27], [0, 0.15], [1.9, 0.15], [2.36, 0.17]],
  hood: [[-2.26, 0.87], [-2.0, 0.945], [-1.5, 0.93], [-0.6, 0.84], [0.8, 0.77], [1.38, 0.73], [1.9, 0.56], [2.2, 0.42], [2.36, 0.33]],
  shoulder: [[-2.26, 0.85], [-1.95, 0.93], [-1.4, 0.955], [-0.7, 0.81], [0.2, 0.72], [0.9, 0.75], [1.38, 0.825], [1.85, 0.64], [2.2, 0.43], [2.36, 0.31]],
  width: [[-2.26, 0.9], [-2.05, 0.96], [-1.4, 1], [-0.6, 0.93], [0.3, 0.9], [1.38, 0.985], [1.9, 0.93], [2.2, 0.84], [2.36, 0.72]],
  bulge: 0.06,
  cab: { z: [-1.95, 1.32], h: [[-1.95, 0.93], [-1.4, 1.03], [-0.7, 1.125], [-0.2, 1.155], [0.15, 1.125], [0.6, 0.99], [1.32, 0.72]], base: [[-1.95, 0.36], [-1.2, 0.58], [-0.3, 0.74], [0.5, 0.72], [1.32, 0.5]], top: 0.68, screen: 0.12, rear: -0.7, bpillar: -0.5, side: [-0.98, 0.66] },
};
const SEDAN = {
  L: [-2.42, 2.4], W: 0.92, wheelR: 0.335, wheelZ: [1.45, -1.42], track: 0.79, tyreW: [0.23, 0.23],
  sill: [[-2.42, 0.38], [-2, 0.27], [0, 0.2], [2, 0.21], [2.4, 0.26]],
  hood: [[-2.42, 0.93], [-2.2, 1.0], [-1.6, 1.02], [0.9, 0.98], [1.5, 0.93], [2.1, 0.84], [2.4, 0.66]],
  shoulder: [[-2.42, 0.86], [-2.1, 0.95], [-1.4, 0.98], [0, 0.93], [1.45, 0.92], [2.0, 0.82], [2.4, 0.6]],
  width: [[-2.42, 0.86], [-2.2, 0.95], [-1.4, 1], [0, 0.985], [1.45, 1], [2.0, 0.93], [2.25, 0.84], [2.4, 0.74]],
  bulge: 0.02,
  cab: { z: [-1.75, 1.2], h: [[-1.75, 0.99], [-1.35, 1.22], [-0.95, 1.4], [-0.3, 1.45], [0.2, 1.43], [0.6, 1.27], [1.2, 0.95]], base: [[-1.75, 0.6], [-1.2, 0.77], [0, 0.81], [0.7, 0.79], [1.2, 0.68]], top: 0.74, screen: 0.22, rear: -0.98, bpillar: -0.25, side: [-1.25, 0.72] },
};
const SUV = {
  L: [-2.46, 2.46], W: 1.0, wheelR: 0.41, wheelZ: [1.52, -1.5], track: 0.86, tyreW: [0.29, 0.29],
  sill: [[-2.46, 0.5], [-2, 0.4], [0, 0.36], [2, 0.38], [2.46, 0.44]],
  hood: [[-2.46, 1.16], [-2.2, 1.24], [0.9, 1.24], [1.6, 1.19], [2.2, 1.12], [2.46, 0.96]],
  shoulder: [[-2.46, 1.1], [-2.2, 1.17], [0, 1.16], [1.5, 1.15], [2.15, 1.06], [2.46, 0.88]],
  width: [[-2.46, 0.92], [-2.3, 0.98], [0, 0.99], [1.5, 1], [2.2, 0.95], [2.46, 0.84]],
  bulge: 0.035,
  cab: { z: [-2.38, 1.35], h: [[-2.38, 1.2], [-2.24, 1.62], [-2.05, 1.86], [-0.6, 1.92], [0.3, 1.89], [0.75, 1.68], [1.35, 1.2]], base: [[-2.38, 0.8], [-2, 0.88], [0, 0.9], [0.9, 0.88], [1.35, 0.76]], top: 0.84, screen: 0.38, rear: -2.12, bpillar: -0.2, side: [-1.95, 0.86] },
};
export const SHAPES = { gt: HYPER, coupe: GT, interceptor: GT, police: SEDAN, swat: SUV, sedan: SEDAN, suv: SUV };

// Halber Querschnitt an Stelle z: von der Schwellerkante unten (v = 0) bis zur Mitte oben (v = 1)
export function section(P, z, v) {
  const w = P.W * lerpT(P.width, z), yh = lerpT(P.hood, z), ys = Math.min(lerpT(P.shoulder, z), yh + 0.07);
  let y0 = lerpT(P.sill, z), arch = 0;
  const ra = P.wheelR + 0.055;
  for (const zc of P.wheelZ) { const d = z - zc; if (Math.abs(d) < ra) y0 = Math.max(y0, P.wheelR + Math.sqrt(ra * ra - d * d)); arch = Math.max(arch, gauss(d, 0.52)); }
  const H = ys - 0.24;
  // Stützpunkte: x-Anteil, Höhe
  const B = P.bulge * arch, pts = [
    [w * (0.955 + 0.045 * ss(0.3, 0.6, y0)) + B, y0], [w * 0.995 + B, Math.max(y0 + 0.012, 0.24 + H * 0.36)], [w + B * 1.05, Math.max(y0 + 0.024, 0.24 + H * 0.66)], [w * 0.985 + B * 0.7, Math.max(y0 + 0.036, 0.24 + H * 0.9)],
    [w * 0.925 + B * 0.2, ys + 0.004], [w * 0.8, ys * 0.55 + yh * 0.45 + 0.012], [w * 0.42, yh * 0.86 + ys * 0.14 + 0.008], [0, yh],
  ];
  const n = pts.length - 1, f = Math.min(n - 1e-6, v * n), i = Math.floor(f), t = f - i;
  const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = i + 2 > n ? [-pts[n - 1][0], pts[n - 1][1]] : pts[i + 2];
  const cr = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
  return [Math.max(0, cr(0)), Math.max(y0, cr(1))];
}
export function cabin(P, z, v) {   // Glaskuppel: v = 0 Fensterunterkante, 1 Dachmitte
  const C = P.cab, h = lerpT(C.h, z), b = P.W * lerpT(C.base, z), y0 = Math.min(h - 0.01, lerpT(P.hood, z) - 0.05);
  const k = ss(0.02, 0.3, h - y0), top = b * (1 - (1 - C.top) * k), e = 0.72;
  if (v < e) { const t = v / e; return [b + (top - b) * t ** 1.25, y0 + (h - 0.045 * k - y0) * t]; }
  const t = (v - e) / (1 - e), a = t * Math.PI / 2;
  return [top * (1 - t) ** 0.8, h - 0.045 * k + 0.045 * k * Math.sin(a)];
}

// Fläche aus einem Gitter; pick(zMitte, vMitte) -> Material-Name; beide Seiten gespiegelt
function loft(fn, zs, vs, pick, out) {
  const nz = zs.length, nv = vs.length, full = 2 * nv - 1, pos = new Float32Array(nz * full * 3);
  for (let i = 0; i < nz; i++) for (let j = 0; j < full; j++) {
    const m = j < nv, v = vs[m ? j : 2 * (nv - 1) - j], [x, y] = fn(zs[i], v), o = (i * full + j) * 3;
    pos[o] = m ? x : -x; pos[o + 1] = y; pos[o + 2] = zs[i];
  }
  const nor = new Float32Array(pos.length), idx = {};
  const N = (a, b, c) => {
    const e = [0, 1, 2].map((k) => pos[b * 3 + k] - pos[a * 3 + k]), f = [0, 1, 2].map((k) => pos[c * 3 + k] - pos[a * 3 + k]);
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    for (const q of [a, b, c]) for (let k = 0; k < 3; k++) nor[q * 3 + k] += n[k];
  };
  for (let i = 0; i < nz - 1; i++) for (let j = 0; j < full - 1; j++) {
    const v = j < nv - 1 ? (vs[j] + vs[j + 1]) / 2 : (vs[2 * (nv - 1) - j] + vs[2 * (nv - 1) - j - 1]) / 2, mat = pick((zs[i] + zs[i + 1]) / 2, v), a = i * full + j, b = a + 1, c = a + full, d = c + 1;
    N(a, b, c); N(b, d, c);
    if (mat) (idx[mat] ||= []).push(a, b, c, b, d, c);
  }
  for (let i = 0; i < nor.length; i += 3) { const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1; nor[i] /= l; nor[i + 1] /= l; nor[i + 2] /= l; }
  for (const [mat, ix] of Object.entries(idx)) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(ix);
    (out[mat] ||= []).push(clean(g));
  }
}
export const clean = (g) => {
  const n = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k);
  if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
  return n;
};
const span = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);

// ganze Karosserie: gibt { material: [geometrien] }
export function buildShell(P, detail = 1, lower = null) {   // lower = Material der unteren Türhälfte (Streifenwagen)
  const out = {}, [z0, z1] = P.L, ra = P.wheelR + 0.055;
  // Längs-Stützstellen: dichter an den Radausschnitten und Enden
  const zs = new Set(span(z0, z1, Math.round(34 * detail)));
  for (const zc of P.wheelZ) for (let k = 0, n = Math.round(14 * detail) + 2; k <= n; k++) zs.add(zc - Math.cos(k / n * Math.PI) * ra * 0.9999);
  for (const k of [0.015, 0.05, 0.1]) { zs.add(z0 + k); zs.add(z1 - k); }
  const zl = [...zs].sort((a, b) => a - b).filter((z, i, a) => !i || z - a[i - 1] > 0.006);
  const vs = span(0, 1, Math.round(24 * detail));
  const C = P.cab;
  loft((z, v) => section(P, z, v), zl, vs, (z, v) => (v > 0.72 && z > C.z[0] + 0.3 && z < C.z[1] - 0.25 ? null : lower && v < 0.415 ? lower : 'paint'), out);
  // Abschluss vorne/hinten (Stoßfänger-Fläche) + Unterboden
  for (const [z, s] of [[z0, -1], [z1, 1]]) {
    const pos = [], ix = [], yc = (section(P, z, 0)[1] + section(P, z, 1)[1]) / 2; pos.push(0, yc, z + s * 0.035);
    const ring = [...vs.map((v) => section(P, z, v)), ...vs.slice(0, -1).reverse().map((v) => { const p = section(P, z, v); return [-p[0], p[1]]; })];
    ring.forEach(([x, y]) => pos.push(x, y, z)); const n = ring.length;
    for (let i = 0; i < n; i++) { const a = 1 + i, b = 1 + (i + 1) % n; s > 0 ? ix.push(0, a, b) : ix.push(0, b, a); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); (out.paint ||= []).push(clean(g));
  }
  const add = (m, g) => (out[m] ||= []).push(clean(g));
  add('black', new THREE.BoxGeometry(P.W * 1.5, 0.05, z1 - z0 - 0.5).translate(0, lerpT(P.sill, 0) + 0.05, 0));
  // Radkästen innen (dunkel, sonst sieht man durch)
  for (const zc of P.wheelZ) for (const s of [1, -1]) { const g = new THREE.CylinderGeometry(ra, ra, 0.4, 20, 1, true, 0, Math.PI); g.rotateZ(Math.PI / 2); add('hole', g.translate(s * (P.W - 0.24), P.wheelR, zc)); add('hole', new THREE.BoxGeometry(0.02, ra * 1.1, ra * 1.6).translate(s * (P.W - 0.44), P.wheelR + ra * 0.2, zc)); }
  // Glaskuppel: Dach, Säulen und Scheiben aus derselben Fläche
  const cz = new Set(span(C.z[0], C.z[1], Math.round(26 * detail)));
  for (const z of [C.screen, C.rear, C.bpillar - 0.03, C.bpillar + 0.03, ...C.side]) cz.add(z);
  const cvs = [...new Set([...span(0, 0.72, Math.max(4, Math.round(9 * detail))), 0.12, 0.62, ...span(0.72, 1, Math.max(3, Math.round(7 * detail))), 0.745])].sort((a, b) => a - b);
  loft((z, v) => cabin(P, z, v), [...cz].sort((a, b) => a - b).filter((z, i, a) => !i || z - a[i - 1] > 0.004), cvs, (z, v) => {
    if (z > C.screen) return v > 0.745 ? (z < C.z[1] - 0.05 ? 'glass' : 'black') : v < 0.12 ? 'paint' : z < C.side[1] && v < 0.62 ? 'glass' : v > 0.62 ? 'pillar' : 'paint';
    if (z < C.rear) return v > 0.745 ? (z > C.z[0] + 0.05 ? 'glass' : 'black') : v < 0.12 ? 'paint' : z > C.side[0] && v < 0.62 ? 'glass' : 'paint';
    if (v > 0.66) return P.roof || 'paint';
    if (v < 0.12 || v > 0.62) return v > 0.62 ? 'pillar' : 'paint';
    return Math.abs(z - C.bpillar) < 0.03 ? 'pillar' : 'glass';
  }, out);
  return out;
}

// Linie auf der Karosserie (Türfuge, Haube …): dünner dunkler Streifen genau auf der Fläche
export function seam(P, pts, w = 0.007, fn = section, off = 0.0035) {
  const pos = [], ix = [], q = pts.map(([z, v]) => { const [x, y] = fn(P, z, v), [x1, y1] = fn(P, z, Math.min(1, v + 0.01)), [x2] = fn(P, z + 0.01, v); let nx = y1 - y, ny = x - x1; const l = Math.hypot(nx, ny) || 1; return [x + nx / l * off, y + ny / l * off, z, nx / l, ny / l, x2 - x]; });
  for (const s of [1, -1]) for (let i = 0; i < q.length; i++) {
    const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)], t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), n = new THREE.Vector3(q[i][3], q[i][4], 0), c = t.cross(n).normalize().multiplyScalar(w / 2);
    pos.push(s * (q[i][0] + c.x), q[i][1] + c.y, q[i][2] + c.z, s * (q[i][0] - c.x), q[i][1] - c.y, q[i][2] - c.z);
    if (i) { const o = pos.length / 3 - 4; s > 0 ? ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) : ix.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); return clean(g);
}
export const path = (list, n = 12) => list.slice(1).flatMap((b, i) => span(0, 1, n).slice(i ? 1 : 0).map((t) => [list[i][0] + (b[0] - list[i][0]) * t, list[i][1] + (b[1] - list[i][1]) * t]));

// Rad: Reifen mit runder Schulter + Profil, tiefe Felge mit Doppelspeichen, Bremsscheibe, Sattel
export function buildWheel(R, tw, side, { spokes = 10, twin = true, detail = 1, rr = 0.755, treads = true } = {}) {
  const seg = Math.round(40 * detail), h = tw / 2, out = {}, add = (m, g) => (out[m] ||= []).push(clean(g)), r = R * rr;
  const lathe = (p) => new THREE.LatheGeometry(p.map(([a, b]) => new THREE.Vector2(a, b)), seg).rotateZ(-Math.PI / 2);
  add('tyre', lathe([[r, -h * 0.86], [r + 0.02, -h * 0.98], [R * 0.9, -h * 1.02], [R * 0.965, -h * 0.94], [R * 0.995, -h * 0.76], [R, -h * 0.4], [R, h * 0.4], [R * 0.995, h * 0.76], [R * 0.965, h * 0.94], [R * 0.9, h * 1.02], [r + 0.02, h * 0.98], [r, h * 0.86]]));
  if (detail >= 1 && treads) for (const x of [-0.5, -0.17, 0.17, 0.5]) add('hole', new THREE.CylinderGeometry(R * 1.001, R * 1.001, tw * 0.035, seg, 1, true).rotateZ(Math.PI / 2).translate(x * h * 1.2, 0, 0));
  const X = side * h;
  add('rim', lathe([[r * 0.93, side > 0 ? -h * 0.8 : h * 0.8], [r * 0.93, X * 0.5], [r * 0.955, X * 0.86], [r * 1.0, X * 0.97], [r * 1.0, X * 0.88]].sort((a, b) => a[1] - b[1])));
  const sp = (a, off, w) => { const g = new THREE.BoxGeometry(0.03, r * 0.82, w, 1, detail > 0.9 ? 4 : 2, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = p.getY(i) / (r * 0.82) + 0.5; p.setX(i, p.getX(i) * (1.4 - 0.5 * k) + X * (0.5 + 0.36 * k * k)); p.setZ(i, p.getZ(i) * (0.75 + 0.45 * k) + off * k); p.setY(i, r * (0.14 + 0.82 * k)); } g.computeVertexNormals(); return g.rotateX(a); };
  for (let k = 0; k < spokes; k++) { const a = k / spokes * Math.PI * 2; if (twin) { add('rim', sp(a, 0.03, 0.02)); add('rim', sp(a, -0.03, 0.02)); } else add('rim', sp(a, 0, 0.05)); }
  add('rim', new THREE.CylinderGeometry(r * 0.2, r * 0.23, 0.05, 16).rotateZ(-side * Math.PI / 2).translate(X * 0.52, 0, 0));
  add('cap', new THREE.CylinderGeometry(r * 0.1, r * 0.1, 0.02, 12).rotateZ(Math.PI / 2).translate(X * 0.52 + side * 0.03, 0, 0));
  if (detail >= 1) for (let k = 0; k < 5; k++) add('cap', new THREE.CylinderGeometry(0.008, 0.008, 0.02, 6).rotateZ(Math.PI / 2).translate(X * 0.52 + side * 0.026, Math.cos(k * 1.2566) * r * 0.155, Math.sin(k * 1.2566) * r * 0.155));
  add('disc', new THREE.CylinderGeometry(r * 0.78, r * 0.78, 0.025, Math.round(28 * detail)).rotateZ(Math.PI / 2).translate(X * 0.12, 0, 0));
  return out;
}
export function caliper(R, side, tw) { const r = R * 0.755 * 0.66, g = new THREE.TorusGeometry(r, 0.042, 6, 8, 0.95).rotateY(Math.PI / 2); g.scale(1.3, 1, 1); g.rotateX(0.3); return clean(g.translate(side * tw * 0.12, 0, 0)); }

// alles mit Farben in EINE Geometrie (Verkehr: ein Zeichen-Auftrag für alle Autos)
export function colored(parts, colors) {
  const l = [];
  for (const [m, gs] of Object.entries(parts)) { const c = colors[m]; if (!c) continue; for (const g of gs) { const n = clean(g), a = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c[0]; a[i + 1] = c[1]; a[i + 2] = c[2]; } n.setAttribute('color', new THREE.BufferAttribute(a, 3)); n.deleteAttribute('uv'); l.push(n); } }
  return mergeGeometries(l);
}
