import * as T from 'three';
import { tuerTeile } from './InselHaus.js?v=20261231132308';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fein, Gras, baeume } from './Details.js?v=20261231132308';
import { moebel, AUTOS, AUTO_L, mitFoto, verbinde, fotoFarben } from './Varianten.js?v=20261231132308';
import { parkauto, autoLack, ALLTAG_LACK } from './Alltag.js?v=20261231132308';
const autolack = autoLack();
import { fotoStoff } from '../utils/foto.js?v=20261231132308';

// Follower City zum Leben erwecken: parkende Autos, Bänke, Tonnen, Cafés, Bäume, Poller am Kai, Dachtechnik, Liegen am Strand und echtes Gras.
// Alles steht nach festen Regeln (kein Zufall zur Laufzeit), damit bei Freunden dieselben Autos am selben Platz parken.
const h2 = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const STOFF = { '#6b4e35': 'rinde', '#b9bfc6': 'wellblech', '#98a0a8': 'wellblech' };   // Farbe -> Foto
const farbe = (g, c, foto = STOFF[c]) => { g = g.index ? g.toNonIndexed() : g; const k = new T.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) k.toArray(a, i); g.setAttribute('color', new T.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return mitFoto(g, foto); };
const bx = (x, y, z, w, h, d, c) => farbe(new T.BoxGeometry(w, h, d).translate(x, y + h / 2, z), c), cy = (x, y, z, a, b, h, c, n = 10) => farbe(new T.CylinderGeometry(a, b, h, n).translate(x, y + h / 2, z), c);
const ST = 3;   // Raster für Boden (Gras / Sand)

// Welcher Boden liegt wo? 1 = Gras, 2 = Sand, 3 = Vorplatz; dazu die Höhe
function boden(city, S, CX, CY, size) {
  const n = Math.ceil(size / ST), art = new Uint8Array((n + 1) * (n + 1)), hoehe = new Float32Array((n + 1) * (n + 1)), H = size / 2;
  for (const c of city.chunks) {
    if (!c.flat) continue; const gr = c.mesh.name === 'gras', g = c.mesh.geometry, P = g.attributes.position, F = g.attributes.color, I = g.index, N = I ? I.count : P.count, X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0];
    for (let i = 0; i < N; i += 3) {
      for (let k = 0; k < 3; k++) { const v = I ? I.getX(i + k) : i + k; X[k] = ((P.getX(v) - CX) * S + H) / ST; Y[k] = P.getY(v) * S; Z[k] = ((P.getZ(v) + CY) * S + H) / ST; }
      const v0 = I ? I.getX(i) : i, w = !gr ? 2 : !F || F.getY(v0) > F.getX(v0) * 1.25 ? 1 : 3;   // 3 = heller Vorplatz ohne Gras
      const d = (X[1] - X[0]) * (Z[2] - Z[0]) - (X[2] - X[0]) * (Z[1] - Z[0]); if (Math.abs(d) < 1e-6) continue;
      const x0 = Math.max(0, Math.ceil(Math.min(...X))), x1 = Math.min(n, Math.floor(Math.max(...X))), z0 = Math.max(0, Math.ceil(Math.min(...Z))), z1 = Math.min(n, Math.floor(Math.max(...Z)));
      for (let b = z0; b <= z1; b++) for (let a = x0; a <= x1; a++) { const u = ((a - X[0]) * (Z[2] - Z[0]) - (X[2] - X[0]) * (b - Z[0])) / d, v = ((X[1] - X[0]) * (b - Z[0]) - (a - X[0]) * (Z[1] - Z[0])) / d; if (u < -0.001 || v < -0.001 || u + v > 1.001) continue; const o = b * (n + 1) + a, y = Y[0] + (Y[1] - Y[0]) * u + (Y[2] - Y[0]) * v; if (!art[o] || y > hoehe[o]) { art[o] = w; hoehe[o] = y; } }
    }
  }
  const idx = (x, z) => { const a = Math.round((x + H) / ST), b = Math.round((z + H) / ST); return a < 0 || b < 0 || a > n || b > n ? -1 : b * (n + 1) + a; };
  return { n, hoehe, art: (x, z) => { const i = idx(x, z); return i < 0 ? 0 : art[i]; }, y: (x, z) => { const i = idx(x, z); return i < 0 ? 0 : hoehe[i]; } };
}

