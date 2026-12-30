import * as THREE from 'three';
import { Feuerwerk, Konfetti } from './Feuerwerk.js?v=20261231002123';
import { Topf, box, cyl, ring } from '../world/Topf.js?v=20261231002123';
import { belebt, neuUhr } from '../world/Leute.js?v=20261231002123';
import { buildFigure, person } from '../chase/Figure.js?v=20261231002123';

// Siegerehrung nach dem Rennen (wenn der Spieler auf Platz 1–3 landet):
// Treppchen neben Start/Ziel, die drei besten Autos darauf, Konfetti, Champagner-Spritzer,
// Feuerwerk und jubelnde Leute. Die Kamera kreist um das Podium.
const DURATION = 10;

function numberTex(n, color) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#0d1120';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = color;
  g.font = 'italic 900 96px "Barlow Condensed", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = color;
  g.shadowBlur = 18;
  g.fillText(String(n), 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Rennanzug: sehr helle Farben etwas abdunkeln, sonst leuchtet der Fahrer im Scheinwerfer grell
const stoff = (f) => { const c = new THREE.Color(f), h = Math.max(c.r, c.g, c.b); if (h > 0.5) c.multiplyScalar(0.5 / h); return '#' + c.getHexString(); };

export class Podium {
  constructor(game, top3, { night = false } = {}) {
    this.game = game;
    this.t = 0;
    this.night = night;
    this.group = new THREE.Group();
    this.group.name = 'Podium';
    const tr = game.track;
    // Bühne im Auslauf der Zielgeraden, die Fans stehen auf der Strecke. Auf engen Strecken (Follower City) steht sie wie früher daneben.
    const wand = tr.at(Math.round(262 / tr.ds)), weit = wand.wallMinus > tr.halfWidth + 12 && Math.abs(wand.curvature) < 1 / 500 && wand.h < 0.5 && tr.length > 700;
    const p = tr.pointAt(weit ? 262 : tr.length - 70);
    const out = p.side.clone().multiplyScalar(-(weit ? wand.wallMinus - 7.6 : tr.halfWidth + 26));
    this.center = p.pos.clone().add(out);
    this.group.position.copy(this.center);
    this.group.rotation.y = Math.atan2(p.side.x, p.side.z);   // Vorderseite zur Strecke

    // Stufen: 2 – 1 – 3
    const steps = [{ place: 2, x: -6.5, h: 1.6, color: '#c9d3e6' }, { place: 1, x: 0, h: 2.4, color: '#FFC83D' }, { place: 3, x: 6.5, h: 1.1, color: '#d08a4a' }];
    const base = new THREE.MeshStandardMaterial({ color: '#141a2c', roughness: 0.4, metalness: 0.5 });
    this.spots = {};
    for (const s of steps) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(6, s.h, 6), [base, base, new THREE.MeshStandardMaterial({ color: s.color, roughness: 0.3, metalness: 0.6 }), base, new THREE.MeshBasicMaterial({ map: numberTex(s.place, s.color) }), base]);
      box.position.set(s.x, s.h / 2, 0);
      box.castShadow = box.receiveShadow = true;
      this.group.add(box);
      this.spots[s.place] = new THREE.Vector3(s.x, s.h, 0);
    }
    // Rückwand mit Schriftzug
    const wc = document.createElement('canvas');
    wc.width = 1024; wc.height = 256;
    const g = wc.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 1024, 0);
    grd.addColorStop(0, '#FF2E88'); grd.addColorStop(1, '#8A2BE2');
    g.fillStyle = '#0a0e1a'; g.fillRect(0, 0, 1024, 256);
    g.fillStyle = grd; g.fillRect(0, 220, 1024, 36);
    g.font = 'italic 900 150px "Barlow Condensed", sans-serif';
    g.textAlign = 'center'; g.fillStyle = '#fff'; g.shadowColor = '#00E5FF'; g.shadowBlur = 30;
    g.fillText('APEX RUSH', 512, 170);
    const wt = new THREE.CanvasTexture(wc);
    wt.colorSpace = THREE.SRGBColorSpace;
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(26, 6.5), new THREE.MeshBasicMaterial({ map: wt, color: night ? '#8a8a92' : '#e8e8ee' }));
    wall.position.set(0, 6.5, -5);
    this.group.add(wall);

    // Autos (Kopien) auf die Stufen
    this.geteilt = new Set();   // Autos und Fahrer: Formen gehören auch anderen, beim Aufräumen stehen lassen
    top3.forEach((car, i) => {
      if (!car) return;
      const o = car.object.clone(true);
      const spot = this.spots[i + 1];
      o.position.copy(spot);
      o.rotation.set(0, Math.PI + (i - 1) * -0.25, 0);
      o.scale.setScalar(0.92);
      this.group.add(o); this.geteilt.add(o);
    });
    game.scene.add(this.group);
    this.weg = game.cars.map((c) => c.object).filter((o) => o.visible); for (const o of this.weg) o.visible = false;   // die Strecke gehört jetzt den Fans
    for (const o of [game.pitCrew?.group, game.racingLine]) if (o?.visible) { o.visible = false; this.weg.push(o); }

    this.night = night; this.#buehne(top3);
    // Konfetti-Kanonen links und rechts, Funkenfontänen und Raketen hinter der Bühne
    const q = game.settings.data.graphics.quality, viele = q === 'high' || q === 'ultra';
    this.fw = new Feuerwerk(this.group, { night, viele }); this.ko = new Konfetti(this.group, viele ? 1400 : 600); this.viele = viele; this.kT = 0.3; this.rT = 0.6; this.fT = 0.8;

    // Champagner (weiße, schnelle Tropfen vom Sieger)
    const M = 420;
    this.sPos = new Float32Array(M * 3).fill(-99);
    this.sVel = new Float32Array(M * 3);
    this.sLife = new Float32Array(M);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(this.sPos, 3));
    this.spray = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.07, color: '#fff3cf', transparent: true, opacity: 0.8, depthWrite: false }));
    this.spray.frustumCulled = false;
    this.group.add(this.spray);
    this.sNext = 0;

    this.#overlay(top3);
  }

  // Bühne: Fahrer mit Pokalen, Traversen mit Licht, Leuchtwand, Mechaniker und Fans davor
  #buehne(top3) {
    const m = new Topf(), g = new Topf(), l = new Topf(), P = this.place; this.fahrer = []; this.uhr = neuUhr(); this.uhr.uCheer.value = 1; this.uhr.uLift.value = this.night ? 0.5 : 0.1; this.uhr.uCar.value.copy(this.center);
    m.add(box(27, 0.5, 13), '#1b2030', 0, 0.02, -0.5); g.add(box(27.2, 0.12, 0.2), '#ff2e88', 0, 0.2, 6.02); for (let k = 0; k < 14; k++) l.add(box(1.4, 0.1, 0.06), k % 2 ? '#20d5ff' : '#ff2e88', -12.6 + k * 1.94, 0.06, 6.05);
    // Traversen: zwei Türme und Querträger mit Scheinwerfern
    for (const s of [-1, 1]) { for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) g.add(cyl(0.05, 0.05, 11, 6), '#c3c9d4', s * 13.4 + x, 5.5, -4.6 + z); for (let k = 0; k < 11; k++) { g.add(cyl(0.03, 0.03, 0.95, 5), '#c3c9d4', s * 13.4, 0.6 + k, -4.3, 0, 0, k % 2 ? 0.75 : -0.75); g.add(cyl(0.03, 0.03, 0.95, 5), '#c3c9d4', s * 13.4 - s * 0.3, 0.6 + k, -4.6, k % 2 ? 0.75 : -0.75); } m.add(box(1.5, 2.6, 1.2), '#12151d', s * 11.6, 1.5, -3.8); m.add(cyl(0.5, 0.5, 0.1, 16), '#23283a', s * 11.6, 2.1, -3.18, Math.PI / 2); m.add(cyl(0.5, 0.5, 0.1, 16), '#23283a', s * 11.6, 0.95, -3.18, Math.PI / 2); }
    for (const [y, z] of [[10.7, -4.9], [11.3, -4.9], [10.7, -4.3], [11.3, -4.3]]) g.add(cyl(0.05, 0.05, 27.4, 6), '#c3c9d4', 0, y, z, 0, 0, Math.PI / 2); for (let k = 0; k < 27; k++) g.add(cyl(0.03, 0.03, 0.95, 5), '#c3c9d4', -13 + k, 11, -4.3, 0, 0, k % 2 ? 0.9 : -0.9);
    for (let k = 0; k < 9; k++) { m.add(cyl(0.22, 0.3, 0.5, 10), '#14161c', -12 + k * 3, 10.3, -4.2, 0.6); l.add(cyl(0.2, 0.2, 0.04, 12), '#fff3d8', -12 + k * 3, 10.08, -4.05, 0.6); }
    // Lichtkegel
    const kegel = new THREE.ConeGeometry(1.9, 10, 18, 1, true).translate(0, -5, 0); { const y = kegel.attributes.position, k = new Float32Array(y.count * 4); for (let i = 0; i < y.count; i++) k.set([1, 1, 1, y.getY(i) > -1 ? 1 : 0], i * 4); kegel.setAttribute('color', new THREE.BufferAttribute(k, 4)); } this.strahl = []; for (let k = 0; k < 6; k++) { const o = new THREE.Mesh(kegel, new THREE.MeshBasicMaterial({ vertexColors: true, color: ['#ff2e88', '#20d5ff', '#ffd98a'][k % 3], transparent: true, opacity: this.night ? 0.3 : 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); o.position.set(-11.2 + k * 4.5, 10.1, -4.1); this.group.add(o); this.strahl.push(o); }
    // Fahrer auf den Stufen vor ihren Autos, jeder mit Pokal
    top3.forEach((car, i) => {
      if (!car) return; const sp = this.spots[i + 1], c = car.team?.colors || {}, f = buildFigure({ ...person(i * 7 + 3), kind: 'driver', shirt: stoff(c.primary || car.color), trim: stoff(c.accent || '#ffffff'), pants: stoff(c.primary || car.color), shoes: '#15171c', tall: 1 });
      f.root.position.set(sp.x + (i === 1 ? 1.9 : -1.9), sp.y, 2.35); f.root.rotation.y = i === 1 ? -0.15 : 0.15; this.group.add(f.root); this.geteilt.add(f.root);
      const gold = ['#ffc83d', '#dfe4ee', '#d08a4a'][i], pk = new Topf(); pk.add(cyl(0.1, 0.13, 0.08, 14), '#1a1410', 0, 0, 0); pk.add(cyl(0.025, 0.05, 0.14, 10), gold, 0, 0.11, 0); pk.add(cyl(0.13, 0.05, 0.24, 16), gold, 0, 0.29, 0); pk.add(cyl(0.135, 0.135, 0.02, 16), gold, 0, 0.41, 0); for (const s of [-1, 1]) pk.add(ring(0.07, 0.014, 12), gold, s * 0.15, 0.3, 0); const po = pk.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.95, roughness: 0.18 }), true); po.scale.setScalar(i ? 1.1 : 1.45); this.group.add(po);
      this.fahrer.push({ f, po, i });
    });
    // Mechaniker der drei Teams und Fans hinter dem Absperrgitter
    const list = [], c0 = Math.cos(this.group.rotation.y), s0 = Math.sin(this.group.rotation.y), da = (x, z, o) => list.push({ x: this.center.x + c0 * x + s0 * z, y: this.center.y, z: this.center.z - s0 * x + c0 * z, yaw: this.group.rotation.y + Math.PI + (Math.random() - 0.5) * 0.5, ...o });
    const q = this.game.settings.data.graphics.quality, n = q === 'low' ? 24 : q === 'medium' ? 60 : 130, FAN = ['#ff2e88', '#20d5ff', '#ffc83d', '#f4f6fa', '#e2182c', '#19b35a', '#ff7a1a', '#3657ff'];
    for (let k = 0; k < n; k++) { const crew = k < n * 0.35, t = top3[k % 3]?.team?.colors, row = crew ? 0 : 1 + ((Math.random() * 4) | 0); da((Math.random() - 0.5) * (crew ? 17 : 26), crew ? 8.4 + Math.random() * 0.9 : 9.8 + row * 0.85 + Math.random() * 0.4, { shirt: crew && t ? t.primary : FAN[(Math.random() * 8) | 0], hose: '#1f2430', art: crew ? 2 : (Math.random() * 4) | 0, kappe: crew && t ? t.primary : null, tun: [0, 0, 1, 2, 3, 4, 0][(Math.random() * 7) | 0], kraft: 0.6 + Math.random() * 0.4, lang: crew ? 1 : 0 }); }
    this.leute = belebt(list, this.uhr); this.game.scene.add(this.leute);
    for (let k = 0; k < 14; k++) { const x = -13 + k * 2; g.add(box(1.94, 0.05, 0.05), '#d8dde6', x, 1.1, 7.6); g.add(box(1.94, 0.05, 0.05), '#d8dde6', x, 0.18, 7.6); for (let j = 0; j < 9; j++) g.add(box(0.025, 0.92, 0.025), '#d8dde6', x - 0.88 + j * 0.22, 0.64, 7.6); g.add(box(0.05, 0.05, 0.9), '#d8dde6', x - 0.9, 0.05, 7.6); }
    this.group.add(m.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), true), g.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.6 }), true), l.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
    if (this.night || this.game.conditions?.time !== 'day') { const li = new THREE.PointLight('#fff0d8', 120, 40, 1.8); li.position.set(0, 9.5, 7); this.group.add(li); }
  }
  #buehnenTick(dt) {
    this.uhr.uTime.value += dt; const t = this.t;
    for (const { f, po, i } of this.fahrer) { const hoch = t > 1.2 + i * 0.35 && (t * 0.6 + i * 0.4) % 2.4 < 1.9; f.animate(dt, 0, i === 0 ? (hoch ? 'cuff' : 'clap') : hoch ? 'cuff' : 'clap'); const p = f.root.position, u = f.root.userData.k = (f.root.userData.k || 0) + ((hoch ? 1 : 0) - (f.root.userData.k || 0)) * Math.min(1, dt * 7); po.position.set(p.x, p.y + 1.12 + u * 0.93, p.z + 0.38 - u * 0.33); po.rotation.y = Math.sin(t * 2 + i) * 0.4; f.root.position.y = this.spots[i + 1].y + (hoch ? Math.abs(Math.sin(t * 6 + i)) * 0.07 : 0); }
    this.strahl.forEach((o, k) => { o.rotation.z = Math.sin(t * 0.9 + k * 1.3) * 0.5; o.rotation.x = -0.35 + Math.sin(t * 0.7 + k) * 0.25; });
    if ((this.kT -= dt) <= 0) { this.kT = 2.1; for (const s of [-1, 1]) this.ko.schuss(s * 12.5, 1, 4.5, -s * 0.55, 1.05, 0.05, 19, this.viele ? 230 : 90, 0.32); this.game.audio?.firework?.(); }
    if ((this.fT -= dt) <= 0) { this.fT = 2.6; for (const s of [-1, 1]) this.fw.fontaene(s * 9.6, 0.4, 3.6); }
    if ((this.rT -= dt) <= 0) { this.rT = 0.4 + Math.random() * 0.45; this.fw.rakete((Math.random() - 0.5) * 80, 0, -32 - Math.random() * 40, 26 + Math.random() * 22); }
    this.fw.update(dt, this.game.audio); this.ko.update(dt);
  }

  #overlay(top3) {
    const el = document.createElement('div');
    el.id = 'podium-ui';
    const name = (c) => (c ? (c.isPlayer ? `${c.name || 'Du'} (Du)` : c.team.name) : '');
    el.innerHTML = `<div class="pd-title">SIEGEREHRUNG</div>
      <div class="pd-rows">${top3.map((c, i) => c ? `<div class="pd-r p${i + 1} ${c.isPlayer ? 'me' : ''}"><b>${i + 1}</b><i style="background:${c.color}"></i>${name(c).replace(/</g, '&lt;')}</div>` : '').join('')}</div>
      <div class="pd-skip">Tippen zum Überspringen</div>`;
    el.addEventListener('click', () => this.done = true);
    document.body.appendChild(el);
    this.el = el;
  }

  get finished() {
    return this.done || this.t > DURATION;
  }

  update(dt, camera) {
    this.t += dt;
    // Kamera kreist langsam
    const a = 0.6 + this.t * 0.18;
    const world = (x, y, z) => this.group.localToWorld(new THREE.Vector3(x, y, z));
    const nah = Math.max(0, Math.min(1, (this.t - 3.4) / 1.4)) * (1 - Math.max(0, Math.min(1, (this.t - 6.6) / 1.2))), w = nah * nah * (3 - 2 * nah);
    camera.position.copy(world(Math.sin(a) * 17 * (1 - w) - 0.4 * w, (4.6 + Math.sin(this.t * 0.4) * 1.2) * (1 - w) + 3.7 * w, (13 + Math.cos(a) * 6) * (1 - w) + 8.6 * w));
    camera.lookAt(world(-1.6 * w, 2.6 + 0.3 * w, 0));
    camera.fov = 52 - w * 10;
    camera.updateProjectionMatrix();
    this.#buehnenTick(dt);
    // Champagner vom Sieger (ab Sekunde 1,5)
    if (this.t > 1.5) {
      const from = this.spots[1].clone().add(new THREE.Vector3(-1.9, 2.35, 2.4));
      for (let k = 0; k < 7 && this.t % 3 < 1.8; k++) {
        const i = this.sNext;
        this.sNext = (this.sNext + 1) % this.sLife.length;
        const dir = new THREE.Vector3(Math.sin(this.t * 1.7) * 0.8 + (Math.random() - 0.5) * 0.4, 1, 0.5 + (Math.random() - 0.5) * 0.4).normalize().multiplyScalar(7 + Math.random() * 3);
        from.toArray(this.sPos, i * 3);
        dir.toArray(this.sVel, i * 3);
        this.sLife[i] = 1.4;
      }
    }
    for (let i = 0; i < this.sLife.length; i++) {
      if (this.sLife[i] <= 0) { this.sPos[i * 3 + 1] = -99; continue; }
      this.sLife[i] -= dt;
      this.sVel[i * 3 + 1] -= 9.8 * dt;
      for (let k = 0; k < 3; k++) this.sPos[i * 3 + k] += this.sVel[i * 3 + k] * dt;
    }
    this.spray.geometry.attributes.position.needsUpdate = true;
  }

  dispose() {
    for (const o of this.weg) o.visible = true;
    this.el.remove();
    this.game.scene.remove(this.group); this.leute?.removeFromParent(); this.leute?.geometry.dispose(); this.fw.dispose(); this.ko.dispose();
    // Bühne, Pokale und Schilder aus dem Grafikspeicher räumen
    const frei = (o) => {
      if (this.geteilt.has(o)) return;
      o.geometry?.dispose();
      for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose(); }
      o.children.forEach(frei);
    };
    frei(this.group);
  }
}
