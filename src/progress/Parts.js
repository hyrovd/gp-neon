import { TEAMS } from '../config.js?v=20261219132503';
// Baukasten: Das eigene Auto startet LEER. Man kauft die Bauteile der Reihe nach
// (Karosserie -> Motor -> Räder -> Nase -> Frontflügel -> Seitenkästen -> Heckflügel).
// Jedes Teil verändert das 3D-Modell (Form) und die Fahrwerte (Multiplikatoren).
// Neues Teil hinzufügen = einen Eintrag in PART_SLOTS ergänzen, fertig.
// nodes = Objekte im Blender-Modell, die zu diesem Bauteil gehören (fehlt es, werden sie als Hologramm gezeigt)

export const PART_SLOTS = [
  {
    id: 'chassis', name: 'Karosserie', icon: '▭', hint: 'Das Grundgerüst mit Cockpit, Fahrer und Halo.',
    nodes: ['Chassis', 'Cockpit', 'Driver', 'Halo', 'Mirrors', 'Floor'],
    options: [
      { id: 'std', name: 'Basis-Monocoque', price: 400, fx: {} },
      { id: 'slim', name: 'Schmal', price: 900, fx: { speed: 1.015, grip: 0.99 }, shape: { Chassis: [0.88, 1, 1] } },
      { id: 'wide', name: 'Breit', price: 1100, fx: { grip: 1.02, speed: 0.99 }, shape: { Chassis: [1.12, 1, 1] } },
      { id: 'low', name: 'Flach', price: 1800, fx: { speed: 1.01, grip: 1.01 }, shape: { Chassis: [1, 0.9, 1] } },
      { id: 'proto', name: 'Prototyp', price: 4200, fx: { speed: 1.02, grip: 1.015, accel: 1.01 }, shape: { Chassis: [0.94, 0.92, 1.03] } },
    ],
  },
  {
    id: 'engine', name: 'Motor', icon: '⚙', hint: 'Ohne Motor fährt nichts. Mehr PS = mehr Tempo.',
    nodes: ['Airbox'],
    options: [
      { id: 'v6', name: 'V6 Basis', price: 600, fx: {}, engine: { color: '#ff7a2e', size: 1 } },
      { id: 'turbo', name: 'V6 Turbo', price: 1600, fx: { accel: 1.015, speed: 1.005 }, engine: { color: '#ffb02e', size: 1.05 } },
      { id: 'hybrid', name: 'Hybrid', price: 3000, fx: { accel: 1.015, ers: 1.12 }, engine: { color: '#2bff88', size: 1.05 } },
      { id: 'v8', name: 'V8', price: 4500, fx: { speed: 1.02, accel: 1.02 }, engine: { color: '#ff2e2e', size: 1.12 } },
      { id: 'v10', name: 'V10 Kreischer', price: 8000, fx: { speed: 1.03, accel: 1.03 }, engine: { color: '#00E5FF', size: 1.18 } },
      { id: 'neon', name: 'Neon-Fusion', price: 14000, fx: { speed: 1.04, accel: 1.035, ers: 1.15 }, engine: { color: '#FF2E88', size: 1.22 } },
    ],
  },
  {
    id: 'wheels', name: 'Räder', icon: '◎', hint: 'Reifen + Aufhängung. Bessere Reifen = mehr Halt.',
    nodes: ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR', 'Suspension'],
    options: [
      { id: 'std', name: 'Standard-Reifen', price: 400, fx: {} },
      { id: 'sport', name: 'Sport', price: 1200, fx: { grip: 1.01, brake: 1.02 } },
      { id: 'race', name: 'Rennreifen', price: 2800, fx: { grip: 1.02, brake: 1.04 } },
      { id: 'slick', name: 'Profi-Slicks', price: 5500, fx: { grip: 1.035, brake: 1.06 } },
      { id: 'all', name: 'Allwetter-Pro', price: 7000, fx: { grip: 1.03, surface: 1.25, brake: 1.04 } },
    ],
  },
  {
    id: 'nose', name: 'Nase', icon: '▶', hint: 'Die Fahrzeugspitze.',
    nodes: ['Nose'],
    options: [
      { id: 'std', name: 'Standard', price: 200, fx: {} },
      { id: 'long', name: 'Lang', price: 600, fx: { speed: 1.01 }, shape: { Nose: [1, 1, 1.15] } },
      { id: 'short', name: 'Kurz', price: 600, fx: { accel: 1.01, speed: 0.995 }, shape: { Nose: [1, 1, 0.86] } },
      { id: 'needle', name: 'Spitz', price: 1500, fx: { speed: 1.015 }, shape: { Nose: [0.75, 0.85, 1.08] } },
      { id: 'wide', name: 'Breit', price: 1500, fx: { aero: 1.06 }, shape: { Nose: [1.35, 1, 1] } },
    ],
  },
  {
    id: 'frontWing', name: 'Frontflügel', icon: '⊥', hint: 'Drückt die Vorderachse auf die Straße.',
    nodes: ['FrontWing'],
    options: [
      { id: 'std', name: 'Standard', price: 300, fx: {} },
      { id: 'high', name: 'Hoher Abtrieb', price: 800, fx: { aero: 1.12, speed: 0.995 }, shape: { FrontWing: [1, 1.5, 1.1] } },
      { id: 'flat', name: 'Flach', price: 800, fx: { speed: 1.008, aero: 0.94 }, shape: { FrontWing: [1, 0.6, 0.9] } },
      { id: 'wide', name: 'Breit', price: 1400, fx: { grip: 1.012 }, shape: { FrontWing: [1.1, 1, 1] } },
      { id: 'double', name: 'Doppeldecker', price: 2600, fx: { aero: 1.18, speed: 0.99 }, shape: { FrontWing: [1, 1.2, 1] }, extra: 'frontDouble' },
      { id: 'race', name: 'Rennsport', price: 5200, fx: { aero: 1.12, grip: 1.015 }, shape: { FrontWing: [1.06, 1.25, 1.05] } },
    ],
  },
  {
    id: 'sidepods', name: 'Seitenkästen', icon: '▤', hint: 'Kühlen den Motor.',
    nodes: ['Sidepods'],
    options: [
      { id: 'std', name: 'Standard', price: 300, fx: {} },
      { id: 'zero', name: 'Zero-Pod', price: 1200, fx: { speed: 1.015, grip: 0.995 }, shape: { Sidepods: [0.72, 0.9, 1] } },
      { id: 'big', name: 'Bauchig', price: 1000, fx: { accel: 1.012, speed: 0.995 }, shape: { Sidepods: [1.12, 1.15, 1] } },
      { id: 'down', name: 'Downwash', price: 2400, fx: { aero: 1.08, speed: 1.006 }, shape: { Sidepods: [1, 0.8, 1.05] } },
      { id: 'cool', name: 'Kühlkiemen', price: 3600, fx: { accel: 1.02, ers: 1.08 }, shape: { Sidepods: [0.95, 1, 1.05] }, extra: 'gills' },
    ],
  },
  {
    id: 'rearWing', name: 'Heckflügel', icon: '⊤', hint: 'Das letzte Teil – danach ist dein Auto fahrbereit!',
    nodes: ['RearWing', 'RearWingFlap'],
    options: [
      { id: 'std', name: 'Standard', price: 300, fx: {} },
      { id: 'monza', name: 'Monza (flach)', price: 900, fx: { speed: 1.02, aero: 0.88 }, shape: { RearWing: [1, 0.7, 1], RearWingFlap: [1, 0.6, 1] } },
      { id: 'high', name: 'Hoch', price: 900, fx: { aero: 1.15, speed: 0.99 }, shape: { RearWing: [1, 1.3, 1], RearWingFlap: [1, 1, 1.2] } },
      { id: 'wide', name: 'Breit', price: 1600, fx: { aero: 1.08, grip: 1.01 }, shape: { RearWing: [1.25, 1, 1], RearWingFlap: [1.25, 1, 1] } },
      { id: 'swan', name: 'Schwanenhals', price: 3000, fx: { aero: 1.12, speed: 1.005 }, shape: { RearWing: [1.05, 1.15, 1.1], RearWingFlap: [1.05, 1, 1.1] }, extra: 'beam' },
      { id: 'fin', name: 'Haifischflosse', price: 4800, fx: { aero: 1.1, speed: 1.012, grip: 1.008 }, shape: { RearWing: [1.1, 1.1, 1] }, extra: 'fin' },
    ],
  },
];

