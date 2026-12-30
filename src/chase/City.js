import * as THREE from 'three';
import { ABEND } from './Tageslicht.js?v=20261230163028';
import { fotoAn, fotoGlsl, fotoEinbau, fotoKey, fotoLaden, F, Fw } from '../utils/foto.js?v=20261230163028';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { planeNeon, NeonLeben } from './NeonLeben.js?v=20261230163028';
import { FC_SCALE, FC_OFFSET, FC_BOUNDS, G_MAX, fcSampler, groundTexture } from './FollowerChase.js?v=20261230163028';

// Neon-Viertel: eine erfundene Großstadt bei Nacht (Tokio-Stimmung) für die Verfolgungsjagd.
// Alles wird beim Start aus Zufallszahlen (fester Startwert) gebaut – wenige Zeichen-Aufträge:
// Häuser, Gehwege, Laternen und Schilder sind jeweils EIN InstancedMesh.
// Straßen-Raster: N x N Blöcke, dazwischen 18 m breite Straßen (4 Spuren).

export const N = 9;            // Blöcke pro Richtung
export const BLOCK = 72;       // Blockgröße (m)
export const ROAD = 18;        // Straßenbreite (m)
export const PITCH = BLOCK + ROAD;
export const SIZE = N * PITCH + ROAD;   // ganze Stadt (m)
const HALF = SIZE / 2;
export const roadLine = (i) => -HALF + ROAD / 2 + i * PITCH;   // Mitte der i-ten Straße (0..N)
const LAMP_STEP = 30;
// Blöcke mit einer kurvigen S-Straße quer durch (Abkürzung mit engen Kurven – gut zum Driften)
const CURVY = { '1,4': 'x', '5,6': 'z', '7,3': 'x', '3,1': 'z', '6,7': 'x', '2,2': 'x' };

// Fahrbahn der Kurven-Straßen: Asphalt, weiße Randlinien, gelbe Mittellinie (gestrichelt)
let curveTex = null;
function curveRoadTexture() {
  if (curveTex) return curveTex;
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#2a2b31'; x.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 600; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},0.06)`; x.fillRect(Math.random() * 128, Math.random() * 256, 2, 2); }
  x.fillStyle = '#e8e8e8'; x.fillRect(5, 0, 4, 256); x.fillRect(119, 0, 4, 256);
  x.fillStyle = '#f0b400'; x.fillRect(62, 0, 4, 140);
  curveTex = new THREE.CanvasTexture(c);
  curveTex.colorSpace = THREE.SRGBColorSpace; curveTex.wrapT = THREE.RepeatWrapping; curveTex.anisotropy = 8;
  return curveTex;
}

function rng(seed) {
  let s = seed % 2147483647;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

// Leuchtschilder: senkrecht, mit erfundenen Läden (Katakana/Kanji + Leuchtrand)
const SIGNS = [
  ['ラーメン', '#ff2e88'], ['カラオケ', '#27e7ff'], ['ネオン', '#ffd23a'], ['ゲーム', '#7cff4f'],
  ['すし', '#ff7a1a'], ['ホテル', '#b26bff'], ['カフェ', '#ff4d4d'], ['２４時', '#4dd2ff'],
];
const SCREENS = [
  ['APEX RUSH', '#ff2e88', '#27e7ff'], ['NEON COLA', '#ff3b3b', '#ffd23a'], ['ラーメン 24H', '#ffb02e', '#ff2e88'], ['TURBO', '#7cff4f', '#27e7ff'],
];

function signTexture(text, col) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#07060c'; x.fillRect(0, 0, 128, 512);
  x.strokeStyle = col; x.lineWidth = 7; x.shadowColor = col; x.shadowBlur = 18;
  x.strokeRect(10, 10, 108, 492);
  x.fillStyle = '#fff'; x.shadowBlur = 22;
  const chars = [...text];
  const fs = Math.min(92, 440 / chars.length);
  x.font = `900 ${fs}px "Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif`;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  chars.forEach((ch, i) => { x.fillStyle = i % 2 ? '#ffffff' : col; x.fillText(ch, 64, 256 + (i - (chars.length - 1) / 2) * fs * 1.02); });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function screenTexture(text, a, b) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 512, 256);
  g.addColorStop(0, '#0a0418'); g.addColorStop(0.5, a); g.addColorStop(1, '#05030c');
  x.fillStyle = g; x.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 4) { x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(0, y, 512, 2); }
  x.font = '900 70px "Hiragino Sans", "Arial Black", sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.shadowColor = b; x.shadowBlur = 24; x.fillStyle = '#fff';
  x.fillText(text, 256, 128, 480);
  x.strokeStyle = b; x.lineWidth = 6; x.strokeRect(6, 6, 500, 244);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Hausfassaden: Fenster-Raster aus der Weltposition (kein Bild nötig), nachts zufällig erleuchtet;
// Erdgeschoss = helle Läden. Farbe je Haus über instanceColor.
// gemeinsame Bausteine: Läden/Fenster-Farben hängen nur von der Weltposition ab -> die nasse Straße kann sie spiegeln
const FACADE = /* glsl */`
float bH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
vec3 shopCol(float cell, float key) { return bH(vec3(cell, 1.0, key)) < 0.45 ? vec3(1.0, 0.75, 0.45) : bH(vec3(cell, 3.0, key)) < 0.5 ? vec3(0.45, 0.8, 1.0) : vec3(1.0, 0.4, 0.8); }
float shopOn(float cell, float key) { return 0.35 + 0.65 * step(0.22, bH(vec3(cell, 9.0, key))); }
`;
const FKEY = (v) => `floor((${v} + ${(HALF - ROAD / 2).toFixed(1)}) / ${(PITCH / 2).toFixed(1)})`;

