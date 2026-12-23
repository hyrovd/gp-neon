import { PUBLIC, REAL_NAMES } from './brand.js?v=20261223225016';
// Zentrale Einstellungen des Spiels. Fast alles, was man anpassen möchte, steht hier.

export const PALETTE = {
  bg: '#0A0E1A',
  pink: '#FF2E88',
  cyan: '#00E5FF',
  gold: '#FFC83D',
  purple: '#8A2BE2',
  white: '#F4F7FF',
};

// Tastenbelegung (KeyboardEvent.code). Mehrere Tasten pro Aktion möglich.
export const CONTROLS = {
  throttle: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown', 'Space'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  reset: ['KeyR'],
  camera: ['KeyC'],
  pause: ['Escape'],
  mute: ['KeyM'],
  photo: ['KeyP'],     // ab Etappe 8
  map: ['KeyN'],
  line: ['KeyL'],
  horn: ['KeyH'],       // Hupe (Item-Shop)       // Ideallinie an/aus
  enter: ['KeyF'],      // Verfolgungsjagd: aus- und einsteigen
  drs: ['KeyE'],        // ab Etappe 3
  boost: ['ShiftLeft', 'ShiftRight'], // ab Etappe 3
};

// Fahrwerte eines Basis-Autos. Teams und Tuning verändern diese Werte über Multiplikatoren.
export const BASE_CAR_STATS = {
  maxSpeed: 88,          // m/s  (~317 km/h)
  acceleration: 13,      // m/s² bei niedrigem Tempo
  brakeDecel: 32,        // m/s²
  reverseSpeed: 12,      // m/s
  wheelbase: 3.6,        // m
  maxSteerLow: 0.36,     // rad bei Schritttempo
  maxSteerHigh: 0.085,   // rad bei Höchsttempo
  steerSpeed: 6,       // wie schnell das Lenkrad reagiert
  grip: 13,              // seitliche Haftung (m/s²) ohne Abtrieb
  aero: 0.00042,         // Abtrieb: grip * (1 + aero * v²)
  lateralFriction: 9,    // wie schnell Rutschen abgebaut wird
  drag: 0.00068,         // Luftwiderstand (hoch wie beim F1: starkes Verzögern beim Gaswegnehmen)
  rolling: 0.6,          // Rollwiderstand
  gears: 8,
};

// Untergrund-Eigenschaften
export const SURFACES = {
  road: { grip: 1.0, drag: 0.0 },
  curb: { grip: 0.92, drag: 0.15 },
  grass: { grip: 0.45, drag: 1.4 },
  gravel: { grip: 0.35, drag: 3.2 },
};

