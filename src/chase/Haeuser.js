import * as THREE from 'three';
import { modellLader } from '../utils/foto.js?v=20261230143950';
import { ABEND } from './Tageslicht.js?v=20261230143950';

// Echte Hausmodelle (CC BY 4.0, Quellen in assets/models/haus/QUELLEN.txt). Je Turm der Stadt das Modell, das von der Größe am besten passt; nah genau, weit weg einfach.
// Name -> [Meter je Einheit, Obergrenze der Höhe]
const LISTE = { '0774fd': 0.01, '0915a9': 0.01, '14e3d5': 0.01, '1f341f': 0.01, '2dd3bd': 0.01, '3461ee': 0.01, '38dbab': 0.01, '4d2c3f': 0.01, '6488ad': 0.01, '8c753b': 0.01, b81384: 18, ba3769: 16, be7583: 0.01, c6ccc9: 0.02, dcf171: 0.01, ee64e1: 0.01, f8c0a5: 0.01, fbf28e: 0.01 };
let M = null, stufe = 0; const uHB = { value: null };
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const HN = Object.keys(LISTE), KAPUTT = new Set(['ba3769', 'ee64e1']);   // eine Seite ohne Fenster, fehlende Wandstücke
export const haeuserLaden = modellLader({ name: 'Häuser', hoch: 1024, u: uHB, dateien: () => HN.map((n) => import(`../../assets/models/haus/${n}.js`)), bilder: (m) => [m.a], setz: (S) => { stufe = S; },
  auspacken: (R) => { M ||= R.map((m, i) => lies(Uint8Array.from(atob(m.b), (c) => c.charCodeAt(0)).buffer, i, LISTE[HN[i]])); } });
function lies(b, bild, meter) {
  const n = new DataView(b).getUint32(0, true), K = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); let o = 4 + n; const nimm = (A, k) => { const a = new A(b, o, k); o += a.byteLength + (4 - a.byteLength % 4) % 4; return a; };
  const [nah, fern] = K.stufen.map(({ v, i }) => {
    const p = nimm(Int16Array, v * 3), nn = nimm(Int8Array, v * 3), u = nimm(Uint16Array, v * 2), ix = nimm(Uint16Array, i), P = new Float32Array(v * 3), L = new Float32Array(v * 3), g = new THREE.BufferGeometry();
    for (let k = 0; k < v; k++) { for (let q = 0; q < 3; q++) P[k * 3 + q] = p[k * 3 + q] / 10000; L[k * 3] = u[k * 2] / 1024; L[k * 3 + 1] = u[k * 2 + 1] / 1024; L[k * 3 + 2] = bild; if (!nn[k * 3] && !nn[k * 3 + 1] && !nn[k * 3 + 2]) nn[k * 3 + 1] = 127; }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3, true)); g.setAttribute('aLage', new THREE.BufferAttribute(L, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g;
  });
  // Höhenkarte 24 x 24: wie hoch das Modell an jeder Stelle ist
  const N = 24, hk = new Float32Array(N * N), A = nah.attributes.position.array, I = nah.index.array;
  for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], [ax, ay, az, bx, by, bz, cx, cy, cz] = [A[a], A[a + 1], A[a + 2], A[b], A[b + 1], A[b + 2], A[c], A[c + 1], A[c + 2]], q = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(q) < 1e-7) continue;
    const g = (v) => Math.max(0, Math.min(N - 1, Math.floor((v + 0.5) * N))); for (let j = g(Math.min(az, bz, cz)); j <= g(Math.max(az, bz, cz)); j++) for (let i = g(Math.min(ax, bx, cx)); i <= g(Math.max(ax, bx, cx)); i++) { const x = (i + 0.5) / N - 0.5, z = (j + 0.5) / N - 0.5, u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / q, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / q; if (u < -0.01 || v < -0.01 || u + v > 1.01) continue; hk[j * N + i] = Math.max(hk[j * N + i], u * ay + v * by + (1 - u - v) * cy); } }
  return { nah, fern, m: K.mass.map((x) => x * meter), hk: (x, z) => hk[Math.max(0, Math.min(N - 1, Math.floor((z + 0.5) * N))) * N + Math.max(0, Math.min(N - 1, Math.floor((x + 0.5) * N)))] };
}
function stoff() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0, envMapIntensity: 1.1, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uHB = uHB; s.uniforms.uAbend = ABEND; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aLage; varying vec3 vLage, vHw; varying float vHy;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLage = aLage; vHy = position.y;\n#ifdef USE_INSTANCING\nvHw = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;\n#else\nvHw = position;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLage, vHw; varying float vHy; uniform sampler2DArray uHB; uniform float uAbend;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  if (uAbend > 0.01) { vec3 z = floor(vec3(vHw.x / 3.4, vHw.y / 3.3, vHw.z / 3.4) + 0.013); float r = fract(sin(dot(z, vec3(12.99, 78.23, 37.72))) * 43758.55), an = step(1.0 - 0.45 * uAbend, r);   // jedes Zimmer hat sein eigenes Licht
    vec3 fl = normalize(cross(dFdx(vHw), dFdy(vHw)) + vec3(0.0, 1e-9, 0.0));   // Dächer und Decken haben keine Fenster
    totalEmissiveRadiance += gl * an * step(abs(fl.y), 0.6) * mix(vec3(1.0, 0.62, 0.28), vec3(0.8, 0.88, 1.0), step(0.86, fract(r * 57.0))) * (0.35 + 0.65 * fract(r * 91.0)) * uAbend * step(0.02, vHy); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 hb = texture(uHB, vec3(vLage.xy, floor(vLage.z + 0.5))).rgb; hb = mix(vec3(dot(hb, vec3(0.3, 0.55, 0.15))), hb, 1.0 - 0.6 * smoothstep(0.08, 0.3, hb.b - hb.r)); float hl = dot(hb, vec3(0.3, 0.55, 0.15)), gl = clamp(smoothstep(0.17, 0.06, hl) + smoothstep(0.06, 0.13, hb.b - hb.r), 0.0, 1.0);   /* Fenster: fast schwarz oder deutlich blau; ein leichter Blaustich auf grauen Mauern zählt nicht */\ndiffuseColor.rgb = mix(min(pow(hb, vec3(0.72)) * 1.1, vec3(0.92)), hb, gl) * mix(diffuseColor.rgb, vec3(1.0), gl) * (0.72 + 0.28 * smoothstep(0.0, 0.1, vHy));')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.16, gl);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.35 * gl;');
  };
  m.customProgramCacheKey = () => 'echthaus7'; return m;
}

