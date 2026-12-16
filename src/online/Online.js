// Online-Funktionen (nur in der Online-Version auf claude.ai): Aktivitäts-Zähler und Bestenliste.
// Jeder Spieler hat ein eigenes Dokument players/<id>. Zusammengezählt ergibt das die Gesamt-Aktivität.
// Läuft das Spiel lokal (ohne claude.ai), bleibt alles still – das Spiel funktioniert trotzdem.
export class Online {
  constructor() {
    this.db = null;
    this.id = null;
    this.available = false;
    this.writing = false;
    this.pending = null;
    this.ready = this.#init();
  }

  async #init() {
    try {
      for (let i = 0; i < 20 && !window.claude?.use; i++) await new Promise((r) => setTimeout(r, 250));
      if (!window.claude?.use) return;
      // Kein Zeitlimit: die Verbindung kann beim ersten Mal über eine Minute brauchen
      this.db = await window.claude.use('db');
      const user = await window.claude.use('user');
      if (this.db && user) this.id = await user.id();
      this.available = !!(this.db && this.id);
    } catch {
      this.available = false;
    }
  }

  // Eigene Werte hochladen (eine Schreibaktion gleichzeitig; die neueste gewinnt)
  async push(save) {
    await this.ready;
    if (!this.available) return;
    const s = save.stats;
    this.pending = {
      name: String(save.profile.name || 'Rookie').slice(0, 16),
      number: save.profile.number,
      helmet: save.profile.helmet,
      visits: s.visits, races: s.races, laps: s.laps, wins: s.wins, km: Math.round(s.km),
      best: save.bestLaps,
      updated: Date.now(),
    };
    if (this.writing) return;
    this.writing = true;
    while (this.pending) {
      const data = this.pending;
      this.pending = null;
      try {
        await this.db.doc(`players/${this.id}`).set(data);
      } catch {
        this.canWrite = false;
      }
    }
    this.writing = false;
  }

  // Alle Spieler laden -> Summen + Bestenliste
  async summary(trackId) {
    await this.ready;
    if (!this.available) return null;
    try {
      const snap = await this.db.collection('players').get();
      const players = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const sum = (k) => players.reduce((a, p) => a + (Number(p[k]) || 0), 0);
      const board = players
        .filter((p) => p.best && Number(p.best[trackId]) > 0)
        .map((p) => ({ name: String(p.name || 'Rookie'), time: Number(p.best[trackId]), me: p.id === this.id, helmet: p.helmet }))
        .sort((a, b) => a.time - b.time)
        .slice(0, 10);
      return { players: players.length, visits: sum('visits'), races: sum('races'), laps: sum('laps'), km: sum('km'), board };
    } catch {
      return null;
    }
  }
}
