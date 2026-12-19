import { TRACK_LAYOUTS } from '../track/TrackLayouts.js?v=20261219133121';

// Kleine Streckenkarte als SVG (aus den Kontrollpunkten, weich mit Catmull-Rom → Bézier)
export function trackSvg(id, cls = '') {
  const pts = TRACK_LAYOUTS[id].points;
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const pad = 40, w = maxX - minX + pad * 2, h = maxZ - minZ + pad * 2;
  const P = pts.map(([x, z]) => [x - minX + pad, z - minZ + pad]);
  const n = P.length;
  let d = `M${P[0][0]},${P[0][1]}`;
  for (let i = 0; i < n; i++) {
    const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(0)},${c1[1].toFixed(0)} ${c2[0].toFixed(0)},${c2[1].toFixed(0)} ${p2[0]},${p2[1]}`;
  }
  return `<svg class="track-svg ${cls}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet">
    <path d="${d}" class="ts-glow"/><path d="${d}" class="ts-line"/>
    <circle cx="${P[0][0]}" cy="${P[0][1]}" r="${Math.max(w, h) * 0.025}" class="ts-start"/></svg>`;
}
