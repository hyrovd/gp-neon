import * as THREE from 'three';
import { menschBauen, menschStill, menschWahl } from './Menschen.js?v=20261230163028';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TOEPFE, fotoKey, fotoNr, fotoStoff } from '../utils/foto.js?v=20261230163028';

// Figuren (Spieler, Polizisten, Wachleute) und Hubschrauber-Modell für die Verfolgungsjagd.
// Jeder Körperteil ist EIN Mesh mit Farben in den Ecken -> eine Figur kostet nur 9 Zeichen-Aufträge.

const figMat = new Map();   // je Foto-Stufe ein Material, sonst bleibt nach einem Wechsel der Grafikstufe das falsche
// Feine Oberfläche direkt berechnet: Stoff mit Falten und Webmuster, Haut mit leichter Röte, Haare mit Strähnen. Weit weg blendet alles aus.
function stoff(s) {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFP; varying mat3 vFN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFP = position; vFN = normalMatrix;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vFP; varying mat3 vFN;
float fgH(vec3 p) { p = fract(p * 0.3183 + 0.17); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fgN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(fgH(i), fgH(i + vec3(1,0,0)), f.x), mix(fgH(i + vec3(0,1,0)), fgH(i + vec3(1,1,0)), f.x), f.y), mix(mix(fgH(i + vec3(0,0,1)), fgH(i + vec3(1,0,1)), f.x), mix(fgH(i + vec3(0,1,1)), fgH(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fgHoehe(float r, vec3 vFP) {
  if (r > 0.86) { float q = fgN(vFP * vec3(9.0, 15.0, 9.0) + 3.0), w = 1.0 - abs(fgN(vec3(vFP.x * 13.0 + q * 2.5, vFP.y * 21.0 + vFP.x * 14.0, vFP.z * 13.0)) * 2.0 - 1.0); return w * w * 0.0042 + q * 0.005; }
  if (r > 0.53 && r < 0.57) return fgN(vec3(vFP.x * 170.0, vFP.y * 14.0, vFP.z * 170.0)) * 0.0028;
  return 0.0;
}`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
#ifdef USE_COLOR_ALPHA
  roughnessFactor = vColor.a;
  { float r = vColor.a, nah = 1.0 - smoothstep(5.0, 16.0, vViewPosition.z);
    if (nah > 0.0) {
      if (r > 0.86) { float px = length(fwidth(vFP)), web = sin(vFP.x * 1500.0 + vFP.z * 1500.0) * sin(vFP.y * 1500.0) * clamp(1.0 - px * 700.0, 0.0, 1.0); diffuseColor.rgb *= 1.0 + nah * (web * 0.12 + (fgHoehe(r, vFP) - 0.004) * 22.0); }
      else if (r > 0.53 && r < 0.57) { float h = fgN(vec3(vFP.x * 150.0, vFP.y * 9.0, vFP.z * 150.0)); diffuseColor.rgb *= 1.0 + nah * (h - 0.42) * 0.95; roughnessFactor = mix(r, 0.36 + h * 0.3, nah); }
      else if (r > 0.49 && r < 0.51) { float h = fgN(vFP * 38.0); diffuseColor.rgb *= 1.0 + nah * vec3(0.09, -0.05, -0.06) * (h - 0.35); roughnessFactor = r + nah * (fgN(vFP * 420.0) - 0.5) * 0.16; }
    } }
#endif`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#ifdef USE_COLOR_ALPHA
  { float r = vColor.a, nah = 1.0 - smoothstep(5.0, 16.0, vViewPosition.z);
    if (nah > 0.0 && (r > 0.86 || (r > 0.53 && r < 0.57))) { const float e = 0.004; float h = fgHoehe(r, vFP); vec3 g = vec3(fgHoehe(r, vFP + vec3(e, 0.0, 0.0)), fgHoehe(r, vFP + vec3(0.0, e, 0.0)), fgHoehe(r, vFP + vec3(0.0, 0.0, e))) - h; g = vFN * g * (nah / e); g -= dot(g, normal) * normal; float l = length(g); g *= min(1.0, 0.7 / max(l, 0.0001)); normal = normalize(normal - g); } }
#endif`);
}
// Der vierte Farbwert ist die Rauheit: Haut glänzt leicht, Stoff ist matt, Schuhe und Metall spiegeln
const mat = () => {
  const k = fotoKey('figur'); let m = figMat.get(k);
  // Stoff-Foto haftet an der Ruhehaltung jedes Körperteils und schwimmt deshalb beim Laufen nicht. Glanz bestimmt weiter der vierte Farbwert.
  if (!m) { m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.02 }); m.onBeforeCompile = stoff; figMat.set(k, fotoStoff(m, 'figur', null, { m: 0.34, r: 0.75, lokal: true, glanz: false })); }
  return m;
};
// Verschmolzene Teile: Foto je Ecke nach ihrer Farbe. karte = { '#farbe': 'foto' }, alles andere bleibt ohne Foto
export function fotoNachFarbe(geo, topf, karte) {
  const c = geo.attributes.color, n = geo.attributes.position.count, a = new Float32Array(n).fill(-1), K = new Map(), f = Math.fround, C = new THREE.Color();
  for (const [h, foto] of Object.entries(karte)) { const l = TOEPFE[topf].nr(foto); if (l < 0) throw new Error(`Foto fehlt im Topf ${topf}: ${foto}`); C.set(h); K.set(`${f(C.r)},${f(C.g)},${f(C.b)}`, l); }
  if (c) for (let i = 0; i < n; i++) a[i] = K.get(`${c.getX(i)},${c.getY(i)},${c.getZ(i)}`) ?? -1;
  geo.setAttribute('aFo', new THREE.BufferAttribute(a, 1)); return geo;
}

function tint(g, color, rough) {
  const q = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k);
  const c = new THREE.Color(color), n = q.attributes.position.count, w = rough == null ? 3 : 4, a = new Float32Array(n * w);
  for (let i = 0; i < n; i++) { a[i * w] = c.r; a[i * w + 1] = c.g; a[i * w + 2] = c.b; if (w > 3) a[i * w + 3] = rough; }
  q.setAttribute('color', new THREE.BufferAttribute(a, w));
  return q;
}
const part = (list, rough = () => 0.75, foto = () => null) => {
  const m = new THREE.Mesh(mergeGeometries(list.map(([g, col, x = 0, y = 0, z = 0, rx = 0, rz = 0]) => {
    const q = fotoNr(tint(g, col, rough(col)), 'figur', foto(col));
    if (rx || rz) q.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)));
    return q.translate(x, y, z);
  })), mat());
  m.castShadow = true;
  return m;
};
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
const ball = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// Weiche Form aus Querschnitten: rings = [y, Breite, Tiefe, z-Versatz, x-Versatz], n = Ecken rundherum. fold = Stofffalten
function loft(rings, n = 16, fold = 0) {
  n = Math.round(n * 0.8);
  const R = [], sub = 2, cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sub; k++) R.push([0, 1, 2, 3, 4].map((j) => { const g = (q) => rings[Math.max(0, Math.min(rings.length - 1, q))][j] || 0; return cr(g(i - 1), g(i), g(i + 1), g(i + 2), k / sub); }));
  R.push([0, 1, 2, 3, 4].map((j) => rings[rings.length - 1][j] || 0));
  const pos = [], idx = [];
  R.forEach(([y, w, d, z, x], i) => { for (let k = 0; k <= n; k++) { const a = k / n * Math.PI * 2, f = fold ? 1 + fold * (Math.sin(a * 3 + y * 31) * 0.5 + Math.sin(y * 74 + a * 2) * 0.5) * (i > 1 && i < R.length - 2 ? 1 : 0) : 1; pos.push(x + Math.sin(a) * Math.max(0.001, w) * f, y, z + Math.cos(a) * Math.max(0.001, d) * f); } });
  const up = R[R.length - 1][0] > R[0][0];
  for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < n; k++) { const o = i * (n + 1) + k, q = o + n + 1; if (up) idx.push(o, o + 1, q, o + 1, q + 1, q); else idx.push(o, q, o + 1, o + 1, q, q + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal; for (let i = 0; i < R.length; i++) { const o = i * (n + 1), e = o + n; const x = N.getX(o) + N.getX(e), y = N.getY(o) + N.getY(e), z = N.getZ(o) + N.getZ(e), l = Math.hypot(x, y, z) || 1; N.setXYZ(o, x / l, y / l, z / l); N.setXYZ(e, x / l, y / l, z / l); }
  return g;
}
const shade = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
// Gleiche Figur (gleiche Kleidung) nur einmal formen, danach Formen teilen
const shapes = new Map();
const shared = (key, f) => { let g = shapes.get(key); if (!g) shapes.set(key, g = f()); const m = new THREE.Mesh(g.geometry, mat()); m.castShadow = true; return m; };

// look: { shirt, trim, pants, shoes, skin, hair, kind: 'driver' | 'police' | 'guard' | 'swat' }
export function buildFigure(look = {}) {
  const L = { shirt: '#c22a4a', trim: '#ffffff', pants: '#23262e', shoes: '#111318', skin: '#d9a27c', hair: '#2b1c14', kind: 'driver', ...look };
  const civ = ['guest', 'croupier', 'clerk'].includes(L.kind), lose = civ && L.top === 'alltag', suit = civ && L.top !== 'dress' && !lose, skin2 = [1, 0.94, 0.72].map((k) => (k === 1 ? L.skin : shade(L.skin, k))), METAL = ['#e8c34a', '#c9a544', '#b9bfca', '#a9afb8', '#d6dae2'];
  const mund = '#' + new THREE.Color(L.skin).lerp(new THREE.Color('#9c2f2c'), 0.38).getHexString(), mund2 = shade(mund, 0.72), haut3 = shade(L.skin, 0.8), iris = ['#5a3a20', '#3f6f8f', '#4f7a4a', '#2f2015', '#6b5a34'][(L.hair.charCodeAt(2) + L.skin.charCodeAt(4) + L.shirt.charCodeAt(3)) % 5];
  const rough = (c) => (c === mund || c === mund2 ? 0.4 : c === iris || c === '#08080a' || c === '#fffffe' ? 0.1 : c === haut3 ? 0.5 : skin2.includes(c) ? 0.5 : c === L.hair ? 0.55 : c === L.shoes ? 0.3 : METAL.includes(c) ? 0.28 : c === '#f6f4ef' || c === '#3d2a1c' ? 0.12 : 0.9);
  const K = L.kind, thief = K === 'driver', cop = K === 'police', swat = K === 'swat', guard = K === 'guard', key = JSON.stringify(L), art = [...key].reduce((q, z) => (q * 31 + z.charCodeAt(0)) >>> 0, 7);   // art: jeder trägt anderen Stoff
  // Welcher Stoff auf welcher Farbe liegt. Haut, Haare, Gesicht und Metall bleiben ohne Foto, am Kopf bekommt nur die Mütze Stoff
  const leder = [L.shoes, '#121317', '#0a0b0e', '#17191e', '#2b2e36', '#0b0c0f', '#0d0f13'], hemd = [0.72, 0.8, 0.82, 1.25].map((k) => shade(L.shirt, k)), weste = ['#23272f', '#14171c', '#10204d'].flatMap((v) => [v, shade(v, 1.5), shade(v, 1.35)]);
  const stoffe = (n) => (c) => {
    if (n === 'lids' || n === 'head') return n === 'head' && (c === '#1d2027' || c === '#0c1a45') ? 'wolle' : null;
    if (skin2.includes(c) || c === haut3 || c === L.hair || METAL.includes(c)) return null;
    if (leder.includes(c)) return 'leder'; if (n.startsWith('foot')) return null;
    if (c === L.pants) return suit || cop || guard ? 'wolle' : swat ? 'jersey' : ['jeans', 'denimhell', 'jeans', 'cord', 'leinen'][art % 5];
    if (L.top === 'dress' && c === L.shirt) return 'samt'; if (lose && c === L.trim && L.form === 'jacke') return ['denimhell', 'lederbraun', 'fleece', 'cord', 'popeline'][art % 5]; if (lose && c === L.shirt) return { hoodie: 'fleece', hemd: ['karo', 'leinen', 'karo', 'popeline'][art % 4], jacke: 'jersey' }[L.form] || ['jersey', 'melange'][art % 2]; if (c === L.ruck || c === L.schal || c === L.hutf) return c === L.ruck ? 'leinen' : 'strick';
    if (c === L.shirt || hemd.includes(c)) return suit || thief ? 'wolle' : cop || guard || swat ? 'popeline' : ['jersey', 'melange', 'strick', 'karo', 'popeline', 'fleece', 'boucle'][(art >> 3) % 7];
    return weste.includes(c) || c === '#0c1d4a' || c === '#2a2e37' ? 'wolle' : c === L.trim || c === '#f3f1ec' ? 'jersey' : null;
  };
  const echt = menschWahl(L, art); let bein0 = 1;
  const P = echt ? () => new THREE.Object3D() : (n, f) => shared(n + key, () => part(f(), rough, stoffe(n)));
  const root = new THREE.Group(); root.name = 'Figure';
  const hip = new THREE.Group(); hip.position.y = 0.92; hip.rotation.order = 'YXZ'; root.add(hip);
  // --- Becken + Gürtel
  hip.add(P('hip', () => [
    [loft([[-0.12, 0.1, 0.09], [-0.09, 0.155, 0.12], [0, 0.165, 0.122, -0.008], [0.09, 0.15, 0.108], [0.14, 0.142, 0.1]], 18, 0.012), L.pants],
    [loft([[0.085, 0.157, 0.114], [0.12, 0.153, 0.11]], 18), '#121317'], [box(0.045, 0.036, 0.014), thief ? '#a9afb8' : '#c9a544', 0, 0.103, 0.114],
    ...(thief || civ ? [] : [[box(0.05, 0.1, 0.05), '#0b0c0f', -0.165, 0.06, 0.02], [box(0.05, 0.07, 0.045), '#0b0c0f', 0.165, 0.07, 0.02], [new THREE.CylinderGeometry(0.018, 0.018, 0.16, 10), '#15171b', 0.15, 0.04, -0.06, 0.2], [new THREE.TorusGeometry(0.03, 0.006, 6, 14), '#b9bfca', -0.06, 0.06, -0.125]]),
  ]));
  // --- Oberkörper (dreht sich im Rücken)
  const chest = new THREE.Group(); chest.position.y = 0.12; hip.add(chest);
  const top = [[-0.02, 0.145, 0.105], [0.06, 0.152, 0.112, 0.002], [0.17, 0.175, 0.125, 0.004], [0.28, 0.19, 0.128, 0.002], [0.36, 0.194, 0.112, -0.006], [0.405, 0.158, 0.09, -0.01], [0.425, 0.11, 0.076, -0.012], [0.445, 0.065, 0.06, -0.01]];
  chest.add(P('chest', () => {
    const o = [[loft(top, 22, 0.016), L.shirt], [loft([[0.42, 0.054, 0.056, -0.006], [0.47, 0.05, 0.052, 0], [0.54, 0.048, 0.052, 0.006]], 14), L.skin]];
    const wide = (k, y0, y1) => loft(top.filter(([y]) => y >= y0 && y <= y1).map(([y, w, d, z]) => [y, w * k, d * k, z]), 22);
    if (thief) o.push([new THREE.TorusGeometry(0.085, 0.034, 10, 20).rotateX(Math.PI / 2 - 0.35).scale(1.12, 1, 1), shade(L.shirt, 0.82), 0, 0.42, -0.012], [ball(0.1, 1.05, 0.9, 0.62), shade(L.shirt, 0.82), 0, 0.37, -0.115],
      [box(0.012, 0.38, 0.012), '#d6dae2', 0, 0.19, 0.127], [box(0.13, 0.085, 0.012), shade(L.shirt, 0.8), 0.075, 0.075, 0.112, 0, 0], [box(0.13, 0.085, 0.012), shade(L.shirt, 0.8), -0.075, 0.075, 0.112], [cap(0.005, 0.12), '#eef0f4', 0.03, 0.335, 0.124], [cap(0.005, 0.1), '#eef0f4', -0.03, 0.345, 0.124],
      [box(0.022, 0.03, 0.012), L.trim, 0.1, 0.27, 0.117], [loft([[0.2, 0.187, 0.131, 0.004], [0.225, 0.19, 0.132, 0.003]], 22), L.trim]);
    else if (civ) {
      const w = '#f3f1ec', dk = shade(L.shirt, 0.78), hi = shade(L.shirt, 1.35);
      if (lose) {
        if (L.form === 'hoodie') o.push([new THREE.TorusGeometry(0.08, 0.032, 10, 20).rotateX(Math.PI / 2 - 0.35).scale(1.12, 1, 1), dk, 0, 0.42, -0.012], [ball(0.098, 1.05, 0.95, 0.6), dk, 0, 0.36, -0.115], [loft([[0.02, 0.118, 0.014, 0.112], [0.05, 0.122, 0.018, 0.113], [0.1, 0.105, 0.018, 0.118], [0.125, 0.085, 0.01, 0.121]], 16), dk], [cap(0.004, 0.11), w, 0.028, 0.335, 0.126], [cap(0.004, 0.09), w, -0.028, 0.345, 0.126], [loft([[-0.028, 0.15, 0.111], [0.0, 0.154, 0.114]], 20), dk]);
        else if (L.form === 'jacke') o.push([loft([[-0.03, 0.158, 0.12], [0.05, 0.164, 0.124], [0.17, 0.186, 0.134, 0.003], [0.28, 0.2, 0.136, 0.001], [0.36, 0.203, 0.12, -0.007], [0.4, 0.17, 0.1, -0.011]], 22, 0.02), L.trim], [loft([[0.0, 0.05, 0.02, 0.112], [0.17, 0.055, 0.02, 0.122], [0.3, 0.06, 0.02, 0.122], [0.38, 0.05, 0.02, 0.09]], 12), L.shirt], ...[1, -1].flatMap((q) => [[box(0.012, 0.33, 0.012), '#c9ced6', q * 0.056, 0.185, 0.133, -0.02], [box(0.05, 0.1, 0.014), shade(L.trim, 0.8), q * 0.073, 0.35, 0.116, -0.35, q * -0.35], [box(0.055, 0.008, 0.012), shade(L.trim, 0.6), q * 0.115, 0.09, 0.112, 0, q * 0.5]]), [loft([[0.395, 0.078, 0.076, -0.01], [0.45, 0.074, 0.074, -0.006]], 18), shade(L.trim, 0.85)]);
        else if (L.form === 'hemd') o.push([box(0.022, 0.37, 0.01), hi, 0, 0.2, 0.123, -0.01], ...[0, 1, 2, 3, 4].map((k) => [ball(0.0055), '#f6f4ef', 0, 0.05 + k * 0.075, 0.13]), ...[1, -1].map((q) => [box(0.055, 0.03, 0.012), hi, q * 0.036, 0.408, 0.07, -0.5, q * -0.5]), [box(0.06, 0.065, 0.008), dk, 0.095, 0.27, 0.122, 0, 0.03], [loft([[0.405, 0.068, 0.068, -0.004], [0.44, 0.062, 0.063, 0]], 16), hi]);
        else o.push([loft([[0.408, 0.074, 0.07, -0.006], [0.424, 0.068, 0.066, -0.004]], 18), dk], ...(art % 3 === 0 ? [[loft([[0.2, 0.186, 0.13, 0.004], [0.262, 0.193, 0.133, 0.003]], 22), L.trim]] : art % 3 === 1 ? [[new THREE.CylinderGeometry(0.055, 0.055, 0.01, 22).rotateX(Math.PI / 2), L.trim, 0, 0.26, 0.127], [box(0.05, 0.016, 0.012), dk, 0, 0.26, 0.129]] : []));
        if (L.ruck) { const c = L.ruck, d = shade(c, 0.7); o.push([loft([[0.0, 0.1, 0.055, -0.185], [0.03, 0.13, 0.075, -0.19], [0.2, 0.135, 0.08, -0.19], [0.33, 0.115, 0.065, -0.18], [0.38, 0.05, 0.03, -0.165]], 18), c], [loft([[0.04, 0.095, 0.03, -0.262], [0.06, 0.1, 0.034, -0.262], [0.16, 0.095, 0.03, -0.262], [0.175, 0.08, 0.02, -0.258]], 14), d], [new THREE.TorusGeometry(0.03, 0.007, 6, 14), d, 0, 0.395, -0.16]); for (const q of [1, -1]) o.push([new THREE.TorusGeometry(0.15, 0.017, 6, 20, 3.5).rotateY(Math.PI / 2).scale(1, 1.12, 0.92), d, q * 0.115, 0.255, -0.02]); }
        if (L.schal) o.push([new THREE.TorusGeometry(0.07, 0.03, 8, 20).rotateX(Math.PI / 2), L.schal, 0, 0.44, 0], [loft([[0.18, 0.034, 0.012, 0.135], [0.3, 0.036, 0.014, 0.135], [0.42, 0.03, 0.014, 0.085]], 10), shade(L.schal, 0.85), 0.045, 0, 0]);
      } else
      if (L.top === 'dress') o.push([loft([[0.4, 0.07, 0.07, -0.004], [0.413, 0.068, 0.068, -0.002]], 16), '#e8c34a'], [ball(0.014), '#d6dae2', 0, 0.385, 0.083]);
      else if (L.top === 'vest') o.push([wide(1.05, -0.02, 0.36), L.trim], [box(0.075, 0.16, 0.016), w, 0, 0.3, 0.128, -0.12], [box(0.07, 0.026, 0.018), '#b3182e', 0, 0.395, 0.09, -0.3], ...[0, 1, 2].map((k) => [ball(0.007), '#e8c34a', 0, 0.05 + k * 0.055, 0.128 + k * 0.004]), [box(0.05, 0.02, 0.008), '#e8c34a', 0.1, 0.27, 0.131]);
      else o.push([box(0.085, 0.2, 0.014), w, 0, 0.3, 0.121, -0.1], [box(0.026, 0.19, 0.012), L.trim, 0, 0.29, 0.131, -0.1], [box(0.034, 0.026, 0.016), L.trim, 0, 0.393, 0.103, -0.3], ...[1, -1].map((s) => [box(0.038, 0.24, 0.012), shade(L.shirt, 0.72), s * 0.052, 0.295, 0.126, -0.1, s * -0.2]), [box(0.035, 0.016, 0.01), w, 0.1, 0.28, 0.125], [ball(0.007), '#a9afb8', 0.012, 0.13, 0.128], ...(K === 'clerk' ? [[box(0.06, 0.035, 0.008), '#d6dae2', -0.1, 0.27, 0.127]] : []));
      if (L.top !== 'dress' && !lose) o.push([loft([[0.41, 0.066, 0.066, -0.004], [0.45, 0.06, 0.061, 0]], 16), w]);
    } else {
      const vest = guard ? '#23272f' : swat ? '#14171c' : '#10204d';
      o.push([wide(1.075, 0.05, 0.36), vest], [box(0.05, 0.05, 0.012), '#e8c34a', 0.095, 0.29, 0.135], [box(0.09, 0.055, 0.022), shade(vest, 1.5), -0.095, 0.27, 0.138], [box(0.1, 0.075, 0.03), shade(vest, 1.35), 0.085, 0.14, 0.138], [box(0.1, 0.075, 0.03), shade(vest, 1.35), -0.085, 0.14, 0.138], [box(0.03, 0.07, 0.028), '#08090b', 0.135, 0.36, 0.09], [box(0.24, 0.055, 0.012), '#e6ecf8', 0, 0.27, -0.141], [box(0.012, 0.31, 0.01), shade(vest, 0.5), 0, 0.2, 0.143]);
      if (cop || guard) o.push([loft([[0.41, 0.068, 0.068, -0.004], [0.455, 0.062, 0.062, 0]], 16), shade(L.shirt, 1.25)], [box(0.035, 0.05, 0.014), '#0a0b10', 0, 0.4, 0.075, -0.4]);
      for (const s of [1, -1]) o.push([box(0.07, 0.012, 0.05), cop ? '#e8c34a' : '#3a3f49', s * 0.145, 0.405, -0.012, 0, -s * 0.42]);
    }
    return o;
  }));
  // --- Kopf mit Gesicht
  const head = new THREE.Group(); head.position.y = 0.6; chest.add(head);
  head.add(P('head', () => {
    const sk = [[-0.112, 0.024, 0.022, 0.048], [-0.1, 0.045, 0.048, 0.034], [-0.068, 0.064, 0.077, 0.017], [-0.02, 0.074, 0.091, 0.005], [0.03, 0.078, 0.097, 0], [0.08, 0.077, 0.096, -0.004], [0.12, 0.058, 0.076, -0.008], [0.142, 0.03, 0.04, -0.01], [0.148, 0.002, 0.002, -0.01]], red = '#a8584a';
    const o = [[loft(sk, 24), L.skin], [loft([[0.046, 0.0065, 0.006, 0.09], [0.022, 0.0068, 0.0105, 0.0955], [0.0, 0.009, 0.0145, 0.0985], [-0.014, 0.0118, 0.0165, 0.0985], [-0.022, 0.0115, 0.0135, 0.0965], [-0.028, 0.005, 0.006, 0.091]], 14), L.skin],
      [cap(0.0036, 0.021).rotateZ(Math.PI / 2).scale(1, 1, 0.9), mund, 0, -0.0525, 0.0945], [cap(0.0048, 0.015).rotateZ(Math.PI / 2).scale(1, 1, 0.9), mund, 0, -0.0612, 0.0925], [box(0.03, 0.0016, 0.006), mund2, 0, -0.0567, 0.0958]];
    for (const s of [1, -1]) o.push([ball(0.0048, 1, 0.9, 1.2), L.skin, s * 0.0105, -0.0195, 0.0965], [ball(0.0018), mund2, s * 0.0058, -0.0252, 0.1035],
      [ball(0.0135, 1.12, 0.72, 0.7), '#f6f4ef', s * 0.031, 0.021, 0.0835], [ball(0.0072, 1, 1, 0.5), iris, s * 0.0303, 0.0212, 0.0912], [ball(0.0036, 1, 1, 0.5), '#08080a', s * 0.0302, 0.0212, 0.0939], [ball(0.0014), '#fffffe', s * 0.0302 + 0.0022, 0.0238, 0.0953],
      [cap(0.0032, 0.021).rotateZ(Math.PI / 2 + s * 0.13).scale(1, 1, 1.3), L.hair, s * 0.0325, 0.0435, 0.0885], [cap(0.0026, 0.0215).rotateZ(Math.PI / 2 - s * 0.05), haut3, s * 0.031, 0.0325, 0.0905], [cap(0.0016, 0.018).rotateZ(Math.PI / 2 + s * 0.05), haut3, s * 0.031, 0.0112, 0.0895],
      [ball(0.022, 0.42, 1.15, 0.8), shade(L.skin, 0.94), s * 0.079, 0.008, -0.008], [ball(0.011, 0.5, 1.2, 0.8), haut3, s * 0.0845, 0.01, -0.004]);
    if (swat) o.push([loft([[-0.06, 0.09, 0.1, -0.012], [0.0, 0.106, 0.118, -0.012], [0.06, 0.112, 0.128, -0.01], [0.12, 0.096, 0.112, -0.012], [0.16, 0.05, 0.06, -0.014], [0.17, 0.003, 0.003, -0.014]], 22), '#15181e'], [loft([[-0.02, 0.088, 0.108, 0.012], [0.05, 0.09, 0.112, 0.01]], 20), '#2f6d8a'], [loft([[-0.115, 0.05, 0.056, 0.036], [-0.05, 0.08, 0.094, 0.012]], 18), '#0d0f13']);
    else {
      // Haare: eigene Kappe mit Seitenteil, Pony und Nacken
      const hr = [[-0.035, 0.074, 0.06, -0.04], [0.0, 0.083, 0.078, -0.03], [0.05, 0.088, 0.094, -0.017], [0.095, 0.086, 0.103, -0.006], [0.135, 0.066, 0.084, -0.006], [0.16, 0.034, 0.045, -0.008], [0.167, 0.002, 0.002, -0.008]];
      o.push([loft(hr, 24, 0.022), L.hair]);
      if (L.style === 'long') o.push([loft([[-0.27, 0.03, 0.016, -0.075], [-0.22, 0.082, 0.032, -0.074], [-0.12, 0.094, 0.05, -0.062], [-0.03, 0.093, 0.074, -0.042], [0.06, 0.092, 0.092, -0.022], [0.12, 0.076, 0.09, -0.012]], 24, 0.03), L.hair], ...[1, -1].map((s) => [loft([[-0.2, 0.012, 0.02, 0], [-0.1, 0.018, 0.034, 0], [0.02, 0.016, 0.036, 0.004], [0.07, 0.01, 0.02, 0.01]], 10), L.hair, s * 0.083, 0, 0.012]));
      if (L.style === 'bun') o.push([ball(0.05, 1, 0.95, 0.9), L.hair, 0, 0.1, -0.12], [new THREE.TorusGeometry(0.026, 0.008, 6, 14), shade(L.hair, 0.6), 0, 0.092, -0.09]);
      if (L.style === 'beard') o.push([loft([[-0.118, 0.026, 0.024, 0.05], [-0.1, 0.05, 0.052, 0.036], [-0.07, 0.0675, 0.0805, 0.0185], [-0.045, 0.071, 0.06, 0.004]], 18, 0.02), L.hair]);
      if (L.glasses) for (const s of [1, -1]) o.push([new THREE.TorusGeometry(0.021, 0.0025, 6, 18), '#15171b', s * 0.031, 0.02, 0.1], [box(0.003, 0.004, 0.09), '#15171b', s * 0.077, 0.024, 0.05]);
      if (L.hut === 'muetze') o.push([loft([[0.05, 0.094, 0.108, -0.012], [0.085, 0.096, 0.111, -0.01], [0.09, 0.09, 0.105, -0.01], [0.135, 0.08, 0.095, -0.012], [0.175, 0.045, 0.055, -0.014], [0.185, 0.004, 0.004, -0.014]], 24, 0.012), L.hutf], [ball(0.026), shade(L.hutf, 1.4), 0, 0.2, -0.014]);
      if (L.hut === 'cap') o.push([loft([[0.062, 0.093, 0.108, -0.008], [0.1, 0.094, 0.109, -0.008], [0.145, 0.074, 0.088, -0.01], [0.17, 0.035, 0.042, -0.01], [0.176, 0.003, 0.003, -0.01]], 24), L.hutf], [new THREE.CylinderGeometry(0.086, 0.092, 0.007, 22, 1, false, -Math.PI / 2, Math.PI).scale(0.95, 1, 0.95), shade(L.hutf, 0.7), 0, 0.066, 0.076, 0.16], [ball(0.007), shade(L.hutf, 0.7), 0, 0.178, -0.01]);
      if (L.hut === 'phones') o.push([new THREE.TorusGeometry(0.098, 0.008, 8, 26, Math.PI), '#1a1c22', 0, 0.075, -0.012], ...[1, -1].map((q) => [new THREE.CylinderGeometry(0.031, 0.031, 0.024, 18).rotateZ(Math.PI / 2), L.hutf, q * 0.094, 0.012, -0.008]), ...[1, -1].map((q) => [box(0.01, 0.07, 0.016), '#1a1c22', q * 0.097, 0.045, -0.01]));
      if (L.sonne) o.push(...[1, -1].map((q) => [loft([[0.002, 0.018, 0.004, 0.103], [0.012, 0.025, 0.005, 0.102], [0.034, 0.026, 0.005, 0.1]], 14), '#08080a', q * 0.031, 0, 0.002]), [box(0.02, 0.004, 0.005), '#15171b', 0, 0.031, 0.106], ...[1, -1].map((q) => [box(0.003, 0.006, 0.1), '#15171b', q * 0.081, 0.028, 0.05]));
      if ((thief || L.style === 'short') && !['cap', 'muetze'].includes(L.hut)) for (let k = 0; k < 9; k++) o.push([loft([[0, 0.013, 0.013], [0.03, 0.012, 0.011, 0.01], [0.055, 0.002, 0.002, 0.02]], 7), shade(L.hair, 0.9 + (k % 3) * 0.18), -0.056 + k * 0.014, 0.108 + Math.sin(k * 1.7) * 0.01, 0.055 + (k % 2) * 0.014, 0.75 + (k % 3) * 0.2, (k - 4) * -0.12]);
      if (cop || guard) { const c = guard ? '#1d2027' : '#0c1a45'; o.push([loft([[0.075, 0.093, 0.106, -0.004], [0.115, 0.095, 0.108, -0.004]], 24), '#0a0b0e'], [loft([[0.112, 0.096, 0.109, -0.004], [0.142, 0.13, 0.142, 0.002], [0.166, 0.122, 0.134, 0.004], [0.176, 0.06, 0.07, 0], [0.177, 0.002, 0.002, 0]], 24), c], [new THREE.CylinderGeometry(0.1, 0.108, 0.008, 22, 1, false, -Math.PI / 2, Math.PI).scale(0.95, 1, 0.62), '#08090c', 0, 0.082, 0.082, 0.22], [new THREE.OctahedronGeometry(0.02).scale(1, 1.2, 0.4), '#e8c34a', 0, 0.135, 0.135]); }
    }
    return o;
  }));
  // Lider: nur beim Blinzeln sichtbar
  const lids = P('lids', () => [1, -1].map((s) => [ball(0.0148, 1.15, 0.82, 0.72), skin2[1], s * 0.031, 0.022, 0.0845])); lids.visible = false; lids.castShadow = false; head.add(lids);
  if (L.top === 'dress') hip.add(P('skirt', () => [[loft([[-0.5, 0.2, 0.18], [-0.4, 0.21, 0.185], [-0.2, 0.19, 0.16], [-0.02, 0.172, 0.13], [0.13, 0.15, 0.112]], 22, 0.03), L.shirt]]));
  if (L.tall) root.scale.setScalar(L.tall);
  // --- Hände mit Fingern
  const glove = thief || swat, hc = glove ? '#17191e' : L.skin;
  const hand = (s) => { const o = [[loft([[0.01, 0.024, 0.027], [-0.02, 0.022, 0.036], [-0.06, 0.018, 0.043], [-0.085, 0.013, 0.038]], 12), hc]]; for (let k = 0; k < 4; k++) { const z = 0.029 - k * 0.0195, l = [0.032, 0.038, 0.035, 0.026][k]; o.push([cap(0.0088, l * 0.6), hc, -s * 0.002, -0.095, z, 0, -s * 0.16], [cap(0.008, l * 0.6), hc, -s * 0.011, -0.095 - l, z, 0, -s * 0.5]); } o.push([cap(0.0098, 0.028), hc, -s * 0.004, -0.048, 0.048, -0.55, 0]); if (glove) o.push([loft([[0.018, 0.031, 0.034], [-0.008, 0.029, 0.034]], 12), '#2b2e36']); return o; };
  // --- Arme und Beine mit Gelenken
  const limb = (parent, name, x, y, up, y2, low) => { const a = new THREE.Group(); a.position.set(x, y, 0); a.rotation.order = 'ZXY'; a.add(P(name + 'a', up)); const b = new THREE.Group(); b.position.y = y2; b.rotation.order = 'ZXY'; b.add(P(name + 'b', low)); a.add(b); parent.add(a); return { a, b }; };
  const kurz = lose && (!L.form || L.form === 'shirt'), aermel = lose && L.form === 'jacke' ? L.trim : L.shirt, bein = lose && L.kurz ? L.skin : L.pants;
  const arm = (s) => {
    const j = limb(chest, 'arm' + s, s * 0.187, 0.365, () => [[loft([[0.049, 0.001, 0.001], [0.046, 0.018, 0.022], [0.032, 0.041, 0.046], [0.004, 0.0545, 0.0585], [-0.04, 0.0565, 0.06], [-0.12, 0.0515, 0.0555], [-0.22, 0.045, 0.049], [-0.29, 0.044, 0.046]], 14, kurz ? 0 : 0.03), kurz ? L.skin : aermel], ...(kurz ? [[loft([[0.051, 0.001, 0.001], [0.048, 0.02, 0.024], [0.032, 0.044, 0.049], [0.004, 0.0575, 0.0615], [-0.04, 0.061, 0.065], [-0.12, 0.06, 0.064], [-0.135, 0.057, 0.061]], 14, 0.03), aermel]] : []), ...(civ ? [] : thief ? [[loft([[-0.1, 0.055, 0.059], [-0.13, 0.0535, 0.0575]], 14), L.trim]] : [[loft([[-0.05, 0.061, 0.063], [-0.11, 0.055, 0.059]], 14), cop ? '#0c1d4a' : '#2a2e37'], [box(0.01, 0.045, 0.04), '#e8c34a', s * 0.06, -0.08, 0]])], -0.27,
      () => [[loft([[0.03, 0.043, 0.045], [-0.03, 0.045, 0.047], [-0.12, 0.038, 0.041], [-0.22, 0.031, 0.034], [-0.245, 0.03, 0.033]], 14, 0.03), L.top === 'dress' || kurz ? L.skin : aermel], ...(kurz && art % 2 ? [[loft([[-0.215, 0.034, 0.037], [-0.235, 0.0335, 0.0365]], 12), '#15171b'], [new THREE.CylinderGeometry(0.016, 0.016, 0.008, 14).rotateZ(Math.PI / 2), '#c9ced6', s * 0.036, -0.225, 0]] : []), ...(lose && !kurz ? [[loft([[-0.222, 0.034, 0.037], [-0.25, 0.031, 0.034]], 12), shade(aermel, 0.78)]] : []), ...(suit ? [[loft([[-0.235, 0.0325, 0.0355], [-0.252, 0.032, 0.035]], 12), '#f3f1ec']] : []), ...(cop || guard ? [[loft([[-0.2, 0.0335, 0.0365], [-0.215, 0.0335, 0.0365]], 12), '#0a0b0e']] : [])]);
    const h = new THREE.Group(); h.position.y = -0.25; h.add(P('hand' + s, () => hand(s))); j.b.add(h); j.hand = h; return j;
  };
  const leg = (s) => {
    const j = limb(hip, 'leg' + s, s * 0.09, -0.03, () => [[loft([[0.06, 0.05, 0.06], [0.0, 0.083, 0.094], [-0.1, 0.082, 0.09], [-0.25, 0.066, 0.072], [-0.38, 0.056, 0.06], [-0.45, 0.054, 0.058]], 16, 0.02), L.pants], ...(swat ? [[box(0.03, 0.13, 0.1), '#0d0f13', s * 0.085, -0.2, 0]] : [])], -0.43,
      () => [[loft([[0.03, 0.053, 0.056], [-0.02, 0.055, 0.058, -0.002], [-0.12, 0.054, 0.063, -0.012], [-0.26, 0.043, 0.048, -0.004], [-0.37, bein === L.pants ? 0.044 : 0.034, bein === L.pants ? 0.05 : 0.038], [-0.4, bein === L.pants ? 0.047 : 0.034, bein === L.pants ? 0.055 : 0.038, 0.004]], 16, bein === L.pants ? 0.03 : 0), bein], ...(bein === L.pants ? [] : [[loft([[0.035, 0.062, 0.066], [-0.03, 0.066, 0.07], [-0.045, 0.064, 0.068]], 16, 0.02), L.pants], [loft([[-0.33, 0.038, 0.042], [-0.4, 0.038, 0.043]], 14), '#eceae4']]), ...(swat ? [[ball(0.058, 1, 1.2, 0.6), '#0d0f13', 0, 0.0, 0.032]] : [])]);
    const f = new THREE.Group(); f.position.y = -0.405; j.b.add(f); j.foot = f;
    f.add(P('foot' + s, () => [[loft([[0.0, 0.036, 0.036], [0.045, 0.044, 0.05], [0.09, 0.04, 0.045]].map(([y, w, d]) => [y - 0.045, w, d]), 12), L.shoes], [new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.047, 0.07, 0.125), L.shoes, 0, -0.055, 0.045], [loft([[-0.055, 0.05, 0.128, 0.045], [-0.03, 0.05, 0.129, 0.045]], 18), thief || lose ? '#f1f2f5' : '#08090b'], [loft([[-0.0552, 0.002, 0.004, 0.045], [-0.055, 0.05, 0.128, 0.045]], 18), '#0c0d10'], ...(thief || lose ? [0, 1, 2].map((k) => [box(0.04, 0.005, 0.008), '#ffffff', 0, 0.004 - k * 0.011, 0.085 + k * 0.02, 0.45]) : [])]));
    return j;
  };
  const J = { armL: arm(1), armR: arm(-1), legL: leg(1), legR: leg(-1), chest };
  if (echt) bein0 = menschBauen(echt, { root, hip, chest, head, J });

  // ------------------------------------------------------------ Bewegung: Zielhaltung pro Bild, alle Gelenke gleiten weich dorthin
  // Haltung: hy Hüfthöhe, hx Neigung, sp Rücken, sy Rücken drehen, hd Kopf, al/ar Arm [vor-, seit, Ellbogen, Ellbogen innen], ll/lr Bein [vor-, Knie, seit]
  const POSES = {
    down: (t) => ({ hy: 0.24, hx: 1.25, sp: 0.25, hd: -0.5, al: [-1.9, 0.5, -0.9], ar: [-1.5, -0.5, -1.2], ll: [-0.35, 0.9], lr: [0.1, 0.3] }),
    cuff: (t) => ({ hy: 0.9, hx: 0, sp: -0.06, hd: -0.05, al: [-2.5, 0.35, -0.7], ar: [-2.5, -0.35, -0.7], ll: [0.02, 0.05, 0.08], lr: [-0.02, 0.05, -0.08] }),
    work: (t) => ({ hy: 0.88, hx: 0.1, sp: 0.12, hd: 0.12, al: [-1.15 + Math.sin(t * 5) * 0.08, 0.05, -0.65 + Math.sin(t * 5) * 0.18, -0.25], ar: [-1.2 + Math.cos(t * 5) * 0.08, -0.05, -0.6 + Math.cos(t * 5) * 0.18, 0.25], ll: [-0.12, 0.2], lr: [0.08, 0.12] }),
    grab: (t) => ({ hy: 0.66, hx: 0.55, sp: 0.35, hd: -0.1, al: [-1.25, 0.05, -0.35], ar: [-1.25, -0.05, -0.35], ll: [-1.05, 1.4], lr: [-0.55, 1.3] }),
    ride: () => ({ hy: 0.92, hx: 0, sp: 0.05, hd: -0.1, al: [-1.15, 0.12, -0.35], ar: [-1.15, -0.12, -0.35] }),
    decke: () => ({ hy: 0.12, hx: -0.28, sp: 0.06, hd: 0.12, al: [0.75, 0.22, -0.05], ar: [0.75, -0.22, -0.05], ll: [-1.3, 0.02, 0.1], lr: [-1.75, 1.0, -0.06] }),
    knie: () => ({ hy: 0.12, hx: 0, sp: 0.2, hd: -0.1, al: [-1.15, -0.05, -0.35, -0.3], ar: [-1.15, 0.05, -0.35, 0.3], ll: [-2.25, 1.85, 0.05], lr: [-2.25, 1.85, -0.05] }),
    sit: () => ({ hy: 0.5, hx: -0.12, sp: 0.1, hd: 0, al: [-1.0, 0.08, -0.5], ar: [-1.0, -0.08, -0.5], ll: [-1.35, 1.1, 0.06], lr: [-1.35, 1.1, -0.06] }),
    talk: (t) => ({ hy: 0.91, hx: 0, sp: 0.03 + Math.sin(t * 1.7) * 0.03, sy: Math.sin(t * 1.1) * 0.12, hd: Math.sin(t * 3.1) * 0.08, al: [-0.75 + Math.sin(t * 3.3) * 0.35, 0.25 + Math.sin(t * 2.1) * 0.12, -1.25 + Math.sin(t * 4.1) * 0.35], ar: [-0.5 + Math.sin(t * 2.6 + 1) * 0.3, -0.2, -1.35 + Math.cos(t * 3.7) * 0.4], ll: [0.03, 0.06], lr: [-0.05, 0.08] }),
    jump: (t, v) => ({ hy: 0.95, hx: 0.12, sp: 0.1, hd: -0.12, al: [-1.5, 0.45, -0.7], ar: [0.75, -0.4, -0.8], ll: [-1.05, 0.95], lr: [0.35, 0.75] }),
    land: () => ({ hy: 0.62, hx: 0.4, sp: 0.25, hd: -0.3, al: [-0.5, 0.6, -0.5], ar: [-0.4, -0.6, -0.5], ll: [-1.1, 1.7], lr: [-1.0, 1.6] }),
    tackle: () => ({ hy: 0.55, hx: 1.05, sp: 0.1, hd: -0.7, al: [-2.0, 0.15, -0.5], ar: [-2.0, -0.15, -0.5], ll: [0.5, 0.5], lr: [-0.7, 0.9] }),
    fly: () => ({ hy: 0.6, hx: 1.1, sp: -0.2, hd: -0.5, al: [-2.4, 0.4, -0.4], ar: [-2.1, -0.5, -0.5], ll: [0.35, 0.7], lr: [0.1, 1.1] }),
    limp: (t) => ({ hy: 0.92, hx: 0, sp: -0.12, hd: -0.15, hr: 0.35, al: [-0.5, 1.15, -0.35], ar: [-0.2, -1.0, -0.6], ll: [-0.25, 0.45, 0.2], lr: [0.12, 0.2, -0.24] }),
    flail: (t) => ({ hy: 0.92, hx: 0.1, sp: -0.25, hd: -0.3, al: [-1.6 + Math.sin(t * 17) * 0.9, 0.9, -0.5], ar: [-1.4 + Math.cos(t * 15) * 0.9, -0.9, -0.5], ll: [-0.5 + Math.sin(t * 14) * 0.5, 0.9, 0.2], lr: [0.2 + Math.cos(t * 13) * 0.5, 0.7, -0.2] }),
    prone: () => ({ hy: 0.135, hx: 1.53, sp: 0.02, hd: -0.12, hr: 0.9, al: [-2.6, 0.5, -0.8], ar: [-2.6, -0.5, -0.8], ll: [0.02, 0.06, 0.1], lr: [0.02, 0.1, -0.1] }),
    proneCuffed: () => ({ hy: 0.135, hx: 1.53, sp: 0.02, hd: -0.12, hr: 0.9, al: [0.55, -0.05, -0.55, -1.0], ar: [0.55, 0.05, -0.55, 1.0], ll: [0.02, 0.1, 0.06], lr: [0.02, 0.06, -0.06] }),
    kneel: () => ({ hy: 0.5, hx: 0.05, sp: 0.15, hd: 0.3, al: [0.5, -0.05, -0.55, -1.0], ar: [0.5, 0.05, -0.55, 1.0], ll: [-0.05, 1.62], lr: [-0.05, 1.62] }),
    kneelOn: (t) => ({ hy: 0.5, hx: 0.5, sp: 0.35, hd: 0.15, al: [-0.95 + Math.sin(t * 6) * 0.06, -0.12, -0.35, -0.2], ar: [-0.95 + Math.cos(t * 6) * 0.06, 0.12, -0.35, 0.2], ll: [-1.45, 1.55], lr: [-0.1, 1.65] }),
    escort: () => ({ hy: 0.9, sp: 0.1, hd: 0, al: [-0.85, -0.12, -0.55], ar: [-0.75, 0.12, -0.6] }),
    point: () => ({ hy: 0.91, hx: 0, sp: 0, sy: -0.15, hd: 0, al: [0.05, 0.12, -0.2], ar: [-1.5, -0.05, -0.05], ll: [-0.05, 0.05], lr: [0.08, 0.08] }),
    lookup: () => ({ hy: 0.92, hx: 0, sp: -0.12, hd: -0.45, al: [0, 0.12, -0.2], ar: [-2.2, -0.2, -1.2] }),
    torch: (t) => ({ ar: [-1.05 + Math.sin(t * 0.9) * 0.05, -0.06, -0.35] }),
    steer: (t) => ({ hy: 0.5, hx: -0.12, sp: 0.1, al: [-1.15, 0.05, -0.4], ar: [-1.15, -0.05, -0.4], ll: [-1.35, 1.1], lr: [-1.35, 1.1] }),
    play: (t) => ({ hy: 0.5, hx: 0.06, sp: 0.16 + Math.sin(t * 0.6) * 0.04, sy: Math.sin(t * 0.37) * 0.12, hd: 0.16 + Math.sin(t * 0.8) * 0.06, al: [-0.78, 0.12, -1.05, -0.3], ar: [-0.8 - Math.max(0, Math.sin(t * 0.9)) ** 6 * 0.5, -0.12, -1.0 + Math.max(0, Math.sin(t * 0.9)) ** 6 * 0.6, 0.3], ll: [-1.5, 1.45, 0.08], lr: [-1.5, 1.45, -0.08] }),
    slot: (t) => { const p = Math.max(0, Math.sin(t * 1.15)) ** 8; return { hy: 0.56, hx: 0.05, sp: 0.1, hd: 0.02 + p * 0.1, al: [-0.35, 0.1, -0.9, -0.3], ar: [-1.0 - p * 0.35, -0.06, -0.8 + p * 0.5, 0.1], ll: [-1.4, 1.35, 0.08], lr: [-1.4, 1.35, -0.08] }; },
    deal: (t) => ({ hy: 0.91, hx: 0.05, sp: 0.16, sy: Math.sin(t * 1.3) * 0.28, hd: 0.2, al: [-0.75, 0.12, -1.0, -0.3], ar: [-0.95 + Math.sin(t * 2.6) * 0.22, -0.1 - Math.sin(t * 1.3) * 0.25, -0.65 - Math.cos(t * 2.6) * 0.3, 0.15], ll: [0, 0.05, 0.06], lr: [0, 0.05, -0.06] }),
    drink: (t) => { const p = Math.max(0, Math.min(1, Math.sin(t * 0.5) * 3 - 1.4)); return { hy: 0.915, sp: 0.02 - p * 0.08, hd: -p * 0.2, sy: Math.sin(t * 0.4) * 0.1, al: [0, 0.12, -0.25], ar: [-0.55 - p * 0.55, -0.1, -1.45 - p * 0.55, 0.35], ll: [0.04, 0.04, 0.05], lr: [-0.1, 0.16, -0.05] }; },
    type: (t) => ({ hy: 0.9, hx: 0.03, sp: 0.12, hd: 0.2 + Math.sin(t * 0.5) * 0.08, al: [-0.72 + Math.sin(t * 9) * 0.03, 0.02, -0.95 + Math.sin(t * 11) * 0.05, -0.12], ar: [-0.72 + Math.cos(t * 10) * 0.03, -0.02, -0.95 + Math.cos(t * 8) * 0.05, 0.12], ll: [0, 0.05, 0.04], lr: [0, 0.05, -0.04] }),
    clap: (t) => ({ hy: 0.92 + Math.abs(Math.sin(t * 5)) * 0.02, sp: -0.04, hd: -0.05, al: [-0.95, 0.05 + Math.sin(t * 13) * 0.12, -0.95, -0.5], ar: [-0.95, -0.05 - Math.sin(t * 13) * 0.12, -0.95, 0.5], ll: [0, 0.04, 0.05], lr: [0, 0.04, -0.05] }),
    cower: (t) => ({ hy: 0.36, hx: 0.55, sp: 0.5 + Math.sin(t * 8) * 0.012, hd: 0.45, al: [-2.35, 0.3, -1.95, -0.3], ar: [-2.35, -0.3, -1.95, 0.3], ll: [-1.75, 2.2, 0.12], lr: [-1.6, 2.25, -0.12] }),
    panic: (t) => ({ hd: -0.05, al: [-2.45 + Math.sin(t * 13) * 0.2, 0.45, -0.7], ar: [-2.45 + Math.cos(t * 12) * 0.2, -0.45, -0.7] }),
    pickup: () => ({ hy: 0.52, hx: 0.75, sp: 0.4, hd: -0.35, al: [-1.25, 0.08, -0.15, -0.1], ar: [-1.25, -0.08, -0.15, 0.1], ll: [-1.5, 1.75, 0.1], lr: [-1.15, 1.7, -0.1] }),
    handy: (t) => ({ hy: 0.915, sp: 0.05, hd: 0.34 + Math.sin(t * 0.7) * 0.03, sy: 0.04, al: [0, 0.12, -0.2], ar: [-0.72, -0.02, -1.35, 0.3], ll: [0.02, 0.05, 0.05], lr: [-0.03, 0.08, -0.05] }),
    selfie: (t) => ({ hy: 0.915, sp: -0.03, hd: -0.05 + Math.sin(t * 0.9) * 0.03, sy: -0.12, al: [-0.5, 0.35, -2.1, -0.2], ar: [-1.42, -0.12, -0.1], ll: [0.02, 0.05, 0.05], lr: [-0.03, 0.12, -0.05] }),
    door: () => ({ hy: 0.9, hx: 0.05, sp: 0.06, sy: -0.2, hd: 0.1, al: [0.1, 0.12, -0.35], ar: [-1.05, -0.1, -0.35], ll: [0.05, 0.08, 0.03], lr: [-0.15, 0.2, -0.03] }),
    carIn: () => ({ hy: 0.62, hx: 0.42, sp: 0.35, hd: 0.1, al: [-1.2, 0.3, -0.4], ar: [-0.9, -0.2, -0.7], ll: [-1.45, 1.35, 0.12], lr: [-0.35, 0.7, -0.1] }),
    vault: () => ({ hy: 0.95, hx: 0.45, sp: 0.2, hd: -0.35, al: [-0.75, 0.18, -0.05], ar: [-0.95, -0.35, -0.3], ll: [-1.25, 1.2, 0.35], lr: [-0.9, 1.5, 0.3] }),
    kneelUp: (t) => ({ hy: 0.5, hx: 0, sp: 0.05 + Math.sin(t * 2) * 0.02, hd: 0.12, al: [-2.5, 0.75, -2.1, -0.4], ar: [-2.5, -0.75, -2.1, 0.4], ll: [-0.05, 1.6, 0.06], lr: [-0.05, 1.6, -0.06] }),
    kneelCuffed: () => ({ hy: 0.5, hx: 0.05, sp: 0.2, hd: 0.3, al: [0.55, -0.05, -0.55, -1.0], ar: [0.55, 0.05, -0.55, 1.0], ll: [-0.05, 1.6, 0.06], lr: [-0.05, 1.6, -0.06] }),
    handsUp: (t) => ({ hd: -0.05, al: [-2.7 + Math.sin(t * 5) * 0.04, 0.25, -0.25], ar: [-2.7 + Math.cos(t * 5) * 0.04, -0.25, -0.25], ll: [0.04, 0.05, 0.08], lr: [-0.04, 0.05, -0.08] }),
    hood: () => ({ hy: 0.86, hx: 0.75, sp: 0.18, hd: -0.1, al: [-1.3, 0.35, -0.15], ar: [-1.3, -0.35, -0.15], ll: [-0.55, 0.15, 0.28], lr: [-0.55, 0.15, -0.28] }),
    free: (t) => ({ hy: 0.62, hx: 0.5, sp: 0.35, hd: 0.15, al: [-1.1 + Math.sin(t * 9) * 0.1, -0.05, -0.6, -0.2], ar: [-1.1 + Math.cos(t * 9) * 0.1, 0.05, -0.6, 0.2], ll: [-1.2, 1.55, 0.05], lr: [-0.4, 1.4, -0.05] }),
    ski: (t) => ({ hy: 0.72, hx: 0.42, sp: 0.2 + Math.sin(t * 2.3) * 0.02, hd: -0.45, al: [-0.62, 0.32, -0.75], ar: [-0.62, -0.32, -0.75], ll: [-0.98, 1.12, 0.05], lr: [-0.98, 1.12, -0.05] }),
    skiTuck: () => ({ hy: 0.56, hx: 0.85, sp: 0.35, hd: -0.95, al: [-1.35, 0.05, -1.05, -0.3], ar: [-1.35, -0.05, -1.05, 0.3], ll: [-1.5, 1.6, 0.05], lr: [-1.5, 1.6, -0.05] }),
    skiAir: () => ({ hy: 0.8, hx: 0.3, sp: 0.1, hd: -0.3, al: [-0.7, 1.15, -0.35], ar: [-0.7, -1.15, -0.35], ll: [-0.85, 1.05, 0.05], lr: [-0.85, 1.05, -0.05] }),
    dance: (t) => ({ hy: 0.86 + Math.abs(Math.sin(t * 6.6)) * 0.06, hx: 0.05, sp: Math.sin(t * 3.3) * 0.08, sy: Math.sin(t * 3.3) * 0.4, hd: Math.sin(t * 6.6) * 0.1, al: [-1.5 + Math.sin(t * 6.6) * 0.8, 0.35, -1.3], ar: [-1.5 - Math.sin(t * 6.6) * 0.8, -0.35, -1.3], ll: [-0.25 - Math.max(0, Math.sin(t * 3.3)) * 0.4, 0.45 + Math.max(0, Math.sin(t * 3.3)) * 0.4, 0.09], lr: [-0.25 - Math.max(0, -Math.sin(t * 3.3)) * 0.4, 0.45 + Math.max(0, -Math.sin(t * 3.3)) * 0.4, -0.09] }),
    gitarre: (t) => ({ hy: 0.915, sp: 0.03 + Math.sin(t * 2.2) * 0.02, hd: 0.16 + Math.sin(t * 1.1) * 0.08, sy: Math.sin(t * 1.1) * 0.05, al: [-0.85, 0.42, -1.25, 0.1], ar: [-0.12, -0.32, -1.3 + Math.sin(t * 13) * 0.1, 0.75], ll: [0.02, 0.05, 0.07], lr: [-0.05, 0.12 + Math.max(0, Math.sin(t * 6.5)) * 0.05, -0.07] }),
    jongleur: (t) => ({ hy: 0.91, sp: -0.04, hd: -0.28, al: [-0.25, 0.1, -1.35 + Math.sin(t * 5.97) * 0.24, 0], ar: [-0.25, -0.1, -1.35 - Math.sin(t * 5.97) * 0.24, 0], ll: [0.02, 0.06, 0.08], lr: [-0.02, 0.06, -0.08] }),
    schaufeln: (t) => { const k = Math.sin(t * 2.1), h = Math.max(0, k); return { hy: 0.82 + h * 0.06, hx: 0.38 - h * 0.25, sp: 0.2, sy: k * 0.35, hd: 0.15, al: [-0.95 + h * 0.2, 0.12, -0.5, -0.25], ar: [-0.6 + h * 0.2, -0.1, -0.85, 0.3], ll: [-0.6, 0.55, 0.12], lr: [-0.1, 0.4, -0.12] }; },
    cheer: (t) => ({ hy: 0.9 + Math.abs(Math.sin(t * 7)) * 0.1, hx: 0, sp: -0.1, hd: -0.2, al: [-2.7, 0.3, -0.3], ar: [-2.7, -0.3, -0.3 + Math.sin(t * 9) * 0.2] }),
  };
  let ph = Math.random() * 6, amp = 0, cr = 0, T0 = Math.random() * 20, v0 = 0, lean = 0, gz = 0, bl = Math.random() * 4;
  const cur = { hy: 0.92, hx: 0, hr: 0, sp: 0, sy: 0, hd: 0, al: [0, 0.1, -0.15, 0], ar: [0, -0.1, -0.15, 0], ll: [0, 0.05, 0], lr: [0, 0.05, 0] };
  // speed in m/s; pose: Name aus POSES, 'crouch' = geduckt laufen, 'cuffed' = abgeführt (Hände hinten)
  const animate = (dt, speed, pose = null) => {
    T0 += dt; const t = T0, run = Math.min(1, speed / 7), voll = Math.max(0, Math.min(1, (speed - 7.6) / 1.6)), duck = pose === 'crouch', cuffed = pose === 'cuffed';
    ph += dt * (speed > 0.2 ? (duck ? 4.4 : 5.0) + run * 6.6 + voll * 1.6 : 0);
    amp += ((speed > 0.2 ? (duck ? 0.36 : 0.4) + run * 0.66 : 0) - amp) * Math.min(1, dt * 10);
    cr += ((duck ? 1 : 0) - cr) * Math.min(1, dt * 11);
    const s = Math.sin(ph), c = Math.cos(ph), idle = amp < 0.05 ? 1 : 0, br = Math.sin(t * 1.7) * 0.012;
    // Laufen: Hacke hoch hinten, Knie hoch vorn, Hüfte federt, Schultern drehen gegen die Hüfte
    const lift = (q, r) => Math.max(0, q) * amp * (1.25 + run * 0.6) + 0.06 + r;
    const g = {
      hy: 0.92 - 0.012 * idle * (1 + Math.sin(t * 1.7)) + Math.abs(c) * amp * 0.075 - amp * 0.045, hx: run * 0.2 + voll * 0.17, hr: 0, sp: br + run * 0.08, sy: s * amp * 0.24, hd: -run * 0.2 - voll * 0.13 + idle * Math.sin(t * 0.43) * 0.05,
      al: [s * amp * 1.0, 0.09 + run * 0.1, -0.18 - run * 1.35 - Math.max(0, -s) * amp * 0.3, 0], ar: [-s * amp * 1.0, -0.09 - run * 0.1, -0.18 - run * 1.35 - Math.max(0, s) * amp * 0.3, 0],
      ll: [-s * amp * (1 + run * 0.15) - run * 0.12, lift(c, 0), 0.02], lr: [s * amp * (1 + run * 0.15) - run * 0.12, lift(-c, 0), -0.02],
    };
    if (cr > 0.01) { const m = (a, b) => a + (b - a) * cr; g.hy = m(g.hy, 0.6 + Math.abs(c) * amp * 0.03); g.hx = m(g.hx, 0.42); g.sp = m(g.sp, 0.3); g.hd = m(g.hd, -0.55); g.ll[0] = m(g.ll[0], -1.12 - s * amp * 0.8); g.lr[0] = m(g.lr[0], -1.12 + s * amp * 0.8); g.ll[1] = m(g.ll[1], 1.75 + Math.max(0, c) * amp * 0.5); g.lr[1] = m(g.lr[1], 1.75 + Math.max(0, -c) * amp * 0.5); g.al[0] = m(g.al[0], -0.55 + s * amp * 0.4); g.ar[0] = m(g.ar[0], -0.55 - s * amp * 0.4); g.al[2] = m(g.al[2], -1.1); g.ar[2] = m(g.ar[2], -1.1); }
    if (cuffed) { g.al = [0.55, -0.05, -0.55, -1.0]; g.ar = [0.55, 0.05, -0.55, 1.0]; g.sp = 0.18; g.hd = 0.28; }
    // Anlaufen: nach vorn lehnen, Abbremsen: nach hinten
    if (dt) { lean += (Math.max(-0.2, Math.min(0.22, (speed - v0) / dt * 0.018)) - lean) * Math.min(1, dt * 7); v0 = speed; } g.hx += lean; g.hd -= lean * 0.7;
    const Q = POSES[pose]?.(t, speed); if (Q) Object.assign(g, Q); if (Q && Q.hd == null) g.hd = 0;
    const k = dt ? 1 - Math.exp(-dt * (Q ? (pose === 'fly' || pose === 'tackle' ? 16 : 10) : 22)) : 1;
    for (const n of ['hy', 'hx', 'hr', 'sp', 'sy', 'hd']) cur[n] += ((g[n] || 0) - cur[n]) * k;
    for (const n of ['al', 'ar', 'll', 'lr']) for (let i = 0; i < cur[n].length; i++) cur[n][i] += ((g[n][i] || 0) - cur[n][i]) * k;
    hip.position.y = cur.hy * bein0; hip.rotation.x = cur.hx; hip.rotation.y = -cur.sy * 0.35; chest.rotation.x = cur.sp; chest.rotation.y = cur.sy; head.rotation.x = cur.hd; gz += ((out.gaze || 0) - gz) * Math.min(1, dt * 5); head.rotation.y = Math.max(-1.25, Math.min(1.25, -cur.sy * 0.65 + cur.hr + gz)); bl -= dt; lids.visible = bl < 0.12; if (bl < 0) bl = 1.6 + Math.random() * 4; root.rotation.x = 0;
    for (const [j, v] of [[J.armL, cur.al], [J.armR, cur.ar]]) { j.a.rotation.set(v[0], 0, v[1]); j.b.rotation.set(v[2], 0, v[3]); }
    for (const [j, v] of [[J.legL, cur.ll], [J.legR, cur.lr]]) { j.a.rotation.set(v[0], 0, v[2] || 0); j.b.rotation.x = v[1]; j.foot.rotation.x = Math.max(-0.5, Math.min(0.75, -(v[0] + v[1]) * (cur.hx > 1 ? 0 : 0.75) - Math.min(0.9, cur.hx) * 0.75 + (cur.hx > 1 ? 0.7 : 0))); }
  };
  const out = { mensch: echt ? root.children.find((o) => o.isSkinnedMesh) : null, root, hip, head, chest, animate, joints: J, gaze: 0 };
  animate(0, 0);
  return out;
}

