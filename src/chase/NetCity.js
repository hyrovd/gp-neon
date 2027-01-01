import { mobil } from '../core/Settings.js?v=20270101230446';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fotoAn, fotoGlsl, fotoEinbau, fotoKey, fotoLaden, fotoStoff, F } from '../utils/foto.js?v=20270101230446';
import { STRASSE_NASS, STRASSE_RINGE, strasseNass } from './Wetter.js?v=20270101230446';
import { fein, STRASSE, STRASSE_KORN } from './Details.js?v=20270101230446';

// Stadt mit freiem Straßen-Netz (Kreuzungen + Kanten statt Gitter): Grundlage für Follower City und die große Stadt.
// map (alles in Metern): { w, h, cell, ox, oz, grid (0 frei, 1 niedrig, 2 hoch, 3 Wasser), nodes [[x, z]], edges [[a, b, breite, art, name, [x, z, …]]], roads [[breite, _, [x, z, …]]] }
// Kollision über ein Abstandsfeld (glatt, keine unsichtbaren Kanten).

export function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }

// Abstand (in Zellen) zur nächsten Zelle mit mask = 1 (Felzenszwalb, erst Spalten dann Zeilen)
export function edt(mask, w, h) {
  const INF = 1e9, f = new Float32Array(w * h), n = Math.max(w, h), v = new Int32Array(n), z = new Float32Array(n + 1), d = new Float32Array(n);
  for (let x = 0; x < w; x++) {
    let last = -1e5;
    for (let y = 0; y < h; y++) { const i = y * w + x; if (mask[i]) last = y; f[i] = (y - last) ** 2; }
    last = 1e5;
    for (let y = h - 1; y >= 0; y--) { const i = y * w + x; if (mask[i]) last = y; const q = (last - y) ** 2; if (q < f[i]) f[i] = q; }
  }
  for (let y = 0; y < h; y++) {
    const o = y * w; let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < w; q++) {
      let s;
      do { const p = v[k]; s = ((f[o + q] + q * q) - (f[o + p] + p * p)) / (2 * q - 2 * p); } while (s <= z[k] && --k >= 0);
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < w; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + f[o + v[k]]; }
    for (let q = 0; q < w; q++) f[o + q] = Math.sqrt(d[q]);
  }
  return f;
}

export const NOISE = `
float iH(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float iN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(iH(i), iH(i + vec2(1,0)), f.x), mix(iH(i + vec2(0,1)), iH(i + vec2(1,1)), f.x), f.y); }`;

export const worldPos = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
    .replace('#include <project_vertex>', '#include <project_vertex>\n  vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
};

export class NetCity {
  constructor(m, { quality = 'high', size = 1680 } = {}) {
    this.net = this; this.night = false;
    this.size = size; this.group = new THREE.Group(); this.group.name = 'City';
    this.curves = []; this.obstacles = []; this.cover = []; this.boxes = []; this.plazas = []; this.alleys = []; this.chunks = [];
    this.far = 600; this.cullT = 0; this.quality = quality; this.mobil = mobil(); this.fotos = fotoLaden('stadt', quality);
    this.w = m.w; this.h = m.h; this.cell = m.cell; this.ox = m.ox; this.oz = m.oz;
    this.grid = m.grid; this.rest = m.rest; this.formen = m.formen;
    this.#graph(m);
    this.#fields(m);
    const r = rng(777);
    this.marks = [];
    this.#roadworks(r);
    this.banners = !!arguments[1]?.banners; this.#lamps();
    this.#solid();
    this.#sea();
    this.#road();
    this.#quay();
  }