// Feste Sachen (Autos, Baumstämme) – muss vor der Kollision feststehen
export function plane(city, S, CX, CY, size) {
  const B = boden(city, S, CX, CY, size), L = { B, autos: [], baum: [], fest: [] }, E = city.extra || { doors: [], people: [], stalls: [] };
  const tuer = (x, z, r) => E.doors.some((d) => Math.hypot(d.x + d.nx * 2.5 - x, d.z + d.nz * 2.5 - z) < r) || E.stalls.some((s) => Math.hypot(s[0] - x, s[1] - z) < r) || E.people.some((s) => Math.hypot(s[0] - x, s[1] - z) < r * 0.6);
  const frei = (x, z, pad, strasse) => city.isFree(x, z, pad) && city.sample(city.roadF, x, z) < -strasse && city.sample(city.landF, x, z) > 1.2; L.frei = frei; L.tuer = tuer;
  const G = new Map(), key = (x, z) => `${Math.floor(x / 8)},${Math.floor(z / 8)}`, belegt = (x, z, r) => { const a = Math.floor(x / 8), b = Math.floor(z / 8); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of G.get(`${a + i},${b + j}`) || []) if (Math.hypot(o[0] - x, o[1] - z) < o[2] + r) return true; return false; }, nimm = (x, z, r) => { const k = key(x, z); if (!G.has(k)) G.set(k, []); G.get(k).push([x, z, r]); }; L.belegt = belegt; L.nimm = nimm;
  for (const e of city.edges) for (const seite of [-1, 1]) for (let s = 15; s < e.len - 14; s += 6.4) {
    const p = city.at(e, s, seite * (e.w / 2 + 3.5)), h = h2(p.x * 0.13, p.z * 0.17); if (h > 0.5) continue;
    const n = Math.floor(h2(p.x * 0.31 + 9, p.z * 0.47) * AUTOS), l = AUTO_L[n] / 2 + 0.2, sx = Math.sin(p.yaw), cz = Math.cos(p.yaw); let ok = !tuer(p.x, p.z, 5.5) && !belegt(p.x, p.z, 3);
    for (const a of [-l, 0, l]) for (const b of [-1, 1]) if (ok && !frei(p.x + sx * a + cz * b, p.z + cz * a - sx * b, 0.35, 2)) ok = false;
    if (!ok) continue; const yaw = p.yaw + (seite < 0 ? Math.PI : 0); L.autos.push([p.x, p.z, yaw, 0, n]); nimm(p.x, p.z, 2.6); L.fest.push({ x: p.x, z: p.z, yaw, hw: 1, hl: AUTO_L[n] / 2 });
  }
  // Straßenbäume in lockerer Reihe, dazu einzelne auf den Wiesen
  const pflanz = (x, z, r) => { if (tuer(x, z, 4.5) || belegt(x, z, 2.4) || !frei(x, z, r, 1.8) || B.art(x, z) % 2 === 0) return; const g = 0.72 + h2(x, z) * 0.5; L.baum.push([x, z, g, B.y(x, z) + 0.1]); nimm(x, z, 2.2); L.fest.push({ x, z, yaw: 0, hw: 0.3, hl: 0.3 }); };
  for (const e of city.edges) for (const seite of [-1, 1]) for (let s = 12; s < e.len - 10; s += 13) { const p = city.at(e, s + h2(s, e.len) * 4, seite * (e.w / 2 + 3.3 + h2(e.len, s) * 0.8)); if (h2(p.x, p.z * 0.7) < 0.6) pflanz(p.x, p.z, 1.1); }
  for (let k = 0; k < 9000 && L.baum.length < 900; k++) pflanz((h2(k, 1.7) - 0.5) * size, (h2(k, 7.3) - 0.5) * size, 2.6);
  return L;
}

