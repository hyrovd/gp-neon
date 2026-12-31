import { Tuer, blatt, zimmerBereit } from './Tuer.js?v=20261231131609';
import * as THREE from 'three';
import { buildBag, buildFigure } from './Figure.js?v=20261231131609';
import { Flight } from './Flight.js?v=20261231131609';
import { buildBank, buildCasino, buildStore } from './Venue.js?v=20261231131609';
import { halle } from './Halle.js?v=20261231131609';
import { tresorDeko } from './Tresor.js?v=20261231131609';
import { Passanten } from './Viertel.js?v=20261231131609';
import { writeSave } from '../utils/storage.js?v=20261231131609';
import { fotoAn, fotoLaden } from '../utils/foto.js?v=20261231131609';
import { innenFertig, innenStoff } from './Raeume.js?v=20261231131609';
import { Einbruch } from './Einbruch.js?v=20261231131609';
import { Stil } from './Stil.js?v=20261231131609';

// "Der große Coup": hinfahren, hineinlaufen, Kameras + Laser ausweichen, Tresor knacken, Taschen holen, mit dem Hubschrauber fliehen.
// Die Räume liegen direkt im Gebäude (Außenhülle wird ausgeblendet, solange man drin ist). Keine Waffen, keine Verletzten.
// Raum-Koordinaten: Tür bei z = 0, nach innen negativ, x = links/rechts.

