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
    let throttle = i.isDown('throttle') ? 1 : 0;
    let brake = i.isDown('brake') ? 1 : 0;
    // Bremshilfe: bremst automatisch vor Kurven (Einstellung)
    if (this.settings?.data.race.assistBrake && car.track.speedProfile) {
      const vmax = car.track.targetSpeed(car.proj.s, car.physics.speed);
      if (car.physics.speed > vmax * 1.04) { throttle = 0; brake = Math.max(brake, 0.8); }
    }
    return { throttle, brake, steer, drs: i.isDown('drs'), boost: i.isDown('boost') };
  }
}
