import * as T from 'three';
import { fein } from './Details.js?v=20261230153752';
import { mitFoto, verbinde } from './Varianten.js?v=20261230153752';
import { fotoAn, fotoStoff } from '../utils/foto.js?v=20261230153752';

// Straßenränder außerhalb der Innenstadt (Bergstraße, Hafen, Villen, Flugplatz): Strommasten mit Leitungen, Felsen, Plakatwände,
// Leitplanken und Kurvenschilder, Leitpfosten, Büsche, dazu Fässer, Paletten, Kisten und Gabelstapler im Hafen.
const h2 = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const STOFF = { '#6b523c': 'kiefer', '#5c4632': 'bretter', '#4a525c': 'wellblech', '#b08a5c': 'bretterhell', '#a27d50': 'bretterhell', '#8d6b42': 'bretter', '#7d5e39': 'bretter' };   // Farbe -> Foto
const farbe = (g, c, foto = STOFF[c]) => { g = g.index ? g.toNonIndexed() : g; const k = new T.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) k.toArray(a, i); g.setAttribute('color', new T.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return mitFoto(g, foto); };
const bx = (x, y, z, w, h, d, c) => farbe(new T.BoxGeometry(w, h, d).translate(x, y + h / 2, z), c), cy = (x, y, z, a, b, h, c, n = 10) => farbe(new T.CylinderGeometry(a, b, h, n).translate(x, y + h / 2, z), c);
const LAND = new Set(['berg', 'villa', 'mitte', 'flug']);

// Feste Sachen: kommen in den Stadtplan (gleich für alle Grafikstufen und Mitspieler)
export function umlandPlan({ edges, walk, zone, kept, free, solid, height, inTunnel }, L) {
  L.masten = []; L.felsen = []; L.plakate = []; L.stapler = [];
  const nah = (l, x, z, r) => l.some((o) => Math.hypot(o[0] - x, o[1] - z) < r);
  edges.forEach((e, n) => {
    if (e[4] === 'tunnel') return; const P = [], len = walk(e, (x, z, s, dx, dz) => P.push([x, z, dx, dz])), half = e[2] / 2, at = (s, lat) => { const p = P[Math.min(P.length - 1, Math.floor(s / 2))]; return [p[0] - p[3] * lat, p[1] + p[2] * lat, Math.atan2(p[2], p[3])]; };
    const ok = (x, z, w, rd) => !kept(x, z, 3) && !inTunnel(x, z, 8) && height(x, z) === 0 && free(x, z, w, w, 0, 0.4, rd);
    if (e[3] !== 'motorway') { const sd = n % 2 ? 1 : -1; for (let s = 14; s < len - 12; s += 34) { const [x, z, y] = at(s, sd * (half + 4.4)), zn = zone(x, z); if (LAND.has(zn) || zn === 'hafen') { if (!ok(x, z, 1, 2.4)) { L.masten.push(null); continue; } L.masten.push([x, z, y, n]); solid(x, z, 0.9, 0.9, 0, 0, 1); } else L.masten.push(null); } L.masten.push(null); }
    if (e[3] === 'motorway' || e[2] > 11) for (let s = 60; s < len - 50; s += 150) { const sd = h2(s, n) < 0.5 ? 1 : -1, [x, z, y] = at(s, sd * (half + 9)), zn = zone(x, z); if (zn === 'city' || zn === 'strand' || !ok(x, z, 9, 3)) continue; L.plakate.push([x, z, y + Math.PI - sd * 0.5, Math.floor(h2(z, x) * 4)]); solid(x, z, 8, 0.8, y - sd * 0.5, 0, 1); }
    if (e[3] === 'country') for (let s = 8; s < len - 8; s += 7) for (const sd of [-1, 1]) { const q = h2(s + n * 7, sd); if (q > 0.3) continue; const [x, z] = at(s, sd * (half + 4 + q * 26)), g = 0.5 + h2(x, z) * 1.3; if (nah(L.felsen, x, z, 4) || !ok(x, z, g * 1.6, 2.6)) continue; L.felsen.push([x, z, g, q * 40]); solid(x, z, g * 1.5, g * 1.5, 0, 0, 1); }
    if (zone(...at(len / 2, 0).slice(0, 2)) === 'hafen' || zone(...at(len / 2, half + 10).slice(0, 2)) === 'hafen') for (let s = 20; s < len - 15; s += 46) for (const sd of [-1, 1]) { const [x, z, y] = at(s, sd * (half + 5.5)); if (h2(x, z) > 0.55 || zone(x, z) !== 'hafen' || !ok(x, z, 3.4, 3)) continue; L.stapler.push([x, z, y + h2(z, x) * 6]); solid(x, z, 2.4, 2.4, 0, 0, 1); }
  });
}

