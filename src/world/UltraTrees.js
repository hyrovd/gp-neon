import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Detaillierte Bäume nur für die Grafikstufe Ultra (statt der einfachen 5-Ecken-Bäume):
// - Tanne: 7 unregelmäßige, hängende Zweig-Etagen, Spitzen heller
// - Laubbaum: Stamm mit Ästen und eine Krone aus vielen verbeulten Blätter-Büscheln
// Innen/unten dunkler (wie echtes Schattenspiel in der Krone), jede Instanz leicht anders gefärbt,
// alle wiegen sich im Wind (rechnet die Grafikkarte).

let rnd = 1;
const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);

function paint(g, fn) {
  const p = g.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    fn(col, p.getX(i), p.getY(i), p.getZ(i));
    c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

// Kugel/Kegel verbeulen: jede Ecke ein Stück rein/raus (Hash der Position -> nahtlos)
function lumpy(g, amount, freq = 1.7) {
  const p = g.attributes.position, v = new THREE.Vector3();
  const key = (x) => Math.round(x * 1000);
  const map = new Map();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = key(v.x) + ',' + key(v.y) + ',' + key(v.z);
    if (!map.has(k)) map.set(k, 1 + (Math.sin(v.x * freq * 3.1 + v.y * freq * 1.7) * 0.5 + Math.sin(v.z * freq * 2.3 - v.y * freq) * 0.5 + (rand() - 0.5)) * amount);
    const f = map.get(k);
    p.setXYZ(i, v.x * f, v.y * (1 + (f - 1) * 0.5), v.z * f);
  }
  g.computeVertexNormals();
  return g;
}

const strip = (g) => { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; };

function trunk(h, r0, r1, bark) {
  const g = new THREE.CylinderGeometry(r1, r0, h, 9, 4);
  g.translate(0, h / 2, 0);
  return paint(lumpy(g, 0.06, 4), (c, x, y) => c.copy(bark).multiplyScalar(0.7 + 0.3 * Math.min(1, y / h)));
}

function pineGeometry() {
  rnd = 7;
  const bark = new THREE.Color('#4a3424'), dark = new THREE.Color('#12301c'), mid = new THREE.Color('#24502c'), tip = new THREE.Color('#4f7a3c');
  const parts = [trunk(3.2, 0.34, 0.2, bark)];
  const layers = 7;
  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1);
    const r = THREE.MathUtils.lerp(3.0, 0.55, t), h = THREE.MathUtils.lerp(2.6, 1.7, t), y = 2.2 + i * 1.12;
    const g = new THREE.ConeGeometry(r, h, 14, 3, true);
    // Zweige hängen am Rand nach unten, unregelmäßige Länge
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), z = p.getZ(k), yy = p.getY(k), d = Math.hypot(x, z) / r;
      const ang = Math.atan2(z, x), len = 1 + Math.sin(ang * 7 + i * 1.3) * 0.12 + Math.sin(ang * 3 - i) * 0.08;
      p.setXYZ(k, x * len, yy - d * d * 0.45, z * len);
    }
    g.rotateY(i * 0.7);
    g.translate(0, y + h / 2, 0);
    g.computeVertexNormals();
    paint(g, (c, x, yy, z) => {
      const d = Math.min(1, Math.hypot(x, z) / r);
      c.copy(dark).lerp(mid, d).lerp(tip, Math.max(0, d - 0.7) * 2.2 * (0.6 + t * 0.6));
    });
    parts.push(strip(g));
    // Unterseite (damit man von unten nicht durchschaut)
    const u = new THREE.CircleGeometry(r * 0.92, 14);
    u.rotateX(Math.PI / 2); u.translate(0, y + 0.05, 0);
    parts.push(strip(paint(u, (c) => c.copy(dark).multiplyScalar(0.7))));
  }
  return mergeGeometries(parts.map(strip));
}

function broadleafGeometry() {
  rnd = 11;
  const bark = new THREE.Color('#5a4330'), deep = new THREE.Color('#1d3d16'), mid = new THREE.Color('#3d6e25'), sun = new THREE.Color('#7fa443');
  const parts = [trunk(3.6, 0.42, 0.26, bark)];
  // zwei Äste
  for (const [a, tilt] of [[0.4, 0.6], [2.6, 0.5], [4.4, 0.7]]) {
    const b = new THREE.CylinderGeometry(0.09, 0.16, 2.4, 6);
    b.translate(0, 1.2, 0); b.rotateZ(tilt); b.rotateY(a); b.translate(0, 3.0, 0);
    parts.push(strip(paint(b, (c) => c.copy(bark))));
  }
  // Krone aus Büscheln
  const centre = new THREE.Vector3(0, 6.2, 0);
  const blobs = [[0, 6.6, 0, 2.6], [1.7, 5.9, 0.6, 1.9], [-1.6, 6.0, -0.4, 1.9], [0.4, 5.6, 1.8, 1.8], [-0.5, 5.7, -1.8, 1.8], [0.9, 7.8, -0.6, 1.7], [-0.9, 7.6, 0.8, 1.6], [0.2, 8.6, 0.1, 1.2], [2.0, 7.0, -1.2, 1.3], [-2.0, 7.0, 1.1, 1.3]];
  const v = new THREE.Vector3();
  for (const [x, y, z, r] of blobs) {
    const g = lumpy(new THREE.IcosahedronGeometry(r, 2), 0.2, 1.3 / r);
    g.translate(x, y, z);
    g.computeVertexNormals();
    paint(g, (c, px, py, pz) => {
      v.set(px, py, pz);
      const out = Math.min(1, v.distanceTo(centre) / 3.4);          // außen heller (Sonne), innen dunkel
      const up = THREE.MathUtils.clamp((py - 4.5) / 4.5, 0, 1);      // oben heller
      c.copy(deep).lerp(mid, out * 0.9).lerp(sun, Math.max(0, out - 0.55) * up * 1.6);
    });
    parts.push(strip(g));
  }
  return mergeGeometries(parts.map(strip));
}

let cache = null;
export function ultraTreeParts() {
  if (cache) return cache;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 });
  const wind = { uTime: { value: 0 } };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = wind.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3][0] * 0.07 + instanceMatrix[3][2] * 0.05;
        #else
          float ph = 0.0;
        #endif
        float bend = max(0.0, position.y - 2.5) * 0.012;
        transformed.x += sin(uTime * 1.3 + ph) * bend * position.y * 0.35;
        transformed.z += cos(uTime * 1.1 + ph * 1.3) * bend * position.y * 0.25;`);
  };
  mat.customProgramCacheKey = () => 'ultraTree';
  cache = {
    wind,
    pine: [{ geometry: pineGeometry(), material: mat }],
    round: [{ geometry: broadleafGeometry(), material: mat }],
  };
  return cache;
}
