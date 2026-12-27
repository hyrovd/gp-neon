import * as THREE from 'three';

// Autos stoßen aneinander: jedes Auto = 3 Kreise entlang seiner Länge (vorne, Mitte, hinten).
const R = 0.95;
const OFFS = [-1.9, 0, 1.9];
const tmpA = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const tmpB = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

function circles(ph, out) {
  const f = ph.forward;
  OFFS.forEach((o, i) => out[i].copy(ph.position).addScaledVector(f, o));
  return out;
}

// Stoß an der Stelle p dreht das Auto wirklich dorthin, wo es getroffen wurde (Hebel mal Kraft)
function drehen(ph, p, n, imp) {
  const t = ((p.z - ph.position.z) * n.x - (p.x - ph.position.x) * n.z) * imp, max = ph.handbrakeOK || ph.weich ? 3.6 : 0.8;
  ph.yawRate += Math.max(-max, Math.min(max, t * 0.3)); ph.stoss = Math.max(ph.stoss || 0, Math.abs(imp));
}

// Gibt für jedes Auto die stärkste Aufprall-Geschwindigkeit (m/s) zurück
export function resolveCollisions(cars) {
  const impacts = new Map();
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i].physics, b = cars[j].physics;
      if (a.position.distanceToSquared(b.position) > 36) continue;
      const ca = circles(a, tmpA), cb = circles(b, tmpB);
      let best = null, depth = 0, pa = null, pb = null;
      for (const p of ca) for (const q of cb) {
        const d = p.distanceTo(q);
        if (d < 2 * R && 2 * R - d > depth) {
          depth = 2 * R - d;
          best = q.clone().sub(p).setY(0); pa = p; pb = q;
        }
      }
      if (!best) continue;
      const n = best.lengthSq() > 1e-6 ? best.normalize() : new THREE.Vector3(1, 0, 0);
      a.position.addScaledVector(n, -depth / 2);
      b.position.addScaledVector(n, depth / 2);
      const rel = b.velocity.clone().sub(a.velocity).dot(n);
      if (rel < 0) {
        const imp = -rel * 0.6; // wenig Rückprall
        a.velocity.addScaledVector(n, -imp);
        b.velocity.addScaledVector(n, imp);
        // etwas Drehung durch den Stoß
        drehen(a, pa, n, -imp); drehen(b, pb, n, imp);
        impacts.set(cars[i], Math.max(impacts.get(cars[i]) || 0, -rel));
        impacts.set(cars[j], Math.max(impacts.get(cars[j]) || 0, -rel));
      }
    }
  }
  return impacts;
}
