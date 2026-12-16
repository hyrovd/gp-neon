import * as THREE from 'three';

// Kamera-Modi: Verfolger nah, Verfolger weit, T-Cam (über dem Fahrer). Mit C umschalten.
const MODES = [
  { name: 'Verfolger', back: 7.2, up: 2.1, look: 5, lookUp: 0.9, stiff: 9, fov: [62, 78] },
  { name: 'Weit', back: 12, up: 3.8, look: 6, lookUp: 0.6, stiff: 6, fov: [58, 72] },
  { name: 'T-Cam', back: -0.35, up: 1.25, look: 20, lookUp: 0.6, stiff: 40, fov: [70, 86], rigid: true },
  { name: 'Cockpit', back: -0.05, up: 0.99, look: 25, lookUp: 0.75, stiff: 60, fov: [72, 90], rigid: true },
];

export class ChaseCamera {
  constructor(camera, settings) {
    this.camera = camera;
    this.settings = settings;
    this.mode = settings?.data.camera.mode ?? 0;
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.shake = 0;
    this.first = true;
  }

  get modeName() { return MODES[this.mode].name; }

  next() {
    this.mode = (this.mode + 1) % MODES.length;
    this.first = true;
  }

  update(dt, car) {
    const m = MODES[this.mode];
    const cs = this.settings?.data.camera || { distance: 1, height: 1, fov: 0, smooth: 1, shake: true };
    const ph = car.physics;
    const fwd = ph.forward;
    // Kamera schaut etwas in Fahrtrichtung, nicht stur auf die Nase
    const dir = ph.velocity.lengthSq() > 25 && !m.rigid ? fwd.clone().lerp(ph.velocity.clone().normalize(), 0.35).normalize() : fwd;
    const speedFrac = Math.min(1, ph.kmh / 320);
    const back = m.rigid ? m.back : m.back * cs.distance * (1 + speedFrac * 0.12);
    const up = m.rigid ? m.up : m.up * cs.height;
    const targetPos = ph.position.clone().addScaledVector(dir, -back).setY(ph.position.y + up);
    const targetLook = ph.position.clone().addScaledVector(fwd, m.look).setY(ph.position.y + m.lookUp);
    const stiff = m.rigid ? m.stiff : m.stiff * cs.smooth;
    const k = this.first ? 1 : 1 - Math.exp(-stiff * dt);
    this.pos.lerp(targetPos, k);
    this.look.lerp(targetLook, this.first ? 1 : 1 - Math.exp(-stiff * 1.5 * dt));
    this.first = false;

    this.shake = Math.max(this.shake * Math.exp(-6 * dt), ph.surface !== 'road' ? 0.04 * speedFrac : 0, speedFrac > 0.85 ? 0.01 : 0);
    const s = cs.shake ? this.shake : 0;
    this.camera.position.copy(this.pos).add(new THREE.Vector3((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, 0));
    this.camera.lookAt(this.look);
    const fov = THREE.MathUtils.lerp(m.fov[0], m.fov[1], speedFrac ** 1.5) + cs.fov;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 3);
      this.camera.updateProjectionMatrix();
    }
  }

  bump(strength) {
    this.shake = Math.max(this.shake, Math.min(0.5, strength * 0.03));
  }
}
