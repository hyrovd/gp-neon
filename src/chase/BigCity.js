import * as THREE from 'three';
import { echteHaeuser } from './Haeuser.js?v=20261231132308';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NetCity, NOISE, worldPos, rng, edt } from './NetCity.js?v=20261231132308';
import { buildingMaterial } from './City.js?v=20261231132308';
import { ortePlan, orteBauen, betonTex } from './Orte.js?v=20261231132308';
import { umlandPlan, umlandBauen, tanne } from './Umland.js?v=20261231132308';
import { kranGeo, schiff } from './Hafen.js?v=20261231132308';
import { fein, Gras, hausTeile, parker, strassenLeben, baeume, palmen } from './Details.js?v=20261231132308';
import { fotoAn, fotoGlsl, fotoEinbau, fotoKey, fotoStoff, F, Fw, fotoSaat } from '../utils/foto.js?v=20261231132308';
import { hausform, DACH_H, AUTO_L } from './Varianten.js?v=20261231132308';
import { stadionPlan, stadionBauen } from './Stadion.js?v=20261231132308';
import { mehrPlan, mehrBauen } from './AktivMehr.js?v=20261231132308';
import { baueViertel, HAEUSER, PARKER, LAENGE } from './Viertel.js?v=20261231132308';

// Apex City: eigene große Stadt bei Tag (2 x 2 km), komplett berechnet.
// Mitte: Hochhäuser · Süden: Strand · Osten: Hafen · Westen: Flugplatz · Nordwesten: Villen · Nordosten: Berge mit Tunnel · außen herum: Autobahn.
// x = Osten, z = Süden (Meter). Straßen sind überall eben (y = 0), Berge stehen daneben.

export const BIG_SIZE = 2000;
const H = BIG_SIZE / 2, CELL = 2, NC = BIG_SIZE / CELL, C4 = 4, N4 = BIG_SIZE / C4;
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const HT = new Float64Array(512 * 512).fill(-1);   // schon berechnete Zufallswerte (ganze Zahlen -256 … 255)
const hashI = (i, j) => { if (i < -256 || j < -256 || i > 255 || j > 255) return hash(i, j); const o = (j + 256) * 512 + i + 256; return HT[o] >= 0 ? HT[o] : (HT[o] = hash(i, j)); };
const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = sm(0, 1, x - i), v = sm(0, 1, z - j); return (hashI(i, j) * (1 - u) + hashI(i + 1, j) * u) * (1 - v) + (hashI(i, j + 1) * (1 - u) + hashI(i + 1, j + 1) * u) * v; };
const fbm = (x, z) => noise(x, z) * 0.55 + noise(x * 2.1, z * 2.1) * 0.28 + noise(x * 4.3, z * 4.3) * 0.17;

const RUNWAY = { x: -790, z: -20, w: 38, l: 640 };
// Gipfel: x, z, Höhe, Radius
const PEAKS = [[420, -660, 165, 230], [250, -840, 130, 200], [720, -640, 150, 200], [560, -880, 150, 220], [60, -780, 80, 180], [830, -420, 70, 140], [365, -485, 95, 135], [-380, -690, 34, 110], [-640, -640, 48, 140], [-480, -870, 70, 170], [-120, -560, 26, 90]];

// Strand: ab der Linie STRAND(x) fällt der Sand flach ins Meer ab. SAND = so weit (m) kann man hineinlaufen
export const STRAND = (x) => 565 + 14 * Math.sin(x * 0.011) + 8 * Math.sin(x * 0.027 + 2), SAND = 10;
const strandHoch = (x, z) => { const d = z - STRAND(x); return d <= 0 ? 0 : d < SAND ? -2.35 * (d / SAND) ** 1.15 : -2.35 - (d - SAND) * 0.35; };
const shore = (x, z) => Math.min(565 + 14 * Math.sin(x * 0.011) + 8 * Math.sin(x * 0.027 + 2) - z, x + 935 + 9 * Math.sin(z * 0.017), 885 - x, z + 945 + 10 * Math.sin(x * 0.013));   // + = Land
const zone = (x, z) => (x > 640 && z > -90 ? 'hafen' : x < -545 && Math.abs(z) < 420 ? 'flug' : z > 400 ? 'strand' : z < -395 && x < -70 ? 'villa' : z < -375 ? 'berg' : Math.abs(x) < 306 && Math.abs(z) < 206 ? 'city' : 'mitte');
// Strandstraße: erst dahinter liegt Sand. Davor ein gepflasterter Streifen mit den Häusern, dann Wiese
const PROM = [[-560, 480], [-300, 492], [0, 496], [300, 490], [560, 470]];
const promZ = (x) => { const k = Math.max(0, Math.min(3, PROM.findIndex((p, i) => i < 4 && x < PROM[i + 1][0]))), a = PROM[x >= 560 ? 3 : k], b = PROM[x >= 560 ? 4 : k + 1]; return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0]))); };
const belag = (x, z) => { const zn = zone(x, z); if (zn !== 'strand') return zn; const d = promZ(x) - z; return d < 1 ? 'strand' : d < 54 && x > -556 && x < 590 ? 'city' : 'mitte'; };

// ------------------------------------------------------------ Straßen
function roads() {
  const nodes = [], edges = [], id = {};
  const node = (n, x, z) => { id[n] = nodes.length; nodes.push([x, z]); };
  // Punkte weich verbinden (Catmull-Rom) und alle ~6 m abtasten
  const edge = (a, b, w, kind = 'road', name = '', via = []) => {
    const P = [nodes[id[a]], ...via, nodes[id[b]]], out = [];
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2, n = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 6));
      for (let k = 0; k < n; k++) { const t = k / n, q = t * t, c = q * t; out.push(...[0, 1].map((d) => 0.5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * q + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * c))); }
    }
    out.push(...P[P.length - 1]); edges.push([id[a], id[b], w, kind, name, out]);
  };
  for (let j = 0; j < 5; j++) for (let i = 0; i < 7; i++) node(`g${i}${j}`, -300 + i * 100, -200 + j * 100);
  for (let j = 0; j < 5; j++) for (let i = 0; i < 7; i++) { if (i < 6) edge(`g${i}${j}`, `g${i + 1}${j}`, 12.8, 'road', i === 2 && j === 2 ? 'nord' : ''); if (j < 4) edge(`g${i}${j}`, `g${i}${j + 1}`, 12.8); }
  for (const [n, x, z] of [['RN', 0, -345], ['RNE', 500, -300], ['RE', 590, 0], ['RSE', 530, 310], ['RS', 0, 335], ['RSW', -470, 300], ['RW', -480, 0], ['RNW', -450, -310],
    ['P0', -560, 480], ['P1', -300, 492], ['P2', 0, 496], ['P3', 300, 490], ['P4', 560, 470], ['HA', 700, -40], ['HB', 710, 200], ['HC', 700, 420], ['AA', -620, -240], ['AM', -620, 0], ['AB', -620, 240],
    ['V1', -560, -470], ['V2', -470, -600], ['V3', -270, -520], ['V4', -210, -680], ['V5', -340, -800], ['M1', 660, -470], ['M2', 560, -620], ['M3', 690, -770], ['M4', 420, -790], ['M5', 170, -640], ['S0', -238, -764], ['S1', -202, -806]]) node(n, x, z);
  const A = (a, b, via) => edge(a, b, 17, 'motorway', '', via);
  A('RNW', 'RN', [[-230, -355]]); A('RN', 'RNE', [[260, -350]]); A('RNE', 'RE', [[575, -170]]); A('RE', 'RSE', [[590, 170]]); A('RSE', 'RS', [[290, 350]]); A('RS', 'RSW', [[-250, 345]]); A('RSW', 'RW', [[-505, 160]]); A('RW', 'RNW', [[-485, -170]]);
  for (const [a, b, v] of [['g30', 'RN'], ['g60', 'RNE'], ['g62', 'RE', [[450, 14]]], ['g64', 'RSE'], ['g34', 'RS'], ['g04', 'RSW'], ['g02', 'RW'], ['g00', 'RNW'],
    ['RS', 'P2'], ['RSW', 'P0', [[-530, 390]]], ['RSE', 'P4'], ['P0', 'P1'], ['P1', 'P2'], ['P2', 'P3'], ['P3', 'P4'], ['RE', 'HA'], ['HA', 'HB'], ['HB', 'HC'], ['HC', 'P4', [[640, 470]]], ['RSE', 'HB', [[630, 230]]],
    ['RW', 'AM'], ['AA', 'AM'], ['AM', 'AB'], ['AB', 'RSW', [[-560, 300]]], ['AA', 'RNW', [[-560, -310]]]]) edge(a, b, 11.5, 'road', '', v);
  const K = (a, b, v) => edge(a, b, 10, 'country', '', v);
  K('RNW', 'V1', [[-500, -380], [-590, -400]]); K('V1', 'V2', [[-600, -540], [-540, -570]]); K('V2', 'V3', [[-400, -560], [-350, -600], [-300, -570]]); K('V3', 'RN', [[-200, -470], [-100, -440], [-40, -390]]); K('V3', 'V4', [[-180, -580]]); K('V4', 'S0'); K('S0', 'V5'); K('S0', 'S1', [[-222, -795]]); K('S1', 'V4', [[-168, -782], [-158, -730]]); K('V5', 'V2', [[-430, -780], [-480, -700]]);
  K('RNE', 'M1', [[610, -330], [570, -400], [690, -400]]); K('M1', 'M2', [[620, -530], [500, -540]]); K('M2', 'M3', [[640, -640], [600, -710], [700, -700]]); K('M3', 'M4', [[640, -830], [560, -780], [490, -830]]); K('M4', 'M5', [[340, -740], [360, -690], [270, -720], [240, -640]]); K('M5', 'RN', [[120, -560], [180, -500], [60, -470], [40, -400]]); K('M5', 'V4', [[60, -690], [-60, -640], [-130, -700]]);
  edge('M5', 'RNE', 11, 'country', 'tunnel');
  return { nodes, edges };
}

