import * as THREE from 'three';
import { TRACK_LAYOUTS } from './TrackLayouts.js?v=20261224121652';

// Eigene Strecken aus dem Strecken-Editor: prüfen, Start-Gerade finden, als Layout anmelden.

export const MAX_CUSTOM = 6;
export const BUILTIN_TRACKS = Object.keys(TRACK_LAYOUTS);   // vor dem Anmelden eigener Strecken merken

// Landschaften, die man wählen kann (Theme wird von einer eingebauten Strecke übernommen)
export const SCENERIES = {
  park: { name: 'Park', from: 'neonRing' },
  coast: { name: 'Küste', from: 'coast' },
  desert: { name: 'Wüste', from: 'desert' },
  mountain: { name: 'Berge', from: 'mountain' },
  city: { name: 'Stadt', from: 'city' },
  polar: { name: 'Winter', from: 'polar' },
};

const RULES = { minLen: 1100, maxLen: 5200, minRadius: 18, minGap: 56, straight: 340 };

// Kurve abtasten: Punkte alle ~4 m, dazu Krümmungsradius pro Punkt
function sampleCurve(points, step = 4) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
  const len = curve.getLength();
  const n = Math.max(40, Math.round(len / step));
  const pts = [];
  for (let i = 0; i < n; i++) {
    const p = curve.getPointAt(i / n);
    pts.push([p.x, p.z]);
  }
  const k = 2;   // Radius über ±8 m
  const radius = pts.map((b, i) => {
    const a = pts[(i - k + n) % n], c = pts[(i + k) % n];
    const ab = Math.hypot(b[0] - a[0], b[1] - a[1]), bc = Math.hypot(c[0] - b[0], c[1] - b[1]), ca = Math.hypot(a[0] - c[0], a[1] - c[1]);
    const area = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
    return area < 1e-6 ? 1e6 : (ab * bc * ca) / (4 * area);
  });
  return { curve, len, pts, radius, ds: len / n };
}

// Prüft eine Strecke. Ergebnis: { ok, len, minRadius, problems: [...], bad: Set(Indizes der Problemstellen), start }
export function analyze(points) {
  const out = { ok: false, len: 0, minRadius: 0, problems: [], bad: new Set(), close: [] };
  if (points.length < 4) { out.problems.push('Setze mindestens 4 Punkte'); return out; }
  const sm = sampleCurve(points);
  const { pts, radius, len, ds } = sm;
  const n = pts.length;
  out.len = len;
  out.minRadius = Math.min(...radius);
  out.sample = sm;
  if (len < RULES.minLen) out.problems.push(`Zu kurz: ${Math.round(len)} m (mind. ${RULES.minLen} m)`);
  if (len > RULES.maxLen) out.problems.push(`Zu lang: ${Math.round(len)} m (max. ${RULES.maxLen} m)`);
  radius.forEach((r, i) => { if (r < RULES.minRadius) out.bad.add(i); });
  if (out.bad.size) out.problems.push('Kurve zu eng (rot markiert)');
  // Abstand zwischen Streckenteilen, die entlang der Strecke weit auseinander liegen
  const skip = Math.ceil(170 / ds);
  const grid = new Map(), cell = RULES.minGap;
  const key = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  pts.forEach((p, i) => { const k2 = key(p[0], p[1]); if (!grid.has(k2)) grid.set(k2, []); grid.get(k2).push(i); });
  let tooClose = false;
  for (let i = 0; i < n; i += 2) {
    const [x, z] = pts[i];
    const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      for (const j of grid.get(`${cx + a},${cz + b}`) || []) {
        const along = Math.min(Math.abs(i - j), n - Math.abs(i - j));
        if (along < skip) continue;
        if (Math.hypot(pts[j][0] - x, pts[j][1] - z) < RULES.minGap) { out.bad.add(i); out.bad.add(j); tooClose = true; }
      }
    }
  }
  if (tooClose) out.problems.push('Streckenteile zu nah beieinander oder gekreuzt');
  // Start-Gerade: Stelle, an der es von -160 m bis +180 m möglichst gerade ist
  const back = Math.round(160 / ds), fwd = Math.round(180 / ds);
  let best = -1, bestR = 0;
  const minR = (i) => { let m = 1e9; for (let k2 = -back; k2 <= fwd; k2++) m = Math.min(m, radius[(i + k2 + n) % n]); return m; };
  for (let i = 0; i < n; i += 3) { const r = minR(i); if (r > bestR) { bestR = r; best = i; } }
  out.start = best;
  out.startRadius = bestR;
  if (bestR < 260) out.problems.push(`Es fehlt eine Start-Gerade (ca. ${RULES.straight} m fast gerade)`);
  out.ok = out.problems.length === 0;
  return out;
}