export class InselLeben {
  constructor(city, L, size) {
    this.city = city; this.tiles = []; const q = city.quality, hi = fein(q), low = q === 'low', { B, frei, tuer, belegt, nimm } = L; this.laubT = { value: 0 };
    const inst = (geo, mat, list, f, { shadow = true, color } = {}) => { const m = new T.InstancedMesh(geo, mat, list.length), M = new T.Matrix4(), P = new T.Vector3(), Q = new T.Quaternion(), E = new T.Euler(), Z = new T.Vector3(), C = new T.Color(); list.forEach((o, i) => { P.set(0, 0, 0); E.set(0, 0, 0); Z.set(1, 1, 1); f(o, P, E, Z); m.setMatrixAt(i, M.compose(P, Q.setFromEuler(E), Z)); if (color) m.setColorAt(i, color(o, C, i)); }); m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); city.group.add(m); return m; };
    const K = 210, tiled = (parts, list, f, far, opt) => { const Tt = new Map(); for (const o of list) { const k = `${Math.floor(o[0] / K)},${Math.floor(o[1] / K)}`; if (!Tt.has(k)) Tt.set(k, []); Tt.get(k).push(o); } for (const [k, l] of Tt) { const [a, b] = k.split(',').map(Number); for (const [geo, mat, o] of parts) { const m = inst(geo, mat, l, f, { ...opt, ...o }); if (o?.name) { m.name = o.name; m.userData.hydrant = o.name === 'hydrant'; } this.tiles.push({ m, x: (a + 0.5) * K, z: (b + 0.5) * K, far, ab: o?.ab ?? -1, shadow: m.castShadow }); } } };
    const gruppen = (l, f) => { const m = new Map(); for (const o of l) { const k = f(o); if (!m.has(k)) m.set(k, []); m.get(k).push(o); } return m; }, sorte = (x, z) => ((Math.floor(x / 210) + 40 + (Math.floor(z / 210) + 40) * 4) * 3 + Math.floor(h2(x * 0.7 + 3, z * 0.9 + 1) * 3)) % 10;
    const mat = fotoStoff(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, side: T.DoubleSide }), 'stadt', null, { m: 1.4, r: 0, lokal: true }), H = (x, z) => (B.art(x, z) ? B.y(x, z) : 0), steh = (o, P, E) => { P.set(o[0], o[2], o[1]); E.y = o[3]; };
    // Autos: nur ganz weiße Eckpunkte (= Lack) bekommen die Wagenfarbe
    const lack = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.28, envMapIntensity: 1.25 }); lack.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\nif (min(color.r, min(color.g, color.b)) > 0.999) vColor = instanceColor;\n#endif'); }; lack.customProgramCacheKey = () => 'wagenLack';
    for (const [n, l] of gruppen(L.autos, (o) => o[4])) { tiled([[parkauto(n, low ? 0 : 1), autolack, { color: (o, C) => C.set(ALLTAG_LACK[Math.floor(h2(o[0] * 1.1, o[1] * 1.7) * ALLTAG_LACK.length)]) }]], l, (o, P, E) => { P.set(o[0], H(o[0], o[1]) + 0.02, o[1]); E.y = o[2]; }, low ? 110 : hi ? 240 : 150); }
    // Bäume
    const by = (o, P, E, Z) => { P.set(o[0], o[3] - 0.15, o[1]); E.y = o[0] * 3; Z.setScalar(o[2]); };
    if (hi) baeume(tiled, L.baum, by, q === 'ultra' && !city.mobil, this.laubT); else { const ast = new T.IcosahedronGeometry(1, 1), krone = (x, y, z, r, c) => farbe(ast.clone().scale(r, r * 0.85, r).translate(x, y, z), c); tiled([[verbinde([cy(0, 0, 0, 0.18, 0.28, 3, '#6b4e35', 6), krone(0, 4.4, 0, 2, '#4d7f33'), krone(1.1, 3.7, 0.4, 1.3, '#5b8f3b'), krone(-0.9, 3.8, -0.6, 1.4, '#44752e')]), mat]], low ? L.baum.filter((_, i) => i % 2) : L.baum, by, low ? 180 : 330); }
    // Straßenmöbel (weichen beim Umfahren aus, deshalb ohne Kollision)
    const M = { bank: [], tonne: [], hydrant: [], zeitung: [], kuebel: [], cafe: [] }, A = ['bank', 'tonne', 'kuebel', 'hydrant', 'zeitung'];
    for (const e of city.edges) for (const seite of [-1, 1]) for (let s = 10; s < e.len - 9; s += low ? 15 : 8) {
      const p = city.at(e, s + h2(e.len, s) * 3, seite * (e.w / 2 + 2.9)), h = h2(p.x * 0.7, p.z * 1.1); if (h > 0.5 || tuer(p.x, p.z, 2.6) || belegt(p.x, p.z, 1.5) || !frei(p.x, p.z, 0.9, 2)) continue;
      M[A[Math.floor(h * 10) % 5]].push([p.x, p.z, H(p.x, p.z), p.yaw + (seite > 0 ? -Math.PI / 2 : Math.PI / 2)]); nimm(p.x, p.z, 1.2);
    }
    {   // Haustüren mit Rahmen, Laterne, Klinke
      const t = tuerTeile(), l = (city.extra?.doors || []).filter((d) => !d.g).map((d) => [d.x - d.nx * 0.09, d.z - d.nz * 0.09, 0, Math.atan2(d.nx, d.nz)]); if (l.length) tiled([[fotoFarben(t.matt.mesh(mat).geometry, { '#f4efe4': 'putz', '#e2dac8': 'beton' }), mat], [t.licht.mesh(mat).geometry, new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(1.5, 1.4, 1.2), toneMapped: false }), { shadow: false }]], l, steh, low ? 110 : 190);
    }
    // Cafétische vor Haustüren und Läden (neben dem Eingang, nicht davor)
    for (const d of city.extra?.doors || []) { if (h2(d.x, d.z) > 0.6) continue; for (const w of [-4.6, 4.6]) { const x = d.x + d.nx * 3 - d.nz * w, z = d.z + d.nz * 3 + d.nx * w; if (tuer(x, z, 2.4) || belegt(x, z, 1.8) || !frei(x, z, 1.4, 2.2) || city.sample(city.roadF, x, z) < -13) continue; M.cafe.push([x, z, H(x, z), Math.atan2(d.nx, d.nz)]); nimm(x, z, 1.7); } }
    const t0 = this.tiles.length; for (const k in M) for (const [n, l] of gruppen(M[k], (o) => (hi ? sorte(o[0], o[1]) : 0))) tiled([[moebel(k, n), mat, { name: k }]], l, steh, k === 'cafe' ? 220 : low ? 80 : 130); city.moebel = this.tiles.slice(t0).map((t) => t.m);
    if (!low) this.#ufer(tiled, mat, steh, L, H); if (!low) this.#dach(tiled, size);
    if (hi) this.gras = new Gras(city, { size, st: ST, n: B.n, hoehe: B.hoehe, ultra: q === 'ultra' && !city.mobil, mask: (x, z) => B.art(x, z) === 1 && city.sample(city.roadF, x, z) < -1.6 && city.sample(city.landF, x, z) > 0.8 });
    (this.orte ||= {}).cafe = M.cafe; this.zahl = { autos: L.autos.length, baum: L.baum.length, dach: this.dachN || 0, ufer: this.uferN || 0 }; for (const k in M) this.zahl[k] = M[k].length;
  }
  // Kai: Poller mit Tau, Rettungsringe; am Strand Schirme mit Liegen
  #ufer(tiled, mat, steh, L, H) {
    const c = this.city, pol = [], ring = [], schirm = []; const { w, h, cell, ox, oz, landF } = c;
    for (let j = 6; j < h - 6; j += 2) for (let i = 6; i < w - 6; i += 2) {
      const o = j * w + i, d = landF[o]; if (d < 1 || d > 16) continue; const x = ox + (i + 0.5) * cell, z = oz + (j + 0.5) * cell, q = h2(x, z);
      if (d < 1.9 && q < 0.35 && c.roadF[o] < -2 && !L.belegt(x, z, 2.6)) { let nx = landF[o - 2] - landF[o + 2], nz = landF[o - 2 * w] - landF[o + 2 * w]; const yaw = Math.atan2(nx, nz), a = [x, z, H(x, z), yaw]; if (q < 0.05) { a[3] += Math.PI; ring.push(a); } else pol.push(a); L.nimm(x, z, 2.6); }
      else if (d > 4.5 && q < 0.09 && L.B.art(x, z) === 2 && L.frei(x, z, 2, 3) && !L.tuer(x, z, 4) && !L.belegt(x, z, 3.2)) { schirm.push([x, z, H(x, z), Math.floor(q * 90) * 0.6, q]); L.nimm(x, z, 3.2); }
    }
    tiled([[verbinde([cy(0, 0, 0, 0.17, 0.2, 0.5, '#2b2f36', 12), cy(0, 0.5, 0, 0.24, 0.2, 0.12, '#2b2f36', 12), cy(0, 0.3, 0, 0.225, 0.225, 0.05, '#cdb98c', 12), cy(0, 0.22, 0, 0.23, 0.23, 0.05, '#cdb98c', 12)]), mat]], pol, steh, 110);
    tiled([[verbinde([bx(0, 0, 0, 0.09, 1.7, 0.09, '#e9edf0'), bx(0, 0.75, 0.05, 0.8, 0.85, 0.04, '#2468a8'), ...[0, 1, 2, 3].map((k) => farbe(new T.TorusGeometry(0.28, 0.075, 8, 6, Math.PI / 2).rotateZ(k * Math.PI / 2).translate(0, 1.18, 0.12), k % 2 ? '#ffffff' : '#e8452f'))]), mat]], ring, steh, 130);
    const liege = (x) => [bx(x, 0.24, 0.1, 0.66, 0.07, 1.3, '#f4efe2'), farbe(new T.BoxGeometry(0.66, 0.07, 0.75).rotateX(0.7).translate(x, 0.52, -0.78), '#f4efe2'), ...[-0.26, 0.26].flatMap((a) => [-0.4, 0.6].map((b) => bx(x + a, 0, b, 0.05, 0.25, 0.05, '#8a6a45')))], tuch = []; for (let k = 0; k < 8; k++) tuch.push(farbe(new T.ConeGeometry(1.75, 0.62, 3, 1, true, k * Math.PI / 4, Math.PI / 4).translate(0, 2.45, 0), k % 2 ? '#fefefe' : '#ffffff'));
    const um = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: T.DoubleSide }); um.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\nif (min(color.r, min(color.g, color.b)) > 0.999) vColor = instanceColor;\n#endif'); }; um.customProgramCacheKey = () => 'wagenLack';
    this.orte = { schirm, pol, ring };
    tiled([[mergeGeometries([cy(0, 0, 0, 0.035, 0.035, 2.75, '#efe9dc', 6), ...tuch, ...liege(-1.05), ...liege(1.05), cy(0, 0, 0.3, 0.22, 0.22, 0.42, '#b98d5a', 10)]), um, { color: (o, C) => C.set(['#ff5a4e', '#ffb703', '#19a7c2', '#e0457b', '#2f7d5b'][Math.floor(o[4] * 1000) % 5]) }]], schirm, steh, 240); this.uferN = pol.length + ring.length + schirm.length;
  }
  // Dachtechnik auf ebenen Dächern: Klimageräte, Solarfelder, Antennen
  #dach(tiled, size) {
    const c = this.city, l = [[], [], []], n = Math.floor(size / 6); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * 6 - size / 2, z = (j + 0.5) * 6 - size / 2, y = c.roofAt(x, z); if (y < 5) continue; let ok = true; for (const a of [-2.2, 0, 2.2]) for (const b of [-2.2, 0, 2.2]) if (ok && Math.abs(c.roofAt(x + a, z + b) - y) > 0.12) ok = false; const q = h2(x, z); if (ok && q < 0.3) l[q < 0.11 ? 0 : q < 0.26 ? 1 : 2].push([x, z, y, Math.floor(q * 40) * Math.PI / 2]); }
    const m = fotoStoff(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 }), 'stadt', null, { m: 1.6, r: 0.9 }), solar = []; for (const z of [-1.1, 0.7]) { solar.push(farbe(new T.BoxGeometry(3, 0.06, 1.4).rotateX(0.42).translate(0, 0.5, z), '#16264d')); for (const x of [-1, 0, 1]) solar.push(farbe(new T.BoxGeometry(0.03, 0.065, 1.4).rotateX(0.42).translate(x, 0.503, z), '#9fb0c8')); for (const x of [-1.3, 1.3]) solar.push(bx(x, 0, z - 0.5, 0.05, 0.72, 0.05, '#aab1bb')); }
    Object.assign(this.orte ||= {}, { klima: l[0], solar: l[1], antenne: l[2] });
    tiled([[verbinde([bx(0, 0.1, 0, 1.8, 1, 1.2, '#b9bfc6'), cy(-0.42, 1.1, 0, 0.36, 0.36, 0.06, '#3a4048', 16), cy(0.42, 1.1, 0, 0.36, 0.36, 0.06, '#3a4048', 16), bx(0, 0.25, 0.61, 1.6, 0.7, 0.02, '#7d858e'), bx(1.3, 0, 0, 0.5, 0.3, 0.3, '#98a0a8')]), m]], l[0], steh2, 260); tiled([[verbinde(solar), m]], l[1], steh2, 260);
    tiled([[verbinde([cy(0, 0, 0, 0.03, 0.05, 3.4, '#8b939d', 6), bx(0, 2.9, 0, 1.2, 0.03, 0.03, '#8b939d'), bx(0, 2.5, 0, 0.9, 0.03, 0.03, '#8b939d'), farbe(new T.SphereGeometry(0.42, 12, 6, 0, 6.3, 0, 1.1).rotateX(1).translate(0.3, 1.2, 0.1), '#e5e8ec')]), m]], l[2], steh2, 200); this.dachN = l[0].length + l[1].length + l[2].length;
  }
  update(time, cam, neu) {
    this.laubT.value = time % 1000; if (this.gras) this.gras.uT.value = time % 1000; if (!neu) return;
    for (const t of this.tiles) { const d = Math.max(0, Math.hypot(t.x - cam.x, t.z - cam.z) - 149); t.m.visible = d < t.far && !(d < t.ab); t.m.castShadow = t.shadow && d < 90; }
  }
}
const steh2 = (o, P, E) => { P.set(o[0], o[2], o[1]); E.y = o[3]; };
