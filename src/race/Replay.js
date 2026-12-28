import * as THREE from 'three';

// Wiederholung nach dem Rennen wie im Fernsehen.
// Aufnahme: alle 0,1 s Position, Richtung, Lenkung und Tempo jedes Autos.
// Abspielen: Autos werden zwischen den Aufnahmepunkten weich bewegt, dazu wechselnde TV-Kameras.
const STEP = 0.1;
const MAX_SAMPLES = 9000;   // 15 Minuten

export class ReplayRecorder {
  constructor(cars) {
    this.cars = cars;
    this.data = cars.map(() => []);   // pro Auto: [x, z, yaw, steer, speed, ...]
    this.t = 0;
    this.acc = 0;
    this.count = 0;
  }

  update(dt) {
    this.acc += dt;
    while (this.acc >= STEP && this.count < MAX_SAMPLES) {
      this.acc -= STEP;
      this.cars.forEach((c, i) => {
        const ph = c.physics;
        this.data[i].push(ph.position.x, ph.position.z, ph.yaw, ph.steer || 0, ph.speed);
      });
      this.count++;
    }
  }

  get duration() {
    return Math.max(0, (this.count - 1) * STEP);
  }
}

export class ReplayPlayer {
  constructor(game, rec) {
    this.game = game;
    this.rec = rec;
    this.t = 0;
    this.speed = 1;
    this.paused = false;
    this.camTimer = 0;
    this.camIndex = 0;
    this.focus = game.player;
    // Stand merken: nach der Wiederholung stehen alle Autos wieder genau dort
    this.stand = rec.cars.map((c) => { const p = c.physics; return { pos: p.position.clone(), vel: p.velocity.clone(), yaw: p.yaw, steer: p.steer, speed: p.speed }; });
    // Knockout: ausgeschiedene Autos sind schon weg, für die Wiederholung kurz zurückholen
    this.raus = new Map((game.race?.out || []).filter((o) => !o.car.isPlayer).map((o) => [o.car, o.time + 1.2]));
    this.geholt = rec.cars.filter((c) => !c.object.parent);
    for (const c of this.geholt) game.scene.add(c.object);
    this.#buildTvCams();
    this.#ui();
    this.#nextCam(true);
  }

