import * as THREE from 'three';
import { lade } from '../ui/Lade.js?v=20261228115527';
import { MITTEL } from './fotoListe.js?v=20261228115527';

// Foto-Topf: echte Fotos (Poly Haven, CC0) für Boden, Wände, Dächer … Ein Topf = ein Stapel Bilder in EINER Textur (Farbe) + EINER (Relief + Glanz).
// Die Shader holen sich ihr Foto über die Weltposition. Bis der Topf geladen ist (uFA = 0), sieht alles aus wie ohne Fotos.
// Stufen: 0 Niedrig = aus · 1 Mittel = kleine Farbbilder ohne Relief · 2 Hoch, 3 Ultra = volle Bilder mit Relief
export const TOEPFE = {
  stadt: ['asphalt', 'gehweg', 'platten', 'pflaster', 'kopfstein', 'gras', 'erde', 'sand', 'fels', 'kies', 'ziegelrot', 'ziegelhell', 'ziegelalt', 'putz', 'putzalt', 'beton', 'betonboden', 'naturstein', 'bruchstein', 'dachrot', 'dachgrau', 'schindel', 'bretter', 'bretterhell', 'wellblech', 'fabrikblech', 'rinde', 'kiefer', 'palme', 'schnee'],
  innen: ['marmor', 'fliesen', 'schach', 'parkett', 'edelholz', 'eiche', 'teppich', 'samt', 'leder', 'wandputz', 'beton', 'betonboden', 'riffel', 'stahl', 'ziegelrot', 'naturstein', 'bretterhell', 'wolle'],
  f1: ['asphalt', 'asphaltAlt', 'beton', 'betonboden', 'gehweg', 'pflaster', 'gras', 'erde', 'kies', 'sand', 'fels', 'felsmoos', 'schnee', 'ziegelrot', 'ziegelhell', 'putz', 'naturstein', 'dachrot', 'dachgrau', 'bretter', 'wellblech', 'fabrikblech', 'stahl', 'riffel', 'rinde', 'kiefer', 'palme', 'gummi'],
  figur: ['jeans', 'jersey', 'wolle', 'leder', 'gummi', 'riffel', 'teppich', 'samt'],
};
const GROSS = { figur: 512 };   // größte Bildgröße je Topf (sonst 1024)
export const fotoStufe = (q) => ({ low: 0, medium: 1, high: 2, ultra: 3 }[q] ?? 2);

const leer = (r, g, b) => { const t = new THREE.DataArrayTexture(new Uint8Array([r, g, b, 255]), 1, 1, 1); t.needsUpdate = true; return t; };
const topf = {};   // name -> { uFC, uFN, uFA, stufe, laden, nr = Nummer des letzten Ladens, S/N = Bildgröße Farbe/Relief }
const holTopf = (name) => (topf[name] ||= { uFC: { value: leer(128, 128, 128) }, uFN: { value: leer(128, 128, 200) }, uFA: { value: 0 }, stufe: 0, laden: null, nr: 0, S: 0, N: 0 });

