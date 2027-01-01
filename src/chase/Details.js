import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { moebel, baum, AUTOS, BAEUME, mitFoto, verbinde } from './Varianten.js?v=20270101230446';
import { echtAn } from './Modelle.js?v=20270101230446';
import { parkauto, autoLack, ALLTAG_LACK } from './Alltag.js?v=20270101230446';
import { fotoAn, fotoStoff, fotoSaat } from '../utils/foto.js?v=20270101230446';

// Feine Details für die Stadt: Straße (Pfützen, Gullys, Reifenspuren), Gras aus einzelnen Halmen, Teile an den Häusern.
// Nur auf "Hoch" und "Ultra"; auf "Niedrig" und "Mittel" bleibt alles wie vorher (Handy).
const T = THREE;
export const fein = (q) => q === 'high' || q === 'ultra';

// ------------------------------------------------------------ Straße. p = Ort, rd = Meter vom Rand, c = Farbe, far = 0 nah … 1 weit; braucht iN/iH und rdAt(vec2)
export const STRASSE = `
  { float nah = 1.0 - far;
    float ts = abs(iN(p * 0.21 + 70.0) - 0.5); c *= 1.0 - 0.42 * (1.0 - smoothstep(0.003, 0.011, ts)) * nah;                       // Teernähte
    float t0 = iN(p * 0.045 + 5.0); vec2 tg = vec2(iN((p + vec2(0.6, 0.0)) * 0.045 + 5.0), iN((p + vec2(0.0, 0.6)) * 0.045 + 5.0)) - t0;   // Reifenspuren: immer zwei nebeneinander
    float td = abs((t0 - 0.5) / max(length(tg) / 0.6, 0.006)), tm = 1.0 - smoothstep(0.08, 0.17, abs(td - 0.82));
    c *= 1.0 - 0.38 * tm * smoothstep(0.52, 0.72, iN(p * 0.021 + 90.0)) * (0.6 + 0.4 * iN(p * vec2(3.0, 2.0))) * (1.0 - far * 0.6);
    float oil = smoothstep(0.80, 0.9, iN(p * 0.75 + 20.0)); c *= 1.0 - 0.35 * oil * nah;                                           // Ölflecken
    float gr = step(0.4, abs(rdAt(p + vec2(0.8, 0.0)) - rd)), al = gr > 0.5 ? p.y : p.x;                                            // Gully am Bordstein
    float ga = fract(al / 27.0) * 27.0; if (rd > 0.04 && rd < 0.52 && ga < 0.75) { c = mix(c, vec3(0.13), 0.8) * (ga < 0.07 || ga > 0.68 || rd < 0.1 || rd > 0.46 ? 1.3 : mix(step(0.5, fract(ga / 0.125)), 0.5, far)); }
    vec2 mc = floor(p / 19.0), mo = (mc + 0.3 + 0.4 * vec2(iH(mc + 3.0), iH(mc + 7.0))) * 19.0, md = p - mo; float ml = length(md);     // Kanaldeckel
    if (rd > 0.8 && ml < 0.43) { vec2 k = abs(fract(md / 0.11) - 0.5); float mu = mix(step(0.17, min(k.x, k.y)), 0.6, far); c = vec3(0.16, 0.155, 0.15) * (ml > 0.385 ? 0.35 : ml > 0.35 ? 1.1 : 0.55 + 0.6 * mu); rRough = 0.45; }
    float pu = smoothstep(0.735, 0.76, iN(p * 0.42 + 31.0) * 0.72 + iN(p * 1.7 + 3.0) * 0.28 + 0.07 * (1.0 - smoothstep(0.0, 1.8, rd))) * step(0.5, iN(p * 0.03 + 61.0)) * step(0.02, rd);   // Pfützen, eher am Rand
    c *= 1.0 - 0.62 * pu; rRough = mix(rRough, 0.03, pu); rNass = pu; }`;
export const STRASSE_KORN = `
  if (length(vViewPosition) < 34.0) { vec2 kp = vWp.xz * 21.0; float k0 = iN(kp), kf = (1.0 - length(vViewPosition) / 34.0) * (1.0 - max(rNass, min(1.0, uNassW * 0.85 + rWell))) * 0.1;
    normal = normalize(normal + (viewMatrix * vec4(k0 - iN(kp + vec2(0.7, 0.0)), 0.0, k0 - iN(kp + vec2(0.0, 0.7)), 0.0)).xyz * kf); }`;