  // TV-Kameras: alle ~180 m neben der Strecke, auf Masten (5–9 m hoch)
  #buildTvCams() {
    const tr = this.game.track;
    this.tvCams = [];
    for (let s = 40; s < tr.length; s += 180) {
      const p = tr.pointAt(s);
      const side = (Math.floor(s / 180) % 2 ? 1 : -1);
      const pos = p.pos.clone().addScaledVector(p.side, side * (tr.halfWidth + 14)).setY(5 + Math.random() * 4);
      this.tvCams.push({ s, pos });
    }
  }

  #ui() {
    const el = document.createElement('div');
    el.id = 'replay-ui';
    el.innerHTML = `
      <div class="rp-badge"><i></i>REPLAY<span class="rp-cam"></span></div>
      <div class="rp-bar"><b></b></div>
      <div class="rp-btns">
        <button data-rp="back" aria-label="10 Sekunden zurück">−10s</button>
        <button data-rp="pause" aria-label="Pause">❚❚</button>
        <button data-rp="speed">1×</button>
        <button data-rp="fwd" aria-label="10 Sekunden vor">+10s</button>
        <button data-rp="focus">Auto: Du</button>
        <button data-rp="exit" class="rp-exit">Fertig</button>
      </div>`;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-rp]');
      if (!b) return;
      e.stopPropagation();
      const a = b.dataset.rp;
      if (a === 'pause') { this.paused = !this.paused; b.textContent = this.paused ? '▶' : '❚❚'; }
      if (a === 'speed') { this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 0.5 : 1; b.textContent = `${this.speed}×`; }
      if (a === 'back') this.t = Math.max(0, this.t - 10);
      if (a === 'fwd') this.t = Math.min(this.rec.duration, this.t + 10);
      if (a === 'focus') {
        const cars = this.rec.cars;
        do this.focus = cars[(cars.indexOf(this.focus) + 1) % cars.length]; while (this.#weg(this.focus));
        b.textContent = `Auto: ${this.focus === this.game.player ? 'Du' : this.focus.team.short}`;
        this.#nextCam(true);
      }
      if (a === 'exit') this.game.stopReplay();
    });
    document.body.appendChild(el);
    this.el = el;
    this.bar = el.querySelector('.rp-bar b');
    this.camLabel = el.querySelector('.rp-cam');
  }

  dispose() {
    this.el.remove();
    this.rec.cars.forEach((c, i) => {
      const s = this.stand[i], p = c.physics;
      p.position.copy(s.pos); p.velocity.copy(s.vel); p.yaw = s.yaw; p.steer = s.steer; p.speed = s.speed;
      c.syncVisual(0); c.object.visible = true;
    });
    for (const c of this.geholt) c.object.removeFromParent();
  }

  // Kamera wechseln: TV-Mast, Verfolger, Hubschrauber, Onboard, Boden-Kamera
  #nextCam(force = false) {
    const kinds = ['tv', 'tv', 'chase', 'heli', 'onboard', 'tv', 'low'];
    this.camKind = force ? 'tv' : kinds[Math.floor(Math.random() * kinds.length)];
    this.camTimer = this.camKind === 'tv' ? 0 : 3.5 + Math.random() * 2.5;
    this.camLabel.textContent = { tv: 'TV', chase: 'VERFOLGER', heli: 'HELIKOPTER', onboard: 'ONBOARD', low: 'STRECKENRAND' }[this.camKind];
    this.lowPos = null;
  }

  // Ist das Auto zu diesem Zeitpunkt schon ausgeschieden?
  #weg(car) {
    return this.t > (this.raus.get(car) ?? Infinity);
  }

  // Auto i zum Zeitpunkt t (weich zwischen zwei Aufnahmen)
  #sample(i, t) {
    const d = this.rec.data[i];
    const n = d.length / 5;
    const f = Math.min(n - 1.001, t / STEP);
    const k = Math.floor(f), u = f - k;
    const a = k * 5, b = Math.min(n - 1, k + 1) * 5;
    let dy = d[b + 2] - d[a + 2];
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    return { x: d[a] + (d[b] - d[a]) * u, z: d[a + 1] + (d[b + 1] - d[a + 1]) * u, yaw: d[a + 2] + dy * u, steer: d[a + 3] + (d[b + 3] - d[a + 3]) * u, speed: d[a + 4] + (d[b + 4] - d[a + 4]) * u };
  }

  update(dt) {
    const g = this.game;
    if (!this.paused) this.t += dt * this.speed;
    if (this.t >= this.rec.duration) { this.t = this.rec.duration; this.paused = true; }
    this.bar.style.width = `${(this.t / Math.max(1, this.rec.duration)) * 100}%`;
    this.rec.cars.forEach((c, i) => {
      const s = this.#sample(i, this.t), ph = c.physics;
      ph.position.set(s.x, ph.position.y, s.z);
      ph.yaw = s.yaw;
      ph.steer = s.steer;
      ph.speed = s.speed;
      ph.velocity.set(Math.sin(s.yaw) * s.speed, 0, Math.cos(s.yaw) * s.speed);
      c.syncVisual(this.paused ? 0 : dt * this.speed);
      c.object.visible = !this.#weg(c);
    });
    if (this.#weg(this.focus)) { this.focus = g.player; this.el.querySelector('[data-rp="focus"]').textContent = 'Auto: Du'; this.#nextCam(true); }
    this.#camera(dt);
  }

  #camera(dt) {
    const cam = this.game.camera, ph = this.focus.physics;
    const fwd = new THREE.Vector3(Math.sin(ph.yaw), 0, Math.cos(ph.yaw));
    if (!this.paused) this.camTimer -= dt;
    const focusPos = ph.position.clone().setY(0.8);
    if (this.camKind === 'tv') {
      // nächste TV-Kamera, die das Auto gut sieht (ungefähr vor dem Auto)
      let best = null, bd = Infinity;
      for (const c of this.tvCams) {
        const d = c.pos.distanceTo(focusPos);
        const ahead = c.pos.clone().sub(focusPos).dot(fwd);
        if (ahead > -40 && d < bd) { bd = d; best = c; }
      }
      if (best) {
        cam.position.copy(best.pos);
        cam.lookAt(focusPos);
        // Zoom wie eine echte TV-Kamera: weiter weg = enger
        cam.fov = THREE.MathUtils.clamp(2 * Math.atan(9 / Math.max(10, bd)) * 180 / Math.PI, 8, 55);
      }
      if (bd > 160 && this.camTimer <= 0) this.#nextCam();
      else if (this.camTimer <= -6) this.#nextCam();
    } else if (this.camKind === 'chase') {
      const target = focusPos.clone().addScaledVector(fwd, -7).setY(2.2);
      cam.position.lerp(target, Math.min(1, dt * 6));
      cam.lookAt(focusPos.clone().addScaledVector(fwd, 5));
      cam.fov = 65;
    } else if (this.camKind === 'heli') {
      const t = this.t * 0.15;
      cam.position.set(focusPos.x + Math.cos(t) * 45, 32, focusPos.z + Math.sin(t) * 45);
      cam.lookAt(focusPos);
      cam.fov = 45;
    } else if (this.camKind === 'onboard') {
      cam.position.copy(focusPos).addScaledVector(fwd, -0.4).setY(1.3);
      cam.lookAt(focusPos.clone().addScaledVector(fwd, 20).setY(0.9));
      cam.fov = 78;
    } else if (this.camKind === 'low') {
      if (!this.lowPos) {
        const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
        this.lowPos = focusPos.clone().addScaledVector(fwd, 45).addScaledVector(side, 9).setY(0.4);
      }
      cam.position.copy(this.lowPos);
      cam.lookAt(focusPos);
      cam.fov = 50;
    }
    cam.updateProjectionMatrix();
    if (this.camKind !== 'tv' && this.camTimer <= 0) this.#nextCam();
  }
}
