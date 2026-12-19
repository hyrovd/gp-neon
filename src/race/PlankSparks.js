import * as THREE from 'three';

// Titan-Funken unter dem Unterboden (wie in der echten F1): bei hohem Tempo, auf Curbs und beim harten
// Anbremsen schleift die Bodenplatte über den Asphalt. Jeder Funke ist ein kurzer, glühender Strich in
// Flugrichtung (wie auf einem Kamerabild mit Bewegungsunschärfe), springt vom Boden ab und kühlt aus
// (weiß -> orange -> rot). Alle Funken zusammen = ein einziger Zeichen-Auftrag.
const VERT = `
  attribute vec3 aPos; attribute vec3 aVel; attribute float aLife;
  uniform float uLen, uWidth; uniform vec3 uCamVel;
  varying float vLife; varying vec2 vQ;
  void main(){
    vLife = aLife; vQ = position.xy;
    if (aLife <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec4 head = modelViewMatrix * vec4(aPos, 1.0);
    // Strich zeigt die Bewegung relativ zur Kamera (die fährt mit dem Auto mit) -> Funken strömen nach hinten
    vec4 tail = modelViewMatrix * vec4(aPos - (aVel - uCamVel) * uLen, 1.0);
    vec4 p = mix(head, tail, position.y);
    vec2 d = tail.xy / min(-tail.z, -0.01) - head.xy / min(-head.z, -0.01);
    d = length(d) > 1e-5 ? normalize(d) : vec2(1.0, 0.0);
    p.xy += vec2(-d.y, d.x) * position.x * uWidth * (1.0 - position.y * 0.6);
    gl_Position = projectionMatrix * p;
  }`;
const FRAG = `
  uniform float uBoost; varying float vLife; varying vec2 vQ;
  void main(){
    float a = (1.0 - abs(vQ.x)) * (1.0 - vQ.y * 0.75);
    vec3 hot = vec3(1.0, 0.96, 0.82), mid = vec3(1.0, 0.55, 0.14), cold = vec3(0.75, 0.12, 0.02);
    float t = clamp(vLife, 0.0, 1.0);
    vec3 c = t > 0.55 ? mix(mid, hot, (t - 0.55) / 0.45) : mix(cold, mid, t / 0.55);
    gl_FragColor = vec4(c * a * uBoost * (0.35 + t), 1.0);
  }`;

export class PlankSparks {
  constructor(scene, max = 700) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.age = new Float32Array(max);
    this.span = new Float32Array(max).fill(1);
    const g = new THREE.InstancedBufferGeometry();
    // Viereck: x = -1..1 (Breite), y = 0 (Kopf) .. 1 (Schweif)
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
    g.setIndex([0, 2, 1, 1, 2, 3]);
    this.aPos = new THREE.InstancedBufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aVel = new THREE.InstancedBufferAttribute(this.vel, 3).setUsage(THREE.DynamicDrawUsage);
    this.aLife = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aPos', this.aPos);
    g.setAttribute('aVel', this.aVel);
    g.setAttribute('aLife', this.aLife);
    g.instanceCount = max;
    this.uni = { uLen: { value: 0.035 }, uWidth: { value: 0.024 }, uBoost: { value: 4 }, uCamVel: { value: new THREE.Vector3() } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.uni, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.name = 'PlankSparks';
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
    this.next = 0;
    this.alive = 0;
  }

  // Nachts leuchten die Funken stärker (Bloom macht sie dann zu kleinen Lichtstreifen)
  setNight(night) { this.uni.uBoost.value = night ? 3.2 : 5; }

  // Geschwindigkeit der Kamera (= Auto, dem sie folgt)
  setCamVel(v) { if (v) this.uni.uCamVel.value.copy(v); else this.uni.uCamVel.value.set(0, 0, 0); }

  // Funken an einer Stelle unter dem Auto. v = Auto-Geschwindigkeit (die Funken fliegen erst mit, Luft bremst sie)
  emit(x, z, vx, vz, rx, rz, count, power = 1) {
    for (let k = 0; k < count; k++) {
      const i = this.next++ % this.max, j = i * 3;
      const side = (Math.random() - 0.5) * 0.7;
      this.pos[j] = x + rx * side; this.pos[j + 1] = 0.04; this.pos[j + 2] = z + rz * side;
      const keep = 0.55 + Math.random() * 0.35, spread = (Math.random() - 0.5) * 7 * power;
      this.vel[j] = vx * keep + rx * spread;
      this.vel[j + 1] = (0.6 + Math.random() * 2.8) * power;
      this.vel[j + 2] = vz * keep + rz * spread;
      this.span[i] = 0.25 + Math.random() * 0.45;
      this.life[i] = 1;
    }
    this.alive = this.max;
  }

  update(dt) {
    if (this.alive <= 0) return;
    let alive = 0;
    const drag = Math.exp(-dt * 3.2), L = this.aLife.array;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { L[i] = 0; continue; }
      this.life[i] -= dt / this.span[i];
      const j = i * 3;
      this.vel[j] *= drag; this.vel[j + 2] *= drag;
      this.vel[j + 1] -= 14 * dt;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      // springt vom Asphalt ab
      if (this.pos[j + 1] < 0.02 && this.vel[j + 1] < 0) { this.pos[j + 1] = 0.02; this.vel[j + 1] *= -0.38; this.vel[j] *= 0.82; this.vel[j + 2] *= 0.82; }
      L[i] = Math.max(0, this.life[i]);
      if (L[i] > 0) alive++;
    }
    this.alive = alive;
    this.aPos.needsUpdate = this.aVel.needsUpdate = this.aLife.needsUpdate = true;
  }

  // Pro Auto aufrufen: entscheidet, ob gerade Funken fliegen
  car(car, dt, camPos, rate = 1) {
    const ph = car.physics;
    const kmh = ph.kmh;
    if (kmh < 150 || ph.surface === 'grass' || ph.surface === 'gravel') return;
    const dx = ph.position.x - camPos.x, dz = ph.position.z - camPos.z;
    if (dx * dx + dz * dz > 160 * 160) return;
    // Grundrate: schnelle Geraden; Curbs und hartes Bremsen (Nase taucht ein) machen viel mehr
    let r = Math.max(0, (kmh - 235) / 90) * 9;
    if (ph.surface === 'curb') r += 40 + kmh / 6;
    if (ph.longAccel < -25 && kmh > 180) r += 22;
    r *= rate;
    if (r <= 0) return;
    // Zufällige Schauer statt gleichmäßigem Strom (wie Bodenwellen)
    car.sparkT = (car.sparkT || 0) - dt;
    if (car.sparkT <= 0) { car.sparkT = 0.05 + Math.random() * 0.35; car.sparkOn = Math.random() < 0.55; }
    if (!car.sparkOn && ph.surface !== 'curb') return;
    const n = r * dt + Math.random();
    const count = Math.floor(n);
    if (!count) return;
    const fx = Math.sin(ph.yaw), fz = Math.cos(ph.yaw), rx = -fz, rz = fx;
    const back = Math.random() < 0.7 ? -1.35 : 0.9;   // meist hinten an der Bodenplatte, manchmal vorne
    this.emit(ph.position.x + fx * back, ph.position.z + fz * back, ph.velocity.x, ph.velocity.z, rx, rz, Math.min(count, 12), 1);
  }

  dispose(scene) {
    scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
