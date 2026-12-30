import * as THREE from 'three';
import { modellLader } from '../utils/foto.js?v=20261230194819';
import { menschenLaden } from './Menschen.js?v=20261230194819';
import { haeuserLaden } from './Haeuser.js?v=20261230194819';
import { alltag } from './Alltag.js?v=20261230194819';

// Echte Automodelle (CC BY 4.0, Quellen in assets/models/auto/QUELLEN.txt). Je Auto ein Netz in drei Feinheiten und ein Bild; alle Bilder liegen in EINEM Stapel,
// damit alle Autos dasselbe Material benutzen. aStoff.x = Bildnummer + 1 + Rauheit (alte Formen ohne Bild bleiben unter 1).
export const ECHT = { 0: '7fd6e1', 1: 'aa0bec', 2: '2866ef', 3: '122a22', 4: '6c48c9', 5: '22abe5', 6: '955edc', 7: '055ff8', 8: '3be03b', 9: 'e2678d', 10: '892b26', 11: 'eea276', 12: '22015d', 13: 'ca1962', 14: 'cbc508', 15: '680e4a', 16: 'cbc508' /* a350a4 hat keine Vorderräder */, t: '9e8f92' };
export const uBild = { value: null };
const D = new Map(), G = new Map(); let stufe = 0;
export const echtAn = () => stufe > 0;
export const modelleLaden = (q) => Promise.all([menschenLaden(q), haeuserLaden(q), autosLaden(q)]);
const AN = [...new Set(Object.values(ECHT))];
const autosLaden = modellLader({ name: 'Autos', u: uBild, leer: [62, 61, 60], dateien: () => AN.map((n) => import(`../../assets/models/auto/${n}.js`)), bilder: (m) => [m.a], setz: (S) => { stufe = S; },
  auspacken: (R) => R.forEach((m, i) => { if (!D.has(AN[i])) D.set(AN[i], lies(Uint8Array.from(atob(m.b), (c) => c.charCodeAt(0)).buffer, i)); }) });
