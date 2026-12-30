import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { festeTeile } from './Villa.js?v=20261230232346';

// Klare Viertel in Apex City: Namen, Tore, Lichterketten, Fahnen und Wegweiser. Wo welcher Laden steht, sagt LAEDEN.
const T = THREE;
export const LAEDEN = [['shop', -178, 0], ['cafe', -128, 0], ['auto', -225, 0], ['disco', 178, 100], ['cafe', 40, 480], ['shop', 110, 200]];   // Art, Wunschort
export function stadtteil(x, z) {
  if (x > 640 && z > -90) return 'Hafen'; if (x < -545 && Math.abs(z) < 420) return 'F1 und Flugplatz'; if (z > 400) return 'Strand'; if (z < -775 && Math.abs(x + 190) < 170) return 'Skigebiet'; if (z < -300 && x < -70) return 'Villenviertel'; if (z < -300) return 'Berge';
  if (x > -245 && x < -103 && Math.abs(z) < 62) return 'Einkaufsstraße'; if (x >= -103 && x < 10 && z > -110 && z < 62) return 'Bankenviertel'; if (x > 95 && x < 260 && z > 30 && z < 165) return 'Casino-Meile';
  return Math.abs(x) < 310 && Math.abs(z) < 215 ? 'Innenstadt' : 'Vorstadt';
}
// Tor über der Straße: Ort (wird auf die Straße gelegt), Schrift, Farbe
const TORE = [[-184, 0, 'EINKAUFSSTRASSE', '#27c7ff'], [-116, 0, 'EINKAUFSSTRASSE', '#27c7ff'], [-84, 0, 'BANKENVIERTEL', '#e8c34a'], [116, 100, 'CASINO-MEILE', '#ff2e88'], [184, 100, 'CASINO-MEILE', '#ff2e88'], [0, 440, 'STRANDPROMENADE', '#ffb01f'], [655, -20, 'HAFEN', '#ff7a1a'], [-545, 0, 'F1 PADDOCK', '#ff2e55']];
// Lichterketten quer über die Straße: von x, bis x, z, Farben
const KETTEN = [[-178, -122, 0, ['#ffe2a0', '#ffe2a0']], [122, 178, 100, ['#ff4fa8', '#ffd23a', '#5fe0ff']]];
const FAHNEN = [[-80, 0, '#1f3f7a'], [-62, 0, '#c9a23a'], [-30, 0, '#1f3f7a'], [-14, 0, '#c9a23a']];
const ZIELE = [['Einkaufen', -150, 0, '#27c7ff'], ['Bank', -50, 0, '#e8c34a'], ['Casino', 150, 100, '#ff2e88'], ['Strand', 0, 500, '#ffb01f'], ['Hafen', 700, 0, '#ff7a1a'], ['F1 Paddock', -595, 61, '#ff2e55'], ['Skigebiet', 180, -339, '#7fd8ff']];
const WEISER = [[-200, -100], [0, 0], [100, 100], [0, 200], [200, 0], [-300, 0], [0, -345], [0, 335]];