// Fertiges Layout: Kurve neu in gleichmäßige Punkte zerlegen, beginnend an der Start-Geraden
export function buildLayout(track) {
  // Daten können aus einer Spielstand-Datei kommen: streng prüfen
  if (!Array.isArray(track.points) || track.points.length > 60 || !track.points.every((p) => Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v) && Math.abs(v) < 5000))) return null;
  track = { ...track, name: String(track.name || 'Eigene Strecke').replace(/[<>&"'`]/g, '').slice(0, 22) || 'Eigene Strecke' };
  const a = analyze(track.points);
  if (!a.ok) return null;
  const { pts } = a.sample;
  const n = pts.length;
  const every = Math.max(1, Math.round(45 / a.sample.ds));
  const points = [];
  for (let k = 0; k < n; k += every) {
    const p = pts[(a.start + k) % n];
    points.push([Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]);
  }
  const sc = SCENERIES[track.scenery] || SCENERIES.park;
  const theme = { ...(TRACK_LAYOUTS[sc.from]?.theme || {}) };
  return {
    name: track.name, short: track.name.slice(0, 12), custom: true, theme,
    width: 14, wallDistance: 21, laps: 3, wing: 0, points,
  };
}

// Alle gespeicherten eigenen Strecken als 'my1'… anmelden (alte Anmeldungen entfernen)
export function registerCustomTracks(save) {
  for (const id of Object.keys(TRACK_LAYOUTS)) if (TRACK_LAYOUTS[id].custom && id.startsWith('my')) delete TRACK_LAYOUTS[id];
  if (!Array.isArray(save.customTracks)) save.customTracks = [];
  save.customTracks = save.customTracks.filter((t) => t && typeof t.id === 'string' && /^my[a-z0-9]{1,20}$/.test(t.id)).slice(0, MAX_CUSTOM);
  for (const t of save.customTracks) {
    try {
      const l = buildLayout(t);
      if (l) TRACK_LAYOUTS[t.id] = l;
    } catch { /* kaputte Strecke überspringen */ }
  }
}

// Zufällige, gültige Strecke erzeugen
export function randomTrack(seed = Math.random()) {
  let s = Math.floor(seed * 2 ** 31) || 1;
  const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  for (let tries = 0; tries < 300; tries++) {
    const half = 180 + rnd() * 140;
    const cz = 260 + rnd() * 160;
    const pts = [[-half, 0], [0, 0], [half, 0]];
    const count = 7 + Math.floor(rnd() * 8);
    let r = 300;
    for (let i = 0; i < count; i++) {
      const ang = (-40 + (260 * (i + 0.5)) / count + (rnd() - 0.5) * 14) * Math.PI / 180;
      r = Math.max(130, Math.min(540, r + (rnd() - 0.5) * 420));
      pts.push([Math.round(Math.cos(ang) * r * 1.25), Math.round(cz + Math.sin(ang) * r)]);
    }
    if (analyze(pts).ok) return pts;
  }
  return [[-250, 0], [0, 0], [250, 0], [420, 120], [380, 330], [0, 420], [-380, 330], [-420, 120]];
}

// Freunde-Modus: Strecke des Hosts bei allen anmelden. Die ID hängt vom Inhalt ab,
// damit eine geänderte Strecke nie mit einer alten verwechselt wird.
export function registerSharedTrack(data) {
  if (!data || typeof data !== 'object') return null;
  const scenery = Object.prototype.hasOwnProperty.call(SCENERIES, data.scenery) ? data.scenery : 'park';
  const clean = { name: data.name, scenery, points: data.points };
  const layout = buildLayout(clean);
  if (!layout) return null;
  let h = 5381;
  for (const [x, z] of clean.points) h = ((h * 33) ^ Math.round(x * 7 + z * 13)) >>> 0;
  const id = 'frc' + h.toString(36);
  layout.shared = true;
  TRACK_LAYOUTS[id] = layout;
  return { id, custom: { name: layout.name, scenery, points: clean.points } };
}
