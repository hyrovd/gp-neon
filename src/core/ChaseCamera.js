import * as THREE from 'three';

// Kamera-Modi: Verfolger nah, Verfolger weit, T-Cam, Cockpit, TV (Streckenrand). Mit C umschalten.
const MODES = [
  { name: 'Verfolger', back: 7.2, up: 2.1, look: 5, lookUp: 0.9, stiff: 9, fov: [62, 78] },
  { name: 'Weit', back: 12, up: 3.8, look: 6, lookUp: 0.6, stiff: 6, fov: [58, 72] },
  { name: 'T-Cam', back: -0.35, up: 1.25, look: 20, lookUp: 0.6, stiff: 40, fov: [70, 86], rigid: true },
  { name: 'Cockpit', back: -0.1, up: 0.98, look: 25, lookUp: 0.62, stiff: 60, fov: [74, 92], rigid: true, fpv: true },
  { name: 'TV', tv: true },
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
    if (MODES[this.mode].tv) { this.camera.fov = 65; this.camera.updateProjectionMatrix(); this.tvCam = null; }
    this.mode = (this.mode + 1) % MODES.length;
    this.first = true;
  }

  // TV-Kameras auf Masten neben der Strecke (wie bei einer Übertragung). Werden pro Strecke einmal gebaut.
  #tvCams(track) {
    if (this.tvTrack === track) return this.tvList;
    this.tvTrack = track;
    this.tvList = [];
    let i = 0;
    for (let s = 30; s < track.length - 60; s += 150, i++) {
      const p = track.pointAt(s);
      const side = i % 2 ? 1 : -1;
      const pos = p.pos.clone().addScaledVector(p.side, side * (track.halfWidth + 16)).setY(p.pos.y + 6 + (i % 3) * 2);
      this.tvList.push({ s, pos });
    }
    return this.tvList;
  }

  // Live-TV: die Kamera, an der das Auto gerade vorbeifährt (zoomt mit wie ein Kameramann)
  #tv(dt, car) {
    const tr = car.track, cams = this.#tvCams(tr);
    if (!cams.length) return false;
    const s = car.proj?.s ?? 0;
    // Kamera wählen, die 0–90 m vor dem Auto steht (Auto kommt auf sie zu), sonst die letzte dahinter
    let best = null, bd = Infinity;
    for (const c of cams) {
      let d = c.s - s;
      if (d < -tr.length / 2) d += tr.length;
      if (d > tr.length / 2) d -= tr.length;
      const score = d >= -40 ? d + 40 : 1e6;
      if (score < bd) { bd = score; best = c; }
    }
    if (best !== this.tvCam) { this.tvCam = best; this.first = true; }
    const target = car.physics.position.clone().setY(car.physics.position.y + 0.7);
    // Blick weich nachführen, beim Schnitt sofort
    this.look.lerp(target, this.first ? 1 : 1 - Math.exp(-14 * dt));
    this.pos.copy(best.pos);
    this.first = false;
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
    // Zoom: Auto füllt immer ähnlich viel vom Bild
    const dist = this.pos.distanceTo(target);
    const fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(9 / Math.max(1, dist))), 8, 60);
    this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 6);
    this.camera.updateProjectionMatrix();
    return true;
  }

  update(dt, car) {
    const m = MODES[this.mode];
    if (m.tv && car.track && this.#tv(dt, car)) return;
    const cs = this.settings?.data.camera || { distance: 1, height: 1, fov: 0, smooth: 1, shake: true };
    const ph = car.physics;
    const fwd = ph.forward;
    // Kamera schaut etwas in Fahrtrichtung, nicht stur auf die Nase
    const dir = ph.velocity.lengthSq() > 25 && !m.rigid ? fwd.clone().lerp(ph.velocity.clone().normalize(), 0.35).normalize() : fwd;
    const speedFrac = Math.min(1, ph.kmh / 320);
    const back = m.rigid ? m.back : m.back * cs.distance * (1 + speedFrac * 0.12);
    const up = m.rigid ? m.up : m.up * cs.height;
    const targetPos = ph.position.clone().addScaledVector(dir, -back).setY(ph.position.y + up);
    if (this.tight && !m.rigid) targetPos.addScaledVector(ph.velocity, this.tight / (m.stiff * cs.smooth));
    const targetLook = ph.position.clone().addScaledVector(fwd, m.look).setY(ph.position.y + m.lookUp);
    // Straßenautos: Augen des Fahrers links im Auto bzw. Kamera auf der Motorhaube
    const eye = m.rigid && car.eye;
    if (eye) { const s = m.fpv ? eye[0] : 0; targetPos.copy(ph.position).addScaledVector(fwd, m.fpv ? eye[2] : 1.42); targetPos.x += fwd.z * s; targetPos.z -= fwd.x * s; targetPos.y += m.fpv ? eye[1] : 1.0; targetLook.x += fwd.z * s; targetLook.z -= fwd.x * s; targetLook.y = ph.position.y + (m.fpv ? eye[1] - 1.6 : 0.4); }
    if (m.fpv) {
      // Fahrer-Kopf: wird in Kurven zur Seite und beim Bremsen nach vorne gedrückt (G-Kräfte),
      // und schaut schon in die Kurve hinein – wie bei einer echten Onboard-Kamera.
      const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
      const latG = THREE.MathUtils.clamp((ph.yawRate || 0) * ph.speed / 9.81, -5, 5);
      const lonG = THREE.MathUtils.clamp((ph.longAccel || 0) / 9.81, -5, 5);
      this.g = this.g || new THREE.Vector2();
      this.g.x += (latG - this.g.x) * Math.min(1, dt * 5);
      this.g.y += (lonG - this.g.y) * Math.min(1, dt * 5);
      targetPos.addScaledVector(side, this.g.x * 0.012).addScaledVector(fwd, -this.g.y * 0.01);
      targetPos.y -= Math.abs(this.g.y) * 0.004;
      // in die Kurve schauen – weich, damit es nicht zittert
      this.lookSteer = (this.lookSteer || 0) + ((ph.steer || 0) - (this.lookSteer || 0)) * Math.min(1, dt * 4);
      targetLook.addScaledVector(side, -this.lookSteer * 9);
      // Vibrationen: Motor bei Drehzahl, Curbs und Kies deutlich
      const t = performance.now() / 1000;
      const vib = (ph.surface === 'curb' ? 0.012 : ph.surface && ph.surface !== 'road' ? 0.02 : 0.0015 + 0.002 * speedFrac) * (cs.shake ? 1 : 0);
      targetPos.y += Math.sin(t * 71) * vib + Math.sin(t * 43) * vib * 0.6;
      this.roll = (this.roll || 0) + ((-this.g.x * 0.012) - (this.roll || 0)) * Math.min(1, dt * 6);
    }
    const stiff = m.rigid ? m.stiff : m.stiff * cs.smooth;
    const k = this.first ? 1 : 1 - Math.exp(-stiff * dt);
    if (m.fpv) {
      // Cockpit: Kamera sitzt fest im Auto (kein Nachziehen -> kein Blick ins eigene Auto, kein Ruckeln)
      this.pos.copy(targetPos);
      this.look.copy(targetLook);
    } else {
      this.pos.lerp(targetPos, k);
      this.look.lerp(targetLook, this.first ? 1 : 1 - Math.exp(-stiff * 1.5 * dt));
    }
    this.first = false;

    this.shake = Math.max(this.shake * Math.exp(-6 * dt), ph.surface !== 'road' ? 0.04 * speedFrac : 0, speedFrac > 0.85 ? 0.01 : 0);
    const s = !cs.shake ? 0 : m.fpv ? (this.shake > 0.08 ? this.shake * 0.5 : 0) : this.shake;   // Cockpit: nur bei Einschlägen wackeln
    this.camera.position.copy(this.pos).add(new THREE.Vector3((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, 0));
    // Umschauen mit dem rechten Stick (Controller): Blick um das Auto drehen, im Cockpit nur den Kopf
    const zu = this.schau || 0; this.dreh = (this.dreh || 0) + (zu - (this.dreh || 0)) * (Math.abs(zu) > 3 ? 1 : 1 - Math.exp(-7 * dt)); if (!zu && Math.abs(this.dreh) > 3) this.dreh = 0;
    if (Math.abs(this.dreh) > 0.002) {
      const s1 = Math.sin(this.dreh), c1 = Math.cos(this.dreh), um = m.rigid ? this.camera.position : ph.position, r = (v) => { const x = v.x - um.x, z = v.z - um.z; return new THREE.Vector3(um.x + x * c1 + z * s1, v.y, um.z - x * s1 + z * c1); };
      if (!m.rigid) this.camera.position.copy(r(this.camera.position)); this.camera.lookAt(r(this.look));
    } else this.camera.lookAt(this.look);
    if (m.fpv && this.roll) this.camera.rotateZ(this.roll);   // Kopf neigt sich in der Kurve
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
