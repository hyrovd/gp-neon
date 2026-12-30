import * as THREE from 'three';
import { buildFigure, person } from './Figure.js?v=20261230121853';
import { mitFoto, verbinde } from './Varianten.js?v=20261230121853';
import { fotoStoff } from '../utils/foto.js?v=20261230121853';
import { echtAn } from './Modelle.js?v=20261230121853';
import { festeTeile } from './Villa.js?v=20261230121853';

// Mehr Leben in Apex City: Wochenmarkt, Foodtrucks, Straßenmusiker, Jongleur, Baustelle und Leute mit Hund.
const T = THREE, PI = Math.PI, HUNDE = ['Dog_Beagle_01', 'Dog_GermanShepard_01'];
const farbe = (g, c, foto) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k); const q = new T.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = q.r; a[i + 1] = q.g; a[i + 2] = q.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); return mitFoto(g, foto); };
const bx = (x, y, z, w, h, d, c, foto, rx = 0, ry = 0) => { const g = new T.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); return farbe(g.translate(x, y + h / 2, z), c, foto); };
const cy = (x, y, z, r, h, c, foto, n = 14, r1 = r) => farbe(new T.CylinderGeometry(r1, r, h, n).translate(x, y + h / 2, z), c, foto);
const ku = (x, y, z, r, c, sy = 1) => farbe(new T.IcosahedronGeometry(r, 1).scale(1, sy, 1).translate(x, y, z), c);
// liegender Zylinder entlang x oder z
const rolle = (x, y, z, r, l, c, ax = 'x', n = 18) => { const g = new T.CylinderGeometry(r, r, l, n); if (ax === 'x') g.rotateZ(PI / 2); else g.rotateX(PI / 2); return farbe(g.translate(x, y, z), c); };
// Stab von Punkt a nach Punkt b
const stab = (a, b, r, c) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), g = new T.CylinderGeometry(r, r, d.length(), 8); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())); A.add(B).multiplyScalar(0.5); return farbe(g.translate(A.x, A.y, A.z), c); };
// Umriss [z, y] entlang x ausziehen, mit runden Kanten
const profil = (pts, w, c, x = 0, bev = 0.07) => { const s = new T.Shape(pts.map(([a, b]) => new T.Vector2(a, b))), g = new T.ExtrudeGeometry(s, { depth: w - bev * 2, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 3, curveSegments: 6 }); g.translate(0, 0, -(w - bev * 2) / 2).rotateY(-PI / 2); return farbe(g.translate(x, 0, 0), c); };
const markise = (x0, x1, y, z, tief, a, b) => { const l = [], n = Math.round((x1 - x0) / 0.3), w = (x1 - x0) / n; for (let i = 0; i < n; i++) { l.push(bx(x0 + (i + 0.5) * w, y - 0.22, z + tief / 2, w, 0.035, tief, i % 2 ? a : b, null, 0.32), bx(x0 + (i + 0.5) * w, y - 0.62 - (i % 2) * 0.03, z + tief * 0.98, w, 0.2, 0.03, i % 2 ? a : b)); } return l; };

