import * as T from 'three';
import { hill, SKI_ORT } from './Ski.js?v=20261231131609';

// Alles, was mit Höhe zu tun hat: Berge zu Fuß hochlaufen, von Dächern fallen, Aufzüge auf die Hochhäuser.
const ST = 8;
// Höhe des Berges unter einem Punkt (wie das gezeichnete Gelände). 0 = flach, null = Wasser
export function landHoch(C, x, z) {
  const f = C.hs; if (!f) return 0;
  if (z < -932) { const h = C.stadion ? hill(x - SKI_ORT.x, z - SKI_ORT.z) : -1; return h > -0.03 ? Math.max(0, h) : null; }
  if (z > -322) return 0; const n = Math.round(Math.sqrt(f.length)) - 1, H = n * ST / 2, a = (x + H) / ST, b = (z + H) / ST, i = Math.floor(a), j = Math.floor(b); if (i < 0 || j < 0 || i >= n || j >= n) return 0;
  const u = a - i, v = b - j, o = j * (n + 1) + i, p = f[o], q = f[o + 1], r = f[o + n + 1], s = f[o + n + 2]; return Math.max(0, u + v < 1 ? p + u * (q - p) + v * (r - p) : s + (1 - u) * (r - s) + (1 - v) * (q - s));
}
// Schritt zu Fuß auf Berg und Dach. true = erledigt, false = normaler Boden mit Wänden
export function schrittHoch(K, ph, dt, roofAt) {
  const P = K.P, C = P.city, p = ph.position; if (!C.hs || P.indoor || P.tuer?.aktiv) { K.sturz = null; K.steil = 0; return false; }
  const zurueck = () => { p.x = K.lastX; p.z = K.lastZ; ph.velocity.x *= 0.3; ph.velocity.z *= 0.3; }, dach = () => roofAt(C, p.x, p.z);
  if (K.sturz) {   // freier Fall: Wände halten auf, unten kommt der Aufprall
    const s = K.sturz; if (Math.max(dach(), landHoch(C, p.x, p.z) || 0) > p.y + 0.5) zurueck(); s.v -= 15 * dt; s.t += dt; p.y += s.v * dt; const u = Math.max(dach(), landHoch(C, p.x, p.z) || 0);
    if (p.y <= u) { p.y = u; K.sturz = null; K.aufprall(s.y - u, C.waterAt?.(p.x, p.z) && u < 1); } return true;
  }
  if (C.inTunnel?.(p.x, p.z, 2) && p.y < 3) { K.steil = 0; return false; }
  const t = landHoch(C, p.x, p.z), fall = () => { K.sturz = { y: p.y + (K.jy || 0), v: K.vy > 0 ? K.vy : 0, t: 0 }; p.y += K.jy || 0; K.jy = 0; K.vy = 0; K.standOn = 0; };
  if (p.y > (t || 0) + 1.5) {   // auf einem Dach (oder über einer Klippe)
    const u = Math.max(dach(), t || 0); if (u > p.y + 1) zurueck(); else if (u < p.y - 1) fall(); else p.y = u; K.steil = 0; return true;
  }
  let nah = t || 0; for (const [a, b] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) nah = Math.max(nah, landHoch(C, p.x + a, p.z + b) || 0);
  if (nah < 0.6 && p.z > -930) { K.steil = 0; return false; }
  if (t === null || p.z > -930 && C.waterAt?.(p.x, p.z)) { zurueck(); return true; }
  for (const [a, b] of [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) if (p.z > -930 && dach() > 0 && roofAt(C, p.x + a, p.z + b) > nah + 4) { zurueck(); return true; }   // Haus am Hang
  if (t - p.y > 1.8 && Math.hypot(p.x - K.lastX, p.z - K.lastZ) < 1) { zurueck(); return true; }
  const w = Math.hypot(p.x - K.lastX, p.z - K.lastZ); K.steil = (K.steil || 0) + ((w > 0.005 ? (t - p.y) / w : 0) - (K.steil || 0)) * Math.min(1, dt * 6); p.y = t; return true;
}

// Aufzüge: Tür unten am Hochhaus, Häuschen oben auf dem Dach
export class Aufzuege {
  constructor(L) {
    this.L = L; this.P = L.P; const C = this.P.city, G = this.group = new T.Group(); G.name = 'Aufzuege'; this.liste = []; if (!C.hs || !C.plan) return;
    const frei = (x, z) => C.isFree(x, z, 0.7) && !C.waterAt?.(x, z), E = [...C.plan.towers].filter((t) => !t[5] && t[4] > 50).sort((a, b) => b[4] - a[4]);
    for (const [x, z, w, d] of E) {
      if (this.liste.length >= 7) break; if (this.liste.some((q) => Math.hypot(q.x - x, q.z - z) < 130)) continue; let q = null;
      for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { for (const s of [0, 0.25, -0.25]) { const wx = x + a * (w / 2) + b * s * w, wz = z + b * (d / 2) + a * s * d, sx = wx + a * 1.5, sz = wz + b * 1.5; if (frei(sx, sz) && frei(sx + a, sz + b)) { q = { x, z, sx, sz, wx, wz, yaw: Math.atan2(a, b) }; break; } } if (q) break; } if (!q) continue;
      let o = null; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const ox = x + i * w * 0.11, oz = z + j * d * 0.11, y = C.roofAt(ox, oz); let eben = 0; for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2], [3, 0], [0, 3]]) eben = Math.max(eben, Math.abs(C.roofAt(ox + a, oz + b) - y)); const k = y - eben * 12 - Math.hypot(i, j) * 0.4; if (!o || k > o.k) o = { ox, oz, y, k, eben }; }
      if (!o || o.eben > 1 || o.y < 40) continue; Object.assign(q, o); this.liste.push(q);
    }
    const m = new T.MeshStandardMaterial({ color: '#5b626d', roughness: 0.45, metalness: 0.7 }), h = new T.MeshStandardMaterial({ color: '#c3cad3', roughness: 0.3, metalness: 0.85 }), be = new T.MeshStandardMaterial({ color: '#a9a59b', roughness: 0.9 }), teil = (g, mat, x, y, z, w, hh, d) => { const q = new T.Mesh(new T.BoxGeometry(w, hh, d), mat); q.position.set(x, y + hh / 2, z); q.castShadow = q.receiveShadow = true; g.add(q); }, c = document.createElement('canvas'); c.width = 256; c.height = 64; const k = c.getContext('2d'); k.fillStyle = '#0f1420'; k.fillRect(0, 0, 256, 64); k.fillStyle = '#ffd77a'; k.font = '800 40px system-ui'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText('▲ DACH ▲', 128, 34); const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; const sm = new T.MeshBasicMaterial({ map: tx, toneMapped: false });
    const tuer = (g, z) => { teil(g, m, 0, 0, z, 2.3, 2.75, 0.3); for (const s of [1, -1]) teil(g, h, s * 0.46, 0.04, z + 0.14, 0.88, 2.2, 0.08); const q = new T.Mesh(new T.PlaneGeometry(1.7, 0.42), sm); q.position.set(0, 2.5, z + 0.17); g.add(q); };
    for (const q of this.liste) { const u = new T.Group(); tuer(u, 0.05); u.position.set(q.wx, 0, q.wz); u.rotation.y = q.yaw; const o = new T.Group(); teil(o, be, 0, 0, -1.3, 2.7, 2.9, 2.6); tuer(o, 0.05); o.position.set(q.ox, q.y, q.oz); o.rotation.y = q.yaw; q.u = u; q.o = o; q.hx = q.ox + Math.sin(q.yaw) * 1.3; q.hz = q.oz + Math.cos(q.yaw) * 1.3; G.add(u, o); }
    L.group.add(G);
  }
  action(p) {
    const C = this.P.crew; if (C.mode !== 'foot' || C.sturz) return null;
    for (const q of this.liste) {
      if (p.y < 3 && Math.hypot(p.x - q.sx, p.z - q.sz) < 1.8) return { text: 'Mit dem Aufzug aufs Dach', go: () => this.L.fade(() => { this.#oben(q); this.P.banner('GANZ OBEN', `${Math.round(q.y)} Meter hoch. Pass auf, dass du nicht runterfällst!`, 3); }) };
      if (Math.abs(p.y - q.y) < 2 && Math.hypot(p.x - q.hx, p.z - q.hz) < 1.8) return { text: 'Mit dem Aufzug runter', go: () => this.L.fade(() => this.#hin(q.sx, 0, q.sz, q.yaw)) };
    }
    return null;
  }
  // oben ein Stück vor der Tür ankommen (bis 3 m, solange das Dach eben ist), sonst klebt die Kamera am Häuschen
  #oben(q) { const s = Math.sin(q.yaw), c = Math.cos(q.yaw); let w = 1.3; for (let d = 1.6; d <= 3.01; d += 0.2) { if (Math.abs(this.P.city.roofAt(q.ox + s * (d + 0.8), q.oz + c * (d + 0.8)) - q.y) > 0.4) break; w = d; } this.#hin(q.ox + s * w, q.y, q.oz + c * w, q.yaw); }
  // Häuschen auf dem Dach: Kästen in seiner eigenen Richtung, für die Kamera (innen) und zum Laufen (stoss)
  innen(x, y, z) { for (const q of this.liste) { const a = x - q.ox, b = z - q.oz; if (Math.abs(a) > 5 || Math.abs(b) > 5 || y < q.y - 0.2 || y > q.y + 3.1) continue; const s = Math.sin(q.yaw), c = Math.cos(q.yaw), lx = a * c - b * s, lz = a * s + b * c; if (Math.abs(lx) < 1.5 && lz > -2.75 && lz < 0.35) return true; } return false; }
  stoss(p, r) {
    for (const q of this.liste) {
      const a = p.x - q.ox, b = p.z - q.oz; if (Math.abs(a) > 5 || Math.abs(b) > 5 || Math.abs(p.y - q.y) > 2) continue; const s = Math.sin(q.yaw), c = Math.cos(q.yaw); let lx = a * c - b * s, lz = a * s + b * c; const w = [lx + 1.35 + r, 1.35 + r - lx, lz + 2.6 + r, 0.2 + r - lz], m = Math.min(...w); if (m <= 0) continue;
      const i = w.indexOf(m); if (i === 0) lx -= m; else if (i === 1) lx += m; else if (i === 2) lz -= m; else lz += m; p.x = q.ox + lx * c + lz * s; p.z = q.oz - lx * s + lz * c;
    }
  }
  #hin(x, y, z, yaw) { const C = this.P.crew; C.walker.physics.reset(new T.Vector3(x, y, z), yaw); C.lastX = x; C.lastZ = z; C.jy = C.vy = 0; C.camYaw = yaw; C.camFirst = true; }
  update(c) { for (const q of this.liste) { const d = Math.hypot(q.x - c.x, q.z - c.z); q.u.visible = d < 160; q.o.visible = d < 260; } }
  draw(x, H, k, yaw) { x.font = '9px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (const q of this.liste) { x.save(); x.translate((q.sx + H) * k, (q.sz + H) * k); x.rotate(-(Math.PI + yaw)); x.fillText('🏙️', 0, 0); x.restore(); } }
}
