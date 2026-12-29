import { enhanceTemplate, addBodyText, carbonStoff } from './CarDetails.js?v=20261229162054';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadModel } from '../utils/models.js?v=20261229162054';
import { fotoAn, fotoLaden, fotoNr, fotoStoff } from '../utils/foto.js?v=20261229162054';

// Lädt das Auto-Modell aus Blender einmal und erzeugt daraus beliebig viele lackierte Kopien.
// Die Lackier-Slots heißen wie die Materialien in blender/build_car.py.

let template = null;

export async function loadCarTemplate(onProgress) {
  if (template) return template;
  const gltf = await loadModel('f1car');
  onProgress?.(1);
  template = gltf.scene.getObjectByName('F1Car') || gltf.scene;
  try { enhanceTemplate(template); } catch (e) { console.warn('Auto-Details:', e); }
  addCarSpaceAttribute(template);
  return template;
}

// Jede Ecke bekommt ihre Position im Auto-Raum (für Lack-Muster, ohne UV-Koordinaten)
function addCarSpaceAttribute(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const m = new THREE.Matrix4(), v = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh || o.geometry.attributes.carPos) return;
    m.multiplyMatrices(inv, o.matrixWorld);
    const pos = o.geometry.attributes.position;
    const arr = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      arr.set([v.x, v.y, v.z], i * 3);
    }
    o.geometry.setAttribute('carPos', new THREE.BufferAttribute(arr, 3));
  });
}

const FINISH = {
  gloss: { roughness: 0.22, metalness: 0.15, clearcoat: 1.0 },
  matte: { roughness: 0.65, metalness: 0.05, clearcoat: 0.0 },
  satin: { roughness: 0.4, metalness: 0.3, clearcoat: 0.4 },
  metallic: { roughness: 0.25, metalness: 0.8, clearcoat: 0.8 },
  chrome: { roughness: 0.05, metalness: 1.0, clearcoat: 1.0 },
};

// livery = { primary, secondary, accent, finish, pattern?, rim?, helmet?, compound?, glow? }
// opts  = { number, text, shape: { Teilname: [sx, sy, sz] }, extras: ['fin', ...] }
// Detailstufe der Autos: 'high' = Lack mit Klarlack-Schicht, sonst einfacher (schneller) Lack
let carDetail = 'high';
export function setCarDetail(level) { carDetail = level; fotoLaden('figur', level); }
// Gummi-Foto auf Reifen und Gewebe auf Carbon. userData.auto = nur unsere Zusätze, die Teile dürfen trotzdem zusammengefasst werden
const GUMMI = { m: 0.32, r: 1.2, lokal: true };
function oberflaeche(m, name) {
  if (!fotoAn('figur')) return;
  if (name === 'Tire') fotoStoff(m, 'figur', 'gummi', GUMMI); else if (name === 'Carbon') carbonStoff(m); else return;
  m.userData.auto = true;
}

