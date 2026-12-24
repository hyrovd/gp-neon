import * as THREE from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';

// Sponsoren-Aufkleber wie bei echten F1-Autos (erfundene Marken): auf den Seitenkästen, der Motorabdeckung,
// der Nase und dem Frontflügel. Die Aufkleber werden auf die gewölbte Karosserie "projiziert"
// (DecalGeometry), liegen also sauber auf der Form. Alle Aufkleber eines Autos = EIN Zeichen-Auftrag
// (eine gemeinsame Bildtafel mit allen Logos). Aus der Ferne ausgeblendet wie die Startnummer.
const BRANDS = [
  { t: 'TURBO COLA', font: 'italic 900', stripe: true },
  { t: 'PIXEL ENERGY', font: '900' },
  { t: 'HYPER FUEL', font: 'italic 900', stripe: true },
  { t: 'VOLTEX', font: '900', box: true },
  { t: 'NEON TYRES', font: 'italic 800' },
  { t: 'ZOOM', font: 'italic 900', box: true },
  { t: 'APEX RUSH', font: 'italic 900' },
  { t: 'QUANTUM', font: '800', stripe: true },
];
const CELL_W = 512, CELL_H = 128, COLS = 2, ROWS = 4;

const atlasCache = new Map();
function atlas(ink) {
  if (atlasCache.has(ink)) return atlasCache.get(ink);
  const c = document.createElement('canvas');
  c.width = CELL_W * COLS; c.height = CELL_H * ROWS;
  const g = c.getContext('2d');
  BRANDS.forEach((b, i) => {
    const x = (i % COLS) * CELL_W, y = Math.floor(i / COLS) * CELL_H;
    g.save();
    g.translate(x, y);
    g.fillStyle = ink; g.strokeStyle = ink;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 96;
    g.font = `${b.font} ${size}px "Arial Black", Arial, sans-serif`;
    while (g.measureText(b.t).width > CELL_W - 70 && size > 30) { size -= 4; g.font = `${b.font} ${size}px "Arial Black", Arial, sans-serif`; }
    if (b.box) {   // Logo in einem Rahmen
      const w = g.measureText(b.t).width + 40;
      g.lineWidth = 8;
      g.strokeRect(CELL_W / 2 - w / 2, 14, w, CELL_H - 28);
    }
    g.fillText(b.t, CELL_W / 2, CELL_H / 2 + 4);
    if (b.stripe) {   // Schwung unter dem Schriftzug
      g.lineWidth = 7;
      g.beginPath(); g.moveTo(60, CELL_H - 14); g.quadraticCurveTo(CELL_W / 2, CELL_H - 34, CELL_W - 60, CELL_H - 16); g.stroke();
    }
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  atlasCache.set(ink, t);
  return t;
}

// Nur Dreiecke behalten, die zur Strahl-Seite zeigen (dünne Teile: sonst klebt das Logo gespiegelt auch hinten drauf)
function facing(g, n) {
  const p = g.attributes.position, keep = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    const fn = b.sub(a).cross(c.sub(a));
    if (fn.normalize().dot(n) > 0.85) keep.push(i);
  }
  for (const name of Object.keys(g.attributes)) {
    const at = g.attributes[name], k = at.itemSize, out = new Float32Array(keep.length * 3 * k);
    keep.forEach((i, j) => out.set(at.array.subarray(i * k, (i + 3) * k), j * 3 * k));
    g.setAttribute(name, new THREE.BufferAttribute(out, k));
  }
}

function lum(hex) {
  const c = new THREE.Color(hex);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
}

// Wo trifft ein Strahl von außen die Karosserie? -> Punkt + Oberflächen-Richtung
function hit(ray, meshes, from, dir) {
  ray.set(from, dir);
  const h = ray.intersectObjects(meshes, false)[0];
  if (!h || !h.face) return null;
  const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
  if (n.dot(dir) > 0) n.negate();   // Normale muss zum Strahl-Start zeigen (sonst klebt das Logo spiegelverkehrt)
  return { p: h.point, n };
}

// Gleiche Karosserie-Form = gleiche Aufkleber-Formen: nur beim ersten Auto berechnen, danach nur das Logo tauschen
const shapes = new Map();

export function addSponsorDecals(car, livery, physical = false) {
  const body = car.body;
  if (!body) return;
  const o = car.object, keep = [o.position.clone(), o.rotation.y];
  o.position.set(0, 0, 0); o.rotation.y = 0; o.updateMatrixWorld(true);
  try {
    // nur die feste Karosserie (keine Räder, keine durchsichtigen Teile)
    const meshes = [];
    const skip = new Set();
    for (const n of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR', 'Driver', 'Halo', 'Mirrors']) car.parts?.[n]?.traverse((x) => skip.add(x));
    body.traverse((x) => { if (x.isMesh && !skip.has(x) && !x.material.transparent && x.visible && !x.userData.holo) meshes.push(x); });
    if (!meshes.length) return;
    const box = new THREE.Box3();
    meshes.forEach((m) => box.expandByObject(m));
    const size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    const ray = new THREE.Raycaster();
    const L = size.z, W = size.x;
    // Logo-Auswahl je Team fest (gleiches Team = gleiche Sponsoren)
    let seed = 0;
    for (const ch of String(car.team?.name || livery.primary)) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
    const pick = (k) => (seed + k * 3) % BRANDS.length;
    const r2 = (v) => Math.round(v * 200), sig = [meshes.reduce((n, m) => n + m.geometry.attributes.position.count, 0), ...box.min.toArray().map(r2), ...box.max.toArray().map(r2)].join();
    let raw = shapes.get(sig);
    if (!raw) {
    raw = [];
    const spots = [];
    // Seitenkästen links/rechts (Strahl von der Seite, auf halber Höhe der Seitenkästen)
    for (const side of [1, -1]) {
      // (oberhalb der breitesten Stelle: darunter ist der Seitenkasten eingezogen -> Schrift würde verzerrt)
      const h = hit(ray, meshes, new THREE.Vector3(side * (W + 2), box.min.y + size.y * 0.415, ctr.z - L * 0.03), new THREE.Vector3(-side, 0, 0));
      if (h) spots.push({ ...h, w: L * 0.16, hgt: L * 0.036, k: 0, up: new THREE.Vector3(0, 1, 0) });
    }
    // Motorabdeckung (von oben, hinter dem Fahrer), Schrift entlang der Länge
    {
      const h = hit(ray, meshes, new THREE.Vector3(ctr.x, box.max.y + 2, ctr.z - L * 0.22), new THREE.Vector3(0, -1, 0));
      if (h && h.p.y > box.min.y + size.y * 0.45 && h.n.y > 0.7 && Math.abs(h.p.x) > 0.03) spots.push({ ...h, w: L * 0.16, hgt: L * 0.04, k: 1, up: new THREE.Vector3(-1, 0, 0) });
    }
    // Haifischflosse: Logo links und rechts (wie bei echten Autos)
    for (const side of [1, -1]) {
      const h = hit(ray, meshes, new THREE.Vector3(side * (W + 2), box.min.y + size.y * 0.75, ctr.z - L * 0.26), new THREE.Vector3(-side, 0, 0));
      if (h && Math.abs(h.p.x) < 0.05) spots.push({ ...h, w: L * 0.15, hgt: L * 0.034, k: 4, up: new THREE.Vector3(0, 1, 0), thin: true });
    }
    // Nase oben (vorne), quer
    {
      const h = hit(ray, meshes, new THREE.Vector3(ctr.x, box.max.y + 2, ctr.z + L * 0.3), new THREE.Vector3(0, -1, 0));
      if (h) spots.push({ ...h, w: L * 0.11, hgt: L * 0.028, k: 2, up: new THREE.Vector3(-1, 0, 0) });
    }
    // Seitlich am Cockpit (unter dem Halo)
    for (const side of [1, -1]) {
      // (vor den Spiegeln – sonst landet die Schrift halb auf Spiegel und Strebe)
      const h = hit(ray, meshes, new THREE.Vector3(side * (W + 2), box.min.y + size.y * 0.47, ctr.z + L * 0.19), new THREE.Vector3(-side, 0, 0));
      if (h && Math.abs(h.p.x) < W * 0.32) spots.push({ ...h, w: L * 0.09, hgt: L * 0.024, k: 3, up: new THREE.Vector3(0, 1, 0) });
    }
    const inv = body.matrixWorld.clone().invert();
    const q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), e = new THREE.Euler();
    for (const s of spots) {
      // Ausrichtung: Blick entlang -Normale, "oben" = up (für Schrift-Lesrichtung)
      const z = s.n.clone().normalize(), x = new THREE.Vector3().crossVectors(s.up, z).normalize(), y = new THREE.Vector3().crossVectors(z, x);
      if (x.lengthSq() < 1e-4) continue;
      m4.makeBasis(x, y, z);
      q.setFromRotationMatrix(m4);
      e.setFromQuaternion(q);
      // Aufkleber links an der Seite gespiegelt? Bei Strahl von -x zeigt x-Achse nach hinten -> Schrift liest sich trotzdem richtig
      let merged = null;
      for (const mesh of meshes) {
        const g = new DecalGeometry(mesh, s.p, e, new THREE.Vector3(s.w, s.hgt, Math.max(s.hgt * 3, 0.25)));
        if (s.thin) facing(g, s.n);
        if (!g.attributes.position.count) { g.dispose(); continue; }
        merged = merged ? mergeTwo(merged, g) : g;
      }
      if (!merged) continue;
      merged.applyMatrix4(inv);
      raw.push({ g: merged, k: s.k });
    }
    if (shapes.size > 12) shapes.delete(shapes.keys().next().value);
    shapes.set(sig, raw);
    }
    // UVs auf das Feld des Logos in der Bildtafel umrechnen
    const geos = raw.map(({ g, k }) => {
      const c = new THREE.BufferGeometry().copy(g), uv = c.attributes.uv, n = pick(k), col = n % COLS, row = Math.floor(n / COLS);
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (col + uv.getX(i)) / COLS, 1 - (row + 1 - uv.getY(i)) / ROWS);
      return c;
    });
    if (!geos.length) return;
    let all = geos[0];
    for (let i = 1; i < geos.length; i++) all = mergeTwo(all, geos[i]);
    const ink = lum(livery.primary || '#888') > 0.45 ? '#111418' : '#ffffff';
    const params = { map: atlas(ink), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, roughness: 0.3, metalness: 0.1 };
    const mat = physical ? new THREE.MeshPhysicalMaterial({ ...params, clearcoat: 1, clearcoatRoughness: 0.05 }) : new THREE.MeshStandardMaterial(params);
    const decal = new THREE.Mesh(all, mat);
    decal.name = 'SponsorDecals';
    decal.renderOrder = 2;
    decal.visible = car.lodLevel === 0;
    body.add(decal);
    car.decals?.push(decal);
  } finally {
    o.position.copy(keep[0]); o.rotation.y = keep[1]; o.updateMatrixWorld(true);
  }
}

// zwei nicht-indizierte Formen (position/normal/uv) aneinanderhängen
function mergeTwo(a, b) {
  const out = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) {
    const A = a.attributes[k], B = b.attributes[k];
    const arr = new Float32Array(A.array.length + B.array.length);
    arr.set(A.array, 0); arr.set(B.array, A.array.length);
    out.setAttribute(k, new THREE.BufferAttribute(arr, A.itemSize));
  }
  a.dispose(); b.dispose();
  return out;
}
