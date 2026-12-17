// Computer-Fahrer: folgt der Ideallinie, bremst nach dem Tempo-Profil der Strecke,
// überholt, weicht aus und nutzt DRS/ERS. Gleiche Schnittstelle wie PlayerController.
export const DIFFICULTY = {
  easy:   { pace: 0.84, mistakes: 0.6, aggression: 0.3 },
  normal: { pace: 0.91, mistakes: 0.3, aggression: 0.5 },
  hard:   { pace: 0.96, mistakes: 0.12, aggression: 0.7 },
  pro:    { pace: 1.0,  mistakes: 0.04, aggression: 0.9 },
};

export class AIController {
  constructor(difficulty = 'normal', skill = 1) {
    const d = DIFFICULTY[difficulty] || DIFFICULTY.normal;
    this.pace = d.pace * skill;            // wie nah am Limit
    this.mistakes = d.mistakes;
    this.aggression = d.aggression;
    this.lane = 0;                         // seitliche Verschiebung zur Ideallinie (Überholen)
    this.laneTarget = 0;
    this.wobble = Math.random() * 100;
    this.mistakeTimer = 0;
    this.others = [];                      // alle Autos (für Überholen/Ausweichen)
  }

  update(car, dt) {
    const tr = car.track, ph = car.physics, s = car.proj.s;
    const v = Math.max(0, ph.speed);
    this.wobble += dt;

    // --- Verkehr: Auto vor mir auf ähnlicher Linie?
    let blocked = null, blockDist = Infinity, sideLeft = false, sideRight = false;
    const myOff = car.proj.offset;
    for (const o of this.others) {
      if (o === car) continue;
      let ds = o.proj.s - s;
      if (ds < -tr.length / 2) ds += tr.length;
      if (ds > tr.length / 2) ds -= tr.length;
      const lat = o.proj.offset - myOff;
      if (ds > 0 && ds < 30 && Math.abs(lat) < 2.4 && ds < blockDist) {
        blocked = o;
        blockDist = ds;
      }
      // Auto direkt neben mir? Dann nicht dorthin lenken
      if (Math.abs(ds) < 6 && Math.abs(lat) < 4.5) {
        if (lat > 0) sideLeft = true;
        else sideRight = true;
      }
    }
    const line = tr.at(car.proj.index).line;
    if (blocked && blocked.physics.speed < v + 2) {
      // Auf die Seite mit mehr Platz ausweichen
      if (this.laneTarget === 0) {
        const room = blocked.proj.offset > line ? -1 : 1;
        this.laneTarget = room * (3.2 + this.aggression * 1.5);
      }
    } else if (!blocked) this.laneTarget *= 0.995;
    // Nie neben die Strecke planen
    // Nicht in ein Auto daneben hineinziehen
    if (sideLeft && this.laneTarget > this.lane) this.laneTarget = this.lane;
    if (sideRight && this.laneTarget < this.lane) this.laneTarget = this.lane;
    // Blaue Flagge: zur Seite fahren und etwas Gas wegnehmen, damit der Schnellere vorbeikommt
    if (car.blueFlag > 0) this.laneTarget = car.blueSide * (tr.halfWidth - 2) - (tr.at(car.proj.index).line || 0);
    const maxOff = tr.halfWidth - 1.4;
    this.laneTarget = Math.max(-maxOff - line, Math.min(maxOff - line, this.laneTarget));
    // Boxenstopp geplant: rechtzeitig auf die Box-Seite wechseln
    let pitDist = Infinity;
    if (car.pitTarget) {
      pitDist = car.pitTarget.s - s;
      if (pitDist < -5) pitDist += tr.length;
      if (pitDist < 320) this.laneTarget = car.pitTarget.offset - line;
    }
    this.lane += (this.laneTarget - this.lane) * Math.min(1, dt * (pitDist < 320 ? 1.2 : 1.6));

    // --- Lenken: auf einen Punkt vor dem Auto zielen (Pure Pursuit)
    const look = 7 + v * 0.38;
    const p = tr.pointAt(s + look);
    const target = p.pos.clone().addScaledVector(p.side, tr.at(Math.round((s + look) / tr.ds)).line + this.lane);
    const dx = target.x - ph.position.x, dz = target.z - ph.position.z;
    let ang = Math.atan2(dx, dz) - ph.yaw;
    ang = Math.atan2(Math.sin(ang), Math.cos(ang));
    let steer = Math.max(-1, Math.min(1, -ang * 3.2));

    // --- Tempo: Profil der Strecke, angepasst an Auto und Können
    const grip = (ph.stats.grip / 13) * ph.gripFactor;
    let vmax = tr.targetSpeed(s, v, grip) * this.pace;
    if (car.speedCap) vmax = Math.min(vmax, car.speedCap);   // Virtuelles Safety Car
    if (car.blueFlag > 0) vmax *= 0.93;
    // Box: 80 km/h Tempolimit in der Boxengasse, dann sanft bis zum Stillstand im Feld
    if (pitDist < 320) vmax = Math.min(vmax, 22, Math.sqrt(2 * 5 * Math.max(0, pitDist - 0.5)));
    // Abstand halten: kein Auffahren auf den Vordermann
    if (blocked) {
      const follow = blocked.physics.speed + (blockDist - 9) * 0.6;
      if (blockDist < 22) vmax = Math.min(vmax, Math.max(0, follow));
    }
    // Verteidigen: Auto dicht hinter mir? Einmal auf die Innenseite ziehen (kein Schlangenfahren)
    if (!blocked && this.defendCooldown <= 0) {
      for (const o of this.others) {
        if (o === car) continue;
        let ds = s - o.proj.s;
        if (ds < -tr.length / 2) ds += tr.length;
        if (ds > 2 && ds < 14 && o.physics.speed > v + 1 && Math.random() < this.aggression * 0.04) {
          const curve = tr.at(Math.round((s + 60) / tr.ds) % tr.samples.length).line;   // Ideallinie in der nächsten Kurve
          this.laneTarget = -Math.sign(curve || 1) * 2.2;
          this.defendCooldown = 6;
          break;
        }
      }
    }
    this.defendCooldown = (this.defendCooldown || 0) - dt;

    // Fehler: zu spät bremsen, blockierende Räder oder weit rausgetragen werden
    if (this.mistakeTimer > 0) {
      this.mistakeTimer -= dt;
      if (this.mistakeType === 'late') { vmax *= 1.08; steer *= 0.85; }
      else if (this.mistakeType === 'lock') { vmax *= 0.8; }
      else if (this.mistakeType === 'wide') { steer *= 0.7; vmax *= 1.04; }
    } else if (Math.random() < this.mistakes * dt * 0.05) {
      this.mistakeTimer = 0.5 + Math.random() * 0.8;
      this.mistakeType = ['late', 'lock', 'wide'][Math.floor(Math.random() * 3)];
    }
    // kleines menschliches Zittern
    steer += Math.sin(this.wobble * 2.3) * 0.02;

    let throttle = 0, brake = 0;
    if (v < vmax - 1) throttle = 1;
    else if (v > vmax + 1.5) brake = Math.min(1, (v - vmax) / 6);
    else throttle = 0.5;
    if (this.mistakeTimer > 0 && this.mistakeType === 'lock' && v > 25) { brake = 1; throttle = 0; }   // Räder blockieren (Qualm)

    // --- Ins Kiesbett geraten? Zurück zur Strecke
    if (Math.abs(car.proj.offset) > tr.halfWidth + 2) throttle = Math.min(throttle, 0.6);

    // --- DRS auf Geraden, ERS beim Herausbeschleunigen
    const drs = car.drsAvailable && car.inDrsZone;
    const boost = car.ers > 0.35 && throttle === 1 && v > 30 && v < vmax * 0.95 && (blocked || Math.random() < 0.5);
    return { throttle, brake, steer, drs, boost };
  }
}
