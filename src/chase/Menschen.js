import * as THREE from 'three';
import { modellLader } from '../utils/foto.js?v=20261230143950';

// Echte Menschen (Microsoft Rocketbox, MIT, siehe assets/models/leute/QUELLEN.txt): ein Netz je Mensch, 15 Gelenke wie in Figure.js, ohne Waffen
const FRAUEN = ['Female_Adult_01', 'Female_Adult_05', 'Female_Adult_07', 'Female_Adult_08', 'Female_Adult_09', 'Female_Adult_13', 'Female_Adult_15', 'Female_Adult_17'], MAENNER = ['Male_Adult_01', 'Male_Adult_02', 'Male_Adult_03', 'Male_Adult_05', 'Male_Adult_06', 'Male_Adult_08', 'Male_Adult_12', 'Male_Adult_13', 'Male_Adult_15', 'Male_Adult_16', 'Male_Adult_17'];
const BUERO = ['Business_Female_01', 'Business_Male_02', 'Business_Female_02', 'Business_Male_05'], ALLE = [...FRAUEN, ...MAENNER, ...BUERO, 'Police_Male_02', 'Police_Male_03', 'Construction_Male_03'];
const GELENK = ['hip', 'chest', 'head', 'aLa', 'aLb', 'hL', 'aRa', 'aRb', 'hR', 'lLa', 'lLb', 'fL', 'lRa', 'lRb', 'fR'];
let M = null, stufe = 0; const uMB = { value: null }; const stoffe = {};
export const menschenLaden = modellLader({ name: 'Menschen', u: uMB, dateien: () => ALLE.map((n) => import(`../../assets/models/leute/${n}.js`)), bilder: (m) => [m.a, m.k], vorab: ['Male_Adult_06', 'Male_Adult_08'].flatMap((n) => [ALLE.indexOf(n) * 2, ALLE.indexOf(n) * 2 + 1]), setz: (S) => { stufe = S; },
  auspacken: (R) => { M ||= Object.fromEntries(R.map((m, i) => [ALLE[i], lies(Uint8Array.from(atob(m.b), (c) => c.charCodeAt(0)).buffer, i)])); } });