  // ------------------------------------------------------------ Straßen-Netz
  #graph(m) {
    this.nodes = m.nodes.map(([x, z]) => new THREE.Vector3(x, 0, z));
    this.adj = this.nodes.map(() => []);
    this.edges = m.edges.map(([a, b, w, k, name, p], id) => {
      const pts = [], cum = [0];
      for (let i = 0; i < p.length; i += 2) pts.push([p[i], p[i + 1]]);
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const e = { id, a, b, w, kind: k, name, pts, cum, len: cum[cum.length - 1] };
      this.adj[a].push({ e, to: b }); this.adj[b].push({ e, to: a });
      return e;
    });
    // kürzeste Wege zwischen allen Kreuzungen
    const n = this.nodes.length, D = this.dist = Array.from({ length: n }, (_, i) => Float64Array.from({ length: n }, (_, j) => (i === j ? 0 : 1e9)));
    for (const e of this.edges) if (e.len < D[e.a][e.b]) D[e.a][e.b] = D[e.b][e.a] = e.len;
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (D[i][k] + D[k][j] < D[i][j]) D[i][j] = D[i][k] + D[k][j];
    // Zellen (40 m) -> Straßenstücke in der Nähe
    this.segGrid = new Map();
    for (const e of this.edges) for (let i = 1; i < e.pts.length; i++) {
      const [ax, az] = e.pts[i - 1], [bx, bz] = e.pts[i];
      for (let gx = Math.floor(Math.min(ax, bx) / 40); gx <= Math.floor(Math.max(ax, bx) / 40); gx++) for (let gz = Math.floor(Math.min(az, bz) / 40); gz <= Math.floor(Math.max(az, bz) / 40); gz++) {
        const k = gx * 1000 + gz; if (!this.segGrid.has(k)) this.segGrid.set(k, []); this.segGrid.get(k).push([e, i]);
      }
    }
    this.total = this.edges.reduce((s, e) => s + e.len, 0);
  }

  // Punkt auf einer Straße: s = Meter ab Kreuzung a, lat = seitlich (rechts in Richtung a->b)
  at(e, s, lat = 0) {
    s = Math.max(0, Math.min(e.len, s));
    let lo = 1, hi = e.cum.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (e.cum[m] < s) lo = m + 1; else hi = m; }
    const p = e.pts[lo - 1], q = e.pts[lo], L = e.cum[lo] - e.cum[lo - 1] || 1, t = (s - e.cum[lo - 1]) / L, dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L;
    return { x: p[0] + (q[0] - p[0]) * t - dz * lat, z: p[1] + (q[1] - p[1]) * t + dx * lat, dx, dz, yaw: Math.atan2(dx, dz) };
  }

  // nächste Straße zu einem Punkt
  nearest(x, z) {
    let best = null, bd = 1e18;
    const g0 = Math.floor(x / 40), g1 = Math.floor(z / 40);
    for (let r = 0; r < 8 && !best; r++) for (let gx = g0 - r - 1; gx <= g0 + r + 1; gx++) for (let gz = g1 - r - 1; gz <= g1 + r + 1; gz++) {
      const L = this.segGrid.get(gx * 1000 + gz); if (!L) continue;
      for (const [e, i] of L) {
        const [ax, az] = e.pts[i - 1], [bx, bz] = e.pts[i], ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
        const d = (x - ax - ex * t) ** 2 + (z - az - ez * t) ** 2;
        if (d < bd) { bd = d; best = { e, s: e.cum[i - 1] + (e.cum[i] - e.cum[i - 1]) * t }; }
      }
    }
    if (!best) { const e = this.edges[0]; best = { e, s: 0 }; bd = 1e6; }
    best.d = Math.sqrt(bd);
    return best;
  }

  // zufällige Stelle auf einer Straße (lange Straßen öfter), pad = Abstand zu Kreuzungen
  randomSpot(pad = 12, r = Math.random) {
    for (let t = 0; t < 40; t++) {
      let k = r() * this.total, e = this.edges[0];
      for (const q of this.edges) { if ((k -= q.len) <= 0) { e = q; break; } }
      if (e.len < pad * 2 + 4) continue;
      return { e, s: pad + r() * (e.len - pad * 2) };
    }
    const e = this.edges.reduce((a, b) => (b.len > a.len ? b : a));
    return { e, s: e.len / 2 };
  }

  // Weg zum Ziel: Punkt `ahead` Meter voraus auf der Route (rechte Spur), plus wie eng es bis dahin wird
  route(x, z, gx, gz, ahead, memo, fx = 0, fz = 0) {
    const from = this.nearest(x, z), to = this.nearest(gx, gz);
    const p0 = this.at(from.e, from.s);
    let dir;
    if (from.e === to.e && Math.abs(to.s - from.s) < from.e.len * 0.6) dir = to.s > from.s ? 1 : -1;
    else {
      const cost = (n) => Math.min(this.dist[n][to.e.a] + to.s, this.dist[n][to.e.b] + to.e.len - to.s);
      let ca = from.s + cost(from.e.a), cb = from.e.len - from.s + cost(from.e.b);
      const f = fx * p0.dx + fz * p0.dz;   // nicht ohne Grund umdrehen
      if (f > 0.3) ca += 40; else if (f < -0.3) cb += 40;
      dir = cb < ca ? 1 : -1;
    }
    let e = from.e, s = from.s, left = ahead, turn = 0, py = p0.yaw + (dir > 0 ? 0 : Math.PI), end = false;
    for (let guard = 0; guard < 12; guard++) {
      if (e === to.e && (to.s - s) * dir >= 0 && Math.abs(to.s - s) <= left && (guard > 0 || from.e === to.e)) { s = to.s; end = true; break; }
      const rest = dir > 0 ? e.len - s : s;
      const probe = this.at(e, s + dir * Math.min(left, rest));
      const y = probe.yaw + (dir > 0 ? 0 : Math.PI);
      turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(y - py), Math.cos(y - py))));
      if (left <= rest) { s += dir * left; break; }
      left -= rest;
      const n = dir > 0 ? e.b : e.a;
      let best = null, bc = 1e12;
      for (const { e: q, to: o } of this.adj[n]) {
        if (q === e && this.adj[n].length > 1) continue;
        const c = q === to.e ? (q.a === n ? to.s : q.len - to.s) : q.len + Math.min(this.dist[o][to.e.a] + to.s, this.dist[o][to.e.b] + to.e.len - to.s);
        if (c < bc) { bc = c; best = q; }
      }
      e = best; dir = best.a === n ? 1 : -1; s = dir > 0 ? 0 : e.len;
      const st = this.at(e, s), y2 = st.yaw + (dir > 0 ? 0 : Math.PI);
      turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(y2 - py), Math.cos(y2 - py))));
    }
    const lane = end ? 0 : dir * Math.min(2.6, e.w * 0.24), p = this.at(e, s, lane);
    return { x: p.x, z: p.z, turn, end };
  }

  // ------------------------------------------------------------ Felder (Straße, Ufer, feste Dinge)
  #fields(m) {
    const { w, h, cell, ox, oz } = this, R = this.roadF = new Float32Array(w * h).fill(-9);   // Meter bis zum Straßenrand (+ = auf der Straße)
    for (const [rw, , p] of m.roads) {
      const half = rw / 2, M = half + 8;
      for (let i = 2; i < p.length; i += 2) {
        const ax = p[i - 2], az = p[i - 1], bx = p[i], bz = p[i + 1], ex = bx - ax, ez = bz - az, L = ex * ex + ez * ez || 1;
        const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - M - ox) / cell)), x1 = Math.min(w - 1, Math.ceil((Math.max(ax, bx) + M - ox) / cell)), z0 = Math.max(0, Math.floor((Math.min(az, bz) - M - oz) / cell)), z1 = Math.min(h - 1, Math.ceil((Math.max(az, bz) + M - oz) / cell));
        for (let j = z0; j <= z1; j++) for (let k = x0; k <= x1; k++) {
          const x = ox + (k + 0.5) * cell, z = oz + (j + 0.5) * cell, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L)), d = half - Math.hypot(x - ax - ex * t, z - az - ez * t), o = j * w + k;
          if (d > R[o]) R[o] = d;
        }
      }
    }
    // Ufer: + = an Land (Meter), geglättet
    const land = new Uint8Array(w * h), water = new Uint8Array(w * h);
    for (let i = 0; i < land.length; i++) { const v = this.grid[i] === 3; water[i] = v ? 1 : 0; land[i] = v ? 0 : 1; }
    const a = edt(water, w, h), b = edt(land, w, h), L = this.landF = new Float32Array(w * h), tmp = new Float32Array(w * h);
    for (let i = 0; i < L.length; i++) L[i] = (a[i] > 0 ? a[i] - 0.5 : 0.5 - b[i]) * cell;
    for (let y = 0; y < h; y++) for (let x = 2; x < w - 2; x++) { const o = y * w + x; tmp[o] = (L[o - 2] + L[o - 1] + L[o] + L[o + 1] + L[o + 2]) / 5; }
    for (let y = 2; y < h - 2; y++) for (let x = 0; x < w; x++) { const o = y * w + x; L[o] = (tmp[o - 2 * w] + tmp[o - w] + tmp[o] + tmp[o + w] + tmp[o + 2 * w]) / 5; }
    // Kante: Land ODER Straße (+ 0,7 m Bordstein)
    const K = this.edgeF = new Float32Array(w * h);
    for (let i = 0; i < K.length; i++) K[i] = Math.max(L[i] - 0.4, R[i] + 0.7);
  }

  #solid() {
    const { w, h, cell } = this, s = new Uint8Array(w * h), f = new Uint8Array(w * h);
    for (let i = 0; i < s.length; i++) s[i] = (this.grid[i] === 1 || this.grid[i] === 2) && this.roadF[i] < 0 || this.edgeF[i] < 0.2 ? 1 : 0;
    for (const o of this.marks) this.#cells(o, (i) => { s[i] = 1; });
    for (let i = 0; i < s.length; i++) f[i] = 1 - s[i];
    const a = edt(s, w, h), b = edt(f, w, h);
    for (let i = 0; i < a.length; i++) a[i] = (a[i] > 0 ? a[i] - 0.5 : 0.5 - b[i]) * cell;
    this.sdf = a; if (this.formen) this.#genau();
  }

  // Genaue Hitboxen: Formen in 8-m-Fächer einsortiert, dazu ein Abstandsfeld nur für Berge und Wasser
  #genau() {
    const { w, h, cell } = this;
    if (!this.sdfR) { const s = new Uint8Array(w * h), f = new Uint8Array(w * h); for (let i = 0; i < s.length; i++) { s[i] = (this.rest[i] === 1 || this.rest[i] === 2) && this.roadF[i] < 0 || this.edgeF[i] < 0.2 ? 1 : 0; f[i] = 1 - s[i]; } const a = edt(s, w, h), b = edt(f, w, h); for (let i = 0; i < a.length; i++) a[i] = (a[i] > 0 ? a[i] - 0.5 : 0.5 - b[i]) * cell; this.sdfR = a; }
    const F = this.fach = new Map(); for (const q of [...this.formen, ...this.marks.map((m) => ({ x: m.x, z: m.z, c: Math.cos(m.yaw), s: Math.sin(m.yaw), hw: m.hw, hl: m.hl, r: m.r || 0, o: -1, immer: true }))]) {
      const R = (q.r || Math.hypot(q.hw, q.hl)) + 1.5; for (let i = Math.floor((q.x - R) / 8); i <= (q.x + R) / 8; i++) for (let j = Math.floor((q.z - R) / 8); j <= (q.z + R) / 8; j++) { const k = i * 4096 + j; let l = F.get(k); if (!l) F.set(k, l = []); l.push(q); }
    }
  }

  // Ein festes Ding verschwindet (geparktes Auto wird geklaut): nur dort neu rechnen, wo sich etwas ändert. Liefert eine Funktion, die es zurückbringt
  platzFrei(x, z, yaw, hw, hl) {
    const { w, h, cell, ox, oz, grid } = this, F = this.sdf, n = Math.ceil(18 / cell), ci = Math.floor((x - ox) / cell), cj = Math.floor((z - oz) / cell), i0 = Math.max(0, ci - n), j0 = Math.max(0, cj - n), W = Math.min(w, ci + n) - i0, H = Math.min(h, cj + n) - j0, alt = [], zell = [], R = hl + 7;
    const nah = this.marks.filter((o) => Math.hypot(o.x - x, o.z - z) < 40 + Math.hypot(o.hw, o.hl)), rechne = () => {
      const s = new Uint8Array(W * H), f = new Uint8Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const o = (j + j0) * w + i + i0; s[j * W + i] = (grid[o] === 1 || grid[o] === 2) && this.roadF[o] < 0 || this.edgeF[o] < 0.2 ? 1 : 0; }
      for (const m of nah) this.#cells(m, (o) => { const i = o % w - i0, j = Math.floor(o / w) - j0; if (i >= 0 && j >= 0 && i < W && j < H) s[j * W + i] = 1; });
      for (let i = 0; i < s.length; i++) f[i] = 1 - s[i]; const a = edt(s, W, H), b = edt(f, W, H); for (let i = 0; i < a.length; i++) a[i] = (a[i] > 0 ? a[i] - 0.5 : 0.5 - b[i]) * cell; return a;
    };
    const vor = rechne(); this.#cells({ x, z, yaw, hw, hl }, (o) => { if (grid[o] === 2 || grid[o] === 1) { zell.push(o, grid[o]); grid[o] = 0; } }); const nach = rechne();
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i, o = (j + j0) * w + i + i0; if (nach[k] > vor[k] + 0.01 && Math.abs(F[o] - vor[k]) < 0.4 && Math.hypot(ox + (i + i0 + 0.5) * cell - x, oz + (j + j0 + 0.5) * cell - z) < R) { alt.push(o, F[o]); F[o] = Math.min(nach[k], 9); } }
    return () => { for (let k = 0; k < alt.length; k += 2) F[alt[k]] = alt[k + 1]; for (let k = 0; k < zell.length; k += 2) grid[zell[k]] = zell[k + 1]; };
  }

  // Zellen in einem gedrehten Rechteck {x, z, yaw, hw, hl}
  #cells(o, fn) {
    const { w, h, cell, ox, oz } = this, r = Math.hypot(o.hw, o.hl) + 1, c = Math.cos(o.yaw), s = Math.sin(o.yaw);
    for (let j = Math.max(0, Math.floor((o.z - r - oz) / cell)); j <= Math.min(h - 1, (o.z + r - oz) / cell); j++) for (let k = Math.max(0, Math.floor((o.x - r - ox) / cell)); k <= Math.min(w - 1, (o.x + r - ox) / cell); k++) {
      const dx = ox + (k + 0.5) * cell - o.x, dz = oz + (j + 0.5) * cell - o.z;
      if (Math.abs(dx * c - dz * s) <= o.hw + 0.1 && Math.abs(dx * s + dz * c) <= o.hl + 0.1) fn(j * w + k);
    }
  }

  sample(F, x, z) {
    const fx = (x - this.ox) / this.cell - 0.5, fz = (z - this.oz) / this.cell - 0.5, i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0 || j < 0 || i >= this.w - 1 || j >= this.h - 1) return -20;
    const u = fx - i, v = fz - j, o = j * this.w + i;
    return (F[o] * (1 - u) + F[o + 1] * u) * (1 - v) + (F[o + this.w] * (1 - u) + F[o + this.w + 1] * u) * v;
  }

  waterAt(x, z) { return this.sample(this.edgeF, x, z) < 0; }

  isFree(x, z, pad = 1.5) { return this.sample(this.sdf, x, z) > pad; }
  // Bauplatz für Villa und Landeplatz: Bäume und parkende Autos zählen nicht, die werden dort weggeräumt
  bauFrei(x, z, pad) { return this.sample(this.sdf0 || this.sdf, x, z) > pad; }
  neuFest() { this.sdf0 = this.sdf; this.#solid(); }
  near() { return []; }
  nearWalls() { return []; }
  curveAt() { return null; }
  underCover() { return false; }

  // Kreis aus festen Dingen herausschieben -> { nx, nz, depth } oder null
  push(x, z, r) {
    if (this.fach) return this.#pushGenau(x, z, r);
    const d = this.sample(this.sdf, x, z);
    if (d >= r) return null;
    const h = 0.7; let nx = this.sample(this.sdf, x + h, z) - this.sample(this.sdf, x - h, z), nz = this.sample(this.sdf, x, z + h) - this.sample(this.sdf, x, z - h);
    const l = Math.hypot(nx, nz);
    if (l < 1e-4) return null;
    return { nx: nx / l, nz: nz / l, depth: Math.min(1.5, r - d) };
  }

  #pushGenau(x, z, r) {
    let d = this.sample(this.sdfR, x, z), nx = 0, nz = 0, hoch = -1;   // hoch = Höhe des festen Dings (-1: Berg oder Wasser)
    if (d < r) { const h = 0.7, F = this.sdfR; nx = this.sample(F, x + h, z) - this.sample(F, x - h, z); nz = this.sample(F, x, z + h) - this.sample(F, x, z - h); const l = Math.hypot(nx, nz); if (l < 1e-4) d = 1e9; else { nx /= l; nz /= l; } }
    const l = this.fach.get(Math.floor(x / 8) * 4096 + Math.floor(z / 8)); if (l) {
      const str = this.sample(this.roadF, x, z) > 0;
      for (const q of l) {
        if (q.fuss && r > 0.6 || !q.immer && (str && !q.auto || q.o >= 0 && !this.grid[q.o])) continue; const dx = x - q.x, dz = z - q.z;   // auf der Straße stehen nur geparkte Autos im Weg; geklautes Auto ist weg
        if (q.r) { const e = Math.hypot(dx, dz), D = e - q.r; if (D < d) { d = D; hoch = 0; nx = e > 1e-4 ? dx / e : 1; nz = e > 1e-4 ? dz / e : 0; } continue; }
        const a = dx * q.c - dz * q.s, b = dx * q.s + dz * q.c, u = Math.abs(a) - q.hw, v = Math.abs(b) - q.hl, aus = u > 0 && v > 0, D = aus ? Math.hypot(u, v) : Math.max(u, v); if (D >= d) continue;
        if (q.bau) { q.feld = q.bau(); q.bau = null; }
        if (q.feld) {   // echtes Hausmodell: Abstand zum wirklichen Umriss
          const F = q.feld, les = (px, pz) => { const fx = Math.max(0, Math.min(F.w - 1.001, (px - F.x0) / F.st - 0.5)), fz = Math.max(0, Math.min(F.h - 1.001, (pz - F.z0) / F.st - 0.5)), i = Math.floor(fx), j = Math.floor(fz), e = fx - i, g = fz - j, o = j * F.w + i; return (F.F[o] * (1 - e) + F.F[o + 1] * e) * (1 - g) + (F.F[o + F.w] * (1 - e) + F.F[o + F.w + 1] * e) * g; };
          const D2 = les(dx, dz); if (D2 >= d) continue; const gx = les(dx + 0.3, dz) - les(dx - 0.3, dz), gz = les(dx, dz + 0.3) - les(dx, dz - 0.3), l2 = Math.hypot(gx, gz); if (l2 > 1e-4) { d = D2; nx = gx / l2; nz = gz / l2; hoch = q.h; continue; }
        }
        const na = aus ? u / D * Math.sign(a) : u > v ? Math.sign(a) || 1 : 0, nb = aus ? v / D * Math.sign(b) : u > v ? 0 : Math.sign(b) || 1; d = D; hoch = q.h; nx = na * q.c + nb * q.s; nz = -na * q.s + nb * q.c;
      }
    }
    return d < r ? { nx, nz, depth: Math.min(1.5, r - d), hoch } : null;
  }
  // Steht an dieser Stelle in Höhe y eine Wand? (Kamera)
  wand(x, y, z, dach) { if (y >= 5 || !this.fach) return dach > y - 0.3 && !(y < 5 && this.isFree(x, z, 0.2)); const p = this.push(x, z, 0.2); return !!p && (p.hoch >= 0 ? p.hoch : dach) > y - 0.3; }

  collide(ph) {
    let hit = 0;
    for (const off of [1.6, 0, -1.6]) {
      const f = ph.forward, c = this.push(ph.position.x + f.x * off, ph.position.z + f.z * off, 1.0);
      if (!c) continue;
      ph.position.x += c.nx * c.depth; ph.position.z += c.nz * c.depth;
      const into = -(ph.velocity.x * c.nx + ph.velocity.z * c.nz);
      if (into > 0) {
        ph.velocity.x += c.nx * into * 1.2; ph.velocity.z += c.nz * into * 1.2;
        ph.velocity.multiplyScalar(Math.max(0.55, 1 - into * 0.022));
        hit = Math.max(hit, into);
        const ty = Math.atan2(-c.nz, c.nx), dir = Math.cos(ph.yaw - ty) >= 0 ? ty : ty + Math.PI;
        ph.yaw += Math.atan2(Math.sin(dir - ph.yaw), Math.cos(dir - ph.yaw)) * 0.13;
      }
      ph.speed = ph.velocity.dot(ph.forward);
    }
    ph.wallHit = Math.max(ph.wallHit || 0, hit);
    return hit;
  }

  sees(ax, az, bx, bz) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 1.8);
    for (let k = 1; k < n; k++) {
      const i = Math.floor((ax + (bx - ax) * k / n - this.ox) / this.cell), j = Math.floor((az + (bz - az) * k / n - this.oz) / this.cell);
      if (this.grid[j * this.w + i] === 2 && this.roadF[j * this.w + i] < 0) return false;
    }
    return true;
  }

  // ------------------------------------------------------------ Bauen
  #roadworks(r) {
    const bars = [], cones = [], trucks = [], used = new Set();
    const good = this.edges.filter((e) => e.len > 75 && e.w < 13);
    for (let t = 0; t < 60 && used.size < 7; t++) {
      const e = good[Math.floor(r() * good.length)]; if (used.has(e.id)) continue; used.add(e.id);
      const s0 = 26 + r() * (e.len - 70), side = r() < 0.5 ? 1 : -1, q = e.w / 4;
      for (const [s, sd] of [[s0, side], [s0 + 19, -side]]) {
        const p = this.at(e, s, sd * q), o = { x: p.x, z: p.z, yaw: p.yaw, hw: q - 0.2, hl: 0.5, e, s0: s - 1, s1: s + 1, side: sd };
        bars.push(o); this.marks.push(o); this.obstacles.push(o);
        for (let k = 1; k <= 3; k++) cones.push(this.at(e, s - sd * k * 3, sd * (q + (k - 2) * 0.8)));
      }
    }
    const busy = new Set(used);
    for (let t = 0; t < 60 && trucks.length < 7; t++) {
      const e = good[Math.floor(r() * good.length)]; if (busy.has(e.id)) continue; busy.add(e.id);
      const s = 25 + r() * (e.len - 50), side = r() < 0.5 ? 1 : -1, p = this.at(e, s, side * (e.w / 2 - 1.5)), o = { x: p.x, z: p.z, yaw: p.yaw + (side > 0 ? 0 : Math.PI), hw: 1.25, hl: 3.7, e, s0: s - 4, s1: s + 4, side };
      trucks.push(o); this.marks.push(o); this.obstacles.push(o);
    }
    const tex = new THREE.CanvasTexture((() => {
      const c = document.createElement('canvas'); c.width = 128; c.height = 32; const x = c.getContext('2d');
      for (let i = -1; i < 8; i++) { x.fillStyle = i % 2 ? '#f2f2f2' : '#e5201f'; x.beginPath(); x.moveTo(i * 16 - 8, 32); x.lineTo(i * 16 + 8, 0); x.lineTo(i * 16 + 24, 0); x.lineTo(i * 16 + 8, 32); x.fill(); }
      return c;
    })()); tex.colorSpace = THREE.SRGBColorSpace;
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), Z = new THREE.Vector3();
    const inst = (geo, mat, list, f, shadow = true) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); m.count = list.length; list.forEach((o, i) => { f(o); m.setMatrixAt(i, M.compose(P, Q.setFromAxisAngle(U, o.yaw || 0), Z)); }); m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); return m; };
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    inst(box, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }), bars, (o) => { P.set(o.x, 0, o.z); Z.set(o.hw * 2, 1.1, o.hl * 1.2); });
    inst(new THREE.ConeGeometry(0.28, 0.75, 10).translate(0, 0.375, 0), new THREE.MeshStandardMaterial({ color: '#ff6a10', emissive: '#ff4a00', emissiveIntensity: 0.2 }), cones, (o) => { P.set(o.x, 0, o.z); Z.set(1, 1, 1); });
    const lamps = bars.flatMap((o) => [-0.6, 0.6].map((k) => ({ x: o.x + Math.cos(o.yaw) * o.hw * k, z: o.z - Math.sin(o.yaw) * o.hw * k })));
    this.workLamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.6, 0.2), toneMapped: false });
    inst(new THREE.SphereGeometry(0.17, 8, 6), this.workLamp, lamps, (o) => { P.set(o.x, 1.27, o.z); Z.set(1, 1, 1); }, false);
    // Lastwagen: Koffer mit Aufschrift, schräges Fahrerhaus, Scheiben, Spiegel, Stoßstangen, Lichter und Räder mit Felgen (ein Netz je Stoff für alle zusammen)
    const T = THREE, bx = (w, h, l, x, y, z) => new T.BoxGeometry(w, h, l).translate(x, y + h / 2, z), eins = (L) => mergeGeometries(L.map((g) => (g.index ? g.toNonIndexed() : g))), da = (o) => { P.set(o.x, 0, o.z); Z.set(1, 1, 1); };
    const seiten = (f) => [-1, 1].flatMap(f), form = new T.Shape([[1.75, 0.55], [3.68, 0.55], [3.7, 1.5], [3.3, 2.62], [1.75, 2.66]].map(([z, y]) => new T.Vector2(-z, y)));
    const M0 = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.55, ...o }), blech = fotoStoff(M0('#eceef1'), 'stadt', 'fabrikblech', { m: 2.6, k: 0.45, r: 0.8, lokal: true });
    inst(eins([bx(2.5, 2.7, 5.2, 0, 0.72, -1.1)]), blech, trucks, da);
    inst(eins([new T.ExtrudeGeometry(form, { depth: 2.3, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }).translate(0, 0, -1.15).rotateY(Math.PI / 2)]), M0('#2a6bd1', { roughness: 0.3, metalness: 0.35 }), trucks, da);
    inst(eins([bx(0.9, 0.22, 7, 0, 0.5, -0.2), bx(2.45, 0.3, 0.16, 0, 0.36, 3.78), bx(2.45, 0.16, 0.12, 0, 0.42, -3.78), bx(1.5, 0.42, 0.05, 0, 0.85, 3.76), bx(0.04, 2.5, 0.05, 0, 0.82, -3.71), ...[0.98, 3.2].map((y) => bx(2.4, 0.06, 0.05, 0, y, -3.71)), ...seiten((k) => [bx(0.1, 0.5, 0.26, k * 1.42, 1.6, 3.3), bx(0.24, 0.04, 0.05, k * 1.3, 2, 3.3), bx(0.08, 0.5, 2.6, k * 1.16, 0.3, -0.2), bx(0.04, 0.5, 0.05, k * 0.35, 1.5, -3.73)])]), M0('#1d2026', { roughness: 0.7 }), trucks, da);
    const sch = new T.PlaneGeometry(2.05, 0.95).rotateX(-0.343).translate(0, 2.03, 3.565);
    inst(eins([sch, ...seiten((k) => [bx(0.02, 0.72, 0.95, k * 1.205, 1.62, 2.7)])]), M0('#0e1a26', { roughness: 0.06, metalness: 0.6, envMapIntensity: 1.4 }), trucks, da);
    const licht = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3), q = new T.Color(c); for (let i = 0; i < n; i++) q.toArray(a, i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; };
    inst(eins(seiten((k) => [licht(bx(0.36, 0.2, 0.06, k * 0.92, 0.9, 3.77), '#fff6dc'), licht(bx(0.12, 0.2, 0.06, k * 1.15, 0.9, 3.75), '#ff9a2a'), licht(bx(0.3, 0.16, 0.06, k * 0.98, 0.58, -3.8), '#e0141c')])), new T.MeshBasicMaterial({ vertexColors: true }), trucks, da, false);
    const bild = (() => { const c = document.createElement('canvas'); c.width = 1024; c.height = 400; const x = c.getContext('2d'); x.fillStyle = '#2a6bd1'; x.beginPath(); x.moveTo(0, 400); x.lineTo(0, 300); x.lineTo(1024, 190); x.lineTo(1024, 400); x.fill(); x.fillStyle = '#ffb81f'; x.beginPath(); x.moveTo(0, 296); x.lineTo(1024, 184); x.lineTo(1024, 160); x.lineTo(0, 276); x.fill(); x.fillStyle = '#16264a'; x.font = 'italic 900 128px system-ui'; x.textBaseline = 'middle'; x.fillText('APEX CARGO', 52, 112, 900); x.fillStyle = '#ffffff'; x.font = '700 50px system-ui'; x.fillText('Schnell. Sicher. Da.', 480, 330, 500); const q = new T.CanvasTexture(c); q.colorSpace = T.SRGBColorSpace; q.anisotropy = 8; return q; })();
    inst(eins(seiten((k) => [new T.PlaneGeometry(4.9, 1.92).rotateY(k * Math.PI / 2).translate(k * 1.262, 2.1, -1.1)])), M0('#ffffff', { map: bild, transparent: true, roughness: 0.5 }), trucks, da, false);
    const raeder = trucks.flatMap((o) => [-2.45, 2.7].map((d) => ({ x: o.x + Math.sin(o.yaw) * d, z: o.z + Math.cos(o.yaw) * d, yaw: o.yaw }))), rad = (r, w, x) => new T.CylinderGeometry(r, r, w, 20).rotateZ(Math.PI / 2).translate(x, 0.5, 0);
    inst(eins(seiten((k) => [rad(0.5, 0.34, k * 1.06)])), M0('#17181b', { roughness: 0.92 }), raeder, da);
    inst(eins(seiten((k) => [rad(0.27, 0.36, k * 1.065), rad(0.09, 0.42, k * 1.07)])), M0('#b9bec6', { roughness: 0.35, metalness: 0.7 }), raeder, da, false);
  }

  #lamps() {
    const L = [];
    for (const e of this.edges) for (let s = 16, k = 0; s < e.len - 10; s += 30, k++) {
      const side = k % 2 ? 1 : -1, p = this.at(e, s, side * (e.w / 2 + 1.0)), i = this.#idx(p.x, p.z);
      if (this.roadF[i] > -0.4 || this.grid[i] === 1 || this.grid[i] === 2) continue;
      L.push({ x: p.x, z: p.z, yaw: p.yaw + (side > 0 ? Math.PI : 0) });
      this.marks.push({ x: p.x, z: p.z, yaw: 0, hw: 0.35, hl: 0.35, r: 0.12 });
    }
    this.lampen = L;
    const M = new THREE.Matrix4(), pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.12, 7, 7).translate(0, 3.5, 0), new THREE.MeshStandardMaterial({ color: '#2f333b', roughness: 0.45, metalness: 0.7 }), L.length);
    const arm = new THREE.InstancedMesh(new THREE.BoxGeometry(1.9, 0.09, 0.12).translate(-0.9, 7, 0), pole.material, L.length), head = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.1, 0.32).translate(-1.6, 6.92, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.85, 1.15), toneMapped: false }), L.length);
    L.forEach((o, i) => { M.makeRotationY(o.yaw).setPosition(o.x, 0, o.z); pole.setMatrixAt(i, M); arm.setMatrixAt(i, M); head.setMatrixAt(i, M); });
    pole.castShadow = true; this.lampKopf = head.material;
    for (const m of [pole, arm, head]) m.frustumCulled = false;
    this.group.add(pole, arm, head);
    if (this.banners && L.length) {   // bunte Stadtfahnen an den Laternen
      const c = document.createElement('canvas'); c.width = 64; c.height = 192; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 192); x.fillStyle = 'rgba(0,0,0,.28)'; for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(0, 112 + k * 24); x.lineTo(64, 88 + k * 24); x.lineTo(64, 98 + k * 24); x.lineTo(0, 122 + k * 24); x.fill(); } x.fillStyle = '#10131c'; x.font = 'italic 900 58px system-ui'; x.textAlign = 'center'; x.fillText('A', 30, 66);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const f = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.62, 1.86).translate(0.42, 4.7, 0), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, side: THREE.DoubleSide }), L.length), C = new THREE.Color(), pal = ['#ff4d6d', '#ffb703', '#19c2b0', '#3a86ff', '#9b5de5', '#ff7a2f'];
      L.forEach((o, i) => { M.makeRotationY(o.yaw).setPosition(o.x, 0, o.z); f.setMatrixAt(i, M); f.setColorAt(i, C.set(pal[(Math.floor(Math.abs(o.x) / 90) + Math.floor(Math.abs(o.z) / 90) + (o.x > 0 ? 2 : 0)) % pal.length])); }); f.frustumCulled = false; this.group.add(f);
    }
  }

  #idx(x, z) { return Math.max(0, Math.min(this.h - 1, Math.floor((z - this.oz) / this.cell))) * this.w + Math.max(0, Math.min(this.w - 1, Math.floor((x - this.ox) / this.cell))); }

  // Bild für die Shader: R = Straßenabstand, G = Uferabstand
  #sea() {
    const n = this.w * this.h, d = new Uint8Array(n * 2), c = (v) => Math.max(0, Math.min(255, v));
    for (let i = 0; i < n; i++) { d[i * 2] = c((this.roadF[i] + 4) * 21.25); d[i * 2 + 1] = c((this.edgeF[i] + 40) * 5); }
    const t = this.mapTex = new THREE.DataTexture(d, this.w, this.h, THREE.RGFormat);
    t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
    const uv = `(vWp.xz - vec2(${this.ox.toFixed(2)}, ${this.oz.toFixed(2)})) / vec2(${(this.w * this.cell).toFixed(2)}, ${(this.h * this.cell).toFixed(2)})`;
    this.uvGlsl = uv;
    const m = new THREE.MeshStandardMaterial({ color: '#0d5f86', roughness: 0.1, metalness: 0.1, envMapIntensity: 0.5, transparent: !!this.ohneMauer });
    this.seaU = { value: 0 };
    m.onBeforeCompile = (sh) => {
      worldPos(sh); sh.uniforms.uT = this.seaU; sh.uniforms.uMap = { value: t };
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; uniform float uT; uniform sampler2D uMap; ${NOISE}
        float sF(vec2 p){ return iN(p * 0.22 + uT * vec2(0.16, 0.1)) + 0.5 * iN(p * 0.55 - uT * vec2(0.2, 0.27)) + 0.22 * iN(p * 1.4 + uT * vec2(0.5, -0.3)); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 mu = ${uv}; float shore = 40.0;
        if (mu.x > 0.0 && mu.y > 0.0 && mu.x < 1.0 && mu.y < 1.0) shore = -(texture2D(uMap, mu).g * 51.0 - 40.0);
        if (shore < -4.0) discard;   // unter dem Land kein Meer (sonst schimmert es von weit oben durch)
        float sh1 = exp(-max(shore, 0.0) / 11.0);
        diffuseColor.rgb = mix(vec3(0.006, 0.075, 0.15), vec3(0.05, 0.42, 0.45), sh1) * (0.85 + 0.3 * iN(vWp.xz * 0.02 + uT * 0.02));
        float fa = 1.0 / (1.0 + length(vViewPosition) * 0.004); float fo = fa * smoothstep(0.62, 0.95, iN(vWp.xz * 0.7 + uT * 0.35) * 0.55 + 0.5 * sin(shore * 1.5 + uT * 1.4 + iN(vWp.xz * 0.12) * 5.0) * 0.6 + 0.35) * exp(-max(shore, 0.0) / 4.0);
        { float a = 1.0 - abs(2.0 * iN(vWp.xz * 1.9 + uT * vec2(0.12, -0.09)) - 1.0), b = 1.0 - abs(2.0 * iN(vWp.xz * 4.7 - uT * vec2(0.1, 0.16)) - 1.0); fo *= mix(0.25 + 0.75 * smoothstep(0.5, 0.95, a * 0.6 + b * 0.5), 1.0, smoothstep(40.0, 120.0, length(vViewPosition))); }   // Schaum als feines Netz
        ${this.ohneMauer ? 'float saum = smoothstep(1.0, 0.0, abs(shore + 1.35 + 0.55 * sin(uT * 0.7 + iN(vWp.xz * 0.09) * 6.0)) / 0.5) * step(530.0, vWp.z) * (0.45 + 0.55 * iN(vWp.xz * 3.1)); fo = max(fo, saum * 0.8); if (vWp.z > 530.0) diffuseColor.a = clamp(mix(0.3, 1.0, smoothstep(-2.5, 5.5, shore)) + fo * 0.6, 0.0, 1.0);' : ''}
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9), fo * 0.75);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float dist = length(vViewPosition), fd = 1.0 / (1.0 + dist * 0.02 + dist * dist * 0.00012), e = 0.35, h0 = sF(vWp.xz);
          vec3 wn = normalize(vec3(-(sF(vWp.xz + vec2(e, 0.0)) - h0) / e * 0.42 * fd, 1.0, -(sF(vWp.xz + vec2(0.0, e)) - h0) / e * 0.42 * fd));
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(0.07 + min(0.2, length(vViewPosition) * 0.0004), 0.7, fo);');
    };
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), m);
    sea.position.y = -1.7; sea.name = 'Sea'; this.group.add(sea);
  }

  #road() {
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, metalness: 0 }), hi = fein(this.quality), fo = fotoAn('stadt'), fk = fotoKey('stadt'); m.customProgramCacheKey = () => 'netRoad' + fk + (hi ? 'F' : '') + this.ox + '/' + this.w;
    m.onBeforeCompile = (sh) => {
      worldPos(sh); sh.uniforms.uMap = { value: this.mapTex }; strasseNass(sh);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; uniform sampler2D uMap; uniform float uNassW, uRegenW, uZeitW; float rRough, rNass, rWell; ${NOISE}${fo ? fotoGlsl('stadt') : ''}
float rdAt(vec2 q) { return texture2D(uMap, ${this.uvGlsl.replace('vWp.xz', 'q')}).r * 12.0 - 4.0; }`)
        .replace('#include <color_fragment>', `
        vec4 mp = texture2D(uMap, ${this.uvGlsl}); float rd = mp.r * 12.0 - 4.0;
        if (rd < -0.85) discard;
        vec2 p = vWp.xz; float px = fwidth(rd) + 0.015;
        float far = clamp(length(vViewPosition) / 90.0, 0.0, 1.0);
        float n1 = iN(p * 0.16), n2 = iN(p * 1.3), n3 = mix(iN(p * 19.0), 0.5, far), n4 = mix(iN(p * 47.0), 0.5, far);
        vec3 c = vec3(0.052, 0.054, 0.06) * (0.72 + n1 * 0.4 + n2 * 0.22) * (0.75 + n3 * 0.3 + n4 * 0.25);
        ${fo ? `fotoWelt(vWp, vec3(0.0, 1.0, 0.0)); float flk = step(0.8, iN(floor(p / vec2(3.1, 2.3)) * 3.7)), sth = iH(floor(p / 100.0 + 0.5) + 11.0); int fli = flk > 0.5 ? (sth < 0.5 ? ${F('stadt', 'asphaltneu')} : ${F('stadt', 'asphaltgrob')}) : sth < 0.55 ? ${F('stadt', 'asphalt')} : sth < 0.8 ? ${F('stadt', 'asphaltflick')} : ${F('stadt', 'asphaltbox')}; if (uFA > 0.5) c = max(fotoNatur(vec3(0.066, 0.065, 0.066) * (0.62 + n1 * 0.6 + n2 * 0.18), fli, 3.2, 1.55 - 0.4 * flk, 1.5), vec3(0.008));` : ''}
        float patchy = smoothstep(0.66, 0.68, iN(floor(p / vec2(5.0, 3.5)) * 3.7)); c *= 1.0 - patchy * 0.28;       // geflickte Stellen
        float cr = abs(iN(p * 0.42 + 9.0) - 0.5) + 0.03 * n2; c *= 1.0 - (1.0 - smoothstep(0.0, 0.012, cr)) * 0.5 * (1.0 - far);   // Risse
        float wear = 0.62 + 0.38 * smoothstep(0.25, 0.6, iN(p * 2.3) * 0.7 + n3 * 0.3);
        float line = smoothstep(0.35 - px, 0.35, rd) * (1.0 - smoothstep(0.5, 0.5 + px, rd));
        c = mix(c, vec3(0.78), line * wear);
        float curb = 1.0 - smoothstep(-px, 0.0, rd);
        c = mix(c, vec3(0.42, 0.41, 0.39) * (0.8 + 0.3 * n2) * (0.88 + 0.12 * step(0.06, fract((p.x + p.y) * 0.7))), curb);
        ${fo ? 'if (uFA > 0.5) { fWN *= 1.0 - 0.6 * line; }' : ''}
        rRough = mix(0.82 - n1 * 0.18, 0.6, line); rNass = 0.0; rWell = 0.0;
        ${hi ? STRASSE : ''}
        ${fo && hi ? 'if (rNass > 0.02 && rNass < 0.98) rRough = rNass > 0.5 ? 0.03 : 0.8;' : ''}   // kein heller Saum am Pfützenrand
        ${STRASSE_NASS}
        diffuseColor.rgb = c;`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (hi ? STRASSE_KORN + STRASSE_RINGE : ''))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = rRough;')
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>' + (this.quality === 'ultra' ? '\n  gl_FragColor.a = 1.0 - 0.9 * clamp(max(rNass, rWell), 0.0, 1.0);   // wie nass: für die Spiegelungen in PostFX' : ''))
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )\n  radiance *= 1.0 - ${hi ? '0.2' : '0.78'} * uNassW;\n#endif`);
      if (fo) fotoEinbau(sh, 'stadt', { an: '(1.0 - smoothstep(0.0, 0.25, rNass)) * (1.0 - min(1.0, uNassW * 0.8 + rWell))', glanz: false });
    };
    const T = 14, W = this.w * this.cell / T, H = this.h * this.cell / T, has = new Uint8Array(T * T);
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) if (this.roadF[j * this.w + i] > -1.5) has[Math.floor(j / this.h * T) * T + Math.floor(i / this.w * T)] = 1;
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) if (has[j * T + i]) {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2), m); q.position.set(this.ox + (i + 0.5) * W, 0, this.oz + (j + 0.5) * H);
      q.receiveShadow = true; q.name = 'CityGround'; this.group.add(q);
    }
    // Mittelstriche + Zebrastreifen als flache Aufkleber
    const pos = [], idx = [];
    const quad = (x, z, yaw, hw, hl) => { const c = Math.cos(yaw), s = Math.sin(yaw), o = pos.length / 3; for (const [a, b] of [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]]) pos.push(x + a * c + b * s, 0.012, z - a * s + b * c); idx.push(o, o + 2, o + 1, o, o + 3, o + 2); };
    for (const e of this.edges) {
      for (let s = 11; s < e.len - 11; s += 7) { const p = this.at(e, s); quad(p.x, p.z, p.yaw, 0.08, 1.5); }
      if (e.kind === 'road' && e.len > 45) for (const s of [11, e.len - 11]) for (let k = -e.w / 2 + 1.1; k < e.w / 2 - 0.8; k += 1.05) { const p = this.at(e, s, k); quad(p.x, p.z, p.yaw, 0.26, 1.5); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const dm = new THREE.MeshStandardMaterial({ color: '#c9c9c4', roughness: 0.65, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    if (fo) {   // Farbe ist abgefahren: Löcher bis auf den Asphalt, grauer Schmutz
      dm.customProgramCacheKey = () => 'netStreifen';
      dm.onBeforeCompile = (sh) => { worldPos(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; ${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 p = vWp.xz; float weit = smoothstep(25.0, 80.0, length(vViewPosition)), ab = iN(p * 1.1 + 13.0) * 0.5 + iN(p * 7.0) * 0.28 + iN(p * 31.0) * 0.22;
          if (ab > mix(0.64, 2.0, weit)) discard; diffuseColor.rgb *= mix(0.55 + 0.45 * smoothstep(0.64, 0.42, ab), 0.85, weit) * (0.82 + 0.25 * iN(p * 0.6)); }`); };
    }
    const d = new THREE.Mesh(g, dm);
    d.receiveShadow = true; this.group.add(d);
  }

  // Kaimauer (Insel) / Geländer (Brücke) genau an der Kante, an der man nicht weiterfahren kann
  #quay() {
    const { w, h, cell, ox, oz } = this, K = this.edgeF, buckets = new Map();
    const stone = [0.55, 0.5, 0.42], cap = [0.75, 0.71, 0.62], rail = [0.62, 0.65, 0.7], neon = [0.95, 0.12, 0.42];
    const P = (i, j) => K[j * w + i], X = (i) => ox + (i + 0.5) * cell, Zz = (j) => oz + (j + 0.5) * cell;
    const wall = (ax, az, bx, bz) => {
      let nx = az - bz, nz = bx - ax; const l = Math.hypot(nx, nz); if (l < 1e-3) return; nx /= l; nz /= l;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2; if (this.ohneMauer?.(mx, mz)) return;   // flacher Strand
      if (this.sample(K, mx + nx, mz + nz) < this.sample(K, mx - nx, mz - nz)) { nx = -nx; nz = -nz;[ax, az, bx, bz] = [bx, bz, ax, az]; }   // n zeigt an Land
      const bridge = this.sample(this.landF, mx, mz) < -1, H = bridge ? 0.95 : 0.5, T = bridge ? 0.22 : 0.4, key = Math.floor(mx / 210) * 100 + Math.floor(mz / 210);
      let b = buckets.get(key); if (!b) buckets.set(key, b = { p: [], n: [], c: [], i: [] });
      const Q = (v, n, c) => { const o = b.p.length / 3; for (const q of v) { b.p.push(...q); b.n.push(...n); b.c.push(...c); } b.i.push(o, o + 1, o + 2, o, o + 2, o + 3); };
      const ox1 = ax - nx * T, oz1 = az - nz * T, ox2 = bx - nx * T, oz2 = bz - nz * T, c1 = bridge ? rail : stone;
      const y1 = bridge ? H - 0.24 : H;
      Q([[ax, -0.12, az], [bx, -0.12, bz], [bx, y1, bz], [ax, y1, az]], [nx, 0, nz], c1);
      if (bridge) Q([[ax, y1, az], [bx, y1, bz], [bx, H, bz], [ax, H, az]], [nx, 0, nz], neon);
      Q([[ax, H, az], [bx, H, bz], [ox2, H, oz2], [ox1, H, oz1]], [0, 1, 0], bridge ? neon : cap);
      Q([[ox2, -2.4, oz2], [ox1, -2.4, oz1], [ox1, H, oz1], [ox2, H, oz2]], [-nx, 0, -nz], c1);
    };
    for (let j = 1; j < h - 2; j++) for (let i = 1; i < w - 2; i++) {
      const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1), k = (a > 0) | (b > 0) << 1 | (c > 0) << 2 | (d > 0) << 3;
      if (!k || k === 15) continue;
      const T = () => [X(i) + cell * a / (a - b), Zz(j)], R = () => [X(i + 1), Zz(j) + cell * b / (b - c)], B = () => [X(i) + cell * d / (d - c), Zz(j + 1)], L = () => [X(i), Zz(j) + cell * a / (a - d)];
      const seg = (p, q) => wall(...p, ...q);
      if (k === 1 || k === 14) seg(L(), T()); else if (k === 2 || k === 13) seg(T(), R()); else if (k === 4 || k === 11) seg(R(), B()); else if (k === 8 || k === 7) seg(B(), L());
      else if (k === 3 || k === 12) seg(L(), R()); else if (k === 6 || k === 9) seg(T(), B()); else if (k === 5) { seg(L(), T()); seg(R(), B()); } else { seg(T(), R()); seg(B(), L()); }
    }
    const mat = fotoStoff(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), 'stadt', 'sandblock', { m: 1.8 });
    this.quayTris = 0;
    for (const b of buckets.values()) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setIndex(b.i);
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; this.group.add(m); this.quayTris += b.i.length / 3;
    }
    // Brückenpfeiler
    const pil = [];
    for (const e of this.edges) for (let s = 10; s < e.len - 6; s += 22) { const p = this.at(e, s); if (this.sample(this.landF, p.x, p.z) < -3) pil.push([p, e.w]); }
    const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#9a958a', roughness: 0.9 }), Math.max(1, pil.length)), M = new THREE.Matrix4(), q = new THREE.Quaternion(); pm.count = pil.length;
    pil.forEach(([p, w2], i) => pm.setMatrixAt(i, M.compose(new THREE.Vector3(p.x, -1.6, p.z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw), new THREE.Vector3(w2 + 2.4, 2.4, 1.6))));
    pm.frustumCulled = false; this.group.add(pm);
  }

  update(dt, time, cam) {
    this.seaU.value = time;
    if (this.workLamp) this.workLamp.color.setRGB(3, 1.6, 0.2).multiplyScalar((time * 1.6) % 1 < 0.5 ? 1 : 0.15);
    if (cam && (this.cullT -= dt) <= 0) {
      this.cullT = 0.2;
      for (const c of this.chunks) { const d = Math.hypot(c.x - cam.x, c.z - cam.z) - c.r; c.mesh.visible = d < (c.flat ? this.far * 1.6 : this.far + Math.max(0, c.h - 15) * 6); c.mesh.castShadow = c.shadow && d < 130; }
    }
  }
}
