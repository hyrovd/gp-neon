import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fein, baeume } from './Details.js?v=20261230194819';
import { moebel, AUTOS, AUTO_L } from './Varianten.js?v=20261230194819';
import { parkauto, autoLack, ALLTAG_LACK } from './Alltag.js?v=20261230194819';
const autolack = autoLack();
import { fotoNachFarbe } from './Figure.js?v=20261230194819';
import { fotoAn, fotoStoff } from '../utils/foto.js?v=20261230194819';

// Farbe -> Foto für Stände, Möbel, Wassertanks und Dachtechnik
const HOLZ = 'bretterhell', STOFF = { '#6b3f22': HOLZ, '#b98350': HOLZ, '#4a2c18': HOLZ, '#8a5a34': HOLZ, '#8b6b45': HOLZ, '#7d5030': HOLZ, '#8a5a38': HOLZ, '#6b4e35': HOLZ, '#c9a06c': HOLZ, '#5e3b22': HOLZ, '#a5743f': HOLZ,
  '#7a5a40': 'bretter', '#4a3a30': 'bretter', '#7a1c1c': 'wellblech', '#5d1515': 'wellblech', '#7e838c': 'wellblech', '#666b75': 'wellblech', '#b8b1a4': 'beton', '#a39c8f': 'beton', '#8d857a': 'bruchstein', '#a9a59c': 'beton', '#c9c2b4': 'beton', '#d9d4c8': 'putz' };

// Neon-Viertel zum Leben erwecken: Getränkeautomaten, Fahrräder und Roller, Essensstände, Müllsäcke, parkende Autos auf dem Gehweg,
// Lampion-Ketten über der Straße, Kabel, Klimageräte an den Wänden, Dachtechnik mit roten Warnlichtern und Dampf aus den Gullys.
const h2 = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const farbe = (g, c) => { g = g.index ? g.toNonIndexed() : g; const k = new T.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) k.toArray(a, i); g.setAttribute('color', new T.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
const bx = (x, y, z, w, h, d, c) => farbe(new T.BoxGeometry(w, h, d).translate(x, y + h / 2, z), c), cy = (x, y, z, a, b, h, c, n = 10) => farbe(new T.CylinderGeometry(a, b, h, n).translate(x, y + h / 2, z), c);
const rohr = (a, b, r, c, n = 3) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), L = A.distanceTo(B); return farbe(new T.CylinderGeometry(r, r, L, n).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), B.clone().sub(A).normalize())).translate(...A.add(B).multiplyScalar(0.5).toArray()), c); };
const reif = (x, y, z, r, d, c, n = 13) => farbe(new T.TorusGeometry(r, d, 4, n).rotateY(Math.PI / 2).translate(x, y, z), c);

