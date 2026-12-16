import * as THREE from 'three';
import { SURFACES } from '../config.js';

// Arcade-Fahrphysik im Stil eines F1-Autos: viel Abtrieb, harte Bremsen, wenig Rutschen.
// Koordinaten: Auto schaut entlang +Z, wenn yaw = 0. Lenkung positiv = nach rechts.
export class CarPhysics {
  constructor(stats) {
    this.stats = stats;
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.yawRate = 0;
    this.steer = 0;            // aktueller Lenkwinkel (rad)
    this.speed = 0;            // Längsgeschwindigkeit (m/s)
    this.lateral = 0;          // Quergeschwindigkeit (m/s)
    this.longAccel = 0;        // für Nicken der Karosserie
    this.surface = 'road';
    this.wallHit = 0;          // Stärke des letzten Mauerkontakts
    this.boostFactor = 1;      // Höchsttempo-Faktor (DRS/ERS)
    this.accelBoost = 1;       // Beschleunigungs-Faktor (ERS)
    this.dragFactor = 1;       // Luftwiderstand (DRS offen = weniger)
    this.gripFactor = 1;       // Reifenabnutzung/Regen
  }

  get forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  get right() { return new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw)); }
  get kmh() { return Math.abs(this.speed) * 3.6; }

  get gear() {
    if (this.speed < -0.5) return 'R';
    if (Math.abs(this.speed) < 0.5) return 'N';
    const g = Math.ceil((Math.abs(this.speed) / this.stats.maxSpeed) ** 0.8 * this.stats.gears);
    return Math.min(this.stats.gears, Math.max(1, g));
  }

  // Drehzahl 0..1 innerhalb des aktuellen Gangs (für Schaltlichter)
  get rpm() {
    const g = this.gear;
    if (typeof g !== 'number') return 0.15;
    const f = (Math.abs(this.speed) / this.stats.maxSpeed) ** 0.8 * this.stats.gears;
    return Math.min(1, 0.35 + 0.65 * (f - (g - 1)));
  }

  reset(position, yaw) {
    this.position.copy(position);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.yawRate = this.steer = this.speed = this.lateral = 0;
  }

  step(dt, controls, track, proj) {
    const st = this.stats;
    const surf0 = SURFACES[this.surface];
    // Fahrwerk-Tuning (stats.surface > 1) mildert Rasen/Kies/Curbs ab
    const sb = st.surface || 1, rough = this.surface !== 'road';
    const surf = {
      grip: (rough ? Math.min(1, surf0.grip * sb) : surf0.grip) * this.gripFactor,
      drag: rough ? surf0.drag / sb : surf0.drag,
    };
    const fwd = this.forward, right = this.right;
    let vLong = this.velocity.dot(fwd);
    let vLat = this.velocity.dot(right);

    // --- Lenkung: bei hohem Tempo weniger Lenkwinkel
    const speedFrac = Math.min(1, Math.abs(vLong) / st.maxSpeed);
    const maxSteer = THREE.MathUtils.lerp(st.maxSteerLow, st.maxSteerHigh, speedFrac ** 0.7);
    this.steer += (controls.steer * maxSteer - this.steer) * Math.min(1, st.steerSpeed * dt);

    // --- Antrieb und Bremse
    const top = st.maxSpeed * this.boostFactor;
    let accel = 0;
    if (controls.throttle > 0 && vLong >= -0.5) {
      accel += controls.throttle * st.acceleration * this.accelBoost * Math.max(0, 1 - (vLong / top) ** 2) * (0.75 + 0.25 * surf.grip);
    }
    if (controls.brake > 0) {
      if (vLong > 0.5) accel -= controls.brake * st.brakeDecel * (0.7 + 0.3 * surf.grip);
      else if (vLong > -st.reverseSpeed) accel -= controls.brake * st.acceleration * 0.5; // rückwärts
    }
    if (controls.throttle > 0 && vLong < -0.5) accel += st.brakeDecel; // aus dem Rückwärtsgang bremsen
    // Widerstände
    accel -= Math.sign(vLong) * (st.drag * this.dragFactor * vLong * vLong + st.rolling + surf.drag * Math.abs(vLong) * 0.25);
    const newLong = vLong + accel * dt;
    vLong = Math.sign(vLong) !== Math.sign(newLong) && controls.throttle === 0 && Math.abs(vLong) < 1 ? 0 : newLong;
    this.longAccel = accel;

    // --- Drehung: Einspurmodell, begrenzt durch Haftung (Abtrieb steigt mit Tempo)
    const maxLat = st.grip * surf.grip * (1 + st.aero * vLong * vLong);
    let desired = (vLong / st.wheelbase) * Math.tan(this.steer);
    const limit = maxLat / Math.max(Math.abs(vLong), 1);
    const understeer = Math.abs(desired) > limit;
    desired = THREE.MathUtils.clamp(desired, -limit, limit);
    this.yawRate += (-desired - this.yawRate) * Math.min(1, 12 * dt); // rechts lenken = negatives yaw
    this.yaw += this.yawRate * dt;

    // --- Seitliches Rutschen abbauen
    const latFric = st.lateralFriction * surf.grip * (understeer ? 0.6 : 1);
    vLat *= Math.exp(-latFric * dt);

    // neue Geschwindigkeit in der neuen Fahrtrichtung
    const f2 = this.forward, r2 = this.right;
    this.velocity.copy(f2).multiplyScalar(vLong).addScaledVector(r2, vLat);
    this.position.addScaledVector(this.velocity, dt);
    this.speed = vLong;
    this.lateral = vLat;

    // --- Leitplanken
    this.wallHit = 0;
    if (proj) {
      const p = track.project(this.position, proj.index);
      const wall = track.wallFor(p) - 1.0; // halbe Autobreite
      if (Math.abs(p.offset) > wall) {
        const n = p.sample.side.clone().multiplyScalar(Math.sign(p.offset));
        this.position.addScaledVector(n, -(Math.abs(p.offset) - wall));
        const into = this.velocity.dot(n);
        if (into > 0) {
          this.velocity.addScaledVector(n, -into * 1.3);
          this.velocity.multiplyScalar(Math.max(0.55, 1 - into * 0.025));
          this.wallHit = into;
          // Auto richtet sich an der Mauer aus
          const tangentYaw = Math.atan2(p.sample.tangent.x, p.sample.tangent.z);
          const dir = Math.cos(this.yaw - tangentYaw) >= 0 ? tangentYaw : tangentYaw + Math.PI;
          this.yaw += Math.atan2(Math.sin(dir - this.yaw), Math.cos(dir - this.yaw)) * 0.15;
        }
        this.speed = this.velocity.dot(this.forward);
      }
      return p;
    }
  }
}