// Verschiedene Leute: gleiche Nummer = gleicher Mensch
const pick = (a, n) => a[((n % a.length) + a.length) % a.length];
// Ganze Figur in ihrer jetzigen Haltung als ein einziges Teil (für die Ferne: 1 statt 15 Zeichen-Aufrufe)
export function stillFigure(fig) {
  if (fig.mensch) { const m = menschStill(fig.mensch); m.scale.copy(fig.root.scale); return m; }
  const r = fig.root, inv = new THREE.Matrix4(), L = []; r.updateMatrixWorld(true); inv.copy(r.matrixWorld).invert();
  r.traverse((o) => { if (!o.isMesh || !o.visible) return; const g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'aFo'].includes(k)) g.deleteAttribute(k); L.push(g.index ? g.toNonIndexed() : g); });
  const m = new THREE.Mesh(mergeGeometries(L), mat()); m.scale.copy(r.scale); L.forEach((g) => g.dispose()); return m;
}
export function person(n, kind = 'guest', seated = false) {
  const skin = pick(['#e3b18e', '#c98f68', '#8d5a3b', '#f0c6a6', '#6b4029', '#d9a27c', '#b87a50'], n * 5 + 1), hair = pick(['#2b1c14', '#0f0c0b', '#8a5a2c', '#c9a062', '#5a2a18', '#9a9a9c'], n * 7 + 2), style = pick(['short', 'long', 'bun', 'slick', 'beard', 'long', 'short'], n * 3 + 1), tall = 0.94 + ((n * 37) % 13) / 100;
  const L = { nr: n, kind, skin, hair, style, tall, glasses: n % 4 === 1, shoes: '#15120f' };
  if (kind === 'croupier') return { ...L, top: 'vest', shirt: '#f1efe9', trim: '#16181f', pants: '#14161b', tall: 1 };
  if (kind === 'clerk') return { ...L, top: 'suit', shirt: pick(['#24385c', '#3b3f4a', '#4a2c3c'], n), trim: pick(['#c22a4a', '#2f6db0', '#d8b25a'], n + 1), pants: '#20242e', tall: 1 };
  if (kind === 'guard') return { ...L, shirt: '#8fa0b8', pants: '#1a1d24', style: undefined, glasses: false };
  if (kind === 'draussen') {
    const form = pick(['shirt', 'hoodie', 'jacke', 'hemd', 'shirt', 'jacke', 'hoodie'], n * 3 + 2), frau = style === 'long' || style === 'bun', hut = pick([null, 'cap', null, 'phones', 'muetze', null, null, 'cap', null], n * 5 + 3);
    if (frau && n % 5 === 0) return { ...L, kind: 'guest', top: 'dress', shirt: pick(['#c9584a', '#3d7f9c', '#d9a53a', '#5c7f4a', '#8a5a9a'], n * 3), pants: skin, shoes: '#f1f2f5' };
    return { ...L, kind: 'guest', top: 'alltag', form, shirt: pick(['#e9e6df', '#2f4a6b', '#b5473c', '#5e7a52', '#d6a23e', '#23262d', '#8aa4b8', '#7a4a66', '#c9c3b4'], n * 5 + 2), trim: pick(['#3d4b5c', '#7a5236', '#2c3a2f', '#8a2f2f', '#c2a878', '#1f2329'], n * 7 + 1), pants: pick(['#3a4f70', '#23262e', '#5a6f8c', '#6b5f4c', '#2b3548', '#8a8578'], n * 3 + 4), shoes: pick(['#f1f2f5', '#23262e', '#b5473c', '#7a5236', '#e9e6df'], n + 1), kurz: form === 'shirt' && n % 3 === 0,
      hut, hutf: pick(['#b5473c', '#23262d', '#2f5a8a', '#d6a23e', '#e9e6df'], n * 3 + 1), sonne: n % 5 === 2, glasses: n % 7 === 3, ruck: n % 3 === 1 ? pick(['#2f4a6b', '#4a4f45', '#8a3a30', '#23262d'], n) : null, schal: form === 'jacke' && n % 4 === 2 ? pick(['#b5473c', '#d6a23e', '#5e7a52'], n) : null };
  }
  if (!seated && (style === 'long' || style === 'bun')) return { ...L, top: 'dress', shirt: pick(['#a3142f', '#123f63', '#1c5a43', '#5b2a78', '#c08a2a', '#1a1a20'], n * 3), pants: skin, shoes: '#1a1014' };
  return { ...L, top: 'suit', shirt: pick(['#1d2230', '#4b2330', '#2f4a43', '#6b5a43', '#5a6172', '#e4dfd3'], n * 5), trim: pick(['#c22a4a', '#d8b25a', '#2f6db0', '#5b2a78'], n), pants: pick(['#1a1d26', '#2b2a30', '#3a3227'], n) };
}

