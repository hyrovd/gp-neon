import * as THREE from 'three';
import { writeSave } from '../utils/storage.js?v=20261230110113';
import { buildStreetCar } from './StreetCar.js?v=20261230110113';

// Läden in der Stadt: Karte im Café, Schuhe und Kleidung bei VOLT Sports, Ausstellung im Autohaus. Bezahlt wird mit Coins.
const T = THREE;
export const WARE = [
  { id: 's1', art: 'schuhe', name: 'Volt Runner Weiß', preis: 40, farbe: '#f4f6fa' }, { id: 's2', art: 'schuhe', name: 'Volt Runner Rot', preis: 50, farbe: '#e0243f' },
  { id: 's3', art: 'schuhe', name: 'Neon Jump', preis: 80, farbe: '#3dff9a' }, { id: 's4', art: 'schuhe', name: 'Gold Edition', preis: 160, farbe: '#e8b93a' },
  { id: 'o1', art: 'oben', name: 'Hoodie Nacht', preis: 60, farbe: '#1c2030', trim: '#27e7ff' }, { id: 'o2', art: 'oben', name: 'Trikot Sonne', preis: 60, farbe: '#ffb01f', trim: '#ffffff' },
  { id: 'o3', art: 'oben', name: 'Jacke Blitz', preis: 110, farbe: '#2a4bff', trim: '#ffe23a' }, { id: 'o4', art: 'oben', name: 'Trainer Weiß-Gold', preis: 150, farbe: '#f1efe8', trim: '#d9a93a' },
  { id: 'h1', art: 'hose', name: 'Jogger Grau', preis: 40, farbe: '#7d848f' }, { id: 'h2', art: 'hose', name: 'Jeans Blau', preis: 45, farbe: '#2f5488' },
  { id: 'h3', art: 'hose', name: 'Cargo Oliv', preis: 60, farbe: '#59613f' }, { id: 'h4', art: 'hose', name: 'Trainer Schwarz', preis: 70, farbe: '#14161c' },
];
const KARTE = [{ id: 'kakao', icon: '☕', name: 'Kakao', preis: 2 }, { id: 'croissant', icon: '🥐', name: 'Croissant', preis: 3 }, { id: 'smoothie', icon: '🥤', name: 'Smoothie', preis: 4 }, { id: 'kuchen', icon: '🍰', name: 'Erdbeerkuchen', preis: 5 }];
const ARTEN = [['schuhe', 'Schuhe', '👟'], ['oben', 'Oberteile', '🧥'], ['hose', 'Hosen', '👖']];
const tag = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
const preisVon = (w) => (WARE[(tag() * 5) % WARE.length] === w ? Math.round(w.preis * 0.7) : w.preis);

// gekaufte und angezogene Sachen auf das Aussehen der Figur legen
export function angezogen(save) {
  const an = save.life?.an || {}, o = {}, w = (a) => WARE.find((q) => q.id === an[a]);
  if (w('schuhe')) o.shoes = w('schuhe').farbe; if (w('oben')) { o.shirt = w('oben').farbe; o.trim = w('oben').trim; } if (w('hose')) o.pants = w('hose').farbe; return o;
}

export class Laden {
  constructor(L) {
    this.L = L; this.g = L.P.game; const el = this.el = document.createElement('div'); el.className = 'laden hidden'; L.P.el.appendChild(el);
    el.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); b.blur(); if (b.dataset.zu != null) { this.g.audio.click(); this.zu(); } else if (b.dataset.ess) this.#essen(b.dataset.ess); else if (b.dataset.ware) this.#ware(b.dataset.ware); };
    for (const n of ['pointerdown', 'touchstart']) el.addEventListener(n, (e) => e.stopPropagation(), { passive: true });
  }
  auf(art) { this.art = art; const p = this.L.P.crew.walker.physics.position; this.ort = [p.x, p.z]; this.el.classList.remove('hidden'); document.body.classList.add('handy-auf'); this.L.welt?.zeige(false); document.body.classList.add('handy-auf'); this.#malen(); }
  zu() { if (!this.art) return; this.art = null; this.el.classList.add('hidden'); document.body.classList.remove('handy-auf'); }
  // Wer weggeht, schließt das Fenster
  update() { if (!this.art) return; const p = this.L.P.crew.walker.physics.position; if (!this.L.inside || Math.hypot(p.x - this.ort[0], p.z - this.ort[1]) > 1.2) this.zu(); }
  #malen() {
    const s = this.g.save, oben = this.el.querySelector('.ld-liste')?.scrollTop || 0, kauf = s.life?.kauf || [], an = s.life?.an || {}, muenze = (n) => `<span class="ld-preis"><i></i>${n}</span>`;
    const koerper = this.art === 'cafe'
      ? `<div class="ld-reihe">${KARTE.map((k) => `<button data-ess="${k.id}" ${s.coins < k.preis ? 'disabled' : ''}><em>${k.icon}</em><b>${k.name}</b>${muenze(k.preis)}</button>`).join('')}</div>`
      : ARTEN.map(([a, n, icon]) => `<h4>${n}</h4><div class="ld-reihe">${WARE.filter((w) => w.art === a).map((w) => { const da = kauf.includes(w.id), p = preisVon(w), aktiv = an[a] === w.id; return `<button data-ware="${w.id}" class="${aktiv ? 'an' : ''}" ${!da && s.coins < p ? 'disabled' : ''}>${!da && p < w.preis ? '<u>Angebot</u>' : ''}<em style="background:linear-gradient(135deg, ${w.farbe} 62%, ${w.trim || w.farbe} 62%)">${icon}</em><b>${w.name}</b>${da ? `<span class="ld-da">${aktiv ? 'Ausziehen' : 'Anziehen'}</span>` : muenze(p)}</button>`; }).join('')}</div>`).join('');
    this.el.innerHTML = `<div class="ld-kopf"><b>${this.art === 'cafe' ? 'Café' : 'VOLT Sports'}</b><span class="ld-preis"><i></i>${s.coins.toLocaleString('de-DE')}</span><button data-zu aria-label="Schließen">✕</button></div><div class="ld-liste">${koerper}</div>`; this.el.querySelector('.ld-liste').scrollTop = oben;
  }
  #essen(id) { const k = KARTE.find((q) => q.id === id); if (!k || this.g.save.coins < k.preis) return; this.g.wallet.add(-k.preis, k.name); this.zu(); this.L.eat('LECKER!', k.name); }
  #ware(id) {
    const s = this.g.save, w = WARE.find((q) => q.id === id), l = s.life = { ...(s.life || {}) }; l.kauf = [...(l.kauf || [])]; l.an = { ...(l.an || {}) };
    if (!l.kauf.includes(id)) { const p = preisVon(w); if (s.coins < p) return; l.kauf.push(id); l.an[w.art] = id; this.g.wallet.add(-p, w.name); this.g.audio.coin?.(); } else { if (l.an[w.art] === id) delete l.an[w.art]; else l.an[w.art] = id; this.g.audio.click(); }
    writeSave(s); this.L.anziehen(); this.#malen();
  }
  dispose() { this.zu(); this.el.remove(); }
}

