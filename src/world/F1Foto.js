import * as THREE from 'three';
import { fotoAn, fotoGlsl, fotoEinbau, fotoKey, fotoNr, F, TOEPFE } from '../utils/foto.js?v=20261230194819';
import { lineAttributes } from './UltraRoad.js?v=20261230194819';

// Echte Fotos auf Strecke, Boden, Bauten und Bäumen der F1-Strecken (Topf 'f1').
// Alle Funktionen tun auf Niedrig nichts: dort bleibt alles wie gemalt.
export const an = () => fotoAn('f1');
export const relief = () => fotoKey('f1').endsWith('R');   // Hoch und Ultra (Fotos mit Relief)
export const L = (foto) => F('f1', foto);
export const nr = (geo, foto) => (an() ? fotoNr(geo, 'f1', foto) : geo);

// Lage des Fotos ohne Verzerrung:
//   fotoEben: ebene Wände und Dächer in jeder Drehung (nur für flache Flächen, runde würden "schwimmen")
//   fotoDach: wie fotoWelt, aber Ziegelreihen folgen der Dachschräge
export const LAGE = `
void fotoEben(vec3 p, vec3 n) { n = normalize(n); if (abs(n.y) > 0.97) { fotoWelt(p, n); return; }
  float sl = sqrt(1.0 - n.y * n.y); vec3 t = vec3(n.z, 0.0, -n.x) / sl, dx = dFdx(p), dy = dFdy(p);
  fotoQ(vec2(dot(p, t), p.y / sl), vec2(dot(dx, t), dx.y / sl), vec2(dot(dy, t), dy.y / sl), t, normalize(vec3(0.0, 1.0, 0.0) - n * n.y)); }
void fotoDach(vec3 p, vec3 n) { n = normalize(n); float sl = sqrt(max(0.03, 1.0 - n.y * n.y)); bool q = abs(n.x) > abs(n.z); vec3 dx = dFdx(p), dy = dFdy(p);
  fotoQ(vec2(q ? p.z : p.x, p.y / sl), vec2(q ? dx.z : dx.x, dx.y / sl), vec2(q ? dy.z : dy.x, dy.y / sl), q ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), normalize(vec3(0.0, 1.0, 0.0) - n * n.y * 0.999)); }`;

// Ort und Richtung jeder Ecke an den Pixel-Teil weitergeben (lokal: im Maß des Bauwerks statt der Welt)
export function lage(sh, { lokal = false, extra = '', setz = '' } = {}) {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vFoP, vFoN; ${extra}`).replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 fp = vec4(transformed, 1.0); vec3 fn = objectNormal; ${setz}
    ${lokal ? '' : `#ifdef USE_INSTANCING
    fp = instanceMatrix * fp; fn = mat3(instanceMatrix) * fn;
    #endif
    fp = modelMatrix * fp; fn = mat3(modelMatrix) * fn;`}
    vFoP = fp.xyz; vFoN = fn; }`);
}
// Umbau ans Material hängen; name + Topf-Stufe machen das Programm eindeutig
function haenge(mat, name, umbau) {
  const vor = mat.onBeforeCompile, key = mat.customProgramCacheKey, hatKey = key !== THREE.Material.prototype.customProgramCacheKey, alt = vor.toString(), K = name + '|' + fotoKey('f1') + '|';
  mat.onBeforeCompile = (sh, ren) => { vor.call(mat, sh, ren); umbau(sh); };
  mat.customProgramCacheKey = () => K + (hatKey ? key.call(mat) : alt);
  mat.userData.foto ||= true; return mat;
}

