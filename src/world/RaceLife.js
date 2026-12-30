import { Streckenrand } from './Streckenrand.js?v=20261230153752';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TEAMS } from '../config.js?v=20261230153752';
import { belebt, neuUhr } from './Leute.js?v=20261230153752';
import { an, nr, teile } from './F1Foto.js?v=20261230153752';

// Leben neben der Rennstrecke: gemähter Rasen, Werbebanden, Bremstafeln, Fan-Zonen, Fahnen, Teamlaster,
// Sponsoren-Bögen, Streckenposten, Heißluftballons und die Flugstaffel beim Start.
// Alles ist zusammengefasst (wenige Zeichen-Aufrufe), damit es flüssig bleibt.
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);

function rnd(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(1, 1, 1, 8), CONE4 = new THREE.ConeGeometry(0.72, 1, 4).rotateY(Math.PI / 4);

// Sammelt gefärbte Teile und macht daraus Meshes je Streckenbereich
class Bag {
  constructor() { this.cells = new Map(); }
  add(src, color, pos, yaw, local = [0, 0, 0], scale = [1, 1, 1], tilt = 0, foto = null) {
    const g = src.clone(); if (this.foto) nr(g, foto); g.deleteAttribute('uv');
    g.scale(...scale); if (tilt) g.rotateX(tilt); g.translate(...local); g.applyMatrix4(M4.compose(pos, Q.setFromAxisAngle(UP, yaw), ONE));
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    const k = Math.floor(pos.x / 420) + '|' + Math.floor(pos.z / 420);
    if (!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k).push(g);
  }
  build(group, mat, shadow = true) {
    for (const list of this.cells.values()) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = shadow; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); }
  }
}

