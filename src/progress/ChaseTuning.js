// Werkstatt für den Neon GT (Verfolgungsjagd): 5 Teile mit je 10 Stufen, dazu Lack- und Neonfarbe.
export const GT_MAX = 10;
export const GT_PARTS = [
  { id: 'engine', ic: 'engine', name: 'Motor', desc: 'Schneller und mehr Zug', eff: (l) => `+${(l * 1.4).toFixed(0)} % Tempo` },
  { id: 'nitro', ic: 'ers', name: 'Nitro', desc: 'Hält länger und schiebt stärker', eff: (l) => `+${l * 9} % Dauer` },
  { id: 'tyres', ic: 'tyres', name: 'Reifen', desc: 'Mehr Grip, Nagelbänder schaden weniger', eff: (l) => `+${(l * 1.5).toFixed(0)} % Grip` },
  { id: 'brakes', ic: 'brakes', name: 'Bremsen', desc: 'Kürzerer Bremsweg vor Kurven', eff: (l) => `+${l * 4} % Bremse` },
  { id: 'armor', ic: 'suspension', name: 'Panzerung', desc: 'Die Polizei braucht länger, um dich zu stoppen', eff: (l) => `+${l * 8} % Zeit` },
];
export const GT_PAINTS = ['', '#f4f6fa', '#14161c', '#ff2e88', '#e01f2d', '#ff7a1a', '#ffd23a', '#1fd07a', '#1f6bff', '#8a3dff'];
export const GT_NEONS = ['', '#27e7ff', '#ff2e88', '#7dff3a', '#ffd23a', '#ff4a1a', '#a45bff', '#ffffff'];
// Felgen werden mit den Stufen edler
const RIMS = [[50, '#ff2e88'], [35, '#ffc83d'], [20, '#e8ecf4'], [8, '#d38b4e']];

const hex = (v) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : '');
export function gtOf(save) {
  const p = save.pursuit ||= {}, t = p.gt && typeof p.gt === 'object' ? p.gt : (p.gt = {});
  for (const q of GT_PARTS) t[q.id] = Math.max(0, Math.min(GT_MAX, Math.floor(+t[q.id] || 0)));
  return t;
}
export const gtTotal = (save) => { const t = gtOf(save); return GT_PARTS.reduce((a, p) => a + t[p.id], 0); };
export const gtCost = (lv) => Math.round(150 * 1.38 ** lv / 10) * 10;          // 150 … ~2700 Coins
export function gtLook(save, team = {}) {                                        // Farben: eigene Wahl, sonst Teamfarben
  const t = gtOf(save), n = gtTotal(save);
  return { primary: hex(t.paint) || team.primary || '#ff2e88', glow: hex(t.neon) || team.accent || '#27e7ff', rim: RIMS.find((r) => n >= r[0])?.[1] };
}
export function gtApply(save, car) {
  const t = gtOf(save), st = car.physics.stats;
  st.maxSpeed *= 1 + t.engine * 0.014; st.acceleration *= 1 + t.engine * 0.022; st.grip *= 1 + t.tyres * 0.015; st.brakeDecel *= 1 + t.brakes * 0.04;
  car.nitroUse = 1 / (1 + t.nitro * 0.09); car.nitroPow = 1 + t.nitro * 0.03; car.armor = 1 + t.armor * 0.08; car.spikeProof = t.tyres / GT_MAX;
}