export function createCarModel(livery, opts = {}) {
  const root = template.clone(true);
  const slots = {
    Livery_Primary: livery.primary,
    Livery_Secondary: livery.secondary,
    Livery_Accent: livery.accent,
    WheelCover: livery.primary,
    Helmet: livery.helmet || livery.accent,
    Compound: livery.compound || '#FFD400',
  };
  const fin = FINISH[livery.finish] || FINISH.gloss;
  const cache = {};
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    const name = o.material.name;
    if (!cache[name]) {
      const src = o.material;
      let m;
      if (name.startsWith('Livery_') || name === 'WheelCover') {
        m = carDetail === 'high' || carDetail === 'ultra'
          ? new THREE.MeshPhysicalMaterial({ color: slots[name], ...fin, clearcoatRoughness: 0.05 })
          : new THREE.MeshStandardMaterial({ color: slots[name], roughness: fin.roughness, metalness: fin.metalness });
        if (name === 'Livery_Primary' && livery.pattern !== 'none' && (livery.pattern || carDetail !== 'low')) applyPattern(m, livery);   // ohne eigenes Muster: Werkslackierung
      } else if (name === 'Rim' && livery.rim) {
        m = new THREE.MeshStandardMaterial({ color: livery.rim.color, metalness: livery.rim.metal, roughness: livery.rim.metal > 0.9 ? 0.12 : 0.35 });
        if (livery.rim.glow) { m.emissive.set(livery.rim.color); m.emissiveIntensity = 0.8; }
      } else {
        m = src.clone();
        if (slots[name]) m.color.set(slots[name]);
        oberflaeche(m, name);
      }
      m.name = name;
      cache[name] = m;
    }
    o.material = cache[name];
  });
  if (carDetail === 'low') { const l = []; root.traverse((o) => { if (o.name.startsWith('Detail_') && !o.name.startsWith('Detail_Wheel')) l.push(o); }); for (const o of l) o.removeFromParent(); }
  const parts = {};
  for (const n of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR', 'RearWingFlap', 'Nose', 'FrontWing', 'RearWing', 'Sidepods', 'Chassis']) {
    parts[n] = root.getObjectByName(n);
  }
  for (const n of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) parts[n].rotation.order = 'YXZ';
  parts.Halo = root.getObjectByName('Halo') || null;   // Fahrer-Sicht: ausblendbar
  parts.Mirrors = root.getObjectByName('Mirrors') || null;
  parts.Driver = root.getObjectByName('Driver') || null;   // Helm: in der Fahrer-Sicht ausblenden
  if (opts.shape || opts.extras) applyShape(root, parts, opts.shape || {}, opts.extras || [], cache);
  if (opts.engine) addEngine(root, opts.engine, cache);
  const missing = new Set(opts.missing || []);
  if ((opts.number != null || opts.text) && !missing.has('RearWing')) addDecals(parts.RearWing, opts.number, opts.text, livery);
  if ((opts.number != null || opts.text) && !missing.has('Sidepods') && !missing.has('Nose') && !opts.shape) addBodyText(root, template.userData.bodyText, opts.number, opts.text, livery);
  if (missing.size) markMissing(root, missing, opts.hologram !== false);
  if (livery.glow) addUnderglow(root, livery.glow, livery.glowStrength ?? 1);
  return { root, parts, materials: cache };
}

// ------------------------------------------------------------ Leistung: Teile zusammenfassen

// Im Rennen bewegen sich nur Räder und DRS-Klappe. Alle anderen Teile werden pro Material
// zu EINEM Mesh verschmolzen: aus ~50 Draw-Calls pro Auto werden ~20 (11 Autos -> viel flüssiger).
// Weniger Zeichen-Aufträge: Teile mit ähnlicher Oberfläche werden zu EINEM Mesh zusammengefasst,
// ihre Farbe wandert in die Ecken (Vertex-Farben). Sieht gleich aus, ist aber ~3x schneller.
// Bewegliche Teile (Räder, DRS-Klappe) werden je für sich zusammengefasst.
function surfaceKey(m, coarse = false) {
  if (m.map || m.transparent || (m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile && !m.userData.auto)) return null; // eigene Gruppe
  const em = m.emissive && m.emissiveIntensity > 0 && m.emissive.getHex() ? m.emissive.getHexString() + m.emissiveIntensity : '';
  if (coarse) return [m.metalness >= 0.5 ? 1 : 0, em].join('|');   // Räder: nur Metall / kein Metall
  // Carbon bleibt eine eigene Gruppe (bekommt in Ultra eine andere Oberfläche als der Lack)
  return [m.roughness < 0.5 ? 'g' : 'm', m.metalness >= 0.5 ? 1 : 0, em, m.side, /Carbon/.test(m.name) ? 'c' : ''].join('|');
}