// ------------------------------------------------------------ Gras: ein Feld aus Halmen, das mit der Kamera mitwandert (ein Zeichenaufruf)
export class Gras {
  // mask(x, z) -> true wo Gras wächst; hoehe: Float32Array (n+1)² alle st Meter
  constructor(city, { size, st, n, hoehe, mask, ultra }) {
    const M = this.M = 1000, d = this.d = new Uint8Array(M * M), H = size / 2, s = size / M; this.H = H; this.s = s;
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) d[j * M + i] = mask((i + 0.5) * s - H, (j + 0.5) * s - H) ? 255 : 0;
    const t = this.t = new T.DataTexture(d, M, M, T.RedFormat); t.unpackAlignment = 1; t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true;
    const hh = new Uint16Array((n + 1) * (n + 1)); for (let i = 0; i < hh.length; i++) hh[i] = T.DataUtils.toHalfFloat(hoehe[i] > 0 ? hoehe[i] : -0.1);
    const ht = this.ht = new T.DataTexture(hh, n + 1, n + 1, T.RedFormat, T.HalfFloatType); ht.minFilter = ht.magFilter = T.LinearFilter; ht.unpackAlignment = 2; ht.needsUpdate = true;
    const S = ultra ? 56 : 40, N = ultra ? 26000 : 13000, g = new T.InstancedBufferGeometry(), pos = [], hy = [];
    for (let k = 0; k < 7; k++) { const a = k * 1.7, R = 0.05 + k * 0.022, x = Math.cos(k * 2.4) * R, z = Math.sin(k * 2.4) * R, w = 0.011, h = 0.13 + (k % 3) * 0.05, lx = Math.cos(a) * 0.07, lz = Math.sin(a) * 0.07; pos.push(x - Math.sin(a) * w, 0, z + Math.cos(a) * w, x + Math.sin(a) * w, 0, z - Math.cos(a) * w, x + lx, h, z + lz); hy.push(0, 0, 1); }
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('aH', new T.Float32BufferAttribute(hy, 1));
    const o = new Float32Array(N * 4); let q = 7; const r = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let i = 0; i < o.length; i += 4) { o[i] = r() * S; o[i + 1] = r() * S; o[i + 2] = r(); o[i + 3] = r(); }
    g.setAttribute('aO', new T.InstancedBufferAttribute(o, 4)); g.instanceCount = N;
    const m = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0, side: T.DoubleSide }), uT = this.uT = { value: 0 };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uG: { value: t }, uHo: { value: ht }, uT });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aO; attribute float aH; uniform sampler2D uG, uHo; uniform float uT; varying vec3 vGr;')
        .replace('#include <begin_vertex>', `vec3 transformed = position; { const float S = ${S.toFixed(1)}; vec2 w = aO.xy + S * floor((cameraPosition.xz - aO.xy) / S + 0.5), u = (w + ${H.toFixed(1)}) / ${size.toFixed(1)};
          float gd = texture2D(uG, u).r, di = distance(w, cameraPosition.xz), s = step(0.75, gd) * (0.55 + 0.8 * aO.z) * (1.0 - smoothstep(S * 0.34, S * 0.49, di));
          float a = aO.w * 6.283, cs = cos(a), sn = sin(a); vec3 q = position * vec3(1.0 + s, s, 1.0 + s); q.xz = vec2(q.x * cs - q.z * sn, q.x * sn + q.z * cs);
          float wi = sin(uT * 1.7 + w.x * 0.35 + w.y * 0.21) + 0.5 * sin(uT * 3.9 + w.x * 1.3); q.xz += aH * s * 0.035 * wi * vec2(1.0, 0.6);
          vec2 hu = ((w + ${H.toFixed(1)}) / ${st.toFixed(1)} + 0.5) / ${(n + 1).toFixed(1)}; float y = texture2D(uHo, hu).r;
          transformed = s > 0.02 ? vec3(w.x + q.x, y + q.y - 0.01, w.y + q.z) : vec3(0.0, -90.0, 0.0);
          float bl = step(0.965, aO.z) * aH; vec3 gc = mix(vec3(0.13, 0.2, 0.05), vec3(0.37, 0.43, 0.17), aH * (0.45 + 0.55 * aO.w)); gc = mix(gc, vec3(0.55, 0.52, 0.22), step(0.86, fract(aO.w * 7.3)) * aH * 0.7);
          vGr = mix(gc, aO.w < 0.34 ? vec3(0.85, 0.8, 0.75) : aO.w < 0.67 ? vec3(0.9, 0.6, 0.06) : vec3(0.65, 0.12, 0.2), bl); }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGr;').replace('#include <color_fragment>', 'diffuseColor.rgb = vGr;')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);');
    };
    m.customProgramCacheKey = () => 'grasS' + S;
    const mesh = this.mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = 'Gras'; mesh.raycast = () => {}; city.group.add(mesh);
  }
  // Gras an einer Stelle wegnehmen (Villa); liefert eine Funktion, die es zurückbringt
  weg(x, z, r) {
    const u = [], { M, H, s, d } = this; for (let j = Math.floor((z - r + H) / s); j <= (z + r + H) / s; j++) for (let i = Math.floor((x - r + H) / s); i <= (x + r + H) / s; i++) { if (i < 0 || j < 0 || i >= M || j >= M || Math.hypot((i + 0.5) * s - H - x, (j + 0.5) * s - H - z) > r) continue; const o = j * M + i; if (d[o]) { u.push(o); d[o] = 0; } }
    this.t.needsUpdate = true; return () => { for (const o of u) d[o] = 255; this.t.needsUpdate = true; };
  }
}

// ------------------------------------------------------------ Teile an den Häusern (Listen für #tiled): Balkone, Feuertreppen, Klimageräte, Rohre, Dächer
// Farbe -> Foto (Topf 'stadt'); Eisen, Glas, Tuch und Lack bleiben ohne
const STOFF = { '#e8e4da': 'beton', '#c9c2b4': 'beton', '#8d857a': 'beton', '#8a4f2c': 'bretter', '#8a5a38': 'bretter', '#4b4a48': 'schindel', '#9a6b42': 'bretterhell', '#b98a5a': 'bretterhell', '#a5743f': 'bretterhell', '#a5673a': 'bretterhell', '#d9dbd8': 'wellblech', '#b9bdbf': 'wellblech', '#a3a8ab': 'wellblech' };
const farbe = (g, c, foto = STOFF[c]) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const k = new T.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); return mitFoto(g, foto); };
const bx = (x, y, z, w, h, d, c, rx = 0) => { const g = new T.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); return farbe(g.translate(x, y + h / 2, z), c); };
const cy = (x, y, z, r0, r1, h, c, n = 10) => farbe(new T.CylinderGeometry(r1, r0, h, n).translate(x, y + h / 2, z), c);
// alle Teile: Wand bei z = 0, +z zeigt nach außen
const TEIL = {
  balkon: () => { const l = [bx(0, -0.14, 0.62, 3.1, 0.16, 1.24, '#e8e4da'), bx(0, 0.95, 1.18, 3.1, 0.07, 0.07, '#3a3f46')]; for (const s of [-1, 1]) l.push(bx(s * 1.5, 0.95, 0.6, 0.07, 0.07, 1.2, '#3a3f46')); for (let i = 0; i < 11; i++) l.push(bx(-1.5 + i * 0.3, 0, 1.18, 0.035, 0.95, 0.035, '#3a3f46')); for (const s of [-1, 1]) for (const z of [0.3, 0.75]) l.push(bx(s * 1.5, 0, z, 0.035, 0.95, 0.035, '#3a3f46')); return l; },
  kasten: () => { const l = [bx(0, 0, 0.2, 1.5, 0.2, 0.3, '#8a4f2c')]; for (let i = 0; i < 6; i++) l.push(farbe(new T.IcosahedronGeometry(0.15, 0).translate(-0.6 + i * 0.24, 0.27 + (i % 2) * 0.05, 0.2), i % 3 === 0 ? '#e0486a' : i % 3 === 1 ? '#4f8f3c' : '#f0c23a')); return l; },
  klima: () => [bx(0, 0, 0.24, 0.95, 0.62, 0.42, '#d9dbd8'), farbe(new T.CylinderGeometry(0.22, 0.22, 0.03, 14).rotateX(Math.PI / 2).translate(-0.15, 0.31, 0.46), '#4a5057'), farbe(new T.CylinderGeometry(0.07, 0.07, 0.04, 8).rotateX(Math.PI / 2).translate(-0.15, 0.31, 0.47), '#aeb4ba'), bx(-0.35, -0.12, 0.2, 0.05, 0.12, 0.4, '#555b62'), bx(0.35, -0.12, 0.2, 0.05, 0.12, 0.4, '#555b62'), bx(0.42, -1.1, 0.04, 0.05, 1.1, 0.05, '#c9cbc8')],
  treppe: () => { const l = [bx(0, -0.06, 0.65, 4.4, 0.06, 1.15, '#3b2f2c'), bx(0, 0.9, 1.2, 4.4, 0.05, 0.05, '#3b2f2c'), bx(0, 0.45, 1.2, 4.4, 0.03, 0.03, '#3b2f2c')]; for (let i = 0; i < 8; i++) l.push(bx(-2.17 + i * 0.62, 0, 1.2, 0.04, 0.92, 0.04, '#3b2f2c')); for (const s of [-1, 1]) l.push(bx(s * 2.17, 0.9, 0.65, 0.05, 0.05, 1.1, '#3b2f2c')); for (let i = 0; i < 9; i++) l.push(bx(-1.35 + i * 0.31, 0.3 + i * 0.32, 0.75, 0.3, 0.04, 0.55, '#4a3a35')); for (const z of [0.47, 1.03]) l.push(farbe(new T.BoxGeometry(4.1, 0.09, 0.04).rotateZ(0.8).translate(-0.1, 1.55, z), '#3b2f2c')); return l; },
  rohr: () => [cy(0, 0, 0.12, 0.07, 0.07, 1, '#8d8f8c', 7)],
  tank: () => { const l = [cy(0, 1.7, 0, 1.25, 1.25, 2.3, '#8a5a38', 14), farbe(new T.ConeGeometry(1.4, 0.8, 14).translate(0, 4.4, 0), '#4b4a48')]; for (const y of [2, 2.8, 3.6]) l.push(cy(0, y, 0, 1.28, 1.28, 0.07, '#3b3b3b', 14)); for (const s of [-1, 1]) for (const q of [-1, 1]) l.push(bx(s * 0.8, 0, q * 0.8, 0.12, 1.7, 0.12, '#4b4a48')); return l; },
  solar: () => { const l = []; for (let k = 0; k < 3; k++) l.push(bx(0, 0.45, -1.9 + k * 1.9, 4.2, 0.07, 1.35, '#17294d', 0.42), bx(0, 0.47, -1.9 + k * 1.9, 4.3, 0.04, 1.42, '#c9ced4', 0.42), bx(-1.6, 0, -2.2 + k * 1.9, 0.07, 0.75, 0.07, '#8d939a'), bx(1.6, 0, -2.2 + k * 1.9, 0.07, 0.75, 0.07, '#8d939a')); return l; },
  luefter: () => [bx(0, 0, 0, 2.6, 1.3, 1.8, '#b9bdbf'), cy(-0.6, 1.3, 0, 0.5, 0.5, 0.22, '#5a6067', 14), cy(0.6, 1.3, 0, 0.5, 0.5, 0.22, '#5a6067', 14), bx(1.9, 0.3, 0.3, 1.4, 0.45, 0.45, '#a3a8ab'), bx(2.6, 0, 0.3, 0.4, 0.75, 0.45, '#a3a8ab')],
  antenne: () => [cy(0, 0, 0, 0.07, 0.04, 5.5, '#cfd3d6', 6), bx(0, 4.6, 0, 1.6, 0.05, 0.05, '#cfd3d6'), bx(0, 3.9, 0, 1.1, 0.05, 0.05, '#cfd3d6'), farbe(new T.SphereGeometry(0.55, 10, 5, 0, 6.3, 0, 1.1).rotateX(1.2).translate(0.8, 1.1, 0), '#eef0f1'), cy(0.8, 0, 0, 0.05, 0.05, 0.9, '#8d939a', 6), farbe(new T.SphereGeometry(0.13, 8, 6).translate(0, 5.55, 0), '#ff3a2a')],
  garten: () => { const l = [bx(0, 0, 0, 4.6, 0.12, 3.4, '#9a6b42'), bx(1.3, 0.12, 0.3, 1, 0.42, 1, '#b98a5a')]; for (const [x, z] of [[-2, -1.3], [2, -1.3], [-2, 1.3]]) l.push(bx(x, 0.1, z, 0.7, 0.5, 0.7, '#e8e4da'), farbe(new T.IcosahedronGeometry(0.55, 1).translate(x, 0.95, z), '#4f8f3c')); l.push(cy(1.3, 0.12, 0.3, 0.04, 0.04, 2.1, '#e8e4da', 6), farbe(new T.ConeGeometry(1.3, 0.5, 8).translate(1.3, 2.3, 0.3), '#e0533d')); return l; },
};
const h2 = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const bH = (a, b, c) => { const f = (v) => v - Math.floor(v); let x = f(a * 0.1031), y = f(b * 0.1031), z = f(c * 0.1031); const d = x * (y + 33.33) + y * (z + 33.33) + z * (x + 33.33); x += d; y += d; z += d; return f((x + y) * z); };   // gleiche Rechnung wie im Haus-Shader

export function hausTeile(towers, tiled, sperre = []) {
  const L = Object.fromEntries(Object.keys(TEIL).map((k) => [k, []])), brust = [];
  for (const [x, z, w, d, h, tag, form] of towers) {
    if (tag) continue; const st = bH(x * 0.37, z * 0.37, 4), art = h2(x + 3, z - 7), glas = st > 0.72, bunt = bH(x * 0.21, z * 0.21, 9) > 0.69;
    const wand = [[0, 1, w, d / 2, 0], [0, -1, w, d / 2, Math.PI], [1, 0, d, w / 2, Math.PI / 2], [-1, 0, d, w / 2, -Math.PI / 2]];
    if (!glas) wand.forEach(([nx, nz, len, off, yaw], f) => {
      if (bunt && nx + nz > 0) return;   // Wandbilder frei lassen
      const mitte = nx ? z : x, at = (a, y, o = 0) => [x + nx * (off + o) + (nx ? 0 : a - x), z + nz * (off + o) + (nx ? a - z : 0), y, yaw], floors = Math.min(7, Math.floor((h - 1.5) / 3.2));
      const von = Math.ceil((mitte - len / 2 + 1.2) / 3.4), bis = Math.floor((mitte + len / 2 - 1.2) / 3.4) - 1;
      if (art < 0.4 && f % 2 === (art < 0.2 ? 0 : 1)) for (let c = von; c <= bis; c += 2) for (let k = 2; k < floors; k++) { const o = at((c + 0.5) * 3.4, k * 3.2 + 0.36); L.balkon.push(o); if (h2(c * 3, k + x) < 0.35) L.kasten.push([o[0] + nx * 1.2, o[1] + nz * 1.2, o[2] + 0.5, yaw]); }
      else if (st < 0.38 && f === Math.floor(art * 40) % 4) { const m = (von + bis + 1) / 2 * 3.4; for (let k = 2; k < floors; k++) L.treppe.push(at(m, k * 3.2 + 0.1)); }
      else for (let c = von; c <= bis; c++) for (let k = 2; k < floors; k++) { const q = h2(c * 1.7 + x, k * 5.3 + z + f); if (q < 0.09) L.klima.push(at((c + (q < 0.045 ? 0.25 : 0.75)) * 3.4, k * 3.2 + 0.28)); else if (q > 0.93) L.kasten.push(at((c + 0.5) * 3.4 - 0.85, k * 3.2 + 0.72)); }
      for (const s of [-1, 1]) if (h2(x + s, z + f) < 0.5) L.rohr.push([...at(mitte + s * (len / 2 - 0.35), 0), Math.min(h, 60)]);
    });
    if (form != null) continue; brust.push([x, z, w, d, h]);
    if (h < 56) { const nah = sperre.some(([a, b]) => Math.hypot(a - x, b - z) < 24); if (nah) continue; const q = h2(z, x), s = h2(x * 1.3, z), dach = q < 0.24 ? 'tank' : q < 0.45 ? 'solar' : q < 0.68 ? 'garten' : 'luefter'; L[dach].push([x + (s - 0.5) * (w - 8), z + (h2(z * 1.7, x) - 0.5) * (d - 8), h, Math.floor(s * 4) * Math.PI / 2]); if (q > 0.35 && q < 0.8) L.antenne.push([x - w * 0.36, z - d * 0.33, h, s * 6]); }
  }
  const mat = fotoStoff(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), 'stadt', null, { m: 2.2, r: 1.1 }), pos = (o, P, E, Z) => { P.set(o[0], o[2], o[1]); E.y = o[3]; if (o[4]) Z.set(1, o[4], 1); };
  const weit = { balkon: 230, kasten: 110, klima: 130, treppe: 230, rohr: 170, tank: 420, solar: 380, garten: 380, luefter: 380, antenne: 330 };
  for (const k of Object.keys(TEIL)) if (L[k].length) tiled([[verbinde(TEIL[k]()), mat]], L[k], pos, weit[k]);
  // Dachkante: umlaufende Brüstung
  const eck = brust.flatMap(([x, z, w, d, h]) => [[x, z - d / 2, h, w + 0.5, 0.35], [x, z + d / 2, h, w + 0.5, 0.35], [x - w / 2, z, h, 0.35, d], [x + w / 2, z, h, 0.35, d]]);
  tiled([[bx(0, 0, 0, 1, 1, 1, '#c9c2b4'), mat]], eck, (o, P, E, Z) => { P.set(o[0], o[2] - 0.35, o[1]); Z.set(o[3], 1.15, o[4]); }, 480);
  return Object.fromEntries(Object.entries(L).map(([k, v]) => [k, v.length]));
}

// ------------------------------------------------------------ Oberflächen aus der Bauteil-Position: Marmor, Holz, Naturstein, Putz, Rasen, Laub
const RAUSCH = `
float dH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float dN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(dH(vec3(i, 1.0)), dH(vec3(i + vec2(1, 0), 1.0)), f.x), mix(dH(vec3(i + vec2(0, 1), 1.0)), dH(vec3(i + vec2(1, 1), 1.0)), f.x), f.y); }`;
const FLAECHE = {
  marmor: 'float m = dN(q * 1.3) * 0.6 + dN(q * 3.7) * 0.4, v1 = abs(sin((q.x * 0.9 + q.y * 1.4) + m * 7.0)); c *= 0.93 + 0.09 * dN(q * 0.6); c = mix(c, vec3(0.42, 0.40, 0.42), (1.0 - smoothstep(0.0, 0.09, v1)) * 0.5 * dN(q * 2.0 + 9.0)); vec2 g = abs(fract(q / vec2(2.4, 1.2)) - 0.5); c *= 1.0 - 0.2 * smoothstep(0.492, 0.497, max(g.x, g.y)) * nah;',
  holz: 'float b = floor(q.x / 0.16), f = fract(q.x / 0.16), k = dH(vec3(b, 3.0, 7.0)); c *= 0.72 + 0.5 * k; c *= 0.82 + 0.3 * dN(vec2(q.x * 34.0 + k * 40.0, q.y * 1.4)); float as = length(vec2(f - 0.5, (fract(q.y * 0.45 + k) - 0.5) * 3.0)); c *= 1.0 - 0.5 * smoothstep(0.13, 0.04, as) * step(0.6, k); c *= 1.0 - 0.55 * (1.0 - smoothstep(0.03, 0.07, min(f, 1.0 - f))) * nah;',
  stein: 'vec2 s = q / vec2(0.9, 0.6); s.x += 0.5 * mod(floor(s.y), 2.0); vec2 i = floor(s), f = fract(s); c *= 0.74 + 0.42 * dH(vec3(i, 2.0)); c = mix(c, c * vec3(1.08, 0.97, 0.84), dH(vec3(i, 5.0))); c *= 0.86 + 0.26 * dN(q * 9.0); c *= 1.0 - 0.5 * (1.0 - smoothstep(0.015, 0.05, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)))) * nah;',
  putz: 'c *= 0.92 + 0.08 * dN(q * 0.5) + 0.07 * mix(dN(q * 26.0), 0.5, 1.0 - nah); c *= 1.0 - 0.13 * smoothstep(0.7, 0.0, vOp.y);',
  rasen: 'c *= 0.7 + 0.25 * dN(q * 1.1) + 0.35 * dN(q * 15.0); c *= 0.94 + 0.12 * step(0.5, fract(q.x / 2.4));',
  laub: 'c *= 0.45 + 0.4 * dN(q * 5.0) + 0.5 * dN(q * 17.0);',
};
// mit Fotos ersetzt das echte Bild das gerechnete Muster (Marmor und Laub gibt es im Stadt-Topf nicht)
const FL_FOTO = { holz: ['bretter', { m: 2, r: 1.1 }], stein: ['naturstein', { m: 2.4, r: 1.3 }], putz: ['putz', { m: 3.5, r: 0.9 }], rasen: ['gras', { m: 3, r: 1, natur: true }] };
export function flaeche(mat, art) {
  if (fotoAn('stadt') && FL_FOTO[art]) return fotoStoff(mat, 'stadt', FL_FOTO[art][0], { ...FL_FOTO[art][1], lokal: true });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOp; varying vec3 vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vOp = position; vOn = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vOp; varying vec3 vOn; ${RAUSCH}`).replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 N = abs(vOn), c = diffuseColor.rgb; vec2 q = N.y > max(N.x, N.z) ? vOp.xz : N.x > N.z ? vOp.zy : vOp.xy; float nah = 1.0 - smoothstep(12.0, 55.0, length(vViewPosition)); ${FLAECHE[art]} diffuseColor.rgb = c; }`);
  };
  mat.customProgramCacheKey = () => 'flaeche-' + art; return mat;
}

// Blätter auf Hecken (Kästen [x0, x1, y0, y1, z0, z1]) und Kugelbüschen [x, y, z, r], dazu Halme im Garten (ein Netz)
export function laubwerk(kasten, kugeln, rasen, wege) {
  let q = 11; const r = () => (q = (q * 16807) % 2147483647) / 2147483647, pos = [], nor = [], col = [], C = new T.Color(), A = new T.Vector3(), B = new T.Vector3(), N = new T.Vector3();
  const blatt = (x, y, z, s) => {   // N = Richtung nach außen
    A.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(N).normalize(); B.crossVectors(N, A).addScaledVector(N, 0.5 + r() * 0.6).normalize(); C.setHSL(0.27 + r() * 0.07, 0.45 + r() * 0.18, 0.27 + r() * 0.2);
    const p = [[-0.5, 0], [0.5, 0], [0, 1.5]]; for (const [a, b] of p) { pos.push(x + A.x * a * s + B.x * b * s, y + A.y * a * s + B.y * b * s, z + A.z * a * s + B.z * b * s); nor.push(N.x, N.y, N.z); col.push(C.r, C.g, C.b); } };
  for (const [x0, x1, y0, y1, z0, z1] of kasten) {
    const X = x1 - x0, Y = y1 - y0, Z = z1 - z0, F = [[X * Y, 0, 0, 1], [X * Y, 0, 0, -1], [Z * Y, 1, 0, 0], [Z * Y, -1, 0, 0], [X * Z, 0, 1, 0]];
    for (const [a, nx, ny, nz] of F) for (let i = 0; i < a * 62; i++) { N.set(nx, ny, nz); blatt(nx ? (nx > 0 ? x1 : x0) : x0 + r() * X, ny ? y1 : y0 + r() * Y, nz ? (nz > 0 ? z1 : z0) : z0 + r() * Z, 0.1 + r() * 0.07); }
  }
  for (const [x, y, z, R] of kugeln) for (let i = 0; i < R * R * 620; i++) { const u = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - u * u); N.set(s * Math.cos(a), u, s * Math.sin(a)); blatt(x + N.x * R * 0.96, y + N.y * R * 0.96, z + N.z * R * 0.96, 0.12 + r() * 0.08); }
  const [x0, x1, z0, z1] = rasen; for (let i = 0; i < 9000; i++) { const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); if (wege.some(([a, b, c, d]) => x > a && x < b && z > c && z < d)) continue; const a = r() * 6.283, h = 0.08 + r() * 0.13, w = 0.018; C.setHSL(0.24 + r() * 0.05, 0.5, 0.27 + r() * 0.16); pos.push(x - Math.sin(a) * w, 0.05, z + Math.cos(a) * w, x + Math.sin(a) * w, 0.05, z - Math.cos(a) * w, x + (r() - 0.5) * 0.09, 0.05 + h, z + (r() - 0.5) * 0.09); for (let k = 0; k < 3; k++) { nor.push(0, 1, 0); const f = k < 2 ? 0.55 : 1.15; col.push(C.r * f, C.g * f, C.b * f); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }); m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal);'); }; m.customProgramCacheKey = () => 'laubwerk';
  const k = new T.Mesh(g, m); k.receiveShadow = true; return k;
}

// ------------------------------------------------------------ Straßenleben in der Innenstadt: steht auf dem Gehweg (Block 100 m, Haus bis 36, Bordstein bei 43,6 m)
const auto = (c) => { const l = [bx(0, 0.32, 0, 1.84, 0.5, 4.4, c), bx(0, 0.8, 0, 1.72, 0.14, 4.25, c), bx(0, 0.92, -0.15, 1.5, 0.5, 2.3, '#16212b'), bx(0, 1.41, -0.15, 1.42, 0.06, 1.9, c), bx(0, 0.24, 0, 1.86, 0.16, 4.3, '#17181b')]; for (const s of [-1, 1]) for (const f of [-1, 1]) { l.push(farbe(new T.CylinderGeometry(0.33, 0.33, 0.23, 16).rotateZ(Math.PI / 2).translate(s * 0.84, 0.33, f * 1.38), '#141518'), farbe(new T.CylinderGeometry(0.19, 0.19, 0.25, 10).rotateZ(Math.PI / 2).translate(s * 0.84, 0.33, f * 1.38), '#a4aab2')); l.push(bx(s * 0.6, 0.62, f * 2.2, 0.4, 0.14, 0.04, f > 0 ? '#fff3cf' : '#c4231a')); } l.push(bx(0, 0.45, 2.22, 0.5, 0.12, 0.02, '#f1f1ec'), bx(0, 0.45, -2.22, 0.5, 0.12, 0.02, '#f1f1ec')); for (const s of [-1, 1]) l.push(bx(s * 0.98, 0.95, 0.72, 0.18, 0.12, 0.1, c)); return l; };
const MOEBEL = {
  bank: () => { const l = []; for (let i = 0; i < 4; i++) l.push(bx(0, 0.44, -0.2 + i * 0.13, 1.9, 0.05, 0.1, '#a5743f')); for (let i = 0; i < 3; i++) l.push(bx(0, 0.6 + i * 0.15, -0.27, 1.9, 0.1, 0.05, '#a5743f')); for (const s of [-0.8, 0.8]) l.push(bx(s, 0, 0, 0.08, 0.95, 0.5, '#23272e')); return l; },
  tonne: () => [cy(0, 0, 0, 0.27, 0.3, 0.9, '#2f5d46', 14), cy(0, 0.9, 0, 0.33, 0.33, 0.07, '#20242a', 14), bx(0, 0.6, 0.27, 0.3, 0.14, 0.06, '#101215')],
  hydrant: () => [cy(0, 0, 0, 0.16, 0.14, 0.6, '#d2372c', 12), farbe(new T.SphereGeometry(0.16, 12, 8).translate(0, 0.62, 0), '#d2372c'), farbe(new T.CylinderGeometry(0.07, 0.07, 0.46, 10).rotateZ(Math.PI / 2).translate(0, 0.45, 0), '#e3b34a'), cy(0, 0, 0, 0.23, 0.23, 0.06, '#a82a21', 12)],
  zeitung: () => ['#2f6db0', '#d2372c', '#e3b34a'].flatMap((c, i) => [bx(-0.6 + i * 0.6, 0.15, 0, 0.5, 0.9, 0.42, c), bx(-0.6 + i * 0.6, 0.62, 0.215, 0.38, 0.34, 0.01, '#e8edf0'), bx(-0.6 + i * 0.6, 0, 0, 0.1, 0.16, 0.1, '#23272e')]),
  kuebel: () => { const l = [bx(0, 0, 0, 1.5, 0.55, 0.7, '#8d857a')]; for (let i = 0; i < 7; i++) l.push(farbe(new T.IcosahedronGeometry(0.24, 1).translate(-0.55 + i * 0.18, 0.72 + (i % 2) * 0.12, (i % 3 - 1) * 0.14), i % 4 === 1 ? '#e0486a' : i % 2 ? '#4a8a3c' : '#5c9c48')); return l; },
  cafe: () => { const l = [cy(0, 0, 0, 0.26, 0.26, 0.03, '#2b2d31'), cy(0, 0.03, 0, 0.035, 0.035, 0.7, '#2b2d31', 6), cy(0, 0.73, 0, 0.42, 0.42, 0.04, '#eae4d6', 16), cy(0, 0.77, 0, 0.025, 0.025, 1.6, '#d8d2c4', 6), farbe(new T.ConeGeometry(1.3, 0.45, 8).translate(0, 2.45, 0), '#ffffff'), cy(0.2, 0.77, 0.1, 0.04, 0.05, 0.1, '#ffffff', 8), cy(-0.18, 0.77, -0.12, 0.04, 0.05, 0.1, '#ffffff', 8)]; for (const s of [-1, 1]) l.push(bx(s * 0.75, 0.43, 0, 0.42, 0.05, 0.42, '#a5673a'), bx(s * 0.95, 0.48, 0, 0.05, 0.45, 0.42, '#a5673a'), bx(s * 0.75, 0, 0, 0.07, 0.43, 0.07, '#2b2d31')); return l; },
};
const LACK = ['#c9ced4', '#1f2a44', '#8d1f24', '#2f5b46', '#e8e6df', '#20242a', '#c58a2a', '#3d6f9e'];
// frei(x, z) = Platz gehört niemand anderem; feste Autos meldet die Stadt selbst an
export function parker(frei) {
  const L = []; for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { const cx = -250 + i * 100, cz = -150 + j * 100; for (let s = 0; s < 4; s++) for (let k = 0; k < 9; k++) { const a = -28 + k * 7, h = h2(cx + k * 3, cz + s * 11 + k); if (h > 0.62) continue; const [x, z, yaw] = s < 2 ? [cx + a, cz + (s ? -42.2 : 42.2), s ? Math.PI / 2 : -Math.PI / 2] : [cx + (s === 2 ? 42.2 : -42.2), cz + a, s === 2 ? 0 : Math.PI]; if ([-2, 0, 2].every((o) => frei(x + Math.sin(yaw) * o, z + Math.cos(yaw) * o, 3.4))) L.push([x, z, yaw, Math.floor(h * 100) % LACK.length, Math.floor(h2(x * 0.31 + 9, z * 0.47) * AUTOS)]); } }
  return L;
}
// Welche Sorte steht wo? Jedes Viertel (250-m-Feld) hat je drei eigene Sorten, wie in echten Städten. Zusammen kommen alle zehn vor.
const sorte = (x, z, n = 10, je = 3) => { const v = (Math.floor(x / 250) + 40) + (Math.floor(z / 250) + 40) * 4; return (v * 3 + Math.floor(h2(x * 0.7 + 3, z * 0.9 + 1) * je)) % n; };
const gruppen = (l, f) => { const m = new Map(); for (const o of l) { const k = f(o); if (!m.has(k)) m.set(k, []); m.get(k).push(o); } return m; };
// Bäume: nah mit einzelnen Blättern im Wind, weiter weg dieselbe Form ohne Blätter
// Palmen aus der Nähe: gebogener Stamm mit Ringen, Wedel aus einzelnen Blättern, Kokosnüsse. Weit weg reicht die einfache Form (fern).
function palme(n) {
  const P = [], C = [], c = new T.Color(), tri = (a, b, d, f, g = f) => { P.push(...a, ...b, ...d); for (const q of [f, f, g]) { c.set(q); C.push(c.r, c.g, c.b); } }, z = (k) => h2(k * 1.7 + n * 9.1, n * 3.3 + k), H = 7.4 + n * 0.5, bieg = 0.5 + n * 0.35;
  const mitte = (t) => [bieg * t * t, H * t, 0], ring = (t, r) => { const m = mitte(t); return Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI * 2; return [m[0] + Math.cos(a) * r, m[1], Math.sin(a) * r]; }); };
  const N = 17; for (let k = 0; k < N; k++) { const t0 = k / N, t1 = (k + 1) / N, dick = (t) => 0.17 + 0.17 * Math.pow(1 - t, 2.2), a = ring(t0, dick(t0) * 1.13), b = ring(t1, dick(t1) * 0.92), f = k % 2 ? '#8d7455' : '#7d664a', g = '#5f4c37'; for (let i = 0; i < 8; i++) { tri(a[i], b[i], a[i + 1], g, g); tri(a[i + 1], b[i], b[i + 1], f, f); } }
  const bau = () => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P.splice(0), 3)); g.setAttribute('color', new T.Float32BufferAttribute(C.splice(0), 3)); g.computeVertexNormals(); return g; };
  const top = mitte(1); for (let k = 0; k < 5; k++) { const a = k * 1.3 + n, g = new T.IcosahedronGeometry(0.15, 1).translate(top[0] + Math.cos(a) * 0.24, top[1] - 0.12 - z(k) * 0.12, Math.sin(a) * 0.24), p = g.attributes.position; for (let i = 0; i < p.count; i += 3) tri(...[0, 1, 2].map((q) => [p.getX(i + q), p.getY(i + q), p.getZ(i + q)]), k % 2 ? '#6b4a26' : '#7f8f35'); }
  const stamm = bau(), W = 15;
  for (let w = 0; w < W; w++) {   // jeder Wedel: gebogene Rippe, links und rechts schmale Blätter, die außen herunterhängen
    const a = w / W * Math.PI * 2 * 2.0 + z(w) * 0.35, hoch = 1.05 - (w / W) * 1.35, L = 3.3 + z(w + 40) * 0.8, ca = Math.cos(a), sa = Math.sin(a), alt = w > W - 3, F = alt ? ['#8c7a3c', '#a8924c'] : w % 2 ? ['#3a7029', '#6fa53f'] : ['#2f6426', '#5e9638'], M = 21;
    const rip = (t) => { const r = L * t * (1 - 0.13 * t), y = hoch * r - (0.17 + 0.05 * (1 - hoch)) * r * r; return [top[0] + ca * r, top[1] + 0.12 + Math.max(y, -3.6 - t), sa * r]; };
    for (let k = 0; k < M; k++) { const t = 0.1 + 0.9 * k / M, p = rip(t), q = rip(Math.min(1, t + 0.032)), l = 0.95 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.8)), 0.7) * (0.85 + z(k + w * 30) * 0.3); if (k % 3 === 0) { const e = rip(Math.min(1, t + 0.16)); tri([p[0] - sa * 0.03, p[1], p[2] + ca * 0.03], [p[0] + sa * 0.03, p[1], p[2] - ca * 0.03], e, '#9a9a4e'); }
      for (const s of [-1, 1]) { const vor = 0.42 * l, e = [p[0] + ca * vor - sa * s * l * 0.8, p[1] - l * (0.32 + 0.4 * t) + z(k * 3 + s + w) * 0.08, p[2] + sa * vor + ca * s * l * 0.8]; tri(p, q, e, F[0], F[1]); } }
  }
  return { stamm, blatt: bau() };
}
export function palmen(tiled, liste, pos, ultra, zeit) {
  const [holz, laub] = baumStoffe(zeit); for (const [n, l] of gruppen(liste, (o) => sorte(o[0], o[1], 3))) { const g = palme(n); tiled([[g.stamm, holz]], l, pos, 230); tiled([[g.blatt, laub]], l, pos, 230); }
}
function baumStoffe(zeit) {
  const holz = fotoStoff(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), 'stadt', null, { m: 1.6, r: 1.4 }), laub = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: T.DoubleSide });
  laub.onBeforeCompile = (s) => { s.uniforms.uT = zeit; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec4 q = instanceMatrix * vec4(position, 1.0); float w = sin(uT * 1.7 + q.x * 0.35 + q.z * 0.3) * 0.05 + sin(uT * 4.3 + q.x * 2.1 + q.y * 3.0) * 0.018; transformed.x += w * position.y * 0.3; transformed.z += w * position.y * 0.18; }'); }; laub.customProgramCacheKey = () => 'laubWind'; return [holz, laub];
}
export function baeume(tiled, liste, pos, ultra, zeit) {
  const [holz, laub] = baumStoffe(zeit);
  const G = Array.from({ length: BAEUME }), nah = ultra ? 120 : 20;
  for (const [n, l] of gruppen(liste, (o) => sorte(o[0], o[1], BAEUME))) { fotoSaat(n); const g = (G[n] ||= baum(n)); fotoSaat(); tiled([[g.stamm, holz]], l, pos, 430); tiled([[g.blatt, laub]], l, pos, nah, { shadow: ultra }); tiled([[g.fern, holz, { ab: nah }]], l, pos, 430, { shadow: false }); }
}
// Möbel: Foto am Möbel fest (lokal), damit die Bretter längs laufen und beim Umfahren nichts verrutscht. Relief 0, weil lokal die Drehung der Instanz nicht kennt.
export function strassenLeben(tiled, autos, frei, hi = false, mobil = false) {
  const L = Object.fromEntries(Object.keys(MOEBEL).map((k) => [k, []])), saeulen = [], K = Object.keys(MOEBEL), nahAuto = (x, z) => autos.some((a) => Math.hypot(a[0] - x, a[1] - z) < 3.6);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { const cx = -250 + i * 100, cz = -150 + j * 100; for (let s = 0; s < 4; s++) {
    const at = (a, o) => (s === 0 ? [cx + a, cz + o, 0] : s === 1 ? [cx + a, cz - o, Math.PI] : s === 2 ? [cx + o, cz + a, Math.PI / 2] : [cx - o, cz + a, -Math.PI / 2]);
    for (let k = 0; k < 13; k++) { const a = -36 + k * 6 + h2(k + cx, s + cz) * 2, h = h2(cx * 1.3 + k * 7, cz + s * 5), [x, z, y] = at(a, 40.2); if (h > 0.62 || !frei(x, z, 1.5) || nahAuto(x, z)) continue; if (h > 0.55) saeulen.push([x, z, 0, y, h]); else L[K[Math.floor(h / 0.11) % 5]].push([x, z, 0, y]); }
    if (h2(cx + s * 3, cz) < 0.3) { const a0 = (h2(cz, cx + s) - 0.5) * 36; for (let k = 0; k < 4; k++) { const [x, z, y] = at(a0 + k * 2.9, 38); if (frei(x, z, 1.2)) L.cafe.push([x, z, 0, y, Math.floor(h2(cx, s) * 4)]); } }
  } }
  const mat = fotoStoff(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, side: hi ? T.DoubleSide : T.FrontSide }), 'stadt', null, { m: 1.4, r: 0.8, lokal: true }), lack = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.35, envMapIntensity: 1.2 }), pos = (o, P, E) => { P.set(o[0], -0.08, o[1]); E.y = o[3]; };
  if (hi) for (const k of K) for (const [n, l] of gruppen(L[k], (o) => sorte(o[0], o[1]))) { fotoSaat(n); const g = moebel(k, n); fotoSaat(); tiled([[g, mat, { name: k }]], l, pos, k === 'cafe' ? 220 : 130); }
  else for (const k of K) if (L[k].length) tiled([[verbinde(MOEBEL[k]()), mat, { name: k }]], L[k], pos, k === 'cafe' ? 220 : 130);
  if (hi || echtAn()) {   // auf Mittel dieselben Autos, nur früher die einfache Fassung
    // Lack und Rest in einem Netz: nur ganz weiße Eckpunkte (= Lack) bekommen die Wagenfarbe. Halbiert die Zeichenaufrufe.
    const m = autoLack(), platz = (o, P, E) => { P.set(o[0], -0.06, o[1]); E.y = o[2]; };
    for (const [n, l] of gruppen(autos, (o) => o[4])) { const color = (o, C) => C.set(ALLTAG_LACK[Math.floor(h2(o[0] * 1.1, o[1] * 1.7) * ALLTAG_LACK.length)]); if (!mobil) tiled([[parkauto(n, 1), m, { color }]], l, platz, hi ? 25 : 14); tiled([[parkauto(n, 0), m, { color, ab: mobil ? -1 : hi ? 25 : 14 }]], l, platz, hi && !mobil ? 260 : 105); }
  } else LACK.forEach((c, n) => { const l = autos.filter((a) => a[3] === n); if (l.length) tiled([[verbinde(auto(c)), lack]], l, (o, P, E) => { P.set(o[0], -0.06, o[1]); E.y = o[2]; }, 260); });
  // Plakatsäulen mit vier eigenen Plakaten
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const q = cv.getContext('2d'); [['APEX RUSH', 'GRAND PRIX', '#e0263c', '#ffd23a'], ['NEON NIGHTS', 'LIVE AM HAFEN', '#24105a', '#ff5bd0'], ['CAFÉ LUNA', 'FRISCH GEBRÜHT', '#4a2a16', '#ffe0b0'], ['MIDNIGHT DRIFT', 'HEUTE NACHT', '#0b1c2c', '#27e7ff']].forEach(([a, b, bg, fg], k) => { const X = k * 256; q.fillStyle = bg; q.fillRect(X, 0, 256, 512); q.fillStyle = fg; q.globalAlpha = 0.28; for (let i = 0; i < 6; i++) { q.beginPath(); q.moveTo(X, 170 + i * 56); q.lineTo(X + 256, 90 + i * 56); q.lineTo(X + 256, 112 + i * 56); q.lineTo(X, 192 + i * 56); q.fill(); } q.globalAlpha = 1; q.beginPath(); q.arc(X + 128, 285, 62, 0, 7); q.fill(); q.fillStyle = bg; q.beginPath(); q.arc(X + 128, 285, 40, 0, 7); q.fill(); q.fillStyle = fg; q.textAlign = 'center'; q.font = '900 34px system-ui'; q.fillText(a, X + 128, 92, 226); q.font = '700 24px system-ui'; q.fillText(b, X + 128, 446, 226); });
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  if (saeulen.length) tiled([[new T.CylinderGeometry(0.62, 0.62, 2.5, 28, 1, true).translate(0, 1.6, 0), new T.MeshStandardMaterial({ map: t, roughness: 0.55 })], [verbinde([cy(0, 0, 0, 0.7, 0.68, 0.36, '#3d4a44', 20), cy(0, 2.84, 0, 0.74, 0.74, 0.16, '#3d4a44', 20), farbe(new T.SphereGeometry(0.6, 18, 6, 0, 6.3, 0, 1.5).scale(1, 0.55, 1).translate(0, 3, 0), '#3d4a44')]), mat]], saeulen, pos, 200);
}
