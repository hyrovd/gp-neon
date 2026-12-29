import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { NetCity, NOISE, worldPos } from './NetCity.js?v=20261229162054';
import { plane, InselLeben } from './InselLeben.js?v=20261229162054';
import { hausStil, mattShader } from './InselHaus.js?v=20261229162054';
import { F, fotoAn, fotoEinbau, fotoGlsl, fotoKey, fotoStoff } from '../utils/foto.js?v=20261229162054';

// Fotos für Wände, Dächer und Holz der Insel. Läuft am Ende von mattShader (dort sind N, p, q, c, up, leaf und wood bekannt):
// erst Foto-Nummer und Grundfarbe je Hausstil wählen, dann genau EIN Foto holen. Gerechnete Ziegel und Bretter werden dabei ersetzt, nicht überlagert.
const nr = (n) => F('stadt', n);
const inselFoto = () => `diffuseColor.rgb *= k;
          vec3 fdx = dFdx(p), fdy = dFdy(p);
          if (uFA > 0.5 && !leaf) {
            int fl = -1; float fm = 2.4, fk = 1.0, fr = 1.0, un = 0.92 * mix(0.68, 1.0, smoothstep(0.0, 1.6, p.y)); vec3 fc = diffuseColor.rgb; bool dach = up > 0.25 && up < 0.93 && N.y > 0.0;
            if (wood) { fl = ${nr('bretter')}; fm = 1.8; }
            else if (dach) { fl = c.r > c.b * 1.35 ? ${nr('dachrot')} : ${nr('dachgrau')}; fc = c * un; fr = 1.2; }
            else if (up < 0.25 && vStil > 0.9) {
              float fa = floor(vStil + 0.02), fz = fract(vStil + 0.02) / 0.92; fl = ${nr('putz')}; fm = 3.4; fk = 0.85;
              if (fa > 2.5 && fa < 4.5 && q.y < 1.0) { fl = ${nr('bruchstein')}; fm = 2.0; fk = 1.0; fc = vec3(0.5, 0.47, 0.43) * un; }
              else if (fa > 1.5 && fa < 2.5 && abs(q.y - 6.0) > 0.16) { fl = fz < 0.7 ? ${nr('ziegelrot')} : ${nr('ziegelhell')}; fm = 2.4; fk = 1.0; fc = (fz < 0.35 ? vec3(0.55, 0.19, 0.12) : fz < 0.7 ? vec3(0.62, 0.36, 0.2) : vec3(0.7, 0.55, 0.4)) * un; }
              else if (fa > 3.5 && fa < 4.5) { fl = ${nr('bretterhell')}; fm = 2.6; fk = 1.0; fc = (fz < 0.3 ? vec3(0.52, 0.12, 0.09) : fz < 0.55 ? vec3(0.26, 0.4, 0.5) : fz < 0.8 ? vec3(0.88, 0.86, 0.8) : vec3(0.36, 0.45, 0.28)) * un; }
              else if (fa > 4.5) { fl = ${nr('naturstein')}; fk = 1.0; fc = vec3(0.63, 0.56, 0.46) * un; }
            }
            else if (up < 0.25) { if (min(c.r, min(c.g, c.b)) > 0.28) { fl = ${nr('putz')}; fm = 3.4; fk = 0.75; } }
            else { fl = ${nr('betonboden')}; fm = 3.2; fk = 0.6; fr = 0.6; }
            if (fl >= 0) {
              vec3 fA = abs(N.x) > abs(N.z) ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), fB2 = vec3(0.0, 1.0, 0.0); float fs = 1.0;
              if (up > 0.93) { fA = vec3(1.0, 0.0, 0.0); fB2 = vec3(0.0, 0.0, 1.0); } else if (dach) fs = 1.0 / sqrt(max(0.1, 1.0 - up * up));   // Dachziegel liegen auf der Schräge, nicht gestaucht
              fotoQ(vec2(dot(p, fA), dot(p, fB2) * fs), vec2(dot(fdx, fA), dot(fdx, fB2) * fs), vec2(dot(fdy, fA), dot(fdy, fB2) * fs), fA, dach ? normalize(fB2 - N * N.y) : fB2);
              diffuseColor.rgb = foto(fc, fl, fm, fk, fr); normal = normalize(normal + (viewMatrix * vec4(fWN, 0.0)).xyz);
            }
          } }`;