function fels() { const g = new T.IcosahedronGeometry(1, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.78 + 0.34 * h2(Math.round(x * 2.3), Math.round(z * 2.3 + y * 5.1)) + 0.1 * h2(Math.round(x * 6), Math.round(y * 6 + z * 3)); p.setXYZ(i, x * k, Math.max(-0.25, y * k * 0.72), z * k); } const q = g.toNonIndexed(); q.computeVertexNormals(); const n = q.attributes.normal, a = new Float32Array(q.attributes.position.count * 3), A = new T.Color('#8d867b'), B = new T.Color('#5f5a52'), M = new T.Color('#6f7d44'), c = new T.Color(); for (let i = 0; i < a.length / 3; i++) { c.copy(B).lerp(A, Math.max(0, n.getY(i)) * 0.8 + 0.2 * h2(Math.floor(i / 3), 3)); if (n.getY(i) > 0.75 && h2(Math.floor(i / 3), 8) < 0.45) c.copy(M); c.toArray(a, i * 3); } q.setAttribute('color', new T.BufferAttribute(a, 3)); q.deleteAttribute('uv'); return q; }
// Busch: dunkler Kern, darüber viele einzelne Blätter, die nach außen zeigen, und ein paar Blüten (weiß = nimmt die Blütenfarbe an)
function busch() {
  const l = [], KU = [0, 1, 2, 3, 4].map((k) => [k === 4 ? 0 : Math.cos(k * 1.57 + 0.4) * 0.48, 0.34 + h2(k, 4) * 0.16 + (k === 4 ? 0.3 : 0), k === 4 ? 0 : Math.sin(k * 1.57 + 0.4) * 0.48, 0.42 + h2(k, 2) * 0.16]);
  for (const [x, y, z, r] of KU) l.push(farbe(new T.IcosahedronGeometry(r * 0.74, 1).scale(1, 0.9, 1).translate(x, y, z), '#1d3516'));
  const G = ['#4c7a30', '#5f9440', '#3f6b2a', '#6fa648', '#46772f'], N = new T.Vector3(), A = new T.Vector3(), B = new T.Vector3(), C0 = new T.Vector3();
  for (let i = 0; i < 330; i++) {
    const [x, y, z, r] = KU[i % 5], w = i * 2.39996, h = 1 - 1.55 * ((i + 0.5) / 330), q = Math.sqrt(Math.max(0, 1 - h * h)); N.set(Math.cos(w) * q, h, Math.sin(w) * q);
    const X = x + N.x * r * 0.76, Y = y + N.y * r * 0.72, Z = z + N.z * r * 0.76; if (Y < 0.02 || KU.some((o, k) => k !== i % 5 && Math.hypot(X - o[0], Y - o[1], Z - o[2]) < o[3] * 0.72)) continue;
    A.set(h2(i, 1) - 0.5, h2(i, 2) - 0.5, h2(i, 3) - 0.5).cross(N).normalize(); B.crossVectors(N, A).multiplyScalar(0.8).addScaledVector(N, 0.35 + h2(i, 6) * 0.5).normalize(); if (C0.crossVectors(A, B).dot(N) < 0) A.negate(); const s = 0.15 + h2(i, 7) * 0.09, P = [];
    for (const [u, v] of [[0, 0], [0.42, 0.9], [0, 2], [0, 0], [0, 2], [-0.42, 0.9]]) P.push(X + A.x * u * s + B.x * v * s, Y + A.y * u * s + B.y * v * s, Z + A.z * u * s + B.z * v * s);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 2, 3, 4, 5].flatMap(() => [N.x, N.y * 0.7 + 0.3, N.z]), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Array(12).fill(0), 2)); l.push(farbe(g, G[i % 5]));
  }
  for (let k = 0; k < 11; k++) { const [x, y, z, r] = KU[k % 5], w = k * 2.4; l.push(farbe(new T.IcosahedronGeometry(0.045, 0).translate(x + Math.cos(w) * r * 0.75, y + r * 0.78, z + Math.sin(w) * r * 0.75), '#ffffff')); }
  return verbinde(l);
}

