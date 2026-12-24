import * as THREE from 'three';
import { N, ROAD, BLOCK, roadLine } from './City.js?v=20261224161621';

// Strecke für "Midnight Drift": jedes Mal neu gemischt, kreuz und quer durch das Neon-Viertel.
// Gleiche Startzahl (seed) = gleiche Strecke -> beide Spieler fahren dasselbe Rennen.
export function rng(seed) {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];   // +z, +x, -z, -x
const STEP = 3;

// Eckpunkte wählen: an fast jeder Kreuzung abbiegen, Kurven-Straßen mitnehmen, nichts doppelt fahren
function corners(city, r, legs) {
  const used = new Set(), id = (i, j, a, b) => (i < a || j < b ? `${i},${j},${a},${b}` : `${a},${b},${i},${j}`);
  const inside = (i, j) => i >= 0 && j >= 0 && i <= N && j <= N;
  const open = (i, j, a, b) => {   // Straße ohne Baustelle in der Mitte (und nicht unter der Hochbahn mit ihren Pfeilern)
    if (!inside(a, b) || used.has(id(i, j, a, b)) || (i === a && i === 6)) return false;
    for (let k = 1; k < 30; k++) { const u = k / 30; if (!city.isFree(roadLine(i) + (roadLine(a) - roadLine(i)) * u, roadLine(j) + (roadLine(b) - roadLine(j)) * u, 1.9)) return false; }
    return true;
  };
  const curveOf = (i, j) => city.curves.find((c) => Math.abs(c.x0 - roadLine(i) - ROAD / 2) < 1 && Math.abs(c.z0 - roadLine(j) - ROAD / 2) < 1);
  let i = 1 + Math.floor(r() * (N - 1)), j = 1 + Math.floor(r() * (N - 1)), d = Math.floor(r() * 4), last = 0, curves = 0;
  const P = [{ x: roadLine(i), z: roadLine(j) }];
  for (let k = 0; k < legs; k++) {
    const [dx, dz] = DIRS[d], a = i + dx, b = j + dz;
    if (!open(i, j, a, b)) return null;
    used.add(id(i, j, a, b));
    // Kurven-Straße neben diesem Stück? Dann mitten im Block abbiegen
    let cut = null;
    if (k > 1 && curves < 3 && !last.cut) for (const s of [1, -1]) {
      const bi = dx ? Math.min(i, a) : s > 0 ? i : i - 1, bj = dz ? Math.min(j, b) : s > 0 ? j : j - 1, c = curveOf(bi, bj);
      if (c && c.axis === (dz ? 'x' : 'z') && !used.has(c) && r() < 0.9) { cut = { c, s }; break; }
    }
    if (cut) {
      const { c, s } = cut, ti = dz ? i + s : i, tj = dx ? j + s : j;   // Ziel-Straße gegenüber
      const p = c.pts.map((q) => ({ x: q.x, z: q.y })); if (s < 0) p.reverse();
      const mid = dz ? { x: roadLine(i), z: (c.z0 + c.z1) / 2 } : { x: (c.x0 + c.x1) / 2, z: roadLine(j) };
      const out = dz ? { x: roadLine(ti), z: mid.z } : { x: mid.x, z: roadLine(tj) };
      const opts = [1, -1].filter((q) => { const e = dz ? [ti, q > 0 ? Math.max(j, b) : Math.min(j, b)] : [q > 0 ? Math.max(i, a) : Math.min(i, a), tj]; const o = dz ? [ti, q > 0 ? Math.min(j, b) : Math.max(j, b)] : [q > 0 ? Math.min(i, a) : Math.max(i, a), tj]; return inside(...e) && open(...o, ...e); });
      if (inside(ti, tj) && opts.length) {
        const q = opts[Math.floor(r() * opts.length)]; used.add(c); curves++;
        P.push({ ...mid, r: 10 }, ...p.slice(5, -5).filter((_, n) => n % 3 === 0).map((v) => ({ ...v, r: 0 })), { ...out, r: 10 });
        if (dz) { const lo = Math.min(j, b), hi = Math.max(j, b); used.add(id(ti, lo, ti, hi)); i = ti; j = q > 0 ? hi : lo; d = q > 0 ? 0 : 2; }
        else { const lo = Math.min(i, a), hi = Math.max(i, a); used.add(id(lo, tj, hi, tj)); j = tj; i = q > 0 ? hi : lo; d = q > 0 ? 1 : 3; }
        last = { cut: true };
        const nx = turn(k); if (nx == null) return null; if (nx !== d) P.push({ x: roadLine(i), z: roadLine(j), r: 15 }); d = nx; continue;
      }
    }
    i = a; j = b; last = {};
    if (k === legs - 1) { P.push({ x: roadLine(i), z: roadLine(j) }); return { P, curves }; }
    const nx = turn(k); if (nx == null) return null;
    if (nx !== d) P.push({ x: roadLine(i), z: roadLine(j), r: 15 });
    d = nx;
  }
  P.push({ x: roadLine(i) + DIRS[d][0] * 40, z: roadLine(j) + DIRS[d][1] * 40 });
  return { P, curves };
  function turn(k) {
    const L = [[(d + 1) % 4, 3], [(d + 3) % 4, 3], [d, k < 1 ? 0 : 1.3]].map(([q, w]) => { const [x, z] = DIRS[q]; return [q, open(i, j, i + x, j + z) ? w * (0.4 + r()) : 0]; }).filter((q) => q[1] > 0);
    L.sort((p, q) => q[1] - p[1]); return L.length ? L[0][0] : null;
  }
}