export function buildingMaterial(night) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, metalness: 0.05 }), fo = fotoAn('stadt'), fk = fotoKey('stadt');
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = { value: night ? 1 : 0 }; sh.uniforms.uAbend = ABEND;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vWn; flat varying vec3 vOrg;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
  { mat4 im = modelMatrix * instanceMatrix; vWp = (im * vec4(transformed, 1.0)).xyz; vWn = normalize(mat3(im) * objectNormal); vOrg = (im * vec4(0.0, 0.0, 0.0, 1.0)).xyz; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWp; varying vec3 vWn; flat varying vec3 vOrg; uniform float uNight; uniform float uAbend;
#define uNL max(uNight, uAbend)
 ${FACADE}${fo ? fotoGlsl('stadt') : ''}
vec3 winLight; float winGlass;
vec3 hueC(float t) { return 0.5 + 0.5 * cos(6.2832 * (t + vec3(0.0, 0.33, 0.67))); }
float bN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(bH(vec3(i, 1.0)), bH(vec3(i + vec2(1, 0), 1.0)), f.x), mix(bH(vec3(i + vec2(0, 1), 1.0)), bH(vec3(i + vec2(1, 1), 1.0)), f.x), f.y); }
float bandAA(float x, float a, float b, float w) { return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
// Wandbild: 4 Farbreihen, 3 Motive (Berge mit Streifensonne, runde Formen im Raster, Wellen)
vec3 mCol(float k, float i) {
  if (k < 1.0) return i < 1.0 ? vec3(0.93, 0.86, 0.72) : i < 2.0 ? vec3(0.9, 0.46, 0.2) : i < 3.0 ? vec3(0.72, 0.17, 0.16) : i < 4.0 ? vec3(0.1, 0.36, 0.4) : vec3(0.05, 0.13, 0.2);
  if (k < 2.0) return i < 1.0 ? vec3(0.9, 0.9, 0.85) : i < 2.0 ? vec3(0.95, 0.7, 0.2) : i < 3.0 ? vec3(0.2, 0.55, 0.72) : i < 4.0 ? vec3(0.08, 0.28, 0.5) : vec3(0.05, 0.1, 0.22);
  if (k < 3.0) return i < 1.0 ? vec3(0.95, 0.84, 0.78) : i < 2.0 ? vec3(0.93, 0.5, 0.45) : i < 3.0 ? vec3(0.6, 0.24, 0.42) : i < 4.0 ? vec3(0.3, 0.17, 0.42) : vec3(0.12, 0.08, 0.22);
  return i < 1.0 ? vec3(0.92, 0.9, 0.78) : i < 2.0 ? vec3(0.9, 0.62, 0.25) : i < 3.0 ? vec3(0.42, 0.6, 0.35) : i < 4.0 ? vec3(0.13, 0.4, 0.3) : vec3(0.06, 0.18, 0.16);
}
float zack(float x, float s) { float k = floor(x), f = fract(x), a = bH(vec3(k, s, 3.0)), b = bH(vec3(k + 1.0, s, 3.0)); return mix(a, b, f); }
vec3 mural(vec2 q, float ms, float w) {
  float k = floor(fract(ms * 91.7) * 4.0), art = floor(fract(ms * 57.3) * 3.0); vec3 c;
  if (art < 1.0) {
    c = mix(mCol(k, 0.0), mCol(k, 1.0), 0.18 * floor((1.85 - q.y) * 1.6)); vec2 m = q - vec2(0.35, 0.55); float r = length(m), str = 1.0 - step(m.y, 0.1) * bandAA(fract(m.y * 4.5), 0.0, 0.35 - m.y * 0.25, w * 4.5);
    c = mix(c, mCol(k, 1.0), smoothstep(0.85 + w, 0.85 - w, r) * str);
    for (int i = 0; i < 3; i++) { float f = float(i), h = 0.25 - f * 0.52 + (zack(q.x * (0.9 + f * 0.35) + ms * 40.0, f) - 0.5) * (1.25 - f * 0.25), l = zack(q.x * (0.9 + f * 0.35) + ms * 40.0 + 0.12, f) - zack(q.x * (0.9 + f * 0.35) + ms * 40.0, f); c = mix(c, mCol(k, 2.0 + f) * (l > 0.0 ? 1.18 : 0.86), smoothstep(w, -w, q.y - h)); }
  } else if (art < 2.0) {
    vec2 g = q * 1.29 + vec2(40.0, 40.13), z = floor(g), f = fract(g); float h = bH(vec3(z, 5.0)), n = floor(h * 5.0), n2 = mod(n + 1.0 + floor(bH(vec3(z, 6.0)) * 3.99), 5.0), t = bH(vec3(z, 7.0)); if (h * 7.0 - floor(h * 7.0) > 0.5) f.x = 1.0 - f.x; if (h * 13.0 - floor(h * 13.0) > 0.5) f.y = 1.0 - f.y;
    float e = w * 1.3, d = t < 0.4 ? length(f) - 0.98 : t < 0.6 ? length(f - 0.5) - 0.4 : t < 0.8 ? f.x + f.y - 1.0 : max(length(f - vec2(0.5, 0.0)) - 0.49, 0.0 - f.y); c = mix(mCol(k, n), mCol(k, n2), smoothstep(e, -e, d));
    if (t < 0.4) c = mix(c, mCol(k, n), smoothstep(e, -e, length(f) - 0.5)); else if (t < 0.6) c = mix(c, mCol(k, n), smoothstep(e, -e, length(f - 0.5) - 0.17));
  } else {
    c = mCol(k, 0.0); c = mix(c, mCol(k, 1.0), smoothstep(w, -w, length(q - vec2(-0.6, 0.95)) - 0.5));
    for (int i = 0; i < 6; i++) { float f = float(i), top = 0.55 - f * 0.36, x = q.x * 1.15 + mod(f, 2.0) * 0.5; vec2 m = vec2(fract(x) - 0.5, (q.y - top + 0.42) * 1.15); float r = length(m), in1 = smoothstep(0.52 + w, 0.52 - w, m.y > 0.0 ? r : abs(m.x) * 0.99); vec3 s = r > 0.42 ? mCol(k, 0.0) : r > 0.31 ? mCol(k, 3.0) : r > 0.2 ? mCol(k, 2.0) : r > 0.1 ? mCol(k, 0.0) : mCol(k, 1.0); c = mix(c, s, in1); }
  }
  return c;
}
// Blick in ein Zimmer: Sichtstrahl trifft Seitenwand, Decke/Boden oder Rückwand (kein echtes Modell nötig)
vec3 room(vec2 p, vec2 size, float depth, vec3 v, float seed, float shop) {
  float tx = (v.x > 0.0 ? size.x - p.x : p.x) / max(abs(v.x), 1e-3), ty = (v.y > 0.0 ? size.y - p.y : p.y) / max(abs(v.y), 1e-3), tz = depth / max(v.z, 1e-3), t = min(tx, min(ty, tz));
  vec2 h = p + v.xy * t; float d = v.z * t / depth; vec3 c;
  if (t == ty) c = v.y > 0.0 ? vec3(0.62) + 1.5 * bandAA(h.x / size.x, 0.42, 0.58, 0.02) : vec3(0.26, 0.2, 0.16);
  else if (t == tx) c = vec3(0.55, 0.52, 0.5) * (0.8 + 0.2 * step(0.5, fract(d * 3.0)));
  else {
    c = mix(vec3(0.75, 0.7, 0.64), vec3(0.5, 0.6, 0.72), step(0.5, fract(seed * 7.3)));
    if (shop > 0.5) { float sh = step(0.18, fract(h.y / 0.55)), it = bH(vec3(floor(h.x / 0.22), floor(h.y / 0.55), seed)); c = mix(vec3(0.16), mix(vec3(0.9, 0.35, 0.3), mix(vec3(0.3, 0.7, 0.9), vec3(0.95, 0.85, 0.5), step(0.6, it)), step(0.3, it)), sh * step(0.25, it)); }
    else { float f = floor(h.x / 0.85); c *= 1.0 - 0.7 * step(h.y, 0.5 + 1.3 * bH(vec3(f, seed, 2.0))) * step(0.35, bH(vec3(f, seed, 5.0))); }
  }
  return c * (1.15 - 0.6 * d);
}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  winLight = vec3(0.0); winGlass = 0.0; ${fo ? 'fotoWelt(vWp, vWn);' : ''}
  if (abs(vWn.y) < 0.5) {
    bool fx = abs(vWn.x) > 0.5; float a = fx ? vWp.z : vWp.x, y = vWp.y;
    vec3 V = normalize(vWp - cameraPosition), v = vec3(fx ? V.z : V.x, V.y, abs(fx ? V.x : V.z));
    float st = bH(vec3(vOrg.xz * 0.37, 4.0)), pa = fwidth(a), py = fwidth(y), far = smoothstep(0.12, 0.5, max(pa, py)), key = ${FKEY('(fx ? vWp.x : vWp.z)')};
    // Wand: Ziegel, Betonplatten oder Glasfassade (je Haus)
    float n = bN(vec2(a, y) * 0.35), n2 = bN(vec2(a, y) * 3.0); vec3 wall = diffuseColor.rgb;
    ${fo ? `if (uFA > 0.5) { float bk = fract(st * 31.0); float lw = dot(wall, vec3(0.333)); vec3 hue = mix(vec3(1.0), wall / max(lw, 0.05), 0.2) * mix(1.0, 0.5, uNight); wall = mix(vec3(lw) * vec3(1.06, 1.0, 0.9), wall, mix(0.3, 1.0, uNight));   // tags: Putz in echten Farben
      bool zi = st < 0.38 || fract(st * 67.0) > 0.62 && st < 0.74; int nr; if (zi) nr = ${Fw('stadt', ['ziegelrot', 'ziegelhell', 'naturstein', 'ziegelalt', 'ziegeldunkel', 'ziegelgelb', 'ziegelweiss', 'ziegelbraun', 'ziegelfabrik', 'ziegelmuster', 'sandblock', 'sandstein', 'schichtstein', 'klinker'], 'bk')}; else nr = ${Fw('stadt', ['putz', 'beton', 'putzgelb', 'putzblau', 'stuck', 'putzrot', 'betonschicht', 'putzalt', 'betonplatten', 'putz', 'betonrissig', 'stuck', 'betonfassade', 'putzgrob'], 'bk')};
      vec3 mf = fMW[nr]; float ml = dot(mf, vec3(0.333));
      wall = zi ? foto(mix(vec3(ml), mf, 1.15) / ml * clamp(ml * 1.7, 0.13, 0.46) * hue, nr, 2.6, 1.25, 1.7) : foto(wall * 1.25, nr, 4.0, 1.35, 1.6);
      if (!zi && fract(st * 71.0) > 0.5 && far < 0.97) { float ab = smoothstep(0.5, 0.62, bN(vec2(a, y) * 0.23 + st * 90.0) * 0.8 + n2 * 0.2 - y * 0.012) * (1.0 - uNight * 0.5); if (ab > 0.01) { vec3 w0 = fWN; float r0f = fR; vec3 alt = foto(mix(wall * 0.8, fMW[${F('stadt', 'putzkaputt')}] * 1.5, 0.55), ${F('stadt', 'putzkaputt')}, 3.7, 1.0, 1.5); wall = mix(wall, alt, ab); fWN = mix(w0, fWN, ab); fR = mix(r0f, fR, ab); } }   // abgeplatzter Putz
      if (!zi) wall *= 1.0 - 0.45 * (1.0 - bandAA(fract(a / 3.4), 0.008, 0.992, pa / 3.4)) * (1.0 - far);
    } else` : ''}
    if (st < 0.38) { float r0 = floor(y / 0.16); vec2 b = vec2(fract(a / 0.46 + 0.5 * mod(r0, 2.0)), fract(y / 0.16)); float mo = 1.0 - bandAA(b.x, 0.04, 0.97, 0.03) * bandAA(b.y, 0.1, 0.95, 0.06); float bk = fract(st * 31.0); vec3 bd = bk < 0.3 ? vec3(0.36, 0.1, 0.065) : bk < 0.55 ? vec3(0.5, 0.29, 0.13) : bk < 0.75 ? vec3(0.58, 0.45, 0.3) : vec3(0.27, 0.14, 0.11); wall = mix(bd, mix(vec3(0.2, 0.085, 0.06), vec3(0.24, 0.15, 0.1), bk), uNight) * (0.75 + 0.5 * mix(bH(vec3(floor(a / 0.46 + 0.5 * mod(r0, 2.0)), r0, 1.0)), 0.5, far)); wall = mix(wall, vec3(0.17, 0.16, 0.15), mix(mo, 0.15, far)); }
    else { wall *= 1.3; wall *= 1.0 - 0.45 * (1.0 - bandAA(fract(a / 3.4), 0.008, 0.992, pa / 3.4)) * (1.0 - far); }
    wall *= 0.72 + 0.4 * n + 0.18 * n2; wall *= 1.0 - 0.35 * smoothstep(0.55, 0.8, bN(vec2(a * 1.6, y * 0.12))) ;       // Regenschlieren
    float ledge = bandAA(fract(y / 3.2), 0.0, 0.07, py / 3.2 + 0.004); wall *= 1.0 + 0.55 * ledge - 0.4 * bandAA(fract(y / 3.2), 0.93, 1.0, py / 3.2 + 0.004);
    float day = 1.0 - uNight, fy = fract(y / 3.2); vec3 acc = mix(vec3(0.75, 0.72, 0.66), hueC(fract(st * 17.0)), 0.62) * 0.62;     // Zierfarbe je Haus
    wall = mix(wall, acc, day * ledge * 0.85);
    if (day > 0.5 && fract(st * 53.0) > 0.45) wall = mix(wall, acc * (0.85 + 0.25 * n), bandAA(fy, 0.07, 0.27, py / 3.2 + 0.004) * bandAA(fract(a / 3.4), 0.06, 0.94, pa / 3.4 + 0.004) * step(4.2, y) * 0.8);
    if (y < 4.2) {
      float cell = floor(a / 7.0), sx = fract(a / 7.0) * 7.0, aw = pa + 0.01;
      float shop = bandAA(sx, 0.7, 6.3, aw) * bandAA(y, 0.5, 2.9, py + 0.01), fr = shop * (1.0 - bandAA(fract((sx - 0.7) / 1.4), 0.03, 0.97, aw)) ;
      vec3 sc = shopCol(cell, key); float on = shopOn(cell, key);
      vec3 rm = far > 0.97 ? vec3(0.45) : mix(room(vec2(sx, y), vec2(7.0, 3.0), 5.0, v, cell + key * 3.1, 1.0), vec3(0.45), far);
      winLight = sc * rm * shop * (1.0 - fr) * on * (0.18 + 0.85 * uNL); winGlass = shop;
      float sign = bandAA(sx, 0.9, 6.1, aw) * bandAA(y, 3.15, 3.75, py + 0.01);                                      // Leuchtschild über dem Laden
      winLight += mix(sc, sc.zxy, 0.6) * sign * (0.25 + 0.9 * uNL) * on * (0.55 + 0.45 * mix(step(0.4, bH(vec3(floor(a / 0.3), key, 6.0))) * bandAA(y, 3.27, 3.63, 0.02), 0.6, far));
      wall = mix(wall, vec3(0.03), sign);
      if (day > 0.5) {   // gestreifte Markise mit Wellenrand, darunter Schatten
        float hc = bH(vec3(cell, key, 3.0)), lowE = 2.48 - 0.07 * abs(sin(a * 8.976)), awn = bandAA(sx, 0.45, 6.55, aw) * bandAA(y, lowE, 3.1, py + 0.01) * step(0.22, hc), str = mix(smoothstep(-0.12, 0.12, sin(a * 8.976)), 0.5, far);
        wall *= 1.0 - 0.45 * bandAA(y, 1.9, lowE, 0.12) * step(0.22, hc); wall = mix(wall, mix(mix(vec3(0.2), hueC(hc * 3.7), 0.6) * 0.62 + 0.03, vec3(0.74, 0.71, 0.65), str) * (0.72 + 0.5 * (y - 2.48)), awn); winGlass *= 1.0 - awn; winLight *= 1.0 - awn;
        wall = mix(wall, hueC(hc * 3.7) * 0.4, sign * 0.85);
      }
      wall *= mix(1.0, 0.45, bandAA(y, -1.0, 0.35, 0.03));
    } else {
      float glassy = step(0.74, st), cl = floor(a / 1.7), fl = floor(y / 3.2); vec2 f = vec2(fract(a / 1.7), fract(y / 3.2)), e = vec2(pa / 1.7, py / 3.2) + 0.006;
      float lo = mix(0.2, 0.03, glassy), win = bandAA(f.x, lo, 1.0 - lo, e.x) * bandAA(f.y, mix(0.3, 0.1, glassy), mix(0.84, 0.97, glassy), e.y);
      float frame = win * (1.0 - bandAA(f.x, lo + 0.035, 1.0 - lo - 0.035, e.x)) + win * (1.0 - glassy) * bandAA(f.y, 0.62, 0.64, e.y);
      float h = bH(vec3(fl, floor(cl / (glassy > 0.5 ? 2.0 : 1.0)), dot(vOrg.xz, vec2(0.13, 0.071))));
      vec3 wc = h > 0.93 ? vec3(0.5, 0.75, 1.0) : h > 0.88 ? vec3(1.0, 0.45, 0.75) : vec3(1.0, 0.74, 0.44);
      vec3 rm = far > 0.97 || (h < 0.62 && uNight < 0.5) ? vec3(0.42) : mix(room(vec2(fract(a / 3.4) * 3.4, f.y * 3.2), vec2(3.4, 3.2), 4.0, v, h * 57.0, 0.0), vec3(0.42), far);
      float cur = step(0.45, fract(h * 23.0)) * (1.0 - bandAA(f.x, 0.36, 0.64, 0.02)) + step(0.8, fract(h * 41.0)) * step(0.55, f.y); rm = mix(rm, vec3(0.42, 0.36, 0.3) * (0.8 + 0.2 * sin(a * 40.0) * (1.0 - far)), clamp(cur, 0.0, 1.0) * 0.85);   // Vorhänge
      winLight = wc * rm * step(0.62, h) * win * (1.0 - clamp(frame, 0.0, 1.0)) * (0.1 + 0.75 * uNL) * (0.45 + 0.75 * fract(h * 13.7));
      winGlass = win * (1.0 - clamp(frame, 0.0, 1.0));
      winLight += winGlass * step(h, 0.62) * uNL * mix(vec3(0.02, 0.028, 0.055), vec3(0.09, 0.05, 0.1), smoothstep(-0.1, 0.5, v.y) * bN(vec2(a, y) * 0.22));   // dunkle Scheiben spiegeln die Stadt
      // großes Wandbild an manchen Häusern
      float ms = bH(vec3(vOrg.xz * 0.21, 9.0));
      if (day > 0.5 && ms > ${fo ? '0.88' : '0.7'} && (fx ? vWn.x : vWn.z) > 0.0 && y < 20.5) {
        vec2 q = vec2(a - (fx ? vOrg.z : vOrg.x), y - 11.0) / 5.0; float rg = bandAA(y, 4.7, 20.2, py + 0.02); vec3 mc = mural(q, ms, pa * 0.3 + 0.008);
        #ifdef USE_COLOR
        mc = min(mc / max(vColor.rgb, vec3(0.16)), vec3(5.0));   // Hausfarbe herausrechnen, sonst färbt sie das Bild
        #endif
        wall = mix(wall, mc * 0.7 * (0.82 + 0.25 * n2), rg); winGlass *= 1.0 - rg; winLight *= 1.0 - rg;
      }
    }
    ${fo ? `if (uFA > 0.5 && y > 4.2 && far < 0.97) {   // Fenster liegen tief in der Wand: Schatten oben und an der Seite, helle Fensterbank
      float gl2 = step(0.74, st); vec2 f = vec2(fract(a / 1.7), fract(y / 3.2)); float lo = mix(0.2, 0.03, gl2), hi2 = mix(0.84, 0.97, gl2), bo = mix(0.3, 0.1, gl2), nw = 1.0 - far;
      float dt = (hi2 - f.y) * 3.2, ds = (f.x - lo) * 1.7; winLight *= 1.0 - 0.6 * nw * winGlass * (1.0 - smoothstep(0.0, 0.4, dt)); winGlass *= 1.0 - 0.75 * nw * (1.0 - gl2) * max(1.0 - smoothstep(0.05, 0.3, dt), 1.0 - smoothstep(0.04, 0.16, ds));
      if (gl2 < 0.5) { float inx = bandAA(f.x, lo - 0.06, 1.0 - lo + 0.06, pa); wall = mix(wall, vec3(0.5, 0.48, 0.44) * (0.85 + 0.3 * n2), nw * inx * bandAA(f.y, bo - 0.055, bo, py / 3.2 + 0.003)); wall *= 1.0 - 0.5 * nw * inx * bandAA(f.y, bo - 0.12, bo - 0.055, 0.02);
        wall = mix(wall, vec3(0.52, 0.5, 0.46) * (0.85 + 0.3 * n2), nw * inx * bandAA(f.y, hi2, hi2 + 0.06, py / 3.2 + 0.003)); wall *= 1.0 - 0.72 * nw * step(lo, f.x) * step(f.x, 1.0 - lo) * bandAA(f.y, bo, hi2, 0.004) * (1.0 - winGlass); }
    }` : ''}
    vec3 gt = mix(vec3(0.018, 0.024, 0.035), mix(vec3(0.02, 0.09, 0.14), hueC(fract(st * 91.0)) * 0.16, 0.6), day * step(0.74, st) * step(4.2, y));   // getöntes Glas
    diffuseColor.rgb = mix(wall, gt, winGlass * 0.92);
    // buntes Straßenlicht, das unten an die Wände fällt
    winLight += wall * (1.0 - winGlass) * uNL * mix(vec3(1.0, 0.7, 0.5), shopCol(floor(a / 7.0), key), 0.4) * (0.42 * exp(-y / 4.5) + 0.035);
  } else {
    float rk = bH(vec3(vOrg.xz * 0.53, 2.0)); vec2 rg2 = abs(fract(vWp.xz / 1.2) - 0.5); vec3 rf = diffuseColor.rgb * 0.35;
    if (uNight < 0.5) rf = rk < 0.3 ? mix(vec3(0.1, 0.24, 0.05), vec3(0.24, 0.36, 0.09), bN(vWp.xz * 1.7)) : rk < 0.5 ? vec3(0.46, 0.19, 0.11) * (0.8 + 0.3 * step(0.25, fract(vWp.x * 1.6))) : rk < 0.7 ? vec3(0.62, 0.6, 0.55) * (1.0 - 0.3 * smoothstep(0.46, 0.49, max(rg2.x, rg2.y))) : rk < 0.8 ? vec3(0.1, 0.36, 0.5) : rf;
    diffuseColor.rgb = rf * (0.7 + 0.6 * bN(vWp.xz * 0.6));   // Dach: Garten, Ziegel, Platten, blau oder Kies
    ${fo ? `if (uNight < 0.5) diffuseColor.rgb = foto(diffuseColor.rgb, rk < 0.2 ? ${F('stadt', 'gras')} : rk < 0.3 ? ${F('stadt', 'graswild')} : rk < 0.4 ? ${F('stadt', 'dachrot')} : rk < 0.5 ? ${F('stadt', 'terrakotta')} : rk < 0.6 ? ${F('stadt', 'gehweg')} : rk < 0.7 ? ${F('stadt', 'gehweghex')} : rk < 0.8 ? ${F('stadt', 'rasenstein')} : rk < 0.87 ? ${F('stadt', 'bitumen')} : rk < 0.94 ? ${F('stadt', 'kiesel')} : ${F('stadt', 'kies')}, 2.8, 1.0, 1.0);` : ''}
  }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.06, winGlass);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = mix(metalnessFactor, 0.5, winGlass);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += winLight;');
    if (fo) fotoEinbau(sh, 'stadt', { an: '1.0 - winGlass' });
  };
  m.customProgramCacheKey = () => 'cityBuilding8' + fk + (night ? 'N' : 'D');
  return m;
}