export function umlandBauen(city, D, tiled) {
  const L = D.L, q = city.quality, hi = fein(q), low = q === 'low', mat = fotoStoff(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: T.DoubleSide }), 'stadt', null, { m: 1.8, r: 1.1 }), metall = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.55 }), steh = (o, P, E) => { P.set(o[0], o[4] || 0, o[1]); E.y = o[2]; };
  // eigene Stoffe nur mit Fotos: Felsen in groß, Kisten und Paletten mit mitgedrehten Brettern (Relief 0, weil lokal die Drehung der Instanz nicht kennt)
  const fo = fotoAn('stadt'), stein = fo ? fotoStoff(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: T.DoubleSide }), 'stadt', 'fels', { m: 4, r: 1.4, natur: true }) : mat, latten = fo ? fotoStoff(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: T.DoubleSide }), 'stadt', null, { m: 1.4, r: 0, lokal: true }) : mat;
  // Dachformen und Hafenkräne: ihr Material wird in BigCity.js gebaut, die Foto-Nummern stecken schon in den Ecken (hausform, kranGeo)
  if (fo) for (const o of city.group.children) if (o.geometry?.attributes.aFo && !o.material.userData.foto) { if (o.name === 'Dachform') fotoStoff(o.material, 'stadt', null, { m: 2.6, r: 1.2 }); else if (o.geometry.name === 'kran') fotoStoff(o.material, 'stadt', null, { m: 2.4, k: 0.9, r: 0.9 }); }
  // Weiße Eckpunkte bekommen die Farbe des Teils
  const bunt = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }); bunt.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\nif (min(color.r, min(color.g, color.b)) > 0.999) vColor = instanceColor;\n#endif'); }; bunt.customProgramCacheKey = () => 'wagenLack';
  // Strommasten und durchhängende Leitungen
  const M = L.masten.filter(Boolean); if (M.length) {
    tiled([[verbinde([cy(0, 0, 0, 0.11, 0.17, 8.4, '#6b523c', 8), bx(0, 7.5, 0, 2.2, 0.13, 0.13, '#5c4632'), bx(0, 6.6, 0, 1.5, 0.11, 0.11, '#5c4632'), ...[-1, -0.35, 0.35, 1].map((x) => cy(x, 7.63, 0, 0.05, 0.07, 0.17, '#d9e4e2', 8)), cy(0.32, 5.2, 0, 0.21, 0.21, 0.62, '#8d959c', 12)]), mat]], M, steh, low ? 220 : 420);
    const p = []; for (let i = 1; i < L.masten.length; i++) { const a = L.masten[i - 1], b = L.masten[i]; if (!a || !b || a[3] !== b[3] || Math.hypot(a[0] - b[0], a[1] - b[1]) > 48) continue; for (const o of [-1, 1]) { const A = [a[0] + Math.cos(a[2]) * o, 7.8, a[1] - Math.sin(a[2]) * o], B = [b[0] + Math.cos(b[2]) * o, 7.8, b[1] - Math.sin(b[2]) * o]; let v = A; for (let k = 1; k <= 7; k++) { const t = k / 7, u = t * 2 - 1, w = [A[0] + (B[0] - A[0]) * t, 7.8 - 0.75 * (1 - u * u), A[2] + (B[2] - A[2]) * t]; p.push(...v, ...w); v = w; } } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); if (p.length) city.group.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: '#23252b' })));
  }
  if (L.felsen.length) tiled([[fels(), stein]], L.felsen, (o, P, E, Z) => { P.set(o[0], -0.05, o[1]); E.y = o[3]; Z.set(o[2], o[2] * (0.8 + h2(o[1], o[0]) * 0.5), o[2]); }, low ? 160 : 320);
  if (L.stapler.length) tiled([[verbinde([bx(0, 0.32, -0.25, 1.15, 0.72, 1.7, '#f2b21c'), bx(0, 0.3, -1.12, 1.1, 0.95, 0.3, '#2a2d34'), bx(0, 1.04, -0.35, 0.5, 0.14, 0.5, '#1b1d22'), bx(0, 1.15, -0.62, 0.5, 0.55, 0.1, '#1b1d22'), ...[[-0.5, 0.45], [0.5, 0.45], [-0.5, -0.95], [0.5, -0.95]].map(([a, b]) => bx(a, 1, b, 0.06, 1.15, 0.06, '#22252b')), bx(0, 2.13, -0.25, 1.15, 0.06, 1.55, '#22252b'), ...[-0.3, 0.3].flatMap((x) => [bx(x, 0.15, 0.72, 0.09, 2.4, 0.09, '#3a3e47'), bx(x, 0.12, 1.3, 0.13, 0.05, 1.15, '#9aa2ac')]), ...[[-0.52, 0.42], [0.52, 0.42], [-0.52, -0.85], [0.52, -0.85]].map(([a, b]) => farbe(new T.CylinderGeometry(0.31, 0.31, 0.22, 14).rotateZ(Math.PI / 2).translate(a, 0.31, b), '#15171b'))]), mat]], L.stapler, steh, 200);
  // Hafenhallen: Rolltore, Nummern, Vordach und Lampen auf der Straßenseite und gegenüber
  if (L.sheds.length) {
    const tor = [], c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d'), g0 = ['#2f5d8a', '#c8552e', '#5b646e', '#3f7f5a'];
    g0.forEach((f, k) => { const X = k * 256; x.fillStyle = f; x.fillRect(X, 0, 256, 256); for (let y = 0; y < 256; y += 16) { x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(X, y, 256, 3); x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(X, y + 3, 256, 3); } x.fillStyle = '#fff'; x.font = '900 120px system-ui'; x.textAlign = 'center'; x.fillText(String(k + 1), X + 128, 150); for (let i = -1; i < 9; i++) { x.fillStyle = i % 2 ? '#f2c21c' : '#17191e'; x.beginPath(); x.moveTo(X + i * 32, 256); x.lineTo(X + i * 32 + 32, 256); x.lineTo(X + i * 32 + 48, 228); x.lineTo(X + i * 32 + 16, 228); x.fill(); } });
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; const tm = new T.MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0.2 });
    for (const [X, Z, w, d] of L.sheds) for (const [nx, nz, len, tief] of [[1, 0, d, w], [-1, 0, d, w], [0, 1, w, d], [0, -1, w, d]]) { const n = Math.floor(len / 9); for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * 8.6; tor.push([X + nx * tief / 2 + nz * a, Z + nz * tief / 2 + nx * a, Math.atan2(nx, nz), (i + (nx < 0 || nz < 0 ? 2 : 0)) % 4]); } }
    for (let k = 0; k < 4; k++) { const l = tor.filter((o) => o[3] === k), g = new T.PlaneGeometry(5.2, 4.8).translate(0, 2.4, 0.09), u = g.attributes.uv; if (!l.length) continue; for (let i = 0; i < u.count; i++) u.setX(i, (k + u.getX(i)) / 4); tiled([[g, tm], [verbinde([bx(-2.75, 0, 0.1, 0.3, 5.1, 0.3, '#e9c22a'), bx(2.75, 0, 0.1, 0.3, 5.1, 0.3, '#e9c22a'), bx(0, 5.05, 0.6, 6.2, 0.14, 1.3, '#4a525c'), bx(0, 5.9, 0.25, 0.5, 0.22, 0.5, '#f6f1d8')]), mat]], l, steh, low ? 200 : 420, { shadow: !low }); }
  }
  // Plakatwände an den großen Straßen
  if (L.plakate.length) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d'); [['APEX RUSH GP', 'Dieses Wochenende', '#c81432', '#ffd23a'], ['MIDNIGHT DRIFT', 'Nur nachts. Nur echt.', '#170a3a', '#27e7ff'], ['NEON COLA', 'Kalt wie die Nacht', '#0b5a6e', '#ff5bd0'], ['TURBO TYRES', 'Grip bis zum Schluss', '#1c1f26', '#ff8a1e']].forEach(([a, b, bg, fg], k) => { const Y = k * 256, g = x.createLinearGradient(0, Y, 1024, Y + 256); g.addColorStop(0, bg); g.addColorStop(1, '#0a0a12'); x.fillStyle = g; x.fillRect(0, Y, 1024, 256); x.save(); x.beginPath(); x.rect(0, Y, 1024, 256); x.clip(); x.globalAlpha = 0.85; x.fillStyle = fg; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(690 + i * 78, Y + 256); x.lineTo(790 + i * 78, Y); x.lineTo(830 + i * 78, Y); x.lineTo(730 + i * 78, Y + 256); x.fill(); } x.globalAlpha = 1; x.restore(); x.fillStyle = '#fff'; x.font = 'italic 900 96px system-ui'; x.textBaseline = 'middle'; x.fillText(a, 44, Y + 108, 640); x.fillStyle = fg; x.font = '700 44px system-ui'; x.fillText(b, 48, Y + 188, 600); });
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; for (let k = 0; k < 4; k++) { const l = L.plakate.filter((o) => o[3] === k); if (!l.length) continue; const g = new T.PlaneGeometry(9.6, 3.6).translate(0, 5.4, 0.13), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, 1 - (k + 1) / 4 + u.getY(i) / 4); tiled([[g, new T.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.22 })], [verbinde([bx(0, 3.5, 0, 9.9, 3.8, 0.22, '#2b2f38'), cy(-3.2, 0, -0.05, 0.16, 0.2, 3.6, '#3a3f4a'), cy(3.2, 0, -0.05, 0.16, 0.2, 3.6, '#3a3f4a'), bx(0, 3.3, 0.5, 9.4, 0.06, 0.8, '#59606c'), ...[-3, 0, 3].map((a) => bx(a, 7.35, 0.7, 0.4, 0.12, 0.25, '#d9dde4'))]), mat]], l, steh, 420, { shadow: !low }); }
  }
  // ---- ab hier alles umfahrbar (ohne Kollision, fliegt weg)
  const planke = [], pfosten = [], tafel = [], strauch = [], hafen = { fass: [], palette: [], kiste: [], kegel: [] };
  for (const e of city.edges) {
    if (e.name === 'tunnel') { continue; } const half = e.w / 2, frei = (x, z, p) => city.isFree(x, z, p) && city.sample(city.roadF, x, z) < -0.5 && city.roofAt(x, z) < 0.3 && !city.inTunnel(x, z, 5) && !city.pads.some(([a, b]) => Math.hypot(a - x, b - z) < 12) && !city.ramps.some((o) => Math.hypot(o.x - x, o.z - z) < 7);
    if (e.kind === 'country') {
      for (let s = 9; s < e.len - 9; s += 4) { const a = city.at(e, Math.max(0, s - 9)), b = city.at(e, Math.min(e.len, s + 9)), dy = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)); if (Math.abs(dy) < 0.3) continue; const sd = dy > 0 ? -1 : 1, p = city.at(e, s, sd * (half + 1.35)); if (!frei(p.x, p.z, 0.4)) continue; planke.push([p.x, p.z, p.yaw]); if (Math.abs(dy) > 0.62 && Math.round(s / 4) % 3 === 0) { const w = city.at(e, s, sd * (half + 2.3)); if (frei(w.x, w.z, 0.5)) { const d = tafel.length % 2 ? 1 : -1; tafel.push([w.x, w.z, w.yaw + (d > 0 ? Math.PI : 0) + sd * d * 0.35, d * dy > 0 ? 1 : -1]); } } }
      if (!low) for (let s = 12; s < e.len - 12; s += 17) for (const sd of [-1, 1]) { const p = city.at(e, s, sd * (half + 0.95)); if (frei(p.x, p.z, 0.4) && !planke.some((o) => Math.hypot(o[0] - p.x, o[1] - p.z) < 3)) pfosten.push([p.x, p.z, p.yaw]); }
    }
    if (!low) for (let s = 8; s < e.len - 8; s += 3.5) for (const sd of [-1, 1]) {
      const r = h2(s * 1.7 + e.len, sd * 3), p = city.at(e, s, sd * (half + 2.6 + r * 22)), zn = D.zone(p.x, p.z); if (LAND.has(zn)) { if (h2(p.x, p.z) < 0.3 && frei(p.x, p.z, 1)) strauch.push([p.x, p.z, r * 9, 0.6 + h2(p.z, p.x) * 0.8]); }
      else if (zn === 'hafen' && h2(p.x, p.z) < 0.34 && frei(p.x, p.z, 1.1)) { const k = Object.keys(hafen)[Math.floor(h2(p.z, p.x) * 4)], n = k === 'kegel' ? 1 : 1 + Math.floor(r * 4); for (let i = 0; i < n; i++) hafen[k].push([p.x + (i % 2) * (k === 'fass' ? 0.66 : 1.35), p.z + (i >> 1) * (k === 'fass' ? 0.66 : 1.3), r * 6 * (n === 1)]); }
    }
  }
  const t0 = city.tiles.length, F = low ? 120 : 220, B = 0.02;
  if (planke.length) tiled([[verbinde([bx(0, 0, 0, 0.12, 0.72, 0.16, '#7c838d'), bx(0, 0.46, 0, 0.09, 0.1, 4.06, '#c5cbd3'), bx(0, 0.6, 0, 0.09, 0.1, 4.06, '#c5cbd3'), bx(0, 0.54, 0, 0.045, 0.09, 4.06, '#9aa1ab'), bx(0, 0.62, 0, 0.13, 0.09, 0.12, '#e8452f')]), metall, { name: 'planke' }]], planke, steh, F, { shadow: hi });
  // Kurvenschild: schaut zum Fahrer, Pfeile zeigen in die Kurve (1 = links, -1 = rechts)
  for (const k of [1, -1]) { const l = tafel.filter((o) => o[3] === k), pf = []; if (!l.length) continue; for (const m of [-0.36, 0.24]) for (const a of [-1, 1]) pf.push(farbe(new T.BoxGeometry(0.5, 0.16, 0.02).rotateZ(k * a * 0.75).translate(k * m + 0.06 * k, 1.32 + a * 0.16, 0.05), '#ffffff')); tiled([[verbinde([bx(-0.55, 0, 0, 0.07, 1.75, 0.07, '#7c838d'), bx(0.55, 0, 0, 0.07, 1.75, 0.07, '#7c838d'), bx(0, 0.88, 0.02, 1.7, 0.88, 0.04, '#c8202c'), bx(0, 0.88, -0.02, 1.7, 0.88, 0.03, '#8d949d'), ...pf]), mat, { name: 'tafel' }]], l, (o, P, E) => steh([o[0], o[1], o[2]], P, E), F, { shadow: hi }); }
  if (pfosten.length) tiled([[verbinde([bx(0, 0, 0, 0.13, 0.95, 0.09, '#eceff2'), bx(0, 0.66, 0, 0.14, 0.17, 0.1, '#17191e'), bx(0, 0.69, 0, 0.06, 0.11, 0.12, '#ff9a2e')]), mat, { name: 'pfosten' }]], pfosten, steh, 130, { shadow: false });
  const tb = city.tiles.length; if (strauch.length) { const laubig = bunt.clone(); laubig.side = T.DoubleSide; laubig.onBeforeCompile = bunt.onBeforeCompile; laubig.customProgramCacheKey = bunt.customProgramCacheKey; tiled([[busch(), laubig, { color: (o, C) => C.set(['#ff7aa8', '#ffd23a', '#ffffff', '#b58cff', '#4c7a30'][Math.floor(h2(o[0], o[1] + 3) * 5)]) }]], strauch, (o, P, E, Z) => { P.set(o[0], -0.06, o[1]); E.y = o[2]; Z.setScalar(o[3]); }, hi ? 170 : 100, { shadow: hi }); }
  city.raeumbar = city.tiles.slice(tb).map((t) => t.m);   // Büsche: weichen der Villa und dem Landeplatz des Spielers
  const faerb = (C0) => ({ color: (o, C) => C.set(C0[Math.floor(h2(o[0] * 1.3, o[1]) * C0.length)]) });
  if (hafen.fass.length) tiled([[verbinde([cy(0, 0, 0, 0.3, 0.3, 0.88, '#ffffff', 14), ...[0.02, 0.3, 0.58, 0.84].map((y) => cy(0, y, 0, 0.315, 0.315, 0.035, '#3c4048', 14))]), bunt, { name: 'fass', ...faerb(['#2a62a8', '#c8432e', '#3b8f5a', '#e0a12c']) }]], hafen.fass, steh, F);
  if (hafen.palette.length) tiled([[verbinde([0, 1, 2, 3].flatMap((k) => [...[-0.5, -0.25, 0, 0.25, 0.5].map((z) => bx(0, 0.1 + k * 0.15, z, 1.2, 0.025, 0.17, k % 2 ? '#b08a5c' : '#a27d50')), ...[-0.5, 0, 0.5].map((x) => bx(x, k * 0.15, 0, 0.1, 0.1, 1.1, '#8d6b42'))])), latten, { name: 'palette' }]], hafen.palette, steh, F);
  if (hafen.kiste.length) tiled([[verbinde([bx(0, 0, 0, 1.05, 1, 1.05, '#b08a5c'), ...[-0.5, 0.5].flatMap((a) => [bx(a, 0, 0.53, 0.1, 1, 0.03, '#7d5e39'), bx(a, 0, -0.53, 0.1, 1, 0.03, '#7d5e39'), bx(0.53, 0, a, 0.03, 1, 0.1, '#7d5e39'), bx(-0.53, 0, a, 0.03, 1, 0.1, '#7d5e39')]), bx(0, 0.9, 0.54, 1.1, 0.1, 0.03, '#7d5e39'), bx(0, 0, 0.54, 1.1, 0.1, 0.03, '#7d5e39'), bx(0, 0.9, -0.54, 1.1, 0.1, 0.03, '#7d5e39')]), latten, { name: 'kiste' }]], hafen.kiste, steh, F);
  if (hafen.kegel.length) tiled([[verbinde([bx(0, 0, 0, 0.44, 0.04, 0.44, '#1d1f24'), cy(0, 0.04, 0, 0.035, 0.18, 0.66, '#ff6a10', 14), cy(0, 0.3, 0, 0.088, 0.118, 0.14, '#f4f6f8', 14)]), mat, { name: 'kegel' }]], hafen.kegel, steh, 130);
  city.moebel.push(...city.tiles.slice(t0).filter((t) => t.m.name).map((t) => t.m));
  city.umland = { masten: M.length, felsen: L.felsen.length, plakate: L.plakate.length, stapler: L.stapler.length, planke: planke.length, tafel: tafel.length, pfosten: pfosten.length, strauch: strauch.length, ...Object.fromEntries(Object.entries(hafen).map(([k, v]) => [k, v.length])) };
}

