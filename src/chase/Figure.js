import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Figuren (Spieler, Polizisten, Wachleute) und Hubschrauber-Modell für die Verfolgungsjagd.
// Jeder Körperteil ist EIN Mesh mit Farben in den Ecken -> eine Figur kostet nur 9 Zeichen-Aufträge.

let figMat = null;
const mat = () => (figMat ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.02 }));

function tint(g, color) {
  const q = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k);
  const c = new THREE.Color(color), n = q.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  q.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return q;
}
const part = (list) => {
  const m = new THREE.Mesh(mergeGeometries(list.map(([g, col, x = 0, y = 0, z = 0, rx = 0, rz = 0]) => {
    const q = tint(g, col);
    if (rx || rz) q.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)));
    return q.translate(x, y, z);
  })), mat());
  m.castShadow = true;
  return m;
};
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
const ball = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// look: { shirt, trim, pants, shoes, skin, hair, kind: 'driver' | 'police' | 'guard' | 'swat' }
export function buildFigure(look = {}) {
  const L = { shirt: '#c22a4a', trim: '#ffffff', pants: '#23262e', shoes: '#111318', skin: '#d9a27c', hair: '#2b1c14', kind: 'driver', ...look };
  const root = new THREE.Group(); root.name = 'Figure';
  const hip = new THREE.Group(); hip.position.y = 0.92; root.add(hip);
  const torso = [
    [cap(0.17, 0.3).scale(1.12, 1, 0.78), L.shirt, 0, 0.32, 0],
    [cap(0.16, 0.06).scale(1.05, 0.9, 0.82), L.pants, 0, 0.0, 0],
    [box(0.34, 0.05, 0.27), '#15171c', 0, 0.1, 0],
    [ball(0.1, 1.9, 0.75, 1), L.shirt, 0, 0.5, 0],
    [cap(0.06, 0.05), L.skin, 0, 0.62, 0],
  ];
  if (L.kind === 'driver') torso.push([box(0.05, 0.42, 0.29), L.trim, 0.1, 0.32, 0], [box(0.05, 0.42, 0.29), L.trim, -0.1, 0.32, 0], [box(0.12, 0.06, 0.02), L.trim, 0.0, 0.42, 0.14]);
  else torso.push([cap(0.18, 0.2).scale(1.14, 1, 0.86), L.kind === 'guard' ? '#2b2f38' : L.kind === 'swat' ? '#16191f' : '#12275c', 0, 0.33, 0], [box(0.07, 0.07, 0.02), '#e8c34a', 0.1, 0.42, 0.158], [box(0.05, 0.1, 0.06), '#0c0d10', -0.19, 0.08, 0.02], [box(0.24, 0.05, 0.012), '#dfe6f5', 0, 0.42, -0.16]);
  const body = part(torso); hip.add(body);
  // Kopf mit Gesicht
  const head = new THREE.Group(); head.position.y = 0.76; hip.add(head);
  const hl = [
    [ball(0.115, 0.92, 1.12, 1), L.skin, 0, 0.02, 0],
    [ball(0.018), '#101014', 0.042, 0.035, 0.103], [ball(0.018), '#101014', -0.042, 0.035, 0.103],
    [ball(0.02, 0.8, 1, 1), L.skin, 0, 0.0, 0.118], [ball(0.03, 0.5, 1, 0.7), L.skin, 0.108, 0.015, 0], [ball(0.03, 0.5, 1, 0.7), L.skin, -0.108, 0.015, 0],
    [box(0.05, 0.008, 0.01), '#8a4a3c', 0, -0.045, 0.106],
  ];
  if (L.kind === 'police' || L.kind === 'guard') hl.push([new THREE.CylinderGeometry(0.15, 0.122, 0.07, 18), L.kind === 'guard' ? '#22252c' : '#0c1d4a', 0, 0.125, 0], [new THREE.CylinderGeometry(0.115, 0.115, 0.012, 18, 1, false, -Math.PI / 2, Math.PI), '#0a0b0e', 0, 0.092, 0.07], [box(0.04, 0.035, 0.01), '#e8c34a', 0, 0.12, 0.138]);
  else if (L.kind === 'swat') hl.push([ball(0.145, 1, 0.95, 1.05), '#14171c', 0, 0.055, -0.01], [box(0.19, 0.07, 0.03), '#2f6d8a', 0, 0.035, 0.112]);
  else hl.push([ball(0.125, 1, 0.92, 1.03), L.hair, 0, 0.055, -0.018], [box(0.18, 0.05, 0.05), L.hair, 0, 0.105, 0.08, 0.35]);
  head.add(part(hl));
  // Arme und Beine mit Gelenken
  const limb = (x, y, up, low, end) => {
    const a = new THREE.Group(); a.position.set(x, y, 0);
    a.add(part(up)); const b = new THREE.Group(); b.position.y = low[0]; b.add(part([...low[1], ...end])); a.add(b); hip.add(a);
    return { a, b };
  };
  const arm = (s) => limb(s * 0.235, 0.5, [[cap(0.052, 0.2), L.shirt, 0, -0.13, 0], ...(L.kind === 'driver' ? [[box(0.03, 0.22, 0.1), L.trim, s * 0.04, -0.13, 0]] : [])], [-0.27, [[cap(0.044, 0.18), L.kind === 'police' ? L.skin : L.shirt, 0, -0.12, 0]]], [[ball(0.052, 0.8, 1.1, 0.9), L.kind === 'driver' || L.kind === 'swat' ? '#17191e' : L.skin, 0, -0.27, 0]]);
  const leg = (s) => limb(s * 0.095, -0.02, [[cap(0.082, 0.28), L.pants, 0, -0.2, 0]], [-0.43, [[cap(0.062, 0.28), L.pants, 0, -0.18, 0]]], [[cap(0.05, 0.14).rotateX(Math.PI / 2).scale(1, 0.8, 1), L.shoes, 0, -0.415, 0.045]]);
  const J = { armL: arm(1), armR: arm(-1), legL: leg(1), legR: leg(-1) };
  let ph = Math.random() * 6, amp = 0, lean = 0;
  // speed in m/s; pose: null | 'down' (gestolpert) | 'cuff' (Hände hoch) | 'work' (am Tresor)
  const animate = (dt, speed, pose = null) => {
    const run = Math.min(1, speed / 7);
    ph += dt * (speed > 0.2 ? 5.2 + run * 6.2 : 0);
    amp += ((speed > 0.2 ? 0.42 + run * 0.6 : 0) - amp) * Math.min(1, dt * 10);
    const s = Math.sin(ph), c = Math.cos(ph), t = performance.now() / 1000;
    J.legL.a.rotation.x = -s * amp; J.legR.a.rotation.x = s * amp;
    J.legL.b.rotation.x = Math.max(0, c) * amp * 1.5 + 0.05; J.legR.b.rotation.x = Math.max(0, -c) * amp * 1.5 + 0.05;
    const up = pose === 'cuff' ? -2.6 : pose === 'work' ? -1.25 : 0;
    const k = Math.min(1, dt * 9), set = (j, x, z, el) => { j.a.rotation.x += (x - j.a.rotation.x) * k; j.a.rotation.z += (z - j.a.rotation.z) * k; j.b.rotation.x += (el - j.b.rotation.x) * k; };
    if (up) { set(J.armL, up, 0.25, pose === 'work' ? -0.5 + Math.sin(t * 5) * 0.2 : -0.5); set(J.armR, up, -0.25, pose === 'work' ? -0.5 + Math.cos(t * 5) * 0.2 : -0.5); }
    else { J.armL.a.rotation.x = s * amp * 0.95; J.armR.a.rotation.x = -s * amp * 0.95; J.armL.a.rotation.z = 0.1 + run * 0.08; J.armR.a.rotation.z = -0.1 - run * 0.08; J.armL.b.rotation.x = J.armR.b.rotation.x = -0.15 - run * 1.25; }
    if (pose === 'ride') { set(J.armL, -1.15, 0.12, -0.35); set(J.armR, -1.15, -0.12, -0.35); }
    lean += ((pose === 'down' ? 1.45 : run * 0.16) - lean) * Math.min(1, dt * 8);
    root.rotation.x = 0; hip.rotation.x = lean;
    hip.position.y = (pose === 'down' ? 0.25 : 0.92) + (pose === 'down' ? 0 : Math.abs(c) * amp * 0.07 - amp * 0.03) + (amp < 0.05 ? Math.sin(t * 1.8) * 0.006 : 0);
    body.scale.setScalar(1);
  };
  animate(0, 0);
  return { root, hip, head, animate, joints: J };
}