// Straßenboden: Asphalt mit Markierungen (Mittellinie, Spuren, Zebrastreifen, Haltelinien)
// und Lichtkegeln der Laternen – alles aus der Weltposition berechnet.
// Scheinwerfer des Spielers (x, z, Richtung x, Richtung z) – Pursuit.js setzt sie jedes Bild
export const carBeam = { value: new THREE.Vector4(0, 0, 0, 0) };
function groundMaterial(night) {
  const m = new THREE.MeshStandardMaterial({ color: '#2a2c33', roughness: night ? 0.5 : 0.9, metalness: night ? 0.05 : 0 }), fo = fotoAn('stadt'), fk = fotoKey('stadt');
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = { value: night ? 1 : 0 }; sh.uniforms.uBeam = carBeam;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWp; uniform float uNight; uniform vec4 uBeam; vec3 poolLight, wetLight; float markRough; ${FACADE}${fo ? fotoGlsl('stadt') : ''}
float gH(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float gN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gH(i), gH(i + vec2(1, 0)), f.x), mix(gH(i + vec2(0, 1)), gH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  {
    const float H = ${HALF.toFixed(1)}, P = ${PITCH.toFixed(1)}, R = ${ROAD.toFixed(1)};
    vec2 q = vWp.xz + H - R * 0.5;                  // 0 = Mitte der ersten Straße
    vec2 k = q - P * floor(q / P + 0.5);             // Abstand zur nächsten Straßenmitte (x: senkrechte, z: waagrechte Straße)
    vec2 ak = abs(k);
    bool onX = ak.x < R * 0.5, onZ = ak.y < R * 0.5;  // auf senkrechter / waagrechter Straße
    float mark = 0.0;
    // Fahrbahn: senkrecht (entlang z) wenn onX und nicht in Kreuzung
    if (onX && !onZ) {
      float along = vWp.z;
      mark += step(ak.x, 0.09) * step(0.5, fract(along / 6.0));                     // Mittellinie gestrichelt
      mark += step(abs(ak.x - 4.4), 0.07) * step(0.55, fract(along / 4.0));          // Spurlinien
      float dz = ak.y - R * 0.5;                                                     // Abstand zur Kreuzung
      mark += step(dz, 4.0) * step(0.6, dz) * step(0.5, fract(vWp.x / 1.2)) * step(ak.x, R * 0.5 - 0.6);   // Zebrastreifen
      mark += step(abs(dz - 5.0), 0.25) * step(0.3, k.x * sign(-k.y) + 0.3) * step(ak.x, R * 0.5 - 0.6); // Haltelinie
    } else if (onZ && !onX) {
      float along = vWp.x;
      mark += step(ak.y, 0.09) * step(0.5, fract(along / 6.0));
      mark += step(abs(ak.y - 4.4), 0.07) * step(0.55, fract(along / 4.0));
      float dx = ak.x - R * 0.5;
      mark += step(dx, 4.0) * step(0.6, dx) * step(0.5, fract(vWp.z / 1.2)) * step(ak.y, R * 0.5 - 0.6);
      mark += step(abs(dx - 5.0), 0.25) * step(0.3, k.y * sign(k.x) + 0.3) * step(ak.y, R * 0.5 - 0.6);
    }
    mark = clamp(mark, 0.0, 1.0) * (0.75 + 0.25 * gN(vWp.xz * 1.7));            // abgefahrene Farbe
    float n = gN(vWp.xz * 0.35) * 0.6 + gN(vWp.xz * 3.1) * 0.4;
    diffuseColor.rgb *= 0.75 + 0.45 * n;
    ${fo ? `fotoWelt(vWp, vec3(0.0, 1.0, 0.0)); diffuseColor.rgb = fotoNatur(diffuseColor.rgb, ${F('stadt', 'asphalt')}, 4.2, 1.0, 0.8);` : ''}
    // nasse Stellen (glänzen im Neonlicht)
    float wet = uNight * smoothstep(0.55, 0.7, gN(vWp.xz * 0.06 + 3.0));
    diffuseColor.rgb *= 1.0 - wet * 0.35;
    markRough = wet;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85), mark);
    // Laternen: alle ${LAMP_STEP} m an beiden Straßenrändern -> warme Lichtkegel
    poolLight = vec3(0.0); wetLight = vec3(0.0);
    if (uNight > 0.5) {
      float best = 0.0;
      if (onX || ak.x < R * 0.5 + 3.0) { float d1 = ak.x - (R * 0.5 - 0.8); float zz = vWp.z - ${LAMP_STEP}.0 * floor(vWp.z / ${LAMP_STEP}.0 + 0.5); best = max(best, exp(-(d1 * d1 + zz * zz) / 55.0)); }
      if (onZ || ak.y < R * 0.5 + 3.0) { float d1 = ak.y - (R * 0.5 - 0.8); float xx = vWp.x - ${LAMP_STEP}.0 * floor(vWp.x / ${LAMP_STEP}.0 + 0.5); best = max(best, exp(-(d1 * d1 + xx * xx) / 55.0)); }
      poolLight = vec3(1.0, 0.78, 0.5) * best * 0.7;
      // Scheinwerfer-Kegel auf der Straße
      vec2 bd = vWp.xz - uBeam.xy; float bf = dot(bd, uBeam.zw), bl = bd.x * uBeam.w - bd.y * uBeam.z, bw = 0.55 + max(bf, 0.0) * 0.2;
      float beam = smoothstep(1.8, 6.0, bf) * exp(-max(bf, 0.0) / 17.0) * (exp(-pow((bl - 0.65) / bw, 2.0)) + exp(-pow((bl + 0.65) / bw, 2.0)));
      poolLight += vec3(0.95, 0.97, 1.0) * beam * 0.75;
      // Läden und Fenster spiegeln sich auf der feuchten Straße: Strahl bis zur Hauswand rechnen, dort Farbe holen
      vec3 V = normalize(vWp - cameraPosition); float rip = gN(vWp.xz * 1.9) - 0.5, rip2 = gN(vWp.xz * 1.9 + 40.0) - 0.5, D = R * 0.5 + 4.75, rough = mix(0.16, 0.025, wet);
      vec3 rr = normalize(vec3(V.x + rip * rough, -V.y, V.z + rip2 * rough)); float t = 1e4, al = 0.0, key = 0.0, gap = 0.0;
      if (ak.x < D && abs(rr.x) > 1e-3) { float t1 = (sign(rr.x) * D - k.x) / rr.x; t = t1; al = vWp.z + rr.z * t1; float pl = vWp.x + rr.x * t1 + sign(rr.x) * 0.5; key = ${FKEY('pl')}; }
      if (ak.y < D && abs(rr.z) > 1e-3) { float t2 = (sign(rr.z) * D - k.y) / rr.z; if (t2 < t) { t = t2; al = vWp.x + rr.x * t2; float pl = vWp.z + rr.z * t2 + sign(rr.z) * 0.5; key = ${FKEY('pl')}; } }
      if (t < 160.0) {
        float q2 = al + H - R * 0.5, g2 = abs(q2 - P * floor(q2 / P + 0.5)); gap = smoothstep(D - 1.0, D + 1.0, g2);
        float hy = vWp.y + rr.y * t, bl2 = 0.35 + t * mix(0.05, 0.015, wet), sx = fract(al / 7.0) * 7.0;
        vec3 c = shopCol(floor(al / 7.0), key) * shopOn(floor(al / 7.0), key) * smoothstep(0.7 - bl2, 0.7 + bl2, sx) * (1.0 - smoothstep(6.3 - bl2, 6.3 + bl2, sx)) * smoothstep(0.5 - bl2, 0.5 + bl2, hy) * (1.0 - smoothstep(3.6 - bl2, 3.6 + bl2, hy)) * 0.75;
        c += vec3(1.0, 0.72, 0.45) * step(0.7, bH(vec3(floor(al / 1.7), floor(hy / 3.2), key))) * step(4.2, hy) * exp(-hy / 25.0) * 0.12;
        wetLight = c * gap * (0.04 + 0.96 * pow(1.0 - clamp(-V.y, 0.0, 1.0), 4.0)) * mix(0.35, 1.0, wet) * exp(-t / 90.0);
      }
    }
  }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.08, markRough);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  { vec3 pl = poolLight * diffuseColor.rgb * 6.0; pl /= 1.0 + 1.5 * max(pl.r, max(pl.g, pl.b)); totalEmissiveRadiance += pl + wetLight; }   // weiche Grenze: weiße Striche dürfen nicht blenden');
    if (fo) fotoEinbau(sh, 'stadt', { an: '1.0 - 0.8 * markRough', glanz: false });
  };
  m.customProgramCacheKey = () => 'cityGround3' + fk + (night ? 'N' : 'D');
  return m;
}

