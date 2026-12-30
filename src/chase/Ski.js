import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildFigure } from './Figure.js?v=20261230235453';
import { rng } from './NetCity.js?v=20261230235453';
import { Tricks } from './Tricks.js?v=20261230235453';
import { skiDeko } from './SkiDeko.js?v=20261230235453';
import { fotoAn, fotoLaden, fotoStoff } from '../utils/foto.js?v=20261230235453';
import { writeSave } from '../utils/storage.js?v=20261230235453';
import { festeTeile } from './Villa.js?v=20261230235453';

// Der Skiberg. In Apex City steht er wirklich am Nordrand der Karte (SKI_ORT), in Follower City weit außerhalb. Unten steht der Sessellift, mit dem man wirklich hochfährt.
// z läuft talwärts (0 = Start, LEN = Ziel), Höhe kommt aus hill(x, z).
const LEN = 1150, TOP = 262, HALF = 420, NX = 92, NZ = 470, Z0 = -400, Z1 = LEN + 150, GATES = 18;
const KICK = [190, 345, 520, 690, 860, 1000], LX = 40, RIDE = 26;   // Seite der Liftbahn, Schanzen, Seite der Liftbahn, Fahrzeit in s
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Schräge Kästen [x, z, halbe Breite, halbe Tiefe, Drehung]: Stoß für einen Kreis, oder null
function kastenStoss(L, x, z, r) {
  let best = null; for (const [a, b, w, l, ry] of L) {
    const dx = x - a, dz = z - b; if (Math.abs(dx) + Math.abs(dz) > (w + l) * 1.5 + r) continue; const c = Math.cos(ry), s = Math.sin(ry), px = dx * c - dz * s, pz = dx * s + dz * c, qx = Math.abs(px) - w, qz = Math.abs(pz) - l; if (qx >= r || qz >= r) continue;
    let d, nx, nz; if (qx > 0 || qz > 0) { const ex = Math.max(qx, 0), ez = Math.max(qz, 0); d = Math.hypot(ex, ez); nx = Math.sign(px) * ex / d; nz = Math.sign(pz) * ez / d; } else if (qx > qz) { d = qx; nx = px < 0 ? -1 : 1; nz = 0; } else { d = qz; nx = 0; nz = pz < 0 ? -1 : 1; }
    if (r - d > (best?.depth || 0)) best = { nx: nx * c + nz * s, nz: nz * c - nx * s, depth: r - d };
  } return best;
}
// Rauschen für Grate und Rinnen
const hs = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const rau = (x, z) => { const i = Math.floor(x), j = Math.floor(z); let u = x - i, v = z - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (hs(i, j) * (1 - u) + hs(i + 1, j) * u) * (1 - v) + (hs(i, j + 1) * (1 - u) + hs(i + 1, j + 1) * u) * v; };
const grat = (x, z) => 1 - Math.abs(2 * rau(x, z) - 1);
export const middle = (z) => (Math.sin(z / 118) * 30 + Math.sin(z / 51) * 7) * smooth(20, 140, z) * (1 - smooth(LEN - 120, LEN, z));
export function hill(x, z) {
  const u = Math.max(0, Math.min(1, z / LEN)), m = x - middle(z), a = Math.abs(m);
  if (z > LEN) return 0.03 - 0.8 * smooth(0, 16, Math.max(Math.abs(x) - 84, z - LEN - 122) + 5 * Math.sin(x * 0.13) + 4 * Math.sin(z * 0.17 + x * 0.05));   // Tal: eben wie die Stadt, am Rand läuft der Schnee aus
  const flach = 1 - smooth(LEN - 50, LEN, z); let y = TOP * (1 - u) + Math.sin(u * Math.PI * 7) * 4.5 * smooth(0, 0.08, u) * (1 - smooth(0.9, 1, u)) + 0.03 + 3 * (1 - smooth(0.9, 1, u));
  y += (Math.sin(m * 0.21 + z * 0.05) * 0.22 + Math.sin(z * 0.16) * 0.25) * flach;
  if (a > 24) y += (a - 24) ** 1.35 * 0.16 * (0.8 + 0.3 * Math.sin(z * 0.021 + (m > 0 ? 2 : 0)) * (1 - smooth(50, 110, a))) * (1 - smooth(LEN - 190, LEN - 6, z)) * 1;
  if (a > 60) { const w = smooth(60, 135, a) * (1 - smooth(LEN - 260, LEN - 40, z)), g = grat(x / 128 + 3.7, z / 128); y += w * ((g * g * 1.25 - 0.62) * 105 + (grat(x / 47, z / 47 + 9) - 0.5) * 34 + (rau(x / 17, z / 17) - 0.5) * 13); }   // Grate, Rinnen, Felsnasen
  for (const k of KICK) { const d = z - k; if (d > -17 && d < 0 && a < 7) y += 3.4 * ((d + 17) / 17) ** 1.8 * (1 - smooth(5, 7, a)); }
  if (a > 120 || z < -20) { const k = (1 - smooth(120, 400 + 25 * Math.sin(z * 0.02), a)) * smooth(-380, -20, z); y = (y + 6) * k - 6; }   // außen fällt der Berg zum Meer ab
  return y;
}
export const SKI_LEN = LEN;
// Die gemalten Hügel am Horizont machen dem echten Berg Platz
export function bergPlatz(scene) {
  scene.traverse((o) => {
    if (o.name !== 'Hills' || !o.geometry) return; const p = o.geometry.attributes.position, v = new THREE.Vector3(); o.updateWorldMatrix(true, false); const inv = o.matrixWorld.clone().invert();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); const d = Math.hypot(Math.max(0, Math.abs(v.x + 190) - 460), Math.max(0, v.z + 940, -2750 - v.z)), k = smooth(0, 260, d); if (k >= 1) continue; v.y = (v.y + 45) * k - 45; v.applyMatrix4(inv); p.setXYZ(i, v.x, v.y, v.z); } p.needsUpdate = true;
  });
}
export const SKI_ORT = { x: -190, z: -935 - LEN };
export const skiHoch = (x, z) => (z > -935 ? 0 : Math.max(0, hill(x - SKI_ORT.x, z - SKI_ORT.z)));
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const P_help = (C, L) => { if (C.help && !C.touch) C.help.innerHTML = L.map(([a, b]) => `<span><kbd>${a}</kbd><em>${b}</em></span>`).join(''); };

