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
    // difficulty: Name ('easy' …) oder eigene Stärke { pace, mistakes, aggression } (Ranked)
    const d = typeof difficulty === 'object' && difficulty ? difficulty : DIFFICULTY[difficulty] || DIFFICULTY.normal;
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
      // Sichtweite wächst mit der Annäherungsgeschwindigkeit (schnell auf langsames Auto -> früher planen)
      const reach = 30 + Math.max(0, v - o.physics.speed) * 2.4;
      // Beim Spieler mehr Sicherheitsabstand (Bots sollen dir nicht hinten reinfahren)
      const isPlayer = !!o.isPlayer || o.controller?.constructor?.name === 'PlayerController';
      const width = isPlayer ? 3.3 : 2.8;
      if (ds > 0 && ds < reach && Math.abs(lat) < width && ds < blockDist) {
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
    // --- Überholplan: Ziel festhalten, bis man vorbei ist (statt nach dem Ausscheren zurückzuschwenken)
    const rel = (o) => { let d = o.proj.s - s; if (d < -tr.length / 2) d += tr.length; if (d > tr.length / 2) d -= tr.length; return d; };
    if (this.attack) {
      const d = rel(this.attack);
      this.attackT += dt;
      // vorbei (8 m vorne), zu weit zurückgefallen oder zu lange erfolglos -> Plan beenden
      if (d < -8 || d > 45 || this.attackT > 9 || car.pitTarget) { this.attack = null; this.passCooldown = d < -8 ? 0.5 : 2.5; }
    }
    this.passCooldown = (this.passCooldown || 0) - dt;
    if (!this.attack && !this.noAttack && blocked && this.passCooldown <= 0 && blocked.physics.speed < v + 2 + this.aggression * 2) {
      // Innenseite der nächsten Kurve wählen (dort wird in der Formel 1 überholt), sonst die Seite mit mehr Platz
      const ahead = tr.at(Math.round((s + 80) / tr.ds) % tr.samples.length).line;
      let side = Math.abs(ahead) > 1.5 ? -Math.sign(ahead) : (blocked.proj.offset > line ? -1 : 1);
      const off = blocked.proj.offset + side * 3.4;
      if (Math.abs(off) > tr.halfWidth - 1.4) side = -side;     // kein Platz -> andere Seite
      this.attack = blocked; this.attackSide = side; this.attackT = 0;
    }
    if (this.attack) {
      // neben das Ziel setzen (3.4 m seitlich), egal wo es fährt
      this.laneTarget = this.attack.proj.offset + this.attackSide * 3.8 - line;
      // Ziel drückt mich gegen den Rand (zu wenig Platz)? Noch hinter ihm -> Seite wechseln oder abbrechen
      const mo = tr.halfWidth - 1.4;
      const want = Math.max(-mo, Math.min(mo, this.laneTarget + line));
      if (Math.abs(want - this.attack.proj.offset) < 3 && rel(this.attack) > 2) {
        const other = this.attack.proj.offset - this.attackSide * 3.8;
        if (Math.abs(other) <= mo && this.attackT < 4) { this.attackSide = -this.attackSide; this.laneTarget = other - line; }
        else { this.attack = null; this.passCooldown = 2; this.laneTarget = 0; }
      }
    } else if (!blocked) this.laneTarget *= Math.pow(0.6, dt);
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
    // Zielpunkt seitlich begrenzen: Ideallinie dort vorne + Versatz darf nie über den Streckenrand gehen
    const mo = tr.halfWidth - 1.3;
    // Beim Überholen: feste Spur neben dem Gegner (absolut), nicht relativ zur Ideallinie – sonst zieht die Kurve ins Auto
    const lineAhead = tr.at(Math.round((s + look) / tr.ds) % tr.samples.length).line;
    const tOff = Math.max(-mo, Math.min(mo, this.attack ? line + this.lane : lineAhead + this.lane));
    const target = p.pos.clone().addScaledVector(p.side, tOff);
    const dx = target.x - ph.position.x, dz = target.z - ph.position.z;
    let ang = Math.atan2(dx, dz) - ph.yaw;
    ang = Math.atan2(Math.sin(ang), Math.cos(ang));
    let steer = Math.max(-1, Math.min(1, -ang * 3.2));

    // --- Tempo: Profil der Strecke, angepasst an Auto und Können
    const grip = (ph.stats.grip / 13) * ph.gripFactor;
    let vmax = tr.targetSpeed(s, v, grip) * this.pace * (tr.layout.aiPace || 1);   // enge Stadtkurse: etwas vorsichtiger
    if (car.speedCap) vmax = Math.min(vmax, car.speedCap);   // Virtuelles Safety Car
    if (car.blueFlag > 0) vmax *= 0.93;
    // abseits der Ideallinie ist die Kurve enger/schmutziger -> etwas früher bremsen
    vmax *= 1 - Math.min(0.1, Math.abs(this.lane) * 0.025);
    // Box: 80 km/h Tempolimit in der Boxengasse, dann sanft bis zum Stillstand im Feld
    if (pitDist < 320) vmax = Math.min(vmax, 22, Math.sqrt(2 * 5 * Math.max(0, pitDist - 0.5)));
    // Abstand halten: kein Auffahren auf den Vordermann (beim Überholen nur, solange man noch dahinter ist)
    if (blocked && !(this.attack === blocked && Math.abs(blocked.proj.offset - myOff) > 2.7)) {
      // Bremsweg-gerecht folgen: so schnell, dass man bis 9 m dahinter auf sein Tempo kommt
      // Bremsweg-gerecht: auch wenn der Vordermann plötzlich voll bremst, bleibt genug Platz
      const isP = blocked.controller?.constructor?.name === 'PlayerController';
      const gap = (isP ? 12 : 9) + v * 0.12;
      const vo = Math.max(0, blocked.physics.speed - (isP ? 4 : 1));
      vmax = Math.min(vmax, Math.sqrt(vo * vo + 2 * 11 * Math.max(0, blockDist - gap)));
      if (blockDist < gap * 0.6) vmax = Math.min(vmax, vo * 0.85);   // viel zu dicht: deutlich langsamer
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
    // ERS gezielt zum Überholen (und zum Verteidigen) einsetzen
    const boost = car.ers > 0.25 && throttle === 1 && v > 30 && v < vmax * 0.97 && (!!this.attack || !!blocked || (car.ers > 0.7 && Math.random() < 0.3));
    return { throttle, brake, steer, drs, boost };
  }
}