const FORM = {
  rad: () => { const c = '#c9ced6'; return [reif(0, 0.34, -0.52, 0.32, 0.022, '#15171b'), reif(0, 0.34, 0.52, 0.32, 0.022, '#15171b'), rohr([0, 0.34, -0.52], [0, 0.4, -0.05], 0.016, c), rohr([0, 0.4, -0.05], [0, 0.82, -0.2], 0.018, '#ffffff'), rohr([0, 0.4, -0.05], [0, 0.78, 0.36], 0.02, '#ffffff'), rohr([0, 0.76, -0.18], [0, 0.78, 0.36], 0.018, '#ffffff'), rohr([0, 0.34, 0.52], [0, 0.98, 0.32], 0.016, c), rohr([-0.27, 1, 0.28], [0.27, 1, 0.28], 0.014, '#22252b'), bx(0, 0.84, -0.24, 0.13, 0.05, 0.25, '#22252b'), bx(0, 0.74, 0.58, 0.32, 0.2, 0.24, '#8b6b45'), rohr([0, 0.34, -0.52], [0, 0.76, -0.2], 0.014, c)]; },
  roller: () => [reif(0, 0.24, -0.55, 0.18, 0.065, '#15171b'), reif(0, 0.24, 0.6, 0.18, 0.065, '#15171b'), bx(0, 0.3, -0.02, 0.34, 0.09, 0.62, '#ffffff'), bx(0, 0.36, -0.5, 0.36, 0.4, 0.62, '#ffffff'), bx(0, 0.76, -0.45, 0.3, 0.1, 0.66, '#1b1d22'), farbe(new T.BoxGeometry(0.4, 0.72, 0.09).rotateX(-0.22).translate(0, 0.66, 0.4), '#ffffff'), rohr([0, 0.95, 0.4], [0, 1.08, 0.36], 0.03, '#2a2d34'), rohr([-0.32, 1.1, 0.34], [0.32, 1.1, 0.34], 0.018, '#1b1d22'), bx(0, 0.86, 0.5, 0.2, 0.14, 0.05, '#e8ecf2'), bx(0, 0.5, -0.83, 0.2, 0.09, 0.03, '#c81e28'), bx(0, 0.88, -0.86, 0.36, 0.34, 0.34, '#d8443a')],
  sack: () => [[0, 0, 0.32, '#16181d'], [0.42, 0.16, 0.27, '#1c1f26'], [-0.38, 0.1, 0.3, '#14161a'], [0.05, 0.4, 0.26, '#20232b']].flatMap(([x, z, r, c]) => [farbe(new T.IcosahedronGeometry(r, 1).scale(1, 0.92, 1).translate(x, r * 0.86, z), c), cy(x, r * 1.65, z, 0.05, 0.03, 0.09, c, 6)]).concat([bx(-0.1, 0, -0.42, 0.7, 0.32, 0.4, '#a07c50')]),
};
// Automat: dunkler Korpus, leuchtende Front mit Dosenreihen
function automat() {
  const k = [bx(0, 0, 0, 1, 1.95, 0.72, '#ffffff'), bx(0, 0.02, 0.365, 0.94, 0.1, 0.02, '#14161a'), bx(0, 0.36, 0.366, 0.62, 0.22, 0.02, '#0e1014')], l = [bx(0, 0.98, 0.366, 0.88, 0.86, 0.012, '#dfeaff')], C = ['#ff3b4e', '#ffb703', '#22c37a', '#2f8bff', '#ff7a1a', '#f2f4f8', '#8f4bff'];
  for (let r = 0; r < 3; r++) for (let i = 0; i < 7; i++) l.push(bx(-0.36 + i * 0.12, 1.04 + r * 0.27, 0.38, 0.072, 0.17, 0.03, C[(i * 3 + r * 2) % 7])); l.push(bx(0.34, 0.72, 0.372, 0.14, 0.18, 0.012, '#66ffd0'), bx(0, 1.87, 0.366, 0.9, 0.05, 0.012, '#ff5ab8'));
  return [mergeGeometries(k), mergeGeometries(l)];
}
// Essensstand (Yatai): Theke, Dach, Vorhang, rote Lampions
function yatai() {
  const k = [bx(0, 0.35, 0, 2.6, 0.62, 1.1, '#6b3f22'), bx(0, 0.97, 0.12, 2.8, 0.07, 1.4, '#b98350'), bx(0, 2.45, 0.1, 3.1, 0.1, 1.9, '#7a1c1c'), bx(0, 2.55, 0.1, 2.7, 0.1, 1.4, '#5d1515')], l = [];
  for (const x of [-1.25, 1.25]) { for (const z of [-0.5, 0.62]) k.push(bx(x, 0.3, z, 0.08, 2.2, 0.08, '#4a2c18')); k.push(reif(x + Math.sign(x) * 0.16, 0.42, -0.1, 0.36, 0.05, '#2b2016')); }
  for (let i = 0; i < 6; i++) k.push(bx(-1.05 + i * 0.42, 1.98, 0.78, 0.39, 0.46, 0.02, i % 2 ? '#b3202a' : '#1f2f6b')); for (let i = 0; i < 3; i++) k.push(cy(-0.8 + i * 0.8, 0, 1.25, 0.17, 0.17, 0.5, '#8a5a34', 12)); k.push(cy(-0.7, 1.04, 0, 0.24, 0.2, 0.26, '#b9bfc8', 14), cy(0, 1.04, 0, 0.24, 0.2, 0.26, '#b9bfc8', 14), cy(0.75, 1.04, 0.1, 0.13, 0.09, 0.09, '#f1ede4', 12));
  for (const x of [-1.5, 1.5]) l.push(farbe(new T.SphereGeometry(0.2, 12, 8).scale(1, 1.25, 1).translate(x, 2.02, 0.95), '#ff4a2a')); l.push(bx(0, 2.38, 0, 2.3, 0.04, 0.12, '#ffd9a0')); return [mergeGeometries(k), mergeGeometries(l)];
}