export class Ski {
  constructor(life) {
    this.L = life; const P = this.P = life.P, G = this.group = new THREE.Group(), r = rng(77), low = P.game.settings.data.graphics.quality === 'low';
    for (const t of ['stadt', 'figur']) fotoLaden(t, P.game.settings.data.graphics.quality);
    this.welt = P.big; this.at = this.welt ? new THREE.Vector3(SKI_ORT.x, 0, SKI_ORT.z) : new THREE.Vector3(0, 0, P.H + 1500); G.position.copy(this.at); G.visible = this.welt; G.name = 'Skiberg'; this.on = false;
    this.best = P.game.save.life?.ski || 0;
    // Schnee: feines Gitter in der Mitte, nach außen gröber
    const pos = [], col = [], idx = [], c = new THREE.Color(), A = new THREE.Color('#eef4ff'), B = new THREE.Color('#c3d3ee');
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
      const s = i / NX * 2 - 1, z = j < 16 ? Z0 + (j / 16) * (-12 - Z0) : -12 + (Z1 + 12) * (j - 16) / (NZ - 16), x = Math.sign(s) * Math.abs(s) ** 2.05 * HALF + middle(z), y = hill(x, z), m = Math.abs(x - middle(z));
      pos.push(x, y, z); c.copy(A).lerp(B, m < 23 ? 0.18 + 0.16 * Math.sin(m * 6) : 0.25 + 0.4 * r() * smooth(30, 90, m)); col.push(c.r, c.g, c.b);
      if (i < NX && j < NZ) { const o = j * (NX + 1) + i, q = o + NX + 1; idx.push(o, q, o + 1, o + 1, q, q + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    { const N = g.attributes.normal, K = g.attributes.color, F = new THREE.Color('#5d6470'); for (let i = 0; i < N.count; i++) { const m = Math.abs(pos[i * 3] - middle(pos[i * 3 + 2])), f = smooth(0.8, 0.62, N.getY(i) + (rau(pos[i * 3] / 9, pos[i * 3 + 2] / 9) - 0.5) * 0.16) * smooth(56, 80, m); if (f > 0) { c.fromBufferAttribute(K, i).lerp(F, f); K.setXYZ(i, c.r, c.g, c.b); } } }   // steile Wände: Fels
    const snow = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })); snow.receiveShadow = true; G.add(snow);
    // Gipfel ringsum
    const peak = new THREE.ConeGeometry(1, 1, 9, 5), pp = peak.attributes.position; for (let i = 0; i < pp.count; i++) { const y = pp.getY(i); if (y < 0.49) { const a = Math.atan2(pp.getZ(i), pp.getX(i)), k = 1 + 0.2 * Math.sin(a * 3 + y * 9) + 0.12 * Math.sin(a * 5); pp.setX(i, pp.getX(i) * k); pp.setZ(i, pp.getZ(i) * k); } }
    const pg = peak.toNonIndexed(), pc = [], q = pg.attributes.position; for (let i = 0; i < q.count; i += 3) { const y = (q.getY(i) + q.getY(i + 1) + q.getY(i + 2)) / 3; c.set(y > -0.18 + 0.2 * r() ? '#f3f7ff' : '#7d8798'); for (let k = 0; k < 3; k++) pc.push(c.r, c.g, c.b); } pg.setAttribute('color', new THREE.Float32BufferAttribute(pc, 3)); pg.computeVertexNormals();
    this.#inst(pg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), Array.from({ length: 26 }, (_, k) => { const s = k % 2 ? 1 : -1, h = 220 + r() * 260; return [s * (360 + r() * 190), h * 0.3 - 12, -330 + k * (this.welt ? 38 : 58), h * (0.75 + r() * 0.4), h, r() * 6]; }), false);
    // Tannen mit Schnee am Rand und ein paar auf der Piste
    const tree = [], leaf = (h, w, y, cc) => { const t = new THREE.ConeGeometry(w, h, 8).translate(0, y, 0), n = t.attributes.position, a = []; for (let i = 0; i < n.count; i++) { c.set(cc).lerp(A, n.getY(i) > y ? 0.75 : 0.1); a.push(c.r, c.g, c.b); } t.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); return t; }, stem = new THREE.CylinderGeometry(0.2, 0.26, 1.4, 6).translate(0, 0.5, 0), sc = []; for (let i = 0; i < stem.attributes.position.count; i++) sc.push(0.24, 0.15, 0.09); stem.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
    this.trees = []; for (let k = 0; k < (low ? 260 : 620); k++) { const z = -40 + r() * (LEN + 60), on = k % 26 === 0 && z > 120 && z < LEN - 120, m = on ? (r() * 2 - 1) * 20 : (r() < 0.5 ? -1 : 1) * (27 + r() ** 1.5 * 120); if (on && KICK.some((q) => z > q - 30 && z < q + 60 && Math.abs(m) < 11)) continue; if (z > LEN - 45 && m > 18 && m < 80) continue; const x = middle(z) + m, s = 0.8 + r() * 0.9; tree.push([x, Math.min(hill(x, z), hill(x - 1.6, z), hill(x + 1.6, z), hill(x, z - 1.6), hill(x, z + 1.6)) - 0.15, z, s, s * (0.9 + r() * 0.4), r() * 6]); if (Math.abs(m) < 40) this.trees.push([x, z, 0.42 * s]); }
    this.#inst(mergeGeometries([stem, leaf(2.6, 1.7, 2.1, '#1d4a34'), leaf(2.2, 1.3, 3.4, '#235a3e'), leaf(1.7, 0.85, 4.6, '#2a6a49')]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), tree, !low);
    // Tore: abwechselnd rot und blau
    this.gates = Array.from({ length: GATES }, (_, k) => { const z = 95 + k * (LEN - 190) / (GATES - 1); return { z, x: middle(z) + (k % 2 ? 1 : -1) * (5 + r() * 5), red: k % 2 === 0, hit: 0 }; });
    for (const red of [true, false]) { const L = this.gates.filter((t) => t.red === red).flatMap((t) => [-3.2, 3.2].map((d) => [t.x + d, hill(t.x + d, t.z), t.z, 1, 1, 0])); this.#inst(mergeGeometries([new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6).translate(0, 1.2, 0), box(1.05, 0.8, 0.04, 0, 1.9, 0)]), new THREE.MeshStandardMaterial({ color: red ? '#ff2d4a' : '#1f7bff', roughness: 0.5, emissive: red ? '#ff2d4a' : '#1f7bff', emissiveIntensity: 0.55 }), L, true); }
    // Schanzen-Kante blau, Start und Ziel
    for (const k of KICK) { const m = new THREE.Mesh(box(11, 0.05, 0.5), new THREE.MeshStandardMaterial({ color: '#1f7bff' })); m.position.set(middle(k), hill(middle(k), k - 0.6) + 0.04, k - 0.6); m.rotation.x = -0.24; G.add(m); }
    G.add(this.#arch('START', '#1f7bff', 14)); G.add(this.#arch('ZIEL', '#ff2d4a', LEN));
    // Gondelbahn: Stützen, Seil, Kabinen, die fahren
    const lx = LX, lineY = (z) => hill(lx + middle(z), z) + 3.7 + 9.3 * Math.min(smooth(0, 70, z), smooth(0, 70, LEN - z));   /* an den Stationen tief zum Einsteigen */ this.cab = (z) => [lx + middle(z), lineY(z), z];
    this.#inst(mergeGeometries([new THREE.CylinderGeometry(0.28, 0.42, 15, 8).translate(0, 6.2, 0), box(5, 0.35, 0.4, 0, 13.5, 0)]), new THREE.MeshStandardMaterial({ color: '#59626e', metalness: 0.5, roughness: 0.45 }), Array.from({ length: 13 }, (_, k) => { const z = k * LEN / 12, x = lx + middle(z); return [x, lineY(z) - 13.6, z, 1, 1, 0]; }), true);
    for (const s of [-2.2, 2.2]) { const pts = []; for (let z = 0; z < LEN; z += z < 72 || z > LEN - 80 ? 8 : 24) { const [x, y] = this.cab(z); pts.push(new THREE.Vector3(x + s, y, z)); } { const [x, y] = this.cab(LEN); pts.push(new THREE.Vector3(x + s, y, LEN), new THREE.Vector3(x + s, y, LEN + 7)); }   // bis in die Talstation hinein
      if (!low) G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.045, 5), new THREE.MeshStandardMaterial({ color: '#2a2f38', roughness: 0.5, metalness: 0.6 }))); G.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#20242c' }))); }
    this.cabs = new THREE.InstancedMesh(mergeGeometries([box(2.1, 0.12, 0.6, 0, -2.6, 0), box(2.1, 0.75, 0.09, 0, -2.2, 0.33), box(0.09, 2.7, 0.09, 1.12, -1.3, 0.36), box(1.2, 0.09, 0.09, 0.56, 0, 0.36), box(0.07, 0.07, 0.8, 1.06, -2.25, -0.05), box(0.07, 0.07, 0.8, -1.06, -2.25, -0.05), box(1.9, 0.06, 0.06, 0, -3.15, -0.42)]), new THREE.MeshStandardMaterial({ color: '#e0243f', roughness: 0.3, metalness: 0.3 }), 16); this.cabs.frustumCulled = false; G.add(this.cabs);
    this.#park(); const grob = G.children.slice(); this.deko = skiDeko({ G, hill, middle, LEN, LX, r: rng(41), low, snow, gipfel: G.children[1] }); this.grob = new Set(grob.filter((o) => o !== this.cabs)); this.berg = grob[0];
    {   // Hütte mit Verandapfosten und Bank, Liftstation, Liftstützen und Bögen: auf Ski und zu Fuß fest
      const [bx, bz] = this.base, K = this.deko.kasten, p = (x, z, q) => K.push([x, z, q, q, 0]); K.push([bx + 17, bz + 12, 4.6, 3.6, 0], [bx + 19, bz + 15.95, 1.3, 0.25, 0]); for (const d of [-4.4, -2.4, 0, 2.2, 4.4]) p(bx + 17 + d, bz + 17.7, 0.09);
      for (const x of [-4.6, 4.6]) for (const z of [0, 9]) p(bx + x, bz + z, 0.22); for (const s of [-4.3, 4.3]) K.push([bx + s, bz + 5, 0.06, 4, 0]); for (const s of [-9, 9]) p(bx - LX + 2 + s, bz + 46, 0.32);
      for (const z of [14, LEN]) for (const s of [-10, 10]) p(middle(z) + s, z, 0.3); for (let k = 0; k < 13; k++) p(LX + middle(k * LEN / 12), k * LEN / 12, 0.32);
    }
    if (this.welt) { const X = this.at.x, Z = this.at.z + LEN, C = P.city, eigen = Object.hasOwn(C, 'push'), alt = C.push, ox = this.at.x, oz = this.at.z, L = this.deko.kasten.filter((k) => k[1] > LEN - 30);
      C.push = function (x, z, r) { const h = alt.call(this, x, z, r); if (z - oz < LEN - 45 || z - oz > LEN + 140 || Math.abs(x - ox) > 110) return h; const s = kastenStoss(L, x - ox, z - oz, r); return s && s.depth > (h?.depth || 0) ? { ...s, depth: Math.min(1.5, s.depth) } : h; };
      C.skiFest = (x, z, r) => kastenStoss(this.deko.kasten, x - ox, z - oz, r);
      const zu = () => { delete C.skiFest; if (eigen) C.push = alt; else delete C.push; }, ab = festeTeile(P.city, X, Z, 0, [...this.deko.fest.filter(([, z]) => z > LEN - 6).map(([x, z, q]) => [x, z - LEN, q * 0.8, q * 0.8])]); this.unfest = () => { ab(); zu(); }; }
    // andere Skifahrer
    this.others = Array.from({ length: low ? 2 : 5 }, (_, k) => { const f = buildFigure({ shirt: ['#ff7a1a', '#7a3cff', '#19b36b', '#ffd23a', '#e0409a'][k], trim: '#ffffff', kind: 'driver' }); this.gear(f, ['#19b36b', '#ffd23a', '#ff2e88', '#1f7bff', '#ff7a1a'][k]); G.add(f.root); return { f, z: 90 + k * 190, v: 9 + k * 1.3, w: k * 1.7, off: (k - 2) * 5 }; });
    // Schneeflocken rund um die Kamera
    const n = low ? 220 : 700, fp = new Float32Array(n * 3); for (let i = 0; i < n; i++) { fp[i * 3] = r() * 50 - 25; fp[i * 3 + 1] = r() * 26; fp[i * 3 + 2] = r() * 50 - 25; } const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
    this.flakes = new THREE.Points(fg, new THREE.PointsMaterial({ color: '#ffffff', size: 0.09, transparent: true, opacity: 0.85, depthWrite: false })); this.flakes.frustumCulled = false; G.add(this.flakes);
    // Schneestaub hinter den Skiern
    this.dust = Array.from({ length: 70 }, () => ({ t: 0, p: new THREE.Vector3(), v: new THREE.Vector3() })); this.dustM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, transparent: true, opacity: 0.8 }), 70); this.dustM.frustumCulled = false; G.add(this.dustM); this.di = 0;
    this.ui = document.createElement('div'); this.ui.className = 'ski-hud hidden'; this.ui.innerHTML = '<b>0,0</b><span></span>'; P.el.appendChild(this.ui);
    this.tricks = new Tricks(); this.bestTrick = P.game.save.life?.trick || 0; this.lp = 0; this.rate = 0.0045;
    this.nah = true; this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); this.#cabs(0);
  }
  #inst(geo, mat, list, shadow) {
    if (!list.length) return; const m = new THREE.InstancedMesh(geo, mat, list.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
    list.forEach(([x, y, z, s, h, ry], i) => m.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), new THREE.Vector3(s, h, s)))); m.castShadow = shadow; m.frustumCulled = false; this.group.add(m);
  }
  #arch(txt, col, z) {
    const g = new THREE.Group(), x = middle(z), cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; const c = cv.getContext('2d'); c.fillStyle = col; c.fillRect(0, 0, 512, 96); c.fillStyle = '#fff'; c.font = 'italic 900 76px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, 256, 52);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 });
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 7, 12), m); p.position.set(s * 10, hill(x + s * 10, z) + 3, 0); g.add(p); }
    const b = new THREE.Mesh(new THREE.PlaneGeometry(20, 2.4), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 })); b.rotation.y = Math.PI; b.position.set(0, hill(x, z) + 6.2, -0.05); g.add(b); { const h = b.clone(); h.rotation.set(0, 0, 0); h.position.z = 0.05; g.add(h); }   // von beiden Seiten lesbar
    g.position.set(x, 0, z); return g;
  }
  // Talstation: Liftgebäude mit Schild, Hütte, Schild "SKIPARK"
  #park() {
    const G = new THREE.Group(), x0 = LX + middle(LEN), z0 = LEN + 4, y0 = hill(x0, z0); G.position.set(x0, y0, z0); this.group.add(G); this.base = [x0, z0];
    const M = (c, r = 0.7, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), holz = (m, n, o) => fotoStoff(m, 'stadt', n, { m: 2.4, r: 1.1, ...o }), wood = holz(M('#7a4a28'), 'bretter'), snow = M('#f2f7ff', 0.8), steel = M('#59626e', 0.45, 0.5), red = M('#e0243f', 0.35, 0.2), warm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.15, 0.55), toneMapped: false });
    const add = (g, m, x, y, z, ry = 0) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.rotation.y = ry; q.castShadow = q.receiveShadow = true; G.add(q); return q; };
    const top = this.cab(LEN)[1] - y0;
    for (const [x, z] of [[-4.6, 0], [4.6, 0], [-4.6, 9], [4.6, 9]]) add(new THREE.BoxGeometry(0.4, top + 1.2, 0.4), steel, x, (top + 1.2) / 2, z); add(new THREE.BoxGeometry(11, 0.4, 12), red, 0, top + 1.4, 4.5); add(new THREE.BoxGeometry(11.4, 0.3, 12.4), snow, 0, top + 1.72, 4.5); add(new THREE.CylinderGeometry(2.3, 2.3, 0.35, 32), steel, 0, top, 3);
    add(new THREE.BoxGeometry(9, 0.16, 9), holz(M('#8f949c', 0.9), 'betonboden', { m: 3 }), 0, 0.02, 5); for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.1, 1, 8), steel, s * 4.3, 0.55, 5);
    const sign = (t, col, w, h) => { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 200; const c = cv.getContext('2d'); c.fillStyle = col; c.fillRect(0, 0, 1024, 200); c.fillStyle = '#fff'; c.font = 'italic 900 132px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, 512, 108); const x = new THREE.CanvasTexture(cv); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; return add(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: x, roughness: 0.6, emissive: '#ffffff', emissiveMap: x, emissiveIntensity: 0.35 }), 0, 0, 0); };
    sign('SKILIFT', '#e0243f', 9, 1.76).position.set(0, top + 0.1, 10.75);
    // gemütliche Hütte neben dem Lift
    const H = [17, 12]; add(new THREE.BoxGeometry(9, 3.4, 7), wood, H[0], 1.7, H[1]); const roof = new THREE.CylinderGeometry(0.01, 6.3, 3, 4, 1).rotateY(Math.PI / 4); add(roof, snow, H[0], 4.9, H[1]).scale.set(1.15, 1, 0.95); add(new THREE.BoxGeometry(0.8, 2, 0.8), fotoAn('stadt') ? holz(M('#7d7a74', 0.9), 'bruchstein', { m: 1.6 }) : steel, H[0] + 2.5, 5.4, H[1] - 1);
    {   // Tür, Vordach, Bank, Fensterrahmen und Balken
      const [hx, hz] = H, bk = holz(M('#5a351c'), 'bretter'), hell = holz(M('#b98a58'), 'bretter'), v = hz + 3.5;
      add(new THREE.BoxGeometry(1.15, 2.15, 0.12), bk, hx - 1.3, 1.12, v + 0.05); add(new THREE.BoxGeometry(0.1, 0.1, 0.12), steel, hx - 0.92, 1.1, v + 0.15);
      for (const d of [-0.66, 0.66]) add(new THREE.BoxGeometry(0.14, 2.35, 0.18), hell, hx - 1.3 + d, 1.17, v + 0.08); add(new THREE.BoxGeometry(1.46, 0.16, 0.18), hell, hx - 1.3, 2.32, v + 0.08);
      for (const f of [-3.2, 1, 3]) { add(new THREE.BoxGeometry(1.2, 1.1, 0.1), warm, hx + f, 1.85, v + 0.02); for (const d of [-0.65, 0, 0.65]) add(new THREE.BoxGeometry(d ? 0.12 : 0.05, 1.3, 0.14), hell, hx + f + d, 1.85, v + 0.05); for (const d of [-0.6, 0, 0.6]) add(new THREE.BoxGeometry(1.36, d ? 0.12 : 0.05, 0.14), hell, hx + f, 1.85 + d, v + 0.05); }
      add(new THREE.BoxGeometry(9.6, 0.2, 2.4), hell, hx, 0.02, v + 1.2); for (const d of [-4.4, -2.4, 0, 2.2, 4.4]) add(new THREE.BoxGeometry(0.16, 2.9, 0.16), bk, hx + d, 1.5, v + 2.2); const dach = add(new THREE.BoxGeometry(10, 0.14, 2.9), bk, hx, 3.05, v + 1.2); dach.rotation.x = 0.16; const sch = add(new THREE.BoxGeometry(10.1, 0.18, 3), snow, hx, 3.2, v + 1.2); sch.rotation.x = 0.16;
      add(new THREE.BoxGeometry(2.6, 0.1, 0.45), bk, hx + 2, 0.55, v + 0.45); for (const d of [-1.1, 1.1]) add(new THREE.BoxGeometry(0.12, 0.45, 0.4), bk, hx + 2 + d, 0.32, v + 0.45);
      for (const a of [-4.5, 4.5]) for (const b of [-3.5, 3.5]) add(new THREE.BoxGeometry(0.34, 3.5, 0.34), bk, hx + a, 1.72, hz + b); add(new THREE.BoxGeometry(0.95, 0.18, 0.95), snow, hx + 2.5, 6.48, hz - 1);
    }
    // Eingangsbogen
    const A = -LX + 2; for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.35, 0.4, 7.6, 12), wood, A + s * 9, 3.6, 46); sign('SKIPARK', '#1f7bff', 17, 3.3).position.set(A, 6.4, 45.8); const b = sign('SKIPARK', '#1f7bff', 17, 3.3); b.position.set(A, 6.4, 46.2); G.children[G.children.length - 2].rotation.y = Math.PI;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.9, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#7fd8ff', transparent: true, opacity: 0.9, depthWrite: false })); this.ring.position.set(0, 0.16, 9); G.add(this.ring);
  }
  // Der Berg gehört zur Stadt: aus der Ferne nur Schnee, Gipfel und Wald, nah dran fahren Lift und Skifahrer
  fern(dt, c) {
    if (!this.welt) return; if (this.on) { if (!this.nah) this.#zeig(true); return; } const d = Math.hypot(Math.max(0, Math.abs(c.x - this.at.x) - 90), Math.max(0, c.z - this.at.z - LEN - 120)), da = !this.berg.userData.fehlt, nah = da && d < 420; if (da !== this.da) { this.da = da; for (const o of this.grob) if (o !== this.berg) o.visible = da; }   // Lift und Hütte erst zeigen, wenn der Berg fertig ist
    if (nah !== this.nah) this.#zeig(nah); if (nah && dt) { this.valley = true; this.z ??= LEN; this.#world(Math.min(dt, 0.05)); this.valley = false; }
  }
  #zeig(nah) { this.nah = nah; for (const o of this.group.children) if (!this.grob.has(o) && o !== this.flakes) o.visible = nah; }
  // zu Fuß am blauen Ring
  get ring3() { return { x: this.at.x + this.base[0], z: this.at.z + this.base[1] + 9 }; }
  get atLift() { return this.valley && Math.hypot(this.x - this.base[0], this.z - this.base[1] - 9) < 4.2; }
  #ready() {
    const w = this.P.crew.walker; this.on = true; this.group.visible = true; this.flakes.visible = true; this.t = 0; this.run = false; this.done = false; this.lift = null; this.v = 0; this.vy = 0; this.vx = 0; this.vz = 0; this.turn = 0; this.air = false; this.airT = 0; this.fall = 0; this.next = GATES; this.got = 0; this.pts = 0; this.tricks.reset(); this.valley = false; this.off ||= this.gear(w.fig, '#ff2e88'); w.object.rotation.order = 'YXZ'; this.ui.classList.remove('hidden'); document.body.classList.add('pu-ski');
  }
  #place(x, z, yaw) { this.x = x; this.z = z; this.yaw = yaw; this.y = hill(x, z); this.P.crew.walker.physics.reset(new THREE.Vector3(0, 0, 0), yaw); this.#sync(0.016); }
  // Ankunft unten im Skipark
  park() {
    const C = this.P.crew; this.#ready(); this.valley = true; this.#place(this.base[0] - 9, this.base[1] + 26, Math.PI - 0.45);
    P_help(C, [['W', 'schieben'], ['A/D', 'drehen'], ['F', 'Skilift']]); this.P.banner('SKIPARK', 'Fahr zum blauen Ring am Skilift und lass dich hochbringen', 4);
  }
  stay() { this.done = false; this.valley = true; this.run = false; P_help(this.P.crew, [['W', 'schieben'], ['A/D', 'drehen'], ['F', 'Skilift']]); }
  // im Sessellift sitzen und wirklich hochfahren
  ride() {
    this.#ready(); let k = 0, f = -1; for (let i = 0; i < 16; i++) { const q = (i / 16 + this.lp) % 1; if (q > f) { f = q; k = i; } } this.lp += 1 - f; this.lift = { k, p: 0 }; this.rate = 0.5 / RIDE; this.#seat();
    this.P.crew.camPitch = 0.16; P_help(this.P.crew, [['F', 'überspringen'], ['Maus', 'umschauen']]); this.P.banner('SKILIFT', 'Genieß die Aussicht!', 2.6); this.uT = ''; this.ui.classList.add('hidden');
  }
  #seat() {
    const z = LEN * (1 - 2 * this.lift.p), [x, y] = this.cab(z), w = this.P.crew.walker, ph = w.physics; this.x = x + 2.2; this.z = z; this.y = y - 3.02; this.yaw = Math.PI;
    ph.position.set(this.x + this.at.x, this.y, z + this.at.z); ph.velocity.set(0, 0, 0); ph.speed = 0; ph.yaw = this.yaw; ph.yawRate = 0; w.object.position.copy(ph.position); w.object.rotation.set(0, Math.PI, Math.sin((this.time || 0) * 1.3) * 0.015);
  }
  top() { if (this.lift && !this.L.fading) this.L.fade(() => this.start()); }
  // Ski, Stöcke und Helm an eine Figur hängen
  gear(f, col) {
    const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.25, metalness: 0.2 }), dark = new THREE.MeshStandardMaterial({ color: '#14161b', roughness: 0.4 });
    for (const s of [-1, 1]) { const k = new THREE.Mesh(mergeGeometries([box(0.1, 0.025, 1.65, 0, 0, 0.1), box(0.1, 0.025, 0.3).rotateX(-0.6).translate(0, 0.08, 1.03)]), m); k.position.set(s * 0.13, 0.015, 0); k.castShadow = true; g.add(k); }
    f.root.add(g); const poles = []; for (const a of [f.joints.armL, f.joints.armR]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.15, 6).rotateX(1.15).translate(0, -0.42, -0.42), dark); a.b.add(p); poles.push(p); }
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.155, 18, 12, 0, 6.3, 0, 1.75), m); h.position.set(0, 0.12, -0.005); f.head.add(h); const go = new THREE.Mesh(box(0.2, 0.075, 0.05), dark); go.position.set(0, 0.1, 0.125); f.head.add(go);
    return () => { g.removeFromParent(); h.removeFromParent(); go.removeFromParent(); poles.forEach((p) => p.removeFromParent()); };
  }

  start() {
    const C = this.P.crew; this.#ready(); this.rate = 0.0045; this.got = 0; this.next = 0; for (const g of this.gates) g.hit = 0; this.#place(0, 2, 0);
    C.camYaw = 0; C.camPitch = 0.2; C.camFirst = true; P_help(C, [['A/D', 'lenken · Luft: 360'], ['W', 'schneller · Luft: Frontflip'], ['S', 'bremsen · Luft: Backflip'], ['Leertaste', 'springen']]);
    this.P.banner('AB AUF DIE PISTE!', C.touch ? 'Über die Schanzen! In der Luft: Joystick zurück = Backflip, nach vorn = Frontflip, zur Seite = 360' : 'Über die Schanzen! In der Luft: S = Backflip, W = Frontflip, A/D = 360', 5);
  }
  stop() { if (!this.on) return; P_help(this.P.crew, [['E', 'sprinten'], ['Shift', 'ducken'], ['Leertaste', 'springen']]); document.body.classList.remove('pu-ski'); const w = this.P.crew.walker; this.on = false; this.group.visible = this.welt; this.flakes.visible = !this.welt; this.lift = null; this.valley = false; this.ui.classList.add('hidden'); this.off?.(); this.off = null; w.object.rotation.set(0, 0, 0); w.object.rotation.order = 'XYZ'; }

  tick(dt) {
    if (!dt) return; dt = Math.min(dt, 0.05);
    if (this.lift) { this.#world(dt); this.lift.p = Math.min(0.5, this.lift.p + dt * this.rate); this.#seat(); this.P.crew.pose = 'sit'; this.P.crew.walker.fig.animate(dt, 0, 'sit'); if (this.lift.p > 0.488) this.top(); return; }
    const P = this.P, C = P.crew, i = P.game.input, lock = this.L.fading || P.game.paused, K = lock || this.done ? { fwd: this.done ? -1 : 0, side: 0 } : C.keys(), jump = !lock && (i.keys.has('Space') || i.virtual.has('jump'));
    this.fall = Math.max(0, this.fall - dt); const ok = this.fall <= 0; let sp = Math.hypot(this.vx, this.vz);
    // lenken: bei hohem Tempo weitere Kurven
    this.turn = (this.turn || 0) + ((ok ? -K.side * (this.air ? (this.tricks.busy ? 0 : 0.5) : 2.5 - Math.min(1.2, sp * 0.045)) : 0) - (this.turn || 0)) * Math.min(1, dt * 7); this.yaw = wrap(this.yaw + this.turn * dt);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), e = 0.8, sx = (hill(this.x + e, this.z) - hill(this.x - e, this.z)) / (2 * e), sz = (hill(this.x, this.z + e) - hill(this.x, this.z - e)) / (2 * e);
    if (!this.air) {
      const along = this.vx * fx + this.vz * fz, side = this.vx * fz - this.vz * fx, slope = -(sx * fx + sz * fz), tuck = K.fwd > 0.3, br = K.fwd < -0.3;
      const flat = this.valley && Math.abs(slope) < 0.3;
      let a = flat ? along - Math.sign(along) * Math.min(Math.abs(along), dt * (tuck ? 0.5 : 4)) + (tuck && along < 5 ? dt * 7 : 0) : along + (slope * 9.8 - Math.sign(along) * 0.35 - along * Math.abs(along) * (tuck ? 0.0024 : 0.0046) - (br ? Math.sign(along) * Math.min(9, 2 + Math.abs(along) * 0.6) : 0)) * dt; if (ok && !br && a < 5 && !lock && !this.valley) a += dt * 4.5; if (br && Math.abs(a) < 0.5) a = 0; if (!ok) a *= Math.exp(-dt * 3.4);
      const s = side * Math.exp(-dt * (br ? 2 : 5)); this.vx = fx * a + fz * s; this.vz = fz * a - fx * s; this.edge = Math.min(1, Math.abs(side) * 0.16 + (br ? 0.8 : 0) + Math.abs(this.turn) * 0.16 * Math.min(1, sp / 12)); this.tuck = tuck; this.brk = br;
    }
    const y0 = hill(this.x, this.z); this.x += this.vx * dt; this.z += this.vz * dt; const y1 = hill(this.x, this.z);
    if (this.valley && this.z < LEN - 4) { this.z = LEN - 4; this.vz = 0; } if (this.z > LEN + 120) { this.z = LEN + 120; this.vz = 0; }
    if (this.z < -8) { this.z = -8; this.vz = Math.max(0, this.vz); } const lim = middle(this.z), dx = this.x - lim; if (Math.abs(dx) > 62) { this.x = lim + Math.sign(dx) * 62; this.vx *= 0.4; }
    if (this.air) { this.vy -= 8.6 * dt; this.y += this.vy * dt; this.airT += dt; if (this.airT > 0.12 && !lock && !this.done) this.tricks.tick(dt, K.fwd, -K.side, (this.vy + Math.sqrt(Math.max(0, this.vy * this.vy + 17.2 * (this.y - y1)))) / 8.6); if (this.y <= y1) { const into = (y1 - y0) / dt - this.vy; this.air = false; this.y = y1; this.land = 0.25; const tr = this.tricks.land(); if (tr.crash) { this.#crash('MITTEN IN DER DREHUNG!', 'Früher anfangen, dann schaffst du es'); } else if (tr.pts) { this.pts += tr.pts; P.game.audio.fanfare?.(); P.banner(tr.name + '!', `+${tr.pts} Trick-Punkte`, 1.8); } else if (this.airT > 0.9) { P.game.audio.coin?.(); P.banner(`${this.airT.toFixed(1).replace('.', ',')} s IN DER LUFT!`, `${Math.round(this.jumpAt ? Math.hypot(this.x - this.jumpAt[0], this.z - this.jumpAt[1]) : 0)} m weit`, 1.6); } if (into > 14 && !tr.crash) this.#crash(); } }
    else {
      const vg = (y1 - y0) / dt; if (jump && !this.jw && ok) { this.vy = Math.max(vg, this.vy) + 4.6; this.#off(K, true); } else if (this.vy - 9.8 * dt > vg + 1.1 && sp > 7) { this.#off(K, jump); } else { this.y = y1; this.vy = vg; }
    }
    // Häuser, Felsen und Tische: man rutscht daran entlang
    if (this.y - y1 < 4) for (const [tx, tz, q] of this.deko.fest) { const ax = this.x - tx, az = this.z - tz, d = Math.hypot(ax, az), R = q + 0.3; if (d < R) { const nx = ax / (d || 1), nz = az / (d || 1), v = this.vx * nx + this.vz * nz; this.x = tx + nx * R; this.z = tz + nz * R; if (v < 0) { this.vx -= v * nx; this.vz -= v * nz; if (v < -9 && ok && !this.valley) this.#crash(); } } }
    if (this.y - y1 < 4) { const k = kastenStoss(this.deko.kasten, this.x, this.z, 0.3); if (k) { const v = this.vx * k.nx + this.vz * k.nz; this.x += k.nx * k.depth; this.z += k.nz * k.depth; if (v < 0) { this.vx -= v * k.nx; this.vz -= v * k.nz; if (v < -9 && ok && !this.valley) this.#crash(); } } }
    this.jw = jump; this.land = Math.max(0, (this.land || 0) - dt);
    if (ok && this.y - y1 < 2) for (const [tx, tz, r] of this.trees) if (Math.abs(tz - this.z) < 1 && Math.hypot(tx - this.x, tz - this.z) < r + 0.25 && sp > 2) { this.#crash(); this.x += Math.sign(this.x - tx || 1) * 1.1; break; }
    // Uhr und Tore
    if (!this.run && this.z > 14 && !this.done && !this.valley) { this.run = true; this.t = 0; P.game.audio.click(); } if (this.run) this.t += dt;
    for (; this.next < GATES && this.z > this.gates[this.next].z; this.next++) { const g = this.gates[this.next]; g.hit = Math.abs(this.x - g.x) < 3.4 ? 1 : -1; if (g.hit > 0) { this.got++; P.game.audio.coin?.(); } }
    if (this.run && this.z > LEN) this.#finish();
    sp = Math.hypot(this.vx, this.vz); if (!this.air && sp > 5 && this.edge > 0.18 && !P.game.paused) for (let k = 0; k < (this.edge > 0.5 ? 3 : 1); k++) { const d = this.dust[this.di = (this.di + 1) % 70]; d.t = 0.5; d.p.set(this.x - fx * 0.7 + (Math.random() - 0.5) * 0.5, this.y + 0.05, this.z - fz * 0.7); d.v.set(this.vx * 0.35 + (Math.random() - 0.5) * 3 + fz * Math.sign(this.turn || 1) * 2.5, 1.2 + Math.random() * 2.2, this.vz * 0.35 + (Math.random() - 0.5) * 2); }
    this.#sync(dt); this.#world(dt);
    const T = this.valley ? 'Skipark' : `${this.t.toFixed(1).replace('.', ',')} s`, s2 = this.valley ? 'Zum Lift: blauer Ring' : `Tore ${this.got}/${GATES} · Tricks ${this.pts}${this.best ? ` · Rekord ${this.best.toFixed(1).replace('.', ',')} s` : ''}`; if (this.uT !== T + s2) { this.uT = T + s2; this.ui.firstChild.textContent = T; this.ui.lastChild.textContent = s2; }
  }
  #off(K, wanted) { this.tricks.start(K.fwd, -K.side, wanted); this.air = true; this.airT = 0; this.jumpAt = [this.x, this.z]; this.y += 0.02; }
  #crash(a = 'HINGEFALLEN!', b = 'Aufstehen und weiter!') { this.tricks.reset(); this.fall = 1.5; this.vx *= 0.35; this.vz *= 0.35; this.P.game.audio.crash(0.3); this.P.banner(a, b, 1.4); }
  #finish() {
    // jedes verpasste Tor kostet 2 Sekunden
    const P = this.P, sv = P.game.save, miss = GATES - this.got, t = +(this.t + miss * 2).toFixed(1), rec = !this.best || t < this.best; this.run = false; this.done = true; if (rec) { this.best = t; sv.life = { ...(sv.life || {}), ski: t }; }
    const tb = this.pts > this.bestTrick; if (tb) { this.bestTrick = this.pts; sv.life = { ...(sv.life || {}), trick: this.pts }; writeSave(sv); }
    P.earn(5 + Math.round(this.got * 0.8) + (rec ? 5 : 0) + Math.min(20, Math.round(this.pts / 150)), 'Skiabfahrt'); P.life?.welt?.aktiv?.zaehl('ski'); P.game.audio.fanfare?.(); const n = (v) => v.toFixed(1).replace('.', ',');
    setTimeout(() => { if (!this.on || !this.done) return; P.result(`<h2>${rec ? 'NEUER REKORD!' : 'IM ZIEL!'}</h2><p class="pu-res-sub">${n(t)} s · Tore ${this.got}/${GATES}${miss ? ` (+${miss * 2} s Strafe)` : ' · fehlerfrei!'}${rec ? '' : ` · Rekord ${n(this.best)} s`}<br>Trick-Punkte ${this.pts}${tb && this.pts ? ' · neuer Trick-Rekord!' : this.bestTrick ? ` · Rekord ${this.bestTrick}` : ''}</p><div class="pu-res-btns"><button class="btn cyan" data-pu="again">Mit dem Lift hoch</button><button class="btn ghost" data-pu="stay">Im Skipark bleiben</button><button class="btn ghost" data-pu="city">${this.welt ? 'Ski abschnallen' : 'In die Stadt'}</button></div>`, { again: () => { P.hideResult(); this.L.fade(() => this.ride()); }, stay: () => { P.hideResult(); this.stay(); }, city: () => { P.hideResult(); this.L.fade(() => this.L.backFromSki()); } }); }, 1500);
  }
  #sync(dt) {
    const w = this.P.crew.walker, ph = w.physics, o = w.object, sp = Math.hypot(this.vx, this.vz), e = 0.7, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), pitch = this.air ? Math.atan2(-this.vy, 14) * 0.6 : -Math.atan2(hill(this.x + fx * e, this.z + fz * e) - hill(this.x - fx * e, this.z - fz * e), 2 * e);
    ph.position.set(this.x + this.at.x, this.y, this.z + this.at.z); ph.velocity.set(this.vx, 0, this.vz); ph.speed = sp; ph.yaw = this.yaw; ph.yawRate = 0;
    const down = this.fall > 0.4; this.pi = (this.pi || 0) + (pitch - (this.pi || 0)) * Math.min(1, dt * 12); this.ro = (this.ro || 0) + ((this.air ? 0 : -(this.turn || 0) * Math.min(0.24, sp * 0.013)) - (this.ro || 0)) * Math.min(1, dt * 8);
    o.position.copy(ph.position); o.rotation.set(this.pi, this.yaw + (this.brk && !this.air && sp > 1.5 ? 0.9 : 0), down ? 0 : this.ro);
    // Salto und Drehung um die Körpermitte, nicht um die Füße
    if (this.air && this.tricks.busy) { const f = this.tricks.flip, c = 0.85; o.rotation.x += f; o.rotation.y += this.tricks.spin; const v = (this.cv ||= new THREE.Vector3()).set(0, c, 0).applyEuler(o.rotation); o.position.x -= v.x; o.position.y += c - v.y; o.position.z -= v.z; } w.ers = 1; w.ersActive = false;
    w.fig.animate(dt, 0, this.P.crew.pose = down ? 'prone' : this.done && sp < 3 ? 'cheer' : this.air ? (this.tricks.cur.f ? 'skiTuck' : 'skiAir') : this.land > 0 ? 'land' : this.tuck ? 'skiTuck' : 'ski');
  }
  #cabs() { for (let k = 0; k < 16; k++) { const u = ((k / 16 + this.lp) % 1) * 2, up = u < 1, z = LEN * (up ? 1 - u : u - 1), [x, y] = this.cab(z); this.cabs.setMatrixAt(k, this.M.makeRotationY(up ? 0 : Math.PI).setPosition(x + (up ? 2.2 : -2.2), y, z)); } this.cabs.instanceMatrix.needsUpdate = true; }
  #world(dt) {
    this.time = (this.time || 0) + dt; this.lp += dt * this.rate; this.#cabs(); this.deko.tick(dt); this.ring.visible = this.valley; this.ring.scale.setScalar(1 + Math.sin(this.time * 3) * 0.07);
    for (const s of this.others) { s.z += s.v * dt; if (s.z > LEN - 5) s.z = 25; s.w += dt * 1.1; const x = middle(s.z) + s.off + Math.sin(s.w) * 5, dx = (middle(s.z + 1) - middle(s.z)) + Math.cos(s.w) * 5 * 1.1 / s.v; s.f.root.position.set(x, hill(x, s.z), s.z); s.f.root.rotation.order = 'YXZ'; s.f.root.rotation.set(Math.atan2(hill(x, s.z - 0.7) - hill(x, s.z + 0.7), 1.4), Math.atan2(dx, 1), Math.sin(s.w) * 0.16); if (Math.abs(s.z - this.z) < 130) s.f.animate(dt, 0, 'ski'); }
    const c = this.P.game.camera.position, a = this.flakes.geometry.attributes.position; for (let i = 0; i < a.count; i++) { let y = a.getY(i) - dt * 2.2; if (y < 0) y += 26; a.setY(i, y); } a.needsUpdate = true; this.flakes.position.set(c.x - this.at.x, c.y - 13, c.z - this.at.z);
    this.dust.forEach((d, i) => { d.t = Math.max(0, d.t - dt); d.v.y -= 7 * dt; d.p.addScaledVector(d.v, dt); const s = d.t > 0 ? 0.5 + (0.5 - d.t) * 3 : 0; this.dustM.setMatrixAt(i, this.M.makeScale(s, s, s).setPosition(d.p)); }); this.dustM.instanceMatrix.needsUpdate = true;
  }
  // die Gruppe bleibt bei Life hängen: Life.dispose gibt danach Farben und Schilder frei
  dispose() { this.stop(); this.unfest?.(); this.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.name !== 'Figure' && o.geometry && !o.parent?.name?.includes('Figure')) o.geometry.dispose(); }); }
}