// Bild auspacken: läuft in Neben-Arbeitern, damit das Spiel dabei nicht stockt; geht das nicht, hier auf dem Hauptfaden
const AUSPACKEN = `async (b64, typ, s) => {
  const B = atob(b64), u = new Uint8Array(B.length); for (let i = 0; i < u.length; i++) u[i] = B.charCodeAt(i);
  const bm = await createImageBitmap(new Blob([u], { type: 'image/' + typ }), { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: s, resizeHeight: s, resizeQuality: 'high' });
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(s, s) : Object.assign(document.createElement('canvas'), { width: s, height: s }), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bm, 0, 0); bm.close(); return x.getImageData(0, 0, s, s).data; }`;
async function hier(b64, typ, s) {   // gleicher Ablauf wie AUSPACKEN
  const B = atob(b64), u = new Uint8Array(B.length); for (let i = 0; i < u.length; i++) u[i] = B.charCodeAt(i);
  const bm = await createImageBitmap(new Blob([u], { type: 'image/' + typ }), { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: s, resizeHeight: s, resizeQuality: 'high' });
  const c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bm, 0, 0); bm.close(); return x.getImageData(0, 0, s, s).data;
}
let helfer = null, naechster = 0, nr = 0; const offen = new Map();
function arbeiter() {
  if (helfer) return helfer;
  try {
    if (typeof OffscreenCanvas === 'undefined') throw 0;
    const url = URL.createObjectURL(new Blob([`const f = ${AUSPACKEN}; onmessage = async (e) => { const [id, a, b, c] = e.data; try { const d = await f(a, b, c); postMessage([id, d], [d.buffer]); } catch (x) { postMessage([id, null]); } };`], { type: 'text/javascript' }));
    helfer = Array.from({ length: Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 2)) }, () => { const w = new Worker(url); w.onmessage = (e) => { const o = offen.get(e.data[0]); offen.delete(e.data[0]); o?.(e.data[1]); }; w.onerror = () => { helfer = []; for (const o of offen.values()) o(null); offen.clear(); }; return w; });
  } catch { helfer = []; }
  return helfer;
}
async function bild(b64, typ, s) {
  const H = arbeiter(); if (H.length) { const d = await new Promise((ok) => { const id = ++nr; offen.set(id, ok); H[naechster++ % H.length].postMessage([id, b64, typ, s]); }); if (d) return d; }
  return hier(b64, typ, s);
}
const KLEIN = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 2 : 1;   // Handy und iPad: halbe Bildgröße, sonst reicht der Speicher nicht
const stapel = (n, s, farbe) => {
  const t = new THREE.DataArrayTexture(new Uint8Array(s * s * 4 * n), s, s, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
  if (KLEIN > 1) t.onUpdate = () => { t.image.data = null; t.onUpdate = null; };   // Handy und iPad: liegt auf der Grafikkarte -> Kopie im Arbeitsspeicher weg. Danach nie nur dispose(), sondern leeren()
  if (farbe) t.colorSpace = THREE.SRGBColorSpace; return t;
};

// Topf laden (einmal je Stufe). Vor dem Bau der Materialien aufrufen, damit die Stufe feststeht.
export function fotoLaden(name, quality) {
  const T = holTopf(name), st = fotoStufe(quality); if (!st) { leeren(...Object.keys(topf)); return Promise.resolve(); }
  const S = st === 1 ? 256 : (GROSS[name] || 1024) / KLEIN, N = st === 1 ? 0 : 512 / KLEIN; T.stufe = st;
  if (T.laden && T.S === S && T.N === N) return T.laden;   // Farbe UND Relief müssen passen
  const nr = ++T.nr; T.S = S; T.N = N;   // nur das neueste Laden darf seine Bilder einsetzen
  const L = TOEPFE[name];
  return (T.laden = lade((async () => {
    const C = stapel(L.length, S, true), R = N ? stapel(L.length, N, false) : null;
    await Promise.all(L.map(async (n, i) => {
      const m = await import(`../../assets/tex/foto/${n}.js`); if (T.nr !== nr) return;
      const [a, b] = await Promise.all([bild(m.c, 'webp', S), N ? bild(m.n, 'jpeg', N) : null]); C.image.data.set(a, i * S * S * 4); if (b) R.image.data.set(b, i * N * N * 4);
    }));
    if (T.nr !== nr) return;
    C.needsUpdate = true; T.uFC.value.dispose(); T.uFC.value = C; T.uFN.value.dispose(); if (R) R.needsUpdate = true; T.uFN.value = R || leer(128, 128, 200); T.uFA.value = 1;
  })().catch((e) => { console.warn('Fotos nicht geladen', name, e); if (T.nr === nr) { T.laden = null; T.S = T.N = 0; } })));
}
// Topf ganz leeren (Speicher frei); alles sieht dann aus wie ohne Fotos, bis fotoLaden ihn wieder füllt
function leeren(...namen) {
  for (const n of namen) {
    const T = topf[n]; if (!T) continue; T.stufe = 0; if (!T.laden) continue;
    T.nr++; T.laden = null; T.S = T.N = 0; T.uFA.value = 0; T.uFC.value.dispose(); T.uFN.value.dispose(); T.uFC.value = leer(128, 128, 128); T.uFN.value = leer(128, 128, 200);
  }
}
// Grafikspeicher eines Topfs freigeben (z. B. Stadt beim F1-Rennen).
// PC: die Kopie im Arbeitsspeicher bleibt, die Grafikkarte holt sie sich bei Bedarf wieder. Handy und iPad: Stadt ganz leeren und später neu laden;
// 'f1' bleibt dort, weil Berge und Boden der Stadt (Environment) dieselben Fotos benutzen.
export function fotoFrei(...namen) {
  for (const n of namen) {
    const T = topf[n]; if (!T) continue;
    if (KLEIN > 1) { if (n !== 'f1') leeren(n); } else if (T.uFA.value > 0) { T.uFC.value.dispose(); T.uFN.value.dispose(); }
  }
}
// fürs Ladebild: wartet auf die Töpfe, aber höchstens s Sekunden
export const fotoWarten = (namen, quality, s = 6) => Promise.race([Promise.all(namen.map((n) => fotoLaden(n, quality))), new Promise((ok) => setTimeout(ok, s * 1000))]);
export const fotoAn = (name) => holTopf(name).stufe > 0;
export const fotoKey = (name) => 'foto' + name + (holTopf(name).stufe > 1 ? 'R' : holTopf(name).stufe);
// Nummer eines Fotos im Topf (für GLSL)
export const F = (name, foto) => { const i = TOEPFE[name].indexOf(foto); if (i < 0) throw new Error(`Foto fehlt im Topf ${name}: ${foto}`); return String(i); };

// Uniforms + GLSL-Funktionen. Im Shader zuerst fotoQ(...) aufrufen (setzt Lage und Schärfe), dann foto()/fotoNatur() mischen.
//   vec3 foto(vec3 farbe, int nr, float meter, float kraft, float relief)       Muster mit Ordnung (Ziegel, Platten); farbe = mittlere Farbe
//   vec3 fotoNatur(…gleich…)                                                    zwei verdrehte Größen gemischt, keine sichtbare Wiederholung
//   fMW[nr] = eigene mittlere Farbe des Fotos
export function fotoGlsl(name) {
  const L = TOEPFE[name], rel = holTopf(name).stufe > 1;
  return `
uniform sampler2DArray uFC; uniform float uFA; ${rel ? 'uniform sampler2DArray uFN;' : ''}
uniform vec3 fMW[${L.length}];
vec2 fQ, fDx, fDy; vec3 fT, fB, fWN; float fR;
void fotoQ(vec2 q, vec2 dx, vec2 dy, vec3 T, vec3 B) { fQ = q; fDx = dx; fDy = dy; fT = T; fB = B; fWN = vec3(0.0); fR = -1.0; }
void fotoWelt(vec3 p, vec3 n) { vec3 a = abs(n), dx = dFdx(p), dy = dFdy(p); if (a.y > max(a.x, a.z) && a.x > a.z && a.y < 0.985 * length(n)) fotoQ(p.zx, dx.zx, dy.zx, vec3(0.0, 0.0, 1.0), vec3(1.0, 0.0, 0.0)); else if (a.y > max(a.x, a.z)) fotoQ(p.xz, dx.xz, dy.xz, vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0)); else if (a.x > a.z) fotoQ(p.zy, dx.zy, dy.zy, vec3(0.0, 0.0, 1.0), vec3(0.0, 1.0, 0.0)); else fotoQ(p.xy, dx.xy, dy.xy, vec3(1.0, 0.0, 0.0), vec3(0.0, 1.0, 0.0)); }
vec3 foto(vec3 c, int l, float m, float k, float r) {
  if (uFA < 0.5) return c; float s = 1.0 / m; vec3 u = vec3(fQ * s, float(l)), t = textureGrad(uFC, u, fDx * s, fDy * s).rgb / fMW[l];
  ${rel ? 'vec3 n = textureGrad(uFN, u, fDx * s, fDy * s).rgb; fWN = (fT * (n.x * 2.0 - 1.0) + fB * (n.y * 2.0 - 1.0)) * r; fR = n.z;' : ''}
  return c * mix(vec3(1.0), t, k); }
float fHs(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float fNs(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fHs(i), fHs(i + vec2(1, 0)), f.x), mix(fHs(i + vec2(0, 1)), fHs(i + vec2(1, 1)), f.x), f.y); }
vec3 fotoNatur(vec3 c, int l, float m, float k, float r) {
  if (uFA < 0.5) return c; float s = 1.0 / m, d = max(length(fDx), length(fDy)) * s, w = max(0.55 * smoothstep(0.35, 0.65, fNs(fQ * s * 0.55 + 7.0)), smoothstep(0.006, 0.05, d)); const mat2 M = mat2(0.7986, 0.6018, -0.6018, 0.7986) * 0.21;   // weit weg: großes Muster, sonst sieht man die Kacheln
  vec3 a = vec3(fQ * s, float(l)), b = vec3(M * fQ * s + 0.37, float(l)), t = mix(textureGrad(uFC, a, fDx * s, fDy * s).rgb, textureGrad(uFC, b, M * fDx * s, M * fDy * s).rgb, w) / fMW[l];
  ${rel ? `vec3 n = textureGrad(uFN, a, fDx * s, fDy * s).rgb; vec2 h = n.xy * 2.0 - 1.0; if (w > 0.02) { vec3 o = textureGrad(uFN, b, M * fDx * s, M * fDy * s).rgb; h = mix(h, transpose(M) * (o.xy * 2.0 - 1.0) * 4.76, w); n.z = mix(n.z, o.z, w); } fWN = (fT * h.x + fB * h.y) * r; fR = n.z;` : ''}
  return c * mix(vec3(1.0), t, k); }
`;
}
// nach dem Umbau des Shaders: Uniforms anhängen, Relief und Glanz einsetzen. an: GLSL-Faktor (z. B. "1.0 - winGlass")
export function fotoEinbau(sh, name, { an = '1.0', glanz = true, lokal = false } = {}) {
  const T = holTopf(name); sh.uniforms.uFC = T.uFC; sh.uniforms.uFA = T.uFA; sh.uniforms.fMW = { value: TOEPFE[name].map((n) => new THREE.Vector3(...MITTEL[n])) }; sh.uniforms.uFN = T.uFN; if (T.stufe < 2) return;   // uFN immer mitgeben: beim Hin- und Herschalten der Grafik nimmt three das alte Programm mit Relief wieder
  if (lokal) {   // Relief dreht sich mit dem Ding mit
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nflat varying mat3 vFoM;').replace('#include <project_vertex>', '#include <project_vertex>\n  vFoM = normalMatrix;\n  #ifdef USE_INSTANCING\n  vFoM = normalMatrix * mat3(instanceMatrix);\n  #endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nflat varying mat3 vFoM;');
  }
  sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n  if (uFA > 0.5) normal = normalize(normal + ${lokal ? '(vFoM * fWN)' : '(viewMatrix * vec4(fWN, 0.0)).xyz'} * (${an}));`);
  if (glanz) sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n  if (uFA > 0.5 && fR >= 0.0) roughnessFactor = mix(roughnessFactor, clamp(fR, 0.12, 1.0), 0.75 * (${an}));`);
}

