// Anonymer Besucherzähler für die öffentliche Version (GitHub). Es werden nur Zahlen hochgezählt:
// "Besuche" bei jedem Start, "Spieler" einmal pro Gerät, "Rennen" pro beendetem Rennen. Keine Namen, keine Daten.
import { PUBLIC } from '../brand.js?v=20261220045309';
const BASE = 'https://abacus.jasoncameron.dev', NS = 'apexrush-gpneon';
const hit = (k) => fetch(`${BASE}/hit/${NS}/${k}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);

export function countVisit() {
  if (!PUBLIC) return;
  setTimeout(() => {            // kurz warten: falls die Seite sich gerade auf eine neue Version umlädt, nicht doppelt zählen
    hit('visits');
    try {
      if (!localStorage.getItem('apexrush.counted')) { localStorage.setItem('apexrush.counted', '1'); hit('players'); }
    } catch {}
  }, 2500);
}

export function countRace() { if (PUBLIC) hit('races'); }

export async function getCounts() {
  if (!PUBLIC) return null;
  const get = (k) => fetch(`${BASE}/get/${NS}/${k}`).then((r) => (r.ok ? r.json() : null)).then((j) => Math.max(0, Number(j?.value) || 0)).catch(() => null);
  const [players, visits, races] = await Promise.all([get('players'), get('visits'), get('races')]);
  return players == null && visits == null ? null : { players: players || 0, visits: visits || 0, races: races || 0 };
}