function layout() {
  const R = roads(), r = rng(4242), { edges } = R;
  // Punkte entlang einer Kante (alle 2 m) mit Meterangabe
  const walk = (e, fn) => { let s = 0; const p = e[5]; for (let i = 2; i < p.length; i += 2) { const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], l = Math.hypot(dx, dz); for (let q = 0; q < l; q += 2) fn(p[i - 2] + dx * q / l, p[i - 1] + dz * q / l, s + q, dx / l, dz / l); s += l; } return s; };
  const tun = edges.find((e) => e[4] === 'tunnel'), tl = walk(tun, () => {}), tunnel = { s0: 100, s1: tl - 95, half: tun[2] / 2, a: R.nodes[tun[0]], b: R.nodes[tun[1]], len: tl };
  const tdx = (tunnel.b[0] - tunnel.a[0]) / tl, tdz = (tunnel.b[1] - tunnel.a[1]) / tl;
  Object.assign(tunnel, { dx: tdx, dz: tdz, yaw: Math.atan2(tdx, tdz) });
  const inTunnel = (x, z, pad = 0) => { const px = x - tunnel.a[0], pz = z - tunnel.a[1], s = px * tdx + pz * tdz; return s > tunnel.s0 && s < tunnel.s1 && Math.abs(px * tdz - pz * tdx) < tunnel.half + pad; };
  // Abstand zum Straßenrand (4-m-Raster), offene Straßen ohne das Tunnelstück
  const dist = (skip) => {
    const m = new Uint8Array(N4 * N4);
    for (const e of edges) walk(e, (x, z, s) => { if (skip && e === tun && s > tunnel.s0 && s < tunnel.s1) return; const h = e[2] / 2; for (let j = Math.floor((z - h + H) / C4); j <= (z + h + H) / C4; j++) for (let i = Math.floor((x - h + H) / C4); i <= (x + h + H) / C4; i++) if (i >= 0 && j >= 0 && i < N4 && j < N4 && Math.hypot((i + 0.5) * C4 - H - x, (j + 0.5) * C4 - H - z) <= h) m[j * N4 + i] = 1; });
    const d = edt(m, N4, N4); return (x, z) => { const fx = Math.max(0, Math.min(N4 - 1.001, (x + H) / C4 - 0.5)), fz = Math.max(0, Math.min(N4 - 1.001, (z + H) / C4 - 0.5)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, o = j * N4 + i; return ((d[o] * (1 - u) + d[o + 1] * u) * (1 - v) + (d[o + N4] * (1 - u) + d[o + N4 + 1] * u) * v) * C4 - C4 / 2; };
  };
  const roadD = dist(false), openD = dist(true);
  const height = (x, z) => {
    let h = 0; for (const [px, pz, ph, pr] of PEAKS) { const q = Math.hypot(x - px, z - pz) / pr; if (q < 1.25) h = Math.max(h, ph * (1 - sm(0, 1.25, q))); }
    if (h > 0) h *= sm(4, 60, Math.hypot(Math.max(0, Math.abs(x + 190) - 88), Math.max(0, -806 - z < 0 ? z + 806 : 0))) * (0.55 + 0.9 * fbm(x * 0.013, z * 0.013)) * sm(8, 75, openD(x, z)) * sm(4, 60, shore(x, z));
    if (inTunnel(x, z, 5)) h = Math.max(h, 9.5);
    return h < 0.35 ? 0 : h;
  };
  const grid = new Uint8Array(NC * NC), roof = new Float32Array(NC * NC);
  const sx = new Float64Array(NC), sz = new Float64Array(NC), sn = new Float64Array(NC);   // Uferlinien nur einmal pro Spalte/Zeile
  for (let i = 0; i < NC; i++) { const x = (i + 0.5) * CELL - H; sx[i] = STRAND(x) + SAND; sn[i] = 945 + 10 * Math.sin(x * 0.013); sz[i] = 935 + 9 * Math.sin(x * 0.017); }
  for (let j = 0; j < NC; j++) for (let i = 0; i < NC; i++) { const x = (i + 0.5) * CELL - H, z = (j + 0.5) * CELL - H, o = j * NC + i; if (z > sx[i] || x + sz[j] < 0 || x > 885 || z + sn[i] < 0) { grid[o] = 3; continue; } if (z < -330) { const h = height(x, z); roof[o] = h; if (h > 0.9) grid[o] = 2; } }
  // gedrehtes Rechteck: prüfen / eintragen
  const cells = (x, z, w, d, yaw, fn) => { const c = Math.cos(yaw), s = Math.sin(yaw), q = Math.hypot(w, d) / 2 + 1; for (let j = Math.floor((z - q + H) / CELL); j <= (z + q + H) / CELL; j++) for (let i = Math.floor((x - q + H) / CELL); i <= (x + q + H) / CELL; i++) { const dx = (i + 0.5) * CELL - H - x, dz = (j + 0.5) * CELL - H - z; if (Math.abs(dx * c - dz * s) <= w / 2 && Math.abs(dx * s + dz * c) <= d / 2) { if (i < 0 || j < 0 || i >= NC || j >= NC || fn(j * NC + i, (i + 0.5) * CELL - H, (j + 0.5) * CELL - H) === false) return false; } } return true; };
  const free = (x, z, w, d, yaw = 0, gap = 2, rd = 2.5) => cells(x, z, w + gap * 2, d + gap * 2, yaw, (o, px, pz) => grid[o] === 0 && roadD(px, pz) > rd);
  // formen = genaue Maße aller festen Dinge (r > 0: runder Stamm). Das 2-m-Raster ist nur für Karte, Verkehr und Bauplätze
  const fest = new Uint8Array(NC * NC), formen = [];
  const solid = (x, z, w, d, yaw, h, v = 2, r = 0, auto = 0) => { let n = 0; cells(x, z, w, d, yaw, (o) => { grid[o] = v; roof[o] = Math.max(roof[o], h); fest[o] = 1; n++; }); formen.push({ x, z, h, c: Math.cos(yaw), s: Math.sin(yaw), hw: w / 2, hl: d / 2, r, auto, o: n ? Math.floor((z + H) / CELL) * NC + Math.floor((x + H) / CELL) : -1 }); };
  const keep = [];   // freie Plätze: Landeplätze, Vorplätze
  const L = { towers: [], tops: [], villas: [], sheds: [], boxes: [], palms: [], pines: [], trees: [], umbrellas: [], pads: [], parks: [], places: {}, hangars: [], planes: [], cranes: [] };
  keep.push([-190, -872, 98]);   // Skidorf
  const pad = (x, z) => { L.pads.push([x, z]); keep.push([x, z, 11]); };
  const kept = (x, z, q) => keep.some(([a, b, c]) => Math.hypot(a - x, b - z) < c + q);
  for (const [x, z] of [[50, -50], [-690, -120], [-690, 130], [790, 120], [150, 528], [-420, 528], [350, 270], [-390, -250]]) pad(x, z);
  const tower = (x, z, w, d, h, tag) => { solid(x, z, w, d, 0, h); L.towers.push([x, z, w, d, h, tag]); if (h > 55 && !tag) { const h2 = h + 6 + r() * 26; L.tops.push([x, z, w * 0.62, d * 0.62, h2, h]); cells(x, z, w * 0.62, d * 0.62, 0, (o) => { roof[o] = h2; }); } };
  // Innenstadt: 6 x 4 Blöcke
  const special = { 21: 'bank', 42: 'casino', 11: 'juwelier', 31: 'park', 22: 'station' };   // Spalte*10 + Zeile
  for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) {
    const cx = -250 + i * 100, cz = -150 + j * 100, sp = special[i * 10 + j], mid = 1 - Math.hypot(cx, cz * 1.3) / 330;
    if (sp === 'park') { L.parks.push([cx, cz, 78, 78]); for (let k = 0; k < 26; k++) { const x = cx + (r() - 0.5) * 70, z = cz + (r() - 0.5) * 70; if (!kept(x, z, 3)) L.trees.push([x, z, 0.8 + r() * 0.5]); } continue; }
    if (sp) {   // Eingang zeigt nach Süden (+z), davor ein Vorplatz
      const [w, d, h] = { bank: [44, 36, 17], casino: [60, 40, 24], juwelier: [34, 24, 11], station: [42, 26, 12] }[sp];
      if (sp === 'station') {   // Polizeistation: links das Haus, rechts die offene Garage mit 3 Toren, Ausfahrt nach Süden
        const fz = cz + 7; tower(cx - 15, cz - 6, 42, 26, 12, sp); solid(cx + 22, cz - 18, 28, 2, 0, 6.6); solid(cx + 7, cz - 6, 2, 26, 0, 6.6); solid(cx + 37, cz - 6, 2, 26, 0, 6.6);
        cells(cx + 22, cz - 6, 28, 26, 0, (o) => { roof[o] = Math.max(roof[o], 6.6); }); keep.push([cx + 10, cz + 24, 30]);
        L.station = { x: cx - 15, z: fz, w: 42, d: 26, h: 12, bays: [cx + 12.8, cx + 22, cx + 31.2], bz: cz - 5, out: cz + 31, gx: cx + 22 }; tower(cx - 26, cz - 34, 30, 16, 40); continue;
      }
      // steht in der Häuserreihe direkt am Gehweg, links und rechts Läden, dahinter eine Gasse und weitere Häuser
      const fz = cz + 35; tower(cx, fz - d / 2, w, d, h, sp); L.places[sp] = { x: cx, z: fz, w, d, h, cx, cz: fz - d / 2 };
      for (const [a, b, bw, bd, bh] of HAEUSER[sp]) tower(cx + a, fz + b, bw, bd, bh);
      for (const [a, kind] of PARKER[sp]) solid(cx + a, fz + 7, LAENGE[kind], 2, 0, 0, 1, 0, 1);
      continue;
    }
    if (r() < 0.3) tower(cx, cz, 62, 58, 60 + 95 * Math.max(0.1, mid) + r() * 40);
    else for (const [a, b] of [[-20, -20], [20, -20], [-20, 20], [20, 20]]) if (r() < 0.93) tower(cx + a, cz + b, 32 + 2 * Math.floor(r() * 3), 32 + 2 * Math.floor(r() * 3), 18 + r() * 40 + Math.max(0, mid) * (30 + r() * 95));
  }
  // parkende Autos am Bordstein (gelten auch auf "Niedrig" als feste Hindernisse, damit zu zweit alles gleich ist)
  const vorn = [...Object.values(L.places).map((q) => [q.x, q.z + 4, 46, 9]), [L.station.x + 24, L.station.z + 16, 46, 30]], leer = (x, z, q) => !kept(x, z, q) && !vorn.some(([a, b, w, d]) => Math.abs(a - x) < w && Math.abs(b - z) < d);
  L.leer = leer; L.parker = parker((x, z, q) => leer(x, z, q) && free(x, z, 2, 2, 0, 0, -1.5)); for (const [x, z, yaw, , n] of L.parker) solid(x, z, Math.abs(Math.sin(yaw)) > 0.5 ? AUTO_L[n] : 2, Math.abs(Math.sin(yaw)) > 0.5 ? 2 : AUTO_L[n], 0, 0, 1, 0, 1);
  // Rand der anderen Straßen bebauen
  for (const e of edges) {
    if (e[4] === 'tunnel') continue;
    const P = []; const len = walk(e, (x, z, s, dx, dz) => P.push([x, z, s, dx, dz]));
    for (const side of [1, -1]) for (let s = 18; s < len - 16;) {
      const p = P[Math.min(P.length - 1, Math.floor(s / 2))], zn = zone(p[0] - p[4] * side * 20, p[1] + p[3] * side * 20), at = (lat) => [p[0] - p[4] * side * lat, p[1] + p[3] * side * lat], half = e[2] / 2;
      if (zn === 'mitte' || (zn === 'strand' && (p[1] + p[3] * side * 20) < 478)) {
        const w = 18 + 2 * Math.floor(r() * 8), d = 16 + 2 * Math.floor(r() * 6), [x0, z0] = at(half + 7 + Math.max(w, d) / 2), x = Math.round(x0 / 2) * 2, z = Math.round(z0 / 2) * 2;
        if (!kept(x, z, w / 2 + 3) && free(x, z, w, d)) tower(x, z, w, d, zn === 'strand' ? 14 + r() * 26 : 9 + r() * 26); s += w * 0.6 + 8;
      } else if (zn === 'villa') {
        const w = 15 + r() * 4, d = 11 + r() * 3, yaw = Math.atan2(p[4] * side, -p[3] * side), [x, z] = at(half + 12 + d / 2);
        if (!kept(x, z, 12) && free(x, z, w + 6, d + 12, yaw)) { solid(x, z, w, d, yaw, 8.5); L.villas.push([x, z, w, d, yaw, r()]); } s += w + 14;
      } else if (zn === 'hafen') {
        const w = 26 + 2 * Math.floor(r() * 6), d = 20, [x0, z0] = at(half + 8 + w / 2), x = Math.round(x0 / 2) * 2, z = Math.round(z0 / 2) * 2;
        if (side * (p[4]) > 0 && !kept(x, z, w / 2 + 3) && free(x, z, w, d)) { solid(x, z, w, d, 0, 11); L.sheds.push([x, z, w, d, 9, r()]); } s += 34;
      } else s += 20;
    }
  }
  // Hafen: Containerstapel am Wasser, Kräne
  for (let z = -40; z < 440; z += 17) for (const x of [752, 768, 816, 832]) { if (r() < 0.25 || kept(x, z, 9) || !free(x, z, 13, 3, 0, 1)) continue; const n = 1 + Math.floor(r() * 4); solid(x, z, 12.2, 2.5, 0, n * 2.6); for (let k = 0; k < n; k++) L.boxes.push([x + (r() - 0.5) * 0.3, k * 2.6, z, r()]); }
  for (const z of [20, 200, 360]) { L.cranes.push([866, z]); for (const [a, b] of [[-7, -8], [-7, 8], [7, -8], [7, 8]]) solid(866 + a, z + b, 2, 2, 0, 3); }
  // Flugplatz
  for (const z of [-290, -60, 60, 300]) if (free(-672, z, 40, 34, 0, 1)) { solid(-672, z, 40, 34, 0, 13); L.hangars.push([-672, z, 40, 34]); }
  for (const [x, z, y] of [[-735, -190, 2.3], [-735, 40, 1.2], [-730, 210, 2]]) { solid(x, z, 5, 26, y, 4, 1); L.planes.push([x, z, y]); }
  // Bepflanzung
  for (const e of edges) { const pr = [e[0], e[1]].every((n) => R.nodes[n][1] > 440); if (!pr) continue; walk(e, (x, z, s, dx, dz) => { if (Math.floor(s / 2) % 8 === 0) for (const k of [-1, 1]) { const px = x - dz * k * (e[2] / 2 + 2.4), pz = z + dx * k * (e[2] / 2 + 2.4); if (!kept(px, pz, 2) && free(px, pz, 1, 1, 0, 0, 1)) L.palms.push([px, pz, 0.85 + r() * 0.4]); } }); }
  for (let k = 0; k < 900; k++) { const x = (r() - 0.5) * 1700, z = 508 + r() * 48; if (shore(x, z) < 6 || kept(x, z, 3) || roadD(x, z) < 4) continue; if (k % 9 === 0) L.palms.push([x, z, 0.8 + r() * 0.5]); else if (k % 5 === 0) L.umbrellas.push([x, z, r()]); }
  for (let k = 0; k < 7000 && L.pines.length < 1500; k++) { const x = -720 + r() * 1580, z = -925 + r() * 560, h = height(x, z); if (shore(x, z) < 12 || inTunnel(x, z, 8) || kept(x, z, 4) || roadD(x, z) < 5 || h > 95) continue; if (h > 0 || free(x, z, 2, 2, 0, 1, 5)) (h > 14 || x > -70 ? L.pines : L.trees).push([x, z, 0.75 + r() * 0.7, h]); }
  for (let k = 0; k < 900; k++) { const x = (r() - 0.5) * 1050, z = (r() - 0.5) * 700; if (zone(x, z) === 'city' || kept(x, z, 3) || !free(x, z, 2, 2, 0, 2, 3)) continue; L.trees.push([x, z, 0.8 + r() * 0.5]); }
  for (let x = -580, k = 0; x < 590; x += 13) for (let z = 404; z < 484; z += 13, k++) { const px = x + (hash(k, 3) - 0.5) * 9, pz = z + (hash(7, k) - 0.5) * 9, b = belag(px, pz); if (b === 'strand' || hash(k, k + 5) > (b === 'mitte' ? 0.55 : 0.3) || kept(px, pz, 5) || !free(px, pz, 4, 4, 0, 2, 4)) continue; L.trees.push([px, pz, 0.75 + hash(k, 11) * 0.5]); }
  // niedrige Häuser bekommen eine von zehn Dachformen (gilt überall, damit Hubschrauber und Freunde dasselbe Dach sehen)
  for (const t of L.towers) { const [x, z, w, d, h, tag] = t; if (tag || h > 46 || L.pads.some(([a, b]) => Math.hypot(a - x, b - z) < 32)) continue; const n = Math.floor(hash(x * 0.71 + 5, z * 0.53) * 10); if (n === 9 && h > 34) continue; t[5] = null; t[6] = n; cells(x, z, w, d, 0, (o) => { roof[o] = Math.max(roof[o], h + DACH_H(n, Math.min(w, d))); }); }
  ortePlan({ shore, kept, free, solid, roadD }, L);
  stadionPlan(L, grid, roof, cells, solid); mehrPlan({ kept, free, solid, cells }, L, grid, roof);
  for (const [t, r] of [[L.trees, 0.3], [L.palms, 0.28], [L.pines, 0.34]]) for (const [x, z, k, h] of t) if (!h) solid(x, z, 1.9, 1.9, 0, 0, 1, r * Math.max(0.7, Math.min(1.6, k || 1)));
  umlandPlan({ edges, walk, zone, kept, free, solid, height, inTunnel }, L);
  // Kleine Sachen am Strand: nur genaue Formen, nichts im Raster. fuss = nur für Menschen, Autos fahren drüber. Je Teil [x, z, Breite, Tiefe, Radius, fuss]
  const klein = (x, z, yaw, teile) => { const c = Math.cos(yaw), s = Math.sin(yaw); for (const [a, b, w, d, q = 0, f = 1] of teile) formen.push({ x: x + a * c + b * s, z: z - a * s + b * c, h: 0, c, s, hw: w / 2, hl: d / 2, r: q, o: -1, fuss: f }); };
  const TEILE = { volley: [[-4.4, 0, 0, 0, 0.15, 0], [4.4, 0, 0, 0, 0.15, 0], [0, 0, 8.8, 0.2, 0, 0]], bretter: [[0, 0.3, 7, 0.7], [4.2, 0.6, 0, 0, 0.1]], turm: [[-0.9, 2.1, 1, 1.2]], decken: [[-3.3, -2.5, 0, 0, 0.1], [0.1, 0.1, 0, 0, 0.1], [2.9, -2.1, 0, 0, 0.1]] };
  for (const [x, z, yaw, art] of L.strand || []) if (TEILE[art]) klein(x, z, yaw, TEILE[art]); for (const [x, z, q] of L.umbrellas) klein(x, z, q * 6, [[0, 0, 0, 0, 0.15], [1.4, 0, 0.7, 1.95]]);
  const rest = grid.map((v, o) => (fest[o] ? 0 : v));   // Berge und Wasser: bleiben im Raster
  return { map: { w: NC, h: NC, cell: CELL, ox: -H, oz: -H, grid, rest, formen: formen.filter((f) => f.o < 0 || grid[f.o]), nodes: R.nodes, edges, roads: edges.map((e) => [e[2], 0, e[5]]) }, L, roof, height, roadD, inTunnel, tunnel, zone };
}