// Beliebiges Standard-Material mit einem Foto belegen; hängt sich hinter vorhandene Shader-Umbauten.
//   nr:     Name eines Fotos ODER null -> je Ecke aus dem Attribut aFo (siehe fotoNr), Ecken ohne Foto = -1
//   m:      Meter je Bild · k: Kraft der Farbe 0…1 · r: Relief · natur: ohne sichtbare Wiederholung · lokal: mitbewegte Dinge (Autos, Figuren, Möbel)
//   eigen:  0 = Farbe des Materials bleibt (Foto färbt nur Muster) … 1 = Farbe kommt ganz vom Foto
export function fotoStoff(mat, name, nr, { m = 2, k = 1, r = 1, natur = false, lokal = false, eigen = 0, glanz = true } = {}) {
  if (!fotoAn(name) || mat.userData.foto) return mat; mat.userData.foto = true;
  const vor = mat.onBeforeCompile, key = mat.customProgramCacheKey, hatKey = key !== THREE.Material.prototype.customProgramCacheKey, K = [fotoKey(name), nr, m, k, r, natur, lokal, eigen, glanz].join('/');
  const orig = vor.toString();
  mat.onBeforeCompile = (sh, ren) => {
    vor.call(mat, sh, ren);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vFoP, vFoN; ${nr ? '' : 'attribute float aFo; flat varying float vFo;'}`).replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 fp = vec4(transformed, 1.0); vec3 fn = objectNormal; ${nr ? '' : 'vFo = aFo;'}
    ${lokal ? '' : `#ifdef USE_INSTANCING
    fp = instanceMatrix * fp; fn = mat3(instanceMatrix) * fn;
    #endif
    fp = modelMatrix * fp; fn = mat3(modelMatrix) * fn;`}
    vFoP = fp.xyz; vFoN = fn; }`);
    const l = nr ? F(name, nr) : 'int(vFo + 0.5)';
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vFoP, vFoN; ${nr ? '' : 'flat varying float vFo;'}\n${fotoGlsl(name)}`).replace('#include <color_fragment>', `#include <color_fragment>
  { fotoWelt(vFoP, vFoN); ${nr ? '' : 'if (vFo > -0.5)'} diffuseColor.rgb = ${natur ? 'fotoNatur' : 'foto'}(mix(diffuseColor.rgb, fMW[${l}], ${eigen.toFixed(2)} * uFA), ${l}, ${m.toFixed(2)}, ${k.toFixed(2)}, ${r.toFixed(2)}); }`);
    fotoEinbau(sh, name, { glanz, lokal });
  };
  mat.customProgramCacheKey = () => K + (hatKey ? key.call(mat) : orig);
  return mat;
}
// Allen Ecken einer Geometrie ein Foto zuweisen (für verschmolzene Teile); foto = null -> ohne Foto
export function fotoNr(geo, name, foto) { const n = geo.attributes.position.count; geo.setAttribute('aFo', new THREE.BufferAttribute(new Float32Array(n).fill(foto ? TOEPFE[name].indexOf(foto) : -1), 1)); return geo; }
