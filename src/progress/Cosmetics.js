// Item-Shop (wie in Fortnite): Reifenrauch, Lichtspur, Unterbodenlicht und Hupen.
// Jeden Tag andere Angebote, eins davon im Angebot. Dazu ein Glücksrad (1x am Tag gratis).
import { writeSave } from '../utils/storage.js?v=20261220043806';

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
  mythic: { name: 'Mythisch', color: '#ff3b3b' },
};

// Wie oft eine Seltenheit pro Shop-Platz gezogen wird (Prozent). Mythisch gibt es extra (siehe shopToday).
export const RARITY_ODDS = { common: 50, rare: 30, epic: 15, legend: 5 };
export const MYTHIC_CHANCE = 0.1;   // an etwa 1 von 10 Tagen ist ein mythisches Item im Shop

// color: Farbe oder 'rainbow' / 'fire' / 'storm' (bewegte Farben)
export const COSMETICS = [
  { id: 'smoke-pink', type: 'smoke', name: 'Pinker Rauch', color: '#FF2E88', price: 2500, rarity: 'common' },
  { id: 'smoke-cyan', type: 'smoke', name: 'Eisblauer Rauch', color: '#00E5FF', price: 2500, rarity: 'common' },
  { id: 'smoke-green', type: 'smoke', name: 'Gift-Rauch', color: '#39ff88', price: 3000, rarity: 'common' },
  { id: 'smoke-purple', type: 'smoke', name: 'Lila Rauch', color: '#9b5cff', price: 3000, rarity: 'rare' },
  { id: 'smoke-gold', type: 'smoke', name: 'Goldstaub', color: '#FFC83D', price: 5000, rarity: 'rare' },
  { id: 'smoke-black', type: 'smoke', name: 'Schwarzer Qualm', color: '#1a1a1f', price: 6000, rarity: 'epic' },
  { id: 'smoke-white', type: 'smoke', name: 'Schneeweiß', color: '#f4f8ff', price: 2000, rarity: 'common' },
  { id: 'smoke-orange', type: 'smoke', name: 'Papaya-Rauch', color: '#ff8a00', price: 2500, rarity: 'common' },
  { id: 'smoke-red', type: 'smoke', name: 'Roter Rauch', color: '#ff2a3a', price: 3500, rarity: 'rare' },
  { id: 'smoke-fire', type: 'smoke', name: 'Feuer-Rauch', color: 'fire', price: 9000, rarity: 'epic' },
  { id: 'smoke-ice', type: 'smoke', name: 'Frost-Rauch', color: 'ice', price: 8500, rarity: 'epic' },
  { id: 'smoke-rainbow', type: 'smoke', name: 'Regenbogen-Rauch', color: 'rainbow', price: 14000, rarity: 'legend' },
  { id: 'smoke-toxic', type: 'smoke', name: 'Säure-Wolke', color: 'toxic', price: 16000, rarity: 'legend' },
  { id: 'smoke-galaxy', type: 'smoke', name: 'Galaxie-Rauch', color: 'galaxy', price: 40000, rarity: 'mythic' },

  { id: 'trail-cyan', type: 'trail', name: 'Neon-Spur Cyan', color: '#00E5FF', price: 4000, rarity: 'common' },
  { id: 'trail-pink', type: 'trail', name: 'Neon-Spur Pink', color: '#FF2E88', price: 4000, rarity: 'common' },
  { id: 'trail-gold', type: 'trail', name: 'Goldene Spur', color: '#FFC83D', price: 7000, rarity: 'rare' },
  { id: 'trail-fire', type: 'trail', name: 'Feuerspur', color: 'fire', price: 10000, rarity: 'epic' },
  { id: 'trail-storm', type: 'trail', name: 'Blitzspur', color: 'storm', price: 12000, rarity: 'epic' },
  { id: 'trail-green', type: 'trail', name: 'Neon-Spur Grün', color: '#39ff88', price: 4000, rarity: 'common' },
  { id: 'trail-white', type: 'trail', name: 'Weiße Spur', color: '#ffffff', price: 3500, rarity: 'common' },
  { id: 'trail-purple', type: 'trail', name: 'Lila Spur', color: '#9b5cff', price: 6500, rarity: 'rare' },
  { id: 'trail-red', type: 'trail', name: 'Rote Spur', color: '#ff2a3a', price: 6500, rarity: 'rare' },
  { id: 'trail-ice', type: 'trail', name: 'Eisspur', color: 'ice', price: 11000, rarity: 'epic' },
  { id: 'trail-rainbow', type: 'trail', name: 'Regenbogen-Spur', color: 'rainbow', price: 18000, rarity: 'legend' },
  { id: 'trail-aurora', type: 'trail', name: 'Polarlicht-Spur', color: 'aurora', price: 20000, rarity: 'legend' },
  { id: 'trail-plasma', type: 'trail', name: 'Plasma-Spur', color: 'plasma', price: 50000, rarity: 'mythic' },

  { id: 'glow-cyan', type: 'glow', name: 'Unterboden Cyan', color: '#00E5FF', price: 3000, rarity: 'common' },
  { id: 'glow-pink', type: 'glow', name: 'Unterboden Pink', color: '#FF2E88', price: 3000, rarity: 'common' },
  { id: 'glow-green', type: 'glow', name: 'Unterboden Grün', color: '#39ff88', price: 3000, rarity: 'common' },
  { id: 'glow-purple', type: 'glow', name: 'Unterboden Lila', color: '#9b5cff', price: 3500, rarity: 'rare' },
  { id: 'glow-gold', type: 'glow', name: 'Unterboden Gold', color: '#FFC83D', price: 5000, rarity: 'rare' },
  { id: 'glow-white', type: 'glow', name: 'Unterboden Weiß', color: '#ffffff', price: 2500, rarity: 'common' },
  { id: 'glow-red', type: 'glow', name: 'Unterboden Rot', color: '#ff2a3a', price: 3500, rarity: 'rare' },
  { id: 'glow-fire', type: 'glow', name: 'Lava-Unterboden', color: 'fire', price: 7500, rarity: 'epic' },
  { id: 'glow-storm', type: 'glow', name: 'Gewitter-Unterboden', color: 'storm', price: 8000, rarity: 'epic' },
  { id: 'glow-rainbow', type: 'glow', name: 'Disco-Unterboden', color: 'rainbow', price: 11000, rarity: 'legend' },
  { id: 'glow-aurora', type: 'glow', name: 'Polarlicht-Unterboden', color: 'aurora', price: 15000, rarity: 'legend' },
  { id: 'glow-galaxy', type: 'glow', name: 'Galaxie-Unterboden', color: 'galaxy', price: 35000, rarity: 'mythic' },

  { id: 'horn-classic', type: 'horn', name: 'Klassik-Hupe', horn: 'classic', price: 1500, rarity: 'common' },
  { id: 'horn-beep', type: 'horn', name: 'Funk-Piepser', horn: 'beep', price: 2000, rarity: 'common' },
  { id: 'horn-truck', type: 'horn', name: 'LKW-Horn', horn: 'truck', price: 3000, rarity: 'rare' },
  { id: 'horn-clown', type: 'horn', name: 'Clown-Tröte', horn: 'clown', price: 3500, rarity: 'rare' },
  { id: 'horn-air', type: 'horn', name: 'Stadion-Fanfare', horn: 'air', price: 6000, rarity: 'epic' },
  { id: 'horn-siren', type: 'horn', name: 'Sirene', horn: 'siren', price: 8000, rarity: 'epic' },
  { id: 'horn-duck', type: 'horn', name: 'Gummi-Ente', horn: 'duck', price: 2500, rarity: 'common' },
  { id: 'horn-retro', type: 'horn', name: '8-Bit-Hupe', horn: 'retro', price: 4000, rarity: 'rare' },
  { id: 'horn-ship', type: 'horn', name: 'Schiffshorn', horn: 'ship', price: 7000, rarity: 'epic' },
  { id: 'horn-champ', type: 'horn', name: 'Siegerhymne', horn: 'champ', price: 15000, rarity: 'legend' },
  { id: 'horn-laser', type: 'horn', name: 'Laser-Kanone', horn: 'laser', price: 30000, rarity: 'mythic' },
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

// Heute im Shop: 8 Items, für alle Spieler gleich (nach Datum). Jeder Platz bekommt zufällig eine Seltenheit
// (RARITY_ODDS), die ersten 4 Plätze sind je ein Typ. Mythische Items kommen nur an seltenen Tagen als Highlight.
export function shopToday(date = new Date()) {
  const rnd = seeded('apex-shop-' + dayKey(date));
  const types = Object.keys(COS_TYPES), out = [];
  const rollRarity = () => {
    let r = rnd() * 100;
    for (const [k, w] of Object.entries(RARITY_ODDS)) { r -= w; if (r <= 0) return k; }
    return 'common';
  };
  const pick = (type, rar) => {
    const pool = COSMETICS.filter((c) => c.rarity !== 'mythic' && !out.includes(c) && (!type || c.type === type));
    const exact = pool.filter((c) => c.rarity === rar);
    const list = exact.length ? exact : pool;
    return list.length ? list[Math.floor(rnd() * list.length)] : null;
  };
  if (rnd() < MYTHIC_CHANCE) {
    const myth = COSMETICS.filter((c) => c.rarity === 'mythic');
    out.push(myth[Math.floor(rnd() * myth.length)]);
  }
  for (const t of types) if (out.length < 8 && !out.some((c) => c.type === t)) { const c = pick(t, rollRarity()); if (c) out.push(c); }
  while (out.length < 8) { const c = pick(null, rollRarity()); if (!c) break; out.push(c); }
  const order = ['mythic', 'legend', 'epic', 'rare', 'common'];
  out.sort((a, b) => order.indexOf(a.rarity) - order.indexOf(b.rarity));
  const dealPool = out.filter((c) => c.rarity !== 'mythic');
  const deal = dealPool[Math.floor(rnd() * dealPool.length)];
  return out.map((c) => ({ ...c, deal: c === deal, cost: c === deal ? Math.round(c.price * 0.7 / 50) * 50 : c.price }));
}

// Wann war ein mythisches Item zuletzt / kommt das nächste? (für die Anzeige im Shop)
export function nextMythicDays() {
  const d = new Date();
  for (let i = 1; i <= 60; i++) {
    d.setDate(d.getDate() + 1);
    if (shopToday(new Date(d)).some((c) => c.rarity === 'mythic')) return i;
  }
  return null;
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
  { label: '50', coins: 50, w: 20, color: '#2a3350' },
  { label: 'ITEM', item: 'common', w: 13, color: '#1f8fb8' },
  { label: '100', coins: 100, w: 17, color: '#2a3350' },
  { label: 'SELTEN', item: 'rare', w: 10, color: '#7a3cff' },
  { label: '250', coins: 250, w: 12, color: '#2a3350' },
  { label: 'EPISCH', item: 'epic', w: 5, color: '#e0217a' },
  { label: '500', coins: 500, w: 9, color: '#2a3350' },
  { label: 'LEGENDÄR', item: 'legend', w: 1.2, color: '#e0a400' },
  { label: '1000', coins: 1000, w: 4, color: '#2a3350' },
  { label: '2500', coins: 2500, w: 1, color: '#b07a00' },
];
export const EXTRA_SPIN_COST = 750;   // weitere Drehungen am selben Tag

export const canSpin = (save) => cosState(save).spin !== dayKey();

// Dreht: gibt Feld-Index und Gewinn zurück. Item-Felder geben ein Item dieser Seltenheit, das man noch nicht hat
// (sonst die nächst-niedrigere; hat man alles, gibt es Coins). paid = bezahlte Extra-Drehung.
export function spin(save, paid = false) {
  const c = cosState(save);
  if (!paid && c.spin === dayKey()) return null;
  const total = WHEEL.reduce((a, b) => a + b.w, 0);
  let r = Math.random() * total, idx = 0;
  for (; idx < WHEEL.length - 1; idx++) { r -= WHEEL[idx].w; if (r <= 0) break; }
  let item = null;
  if (WHEEL[idx].item) {
    const order = ['legend', 'epic', 'rare', 'common'];
    for (const rar of order.slice(order.indexOf(WHEEL[idx].item))) {
      const free = COSMETICS.filter((x) => !c.owned.includes(x.id) && x.rarity === rar);
      if (free.length) { item = free[Math.floor(Math.random() * free.length)]; break; }
    }
    if (!item) idx = WHEEL.findIndex((w) => w.coins === 1000);   // alles schon gesammelt -> Coins
  }
  if (!paid) c.spin = dayKey();
  if (item) c.owned.push(item.id);
  writeSave(save);
  return { idx, item, coins: item ? 0 : WHEEL[idx].coins };
}