// Stadtplan nur einmal pro Sitzung berechnen (im Menü schon vorbereitet)
let PLAN = null;
export const plan = () => (PLAN ||= layout());

// Oberfläche mit Muster aus der Weltposition: 'putz' (Wand), 'ziegel' (Dach), 'stein' (Quader), 'laub' (Blätter)
const PATTERN = {
  putz: 'c *= 0.84 + 0.2 * iN(q * 0.7) + 0.14 * mix(iN(q * 14.0), 0.5, f); c *= 1.0 - 0.22 * smoothstep(0.9, 0.0, vWp.y);',
  ziegel: 'float r0 = floor(vWp.y / 0.2); c *= 0.72 + 0.3 * mix(smoothstep(0.0, 0.35, fract(vWp.y / 0.2)), 0.6, f) + 0.24 * mix(iN(vec2(floor(q.x / 0.32 + 0.5 * mod(r0, 2.0)) * 3.7, r0 * 5.1)), 0.5, f);',
  stein: 'float r0 = floor(vWp.y / 0.8); vec2 b = vec2(fract(q.x / 1.6 + 0.5 * mod(r0, 2.0)), fract(vWp.y / 0.8)); c *= 1.0 - 0.3 * (1.0 - step(0.02, b.x) * step(0.035, b.y)) * (1.0 - f); c *= 0.84 + 0.2 * iN(q * 0.9) + 0.12 * iN(vec2(floor(q.x / 1.6 + 0.5 * mod(r0, 2.0)) * 2.3, r0 * 4.7));',
  laub: 'c *= 0.62 + 0.4 * iN(q * 2.2) + 0.45 * mix(iN(q * 9.0), 0.5, f);',
};
const MFOTO = { putz: ['putz', 3.5, 0.9], ziegel: ['dachrot', 2.4, 1.2], stein: ['ziegelhell', 3.4, 1.1] };
function patterned(mat, kind) {
  if (fotoAn('stadt') && MFOTO[kind]) { const [n, m, r] = MFOTO[kind]; return fotoStoff(mat, 'stadt', n, { m, r }); }
  mat.onBeforeCompile = (sh) => {
    worldPos(sh);
    sh.vertexShader = sh.vertexShader.replace('vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;', `
      #ifdef USE_INSTANCING
        vWp = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
      #else
        vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; ${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 N = abs(cross(dFdx(vWp), dFdy(vWp))); vec2 q = vec2(N.x > N.z ? vWp.z : vWp.x, vWp.y); if (N.y > max(N.x, N.z)) q = vWp.xz;
        float f = clamp(length(vViewPosition) / 90.0, 0.0, 1.0); vec3 c = diffuseColor.rgb; ${PATTERN[kind]} diffuseColor.rgb = c; }`);
  };
  mat.customProgramCacheKey = () => 'muster-' + kind;
  return mat;
}

export class BigCity extends NetCity {
  constructor({ quality = 'high' } = {}) {
    const D = plan();
    super(D.map, { quality, size: BIG_SIZE, banners: true });
    this.kind = 'big'; this.big = true;
    this.roofF = D.roof.slice(); this.rc = CELL; this.pads = D.L.pads; this.places = D.L.places; this.plan = D.L; this.station = D.L.station; this.runway = RUNWAY; this.tunnel = D.tunnel; this.inTunnel = D.inTunnel;
    this.#ground(D); this.#towers(D.L); this.#villas(D.L); this.#harbour(D.L); this.#airfield(D.L); this.#plants(D.L); this.#tunnel(D.tunnel); this.#ramps(); umlandBauen(this, D, (...a) => this.#tiled(...a)); stadionBauen(this); mehrBauen(this, D.L); orteBauen(this, D, (...a) => this.#tiled(...a));
    // Reihenfolge: erst Häuser, dann Straße, Boden, Meer – Verdecktes wird so gar nicht erst berechnet
    this.group.traverse((o) => { if (o.isMesh) o.renderOrder = o.name === 'Sea' ? 3 : o.name === 'CityGround' ? (o.material.vertexColors ? 2 : 1) : 0; });
  }