// Autohaus: Wagen auf Drehtellern, Beratung am Tresen
export function autohaus(L, R, { G, W, D, H, px, box, mat, glow, act, sofa, plant }) {
  const gelaende = [['coupe', '#ffb400', -W * 0.55, -D * 0.36], ['suv', '#2f3d33', W * 0.55, -D * 0.36], ['sedan', '#7a1f2b', -W * 0.55, -D * 0.76], ['coupe', '#2a6bff', W * 0.55, -D * 0.76]];
  for (const [kind, farbe, x, z] of gelaende) {
    const p = new T.Mesh(new T.CylinderGeometry(2.75, 2.85, 0.16, 48), mat('#23262e', { roughness: 0.3, metalness: 0.4 })); p.position.set(x, 0.08, z); p.receiveShadow = true; G.add(p);
    const ring = new T.Mesh(new T.TorusGeometry(2.78, 0.035, 8, 56).rotateX(Math.PI / 2), glow('#ff8a2a', 1.8)); ring.position.set(x, 0.17, z); G.add(ring);
    const t = new T.Group(); t.position.set(x, 0.17, z); t.rotation.y = x; const m = buildStreetCar(kind, { primary: farbe, glow: '#ffffff' }); t.add(m.root); G.add(t); R.spin.push(t); R.solids.push({ x0: x - 1.9 + px, x1: x + 1.9 + px, z0: z - 1.9, z1: z + 1.9, low: true, h: 1.3 });
    box(x - 2, x + 2, z - 0.08, z + 0.08, 0.06, glow('#f4f8ff', 1.7), { y: H - 0.1, deco: true });
  }
  box(-W, W, -D + 0.02, -D + 0.08, H, mat('#2b303b', { roughness: 0.6 }), { deco: true }); box(-W, W, -D + 0.08, -D + 0.1, 0.08, glow('#ff8a2a', 1.6), { y: H * 0.72, deco: true });
  box(-1.6, 1.6, -D + 1.5, -D + 2.2, 1.05, mat('#f1f2f4', { roughness: 0.3 })); box(-1.65, 1.65, -D + 1.45, -D + 2.25, 0.05, mat('#3a3f4a', { roughness: 0.2 }), { y: 1.05, deco: true }); box(-1.6, 1.6, -D + 2.2, -D + 2.22, 0.06, glow('#ff8a2a', 1.6), { y: 0.3, deco: true });
  R.people.add(0, -D + 0.9, 0, 'type', 'clerk'); R.people.add(1.5, -D * 0.52, -1, null, 'guest', { walk: [[1.2, -D * 0.55], [-1.2, -D * 0.55], [-0.6, -D * 0.2], [1, -D * 0.2]] }); plant(-W + 0.6, -0.8); plant(W - 0.6, -0.8);
  const g = L.P.game, menue = (v) => () => { if (L.P.duo && !L.P.duo.left) return L.say('Autos kaufen geht nur allein', ''); g.heimOrt = 'auto'; g.menueVonStadt(v); };
  act(-0.9, -D + 3, 1.2, 'F1-Autos kaufen', menue('cars')); act(0.9, -D + 3, 1.2, 'Neon GT verbessern', menue('gtshop'));
}
