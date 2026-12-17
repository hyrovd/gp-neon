import * as THREE from 'three';

// Effekte und Extras im Rennen:
// - Reifenspuren auf dem Asphalt (beim Bremsen, Durchdrehen und Rutschen)
// - Reifenqualm (grauer Rauch)
// - Windschatten: hinter einem anderen Auto weniger Luftwiderstand
// Alles in Pools mit fester Größe, damit es auch in langen Rennen nicht langsamer wird.

const MAX_MARKS = 2400;   // Segmente (je 2 Dreiecke)
const MAX_SMOKE = 260;

export class SkidMarks {
  constructor(scene) {
    this.pos = new Float32Array(MAX_MARKS * 4 * 3);
    this.alpha = new Float32Array(MAX_MARKS * 4);
    const idx = new Uint32Array(MAX_MARKS * 6);
    for (let i = 0; i < MAX_MARKS; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6,
      vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(0.02,0.02,0.025, vA); }',
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
    this.next = 0;
    this.last = new Map();   // pro Rad: letzte Position
  }

  // key = eindeutig pro Rad, p = Position am Boden, side = Querrichtung, strength 0..1
  add(key, p, side, strength) {
    const prev = this.last.get(key);
    this.last.set(key, p.clone());
    if (!prev || strength < 0.05) { if (strength < 0.05) this.last.delete(key); return; }
    if (prev.distanceToSquared(p) < 0.25 || prev.distanceToSquared(p) > 16) return;
    const w = 0.17, i = this.next;
    this.next = (this.next + 1) % MAX_MARKS;
    const y = 0.075;
    const quad = [prev.x - side.x * w, y, prev.z - side.z * w, prev.x + side.x * w, y, prev.z + side.z * w,
      p.x - side.x * w, y, p.z - side.z * w, p.x + side.x * w, y, p.z + side.z * w];
    this.pos.set(quad, i * 12);
    const a = Math.min(0.75, 0.25 + strength * 0.6);
    this.alpha.set([a, a, a, a], i * 4);
    const ga = this.mesh.geometry.attributes;
    ga.position.needsUpdate = true;
    ga.alpha.needsUpdate = true;
  }

  dispose(scene) {
    scene.remove(this.mesh);
    this.mesh.geometry.dispose();
  }
}

export class Smoke {
  constructor(scene) {
    this.pos = new Float32Array(MAX_SMOKE * 3);
    this.vel = new Float32Array(MAX_SMOKE * 3);
    this.life = new Float32Array(MAX_SMOKE);
    this.size = new Float32Array(MAX_SMOKE);
    this.op = new Float32Array(MAX_SMOKE);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('op', new THREE.BufferAttribute(this.op, 1));
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    const grd = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,0.9)');
    grd.addColorStop(0.5, 'rgba(255,255,255,0.35)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 64, 64);
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: new THREE.CanvasTexture(c) }, uScale: { value: 400 } },
      transparent: true, depthWrite: false,
      vertexShader: `attribute float size; attribute float op; varying float vOp;
        uniform float uScale;
        void main(){ vOp = op; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying float vOp;
        void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vec3(0.82), t.a * vOp); }`,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.next = 0;
  }

  emit(p, vel, amount = 1) {
    const i = this.next;
    this.next = (this.next + 1) % MAX_SMOKE;
    this.pos.set([p.x + (Math.random() - 0.5) * 0.4, 0.35, p.z + (Math.random() - 0.5) * 0.4], i * 3);
    this.vel.set([vel.x * 0.25 + (Math.random() - 0.5), 0.6 + Math.random() * 0.8, vel.z * 0.25 + (Math.random() - 0.5)], i * 3);
    this.life[i] = 1.6 + Math.random() * 0.8;
    this.size[i] = 0.8;
    this.op[i] = 0.5 * amount;
  }

  update(dt, viewportH) {
    this.points.material.uniforms.uScale.value = viewportH * 0.9;
    for (let i = 0; i < MAX_SMOKE; i++) {
      if (this.life[i] <= 0) { this.op[i] = 0; continue; }
      this.life[i] -= dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.vel[i * 3] *= 0.96;
      this.vel[i * 3 + 2] *= 0.96;
      this.size[i] += dt * 2.6;
      this.op[i] = Math.max(0, this.op[i] - dt * 0.28);
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = a.size.needsUpdate = a.op.needsUpdate = true;
  }

  dispose(scene) {
    scene.remove(this.points);
    this.points.geometry.dispose();
  }
}

// Windschatten: Wie stark fährt ein Auto im Sog eines anderen? (0..1)
// Nah dahinter (bis ~45 m), fast in einer Linie, und schnell genug.
const tmp = new THREE.Vector3();
export function computeSlipstream(cars) {
  for (const car of cars) {
    const ph = car.physics;
    let best = 0;
    if (ph.speed > 30) {
      for (const other of cars) {
        if (other === car) continue;
        tmp.subVectors(other.physics.position, ph.position);
        const ahead = tmp.dot(ph.forward);
        if (ahead < 3 || ahead > 45) continue;
        const lateral = Math.abs(tmp.x * ph.forward.z - tmp.z * ph.forward.x);
        if (lateral > 2.6) continue;
        if (other.physics.forward.dot(ph.forward) < 0.9) continue;
        const v = (1 - (ahead - 3) / 42) * (1 - lateral / 2.6);
        best = Math.max(best, v);
      }
    }
    // weich ein- und ausblenden
    car.slipstream = (car.slipstream || 0) + (best - (car.slipstream || 0)) * 0.08;
  }
}

// Räder hinten (für Spuren und Rauch)
const side = new THREE.Vector3();
export function rearWheels(ph) {
  side.set(ph.forward.z, 0, -ph.forward.x);
  const back = ph.position.clone().addScaledVector(ph.forward, -1.75);
  return [back.clone().addScaledVector(side, 0.78), back.clone().addScaledVector(side, -0.78), side.clone()];
}
export function frontWheels(ph) {
  side.set(ph.forward.z, 0, -ph.forward.x);
  const f = ph.position.clone().addScaledVector(ph.forward, 1.85);
  return [f.clone().addScaledVector(side, 0.8), f.clone().addScaledVector(side, -0.8), side.clone()];
}