function tafel(text, col, w, h) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); const x = c.getContext('2d'); x.fillStyle = '#0c1020'; x.fillRect(0, 0, 1024, c.height); x.strokeStyle = col; x.lineWidth = 12; x.strokeRect(10, 10, 1004, c.height - 20); x.fillStyle = '#fff'; x.shadowColor = col; x.shadowBlur = 24; x.font = `800 ${Math.round(c.height * 0.56)}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 512, c.height / 2 + 4, 940);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}

export class Stadtteile {
  constructor(L) {
    const P = this.P = L.P, C = P.city, n = C.net; this.group = new T.Group(); this.group.name = 'Stadtteile'; L.group.add(this.group); this.weg = []; this.orte = [];
    const eisen = new T.MeshStandardMaterial({ color: '#2a2f3b', roughness: 0.45, metalness: 0.6 }), bunt = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: T.DoubleSide }), birnen = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    const stelle = (x, z) => { const q = C.nearest(x, z); return q?.e ? { e: q.e, s: q.s, a: n.at(q.e, q.s, 0), w: q.e.w / 2 } : null; };
    const farbe = (g, col, k = 1) => { g = g.index ? g.toNonIndexed() : g; const c = new T.Color(col).multiplyScalar(k), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; };
    const ort = (x, z, yaw, teile, posten, extra = []) => {
      const G = new T.Group(); G.position.set(x, 0, z); G.rotation.y = yaw; for (const [m, l] of teile) if (l.length) { const q = new T.Mesh(mergeGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g))), m); q.castShadow = m !== birnen; G.add(q); } if (extra.length) G.add(...extra); this.group.add(G); this.orte.push(G);
      if (posten.length) this.weg.push(festeTeile(C, x, z, yaw, posten));
    };
    const rohr = (r, h, x, y, z) => new T.CylinderGeometry(r, r * 1.15, h, 10).translate(x, y + h / 2, z), kasten = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z);
    // Tore: Pfosten auf den Gehwegen, Tafel in 7 m Höhe (Lastwagen passen darunter)
    for (const [x, z, text, col] of TORE) {
      const q = stelle(x, z); if (!q) continue; const b = q.w + 1.5, m = new T.MeshBasicMaterial({ map: tafel(text, col, 11, 1.5), toneMapped: false }), v = new T.Mesh(new T.PlaneGeometry(11, 1.5), m), r = new T.Mesh(v.geometry, m); v.position.set(0, 7.5, 0.17); r.position.set(0, 7.5, -0.17); r.rotation.y = Math.PI;
      const ring = farbe(new T.TorusGeometry(b, 0.06, 6, 40, Math.PI).scale(1, 0.22, 1).translate(0, 8.35, 0), col, 1.8);
      ort(q.a.x, q.a.z, q.a.yaw, [[eisen, [rohr(0.17, 8.4, -b, 0, 0), rohr(0.17, 8.4, b, 0, 0), kasten(b * 2, 0.16, 0.16, 0, 8.35, 0), kasten(b * 2, 0.16, 0.16, 0, 6.65, 0), kasten(0.7, 0.5, 0.7, -b, 0.25, 0), kasten(0.7, 0.5, 0.7, b, 0.25, 0)]], [birnen, [ring]]], [[-b, 0, 0.36, 0.36], [b, 0, 0.36, 0.36]], [v, r]);
    }
    // Lichterketten
    for (const [x0, x1, z, cols] of KETTEN) {
      const q = stelle((x0 + x1) / 2, z), b = (q?.w || 6.4) + 1.6, m = (x0 + x1) / 2, st = [], li = [], po = [], N = Math.round((x1 - x0) / 12);
      for (let k = 0; k <= N; k++) { const x = x0 + (x1 - x0) * k / N - m; for (const s of [-1, 1]) if (C.isFree(x + m, z + s * b, 0.3)) { st.push(rohr(0.06, 6.6, x, 0, s * b)); po.push([x, s * b, 0.12, 0.12]); }
        for (const [dx] of k < N ? [[0], [(x1 - x0) / N]] : [[0]]) for (let i = 0; i <= 12; i++) { const t = i / 12, y = 6.5 - Math.sin(t * Math.PI) * 0.9; li.push(farbe(new T.IcosahedronGeometry(0.085, 0).translate(x + dx * t, y, -b + 2 * b * t), cols[i % cols.length], 1.9)); } }
      ort(m, z, 0, [[eisen, st], [birnen, li]], po);
    }
    // Fahnen am Bankenviertel
    { const st = [], tu = [], po = [], z = 0; for (const [x, , col] of FAHNEN) for (const s of [-1, 1]) { const b = 8; if (!C.isFree(x, z + s * b, 0.3)) continue; st.push(rohr(0.06, 7, x + 50, 0, s * b)); po.push([x + 50, s * b, 0.12, 0.12]); tu.push(farbe(new T.PlaneGeometry(0.95, 3, 1, 4).translate(x + 50.55, 5.2, s * b), col)); } ort(-50, z, 0, [[eisen, st], [bunt, tu]], po); }
    // Wegweiser: jedes Schild zeigt wirklich in die Richtung
    const brett = {}; for (const [x, z] of WEISER) {
      let p = null; for (let r = 9; r < 20 && !p; r++) for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const X = x + a * r * 0.95, Z = z + b * r * 0.95; if (C.isFree(X, Z, 0.7) && C.sample(C.roadF, X, Z) < -0.8 && !C.waterAt(X, Z)) { p = [X, Z]; break; } } if (!p) continue;
      const ex = ZIELE.filter((q) => Math.hypot(q[1] - x, q[2] - z) > 60).sort((a, b) => Math.hypot(a[1] - x, a[2] - z) - Math.hypot(b[1] - x, b[2] - z)).slice(0, 5).flatMap(([text, tx, tz, col], k) => {
        brett[text] ||= [1, -1].map((s) => { const c = document.createElement('canvas'); c.width = 512; c.height = 96; const u = c.getContext('2d'); u.fillStyle = '#12308a'; u.beginPath(); if (s > 0) { u.moveTo(0, 0); u.lineTo(462, 0); u.lineTo(512, 48); u.lineTo(462, 96); u.lineTo(0, 96); } else { u.moveTo(512, 0); u.lineTo(50, 0); u.lineTo(0, 48); u.lineTo(50, 96); u.lineTo(512, 96); } u.fill(); u.fillStyle = col; u.fillRect(s > 0 ? 0 : 494, 0, 18, 96); u.fillStyle = '#fff'; u.font = '800 56px system-ui'; u.textAlign = 'center'; u.textBaseline = 'middle'; u.fillText(text, 256, 51, 400); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return new T.MeshStandardMaterial({ map: t, roughness: 0.6, alphaTest: 0.5 }); });
        const G = new T.Group(), g = this.brettG ||= new T.PlaneGeometry(1.9, 0.36).translate(0.95, 0, 0.09), h = this.brettH ||= new T.PlaneGeometry(1.9, 0.36).rotateY(Math.PI).translate(0.95, 0, -0.09); G.add(new T.Mesh(g, brett[text][0]), new T.Mesh(h, brett[text][1])); G.position.y = 3.5 - k * 0.42; G.rotation.y = Math.atan2(-(tz - p[1]), tx - p[0]); return [G]; });
      ort(p[0], p[1], 0, [[eisen, [rohr(0.07, 3.8, 0, 0, 0), new T.SphereGeometry(0.13, 12, 8).translate(0, 3.85, 0)]]], [[0, 0, 0.13, 0.13]], ex);
    }
  }
  update(cam, weg) { for (const G of this.orte) G.visible = !weg && Math.hypot(G.position.x - cam.x, G.position.z - cam.z) < 340; }
  dispose() { for (const f of this.weg.reverse()) f(); }
}
