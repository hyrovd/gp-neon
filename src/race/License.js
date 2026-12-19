import * as THREE from 'three';
import { formatTime } from '../utils/format.js?v=20261219100408';
import { writeSave } from '../utils/storage.js?v=20261219100408';

// Fahrschule: kurze Lizenz-Prüfungen mit Bronze / Silber / Gold.
// Jede Prüfung: Strecke, Startpunkt, Ziel, Bewertung. Zielwerte sind aus KI-Fahrten berechnet.
export const LICENSE_TESTS = [
  {
    id: 'brake', name: 'Bremstest', icon: 'brakes', track: 'desert', time: 'day', weather: 'clear',
    desc: 'Voll beschleunigen (mind. 250 km/h) und das Auto genau in der gelben Box anhalten.',
    unit: 'm', start: 10, target: 545, limits: [1.5, 4, 9],
  },
  {
    id: 'corners', name: 'Kurvenkönig', icon: 'suspension', track: 'neonRing', time: 'day', weather: 'clear',
    desc: 'Fahr durch die S-Kurven bis zum Ziel. Nicht neben die Strecke kommen!',
    unit: 's', start: 1600, finish: 2200, limits: null,
  },
  {
    id: 'overtake', name: 'Überholprofi', icon: 'flag', track: 'neonRing', time: 'sunset', weather: 'clear',
    desc: 'Überhol alle 3 Autos vor dir – so schnell wie möglich und ohne Berührung.',
    unit: 's', start: 60, ai: 3, limits: [11, 16, 26], timeLimit: 40,
  },
  {
    id: 'rain', name: 'Regenmeister', icon: 'tyres', track: 'mountain', time: 'day', weather: 'rain',
    desc: 'Eine Runde im Regen mit Regenreifen. Früh bremsen, sanft Gas geben.',
    unit: 's', laps: 1, limits: null,
  },
];
// Zielzeiten (Gold, Silber, Bronze) für die Zeit-Prüfungen, aus Profi-KI-Fahrten (siehe tools)
export const LICENSE_TIMES = { corners: [18.7, 19.7, 21.3], rain: [57.5, 60.5, 64.5] };
export const LICENSE_REWARD = [0, 200, 500, 1000];

export function testById(id) {
  return LICENSE_TESTS.find((t) => t.id === id) || null;
}

export function limitsOf(t) {
  return t.limits || LICENSE_TIMES[t.id];
}

export class LicenseTest {
  constructor(game, test) {
    this.game = game;
    this.test = test;
    this.state = 'ready';     // ready -> running -> done
    this.t = 0;
    this.maxKmh = 0;
    this.result = null;
    this.group = new THREE.Group();
    game.scene.add(this.group);
    this.el = document.createElement('div');
    this.el.id = 'lic-hud';
    document.body.appendChild(this.el);
    document.body.classList.add('license-mode');
  }

  // Nach dem Aufbau des Rennens: Autos an den Startpunkt, Markierungen auf die Strecke
  setup() {
    const g = this.game, t = this.test, tr = g.track;
    if (t.start != null) g.player.placeAt(t.start, 0);
    if (t.id === 'brake') this.#box(t.target, '#FFC83D');
    if (t.finish != null) this.#line(t.finish, '#2EFF9A');
    if (t.id === 'overtake') {
      const ai = g.cars.filter((c) => c !== g.player);
      ai.forEach((c, i) => {
        c.placeAt(t.start + 45 + i * 32, i % 2 ? 2.8 : -2.8);
        c.speedCap = 50 - i * 1.5;   // ca. 180 km/h: langsamer als du, aber nicht zu langsam
        if (c.controller) c.controller.noAttack = true;   // Übungsautos fahren brav hintereinander
      });
      this.ai = ai;
    }
    // Kurzer Countdown statt voller Startampel
    g.race.countdown = Math.max(0, g.race.lightsOutAt - 2.2);
    this.#hud(t.desc);
  }