// Material mit einem Foto belegen (wie fotoStoff in utils/foto.js). Maße und Foto-Nummer stehen hier in Uniforms statt im Code:
// so teilen sich alle Materialien wenige Programme, sonst dauert das Laden jeder Strecke viel länger.
//   foto null = Nummer je Ecke (aFo) · eben: auch schräge Flächen ohne Verzerrung · Rest siehe fotoStoff
export function stoff(mat, foto, { m = 2, k = 1, r = 1, natur = false, lokal = false, eigen = 0, glanz = true, eben = false } = {}) {
  if (!an() || mat.userData.foto) return mat;
  const mass = { value: new THREE.Vector4(m, k, r, eigen) }, art = { value: new THREE.Vector3(foto ? +L(foto) : 0, eben ? 1 : 0, glanz ? 1 : 0) };
  return haenge(mat, ['f1stoff', !foto, natur, lokal].join('/'), (sh) => {
    lage(sh, foto ? { lokal } : { lokal, extra: 'attribute float aFo; flat varying float vFo;', setz: 'vFo = aFo;' }); sh.uniforms.uFm = mass; sh.uniforms.uFl = art;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vFoP, vFoN; uniform vec4 uFm; uniform vec3 uFl; ${foto ? '' : 'flat varying float vFo;'}\n${fotoGlsl('f1')}${LAGE}`).replace('#include <color_fragment>', `#include <color_fragment>
  { if (uFl.y > 0.5) fotoEben(vFoP, vFoN); else fotoWelt(vFoP, vFoN); int l = int(${foto ? 'uFl.x' : 'max(vFo, 0.0)'} + 0.5);
    ${foto ? '' : 'if (vFo > -0.5)'} diffuseColor.rgb = ${natur ? 'fotoNatur' : 'foto'}(mix(diffuseColor.rgb, fMW[l], uFm.w * uFA), l, uFm.x, uFm.y, uFm.z); if (uFl.z < 0.5) fR = -1.0; }`);
    fotoEinbau(sh, 'f1', { lokal });
  });
}
export const eben = (mat, foto, opts) => stoff(mat, foto, { m: 3, ...opts, eben: true });   // Wände und Dächer an beliebig gedrehten Häusern

// Verschmolzene Bauten: jede Ecke trägt ihre Foto-Nummer (aFo, -1 = ohne Foto). Maße je Foto: Meter, Farbkraft, Relief
const MASS = {
  asphalt: [5, 0.9, 0.8], asphaltAlt: [7, 0.9, 0.7], beton: [4, 1, 1], betonboden: [4, 0.9, 0.7], gehweg: [3, 1, 1], pflaster: [2.6, 1, 1], gras: [2.2, 1, 1.5], erde: [3, 1, 1.2], kies: [3, 1, 1.2], sand: [4, 1, 1], fels: [7, 1, 1.4], felsmoos: [5, 1, 1.5], schnee: [6, 0.6, 1],
  ziegelrot: [3.1, 1, 1.2], ziegelhell: [3.4, 1, 1.2], putz: [4, 1, 1], naturstein: [3, 1, 1.3], dachrot: [2.8, 1, 1.3], dachgrau: [3, 1, 1.2], bretter: [2.2, 1, 1.1], wellblech: [2.6, 1, 1.3], fabrikblech: [3, 0.8, 1.3], stahl: [3, 0.45, 0.6], riffel: [1.3, 0.8, 1.2], rinde: [1.6, 1, 1.4], kiefer: [1.6, 1, 1.4], palme: [1.4, 1, 1.2], gummi: [1, 1, 1.2],
  asphaltbox: [5, 0.9, 0.8], asphaltneu: [5, 0.9, 0.8], asphaltflick: [6, 0.9, 0.8], betonplatten: [4, 1, 1], betonschicht: [4, 1, 1], garagenboden: [4, 0.9, 0.7], ziegelfabrik: [3.2, 1, 1.2], sandblock: [3.2, 1, 1.2], stuck: [4, 1, 1], graslang: [2.4, 1, 1.5], graswild: [2.6, 1, 1.5], grastrocken: [2.6, 1, 1.4], laub: [2.6, 1, 1.3], waldboden: [3, 1, 1.3], matsch: [3, 1, 1.3],
  felsgrau: [6, 1, 1.4], felswand: [8, 1, 1.5], klippe: [8, 1, 1.5], moosfels: [5, 1, 1.4], schneefest: [5, 0.6, 1.1], schneefeld: [6, 0.6, 1], kiesel: [2.6, 1, 1.2], strandnass: [4, 1, 1], schiefer: [3, 1, 1.2], dachton: [2.8, 1, 1.3], rolltor: [2.6, 1, 1.3], blechplatte: [2.4, 0.8, 1.2], containerblech: [2.6, 1, 1.3], gummimatte: [1.4, 0.9, 1.1], rindetanne: [1.6, 1, 1.4], rindeeiche: [1.6, 1, 1.4],
};
export function teile(mat, { lokal = false } = {}) {
  if (!an() || mat.userData.foto) return mat; const glanz = !!mat.isMeshStandardMaterial;
  haenge(mat, ['f1teile', lokal, glanz].join('/'), (sh) => {
    lage(sh, { lokal, extra: 'attribute float aFo; flat varying float vFo;', setz: 'vFo = aFo;' }); sh.uniforms.fMm = { value: TOEPFE.f1.map((n) => new THREE.Vector3(...MASS[n])) };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vFoP, vFoN; flat varying float vFo; uniform vec3 fMm[${TOEPFE.f1.length}];\n${fotoGlsl('f1')}${LAGE}`).replace('#include <color_fragment>', `#include <color_fragment>
  { fotoWelt(vFoP, vFoN); if (vFo > -0.5) { int l = int(vFo + 0.5); vec3 fm = fMm[l]; fotoEben(vFoP, vFoN); diffuseColor.rgb = foto(diffuseColor.rgb, l, fm.x, fm.y, fm.z); } }`);
    fotoEinbau(sh, 'f1', { glanz, lokal });
  });
  mat.userData.foto = 'teile'; return mat;
}

