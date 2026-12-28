import { LapTracker } from './LapTracker.js?v=20261228113030';

// Ablauf eines Rennens: Startampel -> Rennen -> Ziel. Kennt Positionen, Abstände und DRS-Freigaben.
export class RaceManager {
  constructor({ track, cars, laps, onEvent, mode = 'race' }) {
    this.track = track;
    this.cars = cars;
    this.totalLaps = laps;
    this.mode = mode;                 // 'race' | 'timetrial'
    this.onEvent = onEvent || (() => {});
    this.trackers = new Map(cars.map((c) => [c, new LapTracker(track)]));
    this.finish = new Map();          // Auto -> Zielzeit
    this.state = 'countdown';
    this.time = 0;
    this.countdown = 0;
    this.lightsOutAt = 5 + 0.4 + Math.random() * 1.2;
    this.order = [...cars];
    this.fastest = { time: Infinity, car: null };
    this.lastDetect = new Map();      // für DRS-Erkennungspunkte
    this.out = [];                    // Knockout: ausgeschiedene Autos (Reihenfolge des Ausscheidens)
  }

  // Ampel aus genau zur Uhrzeit epochMs (alle Geräte gleichzeitig)
  syncTo(epochMs) {
    if (this.mode !== 'friends') return;   // sonst gälte die Uhrzeit vom letzten Freunde-Rennen
    this.wall = epochMs;
    this.lightsOutAt = 5.6;
  }

  // Knockout: Auto scheidet aus (wird aus dem Rennen genommen)
  eliminate(car) {
    const i = this.cars.indexOf(car);
    if (i < 0) return;
    this.cars.splice(i, 1);
    this.out.push({ car, lap: this.tracker(car).lap, time: this.time });
    this.order = this.order.filter((c) => c !== car);
    this.onEvent({ type: 'out', car, left: this.cars.length });
    if (car.isPlayer && this.state === 'racing') {
      this.state = 'finished';
      const t = this.tracker(car);
      this.onEvent({ type: 'finish', car, total: this.time, best: t.best, laps: t.laps, out: true });
    }
  }

  get lightsOn() {
    if (this.state !== 'countdown') return 0;
    return Math.max(0, Math.min(5, Math.floor(this.countdown)));
  }

  // Anzahl aller Starter (inklusive ausgeschiedener Autos im Knockout)
  get field() {
    return this.cars.length + this.out.length;
  }

  tracker(car) {
    return this.trackers.get(car);
  }

  positionOf(car) {
    const i = this.order.indexOf(car);
    if (i >= 0) return i + 1;
    const k = this.out.findIndex((o) => o.car === car);   // ausgeschieden: hinter allen, die noch fahren
    return k < 0 ? 0 : this.order.length + this.out.length - k;
  }

  // Fortschritt für die Reihenfolge (abgeschlossene Runden + Strecke)
  progress(car) {
    const t = this.tracker(car);
    if (this.finish.has(car)) return 1e9 - this.finish.get(car);
    return t.distance(car.proj.s);
  }

  // Zeitabstand zum Auto davor/zum Führenden (geschätzt aus Strecke und Tempo)
  gapTo(car, other) {
    const d = this.progress(other) - this.progress(car);
    if (this.finish.has(car) && this.finish.has(other)) return this.finish.get(car) - this.finish.get(other);
    return d / Math.max(20, car.physics.speed);
  }

