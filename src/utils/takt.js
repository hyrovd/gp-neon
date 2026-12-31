// Gleichmäßige Bildrate auf schnellen Bildschirmen (über 150 Hz): lieber ruhig 100 Bilder als mal 60 und mal 150.
// Sonst ist die Grafikkarte immer ganz voll und es ruckelt. Schafft der PC auch das nicht, geht es eine Stufe runter. In den Einstellungen kann man auch eine feste Zahl oder Max (0) wählen.
const FREI = typeof location !== 'undefined' && location.search.includes('ohnetakt');   // für Messungen
export class Takt {
  constructor() { this.p = 99; this.n = 1; this.g = []; this.vor = 0; this.nr = 0; this.aus = false; this.letzt = 0; this.zahl = this.spaet = 0; this.seit = this.probe = this.sperre = 0; }
  warten(now, modus = 'auto') {
    const d = now - this.vor; this.vor = now;
    if (FREI || !modus || d > 200) { this.letzt = now; this.zahl = this.spaet = 0; this.seit = now; return false; }
    // Den Takt vom Bildschirm sieht man nur direkt nach einem ausgelassenen Bild. Am Anfang dafür jedes vierte auslassen.
    if (this.aus) { this.g.push(d); if (this.g.length >= 25) { const s = this.g.sort((a, b) => a - b)[6]; this.p = Math.max(2.5, Math.min(this.p, s)); this.g = []; } }
    this.aus = false; if (this.p === 99 && ++this.nr % 4 === 0) { this.aus = true; return true; }
    if (modus !== 'auto') {   // feste Zahl
      if (this.p === 99) return false; let n = 1; while (1000 / this.p / n > modus * 1.16) n++; this.n = 1;   // nur jedes n-te Bild vom Bildschirm ist gleichmäßig: bei 200 Hz sind 60 deshalb 67
      if (n > 1 && now - this.letzt < this.p * (n - 0.5)) { this.aus = true; return true; } this.letzt = now; return false;
    }
    const kleinst = this.p < 6.7 ? Math.max(2, Math.ceil(10 / this.p - 0.15)) : 1; if (this.n < kleinst) this.n = kleinst;
    if (kleinst === 1) { this.letzt = now; return false; }
    const e = now - this.letzt, soll = this.p * this.n; if (e < soll - this.p * 0.5) { this.aus = true; return true; }
    this.letzt = now; this.zahl++; if (e > soll + this.p * 0.7) this.spaet++;
    if (now - this.seit > 2000) {
      const schlecht = this.spaet / this.zahl > 0.25; this.zahl = this.spaet = 0; this.seit = now;
      if (schlecht && this.p * (this.n + 1) <= 17.5) { this.n++; if (now - this.probe < 5000) this.sperre = now + 30000; this.probe = now; }
      else if (!schlecht && this.n > kleinst && now - this.probe > 15000 && now > this.sperre) { this.n--; this.probe = now; }
    }
    return false;
  }
}