function mergeGroup(meshes, space, keepColors, coarse = false) {
  const groups = new Map();
  for (const o of meshes) {
    const sk = surfaceKey(o.material, coarse);
    const key = sk ?? o.material.uuid;
    if (!groups.has(key)) groups.set(key, { mat: o.material, list: [], vc: sk !== null });
    groups.get(key).list.push(o);
  }
  const out = [];
  for (const { mat, list, vc } of groups.values()) {
    if (list.length === 1 && !vc) { out.push(null); continue; }
    const ist = (o, n) => fotoAn('figur') && o.material.name === n, reifen = list.some((o) => ist(o, 'Tire')), carbon = list.some((o) => ist(o, 'Carbon')), nurCarbon = carbon && list.every((o) => ist(o, 'Carbon'));
    const geos = list.map((o) => {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      const m = new THREE.Matrix4().multiplyMatrices(space, o.matrixWorld);
      if (keepColors && !g.attributes.carPos) g.setAttribute('carPos', g.attributes.position.clone().applyMatrix4(m));
      g.applyMatrix4(m);
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'carPos'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.carPos) g.setAttribute('carPos', g.attributes.position.clone());
      if (vc) {
        const n = g.attributes.position.count, c = o.material.color, arr = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
        g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
        if (reifen) fotoNr(g, 'figur', ist(o, 'Tire') ? 'gummi' : null);
        if (carbon && !nurCarbon) g.setAttribute('aCa', new THREE.BufferAttribute(new Float32Array(n).fill(ist(o, 'Carbon') ? 1 : 0), 1));
      }
      return g;
    });
    const merged = mergeGeometries(geos);
    if (!merged) continue;
    let material = mat;
    if (vc) {
      material = mat.clone();
      material.color.set('#ffffff');
      material.vertexColors = true;
      material.name = 'Merged_' + mat.name;
      for (const k of ['foto', 'carbon', 'auto']) delete material.userData[k];   // die Kopie hat die Shader-Zusätze verloren -> neu anhängen
      if (reifen) fotoStoff(material, 'figur', null, GUMMI);
      if (carbon) carbonStoff(material, !nurCarbon);
    }
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    out.push({ mesh, list });
  }
  return out;
}

export function bakeStatic(model) {
  const { root, parts } = model;
  root.updateMatrixWorld(true);
  // FrontWing bleibt beweglich: bei Schaden hängt er sichtbar herunter
  const movingRoots = ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR', 'RearWingFlap', 'FrontWing', 'Halo', 'Mirrors', 'Driver'].map((n) => parts[n]).filter(Boolean);
  const moving = new Set();
  for (const r of movingRoots) r.traverse((o) => moving.add(o));
  const skip = (o) => !o.isMesh || o.userData.holo || o.material.map || o.material.transparent;

  // 1) Karosserie
  const body = [];
  root.traverse((o) => { if (!skip(o) && !moving.has(o)) body.push(o); });
  const inv = root.matrixWorld.clone().invert();
  for (const r of mergeGroup(body, inv, true)) {
    if (!r) continue;
    for (const o of r.list) o.removeFromParent();
    root.add(r.mesh);
  }
  // 2) jedes Rad (und die DRS-Klappe) für sich
  for (const wr of movingRoots) {
    const list = [];
    wr.traverse((o) => { if (!skip(o)) list.push(o); });
    if (list.length < 2) continue;
    const winv = wr.matrixWorld.clone().invert();
    for (const r of mergeGroup(list, winv, false, true)) {
      if (!r) continue;
      for (const o of r.list) o.removeFromParent();
      wr.add(r.mesh);
    }
  }
  return model;
}

// ------------------------------------------------------------ Baukasten: fehlende Teile & Motor

const HOLO = new THREE.MeshBasicMaterial({ color: '#00E5FF', wireframe: true, transparent: true, opacity: 0.16, depthWrite: false });

// Noch nicht gekaufte Teile: als Hologramm zeigen (Vorschau) oder ganz ausblenden
function markMissing(root, missing, hologram) {
  for (const name of missing) {
    const obj = root.getObjectByName(name);
    if (!obj) continue;
    if (!hologram) { obj.visible = false; continue; }
    obj.traverse((o) => {
      if (!o.isMesh) return;
      o.material = HOLO;
      o.castShadow = false;
      o.userData.holo = true;
    });
  }
}