function lies(b, bild) {
  const n = new DataView(b).getUint32(0, true), K = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); let o = 4 + n; const nimm = (A, k) => { const a = new A(b, o, k); o += a.byteLength + (4 - a.byteLength % 4) % 4; return a; };
  K.netze = K.stufen.map(({ v, i, gr }) => {
    const p = nimm(Int16Array, v * 3), nn = nimm(Int8Array, v * 3), u = nimm(Uint16Array, v * 2), c = nimm(Uint8Array, v * 3), s = nimm(Uint8Array, v * 2), w = nimm(Int16Array, v * 2), ix = nimm(Uint16Array, i), P = new Float32Array(v * 3), F = new Float32Array(v * 3), S = new Float32Array(v * 4);
    for (let k = 0; k < v * 3; k++) { P[k] = p[k] / 4000; F[k] = (c[k] / 255) ** 2; }
    for (let k = 0; k < v; k++) { if (!nn[k * 3] && !nn[k * 3 + 1] && !nn[k * 3 + 2]) nn[k * 3 + 1] = 127;   // ohne Richtung würde das ganze Bild schwarz
      S[k * 4] = bild + 1 + Math.min(0.98, s[k * 2] / 255); S[k * 4 + 1] = s[k * 2 + 1] / 255; S[k * 4 + 2] = w[k * 2] / 4000; S[k * 4 + 3] = w[k * 2 + 1] / 4000; }
    return { a: { position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(nn, 3, true), uv: new THREE.BufferAttribute(u, 2, true), color: new THREE.BufferAttribute(F, 3), aStoff: new THREE.BufferAttribute(S, 4) }, ix, gr };
  });
  K.R = K.rad.reduce((q, r) => q + r[1], 0) / K.rad.length; K.hoch = K.mass[4]; return K;
}
const netz = (a, ix) => { const g = new THREE.BufferGeometry(); for (const [k, x] of Object.entries(a)) g.setAttribute(k, x); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g; };
// Platz des Fahrerkopfs: aus den Scheiben berechnet (unter dem Dach, hinter der Windschutzscheibe)
export function echtSitz(k) {
  const K = stufe && D.get(ECHT[k]); if (!K) return null; if (K.sitz) return K.sitz; const { a, ix, gr } = K.netze[0], P = a.position.array; let y1 = 0, y0 = 9, z1 = -9, x1 = 0; for (let i = gr[0]; i < gr[0] + gr[1]; i++) { const v = ix[i] * 3; y1 = Math.max(y1, P[v + 1]); y0 = Math.min(y0, P[v + 1]); z1 = Math.max(z1, P[v + 2]); x1 = Math.max(x1, Math.abs(P[v])); }
  return (K.sitz = [Math.min(0.42, x1 * 0.5), y1 - 0.17, z1 - (y1 > 1.75 ? 0.95 : 1.2)]);
}
let FG; const fahrer = () => { if (FG !== undefined) return FG; const g = alltag(0, 2, { innen: true }).auto, s = g.attributes.aStoff, I = []; for (let i = 0; i < s.count; i++) if (s.getW(i) < 0) I.push(i); if (!I.length) return (FG = null); const n = new THREE.BufferGeometry(); for (const q of ['position', 'normal', 'color', 'aStoff']) { const a = g.attributes[q], z = a.itemSize, B = new Float32Array(I.length * z); I.forEach((v, j) => { for (let e = 0; e < z; e++) B[j * z + e] = a.array[v * z + e]; }); n.setAttribute(q, new THREE.BufferAttribute(B, z)); } n.computeBoundingBox(); const b = n.boundingBox; n.translate(-0.36, -(b.max.y - 0.12), -(b.min.z + b.max.z) / 2 + 0.12); return (FG = n); };
export const echtRad = (k) => (stufe ? D.get(ECHT[k])?.R : 0);
export const echtHoch = (k) => (stufe ? D.get(ECHT[k])?.hoch : 0);
// gleiche Rückgabe wie alltag(): fein 2 nah, 1 Parkplatz, 0 weit weg
export function echtAuto(k, fein, { licht = false, innen = false } = {}) {
  const K = stufe && D.get(ECHT[k]); if (!K) return null; const key = [k, fein, licht, innen].join(); if (G.has(key)) return G.get(key);
  const { a, ix, gr } = K.netze[2 - fein], [g0, g1, g2] = gr, rest = innen ? new Uint16Array(g0 + g2) : ix; if (innen) { rest.set(ix.subarray(0, g0)); rest.set(ix.subarray(g0 + g1), g0); }
  let L = null; if (licht) {   // Leuchten: dieselben Flächen, ein Hauch davor; vorne warmweiß, hinten rot
    const q = [], f = [], P = a.position.array, N = a.normal.array; for (let i = g0 + g1; i < ix.length; i++) { const v = ix[i] * 3; q.push(P[v] + N[v] / 127 * 0.004, P[v + 1] + N[v + 1] / 127 * 0.004, P[v + 2] + N[v + 2] / 127 * 0.004); f.push(...(P[v + 2] > 0 ? [0.34, 0.33, 0.55] : [0.3, 0.008, 0.008])); }
    if (!q.length) { q.push(0, 0, 0, 0, 0, 0, 0, 0, 0); f.push(0, 0, 0, 0, 0, 0, 0, 0, 0); }
    L = new THREE.BufferGeometry(); L.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); L.setAttribute('color', new THREE.Float32BufferAttribute(f, 3));
  }
  const r = { auto: netz(a, rest), licht: L, glas: innen ? netz(a, ix.slice(g0, g0 + g1)) : null }; if (innen) { const [x, y, z] = echtSitz(k), A = r.auto, F = fahrer(); if (F) { const p = F.attributes.position, n = p.count, m = A.attributes.position.count, neu = new THREE.BufferGeometry(); for (const [q, s, v] of [['position', 3, 1], ['normal', 3, 127], ['color', 3, 1], ['aStoff', 4, 1], ['uv', 2, 0]]) { const a0 = A.attributes[q], T = a0.array.constructor, B = new T((m + n) * s); B.set(a0.array); for (let i = 0; i < n * s; i++) { let w = v ? F.attributes[q].array[i] * v : 0; if (q === 'position') w += [x, y, z][i % 3]; B[m * s + i] = w; } neu.setAttribute(q, new THREE.BufferAttribute(B, s, a0.normalized)); }
    const I = new (m + n > 65535 ? Uint32Array : Uint16Array)(rest.length + n); I.set(rest); for (let i = 0; i < n; i++) I[rest.length + i] = m + i; neu.setIndex(new THREE.BufferAttribute(I, 1)); r.auto = neu; } } G.set(key, r); return r;
}
