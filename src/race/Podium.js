import * as THREE from 'three';

// Siegerehrung nach dem Rennen (wenn der Spieler auf Platz 1–3 landet):
// Treppchen neben Start/Ziel, die drei besten Autos darauf, Konfetti, Champagner-Spritzer,
// nachts zusätzlich Feuerwerk. Die Kamera kreist um das Podium.
const DURATION = 8;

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

export class Podium {
  constructor(game, top3, { night = false } = {}) {
    this.game = game;
    this.t = 0;
    this.night = night;
    this.group = new THREE.Group();
    this.group.name = 'Podium';
    const tr = game.track;
    const p = tr.pointAt(tr.length - 70);
    const out = p.side.clone().multiplyScalar(-(tr.halfWidth + 26));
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
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(26, 6.5), new THREE.MeshBasicMaterial({ map: wt, toneMapped: false }));
    wall.position.set(0, 6.5, -5);
    this.group.add(wall);

    // Autos (Kopien) auf die Stufen
    top3.forEach((car, i) => {
      if (!car) return;
      const o = car.object.clone(true);
      const spot = this.spots[i + 1];
      o.position.copy(spot);
      o.rotation.set(0, Math.PI + (i - 1) * -0.25, 0);
      o.scale.setScalar(0.92);
      this.group.add(o);
    });
    game.scene.add(this.group);

    // Konfetti
    const N = 700;
    this.cPos = new Float32Array(N * 3);
    this.cVel = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const palette = ['#FF2E88', '#00E5FF', '#FFC83D', '#ffffff', '#2bff88', '#8A2BE2'].map((c) => new THREE.Color(c));
    for (let i = 0; i < N; i++) {
      this.#resetConfetti(i, true);
      palette[i % palette.length].toArray(col, i * 3);
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.BufferAttribute(this.cPos, 3));
    cg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.confetti = new THREE.Points(cg, new THREE.PointsMaterial({ size: 0.22, vertexColors: true }));
    this.confetti.frustumCulled = false;
    this.group.add(this.confetti);

    // Champagner (weiße, schnelle Tropfen vom Sieger)
    const M = 260;
    this.sPos = new Float32Array(M * 3);
    this.sVel = new Float32Array(M * 3);
    this.sLife = new Float32Array(M);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(this.sPos, 3));
    this.spray = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.12, color: '#fff7d6', transparent: true, opacity: 0.85 }));
    this.spray.frustumCulled = false;
    this.group.add(this.spray);
    this.sNext = 0;

    // Feuerwerk (nur nachts)
    this.fireworks = [];
    this.fwTimer = 0.5;

    this.#overlay(top3);
  }

  #resetConfetti(i, initial) {
    this.cPos[i * 3] = (Math.random() - 0.5) * 26;
    this.cPos[i * 3 + 1] = initial ? 6 + Math.random() * 14 : 16 + Math.random() * 4;
    this.cPos[i * 3 + 2] = (Math.random() - 0.5) * 14;
    this.cVel[i * 3] = (Math.random() - 0.5) * 1.2;
    this.cVel[i * 3 + 1] = -1.2 - Math.random() * 1.5;
    this.cVel[i * 3 + 2] = (Math.random() - 0.5) * 1.2;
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
    camera.position.copy(world(Math.sin(a) * 18, 5 + Math.sin(this.t * 0.4) * 1.5, 14 + Math.cos(a) * 6));
    camera.lookAt(world(0, 2.6, 0));
    camera.fov = 50;
    camera.updateProjectionMatrix();
    // Konfetti fällt und flattert
    for (let i = 0; i < this.cPos.length / 3; i++) {
      this.cPos[i * 3] += (this.cVel[i * 3] + Math.sin(this.t * 3 + i) * 0.6) * dt;
      this.cPos[i * 3 + 1] += this.cVel[i * 3 + 1] * dt;
      this.cPos[i * 3 + 2] += this.cVel[i * 3 + 2] * dt;
      if (this.cPos[i * 3 + 1] < 0.1) this.#resetConfetti(i, false);
    }
    this.confetti.geometry.attributes.position.needsUpdate = true;
    // Champagner vom Sieger (ab Sekunde 1,5)
    if (this.t > 1.5) {
      const from = this.spots[1].clone().add(new THREE.Vector3(0, 2.2, 0));
      for (let k = 0; k < 6; k++) {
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
    if (this.night) this.#fireworks(dt);
  }

  #fireworks(dt) {
    this.fwTimer -= dt;
    if (this.fwTimer <= 0) {
      this.fwTimer = 0.5 + Math.random() * 0.7;
      const n = 120, pos = new Float32Array(n * 3), vel = [];
      const c = new THREE.Vector3((Math.random() - 0.5) * 60, 30 + Math.random() * 20, -20 - Math.random() * 30);
      for (let i = 0; i < n; i++) {
        c.toArray(pos, i * 3);
        vel.push(new THREE.Vector3().randomDirection().multiplyScalar(10 + Math.random() * 4));
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const color = new THREE.Color().setHSL(Math.random(), 1, 0.6);
      const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.9, color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      pts.frustumCulled = false;
      this.group.add(pts);
      this.fireworks.push({ pts, vel, life: 1.8 });
      this.game.audio?.firework?.();
    }
    for (const f of this.fireworks) {
      f.life -= dt;
      const p = f.pts.geometry.attributes.position;
      f.vel.forEach((v, i) => {
        v.y -= 6 * dt;
        v.multiplyScalar(0.98);
        p.setXYZ(i, p.getX(i) + v.x * dt, p.getY(i) + v.y * dt, p.getZ(i) + v.z * dt);
      });
      p.needsUpdate = true;
      f.pts.material.opacity = Math.max(0, f.life / 1.8);
    }
    this.fireworks = this.fireworks.filter((f) => {
      if (f.life > 0) return true;
      this.group.remove(f.pts);
      f.pts.geometry.dispose();
      return false;
    });
  }

  dispose() {
    this.el.remove();
    this.game.scene.remove(this.group);
  }
}