// Eckpunkte -> Punkte alle 3 m mit runden Ecken; dazu Richtung und Krümmung
export function densify(P) {
  const raw = [];
  P.forEach((p, k) => {
    const a = P[k - 1], b = P[k + 1];
    if (!a || !b || !p.r) { raw.push(p); return; }
    const la = Math.hypot(a.x - p.x, a.z - p.z), lb = Math.hypot(b.x - p.x, b.z - p.z), t = Math.min(p.r, la * 0.48, lb * 0.9);
    const u = { x: p.x + (a.x - p.x) / la * t, z: p.z + (a.z - p.z) / la * t }, v = { x: p.x + (b.x - p.x) / lb * t, z: p.z + (b.z - p.z) / lb * t };
    for (let n = 0; n <= 8; n++) { const w = n / 8, q = 1 - w; raw.push({ x: q * q * u.x + 2 * q * w * p.x + w * w * v.x, z: q * q * u.z + 2 * q * w * p.z + w * w * v.z }); }
  });
  const out = [{ x: raw[0].x, z: raw[0].z }]; let need = STEP;
  for (let k = 1; k < raw.length; k++) {
    let a = raw[k - 1]; const b = raw[k]; let L = Math.hypot(b.x - a.x, b.z - a.z);
    while (L >= need) { const u = need / L; a = { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u }; out.push(a); L -= need; need = STEP; }
    need -= L;
  }
  const n = out.length, yaw = (k) => { const a = out[Math.max(0, k - 1)], b = out[Math.min(n - 1, k + 1)]; return Math.atan2(b.x - a.x, b.z - a.z); };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  out.forEach((p, k) => { p.s = k * STEP; p.yaw = yaw(k); });
  out.forEach((p, k) => { const a = out[Math.max(0, k - 2)], b = out[Math.min(n - 1, k + 2)]; p.k = wrap(b.yaw - a.yaw) / Math.max(STEP, b.s - a.s); });
  // Wunschtempo in Kurven, davor rechtzeitig bremsen
  out.forEach((p) => { p.v = Math.min(70, Math.sqrt(15 / Math.max(1e-3, Math.abs(p.k)))); });
  for (let k = n - 2; k >= 0; k--) out[k].v = Math.min(out[k].v, Math.sqrt(out[k + 1].v ** 2 + 2 * 11 * STEP));
  return out;
}

export function buildRoute(city, seed, legs = 15) {
  const r = rng(seed); let best = null;
  for (let t = 0; t < 1500; t++) { const c = corners(city, r, legs); if (!c) continue; if (!best || c.curves > best.curves) best = c; if (best.curves >= 2 || t > 700) break; }
  if (!best) return legs > 8 ? buildRoute(city, seed + 1, legs - 2) : null;
  const pts = densify(best.P);
  return finish(pts);
}

// Kurven und Leuchttore entlang der Punkte
export function finish(pts) {
  const n = pts.length, turns = []; let k = 0;
  while (k < n) {
    if (Math.abs(pts[k].k) < 0.03) { k++; continue; }
    const a = k, sg = Math.sign(pts[k].k); let sum = 0; while (k < n && Math.sign(pts[k].k) === sg && Math.abs(pts[k].k) >= 0.02) { sum += pts[k].k * STEP; k++; }
    if (Math.abs(sum) > 0.5) turns.push({ a, b: k, dir: sg, ang: Math.abs(sum) });
  }
  const start = 5, end = n - 5, gates = [];
  for (const t of turns) { const g = Math.min(end - 8, t.b + 7); if (g > start + 12 && (!gates.length || g - gates.at(-1) > 16)) gates.push(g); }
  gates.push(end);
  return { pts, n, turns, gates, start, end, length: (end - start) * STEP, step: STEP };
}

