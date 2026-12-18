// Item-Shop (wie in Fortnite): Reifenrauch, Lichtspur, Unterbodenlicht und Hupen.
// Jeden Tag andere Angebote, eins davon im Angebot. Dazu ein Glücksrad (1x am Tag gratis).
import { writeSave } from '../utils/storage.js';

export const COS_TYPES = {
  smoke: { name: 'Reifenrauch', icon: 'fire' },
  trail: { name: 'Lichtspur', icon: 'ers' },
  glow: { name: 'Unterbodenlicht', icon: 'eye' },
  horn: { name: 'Hupe', icon: 'music' },
};

export const RARITY = {
  common: { name: 'Gewöhnlich', color: '#6fd3ff' },
  rare: { name: 'Selten', color: '#b06bff' },
  epic: { name: 'Episch', color: '#ff2e88' },
  legend: { name: 'Legendär', color: '#ffc83d' },
};

// color: Farbe oder 'rainbow' / 'fire' / 'storm' (bewegte Farben)
export const COSMETICS = [
  { id: 'smoke-pink', type: 'smoke', name: 'Pinker Rauch', color: '#FF2E88', price: 2500, rarity: 'common' },
  { id: 'smoke-cyan', type: 'smoke', name: 'Eisblauer Rauch', color: '#00E5FF', price: 2500, rarity: 'common' },
  { id: 'smoke-green', type: 'smoke', name: 'Gift-Rauch', color: '#39ff88', price: 3000, rarity: 'common' },
  { id: 'smoke-purple', type: 'smoke', name: 'Lila Rauch', color: '#9b5cff', price: 3000, rarity: 'rare' },
  { id: 'smoke-gold', type: 'smoke', name: 'Goldstaub', color: '#FFC83D', price: 5000, rarity: 'rare' },
  { id: 'smoke-black', type: 'smoke', name: 'Schwarzer Qualm', color: '#1a1a1f', price: 6000, rarity: 'epic' },
  { id: 'smoke-rainbow', type: 'smoke', name: 'Regenbogen-Rauch', color: 'rainbow', price: 14000, rarity: 'legend' },

  { id: 'trail-cyan', type: 'trail', name: 'Neon-Spur Cyan', color: '#00E5FF', price: 4000, rarity: 'common' },
  { id: 'trail-pink', type: 'trail', name: 'Neon-Spur Pink', color: '#FF2E88', price: 4000, rarity: 'common' },
  { id: 'trail-gold', type: 'trail', name: 'Goldene Spur', color: '#FFC83D', price: 7000, rarity: 'rare' },
  { id: 'trail-fire', type: 'trail', name: 'Feuerspur', color: 'fire', price: 10000, rarity: 'epic' },
  { id: 'trail-storm', type: 'trail', name: 'Blitzspur', color: 'storm', price: 12000, rarity: 'epic' },
  { id: 'trail-rainbow', type: 'trail', name: 'Regenbogen-Spur', color: 'rainbow', price: 18000, rarity: 'legend' },

  { id: 'glow-cyan', type: 'glow', name: 'Unterboden Cyan', color: '#00E5FF', price: 3000, rarity: 'common' },
  { id: 'glow-pink', type: 'glow', name: 'Unterboden Pink', color: '#FF2E88', price: 3000, rarity: 'common' },
  { id: 'glow-green', type: 'glow', name: 'Unterboden Grün', color: '#39ff88', price: 3000, rarity: 'common' },
  { id: 'glow-purple', type: 'glow', name: 'Unterboden Lila', color: '#9b5cff', price: 3500, rarity: 'rare' },
  { id: 'glow-gold', type: 'glow', name: 'Unterboden Gold', color: '#FFC83D', price: 5000, rarity: 'rare' },
  { id: 'glow-rainbow', type: 'glow', name: 'Disco-Unterboden', color: 'rainbow', price: 11000, rarity: 'legend' },

  { id: 'horn-classic', type: 'horn', name: 'Klassik-Hupe', horn: 'classic', price: 1500, rarity: 'common' },
  { id: 'horn-beep', type: 'horn', name: 'Funk-Piepser', horn: 'beep', price: 2000, rarity: 'common' },
  { id: 'horn-truck', type: 'horn', name: 'LKW-Horn', horn: 'truck', price: 3000, rarity: 'rare' },
  { id: 'horn-clown', type: 'horn', name: 'Clown-Tröte', horn: 'clown', price: 3500, rarity: 'rare' },
  { id: 'horn-air', type: 'horn', name: 'Stadion-Fanfare', horn: 'air', price: 6000, rarity: 'epic' },
  { id: 'horn-siren', type: 'horn', name: 'Sirene', horn: 'siren', price: 8000, rarity: 'epic' },
];

