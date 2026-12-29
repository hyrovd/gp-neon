import * as THREE from 'three';

// Einsteigen wie in echt: zur Tür gehen, Tür auf, hinsetzen, Tür zu.
// Die Tür wird per Strahl von der Seite aus der Karosserie "abgetastet" und passt deshalb an jedes Auto.
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), sm = (a, b, u) => { const k = Math.max(0, Math.min(1, (u - a) / (b - a))); return k * k * (3 - 2 * k); };
const ZH = -0.5, ZV = 0.6, NZ = 9, NY = 11;
const skinM = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.25, side: THREE.DoubleSide }), holeM = new THREE.MeshStandardMaterial({ color: '#08090c', roughness: 0.95, side: THREE.DoubleSide });

function build(car, side) {
  const o = car.object, body = car.body, vis = o.visible; o.visible = true; o.updateMatrixWorld(true);
  const inv = o.matrixWorld.clone().invert(), ray = new THREE.Raycaster(), A = new THREE.Vector3(), D = new THREE.Vector3(-side, 0, 0).transformDirection(o.matrixWorld), y0 = 0.3, y1 = (car.roofY || 1.3) - 0.1, C = new THREE.Color(), list = [], Z0 = ZH + (car.tuerZ || 0), Z1 = ZV + (car.tuerZ || 0);
  body.traverse((m) => { if (m.isMesh && m.visible && m.material.blending !== THREE.AdditiveBlending && !m.material.depthWrite === false) list.push(m); });
  const P = [], K = [];
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NZ; i++) {
    A.set(side * 3, y0 + (y1 - y0) * j / NY, Z0 + (Z1 - Z0) * i / NZ).applyMatrix4(o.matrixWorld); ray.set(A, D); ray.far = 3; const h = ray.intersectObjects(list, false)[0]; if (!h) { P.push(null); K.push(null); continue; }
    const p = h.point.clone().applyMatrix4(inv), mt = h.object.material, vc = h.object.geometry.attributes.color; if (mt.transparent && mt.opacity < 0.95) C.set('#0e151c'); else if (mt.vertexColors && vc) { C.fromBufferAttribute(vc, h.face.a); if (Math.min(C.r, C.g, C.b) > 0.999 && h.object.instanceColor) h.object.getColorAt(0, C); } else C.copy(mt.color); P.push(p); K.push([C.r, C.g, C.b]);
  }
  if (car.geklaut) {   // echte Automodelle: eine glatte Tür in Wagenfarbe, oben das Fenster. Einzelne Treffer im Innenraum werden ausgeglichen
    const w = NZ + 1, farbe = car.farbe ? [car.farbe.r, car.farbe.g, car.farbe.b] : [0.5, 0.5, 0.5]; let vor = 0.85;
    for (let j = 0; j <= NY; j++) { const R = P.slice(j * w, j * w + w), X = R.filter(Boolean).map((p) => p.x * side).sort((a, b) => a - b), m = X.length ? X[Math.floor(X.length * 0.7)] : vor, y = y0 + (y1 - y0) * j / NY; vor = m;
      const oben = y > y0 + (y1 - y0) * 0.6; for (let i = 0; i <= NZ; i++) { const k = j * w + i, z = Z0 + (Z1 - Z0) * i / NZ, q = P[k], x = q && Math.abs(q.x * side - m) < 0.07 ? q.x * side : m; P[k] = new THREE.Vector3(side * x, y, z); K[k] = oben && i > 0 && i < NZ - 1 && j < NY ? [0.004, 0.006, 0.009] : farbe; } }
  }
  o.visible = vis; const W = NZ + 1, x1 = Math.max(...P.filter((_, k) => k % W === NZ).map((p) => (p ? p.x * side : 0))) || 0.9, make = (off, hx, hz) => {
    const pos = [], col = []; for (let j = 0; j < NY; j++) for (let i = 0; i < NZ; i++) { const q = [j * W + i, j * W + i + 1, (j + 1) * W + i + 1, (j + 1) * W + i]; if (q.some((k) => !P[k] || P[k].x * side < 0.35)) continue; const c = K[q[0]]; for (const k of [q[0], q[1], q[2], q[0], q[2], q[3]]) { pos.push(P[k].x + side * off - hx, P[k].y, P[k].z - hz); col.push(...c); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
  };
  const pivot = new THREE.Group(), hole = new THREE.Mesh(make(0.007, 0, 0), holeM), hx = side * x1; pivot.position.set(hx, 0, Z1); const skin = new THREE.Mesh(make(0.014, hx, Z1), skinM()); skin.castShadow = true;
  const inner = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, Z1 - Z0 - 0.16), new THREE.MeshStandardMaterial({ color: '#23262d', roughness: 0.85 })); inner.position.set(-side * 0.07, 0.62, (Z0 - Z1) / 2); pivot.add(skin, inner); pivot.visible = hole.visible = false; body.add(pivot, hole);
  return { pivot, hole, set(a) { pivot.visible = hole.visible = a > 0.01; pivot.rotation.y = -side * a; } };
}
export function doorOf(car, side) { if (!car.streetKind || car.streetKind === 'bike' || !car.body) return null; const D = car.doors ||= {}; try { return (D[side] ||= build(car, side)); } catch { return null; } }

