// Zählt Runden eines Autos. Eine Runde zählt nur, wenn alle Sektoren der Reihe nach durchfahren wurden
// (damit man nicht abkürzen oder rückwärts über die Linie fahren kann).
export class LapTracker {
  constructor(track, sectors = 3) {
    this.track = track;
    this.sectorMarks = Array.from({ length: sectors - 1 }, (_, i) => ((i + 1) * track.length) / sectors);
    this.nextSector = 0;
    this.lap = 0;              // abgeschlossene Runden
    this.laps = [];            // Rundenzeiten
    this.lapStart = null;      // Zeitpunkt der aktuellen Rundenstart
    this.lastS = null;
    this.events = [];          // 'lap' | 'sector' für Anzeige/Sound
  }

  start(time) {
    this.lapStart = time;
  }

  // Gesamtstrecke (für Positionen im Rennen ab Etappe 3)
  distance(s) {
    return this.lap * this.track.length + (this.nextSector === 0 && s > this.track.length * 0.5 ? s - this.track.length : s);
  }

  update(s, time) {
    const L = this.track.length;
    if (this.lastS != null && this.lapStart != null) {
      // Sektor-Markierung überquert?
      const mark = this.sectorMarks[this.nextSector];
      if (mark != null && this.lastS < mark && s >= mark && s - this.lastS < 50) {
        this.nextSector++;
        this.events.push({ type: 'sector', index: this.nextSector, time: time - this.lapStart });
      }
      // Ziellinie überquert (s springt von fast L auf fast 0)?
      if (this.lastS > L - 60 && s < 60 && this.nextSector === this.sectorMarks.length) {
        const lapTime = time - this.lapStart;
        this.laps.push(lapTime);
        this.lap++;
        this.lapStart = time;
        this.nextSector = 0;
        this.events.push({ type: 'lap', lap: this.lap, time: lapTime });
      }
    }
    this.lastS = s;
  }

  get best() {
    return this.laps.length ? Math.min(...this.laps) : null;
  }

  current(time) {
    return this.lapStart == null ? 0 : time - this.lapStart;
  }
}
