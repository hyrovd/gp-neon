// Meisterschaft: 7 Rennen auf 7 Strecken, Punkte wie in der Rennserie. Finale im Schnee.
export const CALENDAR = [
  { track: 'neonRing', time: 'day', weather: 'clear' },
  { track: 'coast', time: 'sunset', weather: 'clear' },
  { track: 'desert', time: 'day', weather: 'clear' },
  { track: 'harbor', time: 'sunset', weather: 'clear' },
  { track: 'mountain', time: 'day', weather: 'rain' },
  { track: 'city', time: 'night', weather: 'clear' },
  { track: 'polar', time: 'night', weather: 'clear' },
];

export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
export const CHAMPION_BONUS = [6000, 3000, 1500];  // Coins für Platz 1–3 der Gesamtwertung

export function newChampionship(season = 1) {
  return { season, round: 0, points: {}, results: [], done: false };
}

// Ergebnis eines Rennens eintragen. results = [{ id, position, fastest }]
export function addRound(ch, results) {
  const round = [];
  for (const r of results) {
    const pts = (POINTS[r.position - 1] || 0) + (r.fastest && r.position <= 10 ? 1 : 0);
    ch.points[r.id] = (ch.points[r.id] || 0) + pts;
    round.push({ id: r.id, position: r.position, pts });
  }
  ch.results.push(round);
  ch.round++;
  if (ch.round >= CALENDAR.length) ch.done = true;
  return round;
}

export function standings(ch) {
  return Object.entries(ch.points).sort((a, b) => b[1] - a[1]).map(([id, pts], i) => ({ id, pts, position: i + 1 }));
}