const ADS = [['APEX RUSH', '#ff2e88', '#ffffff'], ['NEON COLA', '#00b8d9', '#04121c'], ['TURBO TYRES', '#ffd21f', '#111111'], ['VOLT ENERGY', '#111418', '#7dff3a'], ['SKYLINE AIR', '#1746c9', '#ffffff'], ['PIXEL BANK', '#ffffff', '#c3122f'], ['ORBIT WATCH', '#0c2b24', '#e7c773'], ['MEGA BYTE', '#5b1fd1', '#ffffff']];
function adAtlas() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d');
  ADS.forEach(([t, bg, fg], i) => { const y = i * 128; x.fillStyle = bg; x.fillRect(0, y, 1024, 128); x.fillStyle = fg; x.globalAlpha = 0.16; for (let k = -1; k < 9; k++) { x.beginPath(); x.moveTo(k * 130, y + 128); x.lineTo(k * 130 + 60, y); x.lineTo(k * 130 + 90, y); x.lineTo(k * 130 + 30, y + 128); x.fill(); } x.globalAlpha = 1; x.font = 'italic 900 92px "Barlow Condensed", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 512, y + 68); });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; return tex;
}
function boardTex() {
  const c = document.createElement('canvas'); c.width = 384; c.height = 128; const x = c.getContext('2d');
  ['150', '100', '50'].forEach((t, i) => { x.fillStyle = '#ffffff'; x.fillRect(i * 128, 0, 128, 128); x.fillStyle = '#111'; x.fillRect(i * 128 + 6, 6, 116, 116); x.fillStyle = '#fff'; x.font = '900 66px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, i * 128 + 64, 68); });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}

export class RaceLife {
  constructor(track, decor, { quality = 'high', scenery = 'park', night = false, rain = false } = {}) {
    this.track = track; this.decor = decor; this.group = new THREE.Group(); this.group.name = 'RaceLife'; this.t = 0; this.night = night; this.q = quality;
    this.uTime = { value: 0 }; this.uCheer = { value: 0 }; this.r = rnd(track.samples.length * 77 + 5); this.many = quality === 'medium' ? 0.5 : 1; this.kind = scenery;
    this.bag = new Bag(); this.bag.foto = an(); this.mat = teile(new THREE.MeshLambertMaterial({ vertexColors: true }));
    const fc = scenery === 'follower';
    const tag = (n) => { for (const o of this.group.children) o.name ||= n; };
    if (quality === 'high' && !fc && ['park', 'coast', 'mountain'].includes(scenery)) { this.#mowing(); tag('mow'); }
    this.#brakeBoards();
    if (!fc) { this.#adWalls(); this.#arches(); tag('ads'); this.#trucks(); this.#fanZones(); tag('fans'); }
    try { this.rand = new Streckenrand(track, decor, { quality, scenery, night, rain }); this.group.add(this.rand.group); } catch (e) { console.error('Streckenrand', e); } this.#treeLine(); tag('trees');
    this.#marshals(); tag('marshal');
    if (!rain) { this.#balloons(); tag('balloon'); }
    this.bag.build(this.group, this.mat); tag('bag');
  }

  #col(smp, sign, off, y) { return [smp.pos.x + smp.side.x * off * sign, y + smp.h, smp.pos.z + smp.side.z * off * sign]; }

  // gemähte Streifen im Rasen (heller/dunkler im Wechsel)
  #mowing() {
    const tr = this.track, P = [], I = [], C = []; let v = 0;
    for (const sign of [1, -1]) for (let i = 0; i < tr.samples.length; i++) {
      const a = tr.at(i), b = tr.at(i + 1); if (a.gravel === sign || b.gravel === sign) continue;
      const k = Math.floor(a.s / 9) % 2, wa = (sign > 0 ? a.wallPlus : a.wallMinus) - 0.4, wb = (sign > 0 ? b.wallPlus : b.wallMinus) - 0.4, ia = tr.halfWidth + (a.curb ? 1.7 : 0.25), ib = tr.halfWidth + (b.curb ? 1.7 : 0.25); if (wa < ia + 1 || wb < ib + 1) continue;
      P.push(...this.#col(a, sign, ia, 0.018), ...this.#col(a, sign, wa, 0.018), ...this.#col(b, sign, ib, 0.018), ...this.#col(b, sign, wb, 0.018));
      for (let q = 0; q < 4; q++) C.push(...(k ? [0.8, 1, 0.4, 0.2] : [0, 0.1, 0.02, 0.27]));
      I.push(...(sign > 0 ? [v, v + 2, v + 1, v + 1, v + 2, v + 3] : [v, v + 1, v + 2, v + 1, v + 3, v + 2])); v += 4;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
    const n = new Float32Array(P.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); m.receiveShadow = true; m.renderOrder = 1; this.group.add(m);
  }

  // Werbebanden direkt hinter der Leitplanke auf den Geraden
  #adWalls() {
    const tr = this.track, P = [], U = [], I = [], N = []; let v = 0, n = 0; const L = 12, tun = tr.layout.tunnel;
    for (const sign of [1, -1]) for (let s = 0; s < tr.length - L; s += L + 0.4) {
      if (tun && s / tr.length > tun[0] - 0.02 && s / tr.length < tun[1] + 0.02) continue;
      const a = tr.at(Math.round(s / tr.ds)), b = tr.at(Math.round((s + L) / tr.ds)); if (Math.abs(a.curvature) > 1 / 160 || Math.abs(b.curvature) > 1 / 160 || a.h > 0.5) continue;
      if (sign < 0 && this.decor.boxen && s > 62 && s < 238) continue;   // freie Sicht in die Boxengasse
      if (Math.floor(s / 150) % 3 === (sign > 0 ? 1 : 2)) continue;   // Lücken, damit man noch etwas von der Landschaft sieht
      const wa = (sign > 0 ? a.wallPlus : a.wallMinus) + 0.7, wb = (sign > 0 ? b.wallPlus : b.wallMinus) + 0.7, ad = (n++ >> 2) % ADS.length;
      const p = [this.#col(a, sign, wa, 0.95), this.#col(b, sign, wb, 0.95), this.#col(a, sign, wa, 2.15), this.#col(b, sign, wb, 2.15)], flip = sign < 0; for (const q of p) { P.push(...q); N.push(-a.side.x * sign, 0, -a.side.z * sign); }
      const v0 = 1 - (ad + 1) / 8 + 0.002, v1 = 1 - ad / 8 - 0.002, l = flip ? 1 : 0, r = 1 - l; U.push(r, v0, l, v0, r, v1, l, v1); I.push(...(flip ? [v, v + 2, v + 1, v + 1, v + 2, v + 3] : [v, v + 1, v + 2, v + 1, v + 3, v + 2])); v += 4;
    }
    if (!v) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
    const tex = this.atlas = adAtlas(); this.adMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: this.night ? 0.75 : 0.06 }); this.group.add(new THREE.Mesh(g, this.adMat));
  }

  // Bremstafeln 150 / 100 / 50 vor den harten Bremszonen: hilft wirklich beim Fahren
  #brakeBoards() {
    const tr = this.track, v = tr.speedProfile, n = v.length, geos = []; let last = -1e9;
    for (let i = 0; i < n; i++) {
      // tiefster Punkt einer Bremszone: vorher deutlich schneller
      const j = (i + n - Math.round(120 / tr.ds)) % n; if (!(v[i] < v[(i + 1) % n] && v[i] <= v[(i + n - 1) % n] && v[j] > v[i] * 1.55) || i * tr.ds - last < 160) continue; last = i * tr.ds;
      const smp = tr.at(i), sign = smp.curvature > 0 ? -1 : 1;
      [150, 100, 50].forEach((d, k) => { const s = i * tr.ds - d, a = tr.at(Math.round(s / tr.ds)), w = (sign > 0 ? a.wallPlus : a.wallMinus) - 1.1; if (w < tr.halfWidth + 2 || a.h > 1) return; const pos = new THREE.Vector3(...this.#col(a, sign, w, 0)), yaw = Math.atan2(-a.tangent.x, -a.tangent.z);
        const g = new THREE.PlaneGeometry(1.15, 1.15); const u = g.attributes.uv; for (let q = 0; q < 4; q++) u.setX(q, (u.getX(q) + k) / 3); g.translate(0, 1.5, 0.06); g.applyMatrix4(M4.compose(pos, Q.setFromAxisAngle(UP, yaw), ONE)); geos.push(g); this.bag.add(BOX, '#d9dde4', pos, yaw, [0, 0.75, 0], [0.09, 1.5, 0.07]); this.bag.add(BOX, '#c3122f', pos, yaw, [0, 1.5, 0], [1.22, 1.22, 0.06]); });
    }
    if (geos.length) { const t = boardTex(); this.group.add(new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: this.night ? 0.7 : 0.15 }))); }
  }

  // Sponsoren-Bögen über der Strecke auf den Geraden
  #arches() {
    const tr = this.track, tun = tr.layout.tunnel; let last = -1e9, n = 0; const geos = [];
    for (let s = 420; s < tr.length - 160 && n < 3; s += 10) {
      if (s - last < 420 || (tun && s / tr.length > tun[0] - 0.05 && s / tr.length < tun[1] + 0.05)) continue; let ok = true; for (let q = -40; q <= 70; q += 10) { const a = tr.at(Math.round((s + q) / tr.ds)); if (Math.abs(a.curvature) > 1 / 420 || a.h > 0.3) ok = false; } if (!ok) continue; last = s; n++;
      const a = tr.at(Math.round(s / tr.ds)), W = Math.max(a.wallPlus, a.wallMinus) + 1.4, yaw = Math.atan2(-a.tangent.x, -a.tangent.z), pos = a.pos.clone().setY(a.h), col = ['#ff2e88', '#00c2e8', '#ffb800'][n % 3];
      const R = 26; for (let k = 0; k < R; k++) { const q = (x) => { const w = x / R * Math.PI; return [Math.cos(w) * W, Math.pow(Math.sin(w), 0.55) * 9.6]; }, [x0, y0] = q(k), [x1, y1] = q(k + 1), len = Math.hypot(x1 - x0, y1 - y0) + 0.25, g = BOX.clone(); g.scale(len, 1.7, 2.2); g.rotateZ(Math.atan2(y1 - y0, x1 - x0)); g.translate((x0 + x1) / 2, (y0 + y1) / 2, 0); this.bag.add(g, k % 4 < 2 ? col : '#f4f6fa', pos, yaw); }
      for (const sd of [1, -1]) { const g = new THREE.PlaneGeometry(22, 2.5), u = g.attributes.uv, ad = (n * 3 + (sd > 0 ? 0 : 1)) % 8; for (let q = 0; q < 4; q++) u.setY(q, 1 - (ad + 1) / 8 + 0.003 + u.getY(q) * (1 / 8 - 0.006)); if (sd < 0) g.rotateY(Math.PI); g.translate(0, 7.6, sd * 1.2); g.applyMatrix4(M4.compose(pos, Q.setFromAxisAngle(UP, yaw), ONE)); geos.push(g); }
      this.bag.add(BOX, '#11151f', pos, yaw, [0, 7.6, 0], [22.6, 2.9, 2.2]);
    }
    if (geos.length) this.group.add(new THREE.Mesh(mergeGeometries(geos), this.adMat || new THREE.MeshStandardMaterial({ map: this.atlas = adAtlas() })));
  }

  // Fahrerlager: Teamlaster in Teamfarben hinter dem Boxengebäude
  #trucks() {
    if (this.decor.boxen) return;   // das Fahrerlager steht schon
    const D = this.decor, teams = Object.values(TEAMS), b = this.bag; let i = 0;
    for (let row = 0; row < 2; row++) for (let s = 70; s < 250; s += 9) {
      const { pos, yaw } = D.besideTrack(s, -1, 42 + row * 24); if (!D.isFree(D.footprint(pos, yaw, 5, 17), 6)) continue; const t = teams[i++ % teams.length], c = t.colors?.primary || t.primary || t.color || '#ff2e88', c2 = t.colors?.secondary || '#f4f6fa';
      b.add(BOX, c, pos, yaw, [0, 2.45, -9], [2.7, 3.1, 11.5]); b.add(BOX, c2, pos, yaw, [0, 1.5, -9], [2.74, 0.5, 11.54]); b.add(BOX, c, pos, yaw, [0, 1.75, -1.6], [2.5, 2.4, 2.4]); b.add(BOX, '#101722', pos, yaw, [0, 2.25, -0.38], [2.2, 0.95, 0.1]);
      for (const z of [-1.4, -6, -12.4, -13.8]) b.add(BOX, '#14161b', pos, yaw, [0, 0.5, z], [2.6, 1, 0.95]); D.occupy(pos, 5);
    }
  }

  // Fan-Zonen: Zelte, Fahnen und Leute direkt an der Bande
  #fanZones() {
    const tr = this.track, D = this.decor, r = this.r, ppl = [], flags = [], cols = ['#ff2e88', '#00c2e8', '#ffb800', '#e2182c', '#19b35a', '#ff7a1a', '#f4f6fa', '#3657ff'], skin = ['#f0c9a4', '#c98f63', '#8a5a3b', '#e0ad80'], tun = tr.layout.tunnel, desert = this.kind === 'desert' || this.kind === 'polar'; let zones = 0, sgn = 1; const max = Math.round((this.kind === 'city' || this.kind === 'harbor' ? 12 : 20) * this.many);
    for (let s = 300; s < tr.length - 40 && zones < max; s += 46) {
      if (tun && s / tr.length > tun[0] - 0.03 && s / tr.length < tun[1] + 0.03) continue; sgn = -sgn; if (r() < 0.18) continue;
      const { pos, yaw } = D.besideTrack(s, sgn, 2.6); if (!D.isFree(D.footprint(pos, yaw, 30, 15), 1.2)) continue; zones++; for (const p of D.footprint(pos, yaw, 30, 15)) D.occupy(p, 6);
      const ax = Math.cos(yaw), az = -Math.sin(yaw), bx = -Math.sin(yaw), bz = -Math.cos(yaw), at = (x, z) => new THREE.Vector3(pos.x + ax * x + bx * z, 0, pos.z + az * x + bz * z), main = cols[(r() * cols.length) | 0];
      for (let k = 0; k < 3; k++) { const p = at(-10 + k * 10 + r() * 2, 11 + r() * 2), c = r() < 0.55 ? main : cols[(r() * 8) | 0]; this.bag.add(CONE4, c, p, yaw, [0, 3.3, 0], [4.6, 1.7, 4.6]); this.bag.add(BOX, '#f4f6fa', p, yaw, [0, 2.35, 0], [4.65, 0.28, 4.65]); for (const [x, z] of [[-2.1, -2.1], [2.1, -2.1], [-2.1, 2.1], [2.1, 2.1]]) this.bag.add(BOX, '#c9ced8', p, yaw, [x, 1.15, z], [0.1, 2.3, 0.1]); if (r() < 0.7) this.bag.add(BOX, main, p, yaw, [0, 0.5, 1.4], [3.4, 1, 0.7]); }
      // Zuschauer-Hügel in drei Stufen
      const stoff = this.kind === 'polar' ? 'schnee' : desert ? 'sand' : this.kind === 'city' || this.kind === 'harbor' ? 'beton' : 'gras', hill = an() && this.kind === 'polar' ? '#e8eef6' : desert ? '#d9b981' : this.kind === 'city' || this.kind === 'harbor' ? '#8b929e' : '#5f9a3c'; for (let k = 0; k < 3; k++) this.bag.add(BOX, k % 2 ? new THREE.Color(hill).multiplyScalar(0.9).getStyle() : hill, at(0, 0), yaw, [0, 0.75 + k * 0.4, -1 - k * 1.9], [30, 1.5 + k * 0.8, 1.9], 0, stoff);
      const n = Math.round((this.q === 'medium' ? 16 : 34) * (desert ? 0.6 : 1)); for (let k = 0; k < n; k++) { const st = (r() * 3) | 0, z = 0.5 + st * 1.9 + r() * 1.1; ppl.push({ p: at(-14 + r() * 28, z).setY(1.5 + st * 0.8), y: yaw + (r() - 0.5) * 0.7, s: 0.92 + r() * 0.16, c: r() < 0.5 ? main : cols[(r() * 8) | 0], k: skin[(r() * 4) | 0] }); }
      for (let k = 0; k < 3; k++) flags.push({ p: at(-13 + k * 13, 4.6), y: r() * 6, c: k === 1 ? main : cols[(r() * 8) | 0], h: 6.5 });
    }
    for (let s = 10; s < 400; s += 26) { const { pos, yaw } = D.besideTrack(s, 1, 2); const a = tr.at(Math.round(s / tr.ds)); if (Math.abs(a.curvature) > 1 / 300 || a.h > 1) continue; flags.push({ p: pos, y: yaw, c: cols[(s / 26 | 0) % 8], h: 8 }); }
    // Menschen: ein einfacher Körper mit Kopf und Armen, hüpfen in der Grafikkarte
    if (ppl.length && D.echt) {   // echte Menschen (Hoch am Computer und Ultra)
      this.uhr = neuUhr(); this.uhr.uLift.value = this.night ? 0.4 : 0.08; const cells = new Map(); this.people = []; for (const q of ppl) { const k = Math.floor(q.p.x / 160) + '|' + Math.floor(q.p.z / 160); if (!cells.has(k)) cells.set(k, []); cells.get(k).push({ x: q.p.x, y: q.p.y, z: q.p.z, yaw: q.y, gr: q.s, shirt: q.c, hose: ['#2c3a55', '#1b1b1d', '#8b7d5e', '#46597a'][(r() * 4) | 0], art: (r() * 4) | 0, tun: [0, 0, 1, 2, 3, 4][(r() * 6) | 0], kraft: 0.4 + r() * 0.6, kurz: r() < 0.4 ? 1 : 0 }); }
      for (const list of cells.values()) { const m = belebt(list, this.uhr, r); m.userData.dynamic = true; this.group.add(m); this.people.push(m); } this.nPeople = ppl.length;
    } else if (ppl.length) {
      const part = (g, cr, sc, tr2) => { const q = g.clone(); q.deleteAttribute('uv'); q.scale(...sc); q.translate(...tr2); const a = new Float32Array(q.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = cr[0]; a[i + 1] = cr[1]; a[i + 2] = cr[2]; } q.setAttribute('part', new THREE.BufferAttribute(a, 3)); return q; };
      const head = new THREE.IcosahedronGeometry(1, 0).toNonIndexed(), B = BOX.toNonIndexed();
      const g = mergeGeometries([part(B, [1, 0, 0], [0.46, 0.62, 0.26], [0, 1.12, 0]), part(B, [0, 0, 1], [0.38, 0.82, 0.22], [0, 0.41, 0]), part(head, [0, 1, 0], [0.14, 0.17, 0.15], [0, 1.6, 0]), part(B, [1, 0, 0], [0.12, 0.6, 0.13], [-0.32, 1.52, 0.04]), part(B, [1, 0, 0], [0.12, 0.6, 0.13], [0.32, 1.52, 0.04]), part(B, [0, 0, 1], [0.27, 0.09, 0.27], [0, 1.72, -0.02])]);
      g.computeVertexNormals(); const mat = new THREE.MeshLambertMaterial(); mat.onBeforeCompile = (sh) => { sh.uniforms.uTime = this.uTime; sh.uniforms.uCheer = this.uCheer; sh.vertexShader = 'attribute vec3 part; attribute vec3 skinC; varying vec3 vPart; varying vec3 vSkin; uniform float uTime, uCheer;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPart = part; vSkin = skinC; float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3; float hop = max(0., sin(uTime * (5. + fract(ph) * 3.) + ph)); transformed.y += hop * (0.05 + 0.22 * uCheer); transformed.x += sin(uTime * 2.2 + ph) * 0.05 * smoothstep(0.6, 1.8, transformed.y);'); sh.fragmentShader = 'varying vec3 vPart; varying vec3 vSkin;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = diffuseColor.rgb * vPart.r + vSkin * vPart.g + vec3(.05,.07,.13) * vPart.b;'); }; mat.customProgramCacheKey = () => 'fanzone';
      const cells = new Map(); for (const q of ppl) { const k = Math.floor(q.p.x / 220) + '|' + Math.floor(q.p.z / 220); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(q); }
      const col = new THREE.Color(), sc = new THREE.Vector3(); this.people = [];
      for (const list of cells.values()) { const gg = g.clone(), sk = new Float32Array(list.length * 3), m = new THREE.InstancedMesh(gg, mat, list.length); list.forEach((q, i) => { m.setMatrixAt(i, M4.compose(q.p, Q.setFromAxisAngle(UP, q.y), sc.setScalar(q.s))); m.setColorAt(i, col.set(q.c)); col.set(q.k).toArray(sk, i * 3); }); gg.setAttribute('skinC', new THREE.InstancedBufferAttribute(sk, 3)); m.computeBoundingSphere(); m.userData.dynamic = true; this.group.add(m); this.people.push(m); }
      this.nPeople = ppl.length;
    }
    if (flags.length) {
      const fl = new THREE.PlaneGeometry(2.6, 1.5, 8, 1); fl.translate(1.3, 0, 0); const m = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }); m.onBeforeCompile = (sh) => { sh.uniforms.uTime = this.uTime; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float fw = position.x / 2.6; transformed.z += sin(position.x * 2.6 - uTime * 6. + instanceMatrix[3].x) * 0.28 * fw; transformed.y -= fw * fw * 0.25;'); }; m.customProgramCacheKey = () => 'fanflag';
      const im = new THREE.InstancedMesh(fl, m, flags.length), c = new THREE.Color(), v = new THREE.Vector3(); flags.forEach((f, i) => { v.copy(f.p); v.y = f.h - 0.85; im.setMatrixAt(i, M4.compose(v, Q.setFromAxisAngle(UP, 0.6 + (i % 5) * 0.06), ONE)); im.setColorAt(i, c.set(f.c)); this.bag.add(CYL, '#e8ebf0', f.p, 0, [0, f.h / 2, 0], [0.05, f.h, 0.05]); }); im.computeBoundingSphere(); this.group.add(im);
    }
  }

  // Streckenposten in Orange mit Flagge (gelb bei Safety Car)
  #marshals() {
    const tr = this.track, D = this.decor, list = []; let last = -1e9;
    tr.samples.forEach((smp) => { if (Math.abs(smp.curvature) < 1 / 110 || smp.s - last < 130 || smp.h > 1) return; last = smp.s; const sign = smp.curvature > 0 ? 1 : -1, b = D.besideTrack(smp.s, sign, 1.7); list.push(b); });
    const b = this.bag; for (const { pos, yaw } of list) {
      b.add(BOX, '#ff6a13', pos, yaw, [0, 1.75, 0], [0.5, 0.7, 0.3]); b.add(BOX, '#ff6a13', pos, yaw, [0, 1.0, 0], [0.42, 0.85, 0.26]); b.add(BOX, '#f4f6fa', pos, yaw, [0, 1.8, 0], [0.52, 0.09, 0.32]); b.add(CYL, '#e0ad80', pos, yaw, [0, 2.22, 0], [0.13, 0.24, 0.13]); b.add(CYL, '#f4f6fa', pos, yaw, [0, 2.37, 0], [0.16, 0.1, 0.16]); b.add(BOX, '#394150', pos, yaw, [0, 0.28, 0], [2.4, 0.56, 1.4]); b.add(CYL, '#ff6a13', pos, yaw, [0.36, 2.15, 0.08], [0.06, 0.7, 0.06]);
    }
    if (!list.length) return; const g = new THREE.PlaneGeometry(1.1, 0.8, 6, 1).translate(0.55, 0, 0), m = this.flagMat = new THREE.MeshStandardMaterial({ color: '#1fae4b', side: THREE.DoubleSide, roughness: 0.8, emissive: '#1fae4b', emissiveIntensity: 0.15 });
    m.onBeforeCompile = (sh) => { sh.uniforms.uTime = this.uTime; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float fw = position.x; float an = sin(uTime * 7. + instanceMatrix[3].x) * 0.7; transformed.z += sin(position.x * 5. - uTime * 11.) * 0.12 * fw; transformed.xy = vec2(cos(an) * transformed.x - sin(an) * transformed.y, sin(an) * transformed.x + cos(an) * transformed.y);'); }; m.customProgramCacheKey = () => 'marshal';
    const im = new THREE.InstancedMesh(g, m, list.length); list.forEach(({ pos, yaw }, i) => im.setMatrixAt(i, M4.compose(new THREE.Vector3(pos.x + Math.cos(yaw) * 0.36, 2.85, pos.z - Math.sin(yaw) * 0.36), Q.setFromAxisAngle(UP, yaw), ONE))); im.computeBoundingSphere(); this.group.add(im);
  }
  // dichtere Baumreihen hinter der Strecke (einfache Bäume, wenige Dreiecke)
  #treeLine() {
    if (!['park', 'mountain', 'coast', 'harbor'].includes(this.kind)) return; const D = this.decor, r = this.r, tr = this.track, list = [[], []], tint = new THREE.Color(), want = Math.round((this.kind === 'harbor' ? 100 : 400) * this.many); let tries = 0, shore = Infinity; if (this.kind === 'coast' || this.kind === 'harbor') { shore = -Infinity; for (const s of tr.samples) shore = Math.max(shore, s.pos.z); shore += 20; }
    while (list[0].length + list[1].length < want && tries++ < want * 7) { const s = r() * tr.length, sign = r() < 0.5 ? 1 : -1, { pos } = D.besideTrack(s, sign, 24 + Math.pow(r(), 1.4) * 75); pos.y = 0; if (pos.z > shore || !D.isFree([pos], 12)) continue; list[r() < (this.kind === 'mountain' ? 0.9 : 0.5) ? 0 : 1].push({ pos, s: 0.75 + r() * 0.85, y: r() * 6.28 }); if (r() < 0.25) D.occupy(pos, 1.5); }
    const paint = (g, c, foto) => { const q = nr(g.index ? g.toNonIndexed() : g, foto); q.deleteAttribute('uv'); const C = new THREE.Color(c), a = new Float32Array(q.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) C.toArray(a, i); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); q.computeVertexNormals(); return q; };
    const pine = mergeGeometries([paint(new THREE.CylinderGeometry(0.2, 0.32, 1.8, 5).translate(0, 0.9, 0), '#6b4a2f', 'kiefer'), paint(new THREE.ConeGeometry(2.3, 3.6, 7).translate(0, 3, 0), '#2f6b3c', 'gras'), paint(new THREE.ConeGeometry(1.8, 3.1, 7).translate(0, 4.9, 0), '#37794a', 'gras'), paint(new THREE.ConeGeometry(1.15, 2.6, 7).translate(0, 6.7, 0), '#428a55', 'gras')]);
    const round = mergeGeometries([paint(new THREE.CylinderGeometry(0.22, 0.36, 2.6, 5).translate(0, 1.3, 0), '#6f5236', 'rinde'), paint(new THREE.IcosahedronGeometry(2.2, 1).scale(1, 0.9, 1).translate(0, 4, 0), '#4c8f3a', 'gras'), paint(new THREE.IcosahedronGeometry(1.5, 1).translate(1.2, 4.9, 0.5), '#5aa045', 'gras'), paint(new THREE.IcosahedronGeometry(1.4, 1).translate(-1.1, 4.7, -0.6), '#458536', 'gras')]);
    const v = new THREE.Vector3(); [pine, round].forEach((g, k) => { const cells = new Map(); for (const q of list[k]) { const c = Math.floor(q.pos.x / 520) + '|' + Math.floor(q.pos.z / 520); if (!cells.has(c)) cells.set(c, []); cells.get(c).push(q); } for (const l of cells.values()) { const m = new THREE.InstancedMesh(g, this.mat, l.length); l.forEach((q, i) => { m.setMatrixAt(i, M4.compose(q.pos, Q.setFromAxisAngle(UP, q.y), v.setScalar(q.s))); const f = 0.82 + (q.y % 1) * 0.34; m.setColorAt(i, tint.setRGB(f * 1.04, f, f * 0.94)); }); m.computeBoundingSphere(); m.castShadow = this.q !== 'medium'; this.group.add(m); } });
  }

  setFlag(f) { if (this.flagMat) { this.flagMat.color.set(f === 'yellow' ? '#ffd400' : '#1fae4b'); this.flagMat.emissive.copy(this.flagMat.color); } }

  #balloons() {
    const tr = this.track, box = new THREE.Box3(); for (const s of tr.samples) box.expandByPoint(s.pos); const c = box.getCenter(new THREE.Vector3()), R = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
    const pal = [['#ff2e88', '#ffffff'], ['#ffb800', '#e2182c'], ['#00b8d9', '#ffffff'], ['#5b1fd1', '#ffd21f'], ['#19b35a', '#ffffff'], ['#ff7a1a', '#1746c9']]; this.balloons = [];
    for (let i = 0; i < 6; i++) {
      const g = new THREE.SphereGeometry(9, 24, 16), p = g.attributes.position, a = new Float32Array(p.count * 3), A = new THREE.Color(pal[i][0]), B = new THREE.Color(pal[i][1]); for (let k = 0; k < p.count; k++) { const y = p.getY(k); if (y < 0) { const f = 1 - Math.pow(-y / 9, 1.8) * 0.72; p.setX(k, p.getX(k) * f); p.setZ(k, p.getZ(k) * f); p.setY(k, y * 1.35); } const cc = (k % 25) % 4 < 2 ? A : B; a[k * 3] = cc.r; a[k * 3 + 1] = cc.g; a[k * 3 + 2] = cc.b; }
      g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.computeVertexNormals(); g.deleteAttribute('uv'); const bk = new Bag(); bk.add(BOX, '#7a4c26', new THREE.Vector3(), 0, [0, -15.4, 0], [2.2, 1.7, 2.2]); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bk.add(BOX, '#3a2a1c', new THREE.Vector3(), 0, [x, -13.2, z], [0.08, 3, 0.08]);
      const m = new THREE.Mesh(mergeGeometries([g.toNonIndexed(), ...[...bk.cells.values()][0].map((q) => q.toNonIndexed())]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: '#ff9a3c', emissiveIntensity: this.night ? 0.35 : 0 })), w = i / 6 * 6.28 + 0.4, d = R * (0.55 + this.r() * 0.5) + 60; m.position.set(c.x + Math.cos(w) * d, 48 + this.r() * 60, c.z + Math.sin(w) * d); m.userData = { dynamic: true, y: m.position.y, k: this.r() * 6, x: m.position.x }; this.group.add(m); this.balloons.push(m);
    }
  }

  // Flugstaffel mit farbigem Rauch: fliegt beim Start (und nach einem Sieg) über die Zielgerade
  jets(color = '#ff2e88') {
    this.#dropJets(); const p = this.track.pointAt(0), t = p.tangent, sd = p.side, G = new THREE.Group(), body = new Bag(), z = new THREE.Vector3(); this.jet = { g: G, t: 0, o: p.pos.clone().addScaledVector(t, -420).setY(p.pos.y + 46), dir: t.clone(), list: [] };
    body.add(new THREE.ConeGeometry(0.75, 10, 8).rotateX(Math.PI / 2), '#dfe5ee', z, 0, [0, 0, 1]); body.add(new THREE.ConeGeometry(4.2, 6.5, 3).rotateX(Math.PI / 2).scale(1, 0.06, 1), '#c5cedb', z, 0, [0, 0, -1.6]); body.add(BOX, color, z, 0, [0, 1, -3.6], [0.16, 2, 1.7]);
    const geo = mergeGeometries([...body.cells.values()][0].map((q) => q.index ? q.toNonIndexed() : q)), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.3 }), yaw = Math.atan2(t.x, t.z);
    const cols = [color, '#ffffff', '#ffffff', color, color]; [[0, 0], [-11, -9], [11, -9], [-22, -18], [22, -18]].forEach(([x, b], i) => {
      const o = new THREE.Group(), j = new THREE.Mesh(geo, mat); o.add(j); const tg = new THREE.PlaneGeometry(1, 1, 1, 24).rotateX(Math.PI / 2).translate(0, 0, -0.5), T = tg.clone().rotateZ(Math.PI / 2), g = mergeGeometries([tg, T]), al = new Float32Array(g.attributes.position.count * 4), c = new THREE.Color(cols[i]), pp = g.attributes.position; for (let k = 0; k < pp.count; k++) { const q = -pp.getZ(k), w = 0.7 + q * 7; pp.setX(k, pp.getX(k) * w); pp.setY(k, pp.getY(k) * w); al[k * 4] = c.r; al[k * 4 + 1] = c.g; al[k * 4 + 2] = c.b; al[k * 4 + 3] = 0.75 * (1 - q); } g.setAttribute('color', new THREE.BufferAttribute(al, 4));
      const s = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })); s.position.z = -5; s.frustumCulled = false; o.add(s); o.position.set(sd.x * x + t.x * b, 0, sd.z * x + t.z * b); o.rotation.y = yaw; G.add(o); this.jet.list.push({ s, j });
    }); G.userData.dynamic = true; G.position.copy(this.jet.o); this.group.add(G);
  }
  #dropJets() { if (!this.jet) return; this.jet.g.removeFromParent(); this.jet.g.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); this.jet = null; }

  update(dt, cheer = 0, cam = null) { this.rand?.update(dt, cheer, cam);
    this.t += dt; this.uTime.value = this.t; this.uCheer.value += (Math.min(1, cheer) - this.uCheer.value) * Math.min(1, dt * 3);
    if (this.uhr) { this.uhr.uTime.value = this.t; this.uhr.uCheer.value = this.uCheer.value; if (cam) this.uhr.uCar.value.copy(cam); }
    for (const b of this.balloons || []) { b.position.y = b.userData.y + Math.sin(this.t * 0.25 + b.userData.k) * 5; b.position.x = b.userData.x + Math.sin(this.t * 0.04 + b.userData.k) * 25; b.rotation.y += dt * 0.05; }
    if (cam && this.people && (this.cullT = (this.cullT || 0) - dt) <= 0) { this.cullT = 0.3; for (const m of this.people) m.visible = m.boundingSphere.center.distanceTo(cam) - m.boundingSphere.radius < (this.q === 'medium' ? 130 : 220); }
    const j = this.jet; if (j) { j.t += dt; const d = j.t * 150; j.g.position.copy(j.o).addScaledVector(j.dir, d); j.g.position.y = j.o.y + Math.max(0, d - 600) * 0.12; const fade = Math.max(0, 1 - Math.max(0, j.t - 6) / 5); for (const q of j.list) { q.s.scale.set(1, 1, Math.min(620, d)); q.s.material.opacity = fade; } if (j.t > 11) this.#dropJets(); }
  }
  dispose() { this.#dropJets(); }
}
