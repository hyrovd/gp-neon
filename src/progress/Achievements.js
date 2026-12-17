// Erfolge: werden nach Rennen/Käufen geprüft. Jeder Erfolg gibt einmalig Coins.
// check(save, ctx) -> true, wenn geschafft. ctx enthält Infos zum letzten Rennen (optional).
export const ACHIEVEMENTS = [
  { id: 'firstRace', name: 'Erste Ausfahrt', desc: 'Beende dein erstes Rennen', coins: 100, check: (s) => s.stats.races >= 1 },
  { id: 'firstWin', name: 'Sieger!', desc: 'Gewinne ein Rennen', coins: 500, check: (s) => s.stats.wins >= 1 },
  { id: 'wins10', name: 'Seriensieger', desc: 'Gewinne 10 Rennen', coins: 2500, check: (s) => s.stats.wins >= 10 },
  { id: 'podium5', name: 'Podest-Stammgast', desc: '5 Podestplätze', coins: 800, check: (s) => s.stats.podiums >= 5 },
  { id: 'laps50', name: 'Kilometerfresser', desc: 'Fahre 50 Runden', coins: 600, check: (s) => s.stats.laps >= 50 },
  { id: 'km500', name: 'Langstrecke', desc: 'Fahre 500 km', coins: 2000, check: (s) => s.stats.km >= 500 },
  { id: 'overtake25', name: 'Überholkünstler', desc: 'Überhole 25 Autos', coins: 700, check: (s) => s.stats.overtakes >= 25 },
  { id: 'cleanRace', name: 'Saubere Sache', desc: 'Ein Rennen ohne Crash', coins: 300, check: (s, c) => c?.finished && c.crashes === 0 },
  { id: 'fromBack', name: 'Aufholjagd', desc: 'Gewinne von ganz hinten', coins: 1500, check: (s, c) => c?.finished && c.position === 1 && c.grid === c.cars && c.cars > 5 },
  { id: 'proWin', name: 'Profi', desc: 'Gewinne auf Schwierigkeit „Profi“', coins: 3000, check: (s, c) => c?.finished && c.position === 1 && c.difficulty === 'pro' && c.cars > 5 },
  { id: 'rainWin', name: 'Regengott', desc: 'Gewinne ein Regenrennen', coins: 1200, check: (s, c) => c?.finished && c.position === 1 && c.weather === 'rain' && c.cars > 5 },
  { id: 'nightWin', name: 'Nachtschicht', desc: 'Gewinne ein Nachtrennen', coins: 1200, check: (s, c) => c?.finished && c.position === 1 && c.time === 'night' && c.cars > 5 },
  { id: 'allTracks', name: 'Weltenbummler', desc: 'Fahre auf allen 7 Strecken', coins: 1000, check: (s) => Object.keys(s.bestLaps).filter((k) => !/^(my|frc)/.test(k)).length >= 7 },
  { id: 'cars3', name: 'Sammler', desc: 'Besitze 3 Teams', coins: 800, check: (s) => s.ownedCars.filter((c) => c !== 'custom').length >= 3 },
  { id: 'carsAll', name: 'Fuhrpark-König', desc: 'Besitze alle 11 Teams', coins: 10000, check: (s) => s.ownedCars.filter((c) => c !== 'custom').length >= 11 },
  { id: 'tune10', name: 'Schrauber', desc: 'Ein Teil auf Stufe 10', coins: 300, check: (s) => maxTune(s) >= 10 },
  { id: 'tune50', name: 'Perfektionist', desc: 'Ein Teil auf Stufe 50', coins: 4000, check: (s) => maxTune(s) >= 50 },
  { id: 'builder', name: 'Konstrukteur', desc: 'Fahre dein eigenes Auto', coins: 500, check: (s) => s.selectedCar === 'custom' && s.stats.races >= 1 },
  { id: 'champion', name: 'Weltmeister', desc: 'Gewinne die Meisterschaft', coins: 5000, check: (s) => (s.trophies || 0) >= 1 },
  { id: 'streak7', name: 'Treue Seele', desc: '7 Tage hintereinander gespielt', coins: 1500, check: (s) => s.daily.streak >= 7 },
  { id: 'rich', name: 'Coin-Millionär', desc: 'Verdiene insgesamt 100.000 Coins', coins: 5000, check: (s) => s.stats.coinsEarned >= 100000 },
  { id: 'speed330', name: 'Lichtgeschwindigkeit', desc: 'Fahre über 330 km/h', coins: 600, check: (s) => (s.stats.topSpeed || 0) >= 330 },
  { id: 'pole', name: 'Pole Position', desc: 'Hol dir im Qualifying Startplatz 1', coins: 800, check: (s) => (s.stats.poles || 0) >= 1 },
  { id: 'poleWin', name: 'Start-Ziel-Sieg', desc: 'Von der Pole aus gewinnen', coins: 1200, check: (s, c) => c?.finished && c.position === 1 && c.grid === 1 && c.quali && c.cars > 5 },
  { id: 'harbor', name: 'Tunnelblick', desc: 'Gewinne auf dem Hafen-Stadtkurs', coins: 1000, check: (s, c) => c?.finished && c.position === 1 && c.track === 'harbor' && c.cars > 5 },
  { id: 'vscSurvivor', name: 'Gelbe Phase', desc: 'Beende ein Rennen mit Safety Car ohne Strafe', coins: 500, check: (s, c) => c?.finished && c.vsc && !c.penalty },
  { id: 'challenges10', name: 'Fleißig', desc: 'Schaffe 10 Tagesaufgaben', coins: 1500, check: (s) => (s.stats.challenges || 0) >= 10 },
  { id: 'license1', name: 'Fahrschüler', desc: 'Besteh eine Prüfung in der Fahrschule', coins: 300, check: (s) => Object.values(s.license || {}).some((x) => x.level >= 1) },
  { id: 'licenseGold', name: 'Super-Lizenz', desc: 'Gold in allen 4 Fahrschul-Prüfungen', coins: 3000, check: (s) => Object.values(s.license || {}).filter((x) => x.level >= 3).length >= 4 },
  { id: 'architect', name: 'Architekt', desc: 'Baue deine erste eigene Strecke', coins: 500, check: (s) => (s.customTracks || []).length >= 1 },
  { id: 'koWin', name: 'Last Man Standing', desc: 'Gewinne ein Knockout-Rennen', coins: 1500, check: (s, c) => c?.finished && c.position === 1 && c.knockout },
  { id: 'gold1', name: 'Goldrausch', desc: 'Hol eine Gold-Medaille im Zeitfahren', coins: 600, check: (s) => Object.values(s.medals || {}).some((m) => m >= 3) },
  { id: 'goldAll', name: 'Zeitjäger', desc: 'Gold auf allen 7 Strecken', coins: 5000, check: (s) => Object.values(s.medals || {}).filter((m) => m >= 3).length >= 7 },
  { id: 'nemesis', name: 'Erzfeind besiegt', desc: 'Schlag 10-mal deinen Rivalen', coins: 1000, check: (s) => (s.stats.rivalWins || 0) >= 10 },
  { id: 'dotd', name: 'Publikumsliebling', desc: 'Werde 3-mal Fahrer des Tages', coins: 600, check: (s) => (s.stats.dotd || 0) >= 3 },
  { id: 'pitRepair', name: 'Boxencrew', desc: 'Lass einen kaputten Flügel in der Box reparieren', coins: 400, check: (s) => (s.stats.repairs || 0) >= 1 },
];

function maxTune(s) {
  let m = 0;
  for (const car of Object.values(s.tuning || {})) for (const v of Object.values(car)) m = Math.max(m, v);
  return m;
}

// Neu geschaffte Erfolge zurückgeben (und als geschafft speichern)
export function checkAchievements(save, ctx) {
  const fresh = [];
  for (const a of ACHIEVEMENTS) {
    if (save.achievements[a.id]) continue;
    let ok = false;
    try { ok = a.check(save, ctx); } catch { ok = false; }
    if (ok) {
      save.achievements[a.id] = Date.now();
      fresh.push(a);
    }
  }
  return fresh;
}
