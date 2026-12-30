import * as THREE from 'three';
import { ultraPersonGeometry, ultraCrowdMaterial } from './UltraCrowd.js?v=20261230114937';

// Menschen rund um die Rennstrecke: Mechaniker, Ingenieure, Gäste, Fans, Fotografen.
// Zwei Arten: "belebt" (bewegen sich in der Grafikkarte, ein Zeichen-Aufruf je Gruppe) und "fest" (sitzen oder knien, in ein Mesh gebacken).
let BASIS = null;
const basis = () => (BASIS ||= ultraPersonGeometry());
export const HAUT = ['#f3d2b8', '#eec1a0', '#e0ac85', '#d29a6e', '#c68642', '#a8693e', '#8d5524', '#6b3e20'];
export const HAAR = ['#151110', '#1f1610', '#2e1f14', '#3d2818', '#5a3b22', '#7a5532', '#a8814f', '#cfae78', '#8d8a85'];
const C = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(), P = new THREE.Vector3();
export const neuUhr = () => ({ uTime: { value: 0 }, uCar: { value: new THREE.Vector3(1e5, 0, 1e5) }, uCheer: { value: 0 }, uLift: { value: 0 } });

// liste: { x, y, z, yaw, shirt, hose, kappe, art (0 Haare, 1 lange Haare, 2 Kappe, 3 Glatze), tun (0 jubeln, 1 Arme verschränkt, 2 winken, 3 Fahne, 4 Handy), kraft 0..1, lang (Ärmel), kurz (Hose), gr }
export function belebt(liste, uniforms, r = Math.random) {
  const n = liste.length; if (!n) return null;
  const g = basis().clone(), mat = (uniforms.mat ||= ultraCrowdMaterial(uniforms)), mesh = new THREE.InstancedMesh(g, mat, n);
  const skin = new Float32Array(n * 4), hair = new Float32Array(n * 4), pants = new Float32Array(n * 4), info = new Float32Array(n * 4), cap = new Float32Array(n * 3), wahl = (a) => a[(r() * a.length) | 0];
  liste.forEach((p, i) => {
    mesh.setColorAt(i, C.set(p.shirt || '#ffffff')); C.set(p.haut || wahl(HAUT)); skin.set([C.r, C.g, C.b, p.lang ? 1 : 0], i * 4);
    C.set(p.haar || wahl(HAAR)); hair.set([C.r, C.g, C.b, 0], i * 4); C.set(p.hose || '#23262e'); pants.set([C.r, C.g, C.b, p.kurz ? 1 : 0], i * 4);
    C.set(p.kappe || p.shirt || '#1d1d1f'); cap.set([C.r, C.g, C.b], i * 3); info.set([r() * 20, p.art ?? 0, p.tun ?? 1, p.kraft ?? 0.5], i * 4);
    const h = p.gr || 0.93 + r() * 0.12; mesh.setMatrixAt(i, M.compose(P.set(p.x, p.y, p.z), Q.setFromAxisAngle(UP, p.yaw || 0), S.set(h * (0.92 + r() * 0.14), h, h)));
  });
  for (const [k, a, w] of [['aSkin', skin, 4], ['aHair', hair, 4], ['aPants', pants, 4], ['aInfo', info, 4], ['aCap', cap, 3]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, w));
  mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 2; mesh.castShadow = false;
  // in Hilfsbildern mit Ersatz-Material weglassen (dort fehlt die Bewegung)
  mesh.onBeforeRender = (a, b, c, d, mt) => { if (mt !== mat) { mesh.userData.n = mesh.count; mesh.count = 0; } };
  mesh.onAfterRender = (a, b, c, d, mt) => { if (mt !== mat) mesh.count = mesh.userData.n; };
  return mesh;
}

