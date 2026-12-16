// Garage-Tuning: 7 Teile mit je 50 Stufen. Jede Stufe macht das Auto etwas besser.
// Alle 10 Stufen gibt es eine neue Rang-Stufe (Bronze … Neon) mit Extra-Effekt.
export const MAX_LEVEL = 50;

export const TUNING_PARTS = [
  { id: 'engine',     name: 'Motor',        icon: '⚙️', desc: 'Höchstgeschwindigkeit',      per: { speed: 0.003 } },
  { id: 'gearbox',    name: 'Getriebe',     icon: '🔩', desc: 'Beschleunigung',            per: { accel: 0.005 } },
  { id: 'ers',        name: 'ERS-Batterie', icon: '⚡', desc: 'Boost länger & stärker',     per: { ers: 0.012 } },
  { id: 'aero',       name: 'Aerodynamik',  icon: '🪽', desc: 'Abtrieb in schnellen Kurven', per: { aero: 0.012 } },
  { id: 'tyres',      name: 'Reifen',       icon: '🛞', desc: 'Haftung in allen Kurven',    per: { grip: 0.003 } },
  { id: 'brakes',     name: 'Bremsen',      icon: '🛑', desc: 'Kürzerer Bremsweg',          per: { brake: 0.008 } },
  { id: 'suspension', name: 'Fahrwerk',     icon: '🏁', desc: 'Weniger Rutschen neben der Strecke', per: { surface: 0.012 } },
];

export const TIERS = [
  { at: 0,  name: 'Serie',  color: '#8b93b0' },
  { at: 10, name: 'Bronze', color: '#d38b4e' },
  { at: 20, name: 'Silber', color: '#d7dde8' },
  { at: 30, name: 'Gold',   color: '#FFC83D' },
  { at: 40, name: 'Platin', color: '#7ef4ff' },
  { at: 50, name: 'Neon',   color: '#FF2E88' },
];

export function tierOf(level) {
  let t = TIERS[0];
  for (const x of TIERS) if (level >= x.at) t = x;
  return t;
}

// Preis für die nächste Stufe (Stufe 1: 40 Coins … Stufe 50: ~1450 Coins)
export function upgradeCost(level) {
  return Math.round((40 * 1.075 ** level) / 5) * 5;
}

export function tuningOf(save, carId) {
  save.tuning[carId] ||= {};
  return save.tuning[carId];
}

// Multiplikatoren für computeStats()
export function tuningBonus(save, carId) {
  const t = save.tuning[carId] || {};
  const b = { speed: 1, accel: 1, grip: 1, aero: 1, brake: 1, ers: 1, surface: 1 };
  for (const p of TUNING_PARTS) {
    const lv = t[p.id] || 0;
    for (const [k, v] of Object.entries(p.per)) b[k] += v * lv;
  }
  return b;
}

export function totalLevel(save, carId) {
  const t = save.tuning[carId] || {};
  return TUNING_PARTS.reduce((a, p) => a + (t[p.id] || 0), 0);
}
