// Anonymer Besucherzähler für die öffentliche Version (GitHub). Es werden nur Zahlen hochgezählt:
// "Besuche" bei jedem Start, "Spieler" einmal pro Gerät, "Rennen" pro beendetem Rennen. Keine Namen, keine Daten.
import { PUBLIC } from '../brand.js?v=20261224110211';
const BASE = 'https://abacus.jasoncameron.dev', NS = 'apexrush-gpneon-2';   // -2: am 23.12.2026 neu bei 0 gestartet (vorher haben Tests mitgezählt)
// Auf dem eigenen Rechner (Tests, start.command) wird nichts gezählt
const LOCAL = /^(localhost|127\.|192\.168\.|10\.|\[::1\])/.test(location.hostname);
const hit = (k) => fetch(`${BASE}/hit/${NS}/${k}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);

export function countVisit() {
  if (!PUBLIC || LOCAL) return;
  setTimeout(() => {            // kurz warten: falls die Seite sich gerade auf eine neue Version umlädt, nicht doppelt zählen
    hit('visits');
    try {
      if (!localStorage.getItem('apexrush.counted2')) { localStorage.setItem('apexrush.counted2', '1'); hit('players'); }
    } catch {}
  }, 2500);
}

export function countRace() { if (PUBLIC && !LOCAL) hit('races'); }

export async function getCounts() {
  if (!PUBLIC) return null;
  const get = (k) => fetch(`${BASE}/get/${NS}/${k}`).then((r) => (r.ok ? r.json() : r.status === 404 ? { value: 0 } : null)).then((j) => j && Math.max(0, Number(j?.value) || 0)).catch(() => null);
  const [players, visits, races] = await Promise.all([get('players'), get('visits'), get('races')]);
  return players == null && visits == null ? null : { players: players || 0, visits: visits || 0, races: races || 0 };
}
