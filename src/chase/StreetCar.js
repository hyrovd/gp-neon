import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Straßenautos für die Verfolgungsjagd (eigene Formen, aus Seitenprofilen gebaut):
//  'gt'          – "Neon GT": tiefer Tuning-Sportwagen (Breitbau, großer Flügel, Lufthutze, Neon, Nitro-Flammen)
//  'police'      – Streifenwagen (unten schwarz, oben weiß – wie in Japan), mit Rammbügel
//  'interceptor' – schneller Sport-Streifenwagen (ab 4 Sternen)
//  'swat'        – schwarzer Geländewagen der Spezialeinheit
// Gibt { root, parts, roofY, flames } zurück; parts.Wheel_* drehen sich wie beim F1-Auto (Car.syncVisual).
// Alle festen Teile werden pro Material zusammengefasst -> wenige Zeichen-Aufträge pro Auto.

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const GT = {
  width: 1.98, wheelR: 0.35, wheelZ: [1.45, -1.42], track: 0.84, belt: 0.84, len: 2.4,
  body: [[-2.3, 0.3], [-2.38, 0.52], [-2.34, 0.74], [-2.26, 0.86], [-2.0, 0.88], [-1.35, 0.9], [-0.82, 1.2], [-0.3, 1.27], [0.25, 1.26], [0.82, 0.95], [1.2, 0.82], [1.95, 0.72], [2.28, 0.62], [2.4, 0.46], [2.37, 0.3]],
  glass: [[-1.3, 0.89], [-0.82, 1.195], [0.22, 1.245], [0.8, 0.95]],
};
const PROFILES = {
  gt: GT,
  interceptor: { ...GT, width: 1.92, lower: 0.62 },
  police: {
    width: 1.84, wheelR: 0.33, wheelZ: [1.5, -1.45], track: 0.8, belt: 1.0, len: 2.46, lower: 0.72,
    body: [[-2.4, 0.32], [-2.46, 0.6], [-2.42, 0.88], [-2.3, 1.0], [-1.6, 1.04], [-1.1, 1.44], [0.5, 1.47], [1.15, 1.06], [2.2, 0.93], [2.44, 0.72], [2.46, 0.5], [2.42, 0.32]],
    glass: [[-1.52, 1.03], [-1.08, 1.42], [0.48, 1.45], [1.12, 1.05]],
  },
  swat: {
    width: 1.98, wheelR: 0.4, wheelZ: [1.55, -1.5], track: 0.86, belt: 1.2, len: 2.5,
    body: [[-2.45, 0.42], [-2.52, 0.75], [-2.5, 1.2], [-2.42, 1.86], [0.7, 1.9], [1.35, 1.24], [2.3, 1.12], [2.5, 0.92], [2.5, 0.42]],
    glass: [[-2.34, 1.22], [-2.28, 1.82], [0.66, 1.86], [1.3, 1.25]],
  },
};

// Profil mit Radausschnitten (unten von vorne nach hinten)
function withArches(P, pts) {
  const ra = P.wheelR + 0.07, yb = pts[0][1], out = pts.slice();
  for (const zc of P.wheelZ) {
    out.push([zc + ra, yb]);
    for (let k = 0; k <= 10; k++) { const a = (k / 10) * Math.PI; out.push([zc + Math.cos(a) * ra, Math.max(yb, P.wheelR + Math.sin(a) * ra)]); }
    out.push([zc - ra, yb]);
  }
  return out;
}

function extrude(points, width, bevel = 0.06) {
  const sh = new THREE.Shape();
  points.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y)));
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 4 });
  g.rotateY(-Math.PI / 2);                // Profil-x -> Auto-z, Breite -> x
  g.translate((width - bevel * 2) / 2, 0, 0);
  return g;
}