export const RIMS = [
  { id: 'silver', name: 'Silber', color: '#c9ced8', metal: 0.9, price: 0 },
  { id: 'black', name: 'Schwarz', color: '#16181f', metal: 0.5, price: 200 },
  { id: 'white', name: 'Weiß', color: '#f4f4f4', metal: 0.3, price: 200 },
  { id: 'gold', name: 'Gold', color: '#E8B83A', metal: 1, price: 900 },
  { id: 'bronze', name: 'Bronze', color: '#B26B36', metal: 1, price: 700 },
  { id: 'pink', name: 'Neon-Pink', color: '#FF2E88', metal: 0.4, price: 1200, glow: true },
  { id: 'cyan', name: 'Neon-Cyan', color: '#00E5FF', metal: 0.4, price: 1200, glow: true },
  { id: 'chrome', name: 'Chrom', color: '#ffffff', metal: 1, price: 2500 },
];

export const FINISHES = [
  { id: 'gloss', name: 'Glanz', price: 0 },
  { id: 'matte', name: 'Matt', price: 500 },
  { id: 'satin', name: 'Seide', price: 800 },
  { id: 'metallic', name: 'Metallic', price: 1500 },
  { id: 'chrome', name: 'Chrom', price: 6000 },
];

export const PATTERNS = [
  { id: 'none', name: 'Einfarbig', price: 0 },
  { id: 'stripe', name: 'Mittelstreifen', price: 300 },
  { id: 'twin', name: 'Rallye-Streifen', price: 500 },
  { id: 'split', name: 'Zweiteilig', price: 600 },
  { id: 'fade', name: 'Verlauf', price: 900 },
  { id: 'checker', name: 'Zielflagge', price: 1200 },
  { id: 'camo', name: 'Tarnmuster', price: 1600 },
  { id: 'flames', name: 'Flammen', price: 2500 },
  { id: 'circuit', name: 'Neon-Platine', price: 3500 },
];

