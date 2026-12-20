// Speicherstand im Browser (localStorage): Coins, Autos, Profil, Statistiken, Tuning, Teile, Erfolge.
import { COINS } from '../config.js?v=20261220064749';

const KEY = 'f1spiel.save.v1';
const VERSION = 2;

const DEFAULT_SAVE = {
  version: VERSION,
  coins: COINS.start,
  ownedCars: ['haas'],
  models: ['base'],             // gekaufte Modelle deines Teams
  model: 'base',
  selectedCar: 'haas',
  bestLaps: {},                 // { [streckenId]: sekunden }
  profile: { name: 'Rookie', number: 7, helmet: '#FFC83D', helmet2: '#0A0E1A', xp: 0 },
  stats: { races: 0, laps: 0, crashes: 0, coinsEarned: 0, wins: 0, podiums: 0, km: 0, visits: 0, overtakes: 0, timeTrials: 0, topSpeed: 0 },
  trophies: 0,
  tuning: {},                   // { [autoId]: { engine: 0..50, ... } }  (Etappe 5)
  parts: {},                    // gekaufte Bauteile (Etappe 6)
  music: { owned: ['neon'], selected: 'neon' },   // Lobby-Musik
  custom: null,                 // eigenes Auto (Etappe 6)
  achievements: {},             // (Etappe 7)
  daily: { last: null, streak: 0 },
  championship: null,
};

function migrate(s) {
  const out = { ...structuredClone(DEFAULT_SAVE), ...s };
  out.stats = { ...DEFAULT_SAVE.stats, ...(s.stats || {}) };
  out.profile = { ...DEFAULT_SAVE.profile, ...(s.profile || {}) };
  out.daily = { ...DEFAULT_SAVE.daily, ...(s.daily || {}) };
  out.music = { ...DEFAULT_SAVE.music, ...(s.music || {}) };
  if (!out.music.owned.includes('neon')) out.music.owned.unshift('neon');
  if (!Array.isArray(out.ownedCars) || !out.ownedCars.length) out.ownedCars = ['haas'];
  if (!out.ownedCars.includes(out.selectedCar)) out.selectedCar = out.ownedCars[0];
  // Umstellung auf Team + Modelle: früher gekaufte Teams werden zu Modellen (fair für alte Spielstände)
  if (!s.models) {
    const extra = out.ownedCars.filter((c) => c !== 'custom' && c !== 'haas').length;
    out.models = ['base', 'evo', 'pro', 'elite', 'legend'].slice(0, 1 + Math.min(4, extra));
    out.model = out.models.at(-1);
  }
  if (!out.models.includes(out.model)) out.model = 'base';
  if (!out.profile.team && out.selectedCar !== 'custom') out.profile.team = out.selectedCar;
  out.version = VERSION;
  return out;
}

export function loadSave() {
  try {
    return migrate(JSON.parse(localStorage.getItem(KEY) || '{}'));
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function writeSave(save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Speichern nicht möglich (z. B. privater Modus) – Spiel läuft trotzdem weiter
  }
}

// Level aus Erfahrungspunkten: Level n braucht 150 * n^1.5 XP insgesamt
export function levelInfo(xp) {
  let level = 1;
  while (xpFor(level + 1) <= xp) level++;
  const from = xpFor(level), to = xpFor(level + 1);
  return { level, progress: (xp - from) / (to - from), next: to - xp };
}
function xpFor(level) {
  return level <= 1 ? 0 : Math.round(150 * (level - 1) ** 1.5);
}