const OBST = ['#d8392b', '#f08a1d', '#f2c62e', '#5f9e34', '#7a2f63', '#c9d36a'];
function marktstand(x, n) {
  const a = ['#c8402f', '#2f7d55', '#2f5f96', '#d9902a'][n % 4], l = [], r = (k) => { const s = Math.sin(k * 57.3 + n * 9.1) * 4375.5; return s - Math.floor(s); };
  for (const sx of [-1.45, 1.45]) for (const z of [-0.8, 0.85]) l.push(cy(x + sx, 0, z, 0.035, z < 0 ? 2.75 : 2.35, '#8b8f94'));
  l.push(...markise(x - 1.6, x + 1.6, 2.86, -0.95, 2.1, a, '#f2ede2')); l.push(bx(x, 0.72, 0.1, 2.9, 0.06, 1.1, '#a5743f', 'bretterhell'), bx(x, 0.12, 0.62, 2.9, 0.6, 0.03, a));
  for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) {   // Kisten mit Obst, vorn tiefer
    const X = x - 1.14 + i * 0.57, y = 0.8 + (1 - j) * 0.14, z = -0.14 + j * 0.5, c = OBST[(i * 2 + j + n) % 6]; l.push(bx(X, y, z, 0.5, 0.05, 0.42, '#a5743f', 'bretterhell'));
    for (const q of [-1, 1]) l.push(bx(X + q * 0.25, y, z, 0.02, 0.15, 0.42, '#b98a5a', 'bretterhell'), bx(X, y, z + q * 0.21, 0.5, 0.15, 0.02, '#b98a5a', 'bretterhell'));
    for (let k = 0; k < 14; k++) l.push(ku(X - 0.18 + (k % 4) * 0.12, y + 0.1 + r(k + i * 20) * 0.07, z - 0.13 + Math.floor(k / 4) * 0.085, 0.058 + r(k) * 0.012, c, 0.92));
  }
  return l;
}
function schild(text, w, h, col, bg = '#14161c') {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 512, c.height); x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; const Z = [text].flat(), f = Math.min(c.height / Z.length * 0.62, 900 / Math.max(...Z.map((q) => q.length)));
  Z.forEach((q, i) => { x.font = `800 ${Math.round(i ? f * 0.8 : f)}px system-ui`; x.fillText(q, 256, c.height * (i + 0.5) / Z.length + 2); }); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: t, roughness: 0.6 }));
}
const TRUCK = [
  { n: 'BURGER BOX', c: '#b8322a', d: '#f4e9d2', essen: 'Burger essen', gut: 'Saftiger Burger', p: 5, icon: '🍔' }, { n: 'TACO LOCO', c: '#e0952b', d: '#2f7d6d', essen: 'Taco essen', gut: 'Knuspriger Taco', p: 4, icon: '🌮' }, { n: 'EIS & CO', c: '#8fd0c8', d: '#f2a7b8', essen: 'Eis essen', gut: 'Zwei Kugeln Eis', p: 3, icon: '🍦' },
];
function foodtruck(q) {
  const l = [], S = '#c9ced4', D = '#17181b';   // Länge entlang x, Verkauf nach +z
  l.push(bx(-0.5, 0.42, 0, 4.4, 0.14, 1.9, D)); l.push(bx(-0.55, 0.545, -0.96, 4.5, 2.15, 0.2, q.c), bx(-0.55, 2.62, 0, 4.5, 0.075, 2.12, q.c), bx(-2.75, 0.545, 0, 0.1, 2.15, 2.12, q.c), bx(1.65, 0.545, 0, 0.1, 2.15, 2.12, q.c), bx(-0.55, 0.545, 1.03, 4.5, 0.88, 0.06, q.c), bx(-0.55, 2.4, 1.03, 4.5, 0.29, 0.06, q.c), bx(-2.42, 1.42, 1.03, 0.76, 1, 0.06, q.c), bx(1.18, 1.42, 1.03, 1.04, 1, 0.06, q.c), bx(-0.55, 0.56, 0, 4.4, 0.04, 2, '#5b6067'), bx(-0.7, 0.6, -0.6, 3.4, 0.95, 0.5, S), bx(-0.7, 1.95, -0.78, 3.4, 0.04, 0.2, S), bx(-0.7, 1.0, -0.85, 4.1, 1.6, 0.02, '#e6e2d8'));   // hohl, mit Küche hinten l.push(bx(-0.55, 0.56, 0, 4.53, 0.42, 2.15, q.d), bx(-0.55, 2.68, 0, 4.4, 0.07, 2.0, S));
  // Fahrerhaus: Umriss entlang der Fahrtrichtung
  const s = new T.Shape([[1.6, 0.5], [3.2, 0.5], [3.26, 1.18], [2.72, 1.42], [2.32, 2.38], [1.6, 2.42]].map(([a, b]) => new T.Vector2(a, b))), g = new T.ExtrudeGeometry(s, { depth: 1.86, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3 }).translate(0, 0, -0.93); l.push(farbe(g, q.c));
  const f = new T.PlaneGeometry(1.72, 0.92).rotateY(PI / 2).rotateZ(-Math.atan2(0.4, 0.96) + 0.0); l.push(farbe(f.rotateZ(0.0).translate(2.6, 1.93, 0), '#111a21'));
  for (const z of [1, -1]) { l.push(farbe(new T.PlaneGeometry(0.62, 0.66).rotateY(z > 0 ? 0 : PI).translate(2.02, 1.86, z * 0.997), '#111a21'), bx(3.3, 0.86, z * 0.66, 0.05, 0.17, 0.34, '#f7f4e6'), bx(-2.82, 0.9, z * 0.85, 0.04, 0.3, 0.14, '#b81c16'), bx(2.62, 1.5, z * 1.1, 0.1, 0.3, 0.2, D)); }
  l.push(bx(3.28, 0.46, 0, 0.12, 0.2, 1.95, S), bx(-2.84, 0.46, 0, 0.12, 0.18, 1.95, S), bx(3.29, 0.8, 0, 0.04, 0.28, 0.8, D)); for (const x of [2.35, -1.75]) for (const z of [0.88, -0.88]) l.push(rolle(x, 0.38, z, 0.38, 0.25, '#141518', 'z', 22), rolle(x, 0.38, z * 1.02, 0.22, 0.25, '#b9bfc6', 'z', 14));
  // Verkaufsfenster: dunkler Innenraum mit Regal, Theke, Klappe und Markise
  l.push(bx(-0.7, 1.36, 1.25, 2.9, 0.05, 0.46, S)); for (let i = 0; i < 9; i++) l.push(cy(-1.8 + i * 0.27, 1.99, -0.76, 0.04, 0.17, OBST[i % 6], null, 8)); for (let i = 0; i < 4; i++) l.push(cy(-1.8 + i * 0.12, 1.41, 1.33, 0.03, 0.16, ['#c8302a', '#e8b52a', '#f1efe6', '#3f7d36'][i], null, 8));
  for (const x of [-2.1, 0.7]) l.push(stab([x, 2.42, 1.07], [x, 2.28, 1.95], 0.015, S)); l.push(...markise(-2.15, 0.75, 2.86, 1.05, 1.05, q.c, '#f4efe4')); l.push(cy(-1.9, 2.72, -0.4, 0.13, 0.35, S), cy(-1.9, 3.05, -0.4, 0.2, 0.06, S), bx(0.6, 2.72, 0, 0.9, 0.24, 0.8, '#d8dcdf'));
  l.push(bx(1.55, 0, 2.05, 0.6, 0.95, 0.05, '#3a2a1c', 'bretter', -0.16), bx(1.55, 0, 2.3, 0.6, 0.95, 0.05, '#3a2a1c', 'bretter', 0.16));   // Aufsteller
  for (const x of [-2.4, 3]) { l.push(cy(x, 0, 3.3, 0.03, 1.05, '#8b8f94'), cy(x, 1.05, 3.3, 0.36, 0.035, '#a5743f', 'bretterhell', 20), cy(x, 0, 3.3, 0.24, 0.03, '#55595f')); }   // Stehtische
  return l;
}
function gitarre() {
  const l = [], s = new T.Shape(); s.moveTo(0, -0.2); s.bezierCurveTo(0.2, -0.2, 0.21, 0.0, 0.12, 0.04); s.bezierCurveTo(0.17, 0.1, 0.15, 0.25, 0, 0.25); s.bezierCurveTo(-0.15, 0.25, -0.17, 0.1, -0.12, 0.04); s.bezierCurveTo(-0.21, 0, -0.2, -0.2, 0, -0.2);
  l.push(farbe(new T.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, curveSegments: 10 }), '#b5712f', 'bretterhell'), farbe(new T.CircleGeometry(0.05, 18).translate(0, 0.07, 0.09), '#1a100a'), bx(0, 0.18, 0.095, 0.05, 0.52, 0.025, '#3a2114'), bx(0, 0.7, 0.085, 0.075, 0.16, 0.03, '#5a3218'), bx(0, -0.1, 0.095, 0.12, 0.025, 0.02, '#1a100a'));
  const m = new T.Mesh(verbinde(l), stoff()); m.castShadow = true; return m;
}
function baustelle() {
  const l = [], O = '#e8611c', W = '#f3f1ea', Y = '#e3a51c';
  for (const [x0, z0, x1, z1] of [[-7, -4, 7, -4], [-7, -4, -7, 4], [7, -4, 7, 4], [-7, 4, -2.4, 4], [1.6, 4, 7, 4]]) {   // Bauzaun mit Gitter, vorn offen
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 3.2)); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; l.push(cy(x, 0, z, 0.025, 2, '#9aa0a6', null, 8), bx(x, 0, z, z0 === z1 ? 0.24 : 0.6, 0.13, z0 === z1 ? 0.6 : 0.24, '#8d857a', 'beton')); }
    for (const y of [0.18, 1.1, 1.96]) l.push(stab([x0, y, z0], [x1, y, z1], 0.018, '#9aa0a6')); for (let k = 0.2; k < L; k += 0.2) { const x = x0 + (x1 - x0) * k / L, z = z0 + (z1 - z0) * k / L; l.push(bx(x, 0.18, z, 0.008, 1.78, 0.008, '#a4aab0')); }
  }
  for (const x of [-2.1, 1.3]) for (let i = 0; i < 6; i++) l.push(bx(x - 0.55 + i * 0.22, 0.78, 4.5, 0.22, 0.24, 0.04, i % 2 ? W : '#d42a22')); for (const x of [-2.1, 1.3]) for (const q of [-0.5, 0.5]) l.push(bx(x + q, 0, 4.5, 0.05, 1.02, 0.05, '#777c82'), bx(x + q, 0, 4.5, 0.09, 0.05, 0.6, '#3a3d42'));
  for (const [x, z] of [[-3.4, 4.9], [-0.4, 4.9], [2.7, 4.9], [-0.4, 2.7]]) l.push(bx(x, 0, z, 0.34, 0.03, 0.34, '#2a2c30'), cy(x, 0.03, z, 0.14, 0.24, O, null, 16, 0.095), cy(x, 0.27, z, 0.095, 0.12, W, null, 16, 0.07), cy(x, 0.39, z, 0.07, 0.17, O, null, 16, 0.025));
  { const g = new T.ConeGeometry(1.75, 1.35, 26, 5), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.1 * Math.sin(a * 5 + p.getY(i) * 3); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); l.push(farbe(g.translate(-5, 0.66, -1.9), '#c2a878', 'erde')); }
  l.push(bx(-1.2, 0, 0.4, 5, 0.09, 3.4, '#8a6a4a', 'erde')); for (let i = 0; i < 4; i++) for (let j = 0; j < 3 - Math.floor(i / 2); j++) l.push(rolle(5.1, 0.24 + Math.floor(i / 2) * 0.4, -3 + j * 0.48 + Math.floor(i / 2) * 0.24, 0.22, 2.6, '#9b958a'));
  for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) l.push(bx(4.4 + i * 0.52, 0.14 + k * 0.22, 1.7 + j * 0.27, 0.5, 0.2, 0.25, '#a9a59c', 'beton')); l.push(bx(4.92, 0, 2.1, 1.7, 0.14, 1.15, '#a5743f', 'bretterhell'));
  // Unterwagen vom Bagger
  for (const z of [-0.85, 0.85]) { l.push(profil([[-1.35, 0.32], [-1.1, 0.05], [1.1, 0.05], [1.35, 0.32], [1.1, 0.62], [-1.1, 0.62]], 0.42, '#1d1e21', 0, 0.04).rotateY(-PI / 2).translate(0.6, 0, -1.8 + z)); for (let i = 0; i < 4; i++) l.push(rolle(0.6 - 0.9 + i * 0.6, 0.33, -1.8 + z, 0.2, 0.46, '#55585d', 'z')); } l.push(bx(0.6, 0.45, -1.8, 1.3, 0.3, 1.4, '#3a3d42'));
  // Oberwagen, dreht sich
  const o = [bx(-0.35, 0.8, 0, 2.3, 0.95, 1.85, Y), bx(-1.45, 0.75, 0, 0.35, 1.05, 1.9, '#2b2d31'), bx(0.55, 0.8, 0.5, 1.15, 0.4, 0.8, Y), bx(0.45, 1.2, 0.5, 1.05, 1.3, 0.82, '#16212a'), bx(0.45, 2.48, 0.5, 1.12, 0.07, 0.9, Y), cy(-0.9, 1.75, -0.5, 0.05, 0.5, '#4a4d52')]; for (const x of [-0.07, 0.97]) for (const z of [0.09, 0.91]) o.push(bx(x, 1.2, z, 0.07, 1.3, 0.07, Y));
  return { l, o };
}
let S0 = null; const stoff = () => (S0 ||= fotoStoff(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.05, side: T.DoubleSide }), 'stadt', null, { m: 1.6, r: 1.1 }));