// Bauteile aus Blender (Tribüne, Boxen, Bäume …): eigene Kopie des Materials je Foto-Stufe, das Original bleibt für Niedrig
const PROP = {
  Concrete: ['eben', 'beton', { m: 4 }], PitWall: ['eben', 'beton', { m: 3, k: 0.8 }], Roof: ['eben', 'wellblech', { m: 3, k: 0.8 }], GarageDoor: ['eben', 'wellblech', { m: 2.4 }],
  Bark: ['stoff', 'rinde', { m: 1.6, r: 1.4 }], Leaves: ['stoff', 'gras', { m: 2.2, r: 1.6 }], LeavesLight: ['stoff', 'gras', { m: 2.2, r: 1.6 }],
};
const kopien = new Map();
export function prop(mat) {
  const p = an() && PROP[mat?.name]; if (!p) return mat; const k = mat.uuid + fotoKey('f1');
  if (!kopien.has(k)) { const c = mat.clone(); (p[0] === 'eben' ? eben : stoff)(c, p[1], p[2]); kopien.set(k, c); }
  return kopien.get(k);
}

// Reifenstapel: Gummi mit Rillen zwischen den Reifen
export function gummi(mat) {
  if (!an()) return mat; const k = 'gummi' + fotoKey('f1');
  if (!kopien.has(k)) {
    const c = new THREE.MeshStandardMaterial({ color: '#34353a', roughness: 0.9 });
    c.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  { float f = fract(vFoP.y / 0.26); diffuseColor.rgb *= vFoN.y > 0.5 ? 0.8 : 0.3 + 0.8 * smoothstep(0.0, 0.2, min(f, 1.0 - f)); }'); };
    kopien.set(k, stoff(c, 'gummi', { m: 0.9, r: 1.5 }));
  }
  return kopien.get(k);
}