// Türme verteilen. Gibt die Menge der ersetzten Türme und ein Objekt zum Umschalten nah/fern zurück
export function echteHaeuser(city, L) {
  const weg = new Set(); if (!stufe || !M) return { weg, cull() {} };
  const je = M.map(() => []), O = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), Z = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), F = ['#fff6e8', '#ffe3c4', '#f6efe2', '#ffd5bf', '#d9ece6', '#fff0d2', '#f7d9d6', '#e8e6dc'];
  for (const t of L.towers) {
    const [x, z, w, d, h, tag] = t; if (tag || h < 7 || L.pads.some(([a, b]) => Math.hypot(a - x, b - z) < 32)) continue;
    const H = Math.max(h, city.roofAt(x, z)); let b = 1e9, bi = 0, br = 0;
    M.forEach(({ m }, i) => { for (const r of [0, 1]) { const sx = (r ? d : w) / m[0], sz = (r ? w : d) / m[2], sy = H / m[1], s = Math.sqrt(sx * sz), k = Math.abs(Math.log(sx / sz)) * 1.1 + Math.abs(Math.log(sy / s)) + Math.abs(Math.log(s)) * 0.45 + hash(x + i * 7.7, z - i * 3.1) * 0.45 + je[i].length * 0.045 + (i === 10 ? 0.35 : 0) + (KAPUTT.has(HN[i]) ? 99 : 0); if (k < b) { b = k; bi = i; br = r; } } });
    const dreh = !br && hash(z, x) < 0.5 ? 1 : -1, m = O.compose(P.set(x, -0.15, z), Q.setFromAxisAngle(up, br ? Math.PI / 2 : dreh > 0 ? 0 : Math.PI), Z.set(br ? d : w, H + 0.15, br ? w : d)).clone(); je[bi].push({ x, z, m, c: new THREE.Color(F[Math.floor(hash(x * 1.3, z) * F.length)]) }); weg.add(t); city.dachHoch?.(x, z, w, d, (u, v) => Math.max(3, (br ? M[bi].hk(-v, u) : M[bi].hk(u * dreh, v * dreh)) * (H + 0.15) - 0.15));
  }
  const mat = stoff(), S = je.map((l, i) => (l.length ? [M[i].nah, M[i].fern].map((g, k) => { const q = new THREE.InstancedMesh(g, mat, l.length); q.name = 'EchtHaus'; q.count = 0; q.frustumCulled = false; q.castShadow = !k; q.receiveShadow = true; q.setColorAt(0, l[0].c); city.group.add(q); return q; }) : null)), D = city.quality === 'ultra' ? 230 : city.quality === 'high' ? 170 : 100; let lx = 1e9, lz = 0;
  return { weg, zahl: je.map((l) => l.length), cull(p, weit = 1e9) {
    if (Math.hypot(p.x - lx, p.z - lz) < 12) return; lx = p.x; lz = p.z;
    je.forEach((l, i) => { if (!l.length) return; const [a, b] = S[i]; let na = 0, nb = 0; for (const o of l) { const e = Math.hypot(o.x - p.x, o.z - p.z); if (e < D) { a.setMatrixAt(na, o.m); a.setColorAt(na++, o.c); } else if (e < weit) { b.setMatrixAt(nb, o.m); b.setColorAt(nb++, o.c); } } a.count = na; b.count = nb; for (const q of [a, b]) { q.instanceMatrix.needsUpdate = true; q.instanceColor.needsUpdate = true; } });
  } };
}
