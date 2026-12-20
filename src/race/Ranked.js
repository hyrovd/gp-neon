// Ranked: Rennen gegen Bots, die mit deinem Rang immer stärker werden.
// Rang-Punkte (RP): gute Platzierung = Punkte dazu, schlechte = Punkte weg. 100 RP = eine Stufe höher.
// Die Bot-Stärke kann man NICHT auswählen – sie hängt nur vom Rang ab.
import { TRACK_LAYOUTS } from '../track/TrackLayouts.js?v=20261220221030';

export const RANK_TIERS = [
  { id: 'bronze', name: 'Bronze', color: '#c77b45' },
  { id: 'silver', name: 'Silber', color: '#b9c3cf' },
  { id: 'gold', name: 'Gold', color: '#f2c14e' },
  { id: 'platinum', name: 'Platin', color: '#4fd1c5' },
  { id: 'diamond', name: 'Diamant', color: '#7aa8ff' },
  { id: 'champion', name: 'Champion', color: '#ff2e88' },
];
const DIVS = 3, PER_DIV = 100;
export const RANK_STEPS = (RANK_TIERS.length - 1) * DIVS + 1;   // 16 Stufen (Champion hat keine Unterstufen)
export const RANKED_OPPONENTS = 7;
export const RANKED_LAPS = 3;

export function rankedState(save) {
  return (save.ranked ||= { rp: 0, best: 0, played: 0, wins: 0, streak: 0 });
}

// Stufe 0 (Bronze I) bis 15 (Champion)
export function rankOf(rp) {
  const step = Math.min(RANK_STEPS - 1, Math.floor(Math.max(0, rp) / PER_DIV));
  const tierIdx = Math.min(RANK_TIERS.length - 1, Math.floor(step / DIVS));
  const tier = RANK_TIERS[tierIdx];
  const div = tier.id === 'champion' ? 0 : (step % DIVS) + 1;
  const into = rp - step * PER_DIV;
  return {
    step, tier, div,
    name: tier.name + (div ? ' ' + ['I', 'II', 'III'][div - 1] : ''),
    into: Math.max(0, into),                       // Punkte in dieser Stufe
    need: step === RANK_STEPS - 1 ? null : PER_DIV, // bis zur nächsten Stufe (Champion: offen)
  };
}

// Bot-Stärke je Stufe: Tempo am Limit, Fehler, Angriffslust
export function rankedBots(step) {
  const k = step / (RANK_STEPS - 1);
  return {
    pace: 0.82 + 0.195 * Math.pow(k, 0.9),   // Bronze I 0.82 … Champion ~1.015 (schneller als "Profi")
    mistakes: 0.7 - 0.68 * k,                  // Bronze: viele Fehler, Champion: fast keine
    aggression: 0.3 + 0.65 * k,
  };
}
export const botStrengthPct = (step) => Math.round(rankedBots(step).pace * 100);

// RP für eine Platzierung (Feld = Spieler + Bots). Höhere Ränge: weniger Gewinn, mehr Verlust.
export function rpChange(pos, field, step) {
  const k = step / (RANK_STEPS - 1);
  const mid = (field + 1) / 2;
  if (pos === 1) return Math.round(38 - 10 * k);
  if (pos <= 3) return Math.round((pos === 2 ? 26 : 18) - 8 * k);
  if (pos < mid) return Math.round(9 - 6 * k);
  // untere Hälfte: Bronze verliert kaum etwas (Einsteiger sollen nicht frustriert werden)
  const worst = Math.round(6 + 24 * k);
  return -Math.max(1, Math.round(worst * (pos - mid + 1) / (field - mid + 1)));
}

// Coins zusätzlich zur normalen Rennprämie: höhere Ränge zahlen mehr
export const rankedBonus = (pos, step) => (pos <= 3 ? Math.round((4 - pos) * 40 * (1 + step / 5)) : 0);

// Nächstes Ranked-Rennen: zufällige Strecke (keine eigenen), Bedingungen wie bei der Strecke
export function nextRankedTrack(lastId) {
  const ids = Object.entries(TRACK_LAYOUTS).filter(([id, t]) => !t.custom && id !== lastId && id !== 'followerCity').map(([id]) => id);
  return ids[Math.floor(Math.random() * ids.length)] || 'neonRing';
}

// Ergebnis eintragen -> was sich geändert hat (für die Anzeige)
// pos = Platz beim Überfahren der Ziellinie; Strafsekunden kosten je 1 RP (statt Plätze),
// damit ein Sieg auf der Strecke nie Minus-RP gibt
export function applyRankedResult(save, pos, field, penalty = 0) {
  const st = rankedState(save);
  const before = rankOf(st.rp);
  const base = rpChange(pos, field, before.step);
  const d = base > 0 ? Math.max(1, base - Math.round(penalty)) : base - Math.round(penalty);
  st.rp = Math.max(0, st.rp + d);
  st.played++;
  if (pos === 1) st.wins++;
  st.streak = pos <= 3 ? Math.max(1, st.streak + 1) : 0;
  st.best = Math.max(st.best, st.rp);
  const after = rankOf(st.rp);
  return { d, pos, penalty: Math.round(penalty), before, after, up: after.step > before.step, down: after.step < before.step, coins: rankedBonus(pos, before.step) };
}