  // Sprungschanzen: Rampe in Fahrtrichtung auf der rechten Spur
  #ramps() {
    const r = rng(99), L = this.ramps = []; this.docks = [];
    for (let t = 0; t < 400 && L.length < 9; t++) {
      const { e, s } = this.randomSpot(45, r); if (e.name === 'tunnel' || (t < 250 && e.kind === 'road' && e.w > 12)) continue;
      const dir = r() < 0.5 ? 1 : -1, lat = -dir * e.w * 0.25, p = this.at(e, s, lat), q = this.at(e, s + dir * 60, lat); if (Math.abs(Math.atan2(Math.sin(q.yaw - p.yaw), Math.cos(q.yaw - p.yaw))) > 0.12) continue;   // Landung muss gerade sein
      if (this.obstacles.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 75) || L.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 260)) continue;
      const yaw = p.yaw + (dir > 0 ? 0 : Math.PI), o = { x: p.x, z: p.z, yaw, w: Math.min(4.6, e.w * 0.42), l: 9.5, h: 1.75, sx: Math.sin(yaw), cz: Math.cos(yaw) }; L.push(o);
      const s1 = s + dir * o.l; this.obstacles.push({ x: p.x, z: p.z, yaw, e, s0: Math.min(s, s1) - 1, s1: Math.max(s, s1) + 1, side: Math.sign(lat) });
    }
    const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#23262e'; x.fillRect(0, 0, 128, 256); x.strokeStyle = '#ffd23a'; x.lineWidth = 16; for (let y = 60; y < 300; y += 64) { x.beginPath(); x.moveTo(18, y); x.lineTo(64, y - 40); x.lineTo(110, y); x.stroke(); } x.fillStyle = '#ff5a1e'; x.fillRect(0, 0, 8, 256); x.fillRect(120, 0, 8, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const g = new THREE.BufferGeometry(), v = [[-0.5, 0, 0], [0.5, 0, 0], [0.5, 1, 1], [-0.5, 1, 1], [-0.5, 0, 1], [0.5, 0, 1]], P = [], U = [], tri = (a, b, d, u) => { for (const [i, q] of [[a, u[0]], [b, u[1]], [d, u[2]]]) { P.push(...v[i]); U.push(...q); } };
    tri(0, 2, 1, [[0, 0], [1, 1], [1, 0]]); tri(0, 3, 2, [[0, 0], [0, 1], [1, 1]]); const k = [[0.02, 0.5], [0.02, 0.6], [0.05, 0.6]]; tri(0, 4, 3, k); tri(1, 2, 5, k); tri(3, 4, 5, k); tri(3, 5, 2, k);
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals();
    this.#inst(g, new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, side: THREE.DoubleSide }), L, (o, Q, E, Z) => { Q.set(o.x, 0.01, o.z); E.y = o.yaw; Z.set(o.w, o.h, o.l); });
    // Bootsanleger: vom Land hinaus, bis genug Wasser da ist
    for (const [x0, z0, dx, dz] of [[-150, 520, 0, 1], [330, 520, 0, 1], [850, 330, 1, 0], [850, -20, 1, 0], [-900, 330, -1, 0]]) for (let s = 0; s < 160; s++) { const px = x0 + dx * s, pz = z0 + dz * s; if (this.sample(this.edgeF, px, pz) < -3.6) { this.docks.push([px, pz, dx ? 0 : Math.PI / 2]); break; } }
  }
  rampAt(x, z) { for (const o of this.ramps) { const dx = x - o.x, dz = z - o.z; if (dx * dx + dz * dz > 140) continue; const a = dx * o.sx + dz * o.cz; if (a > 0 && a < o.l && Math.abs(dx * o.cz - dz * o.sx) < o.w / 2 + 0.4) return o.h * a / o.l; } return 0; }

  dachHoch(x, z, w, d, h) { for (let j = Math.ceil((z - d / 2 + H) / CELL - 0.5); j <= Math.floor((z + d / 2 + H) / CELL - 0.5); j++) for (let i = Math.ceil((x - w / 2 + H) / CELL - 0.5); i <= Math.floor((x + w / 2 + H) / CELL - 0.5); i++) if (this.roofF[j * NC + i] > 0) this.roofF[j * NC + i] = h(((i + 0.5) * CELL - H - x) / w, ((j + 0.5) * CELL - H - z) / d); }
  roofAt(x, z) { const i = Math.floor((x + H) / CELL), j = Math.floor((z + H) / CELL); return i < 0 || j < 0 || i >= NC || j >= NC ? 0 : this.roofF[j * NC + i]; }
  underCover(x, z) { return this.inTunnel(x, z, 0.5); }

  #inst(geo, mat, list, f, { shadow = true, color } = {}) {
    if (!list.length) return null;
    const m = new THREE.InstancedMesh(geo, mat, list.length), M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), Z = new THREE.Vector3(), C = new THREE.Color();
    list.forEach((o, i) => { P.set(0, 0, 0); E.set(0, 0, 0); Z.set(1, 1, 1); f(o, P, E, Z); m.setMatrixAt(i, M.compose(P, Q.setFromEuler(E), Z)); if (color) m.setColorAt(i, color(o, C, i)); });
    m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); this.group.add(m); return m;
  }
  // große Mengen in Kacheln teilen: was weit weg ist, wird nicht gezeichnet
  #tiled(parts, list, f, far, opt) {
    const T = new Map(); for (const o of list) { const k = `${Math.floor(o[0] / 250)},${Math.floor(o[1] / 250)}`; if (!T.has(k)) T.set(k, []); T.get(k).push(o); }
    for (const [k, l] of T) { const [a, b] = k.split(',').map(Number); for (const [geo, mat, o] of parts) { const m = this.#inst(geo, mat, l, f, { ...opt, ...o }); if (o?.name) { m.name = o.name; m.userData.hydrant = o.name === 'hydrant'; } (this.tiles ||= []).push({ m, x: (a + 0.5) * 250, z: (b + 0.5) * 250, far, ab: o?.ab ?? -1, shadow: m.castShadow }); } }
  }

  // ------------------------------------------------------------ Gelände
  #ground(D) {
    const st = 8, n = BIG_SIZE / st, T = 5, q = n / T, hs = new Float32Array((n + 1) * (n + 1));
    const X = (i) => i * st - H; this.hs = hs;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) hs[j * (n + 1) + i] = X(j) < -320 ? D.height(X(i), X(j)) : 0;
    const col = new THREE.Color(), put = { city: '#8b8a86', mitte: '#78a04a', strand: '#e2cc98', hafen: '#85857f', flug: '#84a84e', villa: '#66a03c', berg: '#7a8a4e' };
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 6 });
    const fo = fotoAn('stadt'), fk = fotoKey('stadt'); mat.customProgramCacheKey = () => 'bigBoden' + fk;
    mat.onBeforeCompile = (sh) => {
      worldPos(sh); sh.uniforms.uMap = { value: this.mapTex };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aStr; flat varying float vStr;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vStr = aStr;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nflat varying float vStr; varying vec3 vWp; uniform sampler2D uMap; ${NOISE}${fo ? fotoGlsl('stadt') : ''}`).replace('#include <color_fragment>', `#include <color_fragment>
        { ${fo ? 'vec3 bas = diffuseColor.rgb; fotoWelt(vWp, cross(dFdx(vWp), dFdy(vWp)));' : ''} vec2 p = vWp.xz; if (texture2D(uMap, ${this.uvGlsl}).g * 51.0 - 40.0 < -0.3 && vStr < 0.5) discard; { vec2 tq = vWp.xz - vec2(${(D.tunnel.a[0]).toFixed(3)}, ${(D.tunnel.a[1]).toFixed(3)}); float ts = dot(tq, vec2(${D.tunnel.dx.toFixed(5)}, ${D.tunnel.dz.toFixed(5)})), tt = abs(tq.x * ${D.tunnel.dz.toFixed(5)} - tq.y * ${D.tunnel.dx.toFixed(5)}); if (vWp.y > 0.05 && vWp.y < 6.5 && tt < ${(D.tunnel.half + 1.25).toFixed(2)} && ts > ${(D.tunnel.s0 - 8).toFixed(1)} && ts < ${(D.tunnel.s1 + 8).toFixed(1)}) discard; }   // kein Fels in der Tunnelröhre
          if (vStr < 0.5 && vWp.z > 565.0 + 14.0 * sin(vWp.x * 0.011) + 8.0 * sin(vWp.x * 0.027 + 2.0) + 0.25) discard;
          float f = clamp(length(vViewPosition) / 90.0, 0.0, 1.0), a = iN(p * 0.05), b = iN(p * 0.6), c = mix(iN(p * vec2(8.0, 6.0)), 0.5, f), d = mix(iN(p * 27.0), 0.5, f);
          vec3 N = normalize(cross(dFdx(vWp), dFdy(vWp))); float steep = smoothstep(0.86, 0.7, abs(N.y) + (b - 0.5) * 0.12) * step(0.5, vWp.y);
          vec3 rock = mix(vec3(0.2, 0.17, 0.14), vec3(0.36, 0.32, 0.27), iN(vec2(p.x * 0.11 + p.y * 0.05, vWp.y * 0.35)));
          bool grey = abs(diffuseColor.r - diffuseColor.b) < 0.05;
          diffuseColor.rgb = mix(diffuseColor.rgb, rock, steep) * (0.62 + 0.3 * a + 0.2 * b + 0.2 * c + 0.2 * d);
          if (!grey && steep < 0.4 && diffuseColor.g > diffuseColor.r) {   // Wiese: helle Bahnen und Blumen
            diffuseColor.rgb *= 0.92 + 0.16 * step(0.5, fract((p.x + p.y) / 9.0)) * (1.0 - f * 0.5);
            vec2 fc = floor(p / 0.34), fp = fract(p / 0.34) - 0.5; float h1 = iN(fc * 5.37 + 3.1), h2 = iN(fc * 7.91 + 11.7);
            diffuseColor.rgb = mix(diffuseColor.rgb, h2 < 0.35 ? vec3(0.85, 0.2, 0.25) : h2 < 0.5 ? vec3(0.95, 0.75, 0.12) : h2 < 0.65 ? vec3(0.9) : vec3(0.55, 0.28, 0.8), smoothstep(0.3, 0.2, length(fp)) * step(0.6, h1) * smoothstep(0.5, 0.62, iN(p * 0.07 + 40.0)) * (1.0 - f));
          }
          if (grey && p.x > 640.0 && p.y > -90.0) {   // Hafen: Betonplatten, Kranschienen, Fahrspuren, Ölflecken
            float px = fwidth(p.x) + fwidth(p.y); vec2 sl = p / vec2(7.0, 6.0), si = floor(sl), sf = min(fract(sl), 1.0 - fract(sl)) * vec2(7.0, 6.0); vec3 k = vec3(0.34, 0.335, 0.32) * (0.86 + 0.26 * iH(si)) * (0.72 + 0.3 * a + 0.2 * b + 0.16 * c + 0.14 * d);
            k *= 1.0 - 0.5 * (1.0 - smoothstep(0.03, 0.07 + px, min(sf.x, sf.y))) * (1.0 - f); k *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.016, abs(iN(p * 0.31 + 5.0) - 0.5) + 0.02 * b)) * (1.0 - f);
            k = mix(k, vec3(0.07, 0.068, 0.07), 0.62 * smoothstep(0.7, 0.86, iN(p * 0.23 + 31.0) * 0.75 + 0.3 * b)); float ab = 0.45 + 0.55 * smoothstep(0.25, 0.6, iN(p * 1.9) * 0.7 + c * 0.3);
            #define LIN(v, m, w) (1.0 - smoothstep(w, w + px, abs((v) - (m))))
            if (p.y > -48.0 && p.y < 445.0) {
              float ry = fract((p.y + 48.5) / 17.0) * 17.0 - 8.5, bx = max(LIN(p.x, 760.0, 14.5), LIN(p.x, 824.0, 14.5)); k = mix(k, vec3(0.8), max(LIN(abs(ry), 2.3, 0.07), 0.0) * bx * ab); k = mix(k, vec3(0.8), max(max(LIN(p.x, 745.5, 0.08), LIN(p.x, 774.5, 0.08)), max(LIN(p.x, 809.5, 0.08), LIN(p.x, 838.5, 0.08))) * LIN(ry, 0.0, 2.3) * ab);
              k *= 1.0 - 0.3 * max(LIN(abs(p.x - 785.0), 1.1, 0.35), LIN(abs(p.x - 799.0), 1.1, 0.35)) * (0.5 + 0.5 * a);
              k = mix(k, vec3(0.85, 0.6, 0.06), max(LIN(p.x, 778.0, 0.12), LIN(p.x, 806.0, 0.12)) * ab); k = mix(k, vec3(0.8), LIN(p.x, 792.0, 0.1) * step(0.5, fract(p.y / 9.0)) * ab);
              float ra = min(abs(p.x - 859.0), abs(p.x - 873.0)); k = mix(k, vec3(0.06), LIN(ra, 0.0, 0.5)); k = mix(k, vec3(0.42, 0.4, 0.38), LIN(ra, 0.0, 0.11)); k = mix(k, vec3(0.85, 0.6, 0.06), LIN(ra, 1.6, 0.09) * ab);
            }
            if (p.x > 880.5 && p.x < 883.0) k = mix(k, mix(vec3(0.05), vec3(0.85, 0.6, 0.06), smoothstep(-px, px, abs(fract((p.x + p.y) / 1.8) - 0.5) - 0.25)), ab);
            diffuseColor.rgb = pow(k, vec3(1.25)) * 0.62;
          } else if (grey) {   // Gehweg: je Viertel andere Pflastersteine
            float zq = iN(floor(p / 64.0) * 3.3 + 7.0); vec2 pc = floor(p); float ck = mod(pc.x + pc.y, 2.0), bd = step(0.86, fract((p.x + 2.0) / 8.0)) + step(0.86, fract((p.y + 2.0) / 8.0));
            vec3 t1 = zq < 0.38 ? vec3(1.28, 0.98, 0.78) : zq < 0.5 ? vec3(1.2, 1.1, 0.86) : zq < 0.62 ? vec3(0.86, 1.03, 1.16) : vec3(1.22, 0.9, 0.84);
            diffuseColor.rgb *= t1 * (0.93 + 0.14 * ck * (1.0 - f)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (zq < 0.5 ? vec3(0.82, 0.5, 0.4) : vec3(0.5, 0.68, 0.82)), min(bd, 1.0) * 0.75); vec2 g = abs(fract(p / 2.0) - 0.5); diffuseColor.rgb *= 1.0 - 0.22 * smoothstep(0.47, 0.49, max(g.x, g.y)) * (1.0 - f); }
          ${fo ? `if (uFA > 0.5) {   // echte Fotos statt gemalter Muster
            // erst wählen, dann höchstens drei Zugriffe
            float zq = iN(floor(p / 64.0) * 3.3 + 7.0); bool haf = grey && p.x > 640.0 && p.y > -90.0, str = !grey && bas.r > bas.g; vec3 t = vec3(0.88 + 0.24 * a); float zh = iH(floor(p / 64.0) + 3.0); int gi = ${Fw('stadt', ['gehweg', 'platten', 'kopfstein', 'pflaster', 'klinker', 'fischgrat', 'gehwegalt', 'gehweghex', 'kopfbunt', 'rasenstein', 'betonplatten', 'kopfmoos'], 'zh')}; vec3 mg = fMW[gi]; float mgl = dot(mg, vec3(0.333));
            if (grey) diffuseColor.rgb = haf ? foto(diffuseColor.rgb, ${F('stadt', 'beton')}, 5.0, 0.9, 0.7) : foto(mg / mgl * clamp(mgl * 1.35, 0.17, 0.3) * t, gi, 2.8, 1.0, 1.1);
            else {
              diffuseColor.rgb = fotoNatur(str ? vec3(0.62, 0.5, 0.33) * (0.85 + 0.3 * a) : mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vec3(1.02, 0.96, 0.6), diffuseColor.rgb, 0.6) * vec3(0.95, 0.84, 0.8), str ? ${F('stadt', 'sand')} : ${F('stadt', 'gras')}, 3.0, 1.0, 1.0);
              float zf = iN(p * 0.013 + 40.0) * 7.0, ze = fract(zf), rand = smoothstep(0.0, 0.1, ze) * smoothstep(1.0, 0.9, ze); int zi = int(zf);   // Flecken: je Gegend etwas anderes, am Übergang ausgeblendet
              float tr = max(str ? 0.0 : steep, rand * smoothstep(0.5, 0.64, iN(p * 0.09 + 13.0) * 0.75 + 0.25 * b) * (str ? 0.85 : 1.0));
              if (tr > 0.01) { bool fe = !str && steep > 0.02; vec3 wn = fWN, e1 = fotoNatur(fe ? vec3(0.3, 0.27, 0.23) * (0.8 + 0.4 * a) : str ? vec3(0.5, 0.42, 0.3) : zi == 1 || zi == 4 ? diffuseColor.rgb * vec3(0.9, 0.86, 0.72) : mix(vec3(0.15, 0.115, 0.07), bas, 0.35), fe ? (a > 0.5 ? ${F('stadt', 'fels')} : ${F('stadt', 'felswand')}) : str ? (zi < 3 ? ${F('stadt', 'kiesel')} : zi < 4 ? ${F('stadt', 'strandnass')} : ${F('stadt', 'sandwellen')}) : zi < 1 ? ${F('stadt', 'erde')} : zi < 2 ? ${F('stadt', 'graslang')} : zi < 3 ? ${F('stadt', 'laub')} : zi < 4 ? ${F('stadt', 'matsch')} : zi < 5 ? ${F('stadt', 'graswild')} : zi < 6 ? ${F('stadt', 'waldboden')} : ${F('stadt', 'trocken')}, fe ? 9.0 : 3.0, 1.0, fe ? 1.5 : 1.1); diffuseColor.rgb = mix(diffuseColor.rgb, e1, tr); fWN = mix(wn, fWN, tr); }
            }
          }` : ''} }`);
      // nasser Sand am Wasser: dunkler und glatter
      sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        if (vStr > 0.5) { float nass = smoothstep(-0.55, -1.25, vWp.y + 0.18 * iN(vWp.xz * 0.35)); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.56, 0.52, 0.47), nass); roughnessFactor = mix(roughnessFactor, 0.22, nass); }`);
      if (fo) fotoEinbau(sh, 'stadt');
    };
    this.#strand(mat, col.set(put.strand).clone());
    if (fein(this.quality)) {
      const L = D.L, G = this.grid, nah = (x, z, l, r) => l.some(([a, b]) => Math.abs(a - x) < r && Math.abs(b - z) < r);
      this.gras = new Gras(this, { size: BIG_SIZE, st, n, hoehe: hs, ultra: this.quality === 'ultra' && !this.mobil, mask: (x, z) => {
        const o = Math.floor((z + H) / CELL) * NC + Math.floor((x + H) / CELL); if (z < -790 && Math.abs(x + 190) < 105 || G[o] || this.roadF[o] > -1.6 || this.edgeF[o] < 2) return false;
        const zn = zone(x, z) === 'strand' && belag(x, z) === 'mitte' ? 'mitte' : zone(x, z); if (zn === 'city') return !L.park.some(([a, b, , art]) => art === 'korb' && Math.abs(a - x) < 7.6 && Math.abs(b - z) < 7.6) && L.parks.some(([a, b, w, d]) => Math.abs(a - x) < w / 2 && Math.abs(b - z) < d / 2);
        return (zn === 'mitte' || zn === 'villa' || zn === 'berg') && !nah(x, z, L.pads, 12) && !D.inTunnel(x, z, 6); } });
    }
    for (let tj = 0; tj < T; tj++) for (let ti = 0; ti < T; ti++) {
      const pos = [], c = [], idx = [], id = new Map();
      const v = (i, j) => { const k = j * (n + 1) + i; if (!id.has(k)) { const x = X(i), z = X(j), h = hs[k]; id.set(k, pos.length / 3); const zn = zone(x, z); pos.push(x, h > 0 ? h : zn === 'strand' && D.roadD(x, z) > 12 ? -0.012 : -0.1, z); col.set(put[belag(x, z)]);   /* Sand fast auf Höhe 0, sonst schweben Schirme und Leute */ if (h > 2) col.lerp(new THREE.Color('#5d6f3a'), 0.6); c.push(col.r, col.g, col.b); } return id.get(k); };
      for (let j = tj * q; j < (tj + 1) * q; j++) for (let i = ti * q; i < (ti + 1) * q; i++) for (const tri of [[[i, j], [i, j + 1], [i + 1, j]], [[i + 1, j], [i, j + 1], [i + 1, j + 1]]]) {
        const inT = tri.some(([a, b]) => D.inTunnel(X(a), X(b), 5)), low = tri.some(([a, b]) => hs[b * (n + 1) + a] < 4 && D.roadD(X(a), X(b)) < 3);
        if (inT && low) continue;   // Tunnelöffnung
        idx.push(...tri.map(([a, b]) => v(a, b)));
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = tj === 0; m.name = 'CityGround'; this.group.add(m);
    }
  }

  // ------------------------------------------------------------ Häuser
  #towers(L) {
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat = buildingMaterial(false), pal = fotoAn('stadt') ? ['#efe4cd', '#dcb496', '#e6cf9c', '#b4c6c0', '#b7c5d0', '#d3a28f', '#f5f1e8', '#c5ccae', '#c2b6c0', '#cf9f78', '#9db1b8', '#ecdcbc'] : ['#e8dcc4', '#e9a07c', '#f0c669', '#8fc4bd', '#9cc0de', '#e58f8a', '#f3efe4', '#b7cf9a', '#c9a6cf', '#d98a55', '#6fa7b8', '#efd9b0'];
    const EH = this.echtHaus = echteHaeuser(this, L), tops = L.tops.filter((t) => !L.towers.some((q) => EH.weg.has(q) && q[0] === t[0] && q[1] === t[1])), towers = L.towers.filter((t) => !EH.weg.has(t));
    const all = [...towers.map((t) => [t[0], t[1], t[2], t[3], t[4], 0, t[5]]), ...tops.map((t) => [t[0], t[1], t[2], t[3], t[4] - t[5], t[5], null])];
    this.#inst(box, mat, all.filter((t) => !t[6]), (o, P, E, Z) => { P.set(o[0], o[5] || -0.2, o[1]); Z.set(o[2], o[4], o[3]); }, { color: (o, C) => C.set(pal[Math.floor(hash(o[0], o[1]) * pal.length)]) });
    // Dachaufbauten + Brüstung
    const kit = []; for (const [x, z, w, d, h, tag, form] of towers) if (!tag && form == null) for (let k = 0; k < 3; k++) kit.push([x + (hash(x + k, z) - 0.5) * w * 0.7, h, z + (hash(x, z + k) - 0.5) * d * 0.7, 2 + hash(k, x) * 3]);
    const grey = new THREE.MeshStandardMaterial({ color: '#a7abb0', roughness: 0.7 });
    this.#inst(box, grey, kit, (o, P, E, Z) => { P.set(o[0], o[1], o[2]); Z.set(o[3], 1.6, o[3] * 0.8); }, { shadow: false });
    this.#inst(new THREE.CylinderGeometry(0.12, 0.3, 1, 6).translate(0, 0.5, 0), grey, tops, (o, P, E, Z) => { P.set(o[0], o[4], o[1]); Z.set(1, 14, 1); }, { shadow: false });
    if (fein(this.quality)) this.teile = hausTeile(towers, (...a) => this.#tiled(...a), L.pads);
    { const T = new Map(), dm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }); for (const [x, z, w, d, h, , n] of towers) if (n != null) { const a = Math.floor(x / 250), b = Math.floor(z / 250), k = `${a},${b}`; if (!T.has(k)) T.set(k, { a, b, l: [] }); fotoSaat(hash(z, x) * 997); T.get(k).l.push(hausform(n, w, d, h, hash(x, z)).translate(x, 0, z)); fotoSaat(); }
      for (const { a, b, l } of T.values()) { const m = new THREE.Mesh(mergeGeometries(l), dm); m.castShadow = m.receiveShadow = true; m.name = 'Dachform'; this.group.add(m); (this.tiles ||= []).push({ m, x: (a + 0.5) * 250, z: (b + 0.5) * 250, far: this.quality === 'low' ? 420 : 900, shadow: true }); } }
    this.parker = L.parker; const t0 = (this.tiles ||= []).length; strassenLeben((...a) => this.#tiled(...a), L.parker, L.leer, fein(this.quality), this.mobil); this.moebel = this.tiles.slice(t0).filter((t) => !t.m.material.metalness).map((t) => t.m);
    for (const [k, p] of Object.entries(L.places)) this.#landmark(k, p);
    this.#police(L.station);
  }

  // Bank, Juwelier, Casino: Säulen, Vordach, Treppe, großes Schild
  #landmark(k, p) {
    const G = new THREE.Group(), look = { bank: ['#e9e2d0', '#cbb98f', 'APEX BANK', '#ffd77a', '#23324a'], juwelier: [fotoAn('stadt') ? '#6b6f7a' : '#23262f', '#c9a24a', 'JUWELIER', '#fff1c4', '#101218'], casino: ['#7a1430', '#e8b84a', 'CASINO ROYAL APEX', '#ffe27a', '#4a0a1c'] }[k];
    const mk = (geo, c, { glatt, ...o } = {}) => { const M0 = new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, ...o }), m = new THREE.Mesh(geo, glatt ? M0 : patterned(M0, 'stein'));   // glatt: Gold und Glas ohne Steinmuster
      m.castShadow = m.receiveShadow = true; G.add(m); return m; };
    mk(new THREE.BoxGeometry(p.w, p.h, p.d), look[0]).position.set(0, p.h / 2, -p.d / 2);
    mk(new THREE.BoxGeometry(p.w + 1.6, 1.2, p.d + 1.6), look[1], { metalness: k === 'bank' ? 0 : 0.6, roughness: 0.35 }).position.set(0, p.h, -p.d / 2);
    const gold = k !== 'bank', glass = { roughness: 0.05, metalness: 0.7, envMapIntensity: 1.3, glatt: true }, fl = Math.floor((p.h - 6) / 4);
    for (let f = 0; f < fl; f++) for (const s of [-1, 1]) { const q = mk(new THREE.BoxGeometry(0.3, 2.2, p.d - 5), '#1d2a3a', glass); q.position.set(s * p.w / 2, 7 + f * 4, -p.d / 2); }
    const n = k === 'juwelier' ? 4 : 8, colH = Math.min(p.h - 3.4, 10);
    const cg = new THREE.CylinderGeometry(0.55, 0.68, colH, 16); for (let i = 0; i < n; i++) { const x = (i / (n - 1) - 0.5) * (p.w - 4); if (Math.abs(x) < 1.8) continue; mk(cg, look[1], { metalness: gold ? 0.55 : 0, roughness: 0.32, glatt: gold }).position.set(x, colH / 2, 2.2); for (const [y, h] of [[0.25, 0.5], [colH - 0.2, 0.4]]) mk(new THREE.BoxGeometry(1.7, h, 1.7), look[1], { metalness: gold ? 0.55 : 0, roughness: 0.4, glatt: gold }).position.set(x, y, 2.2); }
    mk(new THREE.BoxGeometry(p.w, 1.1, 4), look[1], { metalness: gold ? 0.5 : 0, glatt: gold }).position.set(0, colH + 0.5, 1.6);
    if (k === 'bank') { const t = new THREE.Shape([new THREE.Vector2(-p.w / 2, 0), new THREE.Vector2(p.w / 2, 0), new THREE.Vector2(0, 5)]); mk(new THREE.ExtrudeGeometry(t, { depth: 4, bevelEnabled: false }), look[0]).position.set(0, colH + 1, -0.4); }
    const ta = mk(new THREE.BoxGeometry(4.4, 4.2, 0.3), '#16202c', glass), tb = mk(new THREE.BoxGeometry(5.2, 4.6, 0.2), look[1], { metalness: 0.6, roughness: 0.3, glatt: true }); ta.position.set(0, 2.1, 0.1); tb.position.set(0, 2.3, 0); p.tafel = [ta, tb];
    const c = document.createElement('canvas'); c.width = 1024; c.height = 160; const x = c.getContext('2d'); x.fillStyle = look[4]; x.fillRect(0, 0, 1024, 160); x.strokeStyle = look[3]; x.lineWidth = 8; x.strokeRect(8, 8, 1008, 144); x.fillStyle = look[3]; x.font = '900 104px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(look[2], 512, 84, 950);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const s = new THREE.Mesh(new THREE.PlaneGeometry(p.w * 0.62, p.w * 0.62 * 160 / 1024), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); s.position.set(0, colH + (k === 'bank' ? 2.4 : 2.8), 3.75); G.add(s);
    G.position.set(p.x, 0, p.z); this.group.add(G); p.group = G; this.group.add(baueViertel(k, p));
  }

  // Polizeistation mit drei Rolltoren (s.open(0…1)) und Blaulicht am Eingang
  #police(s) {
    const G = new THREE.Group(), mk = (w, h, d, x, y, z, c, o = {}) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), c === '#e9edf2' ? putz : new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o })); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; G.add(m); return m; }, putz = patterned(new THREE.MeshStandardMaterial({ color: '#e9edf2', roughness: 0.8 }), 'putz');
    const wall = '#e9edf2', blue = '#17356f', glass = { roughness: 0.05, metalness: 0.7, envMapIntensity: 1.3 }, X = s.x, F = s.z, gx = s.gx - 0;
    mk(s.w, s.h, s.d, X, 0, F - s.d / 2, wall); mk(s.w + 0.6, 0.9, s.d + 0.6, X, s.h, F - s.d / 2, blue); mk(s.w + 0.1, 1.1, 0.3, X, 4.1, F + 0.05, blue);
    for (const y of [1.3, 5.6, 8.9]) for (let k = 0; k < 9; k++) { const x = X - s.w / 2 + 2.9 + k * 4.55; if (y < 2 && k === 4) continue; mk(3.3, 2, 0.16, x, y, F + 0.02, '#17324a', glass); }
    for (const y of [1.3, 5.6, 8.9]) { for (let k = 0; k < 9; k++) { const x = X - s.w / 2 + 2.9 + k * 4.55; mk(3.3, 2, 0.16, x, y, F - s.d - 0.02, '#17324a', glass); mk(3.6, 0.14, 0.3, x, y - 0.14, F - s.d - 0.08, '#b9c0c9'); } for (let z = 3.2; z < s.d - 2; z += 4.6) for (const q of [-1, 1]) if (y > 2 || q * (gx - X) < 0) mk(0.16, 2, 3.2, X + q * (s.w / 2 + 0.02), y, F - z, '#17324a', glass); } mk(s.w + 0.1, 1.1, 0.3, X, 4.1, F - s.d - 0.05, blue); mk(s.w + 0.1, 0.7, 0.2, X, 0, F - s.d - 0.05, '#6d757f');   // auch hinten und an den Seiten Fenster
    mk(4.2, 3.6, 0.2, X, 0, F + 0.06, '#132637', glass); mk(7, 0.35, 3.4, X, 3.85, F + 1.7, blue); for (const k of [-3, 3]) mk(0.25, 3.85, 0.25, X + k, 0, F + 3.1, '#c8ced6', { metalness: 0.7, roughness: 0.3 });
    const lampM = this.stationLamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.0, 3.6), toneMapped: false }); for (const k of [-3, 3]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), lampM); b.position.set(X + k, 4.65, F + 3.1); G.add(b); }
    // Schrift
    const c = document.createElement('canvas'); c.width = 1024; c.height = 150; const x = c.getContext('2d'); x.fillStyle = blue; x.fillRect(0, 0, 1024, 150); x.fillStyle = '#fff'; x.font = '900 118px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('POLIZEI · WACHE 1', 512, 82, 980);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const q = new THREE.Mesh(new THREE.PlaneGeometry(17, 2.5), new THREE.MeshBasicMaterial({ map: t })); q.position.set(X, s.h - 0.75, F + 0.36); G.add(q);
    // Garage: Wände, Dach, Pfeiler, Licht, Tore
    mk(28, 6, 2, gx, 0, F - 24.9, wall); for (const k of [-15, 15]) mk(2, 6, 26, gx + k, 0, F - 13, wall); mk(32, 0.7, 26.4, gx, 6, F - 13, blue); for (const k of [-4.6, 4.6]) mk(0.7, 6, 0.7, gx + k, 0, F - 0.5, wall); mk(28, 1.2, 0.6, gx, 4.8, F - 0.4, wall);
    const lm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.9, 2.1), toneMapped: false }); for (const b of s.bays) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 12), lm); l.position.set(b, 5.8, F - 12); G.add(l); }
    const dc = document.createElement('canvas'); dc.width = 8; dc.height = 128; const dx = dc.getContext('2d'); for (let y = 0; y < 128; y += 12) { dx.fillStyle = '#c5ccd5'; dx.fillRect(0, y, 8, 12); dx.fillStyle = '#8d96a2'; dx.fillRect(0, y, 8, 2); } const dt = new THREE.CanvasTexture(dc); dt.colorSpace = THREE.SRGBColorSpace;
    const doors = s.bays.map((b) => { const d = new THREE.Mesh(new THREE.BoxGeometry(8.4, 4.8, 0.14).translate(0, -2.4, 0), new THREE.MeshStandardMaterial({ map: dt, roughness: 0.5, metalness: 0.35 })); d.position.set(b, 4.8, F - 0.6); d.castShadow = true; G.add(d); return d; });
    s.open = (k) => { for (const d of doors) d.scale.y = Math.max(0.03, 1 - k); }; s.open(0);
    // Vorplatz mit Markierungen + Fahne
    const pc = document.createElement('canvas'); pc.width = 256; pc.height = 256; const p = pc.getContext('2d'); p.fillStyle = '#6d7077'; p.fillRect(0, 0, 256, 256); for (let k = 0; k < 2500; k++) { p.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},.06)`; p.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); } p.strokeStyle = '#ffd23a'; p.lineWidth = 3; for (const k of [0, 85, 170, 255]) { p.beginPath(); p.moveTo(k, 0); p.lineTo(k, 150); p.stroke(); } p.fillStyle = '#fff'; p.font = '900 26px Arial'; p.textAlign = 'center'; for (const k of [42, 128, 212]) p.fillText('POLIZEI', k, 215, 78);
    const pt = new THREE.CanvasTexture(pc); pt.colorSpace = THREE.SRGBColorSpace; pt.anisotropy = 8; const fl = new THREE.Mesh(new THREE.PlaneGeometry(28, 62).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: pt, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4 })); fl.position.set(gx, 0.02, F + 5); fl.receiveShadow = true; G.add(fl);
    mk(0.16, 13, 0.16, X - s.w / 2 + 3, 0, F + 7, '#d8dde3', { metalness: 0.7, roughness: 0.3 }); mk(3, 1.8, 0.05, X - s.w / 2 + 4.6, 11, F + 7, blue);
    this.group.add(G); s.group = G;
  }

  #villas(L) {
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), M = (c, o) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, ...o }), put = (dx, dz, y, w, h, d) => (o, P, E, Z) => { const c = Math.cos(o[4]), s = Math.sin(o[4]), a = dx * o[2], b = dz * o[3]; P.set(o[0] + a * c + b * s, y, o[1] - a * s + b * c); E.y = o[4]; Z.set(w * o[2], h, d * o[3]); };
    const wall = ['#fbf4e4', '#f3cf8e', '#f0b7a0', '#bfe0e2', '#f6e3a6', '#d5e6bd', '#f2c6d0', '#cfd8f0'], roofC = ['#b84e31', '#9a4029', '#4b5a68', '#c9713f', '#3f6f77'];
    const hip = new THREE.CylinderGeometry(0.35, 0.74, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0);
    this.#inst(box, patterned(M('#ffffff'), 'putz'), L.villas, put(0, 0, -0.2, 1, 3.6, 1), { color: (o, C) => C.set(wall[Math.floor(o[5] * wall.length) % wall.length]) });
    this.#inst(box, patterned(M('#ffffff'), 'putz'), L.villas, put(-0.14, 0.05, 3.4, 0.7, 2.9, 0.8), { color: (o, C) => C.set(wall[Math.floor(o[5] * wall.length) % wall.length]) });
    this.#inst(hip, patterned(M('#ffffff'), 'ziegel'), L.villas, put(-0.14, 0.05, 6.2, 0.82, 2.1, 0.95), { color: (o, C) => C.set(roofC[Math.floor(o[5] * 37) % roofC.length]) });
    this.#inst(box, M('#1c2f3f', { roughness: 0.06, metalness: 0.6 }), L.villas, put(0, -0.0, 0.5, 0.8, 2.2, 1.01), { shadow: false });
    this.#inst(box, M('#1c2f3f', { roughness: 0.06, metalness: 0.6 }), L.villas, put(-0.14, 0.05, 4.1, 0.55, 1.5, 0.815), { shadow: false });
    this.#inst(box, M('#29b6d8', { roughness: 0.05, metalness: 0.1 }), L.villas, put(0.1, 0.78, -0.09, 0.5, 0.12, 0.3), { shadow: false });
  }

  #harbour(L) {
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), rib = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, metalness: 0.25 });
    rib.onBeforeCompile = (sh) => { worldPos(sh); sh.vertexShader = sh.vertexShader.replace('vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;', 'vWp = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <color_fragment>', '#include <color_fragment>\n  { float f = 1.0 - clamp(length(vViewPosition) / 80.0, 0.0, 1.0); diffuseColor.rgb *= 1.0 - 0.28 * f * smoothstep(0.2, 0.8, abs(fract((vWp.x + vWp.z) * 1.6) - 0.5) * 2.0); }'); };
    const cc = ['#c8432e', '#2a62a8', '#e0a12c', '#3b8f5a', '#d7d9dc', '#7b3b8c', '#e2661f'];
    const halle = fotoAn('stadt') ? fotoStoff(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, metalness: 0.25 }), 'stadt', 'wellblech', { m: 2.6, r: 1.3 }) : rib;
    if (fotoAn('stadt')) fotoStoff(rib, 'stadt', 'fabrikblech', { m: 2.6, r: 1.4, k: 0.9 });
    this.#inst(box, rib, L.boxes, (o, P, E, Z) => { P.set(o[0], o[1], o[2]); Z.set(12.2, 2.58, 2.44); }, { color: (o, C) => C.set(cc[Math.floor(o[3] * cc.length)]) });
    this.#inst(box, halle, L.sheds, (o, P, E, Z) => { P.set(o[0], -0.2, o[1]); Z.set(o[2], o[4], o[3]); }, { color: (o, C) => C.set(['#9fb3bf', '#b9a58a', '#8795a0'][Math.floor(o[5] * 3)]) });
    this.#inst(new THREE.CylinderGeometry(0.02, 0.72, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#5c6670', roughness: 0.6 }), L.sheds, (o, P, E, Z) => { P.set(o[0], o[4] - 0.2, o[1]); Z.set(o[2], 2.4, o[3]); });
    this.kraene = L.cranes; this.#inst(kranGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 }), L.cranes, (o, P) => P.set(o[0], 0, o[1]));
    // Frachtschiff am Kai
    const ship = schiff(this.quality === 'low');
    const load = []; for (let z = -44; z < 46; z += 13) for (let x = -9; x < 10; x += 2.6) for (let y = 0, n = 1 + Math.floor(hash(x, z) * 4); y < n; y++) load.push([x, 6.5 + y * 2.6, z, hash(x + y, z)]);
    const lm = new THREE.InstancedMesh(box, rib, load.length), mm = new THREE.Matrix4(), c = new THREE.Color(); load.forEach((o, i) => { lm.setMatrixAt(i, mm.makeScale(2.44, 2.58, 12.2).setPosition(o[0], o[1], o[2])); lm.setColorAt(i, c.set(cc[Math.floor(o[3] * cc.length)])); }); lm.castShadow = true; ship.add(lm);
    ship.position.set(908, 0, 190); this.group.add(ship);
  }

  #airfield(L) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 2048; const x = c.getContext('2d'); x.fillStyle = '#46494e'; x.fillRect(0, 0, 128, 2048);
    for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},0.05)`; x.fillRect(Math.random() * 128, Math.random() * 2048, 2, 6); }
    x.fillStyle = '#e8e8e4'; x.fillRect(4, 0, 2, 2048); x.fillRect(122, 0, 2, 2048); for (let y = 220; y < 1840; y += 90) x.fillRect(62, y, 4, 48); for (const y of [30, 1928]) for (let k = 0; k < 8; k++) x.fillRect(12 + k * 14 - (k > 3 ? 2 : 0), y, 7, 90);
    x.font = '900 46px Arial'; x.textAlign = 'center'; x.fillText('18', 64, 190); x.save(); x.translate(64, 1860); x.rotate(Math.PI); x.fillText('36', 0, 0); x.restore();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
    const flat = (w, l, mat, px, pz, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), mat); m.position.set(px, y, pz); m.receiveShadow = true; this.group.add(m); }, off = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };
    flat(100, 600, new THREE.MeshStandardMaterial({ map: betonTex(), color: '#c9cbc8', roughness: 0.95, ...off }), -710, 0, -0.03); flat(RUNWAY.w, RUNWAY.l, new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, ...off, polygonOffsetFactor: -2 }), RUNWAY.x, RUNWAY.z, 0);
    // Flughafenhallen: Wellblech mit Rippen, Stirnwand mit Rahmen, zwei Schiebetoren, Fensterband, Lampen und Nummer
    const hw = 17, hh = 12.5, bog = (r, x0, x1) => { const g = new THREE.CylinderGeometry(1, 1, x1 - x0, 32, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, hh * r, hw * r); return g.translate((x0 + x1) / 2, 0, 0); }, wand = (x, v) => { const g = new THREE.CircleGeometry(1, 32, 0, Math.PI).scale(hw * 0.985, hh * 0.985, 1).rotateY(v * Math.PI / 2); return g.translate(x, 0, 0); };
    const blech = (c, o = {}) => fotoStoff(new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.35, side: THREE.DoubleSide, ...o }), 'stadt', 'wellblech', { m: 2.6, r: 1.2 }), hpos = (o, P) => P.set(o[0], -0.1, o[1]);
    this.#inst(bog(1, -20, 20), blech('#c9d2d6'), L.hangars, hpos); this.#inst(mergeGeometries([wand(-19.6, -1), wand(19.6, 1)]), blech('#e9ecea'), L.hangars, hpos);
    const HT = [], hb = (w, h, d, x, y, z, c) => { const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z), k = new THREE.Color(c), n = g.attributes.position.count, f = new Float32Array(n * 3); for (let i = 0; i < n; i++) f.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(f, 3)); HT.push(g); };
    for (const x of [-20, 0, 20]) { const g = bog(1.018, x - 0.35, x + 0.35), n = g.attributes.position.count, k = new THREE.Color('#2f6f8f'), f = new Float32Array(n * 3); for (let i = 0; i < n; i++) f.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(f, 3)); HT.push(g); }
    for (const q of [-1, 1]) { hb(0.3, 7.6, 10, -19.95 - (q > 0 ? 0.25 : 0), 3.8, q * 5, '#3d6377'); for (let k = 0; k < 5; k++) { const z = q * 5 + (k - 2) * 2; hb(0.12, 7.4, 0.12, -20.35, 3.8, z + 1, '#2a4655'); hb(0.1, 1.1, 1.5, -20.36, 5.6, z, '#a9cbd8'); } hb(0.2, 0.5, 10, -20.4, 0.45, q * 5, '#e3b52c'); hb(0.5, 7.9, 0.5, -20.1, 3.95, q * 10.3, '#e8ebe9'); hb(0.7, 0.25, 0.5, -20.5, 8.7, q * 6, '#f3f0dc'); hb(0.16, 2.3, 1.2, -19.75, 1.15, q * 12.6, '#8a2f28'); }
    hb(0.7, 0.55, 21.2, -20.1, 7.95, 0, '#e8ebe9');
    this.#inst(mergeGeometries(HT), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2, side: THREE.DoubleSide }), L.hangars, hpos);
    L.hangars.forEach((o, i) => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 512; c.height = 128; x.fillStyle = '#17384a'; x.font = '900 84px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(`APEX AIR ${i + 1}`, 256, 68); const t2 = new THREE.CanvasTexture(c); t2.colorSpace = THREE.SRGBColorSpace; t2.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(8, 2).rotateY(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t2, transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(o[0] - 19.75, 9.65, o[1]); this.group.add(m); });
    const tw = new THREE.Group(), a = (g, col, y, o = {}) => { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: 0.6, ...o })); m.position.y = y; m.castShadow = true; tw.add(m); };
    a(new THREE.CylinderGeometry(2.4, 3.2, 24, 16), '#e4e2dc', 12); a(new THREE.CylinderGeometry(5.4, 3.8, 4.4, 10), '#20303e', 26, { roughness: 0.05, metalness: 0.7 }); a(new THREE.CylinderGeometry(5.9, 5.9, 0.7, 10), '#e4e2dc', 28.5); tw.position.set(-672, 0, 175); this.group.add(tw);
    for (let q = -3; q <= 3; q += 2) for (let v = -3; v <= 3; v += 2) { const k = Math.floor((175 + v + H) / CELL) * NC + Math.floor((-672 + q + H) / CELL); this.roofF[k] = 29; }
  }

  // ------------------------------------------------------------ Pflanzen + Strand
  #plants(L) {
    const col = (g, c) => { g = g.index ? g.toNonIndexed() : g; const k = new THREE.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
    const mat = patterned(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), 'laub'), low = this.quality === 'low';
    const fr = []; for (let k = 0; k < 9; k++) { const g = new THREE.PlaneGeometry(0.95, 4.2, 1, 4).rotateX(-Math.PI / 2).translate(0, 0, 2.1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); p.setY(i, 0.55 * z - 0.2 * z * z - Math.abs(p.getX(i)) * 0.5); p.setX(i, p.getX(i) * (1 - z / 5)); } g.computeVertexNormals(); fr.push(col(g.rotateY(k / 9 * Math.PI * 2 + (k % 2) * 0.2).translate(0.5, 8, 0), k % 2 ? '#4f8a35' : '#3f7a2e')); }
    const palm = mergeGeometries([col(new THREE.CylinderGeometry(0.16, 0.3, 8.2, 7, 3).translate(0, 4.1, 0).applyMatrix4(new THREE.Matrix4().makeShear(0.06, 0, 0, 0, 0, 0)), '#8a6f4e'), ...fr]);
    const blob = (x, y, z, s, c) => { const g = new THREE.IcosahedronGeometry(s, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.85 + 0.3 * hash(Math.round(p.getX(i) * 9), Math.round(p.getY(i) * 9 + p.getZ(i) * 5)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.85, p.getZ(i) * k); } g.computeVertexNormals(); return col(g.translate(x, y, z), c); };
    const tree = mergeGeometries([col(new THREE.CylinderGeometry(0.18, 0.28, 3, 6).translate(0, 1.5, 0), '#6b4e35'), blob(0, 4.4, 0, 2, '#4d7f33'), blob(1.1, 3.7, 0.4, 1.3, '#5b8f3b'), blob(-0.9, 3.8, -0.6, 1.4, '#44752e')]);
    const pine = mergeGeometries([col(new THREE.CylinderGeometry(0.2, 0.3, 2, 5).translate(0, 1, 0), '#5a4330'), ...[[2.1, 3.4, 2.6], [1.6, 3, 4.6], [1.05, 2.6, 6.5]].map(([a, h, y], i) => col(new THREE.ConeGeometry(a, h, 7).translate(0, y, 0), ['#2f5a30', '#376637', '#40703c'][i]))]);
    const pos = (o, P, E, Z) => { P.set(o[0], (o[3] || 0) - 0.15, o[1]); E.y = o[0] * 3; Z.setScalar(o[2]); };
    this.#tiled([[palm, mat, fein(this.quality) ? { ab: 230 } : {}]], L.palms, pos, low ? 260 : 520); if (fein(this.quality)) baeume((...a) => this.#tiled(...a), L.trees, pos, this.quality === 'ultra' && !this.mobil, this.laubT = { value: 0 }), palmen((...a) => this.#tiled(...a), L.palms, pos, false, this.laubT); else this.#tiled([[tree, mat]], L.trees, pos, low ? 220 : 430); if (fein(this.quality)) this.#tiled([[tanne(), mat]], L.pines, pos, 230); this.#tiled([[pine, mat, fein(this.quality) ? { ab: 230 } : {}]], L.pines, pos, low ? 300 : 650);
    // Sonnenschirm mit Stoffbahnen und Rand, daneben eine Liege mit Beinen, Polster und hochgestellter Lehne (y = 0.1 ist der Sand)
    const bau = (w, h, d, x, y, z, c, rx = 0) => col(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), c), um = mergeGeometries([
      col(new THREE.CylinderGeometry(0.03, 0.035, 2.75, 7).translate(0, 1.37, 0), '#e9e4da'), col(new THREE.SphereGeometry(0.06, 7, 5).translate(0, 2.78, 0), '#e9e4da'),
      ...Array.from({ length: 8 }, (_, k) => col(new THREE.ConeGeometry(1.5, 0.55, 2, 2, true, k * Math.PI / 4, Math.PI / 4).translate(0, 2.45, 0), k % 2 ? '#fffdf6' : '#d8d2c6')),
      ...Array.from({ length: 8 }, (_, k) => col(new THREE.CylinderGeometry(1.5, 1.52, 0.16, 2, 1, true, k * Math.PI / 4, Math.PI / 4).translate(0, 2.1, 0), k % 2 ? '#d8d2c6' : '#fffdf6')),
      bau(0.05, 0.05, 1.9, 1.09, 0.4, 0, '#cbb796'), bau(0.05, 0.05, 1.9, 1.71, 0.4, 0, '#cbb796'), ...[[1.09, -0.8], [1.71, -0.8], [1.09, 0.75], [1.71, 0.75]].map(([x, z]) => bau(0.05, 0.42, 0.05, x, 0.2, z, '#cbb796')),
      bau(0.6, 0.09, 1.22, 1.4, 0.46, 0.33, '#ffffff'), bau(0.6, 0.09, 0.78, 1.4, 0.66, -0.58, '#ffffff', 0.6), bau(0.44, 0.09, 0.2, 1.4, 0.88, -0.79, '#fffdf6', 0.6)]);
    this.#tiled([[um, mat]], L.umbrellas, (o, P, E) => { P.set(o[0], -0.1, o[1]); E.y = o[2] * 6; }, 300, { color: (o, C) => C.set(['#ff5a4e', '#ffd23a', '#3aa8ff', '#ffffff', '#ff8ac0'][Math.floor(o[2] * 5)]) });
    this.#inst(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), fotoStoff(new THREE.MeshStandardMaterial({ color: '#5c7340', roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), 'stadt', 'gras', { m: 3, natur: true }), L.parks, (o, P, E, Z) => { P.set(o[0], -0.04, o[1]); Z.set(o[2], 1, o[3]); }, { shadow: false });
  }

  // Sandstreifen vom trockenen Strand bis unter Wasser
  #strand(mat, col) {
    const R = [0, 1.5, 3, 4.5, 6, 7.5, 9, 11, 14, 18, 26], pos = [], c = [], a = [], ix = [], w = R.length; let k = 0;
    for (let x = -H; x <= H; x += 4, k++) for (let j = 0; j < w; j++) { const z = STRAND(x) + R[j]; pos.push(x, strandHoch(x, z) - 0.004, z); c.push(col.r, col.g, col.b); a.push(1); if (k && j) { const o = k * w + j; ix.push(o - w - 1, o - w, o - 1, o - w, o, o - 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aStr', new THREE.Float32BufferAttribute(a, 1)); g.setIndex(ix); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.name = 'Strand'; m.receiveShadow = true; this.group.add(m);
  }
  groundAt(x, z) { return z > 530 && x > -925 && x < 885 ? strandHoch(x, z) : 0; }
  ohneMauer(x, z) { return Math.abs(z - STRAND(x) - SAND) < 6 && x > -905 && x < 872; }
  // Autos bleiben am Rand vom nassen Sand
  collide(ph) { const h = super.collide(ph), p = ph.position, d = p.z > 530 ? p.z - STRAND(p.x) + 1 : 0; if (d > 0) { p.z -= d; if (ph.velocity.z > 0) ph.velocity.z = 0; ph.velocity.multiplyScalar(0.985); } return h; }
  #tunnel(t) {
    const G = new THREE.Group(), len = t.s1 - t.s0 + 10, W = t.half + 1.2, m = (g, mat, x, y, z) => { const q = new THREE.Mesh(g, mat); q.position.set(x, y, z); q.receiveShadow = true; G.add(q); return q; };
    const tile = fotoStoff(new THREE.MeshStandardMaterial({ color: '#a9a596', roughness: 0.5, side: THREE.DoubleSide }), 'stadt', 'ziegelweiss', { m: 1.6 }), dark = fotoStoff(new THREE.MeshStandardMaterial({ color: '#55534e', roughness: 0.9, side: THREE.DoubleSide }), 'stadt', 'betonrissig', { m: 4 }), conc = fotoStoff(new THREE.MeshStandardMaterial({ color: '#a8a396', roughness: 0.9 }), 'stadt', 'schichtstein', { m: 2.6, r: 1.4 }), kranz = fotoStoff(new THREE.MeshStandardMaterial({ color: '#b9b5aa', roughness: 0.85 }), 'stadt', 'betonschicht', { m: 3 });
    for (const s of [-1, 1]) { m(new THREE.BoxGeometry(0.4, 6.4, len), tile, s * W, 3.1, 0); m(new THREE.BoxGeometry(0.25, 0.12, len - 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.1, 1.3), toneMapped: false }), s * (W - 1.6), 6.1, 0); }
    m(new THREE.BoxGeometry(W * 2 + 0.4, 0.4, len), dark, 0, 6.4, 0).castShadow = true;
    const sh = new THREE.Shape([[-W - 9, -0.5], [-W - 9, 7], [-W - 4, 11.5], [W + 4, 11.5], [W + 9, 7], [W + 9, -0.5], [W, -0.5], [W, 6.2], [-W, 6.2], [-W, -0.5]].map(([a, b]) => new THREE.Vector2(a, b))), pg = new THREE.ExtrudeGeometry(sh, { depth: 1.6, bevelEnabled: false });
    for (const s of [-1, 1]) { m(pg, conc, 0, 0, s * len / 2 - 0.8).castShadow = true; const zv = s * (len / 2 + 0.05) + (s > 0 ? 0.85 : -0.95); for (const q of [-1, 1]) m(new THREE.BoxGeometry(0.7, 6.9, 0.5), kranz, q * (W + 0.35), 2.95, zv).castShadow = true; m(new THREE.BoxGeometry(W * 2 + 2.6, 0.8, 0.7), kranz, 0, 6.6, zv).castShadow = true; m(new THREE.BoxGeometry(W * 2 + 9, 0.45, 2.3), kranz, 0, 11.65, s * len / 2).castShadow = true; }
    const mid = (t.s0 + t.s1) / 2; G.position.set(t.a[0] + t.dx * mid, 0, t.a[1] + t.dz * mid); G.rotation.y = t.yaw; this.group.add(G);
  }

  // Bänke, Tische usw. rund um einen Platz ausblenden (Villa); liefert eine Funktion, die sie zurückbringt
  moebelWeg(x, z, r) {
    const M = new THREE.Matrix4(), O = new THREE.Matrix4().makeScale(0, 0, 0), un = [];
    for (const m of [...(this.moebel || []), ...(this.raeumbar || [])]) for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); if (Math.hypot(M.elements[12] - x, M.elements[14] - z) < r) { un.push([m, i, M.clone()]); m.setMatrixAt(i, O); m.instanceMatrix.needsUpdate = true; } }
    return () => { for (const [m, i, q] of un) { m.setMatrixAt(i, q); m.instanceMatrix.needsUpdate = true; } };
  }

  update(dt, time, cam) {
    const cull = cam && this.cullT - dt <= 0;
    super.update(dt, time, cam); this.stadion?.update(dt, time, cam); if (this.gras) this.gras.uT.value = time % 1000; if (this.laubT) this.laubT.value = time % 1000;
    if (cull) this.echtHaus?.cull(cam, this.umkreis ?? 1e9);
    if (cull) for (const t of this.tiles) { const d = Math.max(0, Math.hypot(t.x - cam.x, t.z - cam.z) - 177); t.m.visible = d < Math.min(t.far, this.umkreis ?? { low: 250, medium: 400 }[this.quality] ?? (this.mobil ? 650 : 1e9)) && !(d < t.ab); t.m.castShadow = t.shadow && d < (this.mobil ? 40 : 90); }
  }
}