// Gehweg: Platten mit Fugen, Flecken und Lichtkegel der Laternen
function sidewalkMaterial(night) {
  const m = new THREE.MeshStandardMaterial({ color: '#7a7873', roughness: 0.8 }), fo = fotoAn('stadt'), fk = fotoKey('stadt');
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vWp = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; vec3 swL; ${FACADE}${fo ? fotoGlsl('stadt') : ''}`).replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 g = vWp.xz / 0.8, f = fract(g), w = fwidth(g) + 0.02; float far = smoothstep(0.2, 0.7, max(w.x, w.y)), jo = max(1.0 - smoothstep(0.0, w.x, min(f.x, 1.0 - f.x)), 1.0 - smoothstep(0.0, w.y, min(f.y, 1.0 - f.y)));
        diffuseColor.rgb *= (0.78 + 0.35 * mix(bH(vec3(floor(g), 1.0)), 0.5, far)) * (1.0 - 0.5 * jo * (1.0 - far));
        ${fo ? `fotoWelt(vWp, cross(dFdx(vWp), dFdy(vWp))); if (uFA > 0.5) diffuseColor.rgb = foto(vec3(0.2, 0.19, 0.18), ${F('stadt', 'platten')}, 2.6, 1.0, 1.2);` : ''}
        const float P = ${PITCH.toFixed(1)}, R = ${ROAD.toFixed(1)}, L = ${LAMP_STEP}.0; vec2 q = vWp.xz + ${HALF.toFixed(1)} - R * 0.5, ak = abs(q - P * floor(q / P + 0.5)), z = vWp.xz - L * floor(vWp.xz / L + 0.5);
        float b = max(exp(-(pow(ak.x - R * 0.5 + 0.8, 2.0) + z.y * z.y) / 55.0), exp(-(pow(ak.y - R * 0.5 + 0.8, 2.0) + z.x * z.x) / 55.0)), e = min(abs(ak.x - R * 0.5 - 4.75), abs(ak.y - R * 0.5 - 4.75));
        swL = ${night ? '1.0' : '0.0'} * diffuseColor.rgb * (vec3(1.0, 0.78, 0.5) * b * 1.7 + vec3(0.9, 0.62, 0.6) * exp(-e / 2.2) * 0.8); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += swL;');
    if (fo) fotoEinbau(sh, 'stadt');
  };
  m.customProgramCacheKey = () => 'citySide' + fk + (night ? 'N' : 'D');
  return m;
}

export class City {
  constructor({ night = true, seed = 4242, follower = null, quality = 'high' } = {}) {
    this.fotos = fotoLaden('stadt', quality); this.group = new THREE.Group();
    this.group.name = 'City';
    this.night = night;
    this.kind = follower ? 'follower' : 'neon';
    this.boxes = [];              // Kollision: {x0, x1, z0, z1}
    this.grid = new Map();        // 30-m-Zellen -> Liste von Boxen
    this.cover = [];              // Unterführungen (Hubschrauber sieht dich dort nicht)
    this.walls = [];              // schräge Wände (Leitplanken der Kurven-Straßen): {ax, az, bx, bz}
    this.wgrid = new Map();
    this.curves = [];             // Kurven-Straßen durch Blöcke: { pts, RW }
    this.obstacles = [];          // Baustellen / Laster auf der Straße (für Verkehr + Polizei)
    const r = rng(seed);
    if (follower) {
      this.plazas = []; this.alleys = [];
      this.#followerCity(follower);
      this.#roadworks(r);
      this.#lamps();
      this.#edges(false);
      this.#viaduct();
      return;
    }
    this.#ground(night);
    this.#blocks(r);
    this.#roadworks(r);
    this.#lamps();
    this.#edges();
    this.#viaduct();
    this.#signs(r);
    const L = planeNeon(this, BLOCK / 2); for (const b of L.fest) this.#addBox(...b).h = 1.9; this.leben = new NeonLeben(this, L, quality, ROAD, PITCH, N, roadLine);
  }

  // ------------------------------------------------------------ Follower City (Insel-Stadt)
  // Straßen-Raster liegt über der Stadt: auf den Inseln schneidet es sich durch (alles unter 9 m
  // wird in der Fahrbahn ausgeblendet -> höhere Häuser werden zu Durchfahrten), übers Wasser als Brücke.
  #followerCity(fc) {
    // Meer
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(SIZE + 2400, SIZE + 2400).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#1d5f86', roughness: 0.12, metalness: 0.35 }));
    sea.position.y = -1.3;
    sea.name = 'Sea';
    this.group.add(sea);
    // Fahrbahnen (gleiches Straßen-Material wie im Neon-Viertel, mit Markierungen) + Brückenplatte
    const road = groundMaterial(false), deckMat = new THREE.MeshStandardMaterial({ color: '#8a8d95', roughness: 0.9 });
    const strips = [], decks = [];
    for (let i = 0; i <= N; i++) {
      const c = roadLine(i);
      strips.push(new THREE.PlaneGeometry(ROAD, SIZE).rotateX(-Math.PI / 2).translate(c, 0.03, 0));
      strips.push(new THREE.PlaneGeometry(SIZE, ROAD).rotateX(-Math.PI / 2).translate(0, 0.031, c));
      decks.push(new THREE.BoxGeometry(ROAD + 1, 1.4, SIZE).translate(c, -0.68, 0));
      decks.push(new THREE.BoxGeometry(SIZE, 1.4, ROAD + 1).translate(0, -0.69, c));
    }
    const rm = new THREE.Mesh(mergeGeometries(strips), road);
    rm.receiveShadow = true; rm.name = 'CityGround';
    const dm = new THREE.Mesh(mergeGeometries(decks), deckMat);
    dm.receiveShadow = true;
    this.group.add(rm, dm);

    // Stadt-Modell: skaliert, Inseln auf Straßenhöhe gezogen, Fahrbahn freigeschnitten
    const holder = new THREE.Group();
    holder.scale.setScalar(FC_SCALE);
    holder.position.set(FC_OFFSET.x, 0, FC_OFFSET.z);
    const city = fc.model.clone();
    holder.add(city);
    this.group.add(holder);
    const gTex = groundTexture(fc.G);
    const { MX0, MX1, MZ0, MZ1 } = FC_BOUNDS;
    const vert = (sh) => {
      sh.uniforms.uFcG = { value: gTex };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uFcG; varying vec3 vFcP;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
  transformed.y -= texture2D(uFcG, vec2((transformed.x - (${MX0.toFixed(1)})) / ${(MX1 - MX0).toFixed(1)}, (transformed.z - (${MZ0.toFixed(1)})) / ${(MZ1 - MZ0).toFixed(1)})).r * ${G_MAX.toFixed(2)};`)
        .replace('#include <project_vertex>', '#include <project_vertex>\n  vFcP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vFcP;')
        .replace('void main() {', `void main() {
  {
    vec2 q = vFcP.xz + ${HALF.toFixed(1)} - ${(ROAD / 2).toFixed(1)};
    vec2 k = abs(q - ${PITCH.toFixed(1)} * floor(q / ${PITCH.toFixed(1)} + 0.5));
    bool inside = abs(vFcP.x) < ${(HALF + 2).toFixed(1)} && abs(vFcP.z) < ${(HALF + 2).toFixed(1)};
    if (inside && min(k.x, k.y) < ${(ROAD / 2 + 1.2).toFixed(1)} && vFcP.y < 9.0) discard;
  }`);
    };
    const patched = new Map();
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = vert;
    depth.customProgramCacheKey = () => 'fcChaseDepth';
    city.traverse((m) => {
      if (!m.isMesh) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const out = mats.map((mat) => {
        if (!patched.has(mat.uuid)) {
          const nm = mat.clone();
          nm.onBeforeCompile = vert;
          nm.customProgramCacheKey = () => 'fcChase';
          patched.set(mat.uuid, nm);
        }
        return patched.get(mat.uuid);
      });
      m.material = Array.isArray(m.material) ? out : out[0];
      m.customDepthMaterial = depth;

    });
    this.fcMats = [...patched.values()];

    // Kollision aus der Höhenkarte: Häuser (> 1,4 m über dem Boden) und Wasser; die Fahrbahn ist immer frei
    const at = fcSampler(fc);
    this.fcAt = at;
    this.#chunkCity(city, at);
    const C = 1, n = Math.ceil(SIZE / C);
    const kind = new Uint8Array(n * n);   // 0 frei, 1 Haus, 2 Wasser, 3 Durchfahrt (Fahrbahn unter einem Haus)
    for (let zi = 0; zi < n; zi++) for (let xi = 0; xi < n; xi++) {
      const x = -HALF + (xi + 0.5) * C, z = -HALF + (zi + 0.5) * C;
      const qx = x + HALF - ROAD / 2, qz = z + HALF - ROAD / 2;
      const kx = Math.abs(qx - PITCH * Math.floor(qx / PITCH + 0.5)), kz = Math.abs(qz - PITCH * Math.floor(qz / PITCH + 0.5));
      const h = at(x, z);
      if (Math.min(kx, kz) < ROAD / 2 + 0.4) { kind[zi * n + xi] = h != null && h > 11 ? 3 : 0; continue; }
      kind[zi * n + xi] = h == null ? 2 : h > 1.4 ? 1 : 0;
    }
    // Brückengeländer: wo neben der Fahrbahn Wasser ist
    const rails = [], mtx = new THREE.Matrix4();
    const inCross = (v) => { const q = v + HALF - ROAD / 2, k = Math.abs(q - PITCH * Math.floor(q / PITCH + 0.5)); return k < ROAD / 2 + 1; };
    for (let i = 0; i <= N; i++) for (let t = -HALF + 1.5; t < HALF; t += 3) {
      if (inCross(t)) continue;
      const c = roadLine(i);
      for (const side of [-1, 1]) {
        const o = c + side * (ROAD / 2 + 2);
        if (at(o, t) == null) rails.push([c + side * (ROAD / 2 + 0.25), t, 0]);
        if (at(t, o) == null) rails.push([t, c + side * (ROAD / 2 + 0.25), 1]);
      }
    }
    if (rails.length) {
      const post = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 1.0, 3.02).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#d9dde4', roughness: 0.6 }), rails.length);
      const band = new THREE.InstancedMesh(new THREE.BoxGeometry(0.38, 0.12, 3.02).translate(0, 0.82, 0), new THREE.MeshStandardMaterial({ color: '#ff2e88', emissive: '#ff2e88', emissiveIntensity: 0.6 }), rails.length);
      rails.forEach(([x, z, ax], k) => { mtx.makeRotationY(ax ? Math.PI / 2 : 0).setPosition(x, 0, z); post.setMatrixAt(k, mtx); band.setMatrixAt(k, mtx); });
      post.receiveShadow = true;
      this.group.add(post, band);
    }
    // gleiche Zellen zu Rechtecken zusammenfassen (Zeilen-Stücke, dann nach unten verlängern)
    const runs = new Map();   // "x0,x1,kind" -> offenes Rechteck
    const flush = (r) => {
      const b = { x0: -HALF + r.x0 * C, x1: -HALF + r.x1 * C, z0: -HALF + r.z0 * C, z1: -HALF + r.z1 * C };
      if (r.k === 3) { this.cover.push(b); return; }
      this.#addBox(b.x0, b.x1, b.z0, b.z1);
      if (r.k === 2) this.boxes[this.boxes.length - 1].w = true;
    };
    for (let zi = 0; zi <= n; zi++) {
      const seen = new Set();
      if (zi < n) for (let xi = 0; xi < n;) {
        const k = kind[zi * n + xi];
        if (!k) { xi++; continue; }
        let x1 = xi; while (x1 < n && kind[zi * n + x1] === k) x1++;
        const key = xi + ',' + x1 + ',' + k;
        seen.add(key);
        if (runs.has(key)) runs.get(key).z1 = zi + 1;
        else runs.set(key, { x0: xi, x1, z0: zi, z1: zi + 1, k });
        xi = x1;
      }
      for (const [key, r] of runs) if (!seen.has(key)) { flush(r); runs.delete(key); }
    }
  }

  // ------------------------------------------------------------ Kollision
  #addBox(x0, x1, z0, z1) {
    const b = { x0, x1, z0, z1, h: 3 };
    this.boxes.push(b);
    for (let gx = Math.floor(x0 / 30); gx <= Math.floor(x1 / 30); gx++)
      for (let gz = Math.floor(z0 / 30); gz <= Math.floor(z1 / 30); gz++) {
        const k = gx * 1000 + gz;
        if (!this.grid.has(k)) this.grid.set(k, []);
        this.grid.get(k).push(b);
      }
    return b;
  }

  // Höhe des höchsten Dachs an dieser Stelle (0 = Straße) – für den Hubschrauber
  roofAt(x, z) {
    let y = 0;
    for (const b of this.near(x, z)) if (!b.w && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) {
      y = Math.max(y, b.h);
      if (b.h2) { const u = Math.abs(x - (b.x0 + b.x1) / 2) / (b.x1 - b.x0), v = Math.abs(z - (b.z0 + b.z1) / 2) / (b.z1 - b.z0); if (u < 0.31 && v < 0.31) y = Math.max(y, b.h2); }
    }
    if (this.train && Math.abs(x - this.train.x) < 6.2 && Math.abs(z) < this.train.len / 2) y = Math.max(y, 11.4);
    return y;
  }

  // Kreis (Figur, Unfallauto) aus Häusern und Leitplanken schieben -> { nx, nz, depth } oder null
  push(x, z, r) {
    for (const b of this.near(x, z)) {
      const px = Math.max(b.x0, Math.min(x, b.x1)), pz = Math.max(b.z0, Math.min(z, b.z1)), dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d > 1e-4) return { nx: dx / d, nz: dz / d, depth: r - d };
      const o = [x - b.x0, b.x1 - x, z - b.z0, b.z1 - z], m = Math.min(...o), i = o.indexOf(m);
      return { nx: [-1, 1, 0, 0][i], nz: [0, 0, -1, 1][i], depth: m + r };
    }
    for (const w of this.nearWalls(x, z)) {
      const ex = w.bx - w.ax, ez = w.bz - w.az, t = Math.max(0, Math.min(1, ((x - w.ax) * ex + (z - w.az) * ez) / (ex * ex + ez * ez))), dx = x - w.ax - ex * t, dz = z - w.az - ez * t, d = Math.hypot(dx, dz);
      if (d < r && d > 1e-4) return { nx: dx / d, nz: dz / d, depth: r - d };
    }
    return null;
  }

  near(x, z) {
    return this.grid.get(Math.floor(x / 30) * 1000 + Math.floor(z / 30)) || [];
  }

  #addWall(ax, az, bx, bz) {
    const w = { ax, az, bx, bz };
    this.walls.push(w);
    for (let gx = Math.floor(Math.min(ax, bx) / 30); gx <= Math.floor(Math.max(ax, bx) / 30); gx++)
      for (let gz = Math.floor(Math.min(az, bz) / 30); gz <= Math.floor(Math.max(az, bz) / 30); gz++) {
        const k = gx * 1000 + gz;
        if (!this.wgrid.has(k)) this.wgrid.set(k, []);
        this.wgrid.get(k).push(w);
      }
  }

  nearWalls(x, z) {
    return this.wgrid.get(Math.floor(x / 30) * 1000 + Math.floor(z / 30)) || [];
  }

  // ist hier Platz (für die KI)? pad = Sicherheitsabstand
  isFree(x, z, pad = 1.5) {
    for (const b of this.near(x, z)) if (x > b.x0 - pad && x < b.x1 + pad && z > b.z0 - pad && z < b.z1 + pad) return false;
    for (const w of this.nearWalls(x, z)) {
      const ex = w.bx - w.ax, ez = w.bz - w.az, t = Math.max(0, Math.min(1, ((x - w.ax) * ex + (z - w.az) * ez) / (ex * ex + ez * ez)));
      if (Math.hypot(x - w.ax - ex * t, z - w.az - ez * t) < pad) return false;
    }
    return true;
  }

  // in einer Kurven-Straße? -> { c, k } (Kurve, nächster Punkt)
  curveAt(x, z) {
    for (const c of this.curves) {
      if (x < c.x0 || x > c.x1 || z < c.z0 || z > c.z1) continue;
      let bk = -1, bd = 1e9;
      for (let k = 0; k < c.pts.length; k++) { const d = (c.pts[k].x - x) ** 2 + (c.pts[k].y - z) ** 2; if (d < bd) { bd = d; bk = k; } }
      if (bd < (c.RW / 2 + 2) ** 2) return { c, k: bk };
    }
    return null;
  }

  // Auto gegen Häuser: zwei Kreise (vorne/hinten), Aufprall wie an der Leitplanke
  collide(ph) {
    let hit = 0;
    const f = ph.forward;
    for (const off of [1.5, -1.5]) {
      const cx = ph.position.x + f.x * off, cz = ph.position.z + f.z * off, R = 1.05;
      for (const b of this.near(cx, cz)) {
        const px = Math.max(b.x0, Math.min(cx, b.x1)), pz = Math.max(b.z0, Math.min(cz, b.z1));
        let dx = cx - px, dz = cz - pz, d = Math.hypot(dx, dz);
        if (d >= R) continue;
        if (d < 1e-4) {   // Mittelpunkt im Haus: kürzester Weg hinaus
          const o = [cx - b.x0, b.x1 - cx, cz - b.z0, b.z1 - cz], m = Math.min(...o), i = o.indexOf(m);
          dx = [-1, 1, 0, 0][i]; dz = [0, 0, -1, 1][i]; d = 0;
          ph.position.x += dx * (m + R); ph.position.z += dz * (m + R);
        } else {
          dx /= d; dz /= d;
          ph.position.x += dx * (R - d); ph.position.z += dz * (R - d);
        }
        const into = -(ph.velocity.x * dx + ph.velocity.z * dz);
        if (into > 0) {
          ph.velocity.x += dx * into * 1.25; ph.velocity.z += dz * into * 1.25;
          ph.velocity.multiplyScalar(Math.max(0.5, 1 - into * 0.025));
          hit = Math.max(hit, into);
          // an der Wand ausrichten
          const tx = -dz, tz = dx, ty = Math.atan2(tx, tz);
          const dir = Math.cos(ph.yaw - ty) >= 0 ? ty : ty + Math.PI;
          ph.yaw += Math.atan2(Math.sin(dir - ph.yaw), Math.cos(dir - ph.yaw)) * 0.12;
        }
        ph.speed = ph.velocity.dot(ph.forward);
      }
      for (const w of this.nearWalls(cx, cz)) {
        const ex = w.bx - w.ax, ez = w.bz - w.az, t = Math.max(0, Math.min(1, ((cx - w.ax) * ex + (cz - w.az) * ez) / (ex * ex + ez * ez)));
        let dx = cx - (w.ax + ex * t), dz = cz - (w.az + ez * t);
        const d = Math.hypot(dx, dz);
        if (d >= R || d < 1e-4) continue;
        dx /= d; dz /= d;
        ph.position.x += dx * (R - d); ph.position.z += dz * (R - d);
        const into = -(ph.velocity.x * dx + ph.velocity.z * dz);
        if (into > 0) {
          ph.velocity.x += dx * into * 1.2; ph.velocity.z += dz * into * 1.2;
          ph.velocity.multiplyScalar(Math.max(0.6, 1 - into * 0.02));
          hit = Math.max(hit, into);
          const ty = Math.atan2(-dz, dx), dir = Math.cos(ph.yaw - ty) >= 0 ? ty : ty + Math.PI;
          ph.yaw += Math.atan2(Math.sin(dir - ph.yaw), Math.cos(dir - ph.yaw)) * 0.15;
        }
        ph.speed = ph.velocity.dot(ph.forward);
      }
    }
    ph.wallHit = Math.max(ph.wallHit || 0, hit);
    return hit;
  }

  // Stadt beim Laden aufräumen und in Stücke teilen (dauert am Anfang etwas, läuft dann flüssiger):
  // weg: alles unter Wasser, Insel-Unterseiten, alles was in der Fahrbahn sowieso ausgeblendet wird.
  // Stücke à ~85 m: nur sichtbare/nahe werden gezeichnet, Schatten nur in der Nähe.
  #chunkCity(root, at) {
    const S = FC_SCALE, ox = FC_OFFSET.x, oz = FC_OFFSET.z, gm = at.groundModel, CH = 25;
    const corr = (x, z) => {
      if (Math.abs(x) > HALF + 2 || Math.abs(z) > HALF + 2) return false;
      const qx = x + HALF - ROAD / 2, qz = z + HALF - ROAD / 2;
      return Math.min(Math.abs(qx - PITCH * Math.floor(qx / PITCH + 0.5)), Math.abs(qz - PITCH * Math.floor(qz / PITCH + 0.5))) < ROAD / 2 + 1.2;
    };
    const meshes = [];
    root.traverse((m) => { if (m.isMesh && m.geometry.index) meshes.push(m); });
    this.chunks = [];
    let kept = 0, dropped = 0;
    const vx = [0, 0, 0], vy = [0, 0, 0], vz = [0, 0, 0];
    for (const m of meshes) {
      const g = m.geometry, P = g.attributes.position, A = g.index.array, buckets = new Map();
      for (let t = 0; t < A.length; t += 3) {
        let wy0 = 1e9, wy1 = -1e9, allCorr = true;
        for (let k = 0; k < 3; k++) {
          const v = A[t + k], mx = P.getX(v), my = P.getY(v), mz = P.getZ(v);
          vx[k] = mx; vy[k] = my; vz[k] = mz;
          const wy = (my - gm(mx, mz)) * S;
          if (wy < wy0) wy0 = wy; if (wy > wy1) wy1 = wy;
          if (allCorr && !corr(mx * S + ox, mz * S + oz)) allCorr = false;
        }
        if (wy1 < -1.4 || (allCorr && wy1 < 9)) { dropped++; continue; }
        if (wy1 < 0.6) {   // nach unten zeigende Flächen am Boden (Inselboden von unten)
          const ax = vx[1] - vx[0], ay = vy[1] - vy[0], az = vz[1] - vz[0], bx = vx[2] - vx[0], by = vy[2] - vy[0], bz = vz[2] - vz[0];
          const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
          if (ny < -0.5 * Math.hypot(nx, ny, nz)) { dropped++; continue; }
        }
        const cx = (vx[0] + vx[1] + vx[2]) / 3, cz = (vz[0] + vz[1] + vz[2]) / 3;
        const key = Math.floor(cx / CH) * 1000 + Math.floor(cz / CH);
        let b = buckets.get(key);
        if (!b) buckets.set(key, b = { idx: [], x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 });
        for (let k = 0; k < 3; k++) {
          b.idx.push(A[t + k]);
          if (vx[k] < b.x0) b.x0 = vx[k]; if (vx[k] > b.x1) b.x1 = vx[k];
          if (vy[k] < b.y0) b.y0 = vy[k]; if (vy[k] > b.y1) b.y1 = vy[k];
          if (vz[k] < b.z0) b.z0 = vz[k]; if (vz[k] > b.z1) b.z1 = vz[k];
        }
        kept++;
      }
      for (const b of buckets.values()) {
        const geo = new THREE.BufferGeometry();
        for (const [name, attr] of Object.entries(g.attributes)) geo.setAttribute(name, attr);   // gleiche Daten, nur eigener Index
        geo.setIndex(new THREE.BufferAttribute(new Uint32Array(b.idx), 1));
        const c = new THREE.Vector3((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
        geo.boundingSphere = new THREE.Sphere(c, Math.hypot(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0) / 2 + 1.6);
        const mesh = new THREE.Mesh(geo, m.material);
        mesh.receiveShadow = m.receiveShadow;
        mesh.castShadow = m.castShadow;
        mesh.customDepthMaterial = m.customDepthMaterial;
        mesh.matrixAutoUpdate = false;
        m.parent.add(mesh);
        this.chunks.push({ mesh, x: c.x * S + ox, z: c.z * S + oz, r: geo.boundingSphere.radius * S, shadow: m.castShadow });
      }
      m.removeFromParent();
    }
    this.chunkStats = { kept, dropped, chunks: this.chunks.length };
    this.far = 520;
    this.cullT = 0;
  }

  // nur zeichnen, was nah genug ist; Schatten nur ganz in der Nähe
  #cull(cam) {
    const far = this.far, sh = 170;
    for (const ch of this.chunks) {
      const d = Math.hypot(ch.x - cam.x, ch.z - cam.z) - ch.r;
      ch.mesh.visible = d < far;
      ch.mesh.castShadow = ch.shadow && d < sh;
    }
  }

  // Sichtlinie (2D): blockiert ein Haus die Strecke a -> b?
  sees(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    const steps = Math.ceil(len / 25);
    const seen = new Set();
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, x = ax + dx * t, z = az + dz * t;
      for (const b of this.near(x, z)) {
        if (seen.has(b) || b.w) continue;
        seen.add(b);
        // Segment gegen Rechteck (Slab-Test)
        let t0 = 0, t1 = 1;
        for (const [p, d, lo, hi] of [[ax, dx, b.x0, b.x1], [az, dz, b.z0, b.z1]]) {
          if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) { t0 = 2; break; } continue; }
          let u0 = (lo - p) / d, u1 = (hi - p) / d;
          if (u0 > u1) [u0, u1] = [u1, u0];
          t0 = Math.max(t0, u0); t1 = Math.min(t1, u1);
          if (t0 > t1) break;
        }
        if (t0 <= t1 && t0 <= 1) return false;
      }
    }
    return true;
  }

  underCover(x, z) {
    return this.cover.some((c) => x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1);
  }

  // nächste Kreuzung (Raster-Index)
  nodeAt(x, z) {
    const i = Math.max(0, Math.min(N, Math.round((x + HALF - ROAD / 2) / PITCH)));
    const j = Math.max(0, Math.min(N, Math.round((z + HALF - ROAD / 2) / PITCH)));
    return [i, j];
  }

  // ------------------------------------------------------------ Aufbau
  #ground(night) {
    const g = new THREE.PlaneGeometry(SIZE + 600, SIZE + 600, 24, 24);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, groundMaterial(night));
    m.position.y = 0.005;
    m.receiveShadow = true;
    m.name = 'CityGround';
    this.group.add(m);
  }

  #blocks(r) {
    const tall = [], sidewalks = [], parks = []; this.bloecke = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const x0 = roadLine(i) + ROAD / 2, z0 = roadLine(j) + ROAD / 2, cx = x0 + BLOCK / 2, cz = z0 + BLOCK / 2;
      const cv = CURVY[i + ',' + j];
      if (cv) { this.#curvyBlock(x0, z0, cx, cz, cv, tall, r); continue; }
      sidewalks.push([cx, cz, BLOCK, BLOCK]);
      const center = Math.hypot(cx, cz) / HALF;          // 0 = Mitte (Hochhäuser), 1 = Rand
      const type = (i === 4 && j === 4) || (i === 2 && j === 6) ? 'plaza' : (i === 6 && j === 2) || (i === 1 && j === 1) ? 'park' : 'city';
      if (type === 'plaza') { this.plazas = (this.plazas || []).concat([[cx, cz]]); this.bloecke.push([cx, cz, type, null]); continue; }
      if (type === 'park') { this.bloecke.push([cx, cz, type, null]); parks.push([cx, cz]); continue; }
      // manche Blöcke haben eine schmale Gasse in der Mitte (Fluchtweg!)
      const alley = r() < 0.35 ? (r() < 0.5 ? 'x' : 'z') : null; this.bloecke.push([cx, cz, 'city', alley]);
      if (alley) (this.alleys ||= []).push({ x: cx, z: cz, axis: alley });
      const inset = 4, inner = BLOCK - inset * 2;
      const lots = alley === 'x' ? [[x0 + inset, z0 + inset, inner, (inner - 8) / 2], [x0 + inset, z0 + inset + (inner + 8) / 2, inner, (inner - 8) / 2]]
        : alley === 'z' ? [[x0 + inset, z0 + inset, (inner - 8) / 2, inner], [x0 + inset + (inner + 8) / 2, z0 + inset, (inner - 8) / 2, inner]]
        : [[x0 + inset, z0 + inset, inner, inner]];
      for (const [lx, lz, lw, ld] of lots) {
        // Grundstück in 1–3 x 1–3 Häuser teilen
        const nx = lw > 40 ? 1 + Math.floor(r() * 3) : 1 + Math.floor(r() * 2), nz = ld > 40 ? 1 + Math.floor(r() * 3) : 1 + Math.floor(r() * 2);
        for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
          const w = lw / nx - 1.5, d = ld / nz - 1.5;
          const bx = lx + (a + 0.5) * (lw / nx), bz = lz + (b + 0.5) * (ld / nz);
          const h = 12 + r() * r() * (28 + 110 * Math.max(0, 1 - center)) + (r() < 0.08 ? 60 : 0);
          tall.push([bx, bz, w, d, h, r()]);
          const hb = this.#addBox(bx - w / 2, bx + w / 2, bz - d / 2, bz + d / 2); hb.h = h;
          // Aufbau oben (zurückgesetzt) bei hohen Häusern -> spannendere Skyline
          if (h > 45 && r() < 0.6) { const h2 = h + 8 + r() * 25; hb.h2 = h2; tall.push([bx, bz, w * 0.62, d * 0.62, h2, r(), h]); }
        }
      }
    }
    // Häuser: ein InstancedMesh
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    const mesh = new THREE.InstancedMesh(geo, buildingMaterial(this.night), tall.length);
    const mtx = new THREE.Matrix4(), col = new THREE.Color();
    const palette = ['#3b3f4a', '#4a4440', '#2e3440', '#55505a', '#3a4a4f', '#5a4a3c', '#2f2f36', '#6a6a70'];
    tall.forEach(([x, z, w, d, h, c, base], k) => {
      const y0 = base || 0;
      mtx.makeScale(w, h - y0, d).setPosition(x, y0, z);
      mesh.setMatrixAt(k, mtx);
      mesh.setColorAt(k, col.set(palette[Math.floor(c * palette.length)]));
    });
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.name = 'Buildings';
    this.buildings = tall;
    this.group.add(mesh);
    // Gehwege (Bordstein 12 cm hoch) – Häuser stehen darauf
    const sw = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.12, 1).translate(0, 0.06, 0), sidewalkMaterial(this.night), sidewalks.length);
    sidewalks.forEach(([x, z, w, d], k) => { mtx.makeScale(w, 1, d).setPosition(x, 0, z); sw.setMatrixAt(k, mtx); });
    sw.receiveShadow = true;
    this.group.add(sw);
    // Parks: Rasen + Bäume (Kugeln), keine Häuser – man kann quer durch
    if (parks.length) {
      const grass = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.14, 1).translate(0, 0.07, 0), new THREE.MeshStandardMaterial({ color: '#1f4a2a', roughness: 1 }), parks.length);
      parks.forEach(([x, z], k) => { mtx.makeScale(BLOCK - 8, 1, BLOCK - 8).setPosition(x, 0.01, z); grass.setMatrixAt(k, mtx); });
      this.group.add(grass);
      const trees = [];
      for (const [x, z] of parks) for (let t = 0; t < 14; t++) {
        const tx = x + (r() - 0.5) * (BLOCK - 16), tz = z + (r() - 0.5) * (BLOCK - 16);
        if (Math.abs(tx - x) < 6 || Math.abs(tz - z) < 6) continue;   // Wege frei lassen
        trees.push([tx, tz, 2.5 + r() * 2]);
        this.#addBox(tx - 0.4, tx + 0.4, tz - 0.4, tz + 0.4);
      }
      const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: '#1d5a2c', roughness: 0.9, flatShading: true }), trees.length);
      const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.35, 1, 6).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#4a3424' }), trees.length);
      trees.forEach(([x, z, s], k) => {
        mtx.makeScale(s, s * 1.2, s).setPosition(x, 3 + s, z); crown.setMatrixAt(k, mtx);
        mtx.makeScale(1, 3.5, 1).setPosition(x, 0, z); trunk.setMatrixAt(k, mtx);
      });
      crown.castShadow = true;
      this.group.add(crown, trunk); this.parkBaum = { l: trees, alt: [crown, trunk] };
    }
    // Plätze: Brunnen in der Mitte (Hindernis), sonst frei befahrbar
    for (const [x, z] of this.plazas || []) {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(7, 7.5, 0.9, 28), new THREE.MeshStandardMaterial({ color: '#8a8d96', roughness: 0.6 }));
      f.position.set(x, 0.45, z);
      const w = new THREE.Mesh(new THREE.CylinderGeometry(6.3, 6.3, 0.1, 28), new THREE.MeshStandardMaterial({ color: '#1a5a8a', roughness: 0.05, metalness: 0.3, emissive: '#0a3a6a', emissiveIntensity: 0.6 }));
      w.position.set(x, 0.86, z);
      this.group.add(f, w);
      this.#addBox(x - 5.5, x + 5.5, z - 5.5, z + 5.5);
    }
  }

  // S-Kurven-Straße quer durch einen Block: Fahrbahn, Neon-Leitplanken, Häuser stufig daneben
  #curvyBlock(x0, z0, cx, cz, axis, tall, r) {
    const A = 15 * (r() < 0.5 ? 1 : -1), RW = 11, n = 64, pts = [];
    for (let k = 0; k <= n; k++) {
      const u = k / n, a = -1 + u * (BLOCK + 2), lat = A * Math.sin(2 * Math.PI * u);
      pts.push(axis === 'x' ? new THREE.Vector2(x0 + a, cz + lat) : new THREE.Vector2(cx + lat, z0 + a));
    }
    const nrm = pts.map((p, k) => {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n, k + 1)];
      const t = new THREE.Vector2(b.x - a.x, b.y - a.y).normalize();
      return new THREE.Vector2(-t.y, t.x);
    });
    const edge = (k, s, extra = 0) => pts[k].clone().addScaledVector(nrm[k], s * (RW / 2 + extra));
    // Fahrbahn
    const pos = [], uv = [], idx = [];
    let len = 0;
    for (let k = 0; k <= n; k++) {
      if (k) len += pts[k].distanceTo(pts[k - 1]);
      const L = edge(k, 1), R = edge(k, -1);
      pos.push(L.x, 0.025, L.y, R.x, 0.025, R.y);
      uv.push(0, len / 12, 1, len / 12);
      if (k) { const o = (k - 1) * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    // Dreiecke so orientieren, dass sie nach oben zeigen
    if (g.attributes.normal.getY(0) < 0) { g.index.array.reverse(); g.computeVertexNormals(); }
    const road = new THREE.Mesh(g, City.curveRoadMat ||= new THREE.MeshStandardMaterial({ map: curveRoadTexture(), roughness: 0.75, metalness: 0.05, emissive: '#ffffff', emissiveMap: curveRoadTexture(), emissiveIntensity: 0.08 }));
    road.receiveShadow = true;
    this.group.add(road);
    // Leitplanken (Beton, oben ein Neon-Streifen) + Kollision
    const inBlock = (p) => p.x > x0 + 0.4 && p.x < x0 + BLOCK - 0.4 && p.y > z0 + 0.4 && p.y < z0 + BLOCK - 0.4;
    const barrier = [], neon = [];
    for (const s of [1, -1]) {
      for (let k = 0; k < n; k++) {
        const a = edge(k, s, 0.35), b = edge(k + 1, s, 0.35);
        if (!inBlock(a) || !inBlock(b)) continue;
        this.#addWall(a.x, a.y, b.x, b.y);
        const L = a.distanceTo(b) + 0.06, yaw = Math.atan2(b.x - a.x, b.y - a.y), mx = (a.x + b.x) / 2, mz = (a.y + b.y) / 2;
        barrier.push(new THREE.BoxGeometry(0.5, 0.8, L).rotateY(yaw).translate(mx, 0.4, mz));
        const nb = new THREE.BoxGeometry(0.52, 0.07, L).rotateY(yaw).translate(mx, 0.82, mz).toNonIndexed();
        nb.deleteAttribute('uv');
        const col = s > 0 ? [1.7, 0.25, 1.3] : [0.25, 1.3, 1.8];
        nb.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: nb.attributes.position.count }, () => col).flat(), 3));
        neon.push(nb);
      }
    }
    const bm = new THREE.Mesh(mergeGeometries(barrier), new THREE.MeshStandardMaterial({ color: '#8b8e96', roughness: 0.8 }));
    bm.castShadow = true; bm.receiveShadow = true;
    const nm = new THREE.Mesh(mergeGeometries(neon), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    this.group.add(bm, nm);
    // Häuser in 6-m-Zellen, nur wo sie die Straße nicht berühren
    const C = 6;
    for (let a = 0; a < BLOCK / C; a++) for (let b = 0; b < BLOCK / C; b++) {
      const bx = x0 + (a + 0.5) * C, bz = z0 + (b + 0.5) * C;
      let dmin = 1e9;
      for (const p of pts) dmin = Math.min(dmin, Math.max(Math.abs(p.x - bx), Math.abs(p.y - bz)) - C / 2);
      if (dmin < RW / 2 + 1.6) continue;
      const h = 8 + r() * r() * 50;
      tall.push([bx, bz, C - 0.2, C - 0.2, h, r()]);
      this.#addBox(bx - C / 2 + 0.1, bx + C / 2 - 0.1, bz - C / 2 + 0.1, bz + C / 2 - 0.1).h = h;
    }
    this.curves.push({ pts, RW, axis, x0, x1: x0 + BLOCK, z0, z1: z0 + BLOCK, len });
  }

  // Baustellen (Schikane: zwei versetzte Absperrungen) + parkende Laster
  #roadworks(r) {
    const stripe = new THREE.CanvasTexture((() => {
      const c = document.createElement('canvas'); c.width = 128; c.height = 32;
      const x = c.getContext('2d');
      for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#f2f2f2' : '#e5201f'; x.beginPath(); x.moveTo(i * 16 - 8, 32); x.lineTo(i * 16 + 8, 0); x.lineTo(i * 16 + 24, 0); x.lineTo(i * 16 + 8, 32); x.fill(); }
      return c;
    })());
    stripe.colorSpace = THREE.SRGBColorSpace; stripe.wrapS = THREE.RepeatWrapping;
    const barriers = [], cones = [], lamps = [], trucks = [];
    const used = new Set();
    const place = (axis, line, s0, latLo, latHi, len) => {
      // axis 0: Straße entlang z bei x = roadLine(line); axis 1: entlang x bei z = roadLine(line)
      const c = roadLine(line);
      const box = axis === 0 ? { x0: c + latLo, x1: c + latHi, z0: s0, z1: s0 + len } : { x0: s0, x1: s0 + len, z0: c + latLo, z1: c + latHi };
      this.#addBox(box.x0, box.x1, box.z0, box.z1);
      this.obstacles.push({ ...box, axis, line });
      return box;
    };
    let zones = 0;
    for (let t = 0; t < 80 && zones < 8; t++) {
      const axis = r() < 0.5 ? 0 : 1, line = Math.floor(r() * (N + 1)), seg = Math.floor(r() * N);
      if (axis === 0 && line === 6) continue;   // Hochbahn
      const key = axis + ':' + line + ':' + seg;
      if (used.has(key)) continue;
      used.add(key);
      const s0 = roadLine(seg) + ROAD / 2 + 10 + r() * 6, side = r() < 0.5 ? 1 : -1;
      const a = place(axis, line, s0, side > 0 ? 0.3 : -ROAD / 2, side > 0 ? ROAD / 2 : -0.3, 2);
      const b = place(axis, line, s0 + 17, side > 0 ? -ROAD / 2 : 0.3, side > 0 ? -0.3 : ROAD / 2, 2);
      for (const bx of [a, b]) {
        barriers.push(bx);
        const cxm = (bx.x0 + bx.x1) / 2, czm = (bx.z0 + bx.z1) / 2;
        lamps.push([cxm, czm]);
        // Hütchen schräg davor (Hinweis)
        for (let k = 1; k <= 3; k++) {
          const off = -k * 3.2;
          cones.push(axis === 0 ? [cxm + (bx.x0 > roadLine(line) ? -1 : 1) * (k * 0.9 - 1), czm + off] : [cxm + off, czm + (bx.z0 > roadLine(line) ? -1 : 1) * (k * 0.9 - 1)]);
        }
      }
      zones++;
    }
    // parkende Laster (blockieren eine Spur)
    for (let t = 0, k = 0; t < 60 && k < 8; t++) {
      const axis = r() < 0.5 ? 0 : 1, line = Math.floor(r() * (N + 1)), seg = Math.floor(r() * N);
      if (axis === 0 && line === 6) continue;
      const key = axis + ':' + line + ':' + seg;
      if (used.has(key)) continue;
      used.add(key);
      const s0 = roadLine(seg) + ROAD / 2 + 22 + r() * 30, side = r() < 0.5 ? 1 : -1;
      const lat = side * (ROAD / 2 - 1.7);
      trucks.push([place(axis, line, s0, lat - 1.3, lat + 1.3, 7.5), axis]);
      k++;
    }
    const mtx = new THREE.Matrix4();
    const bar = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.6 }), barriers.length);
    barriers.forEach((b, i) => { mtx.makeScale(b.x1 - b.x0, 1.1, b.z1 - b.z0).setPosition((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2); bar.setMatrixAt(i, mtx); });
    bar.castShadow = true;
    const cone = new THREE.InstancedMesh(new THREE.ConeGeometry(0.28, 0.75, 10).translate(0, 0.375, 0), new THREE.MeshStandardMaterial({ color: '#ff6a10', emissive: '#ff4a00', emissiveIntensity: 0.25, roughness: 0.6 }), cones.length);
    cones.forEach(([x, z], i) => { mtx.makeTranslation(x, 0, z); cone.setMatrixAt(i, mtx); });
    this.workLamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.6, 0.2), toneMapped: false });
    const lamp = new THREE.InstancedMesh(new THREE.SphereGeometry(0.18, 8, 6), this.workLamp, lamps.length * 2);
    lamps.forEach(([x, z], i) => { mtx.makeTranslation(x - 0.3, 1.3, z); lamp.setMatrixAt(i * 2, mtx); mtx.makeTranslation(x + 0.3, 1.3, z); lamp.setMatrixAt(i * 2 + 1, mtx); });
    // Laster: Fahrerhaus + Kasten
    const body = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#d8dadf', roughness: 0.6 }), trucks.length);
    const cab = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#2a6bd1', roughness: 0.4, metalness: 0.3 }), trucks.length);
    trucks.forEach(([b, axis], i) => {
      const cxm = (b.x0 + b.x1) / 2, czm = (b.z0 + b.z1) / 2;
      if (axis === 0) {
        mtx.makeScale(2.5, 2.9, 5.4).setPosition(cxm, 0.5, b.z0 + 2.7); body.setMatrixAt(i, mtx);
        mtx.makeScale(2.4, 2.3, 1.9).setPosition(cxm, 0.4, b.z1 - 1.0); cab.setMatrixAt(i, mtx);
      } else {
        mtx.makeScale(5.4, 2.9, 2.5).setPosition(b.x0 + 2.7, 0.5, czm); body.setMatrixAt(i, mtx);
        mtx.makeScale(1.9, 2.3, 2.4).setPosition(b.x1 - 1.0, 0.4, czm); cab.setMatrixAt(i, mtx);
      }
    });
    body.castShadow = cab.castShadow = true;
    this.group.add(bar, cone, lamp, body, cab);
  }

  // Straßenlaternen an allen Straßen (beide Seiten), Lampenkopf leuchtet
  #lamps() {
    const pos = [];
    for (let i = 0; i <= N; i++) {
      const c = roadLine(i);
      for (let s = -HALF + LAMP_STEP / 2; s < HALF; s += LAMP_STEP) {
        const k = s + HALF - ROAD / 2, m = ((k % PITCH) + PITCH) % PITCH;
        if (m < ROAD / 2 + 2 || m > PITCH - ROAD / 2 - 2) continue;   // nicht in Kreuzungen
        const s0 = Math.round(s / LAMP_STEP) * LAMP_STEP;
        for (const side of [-1, 1]) { pos.push([c + side * (ROAD / 2 + 0.6), s0, side, 0]); pos.push([s0, c + side * (ROAD / 2 + 0.6), side, 1]); }
      }
    }
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.12, 7.5, 6).translate(0, 3.75, 0), new THREE.MeshStandardMaterial({ color: '#2a2c33', roughness: 0.5, metalness: 0.6 }), pos.length);
    const head = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 0.18, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 1.6, 1.1), toneMapped: false }), pos.length);
    const mtx = new THREE.Matrix4();
    pos.forEach(([x, z, side, axis], k) => {
      mtx.makeTranslation(x, 0, z); pole.setMatrixAt(k, mtx);
      const hx = axis === 0 ? x - side * 0.7 : x, hz = axis === 1 ? z - side * 0.7 : z;
      mtx.makeRotationY(axis === 0 ? 0 : Math.PI / 2).setPosition(hx, 7.45, hz); head.setMatrixAt(k, mtx);
      this.#addBox(x - 0.15, x + 0.15, z - 0.15, z + 0.15);
    });
    pole.castShadow = true;
    this.group.add(pole, head);
  }

  // Stadtgrenze: hohe Lärmschutzwand mit Leuchtband, dahinter dunkle Hochhaus-Silhouetten
  #edges(withSky = true) {
    const wallMat = new THREE.MeshStandardMaterial({ color: '#23252c', roughness: 0.8 });
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 1.6, 2.4), toneMapped: false });
    const E = HALF + 0.5;
    for (const [x, z, w, d] of [[0, -E, SIZE, 1], [0, E, SIZE, 1], [-E, 0, 1, SIZE], [E, 0, 1, SIZE]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 4, d), wallMat);
      m.position.set(x, 2, z);
      const g = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.18, d + 0.02), glow);
      g.position.set(x, 3.2, z);
      this.group.add(m, g);
      this.#addBox(x - w / 2, x + w / 2, z - d / 2, z + d / 2);
    }
    // Skyline außen
    if (!withSky) return;
    const r = rng(99), sky = [];
    for (let k = 0; k < 160; k++) {
      const a = (k / 160) * Math.PI * 2, rad = HALF + 120 + r() * 260;
      sky.push([Math.cos(a) * rad, Math.sin(a) * rad, 25 + r() * 40, 25 + r() * 40, 40 + r() * r() * 220]);
    }
    const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const mesh = new THREE.InstancedMesh(geo, buildingMaterial(this.night), sky.length);
    const mtx = new THREE.Matrix4(), col = new THREE.Color('#2a2d36');
    sky.forEach(([x, z, w, d, h], k) => { mtx.makeScale(w, h, d).setPosition(x, 0, z); mesh.setMatrixAt(k, mtx); mesh.setColorAt(k, col); });
    this.group.add(mesh);
  }

  // Hochbahn über einer Straße: Betontrasse auf Pfeilern, darunter Deckung vor dem Hubschrauber
  #viaduct() {
    const i = 6, x = roadLine(i), y = 9, len = SIZE - 40;
    const mat = new THREE.MeshStandardMaterial({ color: '#7a7d85', roughness: 0.8 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(12, 1.6, len), mat);
    deck.position.set(x, y, 0);
    deck.castShadow = true;
    this.group.add(deck);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.2, len), new THREE.MeshStandardMaterial({ color: '#c9ccd4', roughness: 0.5 }));
    rail.position.set(x, y + 1.4, 0);
    rail.scale.set(1, 1, 1);
    this.group.add(rail);
    const pillars = [];
    for (let z = -len / 2 + 20; z < len / 2; z += 40) {
      const k = z + HALF - ROAD / 2, m = ((k % PITCH) + PITCH) % PITCH;
      if (m < ROAD / 2 + 3 || m > PITCH - ROAD / 2 - 3) continue;
      pillars.push(z);
    }
    const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, y, 1.6).translate(0, y / 2, 0), mat, pillars.length);
    const mtx = new THREE.Matrix4();
    pillars.forEach((z, k) => { mtx.makeTranslation(x, 0, z); pm.setMatrixAt(k, mtx); this.#addBox(x - 0.8, x + 0.8, z - 0.8, z + 0.8); });
    this.group.add(pm);
    this.cover.push({ x0: x - 6, x1: x + 6, z0: -len / 2, z1: len / 2 });
    // Zug (fährt hin und her, nur Deko)
    const train = new THREE.Group();
    const car = new THREE.MeshStandardMaterial({ color: '#e8eaf0', roughness: 0.35, metalness: 0.3 });
    const stripe = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 1.8, 0.6), toneMapped: false });
    const win = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.5, 1.2), toneMapped: false });
    for (let c = 0; c < 6; c++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(3, 3.2, 19), car); b.position.set(0, 1.6, c * 20);
      const s = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.3, 19), stripe); s.position.set(0, 0.9, c * 20);
      const w = new THREE.Mesh(new THREE.BoxGeometry(3.06, 0.9, 16), win); w.position.set(0, 2.2, c * 20);
      train.add(b, s, w);
    }
    train.position.set(x - 2.5, y + 0.8, 0);
    this.train = { obj: train, x, len, t: 0 };
    this.group.add(train);
  }

  // Leuchtschilder an den Hauswänden zur Straße + große Bildschirme auf Dächern
  #signs(r) {
    const per = SIGNS.map(() => []), screens = SCREENS.map(() => []);
    for (const [x, z, w, d, h, c, base] of this.buildings) {
      if (base) continue;
      // Wand, die am nächsten an einer Straße liegt
      const faces = [[x + w / 2, z, 1, 0], [x - w / 2, z, -1, 0], [x, z + d / 2, 0, 1], [x, z - d / 2, 0, -1]];
      for (const [fx, fz, nx, nz] of faces) {
        if (r() > 0.45) continue;
        const along = nx ? d : w;
        const n = along > 14 ? 2 : 1;
        for (let k = 0; k < n; k++) {
          const t = (r() - 0.5) * (along - 4);
          const y = 6 + r() * Math.min(14, h - 12);
          if (h < 14) continue;
          const px = fx + nx * 1.3 + (nx ? 0 : t), pz = fz + nz * 1.3 + (nz ? 0 : t);
          per[Math.floor(r() * SIGNS.length)].push([px, y, pz, nx ? 0 : Math.PI / 2]);
        }
      }
      if (h > 30 && r() < 0.22) {
        const [fx, fz, nx, nz] = faces[Math.floor(r() * 4)];
        screens[Math.floor(r() * SCREENS.length)].push([fx + nx * 0.3, h - 9, fz + nz * 0.3, Math.atan2(nx, nz), Math.min(16, (nx ? d : w) * 0.8)]);
      }
    }
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const plane = new THREE.PlaneGeometry(2.2, 8.8);
    SIGNS.forEach(([text, col], i) => {
      if (!per[i].length) return;
      // doppelseitig sichtbar (Schild steht quer zur Wand)
      const m = new THREE.MeshBasicMaterial({ map: signTexture(text, col), toneMapped: false, side: THREE.DoubleSide });
      m.color.setScalar(this.night ? 1.15 : 1);
      const im = new THREE.InstancedMesh(plane, m, per[i].length);
      per[i].forEach(([x, y, z, ry], k) => { q.setFromAxisAngle(up, ry); im.setMatrixAt(k, mtx.compose(p.set(x, y, z), q, s.set(1, 1, 1))); });
      this.group.add(im);
    });
    this.screens = [];
    SCREENS.forEach(([text, a, b], i) => {
      if (!screens[i].length) return;
      const m = new THREE.MeshBasicMaterial({ map: screenTexture(text, a, b), toneMapped: false });
      m.color.setScalar(this.night ? 1.5 : 1);
      const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.5), m, screens[i].length);
      screens[i].forEach(([x, y, z, ry, w], k) => { q.setFromAxisAngle(up, ry); im.setMatrixAt(k, mtx.compose(p.set(x, y, z), q, s.set(w, w, 1))); });
      this.group.add(im);
      this.screens.push(m);
    });
  }

  update(dt, time, cam) {
    if (this.chunks && cam && (this.cullT -= dt) <= 0) { this.cullT = 0.2; this.#cull(cam); }
    if (this.leben) { const neu = (this.lebT = (this.lebT || 0) - dt) <= 0; if (neu) this.lebT = 0.2; if (cam) this.leben.update(time, cam, neu); }
    const tr = this.train;
    if (tr) {
      tr.t += dt;
      const span = tr.len + 240, u = (tr.t * 22) % (span * 2);
      const zz = u < span ? -span / 2 + u : span / 2 - (u - span);
      tr.obj.position.z = zz - 60;
      tr.obj.visible = Math.abs(zz) < tr.len / 2 + 60;
    }
    if (this.workLamp) this.workLamp.color.setRGB(3, 1.6, 0.2).multiplyScalar((time * 2.5) % 1 < 0.5 ? 1 : 0.15);   // Baustellen-Blinklicht
    // Bildschirme flackern leicht (wie LED-Wände)
    for (let i = 0; i < (this.screens || []).length; i++) this.screens[i].color.setScalar((this.night ? 1.05 : 1) + Math.sin(time * 3 + i * 1.7) * 0.15);
  }
}