// ------------------------------------------------------------ Hunde
const hundDaten = new Map();
const hundLaden = (n) => { if (!hundDaten.has(n)) hundDaten.set(n, import(`../../assets/models/leute/${n}.js`).then(async (m) => {
  const b = Uint8Array.from(atob(m.b), (c) => c.charCodeAt(0)).buffer, h = new DataView(b).getUint32(0, true), K = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, h))); let o = 4 + h; const nimm = (A, k) => { const a = new A(b, o, k); o += a.byteLength + (4 - a.byteLength % 4) % 4; return a; };
  const v = K.v, p = nimm(Int16Array, v * 3), no = nimm(Int8Array, v * 3), u = nimm(Uint16Array, v * 2), si = nimm(Uint8Array, v * 4), sw = nimm(Uint8Array, v * 4), ix = nimm(Uint16Array, K.i), g = new T.BufferGeometry();
  for (let k = 0; k < v; k++) if (!no[k * 3] && !no[k * 3 + 1] && !no[k * 3 + 2]) no[k * 3 + 1] = 127;
  g.setAttribute('position', new T.BufferAttribute(Float32Array.from(p, (q) => q / 1e4), 3)); g.setAttribute('normal', new T.BufferAttribute(no, 3, true)); g.setAttribute('uv', new T.BufferAttribute(u, 2, true)); g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4, true)); g.setIndex(new T.BufferAttribute(ix, 1)); g.boundingSphere = new T.Sphere(new T.Vector3(0, 0.4, 0), 1.1); g.boundingBox = new T.Box3(new T.Vector3(-0.5, 0, -1), new T.Vector3(0.5, 1, 1));
  const t = await new T.TextureLoader().loadAsync(m.a); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return { g, K, m: new T.MeshStandardMaterial({ map: t, roughness: 0.82 }) };
})); return hundDaten.get(n); };
class Hund {
  constructor(d) {
    this.root = new T.Group(); const B = this.B = {}, l = [], inv = []; for (const [n, p, x, y, z] of d.K.b) { const b = new T.Bone(), e = p >= 0 ? d.K.b[p] : null; b.position.set(x - (e ? e[2] : 0), y - (e ? e[3] : 0), z - (e ? e[4] : 0)); (e ? l[p] : this.root).add(b); l.push(b); B[n] = b; inv.push(new T.Matrix4().makeTranslation(-x, -y, -z)); }
    const s = new T.SkinnedMesh(d.g, d.m); s.castShadow = s.receiveShadow = true; s.boundingSphere = d.g.boundingSphere; s.boundingBox = d.g.boundingBox; s.bind(new T.Skeleton(l, inv), new T.Matrix4()); this.root.add(s); this.ph = Math.random() * 6; this.t = Math.random() * 9; this.x = this.z = 1e5; this.yaw = 0; this.v = 0;
  }
  animate(dt, v) {
    const B = this.B, k = Math.min(1, v / 1.2), lauf = Math.min(1, Math.max(0, v - 2) / 2); this.t += dt; this.ph += dt * (v > 0.1 ? 6.5 + lauf * 5 : 0); const t = this.t, s = Math.sin(this.ph), c = Math.cos(this.ph), A = (0.36 + lauf * 0.24) * k;
    for (const [q, u, e] of [['L', s, c], ['R', -s, -c]]) { B[`${q} UpperArm`].rotation.x = u * A; B[`${q} Forearm`].rotation.x = -Math.max(0, -e) * A * 1.5; B[`${q} Hand`].rotation.x = Math.max(0, -e) * A * 1.4; B[`${q} Thigh`].rotation.x = -u * A; B[`${q} Calf`].rotation.x = Math.max(0, e) * A * 1.1; B[`${q} Foot`].rotation.x = -Math.max(0, e) * A * 0.9; }
    B.Pelvis.position.y += (0 - (this.dy || 0)); this.dy = Math.abs(s) * 0.012 * k; B.Pelvis.position.y += this.dy; B.Neck.rotation.x = Math.sin(this.ph * 2) * 0.03 * k; B.Head.rotation.set((1 - k) * Math.sin(t * 0.7) * 0.12, (1 - k) * Math.sin(t * 0.53) * 0.5, 0);
    const w = Math.sin(t * (v > 0.1 ? 7 : 11)) * 0.32; for (const n of ['Tail', 'Tail1', 'Tail2']) B[n].rotation.z = w * 0.4; for (const n of ['EarL', 'EarR']) B[n].rotation.x = Math.sin(this.ph * 2) * 0.12 * k;
  }
}