// Was fest im Weg steht (Autos, Automaten, Stände), überall gleich – auch bei Freunden mit anderer Grafikstufe
export function planeNeon(city, H) {
  const L = { autos: [], automat: [], stand: [], rad: [], roller: [], sack: [], moebel: [], fest: [] };
  for (const [cx, cz, typ, gasse] of city.bloecke) for (let s = 0; s < 4; s++) {
    const at = (a, d) => { const o = H - d; return s === 0 ? [cx + a, cz + o, 0] : s === 1 ? [cx + a, cz - o, Math.PI] : s === 2 ? [cx + o, cz + a, Math.PI / 2] : [cx - o, cz + a, -Math.PI / 2]; }, offen = gasse && (gasse === 'z') === (s < 2);
    for (let k = 0; k < 10; k++) {
      const a = -28.5 + k * 6.3, [px, pz, y] = at(a, 1.5), h = h2(px * 0.37, pz * 0.23), q = h2(pz * 0.7, px * 0.9); if (offen && Math.abs(a) < 8) continue; if (!city.isFree(px, pz, 0.8)) continue;
      const wand = at(a, 5.4), haus = typ === 'city' && !city.isFree(wand[0], wand[1], 0);
      if (h < 0.17 && haus) { for (const o of q < 0.5 ? [-0.55, 0.55] : [0]) { const p = at(a + o, 4.34); L.automat.push([p[0], p[1], y, q + o]); } const p = at(a, 4.34), b = q < 0.5 ? 1.08 : 0.52; L.fest.push(s < 2 ? [p[0] - b, p[0] + b, p[1] - 0.38, p[1] + 0.38] : [p[0] - 0.38, p[0] + 0.38, p[1] - b, p[1] + b]); }
      else if (h < 0.33) for (let i = 0; i < 2 + Math.floor(q * 4); i++) { const p = at(a - 1.4 + i * 0.62, 1.7); L.rad.push([p[0], p[1], y + 0.12 * (h2(p[0], p[1]) - 0.5), h2(p[1], i)]); }
      else if (h < 0.42) for (let i = 0; i < 1 + Math.floor(q * 3); i++) { const p = at(a - 1 + i * 0.95, 1.8); L.roller.push([p[0], p[1], y + 0.15 * (h2(p[0], p[1]) - 0.5), h2(p[1], i)]); }
      else if (h < 0.5) { const p = at(a, haus ? 3.9 : 1.4); L.sack.push([p[0], p[1], q * 6]); }
      else if (h < 0.66) { const p = at(a, 1.45); L.moebel.push([p[0], p[1], y + Math.PI * (q < 0.3), Math.floor(q * 5)]); }
      else if (h < 0.75) { const n = Math.floor(q * AUTOS) % AUTOS, p = at(a, 2.35), l = AUTO_L[n] / 2; if (l > 2.7 || !city.isFree(p[0], p[1], 1.2) || Math.abs(a) > 27) continue; L.autos.push([p[0], p[1], y + (q < 0.5 ? 1 : -1) * Math.PI / 2, 0, n]); L.fest.push(s < 2 ? [p[0] - l, p[0] + l, p[1] - 0.95, p[1] + 0.95] : [p[0] - 0.95, p[0] + 0.95, p[1] - l, p[1] + l]); k++; }
      else if (h < 0.79) { const p = at(a, 3.1); if (!city.isFree(p[0], p[1], 0.8)) continue; L.stand.push([p[0], p[1], y]); L.fest.push(s < 2 ? [p[0] - 1.5, p[0] + 1.5, p[1] - 0.65, p[1] + 0.65] : [p[0] - 0.65, p[0] + 0.65, p[1] - 1.5, p[1] + 1.5]); }
    }
  }
  return L;
}