// Motor: Auspuff mit Glut in der Motorfarbe, größere Airbox bei stärkeren Motoren
function addEngine(root, engine, mats) {
  const airbox = root.getObjectByName('Airbox');
  if (airbox && engine.size !== 1) {
    const p0 = airbox.userData.p0 || (airbox.userData.p0 = airbox.position.clone());
    airbox.scale.setScalar(engine.size);
    airbox.position.set(p0.x, p0.y, p0.z);
  }
  const g = new THREE.Group();
  g.name = 'Engine';
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.32, 16, 1, true), mats.Metal || new THREE.MeshStandardMaterial({ color: '#888', metalness: 1, roughness: 0.3 }));
  pipe.rotation.x = Math.PI / 2;
  pipe.material.side = THREE.DoubleSide;
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.055, 16), new THREE.MeshBasicMaterial({ color: engine.color }));
  glow.position.z = -0.12;
  glow.rotation.y = Math.PI;
  const light = new THREE.PointLight(engine.color, 1.6, 2.2);
  light.position.z = -0.35;
  g.add(pipe, glow, light);
  g.position.set(0, 0.42, -2.16);
  // Leuchtstreifen auf der Motorabdeckung
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.9), new THREE.MeshBasicMaterial({ color: engine.color }));
  strip.position.set(0, 0.86, -1.25);
  strip.name = 'EngineStrip';
  root.add(g, strip);
}

// ------------------------------------------------------------ Bauteile (Form)

// Drehpunkte, um die herum ein Teil gestreckt wird (Auto-Raum)
const PIVOTS = {
  Chassis: [0, 0.16, -0.8],
  Nose: [0, 0.16, 1.0],
  FrontWing: null,                // um den eigenen Ursprung
  RearWing: [0, 0.35, -2.52],
  Sidepods: [0, 0.13, -0.75],
};

function scaleAbout(obj, s, pivot) {
  obj.scale.set(s[0], s[1], s[2]);
  if (!pivot) return;
  const p0 = obj.userData.p0 || (obj.userData.p0 = obj.position.clone());
  obj.position.set(
    pivot[0] + s[0] * (p0.x - pivot[0]),
    pivot[1] + s[1] * (p0.y - pivot[1]),
    pivot[2] + s[2] * (p0.z - pivot[2]),
  );
}

function applyShape(root, parts, shape, extras, mats) {
  for (const [name, s] of Object.entries(shape)) {
    if (parts[name] && name in PIVOTS) scaleAbout(parts[name], s, PIVOTS[name]);
  }
  // Frontflügel wandert mit der Nasenspitze mit
  const ns = shape.Nose?.[2] ?? 1;
  if (ns !== 1) parts.FrontWing.position.z += (2.78 - 1.0) * (ns - 1);
  // Heckflügel-Klappe folgt dem Heckflügel
  const rw = shape.RearWing, flap = parts.RearWingFlap;
  if (rw) {
    flap.position.y = 0.35 + rw[1] * (flap.position.y - 0.35);
    flap.position.z = -2.52 + rw[2] * (flap.position.z + 2.52);
  }
  if (shape.RearWingFlap) flap.scale.set(...shape.RearWingFlap);
  flap.userData.baseRot = flap.rotation.x;

  const carbon = mats.Carbon, dark = mats.Dark || carbon, primary = mats.Livery_Primary, accent = mats.Livery_Accent;
  for (const ex of extras) {
    if (ex === 'frontDouble') {
      const fw = parts.FrontWing;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.035, 0.16), accent);
      upper.position.set(0, 0.22, -0.02);
      fw.add(upper);
    }
    if (ex === 'beam') {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.04, 0.2), carbon);
      beam.position.set(0, 0.55, -2.58);
      root.add(beam);
    }
    if (ex === 'fin') {
      const sh = new THREE.Shape();
      sh.moveTo(-0.45, 1.1); sh.lineTo(-2.3, 1.0); sh.lineTo(-2.3, 0.62); sh.lineTo(-0.7, 0.88); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.025, bevelEnabled: false });
      g.rotateY(-Math.PI / 2);
      g.translate(0.0125, 0, 0);
      g.setAttribute('carPos', g.attributes.position.clone());
      const fin = new THREE.Mesh(g, primary);
      fin.castShadow = true;
      root.add(fin);
    }
    if (ex === 'gills') {
      for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
        const gill = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.05), dark);
        gill.position.set(side * 0.55, 0.57, -0.45 - i * 0.16);
        root.add(gill);
      }
    }
  }
}