  #stripTex(color) {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = color; x.fillRect(0, 0, 64, 64);
    x.fillStyle = 'rgba(0,0,0,.55)';
    for (let i = -64; i < 128; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 8, 0); x.lineTo(i + 72, 64); x.lineTo(i + 64, 64); x.fill(); }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  #place(mesh, s, lift = 0.04) {
    const p = this.game.track.pointAt(s);
    mesh.position.copy(p.pos).setY(lift);
    mesh.rotation.set(-Math.PI / 2, 0, Math.atan2(p.tangent.x, p.tangent.z));
    this.group.add(mesh);
  }

  // Gelbe Bremsbox (6 m lang, Fahrbahnbreite)
  #box(s, color) {
    const w = this.game.track.halfWidth * 2 - 1;
    const tex = this.#stripTex(color);
    tex.repeat.set(w / 4, 1.5);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 6), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6 }));
    this.#place(m, s);
    // Leuchtende Pfosten links und rechts
    const p = this.game.track.pointAt(s);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.2, 0.3), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
      post.position.copy(p.pos).addScaledVector(p.side, side * (w / 2 + 1)).setY(1.1);
      this.group.add(post);
    }
  }

  #line(s, color) {
    const w = this.game.track.halfWidth * 2;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.2), new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6 }));
    this.#place(m, s);
    const p = this.game.track.pointAt(s);
    const arch = new THREE.Mesh(new THREE.BoxGeometry(w + 4, 0.5, 0.5), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    arch.position.copy(p.pos).setY(6);
    arch.rotation.y = Math.atan2(p.tangent.x, p.tangent.z);
    this.group.add(arch);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6, 0.4), new THREE.MeshBasicMaterial({ color: '#20242f' }));
      post.position.copy(p.pos).addScaledVector(p.side, side * (w / 2 + 2)).setY(3);
      this.group.add(post);
    }
  }

  #hud(text, sub = '') {
    this.el.innerHTML = `<b>${this.test.name}</b><span>${text}</span>${sub ? `<em>${sub}</em>` : ''}`;
  }

  // Strecke von a nach b (vorwärts, mit Rundenübergang)
  #ahead(from, to) {
    const L = this.game.track.length;
    return ((to - from) % L + L) % L;
  }

  update(dt) {
    const g = this.game, t = this.test, car = g.player, ph = car.physics;
    if (this.state === 'done' || g.race.state === 'countdown') return;
    if (this.state === 'ready') { this.state = 'running'; this.startS = car.proj.s; }
    this.t += dt;
    const kmh = ph.kmh;
    this.maxKmh = Math.max(this.maxKmh, kmh);
    const offTrack = ph.surface === 'grass' || ph.surface === 'gravel';

    if (t.id === 'brake') {
      const d = this.#ahead(car.proj.s, t.target);
      const toGo = d > g.track.length / 2 ? -(g.track.length - d) : d;   // negativ = drüber hinaus
      this.#hud(toGo >= 0 ? `Box in <b>${Math.round(toGo)} m</b>` : `<b>${Math.round(-toGo)} m</b> zu weit!`, `${Math.round(kmh)} km/h · Spitze ${Math.round(this.maxKmh)}`);
      if (toGo < -40) return this.#fail('Weit über die Box hinaus.');
      if (this.t > 30) return this.#fail('Zeit abgelaufen.');
      if (this.maxKmh > 60 && ph.speed < 0.3) {
        if (this.maxKmh < 250) return this.#fail(`Zu langsam: nur ${Math.round(this.maxKmh)} km/h (mindestens 250).`);
        const err = Math.abs(toGo);
        return this.#finish(err, `${err.toFixed(2).replace('.', ',')} m daneben`);
      }
    }

    if (t.id === 'corners') {
      if (offTrack) return this.#fail('Neben der Strecke!');
      const d = this.#ahead(car.proj.s, t.finish);
      this.#hud(`Ziel in <b>${Math.round(d)} m</b>`, `${this.t.toFixed(1).replace('.', ',')} s`);
      if (this.t > 60) return this.#fail('Zeit abgelaufen.');
      if (this.#ahead(this.startS, car.proj.s) >= this.#ahead(this.startS, t.finish) - 0.5 && this.t > 1) return this.#finish(this.t, `${this.t.toFixed(3).replace('.', ',')} s`);
    }

    if (t.id === 'overtake') {
      const ahead = this.ai.filter((c) => g.race.progress(c) > g.race.progress(car)).length;
      this.#hud(ahead ? `Noch <b>${ahead}</b> Auto${ahead > 1 ? 's' : ''} vor dir` : 'Alle überholt!', `${this.t.toFixed(1).replace('.', ',')} s`);
      if (this.t > t.timeLimit) return this.#fail('Zeit abgelaufen.');
      // erst gewonnen, wenn 15 m Vorsprung auf das letzte Auto
      if (!ahead && this.ai.every((c) => g.race.progress(car) - g.race.progress(c) > 15)) return this.#finish(this.t, `${this.t.toFixed(2).replace('.', ',')} s`);
    }

    if (t.id === 'rain') {
      const tr = g.race.tracker(car);
      const lapT = tr.lapStart != null ? g.race.time - tr.lapStart : 0;
      this.#hud(`Runde im Regen`, `${formatTime(lapT)}`);
      if (this.t > 180) return this.#fail('Zeit abgelaufen.');
    }
  }

  onEvent(e) {
    if (this.state === 'done') return;
    if (this.test.id === 'rain' && e.type === 'lap' && e.car.isPlayer) this.#finish(e.time, formatTime(e.time));
  }

  impact(impact, wall) {
    if (this.state !== 'running') return;
    if (this.test.id === 'overtake' && !wall && impact > 8) this.#fail('Berührung! Überholen ohne Kontakt.');
    if (this.test.id === 'corners' && wall > 6) this.#fail('In die Mauer!');
  }

  #fail(reason) {
    this.#end({ level: 0, text: reason, fail: true });
  }

  #finish(value, text) {
    const lim = limitsOf(this.test);
    const level = value <= lim[0] ? 3 : value <= lim[1] ? 2 : value <= lim[2] ? 1 : 0;
    this.#end({ level, value, text });
  }

  #end(res) {
    const g = this.game, t = this.test;
    this.state = 'done';
    this.result = res;
    g.player.frozen = true;
    g.player.physics.speed = 0;
    const lic = (g.save.license ||= {});
    const prev = lic[t.id] || { level: 0, best: null };
    let coins = 0;
    if (res.level > prev.level) coins = LICENSE_REWARD[res.level] - LICENSE_REWARD[prev.level];
    const better = !res.fail && res.value != null && (prev.best == null || res.value < prev.best);
    lic[t.id] = { level: Math.max(prev.level, res.level), best: better ? res.value : prev.best };
    if (coins) g.wallet.add(coins, `Fahrschule: ${['', 'Bronze', 'Silber', 'Gold'][res.level]}`);
    writeSave(g.save);
    if (res.level) g.audio.fanfare(); else g.audio.click();
    const lim = limitsOf(t);
    const fmt = (v) => t.unit === 'm' ? `${String(v).replace('.', ',')} m` : `${v.toFixed(2).replace('.', ',')} s`;
    const box = document.createElement('div');
    box.id = 'lic-ui';
    box.innerHTML = `
      <div class="lic-card panel">
        <div class="label">${t.name}</div>
        <div class="lic-medal md${res.level} ${res.level ? '' : 'none'}"></div>
        <h1 class="neon-title">${res.fail ? 'Nicht bestanden' : res.level ? ['', 'Bronze', 'Silber', 'Gold'][res.level] + '!' : 'Knapp vorbei'}</h1>
        <p class="lic-res">${res.text}</p>
        <div class="lic-goals">${[0, 1, 2].map((k) => `<span class="${!res.fail && res.level >= 3 - k ? 'got' : ''}"><i class="md md${3 - k}"></i>${fmt(lim[k])}</span>`).join('')}</div>
        ${coins ? `<p class="lic-coins">+${coins} Coins</p>` : ''}
        <div class="lic-btns">
          <button class="btn" data-licretry>Nochmal <span class="key">Enter</span></button>
          <button class="btn ghost" data-licmenu>Fahrschule</button>
        </div>
      </div>`;
    document.body.appendChild(box);
    box.querySelector('[data-licretry]').onclick = () => g.startLicense(t.id);
    box.querySelector('[data-licmenu]').onclick = () => g.openMenu('license');
    setTimeout(() => g.checkAchievements?.({ license: true }), 1500);
  }

  dispose() {
    this.group.parent?.remove(this.group);
    this.group.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose?.(); });
    this.el.remove();
    document.querySelector('#lic-ui')?.remove();
    document.body.classList.remove('license-mode');
  }
}
