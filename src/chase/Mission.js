import * as THREE from 'three';
import { N, ROAD, PITCH, roadLine } from './City.js?v=20261224160943';

// Mission: nacheinander Checkpoints anfahren und jeweils 1 Sekunde im Kreis bleiben.
// Level L: 2 + L Checkpoints (max. 12). Ab Level 2 bist du schon von Anfang an gesucht.
export const HOLD = 1.0;
const RADIUS = 6;
export const checkpointsFor = (level) => Math.min(12, 2 + level);
export const startStarsFor = (level) => Math.min(6, Math.floor(level / 2));

const ringMat = (color) => new THREE.ShaderMaterial({
  uniforms: { uP: { value: 0 }, uC: { value: color }, uT: { value: 0 } },
  vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float uP, uT; uniform vec3 uC; varying vec2 vP;
    void main(){
      float a = atan(-vP.x, vP.y) / 6.28318 + 0.5;          // 0..1 im Uhrzeigersinn
      if (a > uP) discard;
      gl_FragColor = vec4(uC * (0.8 + 0.2 * sin(uT * 8.0)), 1.0);
    }`,
  transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
});

const beamMat = () => new THREE.ShaderMaterial({
  uniforms: { uC: { value: new THREE.Color(0.25, 0.9, 1.3) }, uT: { value: 0 } },
  vertexShader: 'varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform vec3 uC; uniform float uT; varying float vY;
    void main(){ float a = (1.0 - vY) * (1.0 - vY) * (0.22 + 0.06 * sin(uT * 4.0 + vY * 20.0)); gl_FragColor = vec4(uC * a, a); }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
});

export class Mission {
  constructor(p, level) {
    this.p = p;
    this.level = level;
    this.total = checkpointsFor(level);
    this.i = 0;
    this.hold = 0;
    this.done = false;
    this.group = new THREE.Group();
    this.group.name = 'Mission';
    const ring = new THREE.Mesh(new THREE.RingGeometry(RADIUS - 0.5, RADIUS, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.2, 1.6), transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }));
    ring.position.y = 0.06;
    this.progMat = ringMat(new THREE.Color(1.6, 1.4, 0.3));
    const prog = new THREE.Mesh(new THREE.RingGeometry(RADIUS - 1.6, RADIUS - 0.7, 64), this.progMat);
    prog.rotation.x = -Math.PI / 2;
    prog.position.y = 0.07;
    this.beamMatl = beamMat();
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS - 0.3, RADIUS - 0.3, 70, 32, 1, true).translate(0, 35, 0), this.beamMatl);
    // Pfeile, die sich über dem Ziel drehen
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.6, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.3, 0.3), toneMapped: false }));
    arrow.position.y = 6;
    this.arrow = arrow;
    this.group.add(ring, prog, beam, arrow);
    this.points = this.#pickPoints();
    this.#show();
  }

  // Orte: Straßen, Kurven-Straßen, Gassen, Plätze – gut verteilt, nicht zu nah hintereinander
  #pickPoints() {
    const city = this.p.city, cands = [], net = city.net;
    if (net) for (let t = 0; t < 160; t++) { const q = net.randomSpot(14), a = net.at(q.e, q.s, (Math.random() - 0.5) * 3); cands.push(new THREE.Vector3(a.x, 0, a.z)); }
    else for (let t = 0; t < 120; t++) {
      const axis = Math.random() < 0.5, line = Math.floor(Math.random() * (N + 1)), seg = Math.floor(Math.random() * N);
      const s = roadLine(seg) + ROAD / 2 + 12 + Math.random() * (PITCH - ROAD - 24);
      const lat = (Math.random() - 0.5) * 6;
      cands.push(axis ? new THREE.Vector3(roadLine(line) + lat, 0, s) : new THREE.Vector3(s, 0, roadLine(line) + lat));
    }
    for (const c of city.curves) for (const k of [16, 32, 48]) cands.push(new THREE.Vector3(c.pts[k].x, 0, c.pts[k].y), new THREE.Vector3(c.pts[k].x, 0, c.pts[k].y));
    for (const a of city.alleys || []) cands.push(new THREE.Vector3(a.x, 0, a.z));
    for (const [x, z] of city.plazas || []) cands.push(new THREE.Vector3(x + 14, 0, z));
    const ok = cands.filter((v) => city.isFree(v.x, v.z, 3.5) && (net || Math.abs(v.x) < 400 && Math.abs(v.z) < 400));
    const out = [];
    let prev = this.p.player.physics.position.clone();
    for (let k = 0; k < this.total; k++) {
      let best = null, bs = -1e9;
      for (let t = 0; t < 40; t++) {
        const v = ok[Math.floor(Math.random() * ok.length)], d = v.distanceTo(prev);
        if (out.some((o) => o.distanceTo(v) < 60)) continue;
        const s = -Math.abs(d - (170 + this.level * 12)) + Math.random() * 40;   // Wunsch-Abstand wächst mit dem Level
        if (s > bs) { bs = s; best = v; }
      }
      best ||= ok[Math.floor(Math.random() * ok.length)];
      out.push(best.clone());
      prev = best;
    }
    return out;
  }

  #show() {
    const t = this.points[this.i];
    if (t) this.group.position.set(t.x, 0, t.z);
    this.group.visible = !!t && !this.done;
  }

  get target() { return this.done ? null : this.points[this.i]; }

  update(dt) {
    if (this.done) return null;
    const P = this.p, pp = P.player.physics.position, t = this.points[this.i];
    this.time = (this.time || 0) + dt;
    this.beamMatl.uniforms.uT.value = this.time;
    this.progMat.uniforms.uT.value = this.time;
    this.arrow.rotation.y += dt * 2.5;
    this.arrow.position.y = 6 + Math.sin(this.time * 3) * 0.6;
    const inside = pp.y < 5 && Math.hypot(pp.x - t.x, pp.z - t.z) < RADIUS;
    this.hold = inside ? this.hold + dt : Math.max(0, this.hold - dt * 2);
    this.progMat.uniforms.uP.value = Math.min(1, this.hold / HOLD);
    if (this.hold >= HOLD) {
      this.hold = 0;
      this.i++;
      if (this.i >= this.total) { this.done = true; this.#show(); return 'done'; }
      this.#show();
      return 'next';
    }
    return inside ? 'inside' : null;
  }

  // Minikarte: Ziel als pulsierender Kreis
  draw(x, H, k, time) {
    const t = this.target;
    if (!t) return;
    x.strokeStyle = '#ffd23a'; x.lineWidth = 3;
    x.beginPath(); x.arc((t.x + H) * k, (t.z + H) * k, 5 + (time * 6) % 6, 0, Math.PI * 2); x.stroke();
    x.fillStyle = '#ffd23a';
    x.beginPath(); x.arc((t.x + H) * k, (t.z + H) * k, 4, 0, Math.PI * 2); x.fill();
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
  }
}