// Follower City (neue Stadt): Inseln mit echten Straßen UM die Häuser, Ringstraßen und Brücken.
// Daten: assets/follower/stadt26.model.js (Häuser) + stadt26.map.js (Raster: frei/niedrig/hoch/Wasser + Straßen-Graph).
// Kollision über ein Abstandsfeld (glatt, keine unsichtbaren Kanten), Straßen als Netz aus Kreuzungen und Kanten.

export const S = 4.5;                       // Meter pro Modell-Einheit
const CX = 15, CY = -79;                    // Mitte des Modells
export const ISLAND_SIZE = 1680;
const wx = (x) => (x - CX) * S, wz = (y) => -(y - CY) * S;

let prep = null;
export function prepareIslandCity() {
  if (!prep) {
    prep = Promise.all([import('../../assets/follower/stadt26.model.js?v=20261229162054'), import('../../assets/follower/stadt26.map.js?v=20261229162054')]).then(async ([m, map]) => {
      const bin = atob(m.default), buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/');
      const g = await new GLTFLoader().setDRACOLoader(draco).parseAsync(buf.buffer, '');
      draco.dispose();
      return { island: true, model: g.scene, map: map.default };
    }).catch((e) => { prep = null; throw e; });
  }
  return prep;
}

function unpack(map) {
  const b = atob(map.grid), out = new Uint8Array(map.w * map.h);
  for (let i = 0, o = 0; i < b.length;) {
    const c = b.charCodeAt(i++), v = c >> 6; let n = c & 63;
    if (!n) { n = b.charCodeAt(i) | b.charCodeAt(i + 1) << 8; i += 2; }
    out.fill(v, o, o += n);
  }
  return out;
}

// Modell-Einheiten -> Meter
const metres = (p) => p.map((v, i) => (i % 2 ? wz(v) : wx(v)));

export class IslandCity extends NetCity {
  constructor(data, { quality = 'high' } = {}) {
    const m = data.map;
    super({
      w: m.w, h: m.h, cell: S / m.res, ox: wx(m.x0), oz: wz(m.y1), grid: unpack(m), nodes: m.nodes.map(metres),
      edges: m.edges.map(([a, b, w, k, name, p]) => [a, b, w * S, k, name, metres(p)]), roads: m.roads.map(([w, k, p]) => [w * S, k, metres(p)]),
    }, { quality, size: ISLAND_SIZE });
    this.kind = 'follower'; this.island = true;
    // echte Haustüren, Plätze für Menschen und Marktstände (aus dem Modell)
    const E = m.extra; this.extra = E && { doors: E.doors.map(([x, y, nx, ny, r, g]) => ({ x: wx(x), z: wz(y), nx, nz: -ny, r: r * S, g })), people: E.people.map(([x, y]) => [wx(x), wz(y)]), stalls: E.stalls.map(([x, y, a]) => [wx(x), wz(y), a]) };
    this.#model(data.model); this.waende = this.extra ? hausStil(this.chunks, this.extra.doors, S, CX, CY) : 0;
    const L = plane(this, S, CX, CY, ISLAND_SIZE); this.marks.push(...L.fest); this.neuFest(); this.leben = new InselLeben(this, L, ISLAND_SIZE); this.gras = this.leben.gras;
  }

