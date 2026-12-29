import { FOLLOWER } from '../flags.js?v=20261229162054';
import { TRACK_LAYOUTS } from '../track/TrackLayouts.js?v=20261229162054';
import { writeSave } from '../utils/storage.js?v=20261229162054';

// Tagesaufgaben: jeden Tag 3 neue Aufgaben (für alle gleich, ausgewählt nach Datum).
// Fortschritt wird über Ereignisse im Rennen gezählt: challenges.add('laps', 1) usw.
const TEMPLATES = [
  { id: 'laps', text: (n) => `Fahre ${n} Runden`, goals: [5, 8, 12], reward: 90 },
  { id: 'cleanLaps', text: (n) => `Fahre ${n} saubere Runden (ohne Crash, nicht neben der Strecke)`, goals: [2, 3, 5], reward: 150 },
  { id: 'overtakes', text: (n) => `Überhole ${n} Autos`, goals: [5, 8, 12], reward: 130 },
  { id: 'speed', text: () => 'Erreiche 320 km/h', goals: [1], reward: 120 },
  { id: 'podium', text: () => 'Fahre aufs Podium (Platz 1–3)', goals: [1], reward: 210 },
  { id: 'win', text: () => 'Gewinne ein Rennen', goals: [1], reward: 300 },
  { id: 'rocket', text: (n) => `Schaffe ${n}× einen Raketenstart`, goals: [1, 2], reward: 120 },
  { id: 'slip', text: (n) => `Fahre ${n} Sekunden im Windschatten`, goals: [10, 20], reward: 110 },
  { id: 'rain', text: () => 'Beende ein Rennen im Regen', goals: [1], reward: 180 },
  { id: 'noCrash', text: () => 'Beende ein Rennen ohne Crash', goals: [1], reward: 170 },
  { id: 'pit', text: () => 'Mach einen Boxenstopp', goals: [1], reward: 90 },
  { id: 'track', text: (n, p) => `Fahre ein Rennen auf ${TRACK_LAYOUTS[p]?.short || p}`, goals: [1], reward: 120, param: true },
];

export const today = () => new Date().toISOString().slice(0, 10);

// einfacher Zufall mit festem Startwert (gleiches Datum = gleiche Aufgaben)
function seeded(str) {
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
}

function pickFor(date) {
  const r = seeded('gpneon' + date);
  const pool = [...TEMPLATES];
  const out = [];
  while (out.length < 3) {
    const t = pool.splice(Math.floor(r() * pool.length), 1)[0];
    const gi = Math.floor(r() * t.goals.length);
    const tracks = Object.keys(TRACK_LAYOUTS).filter((k) => !TRACK_LAYOUTS[k].custom && (FOLLOWER || k !== 'followerCity'));
    const param = t.param ? tracks[Math.floor(r() * tracks.length)] : null;
    out.push({ id: t.id, goal: t.goals[gi], param, progress: 0, done: false, reward: Math.round(t.reward * (1 + gi * 0.5)) });
  }
  return out;
}

export class Challenges {
  constructor(game) {
    this.game = game;
  }

  get list() {
    const s = this.game.save;
    if (!s.challenges || s.challenges.date !== today()) {
      s.challenges = { date: today(), list: pickFor(today()) };
      writeSave(s);
    }
    return s.challenges.list;
  }

  text(c) {
    const t = TEMPLATES.find((x) => x.id === c.id);
    return t ? t.text(c.goal, c.param) : c.id;
  }

  get doneCount() {
    return this.list.filter((c) => c.done).length;
  }

  // Fortschritt melden. ctx.track für streckenbezogene Aufgaben.
  add(id, amount = 1, ctx = {}) {
    let changed = false;
    for (const c of this.list) {
      if (c.done || c.id !== id) continue;
      if (c.param && ctx.track !== c.param) continue;
      c.progress = Math.min(c.goal, c.progress + amount);
      changed = true;
      if (c.progress >= c.goal) {
        c.done = true;
        this.game.save.stats.challenges = (this.game.save.stats.challenges || 0) + 1;
        setTimeout(() => this.game.checkAchievements?.({}), 1500);
        this.game.wallet.add(c.reward, 'Tagesaufgabe');
        this.game.toast?.('Tagesaufgabe geschafft!', `${this.text(c)} · +${c.reward} Coins`);
      }
    }
    if (changed) writeSave(this.game.save);
  }

  // Zeit bis zu neuen Aufgaben (Mitternacht UTC, wie das Datum)
  get resetIn() {
    const now = new Date();
    const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    const m = Math.max(0, Math.round((next - now) / 60000));
    return `${Math.floor(m / 60)} h ${m % 60} min`;
  }
}