// ------------------------------------------------------------ Boden rund um die Strecke
// Hauptfoto (Meter, Farbe) und Flecken mit zweitem Foto (Meter, Farbe, Schwelle: kleiner = mehr Flecken)
const BODEN = {
  park: ['gras', 3, [0.095, 0.24, 0.034], 'erde', 3.6, [0.15, 0.165, 0.05], 0.62],
  coast: ['gras', 3, [0.125, 0.235, 0.042], 'sand', 4, [0.44, 0.35, 0.21], 0.58],
  mountain: ['gras', 3, [0.07, 0.205, 0.03], 'felsmoos', 8, [0.125, 0.19, 0.065], 0.58],
  desert: ['sand', 5, [0.6, 0.405, 0.205], 'kies', 4, [0.52, 0.36, 0.2], 0.52],
};
const v3 = (a, s = 1) => `vec3(${a.map((x) => (x * s).toFixed(4)).join(', ')})`;
export function boden(mat, kind, { ultra = false, streifen = true } = {}) {
  if (!an()) return mat;
  if (kind === 'polar') return stoff(mat, 'schnee', { m: 7, k: 0.55, r: 0.9, natur: true, glanz: false });
  const stadt = kind === 'city' || kind === 'harbor', B = BODEN[kind] || BODEN.park, gras = B[0] === 'gras', d = ultra && gras ? 0.78 : 1;   // Ultra hat zusätzlich echte Halme
  const natur = () => `vec3 g = ${v3(B[2], d)} * mix(vec3(0.82, 0.86, 0.78), vec3(1.16, 1.1, 1.0), n1) * mix(0.9, 1.1, n2);
    ${gras && streifen ? 'g *= mix(1.0, mix(0.88, 1.09, smoothstep(0.46, 0.54, fract(dot(w, vec2(0.866, 0.5)) / 11.0))), 1.0 - smoothstep(150.0, 600.0, camD));' : ''}
    g = fotoNatur(g, ${L(B[0])}, ${B[1].toFixed(1)}, 1.0, 1.1);
    float tr = smoothstep(${B[6].toFixed(2)}, ${(B[6] + 0.13).toFixed(2)}, fNs(w * 0.03 + 40.0) * 0.72 + n2 * 0.1 + fNs(w * 0.33) * 0.18);
    if (tr > 0.01) { vec3 wn = fWN; g = mix(g, fotoNatur(${v3(B[5], d)} * (0.85 + 0.3 * n1), ${L(B[3])}, ${B[4].toFixed(1)}, 1.0, 1.3), tr); fWN = mix(wn, fWN, tr); }`;
  // Stadt und Hafen: Felder aus Asphalt, Gehwegplatten, Beton und Pflaster mit hellem Randstein
  const platz = () => { const [a, b, c] = kind === 'city' ? [0.5, 0.74, 0.88] : [0.12, 0.45, 0.62], h = kind === 'city' ? 1 : 1.55; return `vec2 z = w / 26.0; float h = fHs(floor(z) + 3.0), px = fwidth(w.x) + fwidth(w.y); vec2 zf = min(fract(z), 1.0 - fract(z)) * 26.0;
    int l = h < ${a} ? ${L('asphaltAlt')} : h < ${b} ? ${L('gehweg')} : h < ${c} ? ${L('betonboden')} : ${L('pflaster')};
    vec3 g = (h < ${a} ? vec3(0.07, 0.072, 0.078) : h < ${b} ? vec3(0.15, 0.14, 0.13) : h < ${c} ? vec3(0.13, 0.125, 0.115) : vec3(0.155, 0.125, 0.1)) * ${h.toFixed(2)} * (0.8 + 0.4 * n1) * (0.92 + 0.16 * n2);
    g = foto(g, l, h < ${a} ? 8.0 : h < ${b} ? 3.0 : h < ${c} ? 6.0 : 2.6, 1.0, 1.0);
    g = mix(g, vec3(0.3, 0.29, 0.28) * (0.8 + 0.3 * n2), (1.0 - smoothstep(0.14, 0.14 + px, min(zf.x, zf.y))) * 0.8 / (1.0 + px * 2.0));`; };
  return haenge(mat, ['f1boden', stadt || BODEN[kind] ? kind : 'park', ultra, streifen].join('/'), (sh) => {
    lage(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vFoP, vFoN;\n${fotoGlsl('f1')}`).replace('#include <color_fragment>', `#include <color_fragment>
  if (uFA > 0.5) { vec2 w = vFoP.xz; float camD = length(vFoP - cameraPosition), n1 = fNs(w * 0.013), n2 = fNs(w * 0.08 + 9.0); fotoWelt(vFoP, vec3(0.0, 1.0, 0.0));
    ${stadt ? platz() : natur()}
    diffuseColor.rgb = mix(g, g * vec3(0.86, 0.92, 1.0), smoothstep(300.0, 1600.0, camD) * 0.6); }`);
    fotoEinbau(sh, 'f1', { glanz: stadt });
  });
}

// Staubiger, ausgefranster Erdstreifen zwischen Fahrbahn und Rasen
export function randErde(track) {
  const P = [], C = [], I = []; let v = 0;
  for (const sg of [1, -1]) for (let i = 0; i < track.samples.length; i++) {
    const a = track.at(i), b = track.at(i + 1); if (a.gravel === sg || b.gravel === sg || a.h > 0.3 || b.h > 0.3) continue;
    for (const s of [a, b]) { const o = track.halfWidth + (s.curb ? 1.55 : -0.05); for (const [q, al] of [[0, 1], [1.9, 0]]) { P.push(s.pos.x + s.side.x * (o + q) * sg, 0.026 + s.h, s.pos.z + s.side.z * (o + q) * sg); C.push(0.2, 0.17, 0.1, al); } }
    I.push(...(sg > 0 ? [v, v + 2, v + 1, v + 1, v + 2, v + 3] : [v, v + 1, v + 2, v + 1, v + 3, v + 2])); v += 4;
  }
  if (!v) return null; const g = new THREE.BufferGeometry(), n = new Float32Array(P.length); for (let i = 1; i < n.length; i += 3) n[i] = 1;
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.a = uFA * 0.9 * smoothstep(0.3, 0.75, diffuseColor.a + (fNs(vFoP.xz * 1.1) - 0.5) * 0.7 + (fNs(vFoP.xz * 6.0) - 0.5) * 0.35);'); };
  const o = new THREE.Mesh(g, stoff(mat, 'erde', { m: 2.6, r: 1.2, natur: true, glanz: false })); o.receiveShadow = true; o.renderOrder = 2; o.name = 'Randerde'; return o;
}

// ------------------------------------------------------------ Fahrbahn auf Mittel und Hoch (Ultra hat UltraRoad.js)
// Weiße Linien bleiben, darunter echter Asphalt mit Flicken, dunkler Ideallinie und Bremsspuren
export function strasse(track) {
  const mat = track.roadMat; if (!an() || !mat || mat.userData.foto) return; lineAttributes(track); track.wetU ||= { value: track.wetK || 0 };
  haenge(mat, 'f1strasse', (sh) => {
    lage(sh, { extra: 'attribute float aLine, aBrake; varying vec4 vRo;', setz: 'vRo = vec4(uv.x, uv.y * 14.0, aLine, aBrake);' }); sh.uniforms.uWet = track.wetU;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vFoP, vFoN; varying vec4 vRo; uniform float uWet;\n${fotoGlsl('f1')}`).replace('#include <color_fragment>', `#include <color_fragment>
  if (uFA > 0.5) { float lum = dot(diffuseColor.rgb / max(diffuse, vec3(0.01)), vec3(0.333)), li = smoothstep(0.35, 0.6, lum), W = ${track.layout.width.toFixed(2)};
    float alt = fNs(vec2(vRo.x * W * 0.12, vRo.y * 0.025)), dl = (vRo.x - vRo.z) * W, spur = fNs(vec2(dl * 3.0, vRo.y * 0.05)), band = (1.0 - smoothstep(0.8, 2.6, abs(dl))) * (0.5 + 0.6 * spur);
    float reifen = exp(-pow((abs(dl) - 0.8) / 0.16, 2.0)) * smoothstep(0.45, 0.6, fNs(vec2(vRo.y * 0.045, 5.0))) * vRo.w, rand = smoothstep(0.14, 0.02, min(vRo.x, 1.0 - vRo.x));
    vec3 a = vec3(0.066, 0.067, 0.071) * (0.76 + 0.48 * alt) * (1.0 - 0.4 * band) * (1.0 - 0.5 * reifen); a = mix(a, vec3(0.115, 0.108, 0.098), rand * 0.5);
    fotoWelt(vFoP, vec3(0.0, 1.0, 0.0)); a = fotoNatur(a, ${L('asphaltAlt')}, 6.0, 0.95, 0.75);
    diffuseColor.rgb = mix(a * diffuse, diffuseColor.rgb * (0.82 + 0.25 * fNs(vFoP.xz * 5.0)), li); }`);
    fotoEinbau(sh, 'f1', { glanz: false, an: '1.0 - 0.8 * uWet' });
  });
  mat.needsUpdate = true;
}