// ------------------------------------------------------------ Apex City: Bergstraße und Hafen (freies Straßen-Netz)
// Punkte = Kreuzungen (x, z) der Stadt; gefahren wird hin oder zurück, je nach Startzahl.
const WAYS = {
  berg: [[[500, -300], [660, -470], [560, -620], [690, -770], [420, -790], [170, -640], [0, -345]], [[0, -345], [-270, -520], [-210, -680], [-340, -800], [-470, -600], [-560, -470], [-450, -310]], [[-450, -310], [-560, -470], [-470, -600], [-270, -520], [-210, -680], [170, -640], [0, -345]]],
  hafen: [[[300, 490], [560, 470], [700, 420], [710, 200], [700, -40], [590, 0], [300, 0], [300, -100], [200, -100], [200, 0], [200, 100], [300, 100], [300, 200], [530, 310]], [[200, -200], [200, -100], [300, -100], [300, 0], [590, 0], [700, -40], [710, 200], [530, 310], [560, 470], [300, 490], [0, 496], [0, 335]], [[590, 0], [700, -40], [710, 200], [700, 420], [560, 470], [530, 310], [300, 200], [300, 100], [200, 100], [200, 200], [100, 200], [100, 100], [0, 100]]],
};
// Weg weich um Baustellen und Kanten herumführen
function around(city, pts) {
  const n = pts.length, off = new Float32Array(n);
  pts.forEach((p, i) => {
    if (city.isFree(p.x, p.z, 2.4)) return; let best = 0;
    for (let l = 0.5; l < 6 && !best; l += 0.5) for (const s of [1, -1]) if (city.isFree(p.x - Math.cos(p.yaw) * l * s, p.z + Math.sin(p.yaw) * l * s, 2.4)) { best = l * s; break; }
    for (let k = -8; k <= 8; k++) { const j = i + k; if (j < 1 || j > n - 2) continue; const v = best * (0.5 + 0.5 * Math.cos(k / 8 * Math.PI)); if (Math.abs(v) > Math.abs(off[j])) off[j] = v; }
  });
  return pts.map((p, i) => ({ x: p.x - Math.cos(p.yaw) * off[i], z: p.z + Math.sin(p.yaw) * off[i], r: 0 }));
}
export function buildNetRoute(city, place, seed) {
  const r = rng(seed), L = WAYS[place] || WAYS.hafen, first = Math.floor(r() * L.length), flip = r() < 0.5; let best = null;
  for (let t = 0; t < L.length * 2; t++) {
    let W = L[(first + (t >> 1)) % L.length]; if ((t % 2 === 1) !== flip) W = [...W].reverse();
    const ids = W.map(([x, z]) => city.nodes.findIndex((n) => Math.hypot(n.x - x, n.z - z) < 2)), P = []; let ok = ids.every((i) => i >= 0);
    for (let k = 0; ok && k < ids.length - 1; k++) {
      const q = city.adj[ids[k]].filter((a) => a.to === ids[k + 1]).sort((a, b) => a.e.len - b.e.len)[0]; if (!q) { ok = false; break; }
      const pts = q.e.a === ids[k] && q.e.b === ids[k + 1] ? q.e.pts : [...q.e.pts].reverse(), a = pts[0], b = pts.at(-1);
      // Punkte dicht an Kreuzungen weglassen, dort kommt eine runde Ecke hin
      P.push({ x: a[0], z: a[1], r: k ? 14 : 0 }, ...pts.filter((p) => Math.hypot(p[0] - a[0], p[1] - a[1]) > 17 && Math.hypot(p[0] - b[0], p[1] - b[1]) > 17).map((p) => ({ x: p[0], z: p[1], r: 0 })));
      if (k === ids.length - 2) P.push({ x: b[0], z: b[1] });
    }
    if (!ok) continue; const pts = densify(around(city, densify(P))); let hit = 0; for (const p of pts) if (!city.isFree(p.x, p.z, 1.9)) hit++;
    if (!best || hit < best.hit) best = { hit, pts }; if (hit <= (t < L.length ? 0 : 3)) break;
  }
  const out = finish(best.pts); out.hit = best.hit; return out;
}