// Form: Bug/Heck in der Draufsicht rund, Kabine oben eingezogen, untere Kante eingezogen
function sculpt(g, P) {
  const p = g.attributes.position, L = P.len;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), z = p.getZ(i);
    let k = 1 - 0.14 * ss(0.6, 1.0, Math.abs(z) / L);
    if (y > P.belt - 0.05) k *= 1 - 0.24 * Math.min(1, (y - P.belt + 0.05) / 0.35);
    if (y < 0.45) k *= 1 - 0.05 * Math.min(1, (0.45 - y) / 0.15);
    p.setX(i, p.getX(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const sideText = (text, color) => canvasTex(512, 96, (x) => {
  x.font = '900 64px "Hiragino Sans", "Arial Black", sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color;
  x.fillText(text, 256, 52);
});

// Folierung an der Seite: schräge Streifen + Schriftzug
const livery = (accent) => canvasTex(512, 128, (x, w, h) => {
  x.save(); x.transform(1, 0, -0.55, 1, 0, 0);
  const grad = x.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(0.35, accent); grad.addColorStop(1, accent);
  x.fillStyle = grad;
  x.fillRect(120, 70, 520, 22);
  for (let i = 0; i < 5; i++) x.fillRect(150 + i * 36, 18, 18, 44);
  x.fillStyle = '#ffffff';
  x.fillRect(120, 96, 520, 5);
  x.restore();
  x.font = 'italic 900 50px "Arial Black", system-ui';
  x.fillStyle = '#ffffff'; x.textBaseline = 'middle';
  x.fillText('NEON', 330, 40);
});

let glowTex = null;
function glowTexture() {
  if (glowTex) return glowTex;
  glowTex = canvasTex(64, 128, (x) => {
    const g = x.createRadialGradient(32, 64, 4, 32, 64, 60);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 128);
  });
  glowTex.colorSpace = THREE.NoColorSpace;
  return glowTex;
}

// alle festen Teile pro Material zu einem Mesh zusammenfassen
function merge(root, keep) {
  const byMat = new Map();
  root.updateMatrixWorld(true);
  for (const o of root.children.slice()) {
    if (!o.isMesh || keep.has(o)) continue;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(o.matrix);
    (byMat.get(o.material) || byMat.set(o.material, []).get(o.material)).push(g);
    root.remove(o);
    o.geometry.dispose();
  }
  for (const [mat, list] of byMat) {
    const m = new THREE.Mesh(mergeGeometries(list, false), mat);
    list.forEach((g) => g.dispose());
    m.castShadow = !mat.transparent;
    root.add(m);
  }
}

export function buildStreetCar(kind = 'gt', colors = {}) {
  const P = PROFILES[kind] || GT;
  const gt = kind === 'gt', cop = kind !== 'gt';
  const root = new THREE.Group();
  root.name = 'StreetCar';
  const W = P.width, keep = new Set();
  const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); root.add(m); return m;
  };
  const primary = colors.primary || (gt ? '#ff2e88' : kind === 'swat' ? '#15171c' : '#f4f6fa');
  const accent = colors.glow || (gt ? '#27e7ff' : '#ff2a2a');
  const paint = gt
    ? new THREE.MeshPhysicalMaterial({ color: primary, roughness: 0.25, metalness: 0.6, clearcoat: 1, clearcoatRoughness: 0.05 })
    : new THREE.MeshStandardMaterial({ color: primary, roughness: 0.3, metalness: 0.35 });
  const black = new THREE.MeshStandardMaterial({ color: '#0c0d11', roughness: 0.45, metalness: 0.3 });
  const carbon = new THREE.MeshStandardMaterial({ color: '#121317', roughness: 0.35, metalness: 0.2, envMapIntensity: 0.5 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#d9dde6', roughness: 0.12, metalness: 1 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#04060b', roughness: 0.28, metalness: 0, envMapIntensity: 0.15 });   // dunkle Scheiben, nur leichte Spiegelung
  const head = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.7, 3.0), toneMapped: false });
  const tail = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 0.12, 0.18), toneMapped: false });
  const front = P.body[P.body.length - 2], back = P.body[1];
  const clip = P.belt + 0.05;

  // --- Karosserie (bis zur Fensterlinie) mit Radausschnitten
  add(sculpt(extrude(withArches(P, P.body.map(([z, y]) => [z, Math.min(y, clip)])), W), P), paint);
  if (P.lower) {   // Streifenwagen: unten schwarz
    const low = P.body.filter(([, y]) => y <= P.lower + 0.25).map(([z, y]) => [z, Math.min(y, P.lower)]);
    add(sculpt(extrude(withArches(P, low), W + 0.014, 0.066), P), black);
  }
  // --- Glaskabine + Dach
  const G = P.glass;
  const cab = G.concat([[G[G.length - 1][0] + 0.05, clip - 0.06], [G[0][0] - 0.05, clip - 0.06]]);
  add(sculpt(extrude(cab, W - 0.16, 0.05), P), glassMat);
  const roof = [[G[1][0] + 0.07, G[1][1] - 0.03], [G[1][0] + 0.1, G[1][1] + 0.025], [G[2][0] - 0.1, G[2][1] + 0.025], [G[2][0] - 0.07, G[2][1] - 0.03]];
  add(sculpt(extrude(roof, W - 0.14, 0.02), P), kind === 'swat' ? black : paint);
  // Außenspiegel
  for (const s of [1, -1]) {
    add(new THREE.BoxGeometry(0.06, 0.04, 0.1), black, s * (W / 2 - 0.08), clip - 0.02, G[3][0] - 0.12);
    add(new THREE.BoxGeometry(0.16, 0.1, 0.16), gt ? paint : black, s * (W / 2 + 0.04), clip + 0.05, G[3][0] - 0.14);
  }
  // --- Radhaus-Verbreiterungen (Breitbau beim GT, schwarzer Kunststoff sonst)
  const ra = P.wheelR + 0.07;
  for (const zc of P.wheelZ) for (const s of [1, -1]) {
    const f = add(new THREE.TorusGeometry(ra + 0.02, gt ? 0.085 : 0.05, 6, 18, Math.PI), gt ? paint : black, s * (W / 2 - 0.02), P.wheelR, zc, 0, Math.PI / 2, 0);
    f.scale.set(1, 1, gt ? 1.6 : 1);
  }
  // Seitenschweller
  const sk = P.wheelZ[0] - P.wheelZ[1] - ra * 2 - 0.04;
  for (const s of [1, -1]) add(new THREE.BoxGeometry(0.1, 0.12, sk), gt ? carbon : black, s * (W / 2 - 0.01), P.body[0][1] + 0.05, (P.wheelZ[0] + P.wheelZ[1]) / 2);
  // --- Licht: Scheinwerfer (schmale LED-Streifen) + durchgehendes Rücklicht
  for (const s of [1, -1]) {
    add(new THREE.BoxGeometry(0.5, 0.05, 0.05), head, s * (W / 2 - 0.36), front[1] - 0.03, front[0] - 0.04, -0.4, s * 0.25, 0);
    add(new THREE.BoxGeometry(0.42, 0.1, 0.04), black, s * (W / 2 - 0.36), front[1] - 0.1, front[0] - 0.02, -0.3, s * 0.25, 0);
  }
  add(new THREE.BoxGeometry(W - 0.32, 0.06, 0.05), tail, 0, back[1] - 0.05, back[0] - 0.02);
  for (const s of [1, -1]) add(new THREE.BoxGeometry(0.34, 0.12, 0.05), tail, s * (W / 2 - 0.3), back[1] - 0.12, back[0] - 0.01);
  // Kennzeichen hinten
  add(new THREE.BoxGeometry(0.5, 0.13, 0.02), new THREE.MeshStandardMaterial({ color: '#e8e8e0', roughness: 0.5 }), 0, 0.5, P.body[0][0] - 0.06);
  // --- Auspuff + Diffusor
  const exY = P.body[0][1] + 0.07, exZ = P.body[0][0] - 0.05;
  const exX = gt ? [0.32, 0.5] : [0.55];
  for (const s of [1, -1]) for (const x of exX) add(new THREE.CylinderGeometry(gt ? 0.055 : 0.04, gt ? 0.055 : 0.04, 0.22, 12).rotateX(Math.PI / 2), chrome, s * x, exY, exZ);
  if (gt) {
    for (let i = -2; i <= 2; i++) add(new THREE.BoxGeometry(0.02, 0.14, 0.35), carbon, i * 0.16, P.body[0][1] + 0.03, P.body[0][0] + 0.15);
    // Frontsplitter + kleine Flügelchen
    add(new THREE.BoxGeometry(W - 0.1, 0.035, 0.32), carbon, 0, P.body[P.body.length - 1][1] - 0.01, front[0] - 0.12);
    for (const s of [1, -1]) add(new THREE.BoxGeometry(0.2, 0.02, 0.12), carbon, s * (W / 2 - 0.15), 0.44, front[0] - 0.05, 0, 0, s * 0.3);
    // Lufthutze auf der Haube
    add(new THREE.BoxGeometry(0.56, 0.1, 0.55), paint, 0, 0.81, 1.42, -0.12, 0, 0);
    add(new THREE.BoxGeometry(0.46, 0.06, 0.04), black, 0, 0.83, 1.7);
    // großer Heckflügel auf zwei Stützen, mit Endplatten
    const wy = 1.16, wz = -2.0;
    add(new THREE.BoxGeometry(W - 0.12, 0.04, 0.42), carbon, 0, wy, wz, 0.08, 0, 0);
    for (const s of [1, -1]) {
      add(new THREE.BoxGeometry(0.03, 0.22, 0.48), carbon, s * (W / 2 - 0.06), wy - 0.02, wz);
      add(new THREE.BoxGeometry(0.05, 0.26, 0.14), black, s * 0.5, wy - 0.15, wz + 0.02);
    }
    // Rennstreifen über Haube, Dach und Heck
    const strip = (pts, w) => sculpt(extrude(pts.map(([z, y]) => [z * 1.004, y * 1.006]), w, 0.01), P);
    for (const s of [1, -1]) {
      add(strip(P.body.map(([z, y]) => [z, Math.min(y, clip)]), 0.16), new THREE.MeshStandardMaterial({ color: '#f4f4f8', roughness: 0.3, metalness: 0.2 }), s * 0.2, 0, 0);
    }
  }
  // --- Polizei: Rammbügel vorne
  if (cop) {
    const fz = front[0] + 0.1, by = P.body[P.body.length - 1][1];
    add(new THREE.BoxGeometry(W * 0.62, 0.06, 0.06), black, 0, by + 0.22, fz);
    add(new THREE.BoxGeometry(W * 0.62, 0.06, 0.06), black, 0, by + 0.42, fz);
    for (const s of [1, -1]) add(new THREE.BoxGeometry(0.07, 0.34, 0.07), black, s * W * 0.27, by + 0.3, fz);
    if (kind === 'swat') add(new THREE.BoxGeometry(W - 0.3, 0.05, 1.4), black, 0, P.glass[2][1] + 0.1, -0.8);   // Dachträger
  }
  // --- Räder: Reifen (mit dunkler Innenseite) + Felge mit Speichen (je Rad 2 Teile)
  const R = P.wheelR, tw = gt ? 0.3 : 0.25;
  const tyreMat = new THREE.MeshStandardMaterial({ color: '#111214', roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: colors.rim || (gt ? '#c8a24a' : kind === 'swat' ? '#222' : '#9aa0aa'), roughness: 0.22, metalness: 0.95 });
  const parts = {};
  for (const [name, sx, z] of [['Wheel_FL', 1, P.wheelZ[0]], ['Wheel_FR', -1, P.wheelZ[0]], ['Wheel_RL', 1, P.wheelZ[1]], ['Wheel_RR', -1, P.wheelZ[1]]]) {
    const w = new THREE.Group();
    w.position.set(sx * P.track, R, z);
    const tyre = mergeGeometries([
      new THREE.CylinderGeometry(R, R, tw, 24, 1, true).rotateZ(Math.PI / 2).toNonIndexed(),
      new THREE.CylinderGeometry(R * 0.98, R * 0.98, tw * 0.96, 24).rotateZ(Math.PI / 2).toNonIndexed(),
    ].map((g) => { g.deleteAttribute('uv'); return g; }));
    const tm = new THREE.Mesh(tyre, tyreMat); tm.castShadow = true;
    const rimG = [new THREE.TorusGeometry(R * 0.7, 0.03, 6, 24).rotateY(Math.PI / 2).translate(sx * tw * 0.49, 0, 0)];
    const spokes = gt ? 10 : 5;
    for (let k = 0; k < spokes; k++) {
      const a = (k / spokes) * Math.PI * 2;
      rimG.push(new THREE.BoxGeometry(0.03, R * 0.62, gt ? 0.035 : 0.07).translate(0, R * 0.34, 0).rotateX(a).translate(sx * tw * 0.47, 0, 0));
    }
    rimG.push(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 10).rotateZ(Math.PI / 2).translate(sx * tw * 0.5, 0, 0));
    const rm = new THREE.Mesh(mergeGeometries(rimG.map((g) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; })), rimMat);
    w.add(tm, rm);
    root.add(w);
    parts[name] = w;
    keep.add(w);
  }
  // --- Schrift/Folierung (eigene Texturen, nicht zusammenfassen)
  const deco = (tex, wdt, hgt, y, z) => {
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
    for (const s of [1, -1]) {
      const pl = add(new THREE.PlaneGeometry(wdt, hgt), m, s * (W / 2 + 0.012), y, z, 0, s * Math.PI / 2, 0);
      keep.add(pl);
    }
  };
  if (gt) deco(livery(accent), 2.0, 0.42, 0.6, 0.0);
  else deco(sideText(kind === 'swat' ? 'SPEZIAL · 特殊' : 'POLIZEI · 警察', kind === 'swat' ? '#ff3b3b' : '#0c1d4a'), 1.9, 0.36, kind === 'swat' ? 1.0 : 0.86, 0.05);
  // --- Neon unter dem Auto (GT)
  if (gt) {
    const glow = add(new THREE.PlaneGeometry(W + 0.7, 5.0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(1.5), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, map: glowTexture() }), 0, 0.03, 0);
    glow.renderOrder = 1;
    keep.add(glow);
  }
  // --- Nitro-Flammen (nur sichtbar beim Boost)
  const flames = new THREE.Group();
  const fl = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.4, 3.2), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const core = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.6, 3.2), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  for (const s of [1, -1]) for (const x of exX) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.7, 10).rotateX(-Math.PI / 2).translate(0, 0, -0.35), fl);
    const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.35, 8).rotateX(-Math.PI / 2).translate(0, 0, -0.18), core);
    c.position.set(s * x, exY, exZ - 0.1); c2.position.copy(c.position);
    flames.add(c, c2);
  }
  flames.visible = false;
  root.add(flames);
  keep.add(flames);
  merge(root, keep);
  const roofY = Math.max(G[1][1], G[2][1]) + 0.03;
  return { root, parts, roofY, flames };
}

// Ein bestehendes Car (Physik bleibt) bekommt die Straßenauto-Form
export function makeStreetCar(car, kind, colors) {
  const m = buildStreetCar(kind, colors);
  car.object.remove(car.body);
  car.body.traverse((o) => { if (o.isMesh) o.geometry?.dispose?.(); });
  car.body = m.root;
  car.object.add(m.root);
  car.parts = m.parts;
  car.decals = [];
  car.discs = [];
  car.far?.removeFromParent(); car.far = null;
  car.noFarLod = true;
  car.roofY = m.roofY;
  car.flames = m.flames;
  car.streetKind = kind;
  return car;
}