// Geldtasche (hängt am Rücken)
export function buildBag() {
  return part([[cap(0.14, 0.3).rotateZ(Math.PI / 2).scale(1, 1, 0.8), '#2f3b2a', 0, 0, 0], [box(0.03, 0.29, 0.25), '#1b2218', 0.12, 0, 0], [box(0.03, 0.29, 0.25), '#1b2218', -0.12, 0, 0], [box(0.12, 0.06, 0.01), '#8fce5a', 0, 0.02, 0.115]]);
}

// ------------------------------------------------------------ Hubschrauber
export function buildHelicopter({ body = '#1a2340', stripe = '#dfe6f5', text = '', light = false } = {}) {
  const group = new THREE.Group(); group.name = 'Helicopter';
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.45 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#0c1822', roughness: 0.04, transparent: true, opacity: 0.72, clearcoat: 1 });
  const dark = '#14161b';
  // Rumpf: Querschnitte (z, Breite, Höhe, Mitte-y)
  const S = [[2.75, 0.05, 0.05, 1.05], [2.6, 0.42, 0.34, 1.08], [2.1, 0.78, 0.68, 1.2], [1.3, 0.98, 0.95, 1.38], [0.3, 1.02, 1.03, 1.46], [-0.8, 0.98, 0.98, 1.5], [-1.7, 0.72, 0.7, 1.62], [-2.5, 0.34, 0.36, 1.78], [-4.4, 0.2, 0.22, 1.9], [-6.0, 0.13, 0.15, 1.98], [-6.15, 0.02, 0.02, 1.98]];
  const N = 28, pos = [], col = [], idx = [], gp = [], gi = [], cb = new THREE.Color(body), cs = new THREE.Color(stripe);
  const pt = ([z, w, h, y], a) => { const c = Math.cos(a), s = Math.sin(a), e = 0.8; return [w * Math.sign(c) * Math.abs(c) ** e, y + h * Math.sign(s) * Math.abs(s) ** e, z]; };
  const R = []; for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < 4; k++) R.push(S[i].map((v, j) => {   // glatte Kurve durch alle Querschnitte (Hermite mit Abstand in z)
    const t = k / 4, b = S[i + 1], a0 = S[Math.max(0, i - 1)], b1 = S[Math.min(S.length - 1, i + 2)], h = b[0] - S[i][0];
    if (!j) return v + h * t;
    const m0 = i ? (b[j] - a0[j]) / (b[0] - a0[0]) * h : (b[j] - v) * 2, m1 = i < S.length - 2 ? (b1[j] - v) / (b1[0] - S[i][0]) * h : b[j] - v, q = t * t, c = q * t;
    return Math.max(0.01, (2 * c - 3 * q + 1) * v + (c - 2 * q + t) * m0 + (3 * q - 2 * c) * b[j] + (c - q) * m1);
  })); R.push(S[S.length - 1]);
  R.forEach((r) => { for (let k = 0; k <= N; k++) { const a = k / N * Math.PI * 2, p = pt(r, a); pos.push(...p); const y = (p[1] - r[3]) / (r[2] || 1), c = y > -0.62 && y < -0.2 ? cs : cb; col.push(c.r, c.g, c.b); } });
  for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < N; k++) { const a = i * (N + 1) + k, b = a + N + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const hull = new THREE.BufferGeometry(); hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hull.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); hull.setIndex(idx); hull.computeVertexNormals();
  // Kanzel: obere vordere Hülle aus Glas, etwas größer
  const G = R.filter((r) => r[0] < 2.55 && r[0] > -0.2), M = 12;
  G.forEach((r) => { for (let k = 0; k <= M; k++) { const a = (0.02 + 0.96 * k / M) * Math.PI, q = pt([r[0], r[1] * 1.012, r[2] * 1.012, r[3]], a); gp.push(...q); } });
  for (let i = 0; i < G.length - 1; i++) for (let k = 0; k < M; k++) { const a = i * (M + 1) + k, b = a + M + 1; gi.push(a, b, a + 1, a + 1, b, b + 1); }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); gg.setIndex(gi); gg.computeVertexNormals();
  const add = [];
  const P = (g, c, x, y, z, rx = 0, ry = 0, rz = 0) => { const q = tint(g, c); q.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))); add.push(q.translate(x, y, z)); };
  P(box(0.55, 0.5, 1.7), body, 0, 2.55, -0.35); P(box(0.4, 0.25, 0.5), dark, 0, 2.55, 0.62); P(new THREE.CylinderGeometry(0.09, 0.13, 0.55, 10), dark, 0, 2.95, -0.1);
  P(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 10), dark, 0.36, 2.55, -1.2, Math.PI / 2); P(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 10), dark, -0.36, 2.55, -1.2, Math.PI / 2);
  for (const s of [1, -1]) {
    P(new THREE.CylinderGeometry(0.05, 0.05, 3.6, 8), dark, s * 1.05, 0.08, 0.1, Math.PI / 2); P(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), dark, s * 1.05, 0.2, 2.02, 0.95);
    for (const z of [1.0, -0.8]) P(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 8), dark, s * 0.86, 0.36, z, 0, 0, s * 0.62);
    P(box(0.06, 0.9, 0.05), dark, s * 1.0, 1.6, 0.15);                                // Türholm
    P(box(1.0, 0.05, 0.5), body, s * 0.5, 1.98, -5.0);                                // Höhenleitwerk
  }
  P(box(0.07, 1.5, 0.6), stripe, 0, 2.55, -6.0, -0.45); P(box(0.07, 0.7, 0.45), body, 0, 1.6, -5.95, 0.4);
  const hullN = hull.toNonIndexed(), all = mergeGeometries([hullN, ...add]);
  const main = new THREE.Mesh(all, paint); main.castShadow = true; group.add(main);
  const can = new THREE.Mesh(gg, glass); can.renderOrder = 2; group.add(can);
  // Rotoren: 4 Blätter + verwischte Scheibe
  const blade = (l, w, n) => part(Array.from({ length: n }, (_, i) => { const b = box(l, 0.035, w).translate(l / 2 + 0.1, 0, 0); b.rotateY(i / n * Math.PI * 2); return [b, dark]; }));
  const rotor = new THREE.Group(); rotor.position.set(0, 3.22, -0.1); const bl = blade(5.2, 0.26, 4); rotor.add(bl);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(5.3, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#20242c', transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide })); disc.visible = false; rotor.add(disc);
  const tail = new THREE.Group(); tail.position.set(0.16, 2.75, -6.1); const tb = blade(0.8, 0.12, 4); tb.rotation.z = Math.PI / 2; tail.add(tb);
  group.add(rotor, tail);
  const blink = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.3, 0.3), toneMapped: false })); blink.position.set(0, 0.42, 0.2); group.add(blink);
  if (text) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 48; const x = c.getContext('2d'); x.font = '900 40px "Arial Black", system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = stripe; x.fillText(text, 128, 26);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.4), new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })); m.position.set(s * 0.225, 1.93, -3.55); m.rotation.y = s * Math.PI / 2; group.add(m); }
  }
  let spin = 0;
  // power 0..1: Rotor läuft an, wird schnell zur Scheibe
  const turn = (dt, power) => { spin += dt * power * 34; rotor.rotation.y = spin; tail.rotation.x = spin * 1.7; disc.visible = power > 0.55; bl.visible = power < 0.95 || (spin % 0.4) < 0.3; };
  return { group, rotor, blink, turn };
}