  update(dt) {
    if (this.state === 'countdown') {
      const before = this.lightsOn;
      // Freunde-Modus: Startampel läuft nach der Uhr -> bei allen gleichzeitig aus
      this.countdown = this.wall ? this.lightsOutAt - (this.wall - Date.now()) / 1000 : this.countdown + dt;
      if (this.lightsOn !== before) this.onEvent({ type: 'light', count: this.lightsOn });
      if (this.countdown >= this.lightsOutAt) {
        this.state = 'racing';
        for (const car of this.cars) {
          car.frozen = false;
          this.tracker(car).start(0);
        }
        this.onEvent({ type: 'go' });
      }
      return;
    }
    // Freunde-Rennen: echte Uhr ab "Ampel aus" – wer spät lädt, ruckelt oder Pause drückt, bekommt keine bessere Zeit
    this.time = this.wall ? Math.max(this.time, (Date.now() - this.wall) / 1000) : this.time + dt;
    for (const car of [...this.cars]) {
      if (!this.cars.includes(car)) continue;
      const t = this.tracker(car);
      const before = t.lastS;
      t.update(car.proj.s, this.time);
      for (const ev of t.events.splice(0)) {
        if (ev.type === 'lap' && ev.time < this.fastest.time && !this.finish.has(car)) {
          this.fastest = { time: ev.time, car };
          this.onEvent({ type: 'fastest', car, time: ev.time });
        }
        this.onEvent({ ...ev, car });
        // Knockout: Wenn der Führende eine Runde beendet, fliegt der Letzte raus
        if (this.mode === 'knockout' && ev.type === 'lap' && car === this.order[0] && t.lap < this.totalLaps && this.cars.length > 1) {
          const last = this.order[this.order.length - 1];
          if (last !== car) { this.eliminate(last); if (this.state === 'finished') return; }
        }
        if (ev.type === 'lap' && t.lap >= this.totalLaps && !this.finish.has(car)) {
          this.finish.set(car, this.time);
          this.onEvent({ type: 'carFinished', car, position: this.finish.size, time: this.time });
          if (car.isPlayer && this.state === 'racing') {
            this.state = 'finished';
            this.onEvent({ type: 'finish', car, total: this.time, best: t.best, laps: t.laps });
          }
        }
      }
      if (before != null) this.#drsDetect(car, before, car.proj.s);
    }
    this.order = [...this.cars].sort((a, b) => this.progress(b) - this.progress(a));
  }

  // DRS-Freigabe: am Erkennungspunkt weniger als 1 Sekunde hinter dem Vordermann
  #drsDetect(car, from, to) {
    const solo = this.cars.length === 1 || this.mode === 'timetrial';
    for (const z of this.track.drsZones) {
      const crossed = from <= z.detect && to > z.detect && to - from < 50;
      if (!crossed) continue;
      if (solo) { car.drsAvailable = true; continue; }
      if (this.tracker(car).lap < 1) { car.drsAvailable = false; continue; } // erst ab Runde 2 wie in echt
      const pos = this.order.indexOf(car);
      const ahead = this.order[pos - 1];
      car.drsAvailable = !!ahead && this.gapTo(car, ahead) < 1.0;
      if (car.isPlayer) this.onEvent({ type: 'drs', available: car.drsAvailable });
    }
    // Nach der Zone wieder sperren
    if (!this.track.inDrsZone(to) && !this.#beforeZone(to)) car.drsAvailable = solo;
  }

  #beforeZone(s) {
    return this.track.drsZones.some((z) => {
      const d = (z.from - s + this.track.length) % this.track.length;
      return d < 90;
    });
  }

  // Endergebnis: Ziel-Autos nach Zeit, die anderen geschätzt nach Rückstand
  results() {
    const leaderTime = Math.min(...this.finish.values(), Infinity);
    return this.order.map((car, i) => {
      const fin = this.finish.get(car);
      const t = this.tracker(car);
      let time = fin != null ? fin + (car.penalty || 0) : fin;
      if (time == null) {
        const missing = this.totalLaps * this.track.length - this.progress(car);
        time = this.time + missing / Math.max(30, car.physics.speed * 0.9) + (car.penalty || 0);
      }
      return { car, position: i + 1, time, gap: time - (isFinite(leaderTime) ? leaderTime : time), best: t.best, finished: fin != null };
    }).sort((a, b) => a.time - b.time)
      // Knockout: Ausgeschiedene hinten, wer später rausflog, ist weiter vorne
      .concat(this.out.slice().reverse().map((o) => ({ car: o.car, time: Infinity, gap: Infinity, best: this.tracker(o.car).best, finished: false, out: o.lap })))
      .map((r, i) => ({ ...r, position: i + 1 }));
  }
}