// ------------------------------------------------------------ Lack-Muster (Shader)

const PATTERN_IDS = { stripe: 1, twin: 2, split: 3, fade: 4, checker: 5, camo: 6, flames: 7, circuit: 8, works: 9 };

function applyPattern(mat, livery) {
  const id = PATTERN_IDS[livery.pattern || 'works'] || 0;
  const uniforms = {
    uSec: { value: new THREE.Color(livery.secondary) },
    uAcc: { value: new THREE.Color(livery.accent) },
    uVar: { value: new THREE.Color(livery.primary).getHex() % 7 / 6 },   // jedes Team etwas anders
  };
  mat.customProgramCacheKey = () => 'pattern' + id;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 carPos;\nvarying vec3 vCarPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCarPos = carPos;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uSec; uniform vec3 uAcc; uniform float uVar; varying vec3 vCarPos;
float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 P = vCarPos; vec3 col = diffuseColor.rgb; float glowMask = 0.0;
#if ${id} == 1
  float d = abs(P.x); if (d < 0.09) col = uSec; else if (d < 0.12) col = uAcc;
#elif ${id} == 2
  float d = abs(P.x); if (d > 0.04 && d < 0.1) col = uSec; else if (d > 0.13 && d < 0.17) col = uAcc;
#elif ${id} == 3
  if (P.z < -0.25) col = uSec; if (abs(P.z + 0.25) < 0.05) col = uAcc;
#elif ${id} == 4
  col = mix(col, uSec, smoothstep(1.6, -2.2, P.z)); if (abs(P.x) < 0.03) col = uAcc;
#elif ${id} == 5
  float c = mod(floor(P.z * 5.0) + floor(P.y * 5.0) + floor(P.x * 5.0), 2.0);
  float zone = smoothstep(0.4, -0.4, P.z + 0.15 * sin(P.y * 9.0));
  if (zone > 0.5) col = c > 0.5 ? uSec : col; if (abs(zone - 0.5) < 0.06) col = uAcc;
#elif ${id} == 6
  float n = vnoise(P * 3.2) * 0.65 + vnoise(P * 7.0) * 0.35;
  col = n < 0.42 ? col : n < 0.58 ? uSec : uAcc;
#elif ${id} == 7
  float t = P.z - 0.1 - 0.38 * sin(P.y * 15.0 + P.x * 4.0) - 0.22 * sin(P.y * 29.0 + P.z * 6.0);
  if (t > 0.13) col = uSec; else if (t > 0.0) col = uAcc;
#elif ${id} == 8
  vec2 q = vec2(P.z * 4.0, (P.y + abs(P.x)) * 4.0);
  vec2 g = abs(fract(q) - 0.5);
  float line = step(min(g.x, g.y), 0.035) * step(0.5, vnoise(vec3(floor(q), 1.0)));
  float dotm = step(length(fract(q) - 0.5), 0.08);
  col = mix(col, uSec, 0.25);
  glowMask = max(line, dotm * 0.8);
  col = mix(col, uAcc, glowMask);
#elif ${id} == 9
  float ax = abs(P.x), aw = fwidth(P.z) + 0.002, ay = fwidth(P.y) + 0.0015;
  // Zacken: der Lack zerfällt zum Heck hin in Dreiecke aus Zier- und Zweitfarbe
  float cell = mix(0.16, 0.24, uVar); vec2 g = vec2(P.z + (P.y + ax) * mix(0.2, 0.7, uVar), P.y + ax * 0.9) / cell, gi = floor(g), gf = fract(g);
  float tri = step(gf.x, mod(gi.x + gi.y, 2.0) < 0.5 ? gf.y : 1.0 - gf.y), hh = h3(vec3(gi, tri + 1.0));
  float zone = smoothstep(-1.0, -2.2, P.z); if (hh < zone * 1.2) col = h3(vec3(gi, tri + 5.0)) < 0.55 ? uAcc : uSec;
  // dunkler Unterbau mit Farbkante, steigt nach hinten an
  float e = P.y - (0.2 + 0.1 * smoothstep(0.3, -1.9, P.z)); col = mix(col, uSec * 0.55, smoothstep(ay, -ay, e)); col = mix(col, uAcc, smoothstep(0.011 + ay, 0.011, abs(e - 0.016)));
  // Pfeile auf der Nase, zur Spitze hin dichter
  float q = P.z + ax * mix(1.6, 2.6, uVar) - 1.5; if (q > 0.0 && P.z < 2.3) { float w = fract(q * 3.0), k = 0.03 + 0.16 * clamp(q * 0.9, 0.0, 1.0); col = mix(col, uAcc, smoothstep(aw * 5.0, 0.0, abs(w - 0.5) - k) * smoothstep(0.0, 0.25, q)); }
  // Metallic-Glitzer, in der Ferne aus
  float glit = h3(floor(P * 420.0)); col *= 1.0 + (step(0.9, glit) * 0.5 - 0.05) * smoothstep(0.02, 0.003, fwidth(P.z));
#endif
diffuseColor.rgb = col;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uAcc * glowMask * 0.9;');
  };
}