// Bewegung einer Figur beim Einsteigen: at(x, y, z) in Auto-Koordinaten (x+ = links)
export class Entry {
  constructor(kind, target, from, side = 0) {
    this.kind = kind; this.car = target; const ph = this.ph = target.physics, l = this.local(from); this.side = side || (l.x < 0 ? -1 : 1); this.from = l; this.yaw0 = null; this.t = 0; this.door = doorOf(target, this.side); const bike = target.streetKind === 'bike';
    this.type = kind !== 'car' ? 'air' : bike ? 'bike' : this.door ? 'door' : 'f1'; this.dur = { door: 1.15, bike: 0.6, f1: 0.95, air: 0.85 }[this.type]; void ph;
    // außen herum laufen, wenn man vor oder hinter dem Auto steht
    const w = Math.abs(l.z) > 1.4 ? 0.25 : 0; this.dur += w; this.w = w / this.dur;
  }
  local(p) { const q = this.ph.position, dx = p.x - q.x, dz = p.z - q.z, s = Math.sin(this.ph.yaw), c = Math.cos(this.ph.yaw); return { x: dx * c - dz * s, z: dx * s + dz * c }; }
  world(x, z, out) { const q = this.ph.position, s = Math.sin(this.ph.yaw), c = Math.cos(this.ph.yaw); return out.set(q.x + x * c + z * s, 0, q.z - x * s + z * c); }
  // -> true, wenn fertig. Setzt Position, Blickrichtung und Haltung der Figur
  step(dt, body) {
    // besetzt: bei offener Tür kurz stehen bleiben und den Fahrer herausziehen
    if (this.halt > 0 && (this.t / this.dur - this.w) / (1 - this.w) >= 0.41) { if (this.beimHalt) { this.beimHalt(this.side); this.beimHalt = null; } this.halt -= dt; this.zieht = true; } else { this.t += dt; this.zieht = false; }
    const u0 = Math.min(1, this.t / this.dur), u = Math.max(0, (u0 - this.w) / (1 - this.w)), s = this.side, F = this.from, y0 = this.ph.position.y; this.yaw0 ??= body.yaw;
    const [sx, sz, ix, iy, iz] = { door: [s * 1.5, -0.42 + (this.car.tuerZ || 0), s * 0.42, -0.3, -0.2 + (this.car.tuerZ || 0)], bike: [s * 0.75, 0, 0, 0.1, -0.15], f1: [s * 1.15, 0.1, 0, 0.12, 0.05], air: [s * 1.75, 0.5, s * 0.45, 0.55, 0.9] }[this.type], a = sm(0, 0.3 + this.w * 0.6, u0 < this.w ? u0 : u0), b = this.type === 'door' ? sm(0.42, 0.8, u) : sm(0.3, 0.9, u);
    let x = F.x + (sx - F.x) * a, z = F.z + (sz - F.z) * a; if (this.w && a < 1) x = F.x + (sx * 1.12 - F.x) * Math.min(1, a * 1.7); x += (ix - x) * b; z += (iz - z) * b; this.world(x, z, body.position); body.position.y = y0 + iy * b + (this.type === 'f1' || this.type === 'bike' ? Math.sin(Math.PI * b) * 0.45 : 0);
    const face = Math.atan2(-s * Math.cos(this.ph.yaw), s * Math.sin(this.ph.yaw)), want = face + wrap(this.ph.yaw - face) * sm(0.5, 0.85, u); body.yaw = this.yaw0 + wrap(want - this.yaw0) * sm(0, 0.25, u0); body.speed = a < 0.95 ? 3.2 : 0;
    this.pose = this.zieht ? (this.halt > 0.35 ? 'grab' : 'work') : a < 0.9 ? null : b < 0.05 ? 'door' : this.type === 'door' ? (b < 0.85 ? 'carIn' : 'sit') : b < 0.8 ? 'vault' : 'sit'; this.door?.set(1.15 * sm(0.14, 0.42, u) * (1 - sm(0.8, 1, u)));
    if (u0 >= 1) this.door?.set(0); return u0 >= 1;
  }
  cancel() { this.door?.set(0); }
}