export class NeonLeben {
  constructor(city, L, q, ROAD, PITCH, N, linie) {
    this.city = city; this.tiles = []; this.G = new T.Group(); this.G.name = 'NeonLeben'; city.group.add(this.G); const hi = fein(q), low = q === 'low', K = 150, G = this.G; this.uT = { value: 0 };
    const inst = (geo, mat, list, f, { shadow = true, color } = {}) => { if (mat.userData.foto && !geo.attributes.aFo) fotoNachFarbe(geo, 'stadt', STOFF); const m = new T.InstancedMesh(geo, mat, list.length), M = new T.Matrix4(), P = new T.Vector3(), Q = new T.Quaternion(), E = new T.Euler(), Z = new T.Vector3(), C = new T.Color(); list.forEach((o, i) => { P.set(0, 0, 0); E.set(0, 0, 0); Z.set(1, 1, 1); f(o, P, E, Z); m.setMatrixAt(i, M.compose(P, Q.setFromEuler(E), Z)); if (color) m.setColorAt(i, color(o, C, i)); }); m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); G.add(m); return m; };
    const tiled = (parts, list, f, far, opt) => { const Tt = new Map(); for (const o of list) { const k = `${Math.floor(o[0] / K)},${Math.floor(o[1] / K)}`; if (!Tt.has(k)) Tt.set(k, []); Tt.get(k).push(o); } for (const [k, l] of Tt) { const [a, b] = k.split(',').map(Number); for (const [geo, mat, o] of parts) { const m = inst(geo, mat, l, f, { ...opt, ...o }); if (o?.name) { m.name = o.name; m.userData.hydrant = o.name === 'hydrant'; } this.tiles.push({ m, x: (a + 0.5) * K, z: (b + 0.5) * K, far, ab: o?.ab ?? -1, shadow: m.castShadow }); } } };
    // Nachts fällt warmes Laternenlicht von unten her auf alles. Weiße Eckpunkte = Lack, bekommen die Farbe des Teils
    const stoff = (o, key) => { const m = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, ...o }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHo;').replace('#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\nif (min(color.r, min(color.g, color.b)) > 0.999) vColor = instanceColor;\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHo = (instanceMatrix * vec4(position, 1.0)).y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHo;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.74, 0.55) * (0.3 * exp(-vHo / 6.0) + 0.03);'); }; m.customProgramCacheKey = () => 'neonStoff' + key; return m; };
    const mat = stoff({ roughness: 0.6 }, 'a'), lack = stoff({ roughness: 0.28, metalness: 0.3, envMapIntensity: 1.3 }, 'a'), licht = new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(1.35, 1.35, 1.35), toneMapped: false }), Y = 0.12, steh = (o, P, E) => { P.set(o[0], Y, o[1]); E.y = o[2]; }, bunt = (P, k) => ({ color: (o, C) => C.set(P[Math.floor(o[k] * 997) % P.length]) });
    if (fotoAn('stadt')) fotoStoff(mat, 'stadt', null, { m: 1.5, r: 0.8, lokal: true });
    const [ak, al] = automat(); tiled([[ak, mat, bunt(['#c81e28', '#f2f4f8', '#1f4fb0', '#e9eef5', '#14161c'], 3)], [al, licht, { shadow: false }]], L.automat, steh, low ? 130 : 230);
    const [yk, yl] = yatai(); tiled([[yk, mat], [yl, licht, { shadow: false }]], L.stand, steh, low ? 130 : 230);
    const gr = new Map(); for (const o of L.autos) { if (!gr.has(o[4])) gr.set(o[4], []); gr.get(o[4]).push(o); } for (const [n, l] of gr) { tiled([[parkauto(n, low ? 0 : 1), autolack, { color: (o, C) => C.set(ALLTAG_LACK[Math.floor(h2(o[0] * 1.1, o[1] * 1.7) * ALLTAG_LACK.length)]) }]], l, steh, low ? 110 : hi ? 230 : 150); }
    // Umfahrbar: Fahrräder, Roller, Müllsäcke, Möbel
    const t0 = this.tiles.length, F = low ? 60 : 110; if (!low) tiled([[mergeGeometries(FORM.rad()), mat, { name: 'rad', ...bunt(['#c81e28', '#2f8bff', '#e9eef5', '#22c37a', '#ffb703', '#15171c'], 3) }]], L.rad, steh, F, { shadow: hi });
    tiled([[mergeGeometries(FORM.roller()), lack, { name: 'roller', ...bunt(['#e9eef5', '#d2372c', '#58c6c0', '#f0c23a', '#2a2d34'], 3) }]], L.roller, steh, F); tiled([[mergeGeometries(FORM.sack()), mat, { name: 'sack' }]], L.sack, steh, F);
    ['tonne', 'bank', 'zeitung', 'kuebel', 'hydrant'].forEach((k, i) => { for (let v = 0; v < 3; v++) { const l = L.moebel.filter((o) => o[3] === i && Math.floor(h2(o[0], o[1]) * 3) === v); if (l.length) tiled([[moebel(k, v * 3 + i), mat, { name: k }]], l, steh, F); } });
    city.moebel = this.tiles.slice(t0).map((t) => t.m); this.zahl = Object.fromEntries(Object.entries(L).map(([k, v]) => [k, v.length]));
    if (hi && city.parkBaum) { for (const m of city.parkBaum.alt) m.visible = false; baeume(tiled, city.parkBaum.l.map(([x, z, s]) => [x, z, 0.7 + s * 0.12]), (o, P, E, Z) => { P.set(o[0], 0, o[1]); E.y = o[0] * 3; Z.setScalar(o[2]); }, q === 'ultra', this.uT); }
    if (!low) { this.#lampions(tiled, inst, licht, ROAD, PITCH, N, linie); this.#waende(tiled, mat, hi); } this.#dach(tiled, inst, mat, low); if (hi) this.#dampf(ROAD, PITCH, N, linie);
  }
  // Ketten mit Papierlampions und Kabel quer über die Straße, von Hauswand zu Hauswand
  #lampions(tiled, inst, licht, ROAD, PITCH, N, linie) {
    const C = this.city, l = [], p = [], halb = ROAD / 2 + 4.7, zu = (x, z) => C.roofAt(x, z) > 10;
    for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) for (const ax of [0, 1]) for (const f of [0.28, 0.5, 0.72]) {
      const c = linie(i), s = linie(j) + ROAD / 2 + (PITCH - ROAD) * f, q = h2(c + ax * 13, s); if (q > 0.62) continue; const at = (o) => (ax ? [s, c + o] : [c + o, s]); if (!zu(...at(-halb - 0.6)) || !zu(...at(halb + 0.6)) || C.train && Math.abs(at(0)[0] - C.train.x) < 22) continue;
      const kette = q < 0.3, y0 = 6.6 + q * 5, tief = kette ? 1.1 : 0.7, n = 12; let v = null; for (let k = 0; k <= n; k++) { const u = k / n * 2 - 1, [x, z] = at(u * halb), y = y0 + 1.2 - tief * (1 - u * u); if (v) p.push(...v, x, y, z); v = [x, y, z]; if (kette && k > 0 && k < n) l.push([x, z, y - 0.36, Math.floor(q * 40) % 3, k]); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); const li = new T.LineSegments(g, new T.LineBasicMaterial({ color: '#0c0d12' })); li.frustumCulled = false; this.G.add(li);
    const PAL = [['#ff3a22', '#ff3a22'], ['#ff4aa8', '#38d8ff'], ['#ffb347', '#ff5a36']]; tiled([[mergeGeometries([farbe(new T.SphereGeometry(0.27, 10, 7).scale(1, 1.2, 1), '#ffffff'), cy(0, 0.29, 0, 0.1, 0.1, 0.06, '#1a1410', 8), cy(0, -0.36, 0, 0.1, 0.1, 0.06, '#1a1410', 8)]), lampion()]], l, (o, P) => { P.set(o[0], o[2], o[1]); }, 330, { shadow: false, color: (o, c) => c.set(PAL[o[3]][o[4] % 2]) }); this.zahl.lampions = l.length;
  }
  // Klimageräte und Fallrohre an den Hauswänden zur Straße
  #waende(tiled, mat, hi) {
    const C = this.city, l = [], r = []; for (const [x, z, w, d, h, , base] of C.buildings) { if (base) continue; for (const [fx, fz, nx, nz, len] of [[x + w / 2, z, 1, 0, d], [x - w / 2, z, -1, 0, d], [x, z + d / 2, 0, 1, w], [x, z - d / 2, 0, -1, w]]) {
      if (!C.isFree(fx + nx * 2.4, fz + nz * 2.4, 0.3)) continue; const yaw = Math.atan2(nx, nz), oben = Math.min(hi ? 9 : 5, Math.floor(h / 3.2) - 1), t0 = (nx ? fz : fx) - len / 2; for (let a = Math.ceil((t0 + 0.6) / 1.7); (a + 1) * 1.7 < t0 + len - 0.4; a++) for (let e = 2; e <= oben; e++) { if (h2(a * 1.3 + fx * 0.1, e * 7.7 + fz * 0.1) > 0.1) continue; const t = (a + 0.5) * 1.7; l.push([nx ? fx + nx * 0.24 : t, nx ? t : fz + nz * 0.24, e * 3.2 + 0.28, yaw]); }
      if (h2(fx, fz) < 0.6) { const t = t0 + 0.35; r.push([nx ? fx + nx * 0.09 : t, nx ? t : fz + nz * 0.09, h]); } } }
    tiled([[mergeGeometries([bx(0, 0, 0, 0.86, 0.58, 0.36, '#b9bdc4'), farbe(new T.CylinderGeometry(0.22, 0.22, 0.02, 9).rotateX(Math.PI / 2).translate(-0.12, 0.29, 0.185), '#2a2e36'), bx(0.3, 0.12, 0.183, 0.12, 0.34, 0.01, '#8b9099'), bx(-0.34, -0.1, -0.02, 0.04, 0.1, 0.34, '#4a4e56'), bx(0.34, -0.1, -0.02, 0.04, 0.1, 0.34, '#4a4e56')]), mat]], l, (o, P, E) => { P.set(o[0], o[2], o[1]); E.y = o[3]; }, hi ? 130 : 80, { shadow: false });
    tiled([[cy(0, 0, 0, 0.055, 0.055, 1, '#3a3d45', 6), mat]], r, (o, P, E, Z) => { P.set(o[0], 0.1, o[1]); Z.y = o[2] - 0.3; }, 160, { shadow: false }); this.zahl.klima = l.length;
  }
  // Dächer: Wassertanks, Lüfter, Antennen mit rotem Warnlicht, Leuchtkanten an hohen Häusern
  #dach(tiled, inst, mat, low) {
    const tank = [], luft = [], ant = [], kante = []; for (const [x, z, w, d, h, c, base] of this.city.buildings) { const auf = this.city.buildings.some((b) => b[6] && b !== null && !base && b[0] === x && b[1] === z), q = h2(x, z + h); if (h > 34 && !auf) ant.push([x + w * 0.2, z - d * 0.2, h]); if (h > 40 && q < 0.4) kante.push([x, z, h, w, d, q]); if (auf || low) continue; if (q < 0.5) tank.push([x - w * 0.25, z + d * 0.22, h, q * 6]); for (let k = 0; k < 3; k++) if (w > 9 && d > 9) luft.push([x + (h2(x + k, z) - 0.5) * w * 0.7, z + (h2(z + k, x) - 0.1) * d * 0.35, h, Math.floor(q * 9 + k) * Math.PI / 2]); }
    const oben = (o, P, E) => { P.set(o[0], o[2], o[1]); E.y = o[3] || 0; }; if (tank.length) tiled([[mergeGeometries([cy(0, 1.2, 0, 1.25, 1.25, 2.1, '#7a5a40', 16), cy(0, 3.3, 0, 0.1, 1.4, 0.8, '#4a3a30', 16), ...[[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]].map(([a, b]) => bx(a, 0, b, 0.12, 1.25, 0.12, '#3a3d45')), farbe(new T.TorusGeometry(1.27, 0.03, 5, 20).rotateX(Math.PI / 2).translate(0, 1.8, 0), '#2a2c33'), farbe(new T.TorusGeometry(1.27, 0.03, 5, 20).rotateX(Math.PI / 2).translate(0, 2.7, 0), '#2a2c33')]), mat]], tank, oben, 320, { shadow: false });
    if (luft.length) tiled([[mergeGeometries([bx(0, 0, 0, 2.2, 1.1, 1.5, '#7e838c'), cy(-0.5, 1.1, 0, 0.45, 0.45, 0.12, '#23262d', 14), cy(0.5, 1.1, 0, 0.45, 0.45, 0.12, '#23262d', 14), bx(1.6, 0.2, 0, 1, 0.4, 0.4, '#666b75')]), mat]], luft, oben, 260, { shadow: false });
    inst(mergeGeometries([cy(0, 0, 0, 0.05, 0.14, 9, '#3a3d45', 6), bx(0, 5, 0, 1.6, 0.05, 0.05, '#3a3d45'), bx(0, 6.4, 0, 1.1, 0.05, 0.05, '#3a3d45')]), mat, ant, oben, { shadow: false }); this.warn = new T.MeshBasicMaterial({ color: '#ff2020', toneMapped: false }); inst(new T.SphereGeometry(0.32, 8, 6).translate(0, 9.1, 0), this.warn, ant, oben, { shadow: false });
    if (kante.length) { const g = mergeGeometries([[0, -0.5, 1, 0.0], [0, 0.5, 1, 0.0], [-0.5, 0, 0, 1], [0.5, 0, 0, 1]].map(([x, z, a]) => new T.BoxGeometry(a ? 1 : 0.012, 1, a ? 0.012 : 1).translate(x, 0, z))); inst(g, new T.MeshBasicMaterial({ toneMapped: false }), kante, (o, P, E, Z) => { P.set(o[0], o[2] - 0.5, o[1]); Z.set(o[3] + 0.16, 0.22, o[4] + 0.16); }, { shadow: false, color: (o, C) => C.set(['#ff2e88', '#27e7ff', '#b26bff', '#ffb02e'][Math.floor(o[5] * 10) % 4]).multiplyScalar(1.6) }); }
  }
  // Dampf aus den Gullys: Wolken steigen und lösen sich auf, alles auf der Grafikkarte
  #dampf(ROAD, PITCH, N, linie) {
    const v = []; for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) for (const ax of [0, 1]) { const c = linie(i), q = h2(c * 0.3 + ax, linie(j)); if (q > 0.55) continue; const s = linie(j) + ROAD / 2 + 8 + q * 95, o = (h2(j, c) < 0.5 ? -1 : 1) * (ROAD / 2 - 0.9); const [x, z] = ax ? [s, c + o] : [c + o, s]; if (this.city.isFree(x, z, 0.6)) v.push([x, z]); }
    const n = 9, g = new T.InstancedBufferGeometry(), a = new Float32Array(v.length * n * 4); v.forEach(([x, z], i) => { for (let k = 0; k < n; k++) a.set([x, z, k / n + h2(x, k) * 0.05, h2(k, z)], (i * n + k) * 4); }); g.setAttribute('position', new T.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aV', new T.InstancedBufferAttribute(a, 4)); g.instanceCount = v.length * n;
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: this.uT }, vertexShader: `attribute vec4 aV; uniform float uT; varying vec2 vU; varying float vA, vS; void main(){ float t = fract(uT * 0.16 + aV.z), r = 0.45 + t * 2.3, w = aV.w * 6.283; vec3 p = vec3(aV.x + sin(uT * 0.5 + w) * t * 0.7 + t * 0.8, 0.1 + t * 3.6, aV.y + cos(uT * 0.4 + w) * t * 0.6); float di = distance(p, cameraPosition); vec4 mv = viewMatrix * vec4(p, 1.0); float c = cos(w + t), s = sin(w + t); mv.xy += mat2(c, s, -s, c) * position.xy * r * 1.5; vU = position.xy * 2.0; vS = aV.w; vA = smoothstep(0.0, 0.12, t) * (1.0 - t) * (1.0 - t) * 1.05 * smoothstep(1.2, 6.0, di) * (1.0 - smoothstep(110.0, 150.0, di)); gl_Position = vA < 0.002 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv; }`,
      fragmentShader: 'varying vec2 vU; varying float vA, vS; float h(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); } void main(){ float d = 1.0 - smoothstep(0.15, 1.0, length(vU)), k = n(vU * 2.2 + vS * 40.0) * 0.65 + n(vU * 5.0 + vS * 17.0) * 0.35, a = d * smoothstep(0.2, 0.8, k + d * 0.35) * vA; if (a < 0.003) discard; gl_FragColor = vec4(mix(vec3(0.5, 0.47, 0.58), vec3(0.72, 0.46, 0.6), vS * 0.5), a); }' });
    const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 3; this.G.add(o); this.zahl.dampf = v.length;
  }
  update(time, cam, neu) {
    this.uT.value = time % 1000; this.warn.color.setRGB((time * 0.7) % 1 < 0.5 ? 3 : 0.25, 0.05, 0.05); if (!neu) return;
    for (const t of this.tiles) { const d = Math.max(0, Math.hypot(t.x - cam.x, t.z - cam.z) - 106); t.m.visible = d < t.far && !(d < t.ab); t.m.castShadow = t.shadow && d < 60; }
  }
}
// Papierlampion: innen hell, mit Rippen
function lampion() {
  const m = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLy;').replace('#include <color_vertex>', 'vLy = position.y; vColor = min(color.r, min(color.g, color.b)) > 0.999 ? instanceColor : color;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLy;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= (0.8 + 0.28 * sin(vLy * 90.0)) * (1.5 - 2.2 * abs(vLy + 0.05));'); }; m.customProgramCacheKey = () => 'lampion'; return m;
}