export const COLOR_PRESETS = ['#0A0E1A', '#FFFFFF', '#C6CBD0', '#FF2E88', '#00E5FF', '#FFC83D', '#FF8000', '#DB0A40', '#1634CB', '#00594F', '#2bff88', '#8A2BE2', '#FF6EC7', '#6CD3BF', '#111111', '#3a3f55'];

export const DEFAULT_CUSTOM = {
  name: 'Neon Racing',
  primary: '#FF2E88', secondary: '#0A0E1A', accent: '#00E5FF',
  finish: 'gloss', pattern: 'stripe', rim: 'silver',
  parts: { chassis: null, engine: null, wheels: null, nose: null, frontWing: null, sidepods: null, rearWing: null },
  buildV: 2,
};

// Neues eigenes Auto: startet in den Farben deines Teams
export function newCustom(save) {
  const c = structuredClone(DEFAULT_CUSTOM);
  const t = TEAMS[save.profile?.team];
  if (t) Object.assign(c, { primary: t.colors.primary, secondary: t.colors.secondary, accent: t.colors.accent, finish: t.colors.finish || 'gloss', name: `${save.profile.name} Racing` });
  return c;
}

// Ist ein Teil gekauft? Standard-Teile gehören allen.
export function ownsPart(save, key, price) {
  return price === 0 || !!save.parts[key];
}

// Montiertes Teil eines Platzes (null = noch nicht eingebaut)
export function findOption(slotId, optId) {
  if (!optId) return null;
  const slot = PART_SLOTS.find((s) => s.id === slotId);
  return slot?.options.find((o) => o.id === optId) || null;
}

// Welche Bauteile fehlen noch? (in Bau-Reihenfolge)
export function missingSlots(custom) {
  return PART_SLOTS.filter((s) => !findOption(s.id, custom?.parts?.[s.id])).map((s) => s.id);
}

export function isComplete(custom) {
  return missingSlots(custom).length === 0;
}

// Ein Platz ist frei, wenn alle Plätze davor schon ein Teil haben
export function slotUnlocked(custom, slotId) {
  for (const s of PART_SLOTS) {
    if (s.id === slotId) return true;
    if (!findOption(s.id, custom?.parts?.[s.id])) return false;
  }
  return false;
}

// Alte Spielstände (vor dem leeren Baukasten): Gratis-Standardteile wieder ausbauen,
// gekaufte Teile bleiben. Ist das eigene Auto danach unvollständig, wird ein Team gewählt.
export function normalizeCustom(save) {
  if (!save.custom) return false;
  const c = save.custom;
  if (c.buildV === 2) { c.parts = { ...DEFAULT_CUSTOM.parts, ...c.parts }; return false; }
  const parts = { ...DEFAULT_CUSTOM.parts };
  for (const slot of PART_SLOTS) {
    const id = c.parts?.[slot.id];
    if (id && id !== 'std' && save.parts[`${slot.id}:${id}`]) parts[slot.id] = id;
  }
  c.parts = parts;
  c.buildV = 2;
  if (save.selectedCar === 'custom' && !isComplete(c)) {
    save.selectedCar = save.ownedCars.find((x) => x !== 'custom') || 'haas';
  }
  return true;
}

// Fahrwerte des eigenen Autos: voll ausgebaut klar besser als jedes fertige Team-Auto
export function customBonus(custom) {
  const b = { speed: 1, accel: 1, grip: 1, aero: 1, brake: 1, ers: 1, surface: 1 };
  for (const slot of PART_SLOTS) {
    const o = findOption(slot.id, custom.parts?.[slot.id]);
    if (!o) continue;
    for (const [k, v] of Object.entries(o.fx || {})) b[k] *= v;
  }
  return b;
}

// Form-Änderungen für das 3D-Modell
export function customShape(custom) {
  const shape = {}, extras = [], missing = [];
  let engine = null;
  for (const slot of PART_SLOTS) {
    const o = findOption(slot.id, custom.parts?.[slot.id]);
    if (!o) { missing.push(...slot.nodes); continue; }
    if (o.engine) engine = o.engine;
    Object.assign(shape, o.shape || {});
    if (o.extra) extras.push(o.extra);
  }
  return { shape, extras, missing, engine };
}