export class Stadtleben {
  constructor(L) {
    this.L = L; const P = this.P = L.P, C = P.city, G = this.group = new T.Group(); G.name = 'Stadtleben'; L.group.add(G); this.orte = []; this.weg = []; this.t = 0; this.low = P.game.settings.data.graphics.quality === 'low'; this.hunde = []; let n = 0;
    this.#ort('markt', 50, -30, 0, (o) => {
      const l = []; for (let i = 0; i < 4; i++) l.push(...marktstand(-5.4 + i * 3.6, i)); this.#netz(o, l); for (let i = 0; i < 4; i++) { this.#wer(o, -5.4 + i * 3.6, -1.35, 0, null, true); this.#wer(o, -5.7 + i * 3.6, 1.6 + (i % 2) * 0.35, PI, 'talk'); if (i % 2) this.#wer(o, -4.7 + i * 3.6, 1.75, PI, null); }
      o.fest = Array.from({ length: 4 }, (_, i) => [-5.4 + i * 3.6, 0.05, 1.5, 0.85]); o.icon = '🍎'; o.tun = { text: 'Obst kaufen', gut: 'Frischer Apfel', p: 2, x: 0, z: 1.8, r: 6.6, rz: 1.5 };
    });
    for (const [x, z, w] of [[-40, 24.5, PI], [-10, 468, PI / 2], [-515, 30, PI / 2]]) { const q = TRUCK[n++]; this.#ort('truck', x, z, w, (o) => {
      this.#netz(o, foodtruck(q).map((g) => g.translate(0, 0, -1.2))); const s = schild(q.n, 2.6, 0.42, '#fff6e2', q.d === '#f4e9d2' ? '#5a1a14' : q.d); s.position.set(-0.7, 2.93, -0.1); const r = schild(q.n, 3.2, 0.6, '#fff6e2', q.c === '#8fd0c8' ? '#2f7d78' : '#3a1712'); r.position.set(-0.6, 1.75, -2.275); r.rotation.y = PI; const k = schild(['HEUTE', q.gut, `${q.p} Coins`], 0.52, 0.8, '#fff1cf', '#22201d'); k.position.set(1.55, 0.5, 1.21); k.rotation.x = -0.16; o.G.add(s, r, k);
      { const f = buildFigure(person(8 + n, 'draussen')); f.root.position.set(-0.7, 0.58, -0.75); o.G.add(f.root); o.f = [{ f, pose: 'work' }]; }
      this.#wer(o, -0.7, 1.0, PI, 'talk'); this.#wer(o, 0.3, 1.5, PI + 0.3, null); this.#wer(o, -2.85, 2.2, 0.9, 'talk'); o.fest = [[0.2, -1.2, 3.1, 1.12], [1.55, 0.98, 0.32, 0.2], [-2.4, 2.1, 0.2, 0.2], [3, 2.1, 0.2, 0.2]]; o.icon = q.icon; o.tun = { text: q.essen, gut: q.gut, p: q.p, x: -0.7, z: 1.3, r: 2.1, rz: 1.8 };
    }); }
    for (const [x, z, w, art] of [[-117.5, -11, 0, 'gitarre'], [60, 440, 0, 'jongleur'], [145, 112, PI, 'gitarre']]) this.#ort('kunst', x, z, w, (o) => {
      const l = [bx(0.75, 0, -0.2, 0.42, 0.62, 0.36, '#1b1c20'), farbe(new T.CircleGeometry(0.14, 18).translate(0.75, 0.36, -0.015), '#3a3d44'), bx(-0.1, 0.02, 0.75, 0.95, 0.05, 0.36, '#5a2418'), bx(-0.1, 0.02, 0.94, 0.95, 0.12, 0.03, '#17120f'), bx(-0.1, 0.02, 0.56, 0.95, 0.12, 0.03, '#17120f')]; for (let i = 0; i < 12; i++) l.push(cy(-0.45 + (i * 37 % 70) / 100, 0.07, 0.64 + (i * 23 % 20) / 100, 0.02, 0.006, i % 3 ? '#d8b24a' : '#c9ced4', null, 10)); this.#netz(o, l);
      const f = buildFigure(person(art === 'gitarre' ? 6 + Math.round(Math.abs(x)) % 5 : 11, 'draussen')); f.root.position.set(0, 0, -0.35); o.G.add(f.root); o.f = [{ f, pose: art }]; if (art === 'gitarre') { const g = gitarre(); g.position.set(0.02, 0.1, 0.17); g.rotation.z = 1.12; f.chest.add(g); } else { o.ball = [0, 1, 2].map((i) => { const b = new T.Mesh(new T.SphereGeometry(0.05, 12, 10), new T.MeshStandardMaterial({ color: ['#e0332b', '#f2c12e', '#2f7fd0'][i], roughness: 0.45 })); o.G.add(b); return b; }); }
      for (const [a, b, w] of [[-1.5, 1.9, 2.5], [-0.4, 2.3, PI], [0.7, 2.2, -2.8], [1.7, 1.7, -2.3]]) this.#wer(o, a, b, w, a > 1 ? 'cheer' : null); o.fest = [[0, -0.35, 0.3, 0.3], [0.75, -0.2, 0.22, 0.2]]; o.icon = art === 'gitarre' ? '🎸' : '🤹'; o.kunst = art; o.tun = { text: 'Münze geben', p: 1, dank: true, x: 0, z: 1.4, r: 1.9, rz: 2 };
    });
    this.#ort('bau', -350, 120, PI / 2, (o) => {
      const { l, o: ob } = baustelle(); this.#netz(o, l); const K = o.kran = new T.Group(); K.position.set(0.6, 0, -1.8); const a = new T.Mesh(verbinde(ob), stoff()); a.castShadow = true; K.add(a); o.G.add(K);
      const Y = '#e3a51c', arm = (l) => { const g = new T.Group(), m = new T.Mesh(verbinde(l), stoff()); m.castShadow = true; g.add(m); return g; }; const A = o.arm = arm([bx(0, 0, 0, 0.28, 2.5, 0.42, Y), rolle(0, 2.5, 0, 0.2, 0.34, '#3a3d42', 'z')]), B = o.arm2 = arm([bx(0, 0, 0, 0.22, 1.7, 0.3, Y), rolle(0, 1.7, 0, 0.14, 0.3, '#3a3d42', 'z')]), S = o.loeffel = arm([bx(0, 0, 0, 0.5, 0.06, 0.7, '#4a4d52'), bx(-0.25, 0, 0, 0.06, 0.6, 0.7, '#4a4d52'), bx(0, 0, 0.34, 0.5, 0.55, 0.04, '#4a4d52'), bx(0, 0, -0.34, 0.5, 0.55, 0.04, '#4a4d52'), bx(0, 0.58, 0, 0.5, 0.05, 0.7, '#4a4d52')]);
      A.position.set(0.75, 1.15, -0.35); K.add(A); B.position.y = 2.5; A.add(B); S.position.y = 1.7; B.add(S);
      o.f = [[-2.9, 0.9, 1.2, 'schaufeln'], [3.2, 1.4, -1.2, 'work'], [-0.4, 1.6, 0.2, 'talk']].map(([x, z, w, pose], i) => { const f = buildFigure({ ...person(5 + i, 'draussen'), mensch: 'Construction_Male_03' }); f.root.position.set(x, 0, z); f.root.rotation.y = w; o.G.add(f.root); if (pose === 'schaufeln') { const s = new T.Mesh(verbinde([cy(0, 0, 0, 0.018, 1.15, '#a5743f', 'bretterhell', 8), bx(0, -0.3, 0.02, 0.24, 0.32, 0.03, '#6d737b')]), stoff()); s.position.set(0.0, -0.45, 0.62); s.rotation.x = -0.7; f.chest.add(s); } return { f, pose }; });
      o.fest = [[0, -4, 7, 0.3], [-7, 0, 0.3, 4], [7, 0, 0.3, 4], [-4.7, 4, 2.3, 0.3], [4.3, 4, 2.7, 0.3], [-5, -1.9, 1.6, 1.6], [5, -2.4, 1.4, 0.9], [4.9, 2.1, 0.9, 0.6], [0.6, -1.8, 1.4, 1.1], [-2.1, 4.5, 0.65, 0.2], [1.3, 4.5, 0.65, 0.2]]; o.icon = '🚧';
    });
    // Leute für alle Plätze: die nächsten Plätze bekommen Figuren (siehe Life #crowdTick)
    const m = this.low ? 6 : P.game.settings.data.graphics.quality === 'medium' ? 12 : 18; for (let k = L.crowd.length; k < m; k++) { const f = buildFigure(person(k * 5 + 1, 'draussen')); f.root.visible = false; L.group.add(f.root); L.crowd.push({ f, k, x: 0, z: 0, yaw: 0, spot: null }); }
    for (const o of this.orte) if (o.fest) this.weg.push(festeTeile(C, o.x, o.z, o.yaw, o.fest)); if (echtAn()) this.#hunde();
  }
  // x, z, yaw stehen fest: So ist jeder Ort auf jeder Grafikstufe und zu zweit an derselben Stelle. Die offene Seite ist +z.
  #ort(art, x, z, yaw, bau) { const o = { art, x, z, yaw, G: new T.Group() }; o.G.position.set(x, 0, z); o.G.rotation.y = yaw; this.group.add(o.G); this.orte.push(o); bau(o); o.G.visible = false; }
  #netz(o, l) { const m = new T.Mesh(verbinde(l), stoff()); m.castShadow = m.receiveShadow = true; o.G.add(m); }
  #welt(o, x, z) { const s = Math.sin(o.yaw), c = Math.cos(o.yaw); return [o.x + x * c + z * s, o.z - x * s + z * c]; }
  #wer(o, x, z, yaw, pose, stall = false) { const [X, Z] = this.#welt(o, x, z); this.L.spots.push({ x: X, z: Z, yaw: o.yaw + yaw, pose, stall }); }
  async #hunde() {
    try {
      const D = await Promise.all(HUNDE.map(hundLaden)); if (this.aus) return; const F = this.L.folk.filter((q) => q.v < 2);
      [1, 4, 7].forEach((k, i) => { const q = F[k]; if (!q) return; const h = new Hund(D[i % 2]); h.q = q; h.leine = new T.Mesh(this.lg ||= new T.CylinderGeometry(0.008, 0.008, 1, 5).translate(0, 0.5, 0), this.lm ||= new T.MeshStandardMaterial({ color: '#a3242c', roughness: 0.7 })); h.seite = i % 2 ? 0.75 : 0.6; this.group.add(h.root, h.leine); this.hunde.push(h); });
    } catch (e) { console.warn('Hunde nicht geladen', e); }
  }
  action(p) {
    const C = this.P.crew; if (C.mode !== 'foot' || p.y > 1.5) return null;
    for (const o of this.orte) { const t = o.tun; if (!t) continue; const dx = p.x - o.x, dz = p.z - o.z, s = Math.sin(o.yaw), c = Math.cos(o.yaw), x = dx * c - dz * s - t.x, z = dx * s + dz * c - t.z; if (Math.abs(x) > t.r || Math.abs(z) > t.rz) continue; const g = this.P.game, S = g.save;
      if (S.coins < t.p) return { text: 'Zu wenig Coins', go: () => {} };
      return { text: t.text, go: () => { g.wallet.add(-t.p, t.gut || 'Straßenkunst'); if (t.dank) { g.audio.coin?.(); o.dank = 2.5; this.L.say('DANKE!', 'Das ist nett von dir.'); } else this.L.eat('LECKER!', t.gut); } }; }
    for (const h of this.hunde) if (h.root.visible && Math.hypot(p.x - h.x, p.z - h.z) < 1.5) return { text: 'Hund streicheln', go: () => { h.q.stop = 3; h.froh = 3; this.L.say('WUFF!', 'Der Hund freut sich.'); } };
    return null;
  }
  update(dt, c, away) {
    this.t += dt; const t = this.t, sp = this.P.player.physics.position;
    for (const o of this.orte) {
      const d = Math.hypot(o.x - c.x, o.z - c.z), an = !away && d < (this.low ? 110 : 230); o.G.visible = an; if (!an) continue; const nah = d < 75;
      if (o.f) for (const q of o.f) { q.f.root.visible = d < 95; if (nah) q.f.animate(dt, 0, o.dank > 0 && o.kunst ? 'cheer' : q.pose); } if (o.dank > 0) o.dank -= dt;
      if (o.ball) o.ball.forEach((b, i) => { const u = (t * 0.95 + i / 3) % 1, k = Math.floor(t * 0.95 + i / 3) % 2 ? 1 : -1; b.position.set(k * (0.2 - 0.4 * u), 1.12 + 3.4 * u * (1 - u) * 0.95, 0.05); });
      if (o.kran && nah) { const u = t * 0.45, a = Math.sin(u); o.kran.rotation.y = 0.5 + a * 0.75; o.arm.rotation.z = -0.75 + Math.sin(u * 2) * 0.16; o.arm2.rotation.z = -1.65 + Math.cos(u * 2) * 0.22; o.loeffel.rotation.z = -0.9 + Math.sin(u * 2 + 1) * 0.5; }
      if (o.kunst === 'gitarre' && !this.L.inside) { const e = Math.hypot(o.x - sp.x, o.z - sp.z); if (e < 26 && !this.P.driving && (o.ton = (o.ton || 0) - dt) <= 0) { const n = o.nr = (o.nr || 0) + 1, A = [[196, 247, 294, 392], [165, 247, 330, 392], [131, 262, 330, 392], [147, 294, 370, 440]][(n >> 3) % 4]; o.ton = 0.24; this.P.game.audio.zupfen?.(A[[0, 2, 1, 3, 2, 1, 3, 2][n % 8]], (1 - e / 26) ** 1.5); } }
    }
    for (const h of this.hunde) {
      const q = h.q, an = q.f.root.visible && !!q.e && !away && Math.hypot(q.x - c.x, q.z - c.z) < 70; h.root.visible = an; h.leine.visible = an && !q.h; if (!an) { h.x = 1e5; continue; } const s = Math.sin(q.yaw), k = Math.cos(q.yaw), zx = q.x + s * 0.55 + k * h.seite * -q.side * q.dir, zz = q.z + k * 0.55 - s * h.seite * -q.side * q.dir;
      if (h.x > 9e4) { h.x = zx; h.z = zz; h.yaw = q.yaw; } let v = 0; if (!q.h) { const dx = zx - h.x, dz = zz - h.z, L = Math.hypot(dx, dz); if (L > 0.12) { v = Math.min(4.5, L * 3.2); const m = Math.min(1, v * dt / L); h.x += dx * m; h.z += dz * m; if (v > 0.35) { const w = Math.atan2(dx, dz); h.yaw += Math.atan2(Math.sin(w - h.yaw), Math.cos(w - h.yaw)) * Math.min(1, dt * 6); } } }
      h.v += (v - h.v) * Math.min(1, dt * 8); if (h.froh > 0) h.froh -= dt; h.root.position.set(h.x, h.froh > 0 ? Math.abs(Math.sin(h.froh * 7)) * 0.07 : 0, h.z); h.root.rotation.y = h.yaw; h.animate(dt * (h.froh > 0 ? 1.8 : 1), h.v);
      if (h.leine.visible) { const a = this.va ||= new T.Vector3(), b = this.vb ||= new T.Vector3(); (q.side * q.dir > 0 ? q.f.joints.armR : q.f.joints.armL).hand.getWorldPosition(a); h.B.Neck1.getWorldPosition(b); h.leine.position.copy(a); b.sub(a); const l = b.length(); if (l > 3) { h.leine.visible = false; h.leine.scale.y = 0.001; continue; } h.leine.scale.y = l; h.leine.quaternion.setFromUnitVectors(this.oben ||= new T.Vector3(0, 1, 0), b.multiplyScalar(1 / (l || 1))); }
    }
  }
  draw(x, H, k, yaw) { x.font = '9px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (const o of this.orte) { x.save(); x.translate((o.x + H) * k, (o.z + H) * k); x.rotate(-(PI + yaw)); x.fillText(o.icon, 0, 0); x.restore(); } }
  dispose() { this.aus = true; for (const w of this.weg.reverse()) w(); S0 = null; hundDaten.clear(); }
}
