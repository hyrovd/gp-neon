import * as THREE from 'three';
import { buildFigure } from './Figure.js?v=20261224113059';

// Motorrad: ersetzt die Karosserie eines Car-Objekts (Physik bleibt die vom Auto), legt sich in Kurven. Fahrer nur sichtbar, wenn jemand fährt.
export function makeBike(car, { primary = '#e01f3d' } = {}) {
  const root = new THREE.Group(), M = (c, r, m) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), paint = M(primary, 0.25, 0.4), dark = M('#17181c', 0.6, 0.3), chrome = M('#c9ced6', 0.2, 0.9), parts = {};
  const add = (g, m, x, y, z, rx = 0) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.rotation.x = rx; q.castShadow = true; root.add(q); return q; };
  for (const [n, z] of [['Wheel_FL', 0.78], ['Wheel_RL', -0.72]]) { const w = new THREE.Group(); w.add(new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.085, 10, 26).rotateY(Math.PI / 2), dark), new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 10).rotateZ(Math.PI / 2), chrome)); for (let k = 0; k < 5; k++) w.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 0.03).rotateX(k * Math.PI / 5), chrome)); w.position.set(0, 0.355, z); w.children.forEach((o) => { o.castShadow = true; }); root.add(w); parts[n] = w; }
  parts.Wheel_FR = new THREE.Object3D(); parts.Wheel_RR = new THREE.Object3D(); root.add(parts.Wheel_FR, parts.Wheel_RR);
  add(new THREE.BoxGeometry(0.26, 0.34, 0.5), dark, 0, 0.5, 0); add(new THREE.CapsuleGeometry(0.17, 0.36, 6, 14).rotateX(Math.PI / 2), paint, 0, 0.86, 0.16); add(new THREE.CapsuleGeometry(0.13, 0.3, 5, 12).rotateX(Math.PI / 2), paint, 0, 0.62, 0.42, 0.5); add(new THREE.BoxGeometry(0.24, 0.09, 0.62), dark, 0, 0.84, -0.32, 0.12); add(new THREE.BoxGeometry(0.16, 0.16, 0.34), paint, 0, 0.9, -0.68, 0.35);
  for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 8), chrome, s * 0.13, 0.66, 0.68, -0.42); add(new THREE.CylinderGeometry(0.05, 0.06, 0.6, 10), chrome, s * 0.17, 0.42, -0.55, 1.4); }
  add(new THREE.CylinderGeometry(0.025, 0.025, 0.66, 8).rotateZ(Math.PI / 2), dark, 0, 1.04, 0.5); add(new THREE.SphereGeometry(0.1, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.1, 1.8), toneMapped: false }), 0, 0.88, 0.74); add(new THREE.BoxGeometry(0.14, 0.05, 0.03), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.15, 0.1), toneMapped: false }), 0, 0.93, -0.86);
  const f = buildFigure({ shirt: '#20232b', trim: primary, pants: '#17181c', kind: 'driver' }); f.root.position.set(0, 0.12, -0.28); f.root.rotation.x = 0.32; f.animate(1, 0, 'ride'); f.root.rotation.x = 0.3; root.add(f.root);
  for (const [j, s] of [[f.joints.legL, 1], [f.joints.legR, -1]]) { j.a.rotation.x = -1.25; j.a.rotation.z = s * 0.3; j.b.rotation.x = 1.5; }
  const hel = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 14), paint); hel.position.y = 0.1; (f.head || f.root).add(hel);
  car.object.remove(car.body); car.body.traverse((o) => { if (o.isMesh) o.geometry?.dispose?.(); });
  Object.assign(car, { body: root, parts, decals: [], discs: [], noFarLod: true, roofY: 1.4, flames: null, streetKind: 'bike', rider: f.root }); car.far?.removeFromParent(); car.far = null; car.object.add(root); f.root.visible = false;
  const sync = car.syncVisual.bind(car); let lean = 0;
  car.syncVisual = (dt) => { sync(dt); const ph = car.physics; f.root.visible = !!car.isPlayer; lean += (THREE.MathUtils.clamp(ph.yawRate * ph.speed * 0.045, -0.75, 0.75) - lean) * Math.min(1, dt * 7); root.rotation.z = -lean + (car.isPlayer ? 0 : 0.2); };
  return car;
}
