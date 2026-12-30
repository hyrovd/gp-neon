import * as THREE from 'three';

// Was den Einbruch cooler macht: Münze werfen (lenkt Wachleute ab), knapp durch den Laser, Goldregen am Tresor und Stil-Punkte am Ende.
const ZEIT = { juwelier: 180, bank: 240, casino: 300 }, WURF = 9;
let glanz = null;
const glanzBild = () => { if (glanz) return glanz; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,214,120,1)'); g.addColorStop(0.35, 'rgba(255,170,50,.45)'); g.addColorStop(1, 'rgba(255,140,20,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return (glanz = new THREE.CanvasTexture(c)); };

export class Stil {
  constructor(C) {
    this.C = C; this.P = C.p; this.G = new THREE.Group(); C.room.add(this.G);
    const gold = new THREE.MeshStandardMaterial({ color: '#ffc94a', metalness: 0.75, roughness: 0.28, emissive: '#6b4300', emissiveIntensity: 0.5 });
    this.m = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.014, 14), gold); this.m.visible = false; this.G.add(this.m);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd77a', transparent: true, depthWrite: false })); this.ring.visible = false; this.G.add(this.ring);
    this.N = 70; this.regen = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 10), gold, this.N); this.regen.frustumCulled = false; this.regen.visible = false; this.G.add(this.regen); this.R = []; this.O = new THREE.Object3D();
    this.licht = new THREE.Sprite(new THREE.SpriteMaterial({ map: glanzBild(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 })); this.licht.visible = false; this.G.add(this.licht);
    const b = this.el = document.createElement('button'); b.type = 'button'; b.className = 'coup-muenze hidden'; b.innerHTML = '<i></i><b></b><kbd>G</kbd>'; this.zahl = b.querySelector('b');
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.werfen(); }); this.P.el.appendChild(b);
    this.key = (e) => { if (e.code === 'KeyG' && !e.repeat && !this.P.game.paused && !/^(INPUT|TEXTAREA)$/.test(e.target?.tagName || '')) this.werfen(); }; addEventListener('keydown', this.key);
    this.neu();
  }
  neu() { this.muenzen = 3; this.maxSus = 0; this.knapp = 0; this.alarm = false; this.flug = null; this.kreuz = new Map(); this.m.visible = false; }
  // nur in der Halle und solange alles ruhig ist
  get darf() { const C = this.C, P = this.P; if (!C.inside || C.alarm || C.safe || this.flug || this.muenzen < 1 || P.over || P.crew.busy || P.cine.locked || P.duo?.talk >= 0) return false; return C.local(P.crew.walker.physics.position)[1] > C.zA + 0.2; }

  frei(x, z) { const C = this.C, X = x + C.place.x, Z = z + C.place.z, W = C.place.w / 2 - 1.1; return Math.abs(x) < W && z < -0.7 && z > C.zA + 0.7 && !C.solids.some((b) => !b.off && X > b.x0 - 0.3 && X < b.x1 + 0.3 && Z > b.z0 - 0.3 && Z < b.z1 + 0.3); }
  werfen() {
    if (!this.darf) return; const C = this.C, K = this.P.crew, [x, z] = C.local(K.walker.physics.position), a = K.camYaw, s = Math.sin(a), c = Math.cos(a); let r = WURF; while (r > 1.5 && !this.frei(x + s * r, z + c * r)) r -= 0.25;
    if (r <= 1.5) return this.P.banner('ZU ENG', 'Wirf die Münze in den Raum hinein', 1.4);
    this.muenzen--; this.flug = { x, z, X: x + s * r, Z: z + c * r, t: 0, d: 0.35 + r * 0.05 }; this.P.duo?.send('muenze', +this.flug.X.toFixed(2), +this.flug.Z.toFixed(2)); this.P.game.audio.click();
  }
  net(t, a) { if (t !== 'muenze') return false; const x = +a[0], z = +a[1]; const C = this.C; if (Number.isFinite(x) && Number.isFinite(z) && Math.abs(x) < C.place.w / 2 && z < 0 && z > C.zA) this.landet(x, z); return true; }   // nur grob prüfen: der Werfer hat schon genau geprüft, und gerundet läge sie sonst manchmal knapp „außerhalb“
  // Klimpern: der nächste Wachmann in der Nähe geht nachsehen (das rechnet nur der Host)
  landet(x, z) {
    const C = this.C, D = this.P.duo; this.m.visible = true; this.m.rotation.set(0, 0, 0); this.m.position.set(x, 0.05, z); this.ring.position.set(x, 0.06, z); this.ringT = 0; this.ring.visible = true; this.liegt = 6; this.P.game.audio.coin?.();
    if (C.alarm || D && !D.host) return;
    const g = C.guards.filter((q) => !(q.down > 0) && Math.hypot(q.x - x, q.z - z) < 14).sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z))[0];
    if (g) { g.such = { x, z, t: 3.2, n: 0 }; g.hear = Math.max(g.hear, 0.4); this.P.banner('KLIMPER!', 'Wachmann: „Hm? Was war das?“', 1.6); }
  }

  // knapp am Laser vorbei: durchgelaufen, und gleich danach geht er an
  laser(l, x, z, f, an) {
    const C = this.C, da = z < C.zA && z > C.zB && Math.abs(x - l.x) < 0.38, k = this.kreuz.get(l);
    if (da) { if (!k) this.kreuz.set(l, Math.sign(x - l.x) || 1); return; }
    if (!k) return; this.kreuz.delete(l); if (C.alarm || this.C.ein.dunkel || an || Math.sign(x - l.x) === k || (1 - f) * l.per > 0.55) return;
    this.knapp++; this.P.cine.slow(0.3, 0.8); this.P.banner('HAARSCHARF!', 'Der Laser geht genau hinter dir an', 1.5); this.P.game.audio.click();
  }
  // Tresor geht auf: goldenes Licht, Münzen kullern heraus
  gold() {
    const C = this.C; this.goldT = 0; this.licht.position.set(C.vx, 1.5, C.zB - 1.1); this.licht.visible = this.regen.visible = true;
    this.R = Array.from({ length: this.N }, () => ({ x: C.vx + (Math.random() - 0.5) * 1.3, y: 0.4 + Math.random() * 1.8, z: C.zB - 0.5, vx: (Math.random() - 0.5) * 1.6, vy: 0.6 + Math.random() * 2, vz: 0.7 + Math.random() * 2.2, w: 1.1 + Math.random() * 0.6, r: Math.random() * 6, s: 6 + Math.random() * 9 }));
  }
  #goldTick(dt) {
    if (this.goldT == null) return; const t = this.goldT += dt, O = this.O; this.licht.material.opacity = Math.min(1, t * 1.2) * Math.max(0, 1 - Math.max(0, t - 4) / 4) * 0.8; this.licht.scale.setScalar(3 + Math.min(1, t) * 1.8 + Math.sin(t * 5) * 0.1);
    this.R.forEach((p, i) => { if (t > p.w) { p.vy -= 9.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.s * dt; if (p.y < 0.03) { p.y = 0.03; if (p.vy < -1) { p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; p.s *= 0.5; } else { p.vy = p.vx = p.vz = p.s = 0; p.r = 0; } } } O.position.set(p.x, p.y, p.z); O.rotation.set(p.r, i, 0); O.scale.setScalar(t > p.w ? 1 : 0.0001); O.updateMatrix(); this.regen.setMatrixAt(i, O.matrix); }); this.regen.instanceMatrix.needsUpdate = true;
    if (t > 9) { this.goldT = null; this.licht.visible = false; }
  }
  update(dt, film) {
    const C = this.C; if (C.alarm) this.alarm = true; if (C.inside) this.maxSus = Math.max(this.maxSus, C.sus); const f = this.flug;
    if (f && !film) { f.t += dt; const u = Math.min(1, f.t / f.d); this.m.visible = true; this.m.position.set(f.x + (f.X - f.x) * u, 1.35 * (1 - u) + Math.sin(u * Math.PI) * 1.1 + 0.05, f.z + (f.Z - f.z) * u); this.m.rotation.set(f.t * 22, 0, f.t * 9); if (u >= 1) { this.flug = null; this.landet(f.X, f.Z); } }
    if (this.ring.visible) { this.ringT += dt; this.ring.scale.setScalar(0.3 + this.ringT * 3.2); this.ring.material.opacity = Math.max(0, 0.8 - this.ringT); if (this.ringT > 0.8) this.ring.visible = false; }
    if (this.liegt > 0 && (this.liegt -= dt) <= 0 && !this.flug) this.m.visible = false;
    this.#goldTick(dt);
    const an = C.inside && !C.alarm && !C.safe && !film && !this.P.over && C.local(this.P.crew.walker.physics.position)[1] > C.zA + 0.2, q = an ? this.muenzen : -1; if (q !== this.stand) { this.stand = q; this.el.classList.toggle('hidden', !an); this.el.classList.toggle('leer', q === 0); this.zahl.textContent = q; }
  }

  // Am Ende: Punkte, Note und ein kleiner Bonus (höchstens ein Viertel der Beute)
  ergebnis(beute) {
    const C = this.C, L = [['Kein Alarm', !this.alarm], ['Kaum gesehen', this.maxSus < 0.35], ['Schnell', C.time < (ZEIT[C.c.id] || 240)], ['Alles mitgenommen', C.taken >= C.c.bags], ['Haarscharf am Laser vorbei', this.knapp > 0]], n = L.filter((q) => q[1]).length;
    return { L, n, note: ['D', 'C', 'B', 'A', 'S', 'S+'][n], bonus: Math.round(beute * 0.05 * n) };
  }
  html(e) { return `<div class="coup-stil"><b class="n${e.n}">${e.note}</b><span>${e.L.map(([t, ok]) => `<em class="${ok ? 'ok' : ''}">${ok ? '✓' : '–'} <i>${t}</i></em>`).join('')}</span><small><i>Stil-Bonus</i> +${e.bonus}</small></div>`; }
  dispose() { removeEventListener('keydown', this.key); this.el.remove(); this.regen.dispose(); }
}
