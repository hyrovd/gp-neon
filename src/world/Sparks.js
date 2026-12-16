import * as THREE from 'three';

// Funken und Splitter bei Crashs (und später beim Aufsetzen). Ein Partikel-Pool, ein Draw-Call.
export class Sparks {
  constructor(scene, max = 400) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.col = new Float32Array(max * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    // weicher, runder Punkt statt Quadrat
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    const grd = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.35, 'rgba(255,255,255,0.8)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 64, 64);
    this.points = new THREE.Points(g, new THREE.PointsMaterial({
      size: 0.22, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.next = 0;
  }

  // color: null = Funken (orange-gelb), sonst feste Farbe (z. B. Staub)
  emit(at, dir, count = 40, strength = 1, color = null) {
    const c = new THREE.Color();
    for (let k = 0; k < count; k++) {
      const i = this.next++ % this.max;
      this.pos.set([at.x, at.y + 0.3, at.z], i * 3);
      const sp = (4 + Math.random() * 10) * strength;
      this.vel.set([dir.x * sp + (Math.random() - 0.5) * 8, 2 + Math.random() * 6, dir.z * sp + (Math.random() - 0.5) * 8], i * 3);
      this.life[i] = 0.4 + Math.random() * 0.6;
      if (color) c.set(color).multiplyScalar(0.25 + Math.random() * 0.15);
      else c.setHSL(0.08 + Math.random() * 0.06, 1, 0.55 + Math.random() * 0.3);
      this.col.set([c.r, c.g, c.b], i * 3);
    }
  }

  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const j = i * 3;
      this.vel[j + 1] -= 18 * dt;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] = Math.max(0.05, this.pos[j + 1] + this.vel[j + 1] * dt);
      this.pos[j + 2] += this.vel[j + 2] * dt;
      if (this.life[i] <= 0) this.pos[j + 1] = -100; // verstecken
      const f = Math.max(0, this.life[i]) * 1.5;
      this.col[j] *= 0.985; this.col[j + 1] *= 0.97; this.col[j + 2] *= 0.95;
      if (f <= 0) this.col.fill(0, j, j + 3);
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}