// ------------------------------------------------------------ Startnummer & Teamname

const decalCache = new Map();
function textTexture(text, w, h, color, font) {
  const key = [text, w, h, color, font].join('|');
  if (decalCache.has(key)) return decalCache.get(key);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = h * 0.08;
  ctx.strokeStyle = 'rgba(0,0,0,.55)';
  ctx.strokeText(text, w / 2, h / 2 + h * 0.04, w * 0.94);
  ctx.fillStyle = color;
  ctx.fillText(text, w / 2, h / 2 + h * 0.04, w * 0.94);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  decalCache.set(key, t);
  return t;
}

function decalMaterial(tex) {
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, toneMapped: false });
}

function textColorFor(bg) {
  const c = new THREE.Color(bg);
  return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.45 ? '#0A0E1A' : '#FFFFFF';
}

function addDecals(rearWing, number, text, livery) {
  if (!rearWing) return;
  // Teamname oben auf dem Heckflügel (gut sichtbar aus der Verfolger-Kamera)
  if (text) {
    const tex = textTexture(String(text).toUpperCase().slice(0, 18), 512, 128, textColorFor(livery.primary), 'italic 900 92px "Arial Black", Arial, sans-serif');
    const name = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.24), decalMaterial(tex));
    name.position.set(0, 0.032, -0.01);
    name.rotation.set(-Math.PI / 2, 0, Math.PI);
    rearWing.add(name);
  }
  // Startnummer auf beiden Endplatten
  if (number != null) {
    const tex = textTexture(String(number), 256, 256, textColorFor(livery.secondary), 'italic 900 190px "Arial Black", Arial, sans-serif');
    for (const side of [-1, 1]) {
      const n = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.36), decalMaterial(tex));
      n.position.set(side * 0.528, -0.1, 0);
      n.rotation.y = side * Math.PI / 2;
      rearWing.add(n);
    }
  }
}

// Neon-Licht unter dem Auto (Belohnung für Tuning-Ränge)
let glowTex = null;
export function addUnderglow(root, color, strength = 1) {
  if (!glowTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.5, 'rgba(255,255,255,.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    glowTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 7.2),
    new THREE.MeshBasicMaterial({ map: glowTex, color, transparent: true, opacity: Math.min(1, 0.35 + strength * 0.5), blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.04;
  m.name = 'Underglow';
  m.renderOrder = 2;
  root.add(m);
  return m;
}
