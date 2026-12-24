import * as THREE from 'three';
import { buildFigure } from './Figure.js?v=20261224132232';
import { Tricks } from './Tricks.js?v=20261224132232';
import { writeSave } from '../utils/storage.js?v=20261224132232';

// Motorrad: ersetzt die Karosserie eines Car-Objekts (Physik bleibt die vom Auto), legt sich in Kurven. Fahrer nur sichtbar, wenn jemand fährt.
// Leertaste = Wheelie, in der Luft S = Backflip, W = Frontflip, A/D = 360. P = Verfolgungsjagd (für Meldungen und Coins)
export function makeBike(car, { primary = '#e01f3d', P = null } = {}) {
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
  const tr = new Tricks(0.7, 0.6), C = new THREE.Vector3(), W = { a: 0, dist: 0, t: 0, x0: 0, air: false }; let rx = 0; root.rotation.order = 'YXZ'; car.wheel = W; car.tricks = tr;
  const stunt = (dt) => {
    const i = P.game.input, ph = car.physics, u = car.hop, up = !!(u && u.air > 0), hold = i.keys.has('Space') || i.virtual.has('jump'), code = (a) => (i.bindings[a] || []).some((c) => c !== 'Space' && i.keys.has(c)) || i.virtual.has(a), an = i.analogSteer || 0;
    const f = (code('throttle') ? 1 : 0) - (code('brake') ? 1 : 0), s = Math.max(-1, Math.min(1, (code('left') ? 1 : 0) - (code('right') ? 1 : 0) - an * 1.4));
    // Salto: S schlägt Gas, damit man das Gas nicht loslassen muss
    const fl = code('brake') ? -1 : f;
    if (up && !W.air) tr.start(fl, s, hold);
    if (up) tr.tick(dt, fl, s, (u.v + Math.sqrt(Math.max(0, u.v * u.v + 28 * u.y))) / 14);
    else if (W.air) {
      const r = tr.land();
      if (r.crash) { ph.velocity.multiplyScalar(0.35); P.game.audio.crash(0.35); P.banner('AUTSCH!', 'Mitten in der Drehung gelandet', 1.5); W.shake = 0.6; }
      else if (r.pts) { P.game.audio.fanfare?.(); P.earn(Math.min(12, Math.round(r.pts / 80)), r.name); P.banner(r.name + '!', 'Mit dem Motorrad!', 1.8); }
    }
    W.air = up; W.shake = Math.max(0, (W.shake || 0) - dt);
    // Wheelie: ab etwa 15 km/h, Leertaste halten
    const want = hold && !up && ph.speed > 4 && !(W.shake > 0) ? 0.74 + Math.sin((W.t += dt) * 3.1) * 0.07 : 0; W.a += (want - W.a) * Math.min(1, dt * (want ? 4.2 : 6.5));
    if (W.a > 0.35 && !up) { W.dist += ph.speed * dt; }
    else if (W.dist && W.a < 0.2) {
      const m = Math.round(W.dist), sv = P.game.save, rec = m > (sv.wheelie || 0); W.dist = 0; W.t = 0;
      if (m >= 25) { if (rec) { sv.wheelie = m; writeSave(sv); } P.earn(Math.min(10, Math.round(m / 25)), 'Wheelie'); P.banner(`WHEELIE! ${m} m`, rec ? 'Neuer Rekord!' : `Rekord ${sv.wheelie} m`, 1.6); }
    }
  };
  car.syncVisual = (dt) => {
    root.rotation.x = rx; root.rotation.y = 0; sync(dt); rx = root.rotation.x; const own = P && car.isPlayer && !P.over && P.crew?.mode === 'car'; if (own && dt) stunt(dt); else if (!own) { W.a = 0; W.dist = 0; if (W.air) { W.air = false; tr.reset(); } }
    const N = !own && car.remote && car.netStunt; if (N) W.a = N[0]; const y = root.position.y, air = N ? Math.abs(N[1]) + Math.abs(N[2]) > 0.03 : tr.busy, fl = N ? N[1] : tr.flip; root.rotation.x = rx - W.a + fl; root.rotation.y = N ? N[2] : tr.spin; root.position.x = root.position.z = 0;
    if (W.a > 0.001 || air) { const c = air ? C.set(0, 0.75, 0) : C.set(0, 0.02, -0.72), cy = c.y, cz = c.z; root.rotation.z = 0; c.applyEuler(root.rotation); root.position.set(-c.x, y + cy - c.y, cz - c.z); }
    const ph = car.physics; const used = car.isPlayer || car.remote; f.root.visible = !!used; lean += (THREE.MathUtils.clamp(ph.yawRate * ph.speed * 0.045, -0.75, 0.75) - lean) * Math.min(1, dt * 7); root.rotation.z = air ? 0 : (-lean * (1 - W.a * 0.7)) + (used ? 0 : 0.2);
  };
  return car;
}