export const cosById = (id) => COSMETICS.find((c) => c.id === id) || null;

export function cosState(save) {
  if (!save.cos || typeof save.cos !== 'object') save.cos = {};
  if (!Array.isArray(save.cos.owned)) save.cos.owned = [];
  if (!save.cos.eq || typeof save.cos.eq !== 'object') save.cos.eq = {};
  return save.cos;
}

// Ausgerüstetes Item eines Typs (oder null)
export function equipped(save, type) {
  const c = cosState(save), id = c.eq[type];
  return id && c.owned.includes(id) ? cosById(id) : null;
}

const dayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

function seeded(seed) {
  let s = 0;
  for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// Heute im Shop: 8 Items (von jedem Typ 2), eins davon 30 % billiger. Für alle gleich (nach Datum).
export function shopToday() {
  const rnd = seeded('apex-shop-' + dayKey());
  const out = [];
  for (const type of Object.keys(COS_TYPES)) {
    const list = COSMETICS.filter((c) => c.type === type).map((c) => [rnd(), c]).sort((a, b) => a[0] - b[0]).slice(0, 2).map((x) => x[1]);
    out.push(...list);
  }
  const deal = out[Math.floor(rnd() * out.length)];
  return out.map((c) => ({ ...c, deal: c === deal, cost: c === deal ? Math.round(c.price * 0.7 / 50) * 50 : c.price }));
}

// Zeit bis zum nächsten Shop-Wechsel (Mitternacht)
export function shopResetIn() {
  const n = new Date(), m = new Date(n);
  m.setHours(24, 0, 0, 0);
  const s = Math.max(0, Math.floor((m - n) / 1000));
  return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
}

// ------------------------------------------------------------ Glücksrad
export const WHEEL = [
  { label: '50', coins: 50, w: 22, color: '#2a3350' },
  { label: '100', coins: 100, w: 20, color: '#00b8d4' },
  { label: '150', coins: 150, w: 16, color: '#2a3350' },
  { label: '250', coins: 250, w: 12, color: '#9b5cff' },
  { label: '500', coins: 500, w: 8, color: '#2a3350' },
  { label: 'ITEM', item: true, w: 8, color: '#FF2E88' },
  { label: '1000', coins: 1000, w: 4, color: '#2a3350' },
  { label: '2500', coins: 2500, w: 1.5, color: '#FFC83D' },
];

export const canSpin = (save) => cosState(save).spin !== dayKey();

// Dreht: gibt Feld-Index und Gewinn zurück (Item: eins, das man noch nicht hat)
export function spin(save) {
  const c = cosState(save);
  if (c.spin === dayKey()) return null;
  const total = WHEEL.reduce((a, b) => a + b.w, 0);
  let r = Math.random() * total, idx = 0;
  for (; idx < WHEEL.length - 1; idx++) { r -= WHEEL[idx].w; if (r <= 0) break; }
  let item = null;
  if (WHEEL[idx].item) {
    const free = COSMETICS.filter((x) => !c.owned.includes(x.id) && x.rarity !== 'legend');
    item = free.length ? free[Math.floor(Math.random() * free.length)] : null;
    if (!item) idx = WHEEL.findIndex((w) => w.coins === 1000);   // alles schon gesammelt -> Coins
  }
  c.spin = dayKey();
  if (item) c.owned.push(item.id);
  writeSave(save);
  return { idx, item, coins: item ? 0 : WHEEL[idx].coins };
}