  // Platz freiräumen (Villa, Landeplatz); liefert eine Funktion, die alles zurückbringt
  moebelWeg(x, z, r) {
    const M = new THREE.Matrix4(), O = new THREE.Matrix4().makeScale(0, 0, 0), un = [], F = this.sdf, F0 = this.sdf0, alt = [], c = this.cell, R = r + 2;
    for (const { m } of this.leben.tiles) for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); if (Math.hypot(M.elements[12] - x, M.elements[14] - z) < r) { un.push([m, i, M.clone()]); m.setMatrixAt(i, O); m.instanceMatrix.needsUpdate = true; } }
    for (let j = Math.max(0, Math.floor((z - R - this.oz) / c)); j <= Math.min(this.h - 1, (z + R - this.oz) / c); j++) for (let i = Math.max(0, Math.floor((x - R - this.ox) / c)); i <= Math.min(this.w - 1, (x + R - this.ox) / c); i++) { const o = j * this.w + i; if (F0[o] > F[o] && Math.hypot(this.ox + (i + 0.5) * c - x, this.oz + (j + 0.5) * c - z) < R) { alt.push(o, F[o]); F[o] = F0[o]; } }
    return () => { for (const [m, i, q] of un) { m.setMatrixAt(i, q); m.instanceMatrix.needsUpdate = true; } for (let k = 0; k < alt.length; k += 2) F[alt[k]] = alt[k + 1]; };
  }
  update(dt, time, cam) { const neu = cam && this.cullT - dt <= 0; super.update(dt, time, cam); this.leben?.update(time, cam, neu); }

  // Dachhöhen für den Hubschrauber: größte Modell-Höhe je 2-m-Zelle (beim ersten Gebrauch berechnet)
  #roofs() {
    const c = this.rc = 2, n = this.rn = Math.ceil(ISLAND_SIZE / c), F = this.roofF = new Float32Array(n * n), H = ISLAND_SIZE / 2, X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0];
    for (const ch of this.chunks) {
      if (ch.flat || ch.mesh.name === 'durch') continue;
      const g = ch.mesh.geometry, P = g.attributes.position, I = g.index, N = I ? I.count : P.count;
      for (let i = 0; i < N; i += 3) {
        for (let k = 0; k < 3; k++) { const v = I ? I.getX(i + k) : i + k; X[k] = ((P.getX(v) - CX) * S + H) / c; Y[k] = P.getY(v) * S; Z[k] = ((P.getZ(v) + CY) * S + H) / c; }
        const top = Math.max(Y[0], Y[1], Y[2]); if (top < 1.2) continue;
        const x0 = Math.max(0, Math.floor(Math.min(X[0], X[1], X[2]))), x1 = Math.min(n - 1, Math.floor(Math.max(X[0], X[1], X[2]))), z0 = Math.max(0, Math.floor(Math.min(Z[0], Z[1], Z[2]))), z1 = Math.min(n - 1, Math.floor(Math.max(Z[0], Z[1], Z[2])));
        const d = (X[1] - X[0]) * (Z[2] - Z[0]) - (X[2] - X[0]) * (Z[1] - Z[0]), small = (x1 - x0) * (z1 - z0) < 6 || Math.abs(d) < 0.01;
        for (let a = x0; a <= x1; a++) for (let b = z0; b <= z1; b++) {
          let y = top;
          if (!small) { const px = a + 0.5, pz = b + 0.5, u = ((px - X[0]) * (Z[2] - Z[0]) - (X[2] - X[0]) * (pz - Z[0])) / d, v = ((X[1] - X[0]) * (pz - Z[0]) - (px - X[0]) * (Z[1] - Z[0])) / d; if (u < -0.1 || v < -0.1 || u + v > 1.1) continue; y = Y[0] + (Y[1] - Y[0]) * u + (Y[2] - Y[0]) * v; }
          if (y > F[b * n + a]) F[b * n + a] = y;
        }
      }
    }
  }
  roofAt(x, z) {
    if (!this.roofF) this.#roofs();
    const a = Math.floor((x + ISLAND_SIZE / 2) / this.rc), b = Math.floor((z + ISLAND_SIZE / 2) / this.rc);
    return a < 0 || b < 0 || a >= this.rn || b >= this.rn ? 0 : this.roofF[b * this.rn + a];
  }

  #model(src) {
    const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o });
    const ground = (dark, amp, foto) => {
      const m = std({ roughness: 1 });
      m.onBeforeCompile = (sh) => {
        worldPos(sh);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; ${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
          { vec2 p = vWp.xz; float f = clamp(length(vViewPosition) / 70.0, 0.0, 1.0);
            float a = iN(p * 0.09), b = iN(p * 0.8), c = mix(iN(p * vec2(9.0, 5.0)), 0.5, f), d = mix(iN(p * vec2(23.0, 31.0)), 0.5, f);
            diffuseColor.rgb *= ${dark} * (1.0 + ${amp} * (a * 0.5 + b * 0.3 + c * 0.5 + d * 0.6 - 0.95)); }`);
      };
      m.customProgramCacheKey = () => 'icG' + dark + amp; return fotoStoff(m, 'stadt', foto, { m: 3.2, k: 0.9, r: 0.9, natur: true, glanz: false });
    };
    const glass = std({ roughness: 0.07, metalness: 0.55, envMapIntensity: 1.5 });
    glass.onBeforeCompile = (sh) => {
      worldPos(sh);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; ${NOISE}`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  { float k = iH(floor(vWp.xz / 3.5) + floor(vWp.y / 3.2) * 7.0); totalEmissiveRadiance += vec3(1.0, 0.62, 0.28) * step(0.52, k) * (0.35 + 0.5 * k); }');
    };
    const matt = std({ roughness: 0.82 });
    matt.onBeforeCompile = mattShader;
    if (fotoAn('stadt')) {
      matt.onBeforeCompile = (sh) => {
        mattShader(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${fotoGlsl('stadt')}`).replace('diffuseColor.rgb *= k; }', inselFoto);
        fotoEinbau({ uniforms: sh.uniforms, vertexShader: '', fragmentShader: '' }, 'stadt');   // nur die Uniforms, Farbe und Relief setzt inselFoto selbst
      };
      matt.customProgramCacheKey = () => 'icMatt' + fotoKey('stadt');
    }
    const licht = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.7, 1.7, 1.7), toneMapped: false });
    licht.onBeforeCompile = (sh) => { worldPos(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; ${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
      if (diffuseColor.r > 1.2 && diffuseColor.g > diffuseColor.b * 1.2) { float k = iH(floor(vec2(vWp.x + vWp.z, vWp.y) / 3.1)), y = fract(vWp.y / 3.1); diffuseColor.rgb = vec3(1.55, 0.95, 0.42) * (0.5 + 0.55 * k) * (0.7 + 0.45 * iN(vec2(vWp.x + vWp.z, vWp.y) * 1.4)) * (0.8 + 0.4 * y); }`); };
    const mats = {
      matt, glanz: std({ roughness: 0.28 }), metall: std({ roughness: 0.3, metalness: 0.85 }), glas: glass, licht,
      gras: ground('0.62', '0.75', 'gras'), sand: ground('0.85', '0.35', 'sand'), durch: std({ roughness: 0.1, transparent: true, opacity: 0.4, depthWrite: false }), bild: new THREE.MeshStandardMaterial({ roughness: 0.6, alphaTest: 0.4 }),
    };
    this.chunks = [];
    const holder = new THREE.Group(); holder.scale.setScalar(S); holder.position.set(-CX * S, 0, CY * S);
    src.updateMatrixWorld(true);
    src.traverse((o) => {
      if (!o.isMesh) return;
      const k = (o.material.name || '').replace('k_', '');
      if (k === 'bild' && !mats.bild.map) { mats.bild.map = o.material.map; mats.bild.map.anisotropy = 4; mats.bild.emissive = new THREE.Color('#ffffff'); mats.bild.emissiveMap = o.material.map; mats.bild.emissiveIntensity = 0.3; }
      const m = new THREE.Mesh(o.geometry, mats[k] || mats.matt);
      const flat = k === 'gras' || k === 'sand';
      m.receiveShadow = true; m.castShadow = !flat && k !== 'durch' && k !== 'licht'; m.matrixAutoUpdate = false; m.name = k;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox, c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
      holder.add(m);
      this.chunks.push({ mesh: m, tile: (o.name || o.parent.name).split('_')[1], x: (c.x - CX) * S, z: (c.z + CY) * S, r: Math.hypot(s.x, s.z) / 2 * S, h: b.max.y * S, shadow: m.castShadow, flat });
    });
    this.group.add(holder);
    // alles aus einem Viertel erscheint gemeinsam (sonst schweben in der Ferne Dächer ohne Wände)
    const T = new Map();
    for (const c of this.chunks) { const t = T.get(c.tile) || { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, h: 0 }; T.set(c.tile, t); t.x0 = Math.min(t.x0, c.x - c.r); t.x1 = Math.max(t.x1, c.x + c.r); t.z0 = Math.min(t.z0, c.z - c.r); t.z1 = Math.max(t.z1, c.z + c.r); t.h = Math.max(t.h, c.h); }
    for (const c of this.chunks) { const t = T.get(c.tile); c.x = (t.x0 + t.x1) / 2; c.z = (t.z0 + t.z1) / 2; c.r = Math.min(170, Math.max(t.x1 - t.x0, t.z1 - t.z0) / 2); c.h = t.h; }
  }
}