// Teams 2026. Farben: primary = Hauptfarbe, secondary = Flanken/Flügel, accent = Streifen/Details.
// stats: Multiplikatoren auf BASE_CAR_STATS (1.0 = Basis). price: Coins zum Freischalten (ab Etappe 4).
export const TEAMS = {
  redbull:     { name: 'Red Bull Racing', short: 'RBR', number: 1,
                 colors: { primary: '#14213D', secondary: '#DB0A40', accent: '#FFC906', finish: 'matte' },
                 stats: { speed: 1.06, accel: 1.05, grip: 1.05 }, price: 14000 },
  mercedes:    { name: 'Mercedes', short: 'MER', number: 63,
                 colors: { primary: '#101214', secondary: '#C6CBD0', accent: '#00D7B6', finish: 'gloss' },
                 stats: { speed: 1.06, accel: 1.04, grip: 1.04 }, price: 13000 },
  ferrari:     { name: 'Ferrari', short: 'FER', number: 16,
                 colors: { primary: '#DC0000', secondary: '#FFFFFF', accent: '#FFE600', finish: 'gloss' },
                 stats: { speed: 1.05, accel: 1.05, grip: 1.04 }, price: 13000 },
  mclaren:     { name: 'McLaren', short: 'MCL', number: 4,
                 colors: { primary: '#FF8000', secondary: '#111111', accent: '#47C7FC', finish: 'gloss' },
                 stats: { speed: 1.05, accel: 1.06, grip: 1.06 }, price: 14000 },
  astonmartin: { name: 'Aston Martin', short: 'AMR', number: 14,
                 colors: { primary: '#00594F', secondary: '#0B1B17', accent: '#CEDC00', finish: 'gloss' },
                 stats: { speed: 1.03, accel: 1.02, grip: 1.03 }, price: 8000 },
  alpine:      { name: 'Alpine', short: 'ALP', number: 10,
                 colors: { primary: '#0078D7', secondary: '#FF87BC', accent: '#FFFFFF', finish: 'gloss' },
                 stats: { speed: 1.01, accel: 1.01, grip: 1.01 }, price: 4000 },
  williams:    { name: 'Williams', short: 'WIL', number: 23,
                 colors: { primary: '#00205B', secondary: '#00A0DE', accent: '#FFFFFF', finish: 'gloss' },
                 stats: { speed: 1.03, accel: 1.0, grip: 1.0 }, price: 5000 },
  racingbulls: { name: 'Racing Bulls', short: 'RB', number: 30,
                 colors: { primary: '#F2F4F8', secondary: '#1634CB', accent: '#E60023', finish: 'gloss' },
                 stats: { speed: 1.02, accel: 1.02, grip: 1.02 }, price: 6000 },
  audi:        { name: 'Audi', short: 'AUD', number: 27,
                 colors: { primary: '#A9ADB1', secondary: '#141414', accent: '#F50537', finish: 'satin' },
                 stats: { speed: 1.0, accel: 1.01, grip: 1.0 }, price: 2500 },
  haas:        { name: 'Haas', short: 'HAA', number: 31,
                 colors: { primary: '#FFFFFF', secondary: '#1A1A1A', accent: '#E6002B', finish: 'gloss' },
                 stats: { speed: 1.0, accel: 1.0, grip: 1.0 }, price: 0 },
  cadillac:    { name: 'Cadillac', short: 'CAD', number: 11,
                 colors: { primary: '#0D0D0D', secondary: '#F2F2F2', accent: '#B8A369', finish: 'satin' },
                 stats: { speed: 0.99, accel: 1.0, grip: 0.99 }, price: 1500 },
};
// Alle Teams fahren gleich schnell – du wählst einfach dein Lieblingsteam.
for (const t of Object.values(TEAMS)) t.stats = { speed: 1, accel: 1, grip: 1 };

// Modelle deines Teams: kaufst du im Autohaus. Jedes Modell ist schneller als das davor.
// (Das voll ausgebaute eigene Auto ist noch etwas besser als die Legende.)
export const CAR_MODELS = [
  { id: 'base', name: 'Basis', tag: 'B', bonus: 1.0, price: 0, finish: null },
  { id: 'evo', name: 'Evo', tag: 'E', bonus: 1.02, price: 3000, finish: null },
  { id: 'pro', name: 'Pro', tag: 'P', bonus: 1.04, price: 8000, finish: 'gloss' },
  { id: 'elite', name: 'Elite', tag: 'EL', bonus: 1.06, price: 16000, finish: 'metallic' },
  { id: 'legend', name: 'Legende', tag: 'L', bonus: 1.08, price: 30000, finish: 'chrome' },
  { id: 'champion', name: 'Champion', tag: 'C', bonus: 1.10, price: 55000, finish: 'chrome' },
  { id: 'titan', name: 'Titan', tag: 'T', bonus: 1.12, price: 90000, finish: 'chrome' },
  { id: 'hyper', name: 'Hyper', tag: 'H', bonus: 1.14, price: 150000, finish: 'chrome' },
  { id: 'apex', name: 'Apex', tag: 'A', bonus: 1.16, price: 250000, finish: 'chrome' },
  { id: 'icon', name: 'Ikone', tag: 'I', bonus: 1.18, price: 400000, finish: 'chrome' },
];
export const modelById = (id) => CAR_MODELS.find((m) => m.id === id) || CAR_MODELS[0];