function lies(b, nr) {
  const n = new DataView(b).getUint32(0, true), K = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); let o = 4 + n; const nimm = (A, k) => { const a = new A(b, o, k); o += a.byteLength + (4 - a.byteLength % 4) % 4; return a; };
  const v = K.v, p = nimm(Int16Array, v * 3), no = nimm(Int8Array, v * 3), u = nimm(Uint16Array, v * 2), t = nimm(Uint8Array, v), si = nimm(Uint8Array, v * 4), sw = nimm(Uint8Array, v * 4), ix = nimm(Uint16Array, K.i), P = new Float32Array(v * 3), L = new Float32Array(v * 4);
  for (let k = 0; k < v; k++) {
    for (let q = 0; q < 3; q++) P[k * 3 + q] = p[k * 3 + q] / 1e4; if (!no[k * 3] && !no[k * 3 + 1] && !no[k * 3 + 2]) no[k * 3 + 1] = 127;
    let x = u[k * 2] / 65535, y = u[k * 2 + 1] / 65535; const a = t[k]; if (a) { x = 0.002 + x * 0.496 + (a > 1 ? 0.5 : 0); if (a > 1) y = 0.002 + y * 0.496 + (a < 5 ? 0.5 : 0); }
    L.set([x, y, nr * 2 + (a ? 1 : 0), a], k * 4);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(no, 3, true)); g.setAttribute('aBild', new THREE.BufferAttribute(L, 4)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); g.setIndex(new THREE.BufferAttribute(ix, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.7); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1, -0.2, -1), new THREE.Vector3(1, 2, 1)); return { g, K };
}
export function menschStoff(F = null) {   // F: Farben für Pulli, Hose, Schuhe der eigenen Figur und des Freundes
  const key = F ? JSON.stringify(F) : 0; if (stoffe[key]) return stoffe[key];
  const deck = '\nvec3 mb = texture(uMB, vec3(vBild.xy, floor(vBild.z + 0.5))).rgb; float ma = vBild.w > 1.5 && vBild.w < 2.5 ? texture(uMB, vec3(vBild.x, vBild.y - 0.5, floor(vBild.z + 0.5))).g : 1.0; if (ma < 0.42) discard;';
  const C3 = (c) => { const q = new THREE.Color(c); return `vec3(${q.r.toFixed(4)}, ${q.g.toFixed(4)}, ${q.b.toFixed(4)})`; }, hell = F?.wer === 2 ? '0.42' : '0.16';
  const faerben = F ? `\nif (vBild.w < 0.5) { float l = dot(mb, vec3(0.3, 0.59, 0.11)), haut = smoothstep(1.12, 1.32, mb.g / max(mb.b, 0.004)) * smoothstep(1.15, 1.35, mb.r / max(mb.g, 0.004)) * smoothstep(0.15, 0.4, vBein.z) * smoothstep(3.6, 2.7, mb.r / max(mb.g, 0.004)); vec3 o = ${C3(F.oben)};${F.trim ? ` o = mix(o, ${C3(F.trim)}, smoothstep(0.008, 0.0, abs(vHy - 1.3) - 0.032));` : ''}\n  if (vBein.x < 0.5) mb = mix(o * clamp(l / ${hell}, 0.25, 1.7), mb, haut);${F.hose ? ` else if (vBein.y < 0.5) mb = ${C3(F.hose)} * clamp(l / 0.07, 0.3, 1.8);` : ''}${F.schuhe ? ` if (vBein.y > 0.5) mb = ${C3(F.schuhe)} * clamp(0.5 + l * 3.0, 0.5, 1.4);` : ''} }` : '';
  const rein = (s, farbe) => {
    s.uniforms.uMB = uMB; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aBild; varying vec4 vBild;' + (F ? ' varying vec3 vBein; varying float vHy;' : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\nvBild = aBild;' + (F ? ' vHy = position.y; vBein = vec3(0.0); for (int i = 0; i < 4; i++) { float g = skinIndex[i], w = skinWeight[i]; if (g < 0.5 || g > 8.5) vBein.x += w; if (abs(g - 11.0) < 0.5 || abs(g - 14.0) < 0.5) vBein.y += w; if (abs(g - 5.0) < 0.5 || abs(g - 8.0) < 0.5) vBein.z += w; } vBein.z += smoothstep(1.49, 1.52, position.y) * smoothstep(0.13, 0.09, abs(position.x)); if (position.y > 0.98) vBein.x = 0.0;' : ''));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vBild; uniform sampler2DArray uMB;' + (F ? ' varying vec3 vBein; varying float vHy;' : ''));
    if (farbe) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>${deck}${faerben}\ndiffuseColor.rgb *= mb * 1.12;`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vBild.w < 0.5 ? 0.86 : vBild.w < 1.5 ? 0.62 : 0.5;');
  };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide }); m.onBeforeCompile = (s) => rein(s, true); m.customProgramCacheKey = () => 'mensch' + key;
  return (stoffe[key] = m);
}
const hash = (n) => { const s = Math.sin(n * 91.7 + 3.3) * 43758.5; return s - Math.floor(s); };
// Welcher Mensch zu diesem Aussehen passt. Fahrer mit Helm bleiben wie sie sind.
export function menschWahl(L, art) {
  if (!stufe || !M) return null; if (L.zivil) return { ...M[L.zivil === 2 ? 'Male_Adult_08' : 'Male_Adult_06'], F: { wer: L.zivil, oben: L.shirt, trim: L.trim && L.trim !== L.shirt ? L.trim : null, hose: L.pants, schuhe: L.shoes } };
  if (L.kind === 'driver' && !L.mensch || L.helm) return null; const n = L.nr ?? art, aus = (l) => l[(Math.abs(Math.round(n)) * 7 + Math.floor(Math.abs(n) / 19) * 5 + 3) % l.length];
  const name = L.mensch || (L.kind === 'police' || L.kind === 'swat' ? aus(['Police_Male_02', 'Police_Male_03']) : L.kind === 'guard' ? 'Police_Male_03' : L.kind === 'clerk' || L.kind === 'croupier' ? aus(BUERO) : L.kind === 'guest' && L.top === 'suit' ? aus([...BUERO, 'Male_Adult_03', 'Male_Adult_05', ...FRAUEN.slice(0, 3)]) : aus([...FRAUEN, ...MAENNER]));
  return M[name] || null;
}
// Netz an die Gelenke hängen. Rückgabe: Beinlänge im Verhältnis zur gebauten Figur
export function menschBauen(m, { root, hip, chest, head, J }) {
  const j = m.K.j, B = [hip, chest, head, J.armL.a, J.armL.b, J.armL.hand, J.armR.a, J.armR.b, J.armR.hand, J.legL.a, J.legL.b, J.legL.foot, J.legR.a, J.legR.b, J.legR.foot], E = [null, 'hip', 'chest', 'chest', 'aLa', 'aLb', 'chest', 'aRa', 'aRb', 'hip', 'lLa', 'lLb', 'hip', 'lRa', 'lRb'];
  const inv = B.map((b, i) => { const p = j[GELENK[i]], e = E[i] ? j[E[i]] : [0, 0, 0]; b.position.set(p[0] - e[0], p[1] - e[1], p[2] - e[2]); return new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2]); });
  const s = new THREE.SkinnedMesh(m.g, menschStoff(m.F)); s.name = 'Mensch'; s.castShadow = s.receiveShadow = true; s.boundingSphere = m.g.boundingSphere; s.boundingBox = m.g.boundingBox; s.bind(new THREE.Skeleton(B, inv), new THREE.Matrix4()); root.add(s); return j.hip[1] / 0.92;
}
// Als festes Netz in der jetzigen Haltung
export function menschStill(s) {
  const g = new THREE.BufferGeometry(), a = s.geometry.attributes, P = new Float32Array(a.position.count * 3), v = new THREE.Vector3(); s.updateMatrixWorld(true); s.skeleton.update();
  for (let i = 0; i < a.position.count; i++) { v.fromBufferAttribute(a.position, i); s.applyBoneTransform(i, v); v.toArray(P, i * 3); }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aBild', a.aBild); g.setIndex(s.geometry.index); g.computeVertexNormals(); return new THREE.Mesh(g, menschStoff());
}