// Tanne aus zackigen, hängenden Astkränzen (nur in der Nähe, weiter weg reicht der einfache Baum)
export function tanne() {
  const P = [], C = [], tief = new T.Color('#1f3f22'), hell = new T.Color('#5c8f45'), c = new T.Color(), N = 11;
  for (let k = 0; k < 11; k++) {
    const u = k / 10, y = 1.3 + u * 6.2, R = 2.25 * Math.pow(1 - u, 0.8) + 0.28, Q = [];
    for (let i = 0; i < N * 2; i++) { const a = (i / (N * 2)) * Math.PI * 2 + k * 0.9, z = h2(i + k * 31, k), r = R * (i % 2 ? 0.62 : 0.88 + z * 0.3); Q.push([Math.cos(a) * r, y - r * (i % 2 ? 0.2 : 0.42) - z * 0.08, Math.sin(a) * r, i % 2]); }
    for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length]; P.push(0, y + 0.75, 0, b[0], b[1], b[2], a[0], a[1], a[2]); tief.toArray(C, C.length); for (const q of [b, a]) c.copy(tief).lerp(hell, (q[3] ? 0.35 : 0.85) + u * 0.15).toArray(C, C.length); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.computeVertexNormals();
  return verbinde([g, cy(0, 0, 0, 0.13, 0.3, 3.4, '#5a4330', 7)]);
}