// Öffentliche Version: erfundene Teams (echte Namen sind geschützte Marken).
// Gleiche Schlüssel, Farben und Werte -> Spielstände bleiben gültig.
export const PUBLIC_TEAM_NAMES = {
  redbull:     ['Taurus Racing', 'TAU'],
  mercedes:    ['Silver Arrow GP', 'SAG'],
  ferrari:     ['Rosso Corsa', 'ROS'],
  mclaren:     ['Papaya Speed', 'PAP'],
  astonmartin: ['Emerald Racing', 'EMR'],
  alpine:      ['Blue Peak GP', 'BPK'],
  williams:    ['Royal Blue Racing', 'RBL'],
  racingbulls: ['Junior Taurus', 'JTR'],
  audi:        ['Silver Ring GP', 'SRG'],
  haas:        ['Stars & Stripes', 'SNS'],
  cadillac:    ['Liberty Motors', 'LIB'],
};
if (PUBLIC && !REAL_NAMES) {
  for (const [id, [name, short]] of Object.entries(PUBLIC_TEAM_NAMES)) {
    if (TEAMS[id]) Object.assign(TEAMS[id], { name, short });
  }
}


// Welches Auto der Spieler fährt. Ab Etappe 4 kommt das aus dem Speicherstand.
export const PLAYER = {
  team: 'redbull',
};

export const TRACK = 'neonRing';

export const RENDER = {
  shadows: true,
  pixelRatioMax: 1.5,
  fogNear: 250,
  fogFar: 1600,
};

// Coins: was man bekommt und was ein Crash kostet
export const COINS = {
  start: 500,              // Startguthaben für neue Spieler
  lap: 20,                 // jede gefahrene Runde
  cleanLap: 15,            // Runde ohne Crash und ohne Abflug
  bestLap: 60,            // neue persönliche Bestzeit
  raceFinish: 80,         // Zeitfahren / Rennen ohne Gegner beendet
  positions: [200, 140, 100, 80, 65, 55, 45, 38, 32, 26, 20], // Platz 1..11 im Rennen
  overtake: 4,            // pro gewonnenem Platz (nur neue Bestposition im Rennen)
  fastestLap: 40,         // schnellste Runde des Rennens
  topSpeed: { kmh: 300, coins: 4 }, // einmal pro Runde über 300 km/h
  crash: {
    minImpact: 6,          // ab dieser Aufprallgeschwindigkeit (m/s) zählt es als Crash
    perImpact: 3,          // Coins pro m/s Aufprall
    min: 10,
    max: 120,
    cooldown: 1.5,         // Sekunden, bevor der nächste Crash wieder zählt
  },
};

// Reifenmischungen: Haftung und Verschleiß. Intermediate = für Regen (im Trockenen schlecht).
export const COMPOUNDS = {
  soft:   { name: 'Soft',   letter: 'S', color: '#ff3b3b', grip: 1.06, wear: 1.8, wet: 0.92 },
  medium: { name: 'Medium', letter: 'M', color: '#FFC83D', grip: 1.0,  wear: 1.0, wet: 0.92 },
  hard:   { name: 'Hard',   letter: 'H', color: '#f2f4f8', grip: 0.95, wear: 0.55, wet: 0.9 },
  inter:  { name: 'Intermediate', letter: 'I', color: '#2bff88', grip: 0.9, wear: 1.2, wet: 1.16 },
};

// Langstrecken-Bonus: je mehr Runden am Stück, desto mehr gibt das Ziel (Platz-Coins × Faktor).
// 1 Runde ×1 · 3 ×1,4 · 5 ×1,8 · 10 ×2,8 · 15 ×3,8 · 20 ×4,8
export function lapMultiplier(laps) {
  return Math.round((1 + Math.max(0, (laps || 1) - 1) * 0.2) * 10) / 10;
}
