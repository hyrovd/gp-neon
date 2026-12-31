// Steuert ein Auto mit Tastatur oder Touch. Die KI hat dieselbe Schnittstelle (update -> controls).
export class PlayerController {
  constructor(input, settings) {
    this.input = input;
    this.settings = settings;
    this.steer = 0;
  }
  update(car, dt) {
    const i = this.input;
    let steer;
    if (i.analogSteer != null) steer = i.analogSteer;
    else {
      // Digitales Lenken weich machen (fühlt sich besser an als sofort volle Lenkung)
      // Empfindlichkeit (Einstellung, 10–200 %): weniger = langsamer einlenken und weniger Ausschlag
      const sens = this.settings?.data.touch?.sensitivity ?? 1;
      const maxLock = Math.min(1, 0.25 + 0.75 * sens);
      const target = ((i.isDown('right') ? 1 : 0) - (i.isDown('left') ? 1 : 0)) * maxLock;
      const speedK = Math.pow(sens, 0.8);
      const rate = target === 0 ? 9 : Math.sign(target) !== Math.sign(this.steer) ? 11 * Math.max(0.5, speedK) : 6.5 * speedK;
      this.steer += Math.max(-rate * dt, Math.min(rate * dt, target - this.steer));
      // kleine Ausschläge feiner, volle Lenkung bleibt gleich -> präziser in schnellen Kurven
      steer = Math.sign(this.steer) * Math.abs(this.steer) ** 1.35;
    }
    // Lenkhilfe: schaut auf die Ideallinie voraus und lenkt sanft mit. Lenkt der Spieler in Kurvenrichtung,
    // wird es verstärkt; lässt er los, hält das Auto grob die Spur. Gegenlenken bleibt immer möglich.
    // Lenkhilfe an/aus (sanft)
    const assist = this.settings?.data.race.assistSteer !== false, k = 0.10;
    car.physics.assist = assist;
    car.physics.canDrift = true;    // Bremsen + voll einlenken = Drift (nur der Spieler)
    if (assist && !car.physics.drifting && car.proj && car.track.samples) {
      const tr = car.track, ph = car.physics, n = tr.samples.length;
      const ahead = Math.round((10 + Math.max(0, ph.speed) * 0.55) / tr.ds);
      const smp = tr.samples[(car.proj.index + ahead) % n];
      const tx = smp.pos.x + smp.side.x * (smp.line || 0) - ph.position.x;
      const tz = smp.pos.z + smp.side.z * (smp.line || 0) - ph.position.z;
      let err = Math.atan2(tx, tz) - ph.yaw;
      err = Math.atan2(Math.sin(err), Math.cos(err));
      const aim = Math.max(-1, Math.min(1, -err * 3.2));
      // Nur in echten Kurven (Radius unter ~200 m), auf Geraden nie
      const curvy = Math.max(Math.abs(smp.curvature || 0), Math.abs(tr.samples[car.proj.index].curvature || 0)) > 0.005;
      if (curvy && Math.abs(err) < 1.2) {                          // nur wenn das Auto grob in Fahrtrichtung zeigt
        // Nur ein kleiner Schubs: nichts gedrückt -> kaum Hilfe, in Kurvenrichtung -> etwas mehr, dagegen -> keine
        // Nur wenn du schon in die Kurve lenkst und zu wenig einlenkst: ein ganz kleines bisschen mehr. Sonst nichts.
        if (Math.abs(steer) > 0.05 && Math.sign(steer) === Math.sign(aim) && Math.abs(aim) > Math.abs(steer)) steer += (aim - steer) * k;
      }
    }
    let throttle = i.isDown('throttle') ? i.gas ?? 1 : 0;   // Controller: stufenlos
    // Motorrad: Leertaste macht dort den Wheelie statt zu bremsen
    let brake = (car.streetKind === 'bike' ? i.virtual.has('brake') || i.bindings.brake.some((c) => c !== 'Space' && i.keys.has(c)) : i.isDown('brake')) ? i.keys.has('Space') ? 1 : i.bremse ?? 1 : 0;
    return { throttle, brake, steer, drs: i.isDown('drs'), boost: i.isDown('boost'), handbrake: i.isDown('drs') };
  }
}