// Geldtasche (hängt am Rücken)
export function buildBag() {
  return part([[cap(0.14, 0.3).rotateZ(Math.PI / 2).scale(1, 1, 0.8), '#2f3b2a', 0, 0, 0], [box(0.03, 0.29, 0.25), '#1b2218', 0.12, 0, 0], [box(0.03, 0.29, 0.25), '#1b2218', -0.12, 0, 0], [box(0.12, 0.06, 0.01), '#8fce5a', 0, 0.02, 0.115]], undefined, (c) => ({ '#2f3b2a': 'wolle', '#1b2218': 'leder' }[c] || null));
}

// ------------------------------------------------------------ Hubschrauber
export function buildHelicopter({ body = '#1a2340', stripe = '#dfe6f5', text = '', light = false } = {}) {
  const group = new THREE.Group(); group.name = 'Helicopter';
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.45 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#0c1822', roughness: 0.04, transparent: true, opacity: 0.72, clearcoat: 1 });
  const dark = '#14161b';
  // Rumpf: Querschnitte (z, Breite, Höhe, Mitte-y)
  const S = [[2.75, 0.05, 0.05, 1.05], [2.6, 0.42, 0.34, 1.08], [2.1, 0.78, 0.68, 1.2], [1.3, 0.98, 0.95, 1.38], [0.3, 1.02, 1.03, 1.46], [-0.8, 0.98, 0.98, 1.5], [-1.7, 0.72, 0.7, 1.62], [-2.5, 0.34, 0.36, 1.78], [-4.4, 0.2, 0.22, 1.9], [-6.0, 0.13, 0.15, 1.98], [-6.15, 0.02, 0.02, 1.98]];
  const N = 28, pos = [], col = [], idx = [], gp = [], gi = [], cb = new THREE.Color(body), cs = new THREE.Color(stripe);
  const pt = ([z, w, h, y], a) => { const c = Math.cos(a), s = Math.sin(a), e = 0.8; return [w * Math.sign(c) * Math.abs(c) ** e, y + h * Math.sign(s) * Math.abs(s) ** e, z]; };
  const R = []; for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < 4; k++) R.push(S[i].map((v, j) => {   // glatte Kurve durch alle Querschnitte (Hermite mit Abstand in z)
    const t = k / 4, b = S[i + 1], a0 = S[Math.max(0, i - 1)], b1 = S[Math.min(S.length - 1, i + 2)], h = b[0] - S[i][0];
    if (!j) return v + h * t;
    const m0 = i ? (b[j] - a0[j]) / (b[0] - a0[0]) * h : (b[j] - v) * 2, m1 = i < S.length - 2 ? (b1[j] - v) / (b1[0] - S[i][0]) * h : b[j] - v, q = t * t, c = q * t;
    return Math.max(0.01, (2 * c - 3 * q + 1) * v + (c - 2 * q + t) * m0 + (3 * q - 2 * c) * b[j] + (c - q) * m1);
  })); R.push(S[S.length - 1]);
  R.forEach((r) => { for (let k = 0; k <= N; k++) { const a = k / N * Math.PI * 2, p = pt(r, a); pos.push(...p); const y = (p[1] - r[3]) / (r[2] || 1), c = y > -0.62 && y < -0.2 ? cs : cb; col.push(c.r, c.g, c.b); } });
  for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < N; k++) { const a = i * (N + 1) + k, b = a + N + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const hull = new THREE.BufferGeometry(); hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hull.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); hull.setIndex(idx); hull.computeVertexNormals();
  // Kanzel: obere vordere Hülle aus Glas, etwas größer
  const G = R.filter((r) => r[0] < 2.55 && r[0] > -0.2), M = 12;
  G.forEach((r) => { for (let k = 0; k <= M; k++) { const a = (0.02 + 0.96 * k / M) * Math.PI, q = pt([r[0], r[1] * 1.012, r[2] * 1.012, r[3]], a); gp.push(...q); } });
  for (let i = 0; i < G.length - 1; i++) for (let k = 0; k < M; k++) { const a = i * (M + 1) + k, b = a + M + 1; gi.push(a, b, a + 1, a + 1, b, b + 1); }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); gg.setIndex(gi); gg.computeVertexNormals();
  const add = [];
  const P = (g, c, x, y, z, rx = 0, ry = 0, rz = 0) => { const q = tint(g, c); q.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))); add.push(q.translate(x, y, z)); };
  P(box(0.55, 0.5, 1.7), body, 0, 2.55, -0.35); P(box(0.4, 0.25, 0.5), dark, 0, 2.55, 0.62); P(new THREE.CylinderGeometry(0.09, 0.13, 0.55, 10), dark, 0, 2.95, -0.1);
  P(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 10), dark, 0.36, 2.55, -1.2, Math.PI / 2); P(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 10), dark, -0.36, 2.55, -1.2, Math.PI / 2);
  for (const s of [1, -1]) {
    P(new THREE.CylinderGeometry(0.05, 0.05, 3.6, 8), dark, s * 1.05, 0.08, 0.1, Math.PI / 2); P(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), dark, s * 1.05, 0.2, 2.02, 0.95);
    for (const z of [1.0, -0.8]) P(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 8), dark, s * 0.86, 0.36, z, 0, 0, s * 0.62);
    P(box(0.06, 0.9, 0.05), dark, s * 1.0, 1.6, 0.15);                                // Türholm
    P(box(1.0, 0.05, 0.5), body, s * 0.5, 1.98, -5.0);                                // Höhenleitwerk
  }
  P(box(0.07, 1.5, 0.6), stripe, 0, 2.55, -6.0, -0.45); P(box(0.07, 0.7, 0.45), body, 0, 1.6, -5.95, 0.4);
  const hullN = hull.toNonIndexed(), all = mergeGeometries([hullN, ...add]);
  const main = new THREE.Mesh(all, paint); main.castShadow = true; group.add(main);
  const can = new THREE.Mesh(gg, glass); can.renderOrder = 2; group.add(can);
  // Rotoren: 4 Blätter + verwischte Scheibe
  const blade = (l, w, n) => part(Array.from({ length: n }, (_, i) => { const b = box(l, 0.035, w).translate(l / 2 + 0.1, 0, 0); b.rotateY(i / n * Math.PI * 2); return [b, dark]; }));
  const rotor = new THREE.Group(); rotor.position.set(0, 3.22, -0.1); const bl = blade(5.2, 0.26, 4); rotor.add(bl);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(5.3, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#20242c', transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide })); disc.visible = false; rotor.add(disc);
  const tail = new THREE.Group(); tail.position.set(0.16, 2.75, -6.1); const tb = blade(0.8, 0.12, 4); tb.rotation.z = Math.PI / 2; tail.add(tb);
  group.add(rotor, tail);
  const blink = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.3, 0.3), toneMapped: false })); blink.position.set(0, 0.42, 0.2); group.add(blink);
  if (text) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 48; const x = c.getContext('2d'); x.font = '900 40px "Arial Black", system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = stripe; x.fillText(text, 128, 26);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.4), new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })); m.position.set(s * 0.225, 1.93, -3.55); m.rotation.y = s * Math.PI / 2; group.add(m); }
  }
  let spin = 0;
  // power 0..1: Rotor läuft an, wird schnell zur Scheibe
  const turn = (dt, power) => { spin += dt * power * 34; rotor.rotation.y = spin; tail.rotation.x = spin * 1.7; disc.visible = power > 0.55; bl.visible = power < 0.95 || (spin % 0.4) < 0.3; };
  return { group, rotor, blink, turn };
}

// Handschellen (hängen an der rechten Hand, die linke liegt daneben)
export function buildCuffs() {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: '#dfe4ec', metalness: 0.95, roughness: 0.18 });
  for (const s of [0, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.0085, 8, 22).rotateX(Math.PI / 2), m); r.position.set(s * 0.1, 0.035, 0); g.add(r); }
  for (let k = 0; k < 3; k++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.0095, 0.003, 6, 10).rotateY(k * 1.4), m); r.position.set(0.035 + k * 0.015, 0.035, 0); g.add(r); }
  return g;
}

// Kleines Fluchtflugzeug (Propeller vorn, T-Leitwerk). Nase zeigt nach +z, steht mit den Rädern auf y = 0.