// Arme je Haltung: [seitlich hoch, nach vorne, Ellbogen, nach innen] für links und rechts
const ARME = { steh: [[0.1, 0, 0.2, 0], [0.1, 0, 0.2, 0]], sitz: [[0.12, -0.5, 1.0, 0.2], [0.12, -0.6, 1.0, 0.2]], knie: [[0.1, -1.0, 0.6, 0.1], [0.1, -1.15, 0.4, 0.1]], tragen: [[0.05, -1.0, 0.9, 0.1], [0.05, -1.0, 0.9, 0.1]], hoch: [[2.7, 0, 0.2, 0], [2.6, 0, 0.25, 0]], zeig: [[0.1, 0, 0.2, 0], [0.15, -1.5, 0.1, 0]], block: [[0.05, -0.55, 1.5, 0.5], [0.05, -0.7, 1.4, 0.3]] };
const v = new THREE.Vector3(), e = new THREE.Euler(), sp = new THREE.Vector3(), ep = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
// Eine Person in fester Haltung als Geometrie mit Farben in den Ecken. Füße bei y = 0, schaut nach +z.
export function fest({ pose = 'steh', shirt = '#ffffff', hose = '#23262e', haut = '#e0ac85', haar = '#2e1f14', kappe = null, helm = null, kopfhoerer = null, lang = true, bueck = 0 } = {}) {
  const B = basis(), pos = B.attributes.position, pm = B.attributes.aPM, idx = B.index.array, n = pos.count, out = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const F = (c) => new THREE.Color(c), cS = F(shirt), cH = F(hose), cSk = F(haut), cHa = F(haar), cK = F(kappe || shirt), cSch = F('#121318'), arme = ARME[pose] || ARME.steh;
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i); const m = Math.round(pm.getX(i)), t = Math.round(pm.getY(i)), ao = pm.getZ(i), y0 = v.y;
    const f = m === 1 ? cS : m === 2 || m === 9 ? cH : m === 3 ? cSch : m === 5 ? cK : m === 10 ? (lang ? cS : cSk) : m === 0 && t === 3 && y0 > 1.7 ? cHa : m === 11 ? cHa : cSk; col[i * 3] = f.r * ao; col[i * 3 + 1] = f.g * ao; col[i * 3 + 2] = f.b * ao;
    if (t === 1 || t === 2) {   // Arme
      const s = t === 1 ? 1 : -1, [a, b, c, d] = arme[t - 1]; sp.set(s * 0.2, 1.43, 0); ep.set(s * 0.205, 1.12, 0);
      if (y0 < 1.13) v.sub(ep).applyQuaternion(qa.setFromEuler(e.set(-c, 0, 0))).applyQuaternion(qb.setFromEuler(e.set(0, -d * s, 0))).add(ep);
      v.sub(sp).applyQuaternion(qa.setFromEuler(e.set(b, 0, 0))).applyQuaternion(qb.setFromEuler(e.set(0, 0, a * s))).add(sp);
    }
    const beug = (pose === 'knie' ? 0.5 : 0) + bueck; if (beug && y0 > 0.95) { v.y -= 0.92; v.applyQuaternion(qa.setFromEuler(e.set(beug, 0, 0))); v.y += 0.92; }
    if (pose === 'sitz' || pose === 'knie') {
      const bein = m === 2 || m === 9 || m === 3, li = v.x > 0;
      if (bein && y0 < 0.95) {
        if (pose === 'sitz' || li) { const k = Math.max(0, Math.min(1, (0.9 - y0) / 0.4)); if (y0 >= 0.5) { v.z += k * 0.42; v.y = 0.9 + (y0 - 0.9) * 0.12; } else { v.z += 0.42; v.y = 0.85 + (y0 - 0.5); } }   // Oberschenkel waagerecht, Schienbein hängt
        else if (y0 < 0.5) { v.z = -0.1 - (0.5 - y0) * 0.9; v.y = 0.42 + (v.x + 0.1) * 0.2; }                                                         // zweites Bein: Knie am Boden
      }
      v.y -= 0.37;
    }
    out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z;
  }
  const weg = (i) => { const m = Math.round(pm.getX(i)); return m === 6 || m === 7 || m === 8 || m === 12 || m === 11 || (m === 5 && !kappe); }, I = [];
  for (let k = 0; k < idx.length; k += 3) if (!weg(idx[k])) I.push(idx[k], idx[k + 1], idx[k + 2]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(out, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(I); g.computeVertexNormals();
  const teile = [g.toNonIndexed()]; g.dispose();
  const kopf = new THREE.Vector3(0, 1.72, 0.005); { const b = (pose === 'knie' ? 0.5 : 0) + bueck; if (b) { kopf.y -= 0.92; kopf.applyAxisAngle(new THREE.Vector3(1, 0, 0), b); kopf.y += 0.92; } if (pose === 'sitz' || pose === 'knie') kopf.y -= 0.37; }
  const dazu = (q, c, x, y, z) => { const o = q.index ? q.toNonIndexed() : q; o.deleteAttribute('uv'); o.translate(kopf.x + x, kopf.y + y, kopf.z + z); const k = F(c), a = new Float32Array(o.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) k.toArray(a, i); o.setAttribute('color', new THREE.BufferAttribute(a, 3)); teile.push(o); };
  if (helm) { dazu(new THREE.SphereGeometry(0.15, 12, 9).scale(0.95, 1.05, 1.08), helm, 0, 0.02, -0.005); dazu(new THREE.SphereGeometry(0.152, 10, 4, Math.PI * 0.18, Math.PI * 0.64, 1.25, 0.55).scale(0.95, 1.05, 1.1), '#0c0f16', 0, 0.02, 0); }
  if (kopfhoerer) { for (const s of [-1, 1]) dazu(new THREE.CylinderGeometry(0.05, 0.05, 0.045, 9).rotateZ(Math.PI / 2), kopfhoerer, s * 0.1, -0.02, 0); dazu(new THREE.TorusGeometry(0.115, 0.014, 4, 12, Math.PI), '#15171c', 0, 0, 0); }
  return teile;
}
