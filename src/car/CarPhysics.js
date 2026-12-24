import * as THREE from 'three';
import { SURFACES } from '../config.js?v=20261224105708';

// Fahrphysik im Stil eines F1-Autos (zugänglich, aber mit echten Effekten):
// Traktion/Leistung, 8 Gänge mit Schaltpausen, Abtrieb, Bremsen mit Abtrieb, Reibungskreis, Übersteuern am Kurvenausgang.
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
    this.gearN = 1;            // eingelegter Gang (1..8)
    this.shiftT = 0;           // > 0 während eines Schaltvorgangs
    this.wheelspin = 0;        // 0..1 (für Sound/Rauch)
    this.slide = 0;            // 0..1 Heck bricht aus
  }

  // Höchsttempo je Gang (lange Gänge oben, wie im echten Getriebe)
  gearTop(g) {
    return this.stats.maxSpeed * 1.04 * (g / this.stats.gears) ** 0.72;
  }

  get forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  get right() { return new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw)); }
  get kmh() { return Math.abs(this.speed) * 3.6; }

  get gear() {
    if (this.speed < -0.5) return 'R';
    if (Math.abs(this.speed) < 0.5) return 'N';
    return this.gearN;
  }

  // Drehzahl 0..1 (für Schaltlichter und Motorsound)
  get rpm() {
    if (typeof this.gear !== 'number') return 0.15;
    const r = Math.abs(this.speed) / this.gearTop(this.gearN);
    return Math.min(1, Math.max(0.3, r) + this.wheelspin * 0.15);
  }

  #shift(dt, v) {
    if (this.shiftT > 0) this.shiftT -= dt;
    const g = this.gearN, n = this.stats.gears;
    const r = v / this.gearTop(g);
    if (r > 0.985 && g < n) { this.gearN++; this.shiftT = 0.05; }
    else if (g > 1 && v / this.gearTop(g - 1) < 0.86) { this.gearN--; this.shiftT = 0.03; }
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

    // --- Antrieb: Traktion (unten) oder Motorleistung (oben) begrenzt – wie beim echten Auto
    const top = st.maxSpeed * this.boostFactor;
    const dragC = st.drag * this.dragFactor;
    const power = top * (st.drag * top * top + st.rolling);    // so viel Leistung, dass top erreicht wird (DRS = weniger Luftwiderstand = schneller)
    const v = Math.abs(vLong);
    const df = 1 + st.aero * v * v;                             // Abtrieb (1 = kein)
    this.#shift(dt, v);
    let accel = 0, drive = 0;
    this.wheelspin = 0;
    if (controls.throttle > 0 && vLong >= -0.5) {
      const traction = st.acceleration * Math.sqrt(df) * (0.6 + 0.4 * surf.grip);
      const engine = power / Math.max(v, 3);
      drive = controls.throttle * Math.min(traction, engine) * this.accelBoost;
      if (engine > traction * 1.15) this.wheelspin = Math.min(1, controls.throttle * (engine / traction - 1.15) * 0.8) * (this.assist ? 0.3 : 1);
      if (this.shiftT > 0) drive *= 0.25;                        // Zugkraft-Unterbrechung beim Schalten
      accel += drive;
    }
    // --- Bremse: mit Abtrieb stärker (bei 300 km/h ~5 g, bei 100 km/h ~2,3 g)
    let braking = 0;
    if (controls.brake > 0) {
      // hold = Handbremse eines leeren/abgestellten Autos: nur anhalten, nie rückwärts fahren
      if (controls.hold) { if (v > 0.3) accel -= Math.sign(vLong) * st.brakeDecel * 0.6; }
      else if (vLong > 0.5) braking = controls.brake * st.brakeDecel * 0.6 * Math.sqrt(df) * (0.7 + 0.3 * surf.grip);
      else if (vLong > -st.reverseSpeed) accel -= controls.brake * st.acceleration * 0.5; // rückwärts
      accel -= braking;
    }
    if (controls.throttle > 0 && vLong < -0.5) accel += st.brakeDecel; // aus dem Rückwärtsgang bremsen
    if (this.handbrakeOK && controls.handbrake && vLong > 1) accel -= 5;      // Handbremse bremst etwas
    // Widerstände
    accel -= Math.sign(vLong) * (dragC * vLong * vLong + st.rolling + surf.drag * Math.abs(vLong) * 0.25);
    const newLong = vLong + accel * dt;
    // aus dem Stand rückwärts: Spieler mit der Bremse, Polizei beim Freifahren (alle anderen bleiben stehen)
    const back = vLong <= 0 && controls.brake > 0 && !controls.hold && (this.isPlayerCar || controls.back);
    vLong = !back && Math.sign(vLong) !== Math.sign(newLong) && controls.throttle === 0 && (controls.hold || Math.abs(vLong) < 1) ? 0 : newLong;
    this.longAccel = accel;

    // --- Drehung: Einspurmodell, begrenzt durch Haftung (Abtrieb steigt mit Tempo).
    // Reibungskreis: wer hart bremst oder beschleunigt, hat weniger Haftung für die Kurve.
    // --- Drift (nur Spieler): bei Tempo kräftig bremsen + voll einlenken -> Heck bricht aus.
    // Gas + Gegenlenken hält den Drift, Lenkung loslassen -> Auto fängt sich.
    if (this.canDrift && !this.drifting) {
      // Handbremse (nur wo erlaubt, z. B. Verfolgungsjagd): schon bei Stadt-Tempo und halb eingelenkt
      const hb = this.handbrakeOK && controls.handbrake && Math.abs(controls.steer) > 0.3 && v > 9;
      if (hb || (controls.brake > 0.5 && Math.abs(controls.steer) > 0.7 && v > (this.driftMin ?? 22) && this.surface === 'road')) {
        this.driftHold = (this.driftHold || 0) + dt;
        if (this.driftHold > (hb ? 0.08 : 0.25)) {
          this.drifting = true; this.driftT = 0; this.driftDir = Math.sign(controls.steer);
          this.yawRate += -this.driftDir * (hb ? 1.3 : 0.9);          // Heck kickt raus
        }
      } else this.driftHold = 0;
    }
    if (this.drifting) {
      this.driftT += dt;
      const beta = Math.atan2(vLat, Math.max(1, Math.abs(vLong)));
      if (!this.canDrift || v < (this.handbrakeOK ? 6 : 12) || (this.driftT > 0.5 && Math.abs(beta) < 0.07) || this.surface !== 'road' && this.surface !== 'curb') this.drifting = false;
    }
    this.driftAngle = this.drifting ? Math.atan2(vLat, Math.max(1, Math.abs(vLong))) : 0;

    const maxLatBase = st.grip * surf.grip * df;
    const longUse = Math.min(0.9, (braking + drive * 0.6) / Math.max(1, maxLatBase * 1.15));
    const maxLat = maxLatBase * Math.sqrt(1 - longUse * longUse);
    let desired = (vLong / st.wheelbase) * Math.tan(this.steer);
    const limit = maxLat / Math.max(Math.abs(vLong), 1);
    const understeer = Math.abs(desired) > limit;
    desired = THREE.MathUtils.clamp(desired, -limit, limit);
    // Übersteuern: viel Gas bei wenig Tempo und eingeschlagener Lenkung -> Heck kommt
    const steerFrac = Math.abs(this.steer) / Math.max(0.01, st.maxSteerLow);
    this.slide = THREE.MathUtils.clamp(this.wheelspin * steerFrac * 1.4, 0, 1);
    const kick = this.slide * 0.55 * Math.sign(this.steer) * Math.min(1, v / 8);
    if (this.drifting) {
      // Im Drift steuert die Lenkung die Drehung; zu quer (> 43°) -> Auto dreht sich von selbst zurück (kein Dreher)
      const beta = this.driftAngle, lim = 0.75;
      let target = -controls.steer * 1.25 * Math.min(1, v / 25);
      if (Math.abs(beta) > lim) target -= (beta - Math.sign(beta) * lim) * 6;
      this.yawRate += (target - this.yawRate) * Math.min(1, 5 * dt);
    } else this.yawRate += (-desired - kick - this.yawRate) * Math.min(1, 12 * dt); // rechts lenken = negatives yaw
    this.yaw += this.yawRate * dt;

    // --- Seitliches Rutschen abbauen
    const latFric = st.lateralFriction * surf.grip * (understeer ? 0.6 : 1) * (1 - this.slide * 0.55);
    vLat *= Math.exp(-latFric * dt);

    // neue Geschwindigkeit in der neuen Fahrtrichtung
    const f2 = this.forward, r2 = this.right;
    if (this.drifting) {
      // Drift: das Auto dreht sich, aber die Fahrtrichtung zieht nur langsam nach -> es rutscht quer
      const w = fwd.clone().multiplyScalar(vLong).addScaledVector(right, vLat / Math.exp(-latFric * dt));
      vLong = w.dot(f2);
      const latBefore = w.dot(r2);
      vLat = latBefore * Math.exp(-(1.5 + controls.throttle * 0.6) * dt);
      // was quer abgebaut wird, schiebt mit Gas zum Teil nach vorne (Drift kostet nicht zu viel Tempo)
      vLong += (Math.abs(latBefore) - Math.abs(vLat)) * (0.08 + 0.17 * controls.throttle) * Math.sign(vLong || 1);
    }
    // Steigung: bergauf bremst die Schwerkraft, bergab schiebt sie (nur Strecken mit Höhen)
    if (this.slope) vLong -= 9.81 * Math.sin(Math.atan(this.slope)) * Math.sign(Math.cos(this.yaw - (this.trackYaw ?? this.yaw)) || 1) * dt;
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
      // Höhe der Fahrbahn übernehmen (Rampen, Brücken); Steigung für den nächsten Schritt merken
      if (track.hasHeights) {
        this.position.y = track.heightAt(p.s);
        this.slope = p.sample.slope;
        this.trackYaw = Math.atan2(p.sample.tangent.x, p.sample.tangent.z);
      } else if (this.position.y) { this.position.y = 0; this.slope = 0; }
      return p;
    }
  }
}