export const COUPS = [
  { id: 'juwelier', name: 'Juwelier', icon: '💎', cams: 2, lasers: 2, stops: 3, bags: 3, value: 90, stars: 3, floor: '#3a3446', wall: '#d9cfc0' },
  { id: 'bank', name: 'Bank', icon: '🏦', cams: 3, lasers: 3, stops: 4, bags: 5, value: 160, stars: 3, floor: '#b9ad98', wall: '#e9e2d0' },
  { id: 'casino', name: 'Casino', icon: '🎰', cams: 5, lasers: 4, stops: 5, bags: 7, value: 250, stars: 4, floor: '#7a1830', wall: '#2f6a5e' },
];
// Schwierigkeit: frei wählbar. Leicht = wenig Polizei und wenig Geld, Extrem = sehr viel von beidem.
// money = Geld-Faktor, stars = Sterne dazu, delay = Sekunden, bis die Wache ausrückt, lock = Sekunden, bis der offene Tresor Alarm meldet
export const DIFFS = [
  { id: 'leicht', name: 'Leicht', icon: '🟢', money: 0.5, stars: -1, cams: -1, lasers: -1, on: 0.45, see: 0.55, guard: 1.25, stops: -1, zone: 1.3, delay: 12, lock: 30, plane: false },
  { id: 'mittel', name: 'Mittel', icon: '🟡', money: 1, stars: 0, cams: 0, lasers: 0, on: 0.55, see: 0.75, guard: 1.5, stops: 0, zone: 1, delay: 8, lock: 22, plane: false },
  { id: 'schwer', name: 'Schwer', icon: '🟠', money: 2.2, stars: 1, cams: 1, lasers: 1, on: 0.58, see: 0.8, guard: 1.6, stops: 0, zone: 0.88, delay: 5.5, lock: 16, plane: true },
  { id: 'extrem', name: 'Extrem', icon: '🔴', money: 4, stars: 2, cams: 2, lasers: 1, on: 0.62, see: 0.92, guard: 1.8, stops: 1, zone: 0.76, delay: 5, lock: 11, plane: true },
];
export const moneyOf = (lvl, diff) => Math.round(COUPS[lvl].value * DIFFS[diff].money / 5) * 5;
const HI = 5.2;   // Raumhöhe
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Coup {
  constructor(p, level, diff = 1) {
    this.p = p; this.level = level; this.diff = diff; const c0 = COUPS[level - 1], d = this.d = DIFFS[diff];
    this.c = { ...c0, cams: Math.max(1, Math.min(5, c0.cams + d.cams - (c0.id === 'juwelier' && d.cams > 0 ? 1 : 0))), lasers: Math.max(1, Math.min(5, c0.lasers + d.lasers)), stops: Math.max(2, c0.stops + d.stops), value: moneyOf(level - 1, diff), stars: Math.max(2, Math.min(6, c0.stars + d.stars)) };
    this.card = false; this.open = this.c.id !== 'juwelier'; this.vaultN = this.c.id === 'casino' ? 'Lagerraum' : 'Tresor'; this.staff = () => true; this.diamond = 0; this.lockT = null; this.noise = 0; this.launched = 0; this.station = p.city.station; this.station?.open(0); this.place = p.city.places[this.c.id];
    this.lockS = this.d.lock + [0, 8, 16][level - 1]; this.delayS = this.d.delay + [0, 4, 13][level - 1]; this.phase = 'fahren'; this.inside = false; this.sus = 0; this.taken = 0; this.alarm = false; this.time = 0; this.hold = 0;
    this.group = new THREE.Group(); this.group.name = 'Coup'; p.game.scene.add(this.group);
    this.#room(); this.#marker(); this.#ui(); this.leute = new Passanten(this); this.#ereignis(); this.ein = new Einbruch(this); this.stil = new Stil(this);
    { const L = [...this.lights, this.hemi], frei = () => !this.inside && !p.tuer && !p.over && !this.gone; zimmerBereit(p, { raum: this.room, lampen: L, weiter: frei, licht: (an) => { if (!frei()) return; if (an) this.#lamps(true); else this.#lamps(false); this.room.visible = an || !!this.spaeht; } }).then(() => { this.raumFertig = true; }); }
    // Auto steht so, dass die Fahrt zum Ziel nach vorn losgeht (auf der richtigen Spur)
    { const n = p.city.net, ph = p.player.physics, a = n.nearest(ph.position.x, ph.position.z), q = n.at(a.e, a.s), s = (this.place.x - q.x) * q.dx + (this.place.z - q.z) * q.dz > 0 ? 1 : -1, o = n.at(a.e, a.s, -2.6 * s); ph.reset(new THREE.Vector3(o.x, 0, o.z), q.yaw + (s > 0 ? 0 : Math.PI)); p.player.syncVisual(0); }
    p.crew.escape = d.plane ? 'plane' : 'heli';
    this.#intro();
  }
  // Jedes Mal ist etwas anders. Zu zweit würfeln beide mit derselben Startzahl, damit es bei beiden gleich ist
  #ereignis() {
    const D = this.p.duo, n = D ? Math.floor(Number(D.go) || 0) % 997 : Math.floor(Math.random() * 997), k = ['normal', 'andersrum', 'besuch', 'kamera', 'andrang'][n % (this.open ? 5 : 4)], P = this.people, g = this.guards[0]; this.ev = k;
    if (k === 'andersrum') for (const q of this.guards) { const L = [...q.path].reverse(), v = L.reduce((m, a, i) => (a[1] > L[m][1] ? i : m), 0); q.path = [...L.slice(v + 1), ...L.slice(0, v + 1)]; q.x = q.path[0][0]; q.z = q.path[0][1]; }   // fängt so an, dass er zuletzt an der Tür vorbeikommt
    if (k === 'kamera' && this.cams[0]) { this.cams[0].off = true; this.cams[0].cone.visible = false; this.cams[0].g.children[1].visible = false; }
    if (k === 'besuch') { let b = 0; g.path.forEach((q, i) => { if (i && q[1] > (b ? g.path[b][1] : -99)) b = i; }); g.visit = { i: b, t: 15, at: [g.path[b][0] - 1.1, g.path[b][1] - 0.5] }; if (P) P.add(...g.visit.at, Math.atan2(1.1, 0.5), 'talk', 'guest', { suit: true }); }
    if (k === 'andrang') for (const [i, q] of (this.c.id === 'bank' ? [[-6, -3.2], [-3.2, -3.8], [-6.6, -6.4], [9.4, -4], [11.8, -4.6], [12.4, -7.4], [-12.6, -5.3]] : [[-2, -3.8], [8, -4.4], [9, -8.4], [-3.4, -11.6], [1.4, -11.8]]).entries()) P.add(...q, i * 1.7, [null, 'talk', 'drink'][i % 3], 'guest');
    this.tipp = { andersrum: 'Der Wachmann läuft heute andersherum!', besuch: this.open ? 'Heute kommt Besuch: Der Wachmann wird abgelenkt.' : 'Der Wachmann telefoniert heute länger.', kamera: 'Eine Kamera ist heute kaputt!', andrang: 'Heute ist viel los: In der Menge fällst du weniger auf.' }[k];
  }
  // Beute in Coins
  get loot() { return this.taken * this.c.value + (this.diamond ? this.c.value * 2 : 0); }
  get carries() { return this.taken + (this.diamond ? 1 : 0); }

  // ------------------------------------------------------------ Filmszenen
  #intro() {
    const duo = this.p.duo; this.mine = 0; this.talkCd = 0;
    const P = this.p, K = P.cine, pl = this.place, st = this.station, c = new THREE.Vector3(pl.x, 5, pl.z), say = (a, b) => () => P.banner(a, b, 2.7);
    const car0 = P.player; car0.frozen = true;
    K.play({ lock: true, duo: true, end: () => { car0.frozen = false; P.banner(`${this.c.icon} ${this.c.name.toUpperCase()}`, duo && !duo.host ? `${duo.name} fährt. Zusammen holt ihr mehr!` : 'Fahr hin und parke dein Fluchtauto nah am Eingang', 4); this.ein.plan(); }, shots: [
      { t: 3.1, start: say(`DER GROSSE COUP`, `${this.c.icon} ${this.c.name} · ${this.d.name} · bis zu ${this.c.bags * this.c.value + (this.c.id === 'juwelier' ? this.c.value * 2 : 0)} Coins`), cam: (u, o) => { o.pos.set(c.x - 18 + u * 13, 2.6 + u * 4, c.z + 24 - u * 2.5); o.look.set(c.x, 5.2, c.z); o.fov = 58; } },
      { t: 2.6, start: say('DIE WACHE', 'Sie schläft noch. Beim Alarm rücken sie von hier aus!'), cam: (u, o) => { o.pos.set(st.gx - 34 + u * 7, 10 - u * 3, st.z + 38 - u * 5); o.look.set(st.gx - 12, 4, st.z); o.fov = 44; } },
      ...(this.d.plane && P.crew.plane ? [{ t: 2.6, start: say('DEIN FLUCHTWEG', 'Ein Flugzeug wartet draußen am Flugplatz'), cam: (u, o) => { const q = P.crew.plane.physics.position; o.pos.set(q.x + 13 - u * 3, 2.2 + u * 1.5, q.z - 15 + u * 5); o.look.set(q.x, 1.6, q.z); o.fov = 44; } }] : []),
    ] });
  }
  #alarmFilm(why) {
    const P = this.p, st = this.station, X = st.gx, Z = st.z;
    P.cine.play({ lock: true, end: () => { P.banner('ALARM!', this.inside ? `${why} Nimm die Beute und raus!` : 'Die Polizei rückt aus. Weg hier!', 2.8); }, shots: [
      ...(this.inside ? [{ t: 1.5, k: 0.5, start: () => P.banner('ALARM!', why, 2.4), cam: (u, o) => { const w = P.crew.walker.physics, q = w.position, f = w.forward; o.pos.set(q.x + f.x * (1.9 - u * 0.5) + f.z * 0.5, q.y + 1.45, q.z + f.z * (1.9 - u * 0.5) - f.x * 0.5); o.look.set(q.x, q.y + 1.55, q.z); o.fov = 48 - u * 8; o.roll = 0.06; } }] : []),
      ...(this.inside && this.open ? [{ t: 1.7, k: 0.45, cam: (u, o) => { const a = this.world(this.place.w * 0.28 - u * 2, this.zA + 2.2), b = this.world(-this.place.w * 0.08, -2.5), y = this.room.position.y; o.pos.set(a.x, y + 2.5 - u * 0.5, a.z); o.look.set(b.x, y + 0.9, b.z); o.fov = 58; o.roll = -0.04; } }] : []),
      { t: 1.2, k: 0.8, out: true, cam: (u, o) => { o.pos.set(X - 24 + u * 2, 2, Z + 14); o.look.set(X - 34, 5 + u, Z); o.fov = 50 - u * 8; } },
      { t: 1.7, k: 1, out: true, cam: (u, o) => { o.pos.set(X + 3, 0.9, Z + 19 - u * 6); o.look.set(X - 1, 2.1, Z - 6); o.fov = 48; } },
    ] });
  }
  #safeFilm() {
    const P = this.p, a = this.world(this.vx, this.zB), y = this.room.position.y; this.stil.gold();
    P.cine.play({ lock: true, end: () => { P.crew.walker.object.visible = true; P.banner(`${this.vaultN.toUpperCase()} OFFEN!`, this.alarm ? 'Der Alarm läuft schon. Schnapp dir was und raus!' : `Noch ist es still. In ${Math.round(this.lockT ?? 0)} s meldet das Zeitschloss Alarm!`, 3.2); }, shots: [
      { t: 1.4, k: 1, tick: (dt) => { this.wheel.rotation.z -= dt * 5; }, cam: (u, o) => { o.pos.set(a.x - 1.3 + u * 0.4, y + 1.9, a.z + 1.9); o.look.set(a.x, y + 1.75, a.z); o.fov = 42; } },
      { t: 2.2, k: 0.8, start: () => { P.crew.walker.object.visible = false; }, skip: () => { P.crew.walker.object.visible = true; }, cam: (u, o) => { o.pos.set(a.x + 1.0 - u * 1.2, y + 0.7 + u * 0.8, a.z + 4.0 - u * 2.2); o.look.set(a.x + u * 0.8, y + 1.5, a.z - 2); o.fov = 52; } },
    ] });
  }

  get door() { return this.doorV ||= new THREE.Vector3(this.place.x, 0, this.place.z + 1.4); }
  world(x, z) { return new THREE.Vector3(this.place.x + x, 0, this.place.z + z); }
  local(v) { return [v.x - this.place.x, v.z - this.place.z]; }

  // ------------------------------------------------------------ Räume
  #room() {
    const { w, d } = this.place, c = this.c, G = this.room = new THREE.Group(), W = w / 2 - 0.6, D = d - 0.6, zA = this.zA = -D * 0.46, zB = this.zB = -D * 0.7, gx = this.gx = -W * 0.62, vx = this.vx = W * 0.6;
    G.position.set(this.place.x, 0.1, this.place.z); G.visible = false; this.group.add(G);
    this.fotos = fotoLaden('innen', this.p.game.settings.data.graphics.quality); this.wandF = { bank: 'marmorhell', juwelier: 'stuck', casino: 'blumenstoff' }[c.id];   // Fotos für alle Oberflächen, Wände je Haus
    const S = this.solids = [], mat = (col, o) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.7, ...o }), wall = innenStoff(mat(c.wall), this.wandF), gold = mat('#d8b25a', { metalness: 0.8, roughness: 0.28 }), dark = innenStoff(mat('#2b2f38', { roughness: 0.4, metalness: 0.5 }), 'stahl');
    const box = (x0, x1, z0, z1, h, m, o = {}) => { const q = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, h, z1 - z0), m); q.position.set((x0 + x1) / 2, (o.y || 0) + h / 2, (z0 + z1) / 2); q.receiveShadow = true; G.add(q); if (!o.deco) { const s = { x0: x0 + this.place.x, x1: x1 + this.place.x, z0: z0 + this.place.z, z1: z1 + this.place.z, low: h < 2 }; S.push(s); q.userData.s = s; } return q; };
    // Boden mit Fliesen, Decke mit Lichtern
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'); x.fillStyle = c.floor; x.fillRect(0, 0, 128, 128); x.fillStyle = 'rgba(255,255,255,.1)'; x.fillRect(0, 0, 64, 64); x.fillRect(64, 64, 64, 64);
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w / 4, d / 4); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.25, metalness: 0.1 })); fl.position.set(0, 0.02, -d / 2); G.add(fl); this.floor = fl;
    const ce = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2), innenStoff(mat('#d8d4cc', { emissive: '#8d8a84', emissiveIntensity: 0.12 }), 'decke')); ce.position.set(0, HI, -d / 2); ce.material.shadowSide = THREE.DoubleSide; G.add(ce);
    const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2, 1.7), toneMapped: false }); for (let a = -W + 4; a < W - 2; a += 7) for (const b of [-D * 0.12, -D * 0.33, -D * 0.58, -D * 0.86]) box(a - 1, a + 1, b - 0.25, b + 0.25, 0.06, lampM, { y: HI - 0.08, deco: true });
    const L = this.lights = [new THREE.PointLight('#ffe9c8', 90, 34, 1.6), new THREE.PointLight('#ffe9c8', 60, 26, 1.6)]; L[0].position.set(this.place.x, 4.4, this.place.z - D * 0.23); L[1].position.set(this.place.x + vx * 0.4, 4.4, this.place.z - D * 0.72);
    this.hemi = new THREE.HemisphereLight('#fff4e4', '#6a5c50', 0); this.group.add(...L, this.hemi); this.#lamps(false);   // Lampen bleiben in der Szene (nur dunkel), sonst ruckelt es beim Betreten
    // Wände
    // vorn, hinten (Notausgang) und links im Gang (Hintertür) mit echten Türöffnungen
    const loch = (x0, x1, z0, z1, h) => { box(x0, x1, z0, z1, HI - h - 0.02, wall, { y: h + 0.02, deco: true }); box(x0, x1, z0, z1, 0.02, dark, { deco: true }); const s = { x0: x0 + this.place.x, x1: x1 + this.place.x, z0: z0 + this.place.z, z1: z1 + this.place.z }; S.push(s); return s; }, hx = -w / 2 + 5, mz = (zA + zB) / 2, tl = (bw, bh, x, y, z, ry, o) => { const b = blatt(bw, bh, o); b.position.set(x, y, z); b.rotation.y = ry; return b; }, GLAS = { farbe: '#8a6d2f', glas: '#8fc4e8', breit: 2 }, ROT = { farbe: '#b3241f', glas: '#8d99a8' };
    box(-W - 0.6, -1.5, -0.3, 0.1, HI, wall); box(1.5, W + 0.6, -0.3, 0.1, HI, wall); box(-W - 0.6, hx - 0.7, -d, -D, HI, wall); box(hx + 0.7, W + 0.6, -d, -D, HI, wall); box(-W - 0.6, -W, -D, mz - 0.65, HI, wall); box(-W - 0.6, -W, mz + 0.65, 0, HI, wall); box(W, W + 0.6, -D, 0, HI, wall);
    const X = this.place.x, Z = this.place.z, gasse = { x: X + hx, y: 0.02, z: Z - d - 0.03, yaw: Math.PI }, hinten = tl(1.3, 2.35, X + hx, 0.02, Z - d - 0.08, Math.PI, ROT), vorne = tl(3, 3.5, X, 0.02, Z + 0.31, 0, GLAS); this.tuerA = [vorne, hinten]; this.group.add(vorne, hinten);
    const iv = tl(3, 3.5, 0, 0.02, -0.1, 0, GLAS), ih = tl(1.3, 2.35, -W - 0.25, 0.02, mz, -Math.PI / 2, ROT), in_ = tl(1.3, 2.35, hx, 0.02, -D - 0.2, Math.PI, ROT); G.add(iv, ih, in_);
    this.tueren = {
      vorn: { a: { x: X, y: 0.02, z: Z + 0.262, yaw: 0 }, i: { x: X, y: 0.12, z: Z + 0.262, yaw: 0 }, w: 2.9, h: 3.45, blattA: vorne, blattI: iv, schloss: loch(-1.5, 1.5, -0.3, 0.1, 3.5) },
      hinten: { a: gasse, i: { x: X - W - 0.35, y: 0.12, z: Z + mz, yaw: -Math.PI / 2 }, w: 1.25, h: 2.33, blattA: hinten, blattI: ih, schloss: loch(-W - 0.6, -W, mz - 0.65, mz + 0.65, 2.35) },
      not: { a: gasse, i: { x: X + hx, y: 0.12, z: Z - D - 0.35, yaw: Math.PI }, w: 1.25, h: 2.33, blattA: hinten, blattI: in_, schloss: loch(hx - 0.7, hx + 0.7, -d, -D, 2.35) },
    };
    box(-W, gx - 1.5, zA - 0.2, zA + 0.2, HI, wall); box(gx + 1.5, W, zA - 0.2, zA + 0.2, HI, wall);
    box(-W, vx - 1.5, zB - 0.25, zB + 0.25, HI, dark); box(vx + 1.5, W, zB - 0.25, zB + 0.25, HI, dark);
    for (const s of [-1, 1]) box(s * (W - 0.05) - 0.05, s * (W - 0.05) + 0.05, -D, 0, 0.3, gold, { deco: true });
    for (const s of [-1, 1]) box(s * 1.6 - 0.1, s * 1.6 + 0.1, -0.36, -0.28, 3.6, gold, { deco: true }); box(-1.7, 1.7, -0.36, -0.28, 0.14, gold, { y: 3.52, deco: true });
    // Einrichtung im Saal
    const mid = zA / 2;
    this.HI = HI; const kit = { box, mat, gold, dark, W, D, zA, zB };
    if (c.id === 'casino') buildCasino(this, kit); else if (c.id === 'bank') buildBank(this, kit);
    else this.#jeweller(box, mat, gold, dark, W, zA);
    buildStore(this, kit); this.hz = -D + 1.1;
    {   // Hinterausgang im hintersten Raum (rote Nottür, führt in die Gasse)
      const grn = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.6, 1), toneMapped: false }); for (const s of [-1, 1]) box(hx + s * 0.78 - 0.09, hx + s * 0.78 + 0.09, -D, -D + 0.1, 2.5, dark, { deco: true }); box(hx - 0.87, hx + 0.87, -D, -D + 0.1, 0.16, dark, { y: 2.38, deco: true }); box(hx - 0.5, hx + 0.5, -D, -D + 0.08, 0.24, grn, { y: 2.66, deco: true });
    }
    this.#cardDoor(box, mat, dark, zA); this.#makeGuards(dark);
    // Überwachungskameras mit Sichtkegel auf dem Boden
    const coneM = () => new THREE.MeshBasicMaterial({ color: '#ff3b3b', transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const spots = this.spots || [[W - 0.3, zA + 0.8], [-W + 0.3, -1], [W * 0.1, zA + 0.5], [W - 0.3, -1], [W * 0.5, zA + 0.5]];
    this.cams = Array.from({ length: c.cams }, (_, k) => {
      const [a, b, tx = W * (k % 2 ? 0.1 : -0.1), tz = zA * 0.5] = spots[k], yaw = Math.atan2(tx - a, tz - b), R = c.id === 'juwelier' ? 7.5 : Math.min(11, w * 0.3), g = new THREE.Group(), body = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 0.55), dark), led = new THREE.Mesh(new THREE.SphereGeometry(0.05), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.2, 0.2), toneMapped: false })), cone = new THREE.Mesh(new THREE.CircleGeometry(R, 20, Math.PI / 2 - 0.36, 0.72).rotateX(Math.PI / 2), coneM());
      body.position.y = 3.6; led.position.set(0, 3.68, 0.3); cone.position.y = 0.06; g.add(body, led, cone); g.position.set(a, 0, b); G.add(g); return { g, cone, x: a, z: b, yaw, R, sp: 0.55 + k * 0.13, ph: k * 1.9 };
    });
    // Laserstrahlen quer durch den Gang (gehen im Takt an und aus)
    this.lasers = Array.from({ length: c.lasers }, (_, k) => {
      const lx = gx + 2.6 + (vx - gx - 5) * (c.lasers === 1 ? 0.5 : k / (c.lasers - 1)), g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 0.15, 0.2), toneMapped: false });
      for (const y of [0.3, 0.9, 1.5]) { const q = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, zA - zB - 0.4, 6).rotateX(Math.PI / 2), m); q.position.set(0, y, (zA + zB) / 2); g.add(q); }
      g.position.x = lx; G.add(g); return { g, x: lx, per: 2.6 + k * 0.25, ph: k * 0.9, on: true };
    });
    tresorDeko(this, { W, D, zA, zB, HI }); this.halle = halle(this, { W, zA, HI });
    // Tresortür + Schatz
    const vd = this.vdoor = new THREE.Group(), disc = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.5, 36).rotateX(Math.PI / 2), innenStoff(mat('#aab2bb', { metalness: 0.9, roughness: 0.25 }), 'stahl', { still: false })), rim = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.16, 10, 40), gold), wheel = this.wheel = new THREE.Group(); wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 8, 26), gold)); for (let k = 0; k < 4; k++) { const q = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.2, 8).rotateZ(k * Math.PI / 4), gold); wheel.add(q); } wheel.position.z = 0.36;
    disc.position.set(1.6, 1.75, 0); rim.position.copy(disc.position); rim.position.z = 0.2; wheel.position.x = 1.6; wheel.position.y = 1.75; vd.add(disc, rim, wheel); vd.position.set(vx - 1.6, 0, zB); G.add(vd); box(vx - 1.5, vx + 1.5, zB - 0.2, zB + 0.2, 1.5, dark, { y: 3.5, deco: true });
    this.vsolid = { x0: vx - 1.6 + this.place.x, x1: vx + 1.6 + this.place.x, z0: zB - 0.35 + this.place.z, z1: zB + 0.35 + this.place.z }; S.push(this.vsolid);
    this.bags = Array.from({ length: c.bags }, (_, k) => { const g = new THREE.Group(), bx = W - 1.5 - k * Math.min(3.2, (W * 1.6) / c.bags), bz = -D + 1.3; box(bx - 0.6, bx + 0.6, bz - 0.4, bz + 0.4, 0.75, dark); const b = buildBag(); b.scale.setScalar(1.5); b.position.y = 1; g.add(b); for (let q = 0; q < 6; q++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.15), q % 2 ? gold : mat('#4d9a5a')); m.position.set(-0.35 + (q % 3) * 0.32, 0.8 + Math.floor(q / 3) * 0.09, 0.24); g.add(m); } g.position.set(bx, 0, bz); G.add(g); return { g, x: bx, z: bz, taken: false }; });
    G.traverse((o) => { if (o.isMesh) { o.castShadow = o === ce; if (o.material.isMeshStandardMaterial && !(o.material.metalness > 0.4)) o.material.envMapIntensity = 0.22; } });
    innenFertig(G);
  }

  // Juwelier: Marmorsaal mit Kronleuchter, Vitrinen, Diamant in der Mitte, Tresen mit Schlüsselkarte, Wachmann
  #jeweller(box, mat, gold, dark, W, zA) {
    const G = this.room, X0 = this.place.x, Z0 = this.place.z, T = THREE;
    // Marmorboden
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; const x = cv.getContext('2d'), tile = (i, j, dark) => { x.save(); x.beginPath(); x.rect(i * 256, j * 256, 256, 256); x.clip(); x.fillStyle = dark ? '#1d2027' : '#ece7dd'; x.fillRect(0, 0, 512, 512); for (let k = 0; k < 15; k++) { x.strokeStyle = dark ? `rgba(206,178,116,${0.08 + Math.random() * 0.25})` : `rgba(120,112,104,${0.06 + Math.random() * 0.2})`; x.lineWidth = 0.6 + Math.random() * 2.6; let a = i * 256 + Math.random() * 256, b = j * 256 - 10; x.beginPath(); x.moveTo(a, b); while (b < j * 256 + 266) { a += (Math.random() - 0.42) * 46; b += 14 + Math.random() * 26; x.lineTo(a, b); } x.stroke(); } x.restore(); };
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) tile(i, j, (i + j) % 2); x.strokeStyle = 'rgba(200,170,100,.55)'; x.lineWidth = 3; x.strokeRect(0, 0, 256, 256); x.strokeRect(256, 256, 256, 256);
    const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(this.place.w / 4.4, this.place.d / 4.4); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; this.floor.material.map.dispose(); this.floor.material.map = t; this.floor.material.roughness = 0.12; this.floor.material.metalness = 0.25; innenStoff(this.floor.material, 'betonboden', { m: 0.8, k: 0.5, r: 0.6, g: 0.4 });
    // Wandverkleidung mit Goldleisten, roter Teppich
    const panel = innenStoff(mat('#3c1220', { roughness: 0.85 }), 'samt'), red = innenStoff(mat('#7a1026', { roughness: 0.98 }), 'teppich');
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const z = -2 - k * 3.6, X = s * (W - 0.05); box(X - 0.04, X + 0.04, z - 1.5, z + 1.5, 3.2, panel, { y: 0.7, deco: true }); for (const q of [-1.5, 1.5]) box(X - 0.07, X + 0.07, z + q - 0.04, z + q + 0.04, 3.2, gold, { y: 0.7, deco: true }); for (const y of [0.66, 3.9]) box(X - 0.07, X + 0.07, z - 1.54, z + 1.54, 0.08, gold, { y, deco: true }); }
    box(-1.3, 1.3, -4.9, -0.4, 0.035, red, { deco: true }); for (const s of [-1.3, 1.3]) box(s - 0.05, s + 0.05, -4.9, -0.4, 0.045, gold, { deco: true });
    // Vitrinen (niedrig: geduckt kann man sich dahinter verstecken)
    const glass = new T.MeshPhysicalMaterial({ color: '#cfeaff', transparent: true, opacity: 0.2, roughness: 0.02, metalness: 0.1, depthWrite: false }), velvet = innenStoff(mat('#15203f', { roughness: 0.95 }), 'samt'), korpus = fotoAn('innen') ? innenStoff(mat('#3a2415', { roughness: 0.35 }), 'rosenholz') : dark, glow = new T.MeshBasicMaterial({ color: new T.Color(1.9, 1.75, 1.4), toneMapped: false }), gems = [], cols = ['#9fe0ff', '#ff4f7a', '#58ff9a', '#ffe08a', '#c89bff'];
    for (const [a, b] of [[-6.4, -3.9], [6.4, -3.9], [-6.4, -7.9], [6.4, -7.9]]) {
      box(a - 1.9, a + 1.9, b - 0.55, b + 0.55, 0.92, korpus); this.solids[this.solids.length - 1].h = 1.3; for (const y of [0.02, 0.86]) box(a - 1.95, a + 1.95, b - 0.6, b + 0.6, 0.07, gold, { y, deco: true });
      box(a - 1.8, a + 1.8, b - 0.46, b + 0.46, 0.05, velvet, { y: 0.93, deco: true }); const g = box(a - 1.88, a + 1.88, b - 0.53, b + 0.53, 0.38, glass, { y: 0.94, deco: true }); g.renderOrder = 5; box(a - 1.8, a + 1.8, b - 0.5, b - 0.45, 0.03, glow, { y: 1.26, deco: true });
      for (let k = 0; k < 6; k++) { gems.push([a - 1.5 + k * 0.6, 1.07, b + 0.12, 0.05 + (k % 3) * 0.02, cols[(k + (a > 0 ? 2 : 0)) % 5]]); const r = new T.Mesh(new T.TorusGeometry(0.07, 0.012, 6, 18), gold); r.position.set(a - 1.5 + k * 0.6, 1.02, b - 0.2); r.rotation.x = 0.5; G.add(r); }
    }
    // Säulen
    for (const [a, b] of [[-11.6, -5.9], [11.6, -5.9]]) { const c = new T.Mesh(new T.CylinderGeometry(0.42, 0.48, HI, 24), innenStoff(mat('#efe9df', { roughness: 0.25 }), 'marmor')); c.position.set(a, HI / 2, b); G.add(c); for (const y of [0.15, HI - 0.2]) { const r = new T.Mesh(new T.CylinderGeometry(0.6, 0.6, 0.3, 24), gold); r.position.set(a, y, b); G.add(r); } this.solids.push({ x0: a - 0.42 + X0, x1: a + 0.42 + X0, z0: b - 0.42 + Z0, z1: b + 0.42 + Z0 }); }
    // Tresen mit Schlüsselkarte und Bildschirm
    box(8.6, 14, -10.5, -9.8, 1.05, innenStoff(mat('#3a2415', { roughness: 0.35 }), 'rosenholz')); this.solids[this.solids.length - 1].h = 1.05; box(8.5, 14.1, -10.6, -9.7, 0.07, innenStoff(mat('#efe9df', { roughness: 0.15 }), 'marmorader', { g: 0.5 }), { y: 1.05, deco: true }); box(8.6, 14, -9.79, -9.74, 0.08, gold, { y: 0.5, deco: true });
    box(12.4, 13.2, -10.3, -10.25, 0.5, new T.MeshBasicMaterial({ color: new T.Color(0.3, 0.9, 1.3) }), { y: 1.16, deco: true }); this.cardAt = [10.4, -10.15]; this.cardY = 1.42;
    // Großer Diamant unter der Glasglocke
    box(-0.75, 0.75, -6.65, -5.15, 0.9, innenStoff(mat('#efe9df', { roughness: 0.18 }), 'marmor', { g: 0.5 })); this.solids[this.solids.length - 1].h = 1.7; box(-0.82, 0.82, -6.72, -5.08, 0.08, gold, { y: 0.88, deco: true });
    const geo = new T.CylinderGeometry(0.2, 0.34, 0.13, 8, 1).translate(0, 0.17, 0), low = new T.ConeGeometry(0.34, 0.36, 8).rotateX(Math.PI).translate(0, -0.075, 0), dm = new T.MeshPhysicalMaterial({ color: '#e8f8ff', roughness: 0, metalness: 0.15, flatShading: true, emissive: '#6fc8ff', emissiveIntensity: 0.45, envMapIntensity: 2.4 }), D = this.dia = new T.Group(); D.add(new T.Mesh(geo, dm), new T.Mesh(low, dm)); D.position.set(0, 1.42, -5.9); G.add(D);
    const dome = this.dome = new T.Mesh(new T.CylinderGeometry(0.55, 0.55, 0.95, 28, 1, true).translate(0, 1.42, -5.9), glass); dome.renderOrder = 6; G.add(dome);
    // Kronleuchter
    const ch = this.chand = new T.Group(), arm = new T.Mesh(new T.TorusGeometry(1.25, 0.045, 8, 40).rotateX(Math.PI / 2), gold), arm2 = new T.Mesh(new T.TorusGeometry(0.7, 0.04, 8, 32).rotateX(Math.PI / 2), gold), rod = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 1.2, 8), gold); arm2.position.y = 0.42; rod.position.y = 0.7; ch.add(arm, arm2, rod);
    const cr = new T.InstancedMesh(new T.OctahedronGeometry(0.055).scale(0.7, 1.5, 0.7), new T.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.02, emissive: '#ffe3b0', emissiveIntensity: 0.55, flatShading: true }), 120), M = new T.Matrix4(); for (let k = 0; k < 120; k++) { const ring = k < 60 ? 1.25 : k < 95 ? 0.7 : 0.35, a = k * 2.399, y = (k < 60 ? -0.12 : k < 95 ? 0.28 : -0.35) - (k % 4) * 0.13; cr.setMatrixAt(k, M.makeTranslation(Math.cos(a) * ring, y, Math.sin(a) * ring)); } cr.computeBoundingSphere(); ch.add(cr);
    const bulb = new T.InstancedMesh(new T.SphereGeometry(0.06, 10, 8), new T.MeshBasicMaterial({ color: new T.Color(4, 3.2, 2), toneMapped: false }), 14); for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283; bulb.setMatrixAt(k, M.makeTranslation(Math.cos(a) * 1.25, 0.12, Math.sin(a) * 1.25)); } bulb.computeBoundingSphere(); ch.add(bulb); ch.position.set(0, HI - 1.35, -5.9); G.add(ch);
    // Glitzersteine + Funkeln
    const gm = new T.InstancedMesh(new T.OctahedronGeometry(1), new T.MeshPhysicalMaterial({ color: '#fff', roughness: 0.02, metalness: 0.1, flatShading: true, envMapIntensity: 2 }), gems.length), C = new T.Color(); gems.forEach((g, i) => { gm.setMatrixAt(i, new T.Matrix4().compose(new T.Vector3(g[0], g[1], g[2]), new T.Quaternion(), new T.Vector3(g[3], g[3] * 1.2, g[3]))); gm.setColorAt(i, C.set(g[4])); }); gm.computeBoundingSphere(); G.add(gm);
    const sc = document.createElement('canvas'); sc.width = sc.height = 64; const y = sc.getContext('2d'), gr = y.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.15, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); y.fillStyle = gr; y.fillRect(26, 0, 12, 64); y.fillRect(0, 26, 64, 12); const st = new T.CanvasTexture(sc);
    this.spark = Array.from({ length: 9 }, (_, i) => { const q = new T.Sprite(new T.SpriteMaterial({ map: st, blending: T.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false })); G.add(q); return { q, t: i * 0.3, at: i < 3 ? [0, 1.5, -5.9] : gems[(i * 5) % gems.length] }; });
    this.paths = [[[13.6, -2.3], [13.6, -8.6], [3.2, -9.9], [-13.4, -9.9], [-13.4, -2.3], [0, -2.3]]];
  }

  // Schlüsselkarte und Sicherheitstür zum Laserflur (geht mit der Karte auf)
  #cardDoor(box, mat, dark, zA) {
    const T = THREE, G = this.room, card = this.cardM = new T.Group(), cm = new T.Mesh(new T.BoxGeometry(0.34, 0.02, 0.22), new T.MeshStandardMaterial({ color: '#27e7ff', emissive: '#27e7ff', emissiveIntensity: 1.2, roughness: 0.3 })), cs = new T.Mesh(new T.BoxGeometry(0.34, 0.022, 0.05), dark); cs.position.z = 0.05; card.add(cm, cs); card.position.set(this.cardAt[0], this.cardY, this.cardAt[1]); card.rotation.x = 0.5; G.add(card);
    const gx = this.gx; this.kdoor = box(gx - 1.5, gx + 1.5, zA - 0.12, zA + 0.12, 3.6, innenStoff(mat('#59626e', { metalness: 0.85, roughness: 0.3 }), 'stahl', { still: false })); this.ksolid = this.solids[this.solids.length - 1]; box(gx - 1.5, gx + 1.5, zA - 0.2, zA + 0.2, HI - 3.6, innenStoff(mat(this.c.wall), this.wandF), { y: 3.6, deco: true });
    this.kled = new T.Mesh(new T.BoxGeometry(0.16, 0.26, 0.06), new T.MeshBasicMaterial({ color: new T.Color(3, 0.2, 0.2), toneMapped: false })); this.kled.position.set(gx + 1.85, 1.35, zA + 0.24); G.add(this.kled);
  }
  // Wachleute: laufen ihre Runde. Über dem Kopf erscheint "?" (hat etwas gehört) oder "!" (sieht dich)
  #makeGuards(dark) {
    const T = THREE, G = this.room, sign = (t, col) => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.font = '900 54px system-ui'; x.textAlign = 'center'; x.lineWidth = 9; x.strokeStyle = '#10131c'; x.strokeText(t, 32, 51); x.fillStyle = col; x.fillText(t, 32, 51); return new T.CanvasTexture(c); }, q1 = sign('?', '#ffd23a'), q2 = sign('!', '#ff4a4a');
    const n = this.open && this.diff >= 2 ? 2 : 1;
    this.guards = this.paths.slice(0, n).map((path, k) => {
      const f = buildFigure({ kind: 'guard', shirt: '#8fa0b8', pants: '#1a1d24', hair: ['#5a4632', '#1c1512'][k], skin: ['#d9a27c', '#8d5a3b'][k] }); G.add(f.root); const lamp = new T.Mesh(new T.CylinderGeometry(0.02, 0.028, 0.17, 12).rotateX(Math.PI / 2), dark); lamp.position.set(0, -0.09, 0.06); lamp.rotation.x = Math.PI / 2 - 0.2; if (!this.open) f.joints.armR.hand.add(lamp);
      const R = 8, fan = new T.Mesh(new T.CircleGeometry(R, 24, Math.PI / 2 - 0.42, 0.84).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: '#ffd77a', transparent: true, opacity: 0.2, depthWrite: false, side: T.DoubleSide, toneMapped: false, blending: T.AdditiveBlending })); fan.position.y = 0.07; G.add(fan);
      const mark = new T.Sprite(new T.SpriteMaterial({ map: q1, transparent: true, depthTest: false, toneMapped: false })); mark.scale.setScalar(0.5); mark.position.y = 2.25; mark.visible = false; f.root.add(mark);
      return { f, fan, R, path, mark, q1, q2, i: 1, x: path[0][0], z: path[0][1], yaw: Math.PI, v: 0, wait: 0, see: 0, down: 0, hear: 0, state: 'runde' };
    });
    this.guard = this.guards[0];
  }

  // Zugänge für Einbruch.js
  licht(on) { this.#lamps(on); }
  rein(art) { if (art === 'dach') this.#enter(art); else this.tuer(art); }
  // Tür aufmachen (vorn, hinten = Gasse in den Gang, not = Notausgang). Durchlaufen muss man selbst.
  tuer(art) {
    const P = this.p, T = this.tueren[art], L = [...this.lights, this.hemi]; if (P.tuer?.aktiv) return; P.crew.busy = true; P.crew.busyPose = 'work'; this.busyT = 0.3; this.onBusy = () => { P.crew.busyPose = null; };
    if (!this.inside) this.#lamps(true); for (const l of L) l.userData.an = l.intensity; const licht = (an) => { for (const l of L) l.intensity = an ? l.userData.an : 0; this.room.visible = an; }; if (!this.inside) licht(false); this.place.group.visible = true;
    P.tuer = new Tuer(P, { ...T, tief: 2, tafel: () => this.place.tafel, waende: this.solids, guete: P.game.settings.data.graphics.quality === 'low' ? 0.8 : 1, lampen: L, licht, drin: () => this.inside, dinge: () => [this.room, P.duo?.fig?.root],
      wechsel: (rein) => { if (rein) this.#hinein(art); else this.#leave(art === 'not'); }, fertig: () => { this.place.group.visible = !this.inside; this.room.visible = this.inside; this.#lamps(this.inside); } });
  }
  melden(why) { this.#alarm(why); }
  auf() { this.#opened(); }
  schloss(n, name, fertig) { this.#openSafe(); Object.assign(this.safe, { n, name, fertig }); }
  cancelTipp(t) { this.el.querySelector('small').textContent = t; }
  #lamps(on) { this.lights[0].intensity = on ? (this.open ? 60 : 46) : 0; this.lights[1].intensity = on ? 26 : 0; this.hemi.intensity = on ? (this.open ? 0.42 : 0.14) : 0; if (this.ein?.dunkel && !this.spaeht) { this.lights[0].intensity *= 0.16; this.lights[1].intensity *= 0.3; this.hemi.intensity *= 0.6; } }
  // drinnen sieht man die Stadt nicht -> gar nicht erst zeichnen (außer in Filmszenen draußen)
  // Alarm: alle Lampen im Haus pulsieren rot (läuft auch während der Filmszenen)
  #redLight() {
    if (!this.inside || !(this.alarm || this.redOn)) return;
    const on = this.alarm, k = on ? 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(this.redT = (this.redT || 0) + (this.p.cine.real || 0.016) * 6.5)) : 0; this.redOn = on; this.redC ||= new THREE.Color('#ff1408');
    this.#lamps(true); for (const [l, c, m, b] of [[this.lights[0], '#ffe9c8', 0.8, 1.6], [this.lights[1], '#ffe9c8', 1, 2.6], [this.hemi, '#fff4e4', 0.9, 1.5]]) { l.color.set(c).lerp(this.redC, k * m); l.intensity *= 1 + k * b; }
  }
  view(shot) { this.#redLight(); const T = this.p.tuer?.aktiv; if (T && this.inside) for (const l of [...this.lights, this.hemi]) l.userData.an = l.intensity; const v = !(this.inside || this.spaeht) || !!shot?.out || !!T; if (this.p.city.group.visible !== v) { this.p.city.group.visible = v; this.p.traffic.group.visible = v; } }
  showAll(on) { this.room.visible = on || this.inside || !!this.spaeht; }

  #marker() {
    const m = this.mark = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 26, 24, 1, true).translate(0, 13, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, vertexShader: 'varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float vY; void main(){ float a = (1.0 - vY) * (1.0 - vY) * 0.45; gl_FragColor = vec4(vec3(1.5, 1.05, 0.2) * a, a); }' }));
    m.position.copy(this.door).setY(0); this.group.add(m);
  }

  // ------------------------------------------------------------ Was kann man gerade tun? (F / Knopf)
  action(p) {
    const near = (x, z, r) => Math.hypot(p.x - this.place.x - x, p.z - this.place.z - z) < r, L = this.phase;
    if (this.safe) return { text: this.safe.bohr ? 'Bohrer an / aus' : 'Stopp!', go: () => this.#stop() };
    if (this.p.crew.busy) return null; const zu = !this.p.tuer?.aktiv; if (!zu && !this.inside) return null;
    if (!this.inside) return this.ein.aussen(p) || (p.distanceTo(this.door) < 3 && (this.p.stars === 0 || this.p.duo?.mateInside) && (L === 'fahren' || this.p.duo?.mateInside) ? { text: 'Tür aufmachen', go: () => this.tuer('vorn') } : null);
    const E = this.ein.drin(near, L); if (E) return E;
    if (!this.card && near(this.cardAt[0], this.cardAt[1], 1.9)) return { text: 'Schlüsselkarte nehmen', go: () => this.#getCard() };
    if (this.dia && !this.diamond && near(0, -5.9, 2)) return { text: `Diamant stehlen (+${this.c.value * 2}, löst Alarm aus)`, go: () => this.#getDiamond() };
    if (L === 'schleichen' && this.card && near(this.vx, this.zB + 1, 2)) return { text: `${this.vaultN} knacken`, go: () => this.#openSafe() };
    const b = L === 'beute' && this.bags.find((q) => !q.taken && near(q.x, q.z, 2.1));
    if (b) return { text: `Tasche nehmen (+${this.c.value})`, go: () => this.#take(b) };
    if (zu && this.carries && near(-this.place.w / 2 + 5, this.hz, 2)) return { text: this.alarm || this.ein.offen ? 'Hinterausgang in die Gasse' : 'Hinterausgang (löst Alarm aus)', go: () => this.tuer('not') };
    const D = this.p.duo; if (D && D.talk >= 0) return { text: 'Gespräch beenden', go: () => D.endTalk() };
    if (D && !D.gone && !this.alarm && this.talkCd <= 0 && !(D.d?.tk >= 0)) { const k = this.guards.findIndex((g) => near(g.x, g.z, 3.8) && !(g.down > 0)); if (k >= 0) return { text: 'Mit dem Wachmann reden', go: () => D.startTalk(k) }; }
    if (zu && near(0, -0.4, 2.4)) return { text: this.carries ? `Raus hier! (${this.loot} Coins)` : 'Tür aufmachen', go: () => this.tuer('vorn') };
    return { text: '', go() {} };
  }

  #enter(art) { return this.#enterGang(art); }
  // über die Schwelle gegangen
  #hinein(art) {
    const P = this.p, hint = art === 'hinten'; if (hint) this.ein.art = art; else this.ein.art ||= 'vorn'; this.inside = true; this.phase = this.opened ? 'beute' : 'schleichen'; this.mark.visible = false; P.crew.solids = this.solids;
    if (hint) P.banner('LEISE!', this.card ? `Zum ${this.vaultN}!` : `Durch die Laser zum ${this.vaultN}, dann aufbohren`, 4);
    else P.banner(this.open ? 'UNAUFFÄLLIG!' : 'LEISE!', this.open ? this.hint : `Schleich am Wachmann vorbei und hol die Schlüsselkarte. ${P.crew.touch ? 'Joystick zweimal antippen = ducken' : 'Shift = ducken'}.`, 5);
  }
  // durch Hintertür oder Schacht: gleich in den Technik-Gang
  #enterGang(art) {
    const P = this.p, w = P.crew.walker.physics, E = this.ein, dach = art === 'dach', yaw = dach ? -Math.PI / 2 : Math.PI / 2, x = dach ? E.W - 1.1 : -E.W + 1.1; E.art = art; this.inside = true; this.phase = this.opened ? 'beute' : 'schleichen'; this.place.group.visible = false; this.room.visible = true; this.mark.visible = false; if (dach) E.seil.visible = true; this.#lamps(true);
    P.crew.solids = this.solids; w.reset(this.world(x, E.mz), yaw); P.crew.camYaw = yaw; P.crew.camFirst = true; const q = this.world(x, E.mz), y = this.room.position.y, s = dach ? -1 : 1;
    P.banner(dach ? 'DRIN!' : 'LEISE!', this.card ? `Zum ${this.vaultN}!` : dach ? `Der ${this.vaultN} ist gleich neben dir. Bohr ihn auf!` : `Durch die Laser zum ${this.vaultN}, dann aufbohren`, 4);
    P.cine.play({ lock: true, shots: [{ t: 1.7, k: 1, cam: (u, o) => { o.pos.set(q.x + s * (4.6 - u * 1.6), y + 2.5 - u * 0.5, q.z + 0.5); o.look.set(q.x, y + 1.2 + (dach ? 1 - u : 0), q.z); o.fov = 58; } }] });
  }
  #getCard() { const P = this.p; P.crew.busy = true; this.busyT = 0.5; this.onBusy = () => { P.duo?.send('card'); this.card = true; this.cardM.visible = false; P.game.audio.coin?.(); P.banner('SCHLÜSSELKARTE!', 'Damit geht die Tür zum Laserflur auf', 2.4); }; }
  #getDiamond() { const P = this.p; P.crew.busy = true; this.busyT = 1.3; this.onBusy = () => { if (this.diamond) return; P.duo?.send('dia'); this.mine++; this.diamond = 1; this.myDia = true; this.dia.visible = this.dome.visible = false; P.crew.load = this.load; this.#carry(); P.game.audio.fanfare?.(); this.#alarm('Der Diamant war gesichert!'); }; }
  rausDach() {
    const P = this.p, w = P.crew.walker.physics; P.tuer?.ende(); this.#leave(); this.place.group.visible = true; this.room.visible = false; this.#lamps(false);
    w.reset(this.ein.orte.dach.clone().setY(0), Math.PI); P.crew.camYaw = Math.PI; P.crew.camFirst = true;
  }
  #leave(back = false) {
    const P = this.p; this.inside = false; P.crew.solids = []; if (back && !this.alarm && !this.ein.offen) this.#alarm('Die Nottür war gesichert!');
    P.duo?.endTalk(); if (P.duo?.mateInside) { this.phase = 'fahren'; P.banner('DRAUSSEN', `${P.duo.name} ist noch drin. Halt das Auto bereit!`, 3); return; }
    if (!this.carries) { this.phase = this.alarm ? 'leer' : 'fahren'; this.mark.visible = !this.alarm; if (this.alarm) P.banner('OHNE BEUTE', 'Häng die Polizei ab und versuch es nochmal', 3); return; }
    this.phase = 'flucht'; if (this.alarm) P.replay.mark(25, 'Flucht aus dem Gebäude', 3);
    const to = this.d.plane ? 'Flugzeug am Flugplatz' : 'Hubschrauber';
    P.banner(this.alarm ? 'FLUCHT!' : 'KEINER HAT WAS GEMERKT!', this.alarm ? `${this.loot} Coins dabei. Ab zum ${to}!` : `Ganz ruhig zum Auto und dann zum ${to}`, 3.4);
  }
  get heat() { return Math.min(6, this.c.stars + (this.taken > this.c.bags / 2 ? 1 : 0)); }

  // zu zweit: Ereignis vom Freund
  net(t, a) {
    const P = this.p, D = P.duo, n = D.name; if (this.ein.net(t, a) || this.stil.net(t, a)) return;
    if (t === 'card' && !this.card) { this.card = true; this.cardM.visible = false; P.game.audio.coin?.(); P.banner('KARTE!', `${n} hat die Schlüsselkarte`, 2); }
    else if (t === 'safe' && !this.opened) { this.opened = true; this.vsolid.off = true; this.cancelSafe(); if (this.inside) this.phase = 'beute'; if (D.host && !this.alarm) this.lockT = this.lockS; P.game.audio.fanfare?.(); P.banner(`${this.vaultN.toUpperCase()} OFFEN!`, `${n} hat das Schloss geknackt`, 2.4); }
    else if (t === 'bag') { const b = this.bags[Math.round(+a[0])]; if (!b) return; if (!b.taken) { b.taken = true; b.g.children.forEach((o) => { o.visible = false; }); } if (!b.zahl) { b.zahl = true; this.taken = Math.min(this.c.bags, this.taken + 1); } }
    else if (t === 'lose') this.taken = Math.max(0, this.taken - 1);
    else if (t === 'dia' && !this.diamond && this.dia) { this.diamond = 1; this.dia.visible = this.dome.visible = false; P.banner('DIAMANT!', `${n} hat ihn!`, 2); }
    else if (t === 'alarm') this.#alarm(String(a[0] || 'Alarm!').slice(0, 80), true);
    else if (t === 'grab') { const g = this.guards[a[0] ? 1 : 0]; if (g && D.host) { g.down = (g.grabs = (g.grabs || 0) + 1) > 1 ? 1e9 : 5; } }
    else if (t === 'reset') this.#reset();
    else if (t === 'course' && Array.isArray(a[1]) && (!this.flight || this.flight.kind !== (a[0] === 'plane' ? 'plane' : 'heli'))) { this.flight?.dispose(); this.flight = null; const L = a[1].slice(0, 14).filter((q) => Array.isArray(q) && q.length === 3 && q.every((v) => Number.isFinite(v) && Math.abs(v) < 2000)); if (L.length > 1) this.flight = new Flight(this, a[0] === 'plane' ? 'plane' : 'heli', L); }
    else if (t === 'win' && this.phase !== 'fertig' && !P.over) this.#win(true);
  }
  netDoor(k) { if (this.station && Math.abs((this.doorK || 0) - k) > 0.004) this.station.open(this.doorK = k); }
  get load() { return this.p.duo ? this.mine : this.carries; }
  #reset() { this.leute.ruhe(); this.stil.neu(); for (const g of this.guards) g.down = g.grabs = 0; this.phase = this.inside ? this.phase : 'fahren'; this.alarm = false; this.sus = 0; this.launched = 0; this.wait = null; this.freeT = 0; this.nextT = 0; this.mark.visible = !this.inside; }

  #alarm(why, net = false) {
    if (this.alarm) return; this.alarm = true; const duo = this.p.duo; if (duo) { if (!net) duo.send('alarm', why); duo.endTalk(); } this.alarmT = 0; this.lockT = null; this.dispT = this.delayS; const P = this.p; this.cancelSafe();
    if (!duo || duo.host) P.setStars(this.heat, why); P.lastSeen.copy(this.door); P.hiddenT = 0;
    this.people?.alarm(); this.leute.alarm(); P.game.audio.crash?.(0.25); P.game.radio?.say(`Zentrale: Alarm im ${this.c.name}! Wache 1 sofort ausrücken!`, { key: 'coupal', cooldown: 10 });
    this.#alarmFilm(why);
  }
  // Wache: Tore gehen auf, dann fährt ein Auto nach dem anderen heraus
  get copMax() { return this.level === 3 && this.diff > 1 ? this.diff + 6 : 99; }   // Casino: weiter Weg zum Flugzeug, darum höchstens 8 bzw. 9 Autos gleichzeitig
  get copLimit() { if (!this.alarm) return 0; return this.freeT > 14 ? null : this.launched; }
  #dispatch(dt) {
    const P = this.p, st = this.station; if (!this.alarm || !st || P.duo && !P.duo.host) return;
    if (P.stars === 0) { st.open(this.doorK = Math.max(0, (this.doorK || 0) - dt * 0.4)); return; }
    this.dispT -= dt; this.doorK = Math.max(0, Math.min(1, 1 - (this.dispT + 0.6) / Math.min(3.5, this.delayS))); st.open(this.doorK);
    const n = Math.min(this.copMax, P.copsFor(P.stars));
    if (!this.wait) { this.wait = st.bays.map((x) => P.stationCop(x, st.bz)).filter(Boolean); }   // stehen schon mit Blaulicht im Tor
    if (this.dispT > 0) return;
    this.nextT = (this.nextT || 0) - dt;
    if (this.launched < n && this.nextT <= 0) {
      this.nextT = [2.6, 1.9, 1.4, 1.1][this.diff]; let c = this.wait.shift(); if (!c) { const x = st.bays[this.launched % 3]; if (P.game.cars.every((o) => Math.hypot(o.physics.position.x - x, o.physics.position.z - st.bz) > 7)) c = P.stationCop(x, st.bz); }
      if (c) { if (!this.launched && !P.cine.scene) P.banner('DIE POLIZEI KOMMT!', 'Sie fahren gerade von der Wache los', 2.2); this.launched++; c.waiting = false; c.launch = { x: c.physics.position.x, z: st.out }; }
    } else if (this.launched >= n) this.freeT = (this.freeT || 0) + dt;
    if (P.time > 0 && this.launched >= 3) this.freeT = (this.freeT || 0) + dt * 0.5;
  }
  // geschätzte Sekunden, bis die Polizei hier ist
  get eta() { const P = this.p, pp = P.player.physics.position; let d = 1e9; for (const c of P.cops) if (!c.sleep) d = Math.min(d, c.physics.position.distanceTo(this.inside ? this.door : pp)); if (d > 1e8) d = 140; return Math.max(0, this.dispT) + Math.max(0, d - 12) * 1.35 / 17; }

  // ------------------------------------------------------------ Tresor: Zeiger im grünen Feld stoppen
  #openSafe() {
    const P = this.p; P.crew.busy = true; P.crew.walker.physics.yaw = Math.PI; this.safe = { i: 0, a: 0, v: 2.2, z: 1.2, w: 0.62, flash: 0 }; this.#zone(); this.cancelTipp('Drück F oder tippe, wenn der Zeiger im grünen Feld ist'); this.el.classList.remove('hidden');
  }
  #zone() { const s = this.safe; s.z = Math.random() * Math.PI * 2; s.w = Math.max(0.3, 0.66 - s.i * 0.07 - this.level * 0.03) * this.d.zone; s.v = (1.9 + s.i * 0.35 + this.level * 0.2) * (s.i % 2 ? -1 : 1); }
  #stop() {
    const s = this.safe; if (!s || s.flash > 0) return; if (s.bohr) return this.ein.bohrKnopf(); const d = Math.abs(Math.atan2(Math.sin(s.a - s.z), Math.cos(s.a - s.z)));
    if (d < s.w / 2 + 0.03) { s.ok = true; s.i++; this.p.game.audio.click(); if (s.i >= (s.n || this.c.stops)) { if (!s.fertig) return this.#opened(); this.cancelSafe(); return s.fertig(); } } else { s.ok = false; this.sus = Math.min(1, this.sus + 0.3); this.p.game.audio.coinLoss?.(); this.noise = 1; if (this.sus >= 1) this.#alarm('Zu oft falsch gedreht!'); }
    s.flash = 0.35;
  }
  #opened() { const P = this.p; this.safe = null; this.opened = true; P.duo?.send('safe'); P.crew.busy = false; this.el.classList.add('hidden'); this.phase = 'beute'; this.vsolid.off = true; P.game.audio.fanfare?.(); this.lockT = this.alarm ? null : this.lockS; this.#safeFilm(); }
  cancelSafe() { if (!this.safe) return; this.safe = null; this.p.crew.busy = false; this.el.classList.add('hidden'); }

  #take(b) {
    const P = this.p; b.taken = true; P.crew.busy = true; P.crew.busyPose = 'pickup'; this.busyT = 0.7; this.onBusy = () => { P.crew.busyPose = null; if (b.zahl) return; b.zahl = true; this.taken++; this.mine++; P.duo?.send('bag', this.bags.indexOf(b)); P.crew.load = this.load; b.g.children.forEach((o) => { o.visible = false; }); P.game.audio.click(); this.#carry(); };
  }

  #ui() {
    const e = this.el = document.createElement('div'); e.className = 'coup-safe hidden';
    e.innerHTML = '<canvas width="300" height="300"></canvas><b></b><small>Drück F oder tippe, wenn der Zeiger im grünen Feld ist</small><button type="button">Abbrechen</button>';
    e.addEventListener('pointerdown', (v) => { v.preventDefault(); v.stopPropagation(); if (v.target.tagName === 'BUTTON') this.cancelSafe(); else this.#stop(); });
    this.p.el.appendChild(e); this.cx = e.querySelector('canvas').getContext('2d'); this.lbl = e.querySelector('b');
    const s = this.susEl = document.createElement('div'); s.className = 'coup-sus hidden'; s.innerHTML = '<span></span><i><b></b></i>'; this.p.el.appendChild(s); this.susB = s.querySelector('b'); this.susT = s.querySelector('span');
  }
  #dial() {
    const s = this.safe, x = this.cx; x.clearRect(0, 0, 300, 300); x.save(); x.translate(150, 150);
    const g = x.createRadialGradient(-40, -50, 10, 0, 0, 145); g.addColorStop(0, '#5a6270'); g.addColorStop(1, '#1b1f28'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 144, 0, 7); x.fill(); x.lineWidth = 6; x.strokeStyle = '#d8b25a'; x.stroke();
    x.lineWidth = 22; x.strokeStyle = s.flash > 0 ? (s.ok ? '#7dff9a' : '#ff4a4a') : '#2fd06a'; x.beginPath(); x.arc(0, 0, 112, s.z - s.w / 2, s.z + s.w / 2); x.stroke();
    x.strokeStyle = '#cfd6e2'; for (let k = 0; k < 40; k++) { x.lineWidth = k % 5 ? 2 : 4; const a = k / 40 * Math.PI * 2; x.beginPath(); x.moveTo(Math.cos(a) * 92, Math.sin(a) * 92); x.lineTo(Math.cos(a) * (k % 5 ? 84 : 78), Math.sin(a) * (k % 5 ? 84 : 78)); x.stroke(); }
    x.rotate(s.a); x.fillStyle = '#ffd23a'; x.beginPath(); x.moveTo(128, 0); x.lineTo(20, -9); x.lineTo(20, 9); x.fill(); x.fillStyle = '#d8b25a'; x.beginPath(); x.arc(0, 0, 26, 0, 7); x.fill(); x.restore();
    this.lbl.textContent = `${s.name || 'Schloss'} ${Math.min(s.i + 1, s.n || this.c.stops)} von ${s.n || this.c.stops}`; this.wheel.rotation.z = -s.a;
  }

  // ------------------------------------------------------------ Ziel-Anzeige
  get target() {
    if (this.phase === 'fahren') return this.ein.ort;
    if (this.phase === 'schleichen') return this.card || this.ein.imGang ? this.world(this.vx, this.zB + 1) : this.world(...this.cardAt);
    if (this.phase === 'beute') return this.taken >= this.c.bags || this.taken && this.alarm && this.eta < 7 ? this.world(0, -1) : this.bags.filter((b) => !b.taken).map((b) => this.world(b.x, b.z))[0];
    if (this.phase === 'flucht') return this.flight && this.p.crew.aloft ? this.flight.target : this.p.crew.vehicle.physics.position;
    return null;
  }
  get sub() { if (this.phase === 'fahren' && this.p.duo?.mateInside) return 'Warte auf deinen Freund'; return this.flight && this.p.crew.aloft ? this.flight.sub : null; }
  get title() { if (this.flight && this.p.crew.aloft) return this.flight.title; return { fahren: this.c.name, schleichen: this.card || this.ein.imGang ? this.vaultN : 'Schlüsselkarte', beute: this.taken ? `Beute: ${this.loot}` : 'Beute holen', flucht: `${this.d.plane ? 'Flugzeug' : 'Hubschrauber'} · ${this.loot} Coins` }[this.phase] || ''; }

  update(dt) {
    const P = this.p, W = P.crew.walker.physics.position, film = P.cine.locked && !P.duo, D = P.duo; this.calmT = Math.max(0, (this.calmT || 0) - dt); this.talkCd = Math.max(0, this.talkCd - dt); this.time += film || this.ein.auf ? 0 : dt; this.ein.update(dt, film); this.stil.update(dt, film); if (this.alarm && !film) this.alarmT += dt;
    this.#dispatch(film ? dt * 0.5 : dt); this.leute.update(dt);
    if (this.alarm && this.alarmT < 40 && (this.bellT = (this.bellT || 0) - dt) <= 0) { this.bellT = 0.42; this.bellK = !this.bellK; const e = this.inside ? 0 : W.distanceTo(this.door); if (e < 90) P.game.audio.alarmBell?.(this.bellK, 1 - e / 90); }
    if (this.tipp && !film && !this.inside && P.player.physics.position.distanceTo(this.door) < 48) { P.banner('GUT ZU WISSEN', this.tipp, 4); this.tipp = null; }
    if (D) this.#duoTick(dt);
    if (this.lockT != null && !film && (!D || D.host) && (this.lockT -= dt) <= 0) this.#alarm('Das Zeitschloss hat den Einbruch gemeldet!');
    if (!D && (this.phase === 'leer' || this.phase === 'fahren' && this.alarm) && P.stars === 0) this.#reset();
    if (this.flight && (P.crew.mode === 'fly' || P.crew.mode === 'plane') && !this.flight.done && this.flight.kind !== (P.crew.mode === 'plane' ? 'plane' : 'heli')) { this.flight.dispose(); this.flight = null; }   // umgestiegen: neue Ringe fürs andere Fluggerät
    if (this.phase === 'flucht' && (P.crew.mode === 'fly' || P.crew.mode === 'plane') && !this.flight) { this.flight = new Flight(this, P.crew.mode === 'plane' ? 'plane' : 'heli'); D?.send('course', this.flight.kind, this.flight.rings.map((r) => [Math.round(r.y0 ? r.pos.x : r.pos.x), Math.round(r.y0), Math.round(r.pos.z)])); }
    if (this.flight) { this.flight.update(film ? 0 : dt); if (this.flight.done && !film) return this.#win(); }
    // Balken: Verdacht / Zeitschloss / Ankunft der Polizei
    const eta = this.alarm && !P.over && P.stars > 0 && !P.anySees && this.alarmT < 60 ? this.eta : null, txt = this.lockT != null ? `Zeitschloss: ${Math.ceil(this.lockT)} s` : eta != null ? (eta > 1 ? `🚨 Polizei da in ${Math.ceil(eta)} s` : '🚨 Polizei ist da!') : this.inside && !this.alarm ? { seen: '👁 Du wirst gesehen!', cam: '📹 Kamera sieht dich!', heard: '👂 Das hat jemand gehört', quiet: '🤫 Leise unterwegs', blend: '🙂 Unauffällig', ok: 'Verdacht' }[this.sight || 'ok'] : '';
    this.susEl.classList.toggle('hidden', !txt); if (txt !== this.susTxt) this.susT.textContent = this.susTxt = txt;
    this.susB.style.width = `${(this.lockT != null ? this.lockT / this.lockS : eta != null ? Math.max(0, 1 - eta / 25) : Math.max(this.sus, this.mateSus || 0)) * 100}%`;
    if (this.safe?.bohr) this.ein.bohrTick(film ? 0 : dt); else if (this.safe) { const s = this.safe; if (s.flash > 0) { s.flash -= dt; if (s.flash <= 0) this.#zone(); } else s.a += s.v * dt; this.#dial(); }
    if (this.busyT > 0 && (this.busyT -= dt) <= 0) { P.crew.busy = false; const f = this.onBusy; this.onBusy = null; f?.(); }
    if (!this.inside && this.p.tuer?.aktiv) this.people?.tick(dt, 0, 99, true, 0, false);
    if (!this.inside) { if (D?.mateInside || this.p.tuer?.aktiv) for (const g of this.guards) this.#guardTick(g, dt, 0, 99, false, false, false); return; }
    const [x, z] = this.local(W), duck = P.crew.duck, run = P.crew.walker.physics.speed > 5.4;
    let seen = 0, camSeen = false; const sp = P.crew.walker.physics.speed, zone = z < this.zA + 0.2 || this.staff(x, z), hall = z > this.zA + 0.2;   // zone = hier darf man nicht sein
    this.noise = Math.max(0, (this.noise || 0) - dt * 0.45);
    if (this.people?.tick(dt, x, z, duck, sp, zone && hall)) seen = Math.max(seen, 0.8);
    this.halle.tick(dt); if (this.wheelR) { this.wheelR.rotation.y += dt * 1.6; const a = this.time * -3.1; this.ballR.position.set(Math.cos(a) * 0.55, 1.0, Math.sin(a) * 0.55); this.slotM.forEach((m, k) => m.color.setScalar(1.25 + Math.sin(this.time * 5 + k * 2) * 0.25)); }
    for (const c of this.cams) {
      if (c.off) continue; c.cone.visible = !this.ein.dunkel; if (this.ein.dunkel) continue;
      const y = c.yaw + Math.sin(this.time * c.sp + c.ph) * 0.95, dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz) - y; c.g.rotation.y = y;
      const hit = zone && !(D?.talk >= 0) && z > this.zA && z < -2.8 && d < c.R && Math.abs(wrap(a)) < 0.38; if (hit) camSeen = true; c.cone.material.opacity = hit ? 0.55 : this.open && !zone ? 0.12 : 0.24;   // direkt an der Tür sieht dich keine Kamera
    }
    if (D && D.d?.sus > this.sus + 0.05 && D.mateInside) this.mateSus = D.d.sus; else this.mateSus = 0;
    for (const g of this.guards) { const q = this.#guardTick(g, film ? 0 : dt, x, z, duck, run, zone); if (!D || !this.#talker(g)) seen = Math.max(seen, q || 0); }   // wer gerade redet oder abgelenkt ist, schöpft keinen Verdacht
    this.sight = seen ? 'seen' : camSeen ? 'cam' : this.noise > 0.05 || this.guards.some((g) => g.hear > 0.3) ? 'heard' : duck ? 'quiet' : this.open && !zone ? 'blend' : 'ok';
    for (const l of this.lasers) { const f = ((this.time + l.ph) % l.per) / l.per; l.on = f < this.d.on && !this.ein.dunkel; l.g.visible = l.on || (!this.ein.dunkel && f > 0.93 && Math.floor(this.time * 30) % 2 === 0); if (!film) this.stil.laser(l, x, z, f, l.on); if (l.on && !film && Math.abs(x - l.x) < 0.38 && z < this.zA && z > this.zB) this.#alarm('Du hast einen Laser berührt!'); }
    if (!film) this.sus = Math.max(0, Math.min(1, this.sus + (seen || camSeen ? dt * this.d.see * (duck ? 0.7 : 1) * (seen || 0.65) : this.safe ? 0 : -dt * 0.12))); if (this.sus >= 1 && !this.alarm) this.#alarm(this.guards.some((g) => g.see > 0.3) ? 'Der Wachmann hat dich entdeckt!' : camSeen ? 'Eine Kamera hat dich gesehen!' : 'Jemand hat Verdacht geschöpft!');
    const red = this.alarm && Math.sin(this.time * 9) > 0; for (const l of this.lights) l.color.set(red ? '#ff3a2a' : '#ffe9c8');
    if (this.phase === 'beute' && this.swing !== false) this.vdoor.rotation.y += (1.9 - this.vdoor.rotation.y) * Math.min(1, dt * 2.2);
    { const k = this.kopen = Math.min(1, (this.kopen || 0) + (this.card || this.ein.innen ? dt * 0.9 : 0)); this.kdoor.position.x = this.gx - k * 3.1; this.kled.material.color.setRGB(...(this.card || this.ein.innen ? [0.3, 3, 0.6] : [3, 0.2, 0.2])); if (k > 0.75) this.ksolid.off = true;
      this.cardM.rotation.y += dt * 1.6; this.cardM.position.y = this.cardY + Math.sin(this.time * 2.4) * 0.05; }
    if (this.dia) { this.dia.rotation.y += dt * 0.7; this.chand.rotation.y = Math.sin(this.time * 0.3) * 0.05;
      for (const p of this.spark) { p.t += dt; const u = (p.t % 1.7) / 1.7, v = Math.max(0, Math.sin(u * Math.PI * 3) * (u < 0.34 ? 1 : 0)); if (p.t > 1.7) { p.t = 0; if (this.diamond && p.at[2] === -5.9) p.at = [0, -9, 0]; } p.q.position.set(p.at[0] + Math.sin(p.at[0] * 7) * 0.1, p.at[1] + 0.08, p.at[2]); p.q.scale.setScalar(0.001 + v * 0.5); } }
  }

  // Sicht frei? Geduckt verdecken auch die niedrigen Vitrinen
  #blocked(x0, z0, x1, z1, duck) {
    const ax = x0 + this.place.x, az = z0 + this.place.z, dx = x1 - x0, dz = z1 - z0;
    return this.solids.some((b) => { if (b.off || b.seil || (b.low && !duck)) return false; let a = 0, e = 1; for (const [o, d, lo, hi] of [[ax, dx, b.x0, b.x1], [az, dz, b.z0, b.z1]]) { if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) return false; continue; } let p = (lo - o) / d, q = (hi - o) / d; if (p > q) [p, q] = [q, p]; a = Math.max(a, p); e = Math.min(e, q); if (a > e) return false; } return true; });
  }
  // liefert, wie deutlich er dich sieht (0 … 1). In offenen Räumen fällt man nur auf, wenn man rennt, schleicht oder im Personalbereich ist
  #guardTick(g, dt, x, z, duck, run, zone) {
    const P = this.p, dx = x - g.x, dz = z - g.z, d = Math.hypot(dx, dz), hall = z > this.zA + 0.2 && z < 1, D = P.duo, tk = D ? this.#talker(g) : null, clear = hall && !this.#blocked(g.x, g.z, x, z, duck), ang = Math.abs(wrap(Math.atan2(dx, dz) - g.yaw)), R = duck ? g.R * 0.75 : g.R;
    const hit = !tk && g.down <= 0 && clear && ((d < R && ang < 0.44) || (d < 1.5 && !duck)), near = Math.max(0.35, 1.5 - d / R), odd = this.calmT > 0 && !zone ? 0 : (!this.open || zone ? 1 : (run ? 0.55 : duck ? 0.3 : 0) * (this.ev === 'andrang' ? 0.5 : 1)) * (this.#polite(zone, run, duck, this.carries) ? 0.1 : 1);
    g.see = Math.max(0, Math.min(1, g.see + (hit && odd ? dt * near * 1.6 * odd : -dt * 0.5)));
    const sp = P.crew.walker.physics.speed, loud = tk ? 0 : hall && !duck && (!this.open || zone) && !this.alarm ? (run ? 7.5 : sp > 3 ? 3.4 : 0) : hall && run && !this.alarm ? 5 : 0; g.hear = Math.max(0, Math.min(1, g.hear + (d < loud ? dt * 2.4 : -dt * 0.5)));
    if (D) { const m = this.#mateSense(g, dt, tk); if (!D.host) return this.#guardNet(g, dt, hit, odd, zone); if (m) { g.see = Math.max(g.see, m.see); g.hear = Math.max(g.hear, m.hear); if (m.first) { x = m.x; z = m.z; } } }
    if (g.hear > 0.3 && z > this.zA + 0.2) g.hoer = [x, z]; const such = this.alarm ? (g.such = null) : this.ein.suche(g, dt); g.heim = Math.max(0, (g.heim || 0) - dt);
    const mx = x - g.x, mz = z - g.z, md = Math.hypot(mx, mz), mh = z > this.zA + 0.2 && z < 1;
    let tx, tz, v = this.d.guard, pose = this.open ? null : 'torch';
    if (g.down > 0) { g.down -= dt; v = 0; pose = g.down > 0.5 ? 'down' : null; tx = g.x; tz = g.z; }
    else if (tk && !this.alarm) { v = 0; tx = tk[0]; tz = tk[1]; pose = Math.floor(this.time / 3) % 2 ? 'talk' : null; g.wait = 0.8; g.look = 0; g.hm = true; }
    else if (this.alarm) {   // Alarm: läuft hinter dir her (nur im Saal)
      if (mh) { tx = x; tz = z; v = 4.5 + this.diff * 0.3; if (d < 0.95 && hall && !P.cine.locked) this.#grabbed(g); } else { tx = this.gx + 3; tz = this.zA + 1.4; v = 3; }
      pose = null;
    } else if (such && g.see <= 0.25) {   // geht dem Geräusch nach und horcht
      [tx, tz] = such; if (such[2]) { v = 0; tx = g.x + Math.sin(this.time * 1.3) * 0.6; tz = g.z - (this.ein.laut || this.ein.mateLaut || g.z < this.zA + 2 ? 1 : -1); } else v = this.d.guard * 1.25;
    } else if (g.see > 0.25 || g.hear > 0.5 || this.noise > 0.05) {   // hat etwas gemerkt: bleibt stehen und dreht sich zu dir
      v = 0; tx = x; tz = z; if (!g.hm) { g.hm = true; P.banner('?', 'Wachmann: „Ist da jemand?“', 1.4); }
    } else { g.hm = false; if (g.visit?.on && (g.visit.t -= dt) > 0) { v = 0; [tx, tz] = g.visit.at; pose = Math.floor(this.time / 3) % 2 ? 'talk' : pose; } else if (g.wait > 0) { g.wait -= dt; v = 0; tx = g.x + Math.sin(g.yaw + Math.cos(g.wait * 2) * 0.05); tz = g.z + Math.cos(g.yaw + Math.cos(g.wait * 2) * 0.05); g.look = Math.sin(g.wait * 2.6) * 0.7; } else [tx, tz] = g.path[g.i]; }
    const ex = tx - g.x, ez = tz - g.z, e = Math.hypot(ex, ez);
    if (v && e < 0.25 && !this.alarm) { if (g.visit && g.i === g.visit.i && (this.inside || this.p.duo?.mateInside)) g.visit.on = true; g.i = (g.i + 1) % g.path.length; g.wait = 1.2 + (g.i % 2) * 1.2; }
    let a = Math.atan2(ex, ez); if ((this.alarm || such || g.heim > 0) && v && e > 1) { const w0 = this.#weg(g, tx, tz, dt); if (w0) a = Math.atan2(w0[0] - g.x, w0[1] - g.z); else for (const w of [0, 0.6, -0.6, 1.2, -1.2, 1.7, -1.7]) { const q = [g.x + Math.sin(a + w) * 0.9 + this.place.x, g.z + Math.cos(a + w) * 0.9 + this.place.z]; if (!this.solids.some((b) => !b.off && q[0] > b.x0 - 0.35 && q[0] < b.x1 + 0.35 && q[1] > b.z0 - 0.35 && q[1] < b.z1 + 0.35)) { a += w; break; } } }
    g.v += (v - g.v) * Math.min(1, dt * 6); if (e > 0.05) g.yaw += wrap(a - g.yaw) * Math.min(1, dt * (this.alarm ? 7 : 3.2)); g.x += Math.sin(a) * g.v * dt * (v ? 1 : 0); g.z += Math.cos(a) * g.v * dt * (v ? 1 : 0);
    void md; g.tkNow = !!tk; const y = g.yaw + (g.wait > 0 ? g.look || 0 : 0); g.f.root.position.set(g.x, 0.02, g.z); g.f.root.rotation.y = y; g.f.animate(dt || 0.016, v ? g.v : 0, pose);
    g.fan.position.x = g.x; g.fan.position.z = g.z; g.fan.rotation.y = y; g.fan.visible = g.down <= 0 && !this.alarm; g.fan.material.opacity = hit && odd ? 0.5 : this.open && !zone ? 0.09 : 0.22; g.fan.material.color.set(hit && odd ? '#ff6a3a' : '#ffd77a');
    g.mark.visible = !this.alarm && (g.see > 0.12 || g.hear > 0.3); g.mark.material.map = g.see > 0.12 ? g.q2 : g.q1;
    const now = g.wait > 0 ? clear && d < R && Math.abs(wrap(Math.atan2(dx, dz) - y)) < 0.44 : hit; return now ? odd : 0;
  }
  // Weg der Wache um Möbel herum: Raster mit 0,5 m, vom Ziel aus geflutet. Liefert den nächsten Punkt zum Hinlaufen oder null
  #weg(g, tx, tz, dt) {
    const S = 0.5, W = this.place.w / 2 - 0.6, x0 = -W, z0 = this.zA + 0.5, nx = Math.floor(2 * W / S) + 1, nz = Math.floor((-0.5 - z0) / S) + 1; if (nx < 2 || nz < 2) return null;
    const px = this.place.x, pz = this.place.z, zu = (x, z, r) => this.solids.some((b) => !b.off && x + px > b.x0 - r && x + px < b.x1 + r && z + pz > b.z0 - r && z + pz < b.z1 + r);
    const naechste = (N, x, z) => { let best = -1, bd = 9; for (let k = 0; k < N.length; k++) if (N[k]) { const d = Math.hypot(x0 + (k % nx) * S - x, z0 + Math.floor(k / nx) * S - z); if (d < bd) { bd = d; best = k; } } return bd < 1.6 ? best : -1; };
    g.wegT = (g.wegT || 0) - dt;
    if (!g.wegF || g.wegT <= 0 || Math.hypot(tx - g.wegX, tz - g.wegZ) > 0.7) {
      g.wegT = 2; g.wegX = tx; g.wegZ = tz; const N = new Uint8Array(nx * nz); for (let k = 0; k < N.length; k++) N[k] = zu(x0 + (k % nx) * S, z0 + Math.floor(k / nx) * S, 0.34) ? 0 : 1;
      const F = g.wegF = new Int32Array(nx * nz).fill(-1), s = naechste(N, tx, tz), Q = []; if (s >= 0) { F[s] = 0; Q.push(s); }
      for (let i = 0; i < Q.length; i++) { const k = Q[i], cx = k % nx; for (const [n, ok] of [[k - 1, cx > 0], [k + 1, cx < nx - 1], [k - nx, k >= nx], [k + nx, k < nx * (nz - 1)]]) if (ok && N[n] && F[n] < 0) { F[n] = F[k] + 1; Q.push(n); } }
    }
    const F = g.wegF, frei = (x, z) => { const d = Math.hypot(x - g.x, z - g.z), n = Math.ceil(d / 0.2); for (let i = 1; i <= n; i++) if (zu(g.x + (x - g.x) * i / n, g.z + (z - g.z) * i / n, 0.28)) return false; return true; };
    if (frei(tx, tz)) return [tx, tz];
    let k = -1, bd = 1.6; for (let i = 0; i < F.length; i++) if (F[i] >= 0) { const d = Math.hypot(x0 + (i % nx) * S - g.x, z0 + Math.floor(i / nx) * S - g.z); if (d < bd) { bd = d; k = i; } } if (k < 0) return null;
    let ziel = [x0 + (k % nx) * S, z0 + Math.floor(k / nx) * S];
    for (let i = 0; i < 12 && F[k] > 0; i++) { const cx = k % nx, n = [[k - 1, cx > 0], [k + 1, cx < nx - 1], [k - nx, k >= nx], [k + nx, k < nx * (nz - 1)]].find(([q, ok]) => ok && F[q] === F[k] - 1); if (!n) break; k = n[0]; const p = [x0 + (k % nx) * S, z0 + Math.floor(k / nx) * S]; if (frei(p[0], p[1])) ziel = p; else if (i > 1) break; }
    return ziel;
  }
  // ---- zu zweit
  #duoTick(dt) {
    const P = this.p, D = P.duo, out = !this.inside && !D.mateInside;
    if (out && this.carries && this.phase === 'fahren') { this.phase = 'flucht'; this.mark.visible = false; P.banner(this.alarm ? 'ALLE DRAUSSEN!' : 'KEINER HAT WAS GEMERKT!', `${this.loot} Coins dabei. Zusammen zum ${this.d.plane ? 'Flugzeug am Flugplatz' : 'Hubschrauber'}!`, 3.2); }
    if (this.phase === 'leer') this.phase = 'fahren';
    if (D.host && this.alarm && out && !this.carries && P.stars === 0 && this.alarmT > 5) { this.#reset(); D.send('reset'); }
    // Gespräch mit dem Wachmann: ab 32 s Warnung, ab 40 s misstrauisch, weggehen beendet es
    if (D.talk >= 0) {
      const g = this.guards[D.talk], [x, z] = this.local(P.crew.walker.physics.position); D.talkT += dt; if (!g || !this.inside || Math.hypot(g.x - x, g.z - z) > 5.2) D.endTalk(); else { const w = P.crew.walker.physics; if (w.speed < 0.4) w.yaw += wrap(Math.atan2(g.x - x, g.z - z) - w.yaw) * Math.min(1, dt * 6); this.calmT = 6; this.sus = Math.max(0, this.sus - dt * 0.25); if (D.talkT > 32 && !D.warned) { D.warned = true; P.banner('ER SCHAUT AUF DIE UHR …', 'Gleich wird er misstrauisch. Mach Schluss!', 2.4); } if (D.talkT > 40) { this.talkCd = 12; D.endTalk(true); } }
    } else D.warned = false;
    D.speech(P.crew.walker.fig.root, D.talk >= 0); const k = D.talk >= 0 ? D.talk : D.d?.tk ?? -1; if (this.guards[k]) D.speech(this.guards[k].f.root, true, true); else D.speech(this.guards[0].f.root, false, true);
  }
  // Zu zweit: wer aufrecht und ruhig auf den Wachmann zugeht, will nur reden – das macht ihn kaum misstrauisch
  #polite(zone, run, duck, loot) { const D = this.p.duo; return !!D && !D.gone && !this.alarm && !zone && !run && !duck && !loot && !(this.talkCd > 0); }
  // Wer redet gerade mit diesem Wachmann? -> [x, z]
  #talker(g) { const D = this.p.duo, k = this.guards.indexOf(g); if (D.talk === k) return this.local(this.p.crew.walker.physics.position); if (D.mateInside && D.d.tk === k) return this.local(D.body.position); return null; }
  // Host: Sieht oder hört er auch den Freund?
  #mateSense(g, dt, tk) {
    const D = this.p.duo; if (!D.host || !D.mateInside) { g.see2 = g.hear2 = 0; return null; } const [x, z] = this.local(D.body.position), d = Math.hypot(x - g.x, z - g.z), duck = D.d.pose === 'crouch', sp = Math.abs(D.d.s), hall = z > this.zA + 0.2, zone = !hall || this.staff(x, z), R = duck ? g.R * 0.75 : g.R, odd = (!this.open || zone ? 1 : sp > 5.4 ? 0.55 : duck ? 0.3 : 0) * (this.#polite(zone, sp > 5.4, duck, false) ? 0.1 : 1);
    const hit = !tk && !(g.down > 0) && hall && odd && !this.#blocked(g.x, g.z, x, z, duck) && ((d < R && Math.abs(wrap(Math.atan2(x - g.x, z - g.z) - g.yaw)) < 0.44) || (d < 1.5 && !duck)), loud = tk || !hall || duck || this.alarm ? 0 : sp > 5.4 ? 7.5 : sp > 3 && (!this.open || zone) ? 3.4 : 0;
    g.see2 = Math.max(0, Math.min(1, (g.see2 || 0) + (hit ? dt * 1.6 * odd * Math.max(0.35, 1.5 - d / R) : -dt * 0.5))); g.hear2 = Math.max(0, Math.min(1, (g.hear2 || 0) + (d < loud ? dt * 2.4 : -dt * 0.5)));
    const [mx, mz] = this.local(this.p.crew.walker.physics.position), me = this.inside && mz > this.zA + 0.2 ? Math.hypot(mx - g.x, mz - g.z) : 1e9; return { see: g.see2, hear: g.hear2, x, z, first: this.alarm ? hall && d < me : me > 1e8 || g.see2 + g.hear2 > g.see + g.hear };
  }
  // Nicht Host: Wachmann bewegt sich so, wie es der Host sagt
  #guardNet(g, dt, hit, odd, zone) {
    const n = g.net; if (n) { const k = 1 - Math.exp(-dt * 10); if (Math.hypot(n.x - g.x, n.z - g.z) > 4) { g.x = n.x; g.z = n.z; } g.x += (n.x - g.x) * k; g.z += (n.z - g.z) * k; g.yaw += wrap(n.yaw - g.yaw) * k; g.v = n.v; g.down = n.down ? 1 : 0; g.wait = 0; }
    const [x, z] = this.local(this.p.crew.walker.physics.position); if (this.alarm && this.inside && !g.down && Math.hypot(x - g.x, z - g.z) < 0.95 && !(this.grabT > this.time)) { this.grabT = this.time + 5; this.p.duo.send('grab', this.guards.indexOf(g)); this.#grabbed(g, true); }
    g.f.root.position.set(g.x, 0.02, g.z); g.f.root.rotation.y = g.yaw; g.f.animate(dt || 0.016, g.v > 0.3 ? g.v : 0, g.down ? 'down' : n?.tk ? (Math.floor(this.time / 3) % 2 ? 'talk' : null) : this.open || this.alarm ? null : 'torch');
    g.fan.position.x = g.x; g.fan.position.z = g.z; g.fan.rotation.y = g.yaw; g.fan.visible = !g.down && !this.alarm; g.fan.material.opacity = hit && odd ? 0.5 : this.open && !zone ? 0.09 : 0.22; g.fan.material.color.set(hit && odd ? '#ff6a3a' : '#ffd77a');
    const s = Math.max(g.see, n?.see || 0), h = Math.max(g.hear, n?.hear || 0); g.mark.visible = !this.alarm && (s > 0.12 || h > 0.3); g.mark.material.map = s > 0.12 ? g.q2 : g.q1; return hit ? odd : 0;
  }
  // Wachmann erwischt dich: eine Tasche ist weg, er stolpert, du kannst weiter
  #grabbed(g, net = false) {   // beim zweiten Mal ist er außer Puste
    const P = this.p, w = P.crew.walker.physics; if (!net) g.down = (g.grabs = (g.grabs || 0) + 1) > 1 ? 1e9 : 5; P.cine.slow(0.3, 0.7); P.cine.shake = 0.8; P.game.audio.crash?.(0.2); P.crew.stumble(0.5); w.velocity.set(Math.sin(g.yaw) * 5, 0, Math.cos(g.yaw) * 5);
    if (P.duo ? this.mine > (this.myDia ? 1 : 0) && this.taken : this.taken) { this.taken--; this.mine--; P.duo?.send('lose'); P.crew.load = this.load; P.banner('GERADE NOCH WEG!', `Eine Tasche verloren (-${this.c.value}). Lauf!`, 2); } else P.banner('GERADE NOCH WEG!', g.grabs > 1 ? 'Der Wachmann ist außer Puste. Lauf!' : 'Lauf!', 1.6);
  }
  #carry() { if (this.back) return; const b = this.back = this.p.crew.coupBag = buildBag(); b.scale.setScalar(1.15); b.position.set(0, 0.2, -0.24); this.p.crew.walker.fig.chest.add(b); }

  #win(net = false) {
    this.phase = 'fertig'; const P = this.p, g = P.game, D = P.duo; if (D && !net) D.send('win'); const half = D && P.crew.mode === 'spec', n = Math.round(this.loot / (half ? 2 : 1)), full = this.taken >= this.c.bags, sv = g.save.pursuit ||= { escapes: 0, best: 0, bestTime: 0, level: 1 }; P.earn(n, `${this.c.name}: ${n} Coins Beute`); const stil = this.stil.ergebnis(n); if (stil.bonus) P.earn(stil.bonus, `Stil-Bonus: ${stil.bonus} Coins`);
    const mayUp = !D || (sv.coup || 1) >= this.level, next = mayUp && this.level < COUPS.length && (sv.coup || 1) <= this.level; if (mayUp) sv.coup = Math.max(sv.coup || 1, Math.min(COUPS.length, this.level + 1)); sv.done = { ...(sv.done || {}), [this.c.id]: Math.max(sv.done?.[this.c.id] ?? -1, this.diff) }; writeSave(g.save); P.over = true; P.setStars(0); g.audio.fanfare();
    const html = `<h2 class="win">COUP GESCHAFFT!</h2><p class="pu-res-sub">${this.c.icon} ${this.c.name} · ${this.d.icon} ${this.d.name}${full ? ' · Alles mitgenommen!' : ''}${D ? ` · Zu zweit mit ${D.name.replace(/[<>&"]/g, '')}${half ? ' (halbe Beute)' : ''}` : ''}${next ? ` · Neu frei: ${COUPS[this.level].name}` : ''}</p>${this.ein.news}${this.stil.html(stil)}
      <div class="pu-res-grid"><div><b>${this.taken}/${this.c.bags}${this.diamond ? ' 💎' : ''}</b><small>Taschen</small></div>${this.flight ? `<div><b>${this.flight.hit}/${this.flight.rings.length}</b><small>Ringe</small></div>` : ''}<div><b>${Math.round(this.time)} s</b><small>Zeit</small></div><div><b>+${P.coins}</b><small>Coins verdient</small></div></div>
      <div class="pu-res-btns">${this.level < COUPS.length ? '<button class="btn cyan" data-pu="next">Nächster Coup</button>' : ''}<button class="btn ${this.level < COUPS.length ? 'ghost' : 'cyan'}" data-pu="again">Nochmal</button><button class="btn ghost" data-pu="menu">Menü</button></div>`;
    const show = () => P.result(html, { next: () => { sv.playCoup = this.level + 1; writeSave(g.save); g.startPursuit(true); } });
    P.crew.ending(() => (D ? show() : P.replay.play(show)), n);
  }

  draw(x, H, k, time) { this.ein.draw(x, H, k); if (this.flight && this.p.crew.aloft) return this.flight.draw(x, H, k); const t = this.target; if (!t || this.inside) return; x.strokeStyle = x.fillStyle = '#ffd23a'; x.lineWidth = 3; x.beginPath(); x.arc((t.x + H) * k, (t.z + H) * k, 5 + (time * 6) % 6, 0, 7); x.stroke(); x.beginPath(); x.arc((t.x + H) * k, (t.z + H) * k, 4, 0, 7); x.fill(); }
  dispose() { this.ein.dispose(); this.stil.dispose(); this.flight?.dispose(); this.station?.open(0); this.place.zu?.(0); this.p.city.group.visible = true; this.place.group.visible = true; this.group.removeFromParent(); this.el.remove(); this.susEl.remove(); this.group.traverse((o) => { o.geometry?.dispose?.(); }); }
}
