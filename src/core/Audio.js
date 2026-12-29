// Alle Geräusche werden live im Browser erzeugt (Web Audio API) – keine Sound-Dateien nötig.
// Browser erlauben Ton erst nach einer Taste/einem Klick: unlock() wird beim ersten Tastendruck aufgerufen.
export class Audio {
  constructor() {
    this.ctx = null;
    this.muted = (() => { try { return localStorage.getItem('f1spiel.muted') === '1'; } catch { return false; } })();
    this.volume = 0.7;
  }

  // Muss direkt in einem Klick/Tipp/Tastendruck aufgerufen werden (Browser-Regel).
  unlock() {
    try {
      // iPhone/iPad: Ton auch bei Lautlos-Schalter abspielen
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch {}
    if (this.ctx) {
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return; // Kein Ton möglich – Spiel läuft trotzdem
    }
    const ctx = this.ctx;
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    // Stiller Mini-Ton: schaltet Ton auf älteren iPhones/iPads frei
    const b = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.connect(ctx.destination);
    src.start(0);
    this.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);
    // Getrennte Lautstärken: Motor, Effekte, Umgebung
    this.engineBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.ambBus = ctx.createGain();
    this.musicBus = ctx.createGain();
    [this.engineBus, this.sfxBus, this.ambBus, this.musicBus].forEach((g) => g.connect(this.master));
    this.applyVolumes();
    this.noiseBuf = this.#noiseBuffer();
    this.#engine();
    this.#loops();
  }

  get running() {
    return this.ctx?.state === 'running';
  }

  setVolumes(v) {
    this.vol = v;
    this.applyVolumes();
  }

  applyVolumes() {
    if (!this.master) return;
    const v = this.vol || { master: 0.8, engine: 0.8, effects: 0.9, ambience: 0.7 };
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : v.master, t, 0.03);
    this.engineBus.gain.setTargetAtTime(v.engine, t, 0.03);
    this.sfxBus.gain.setTargetAtTime(v.effects, t, 0.03);
    this.ambBus.gain.setTargetAtTime(v.ambience, t, 0.03);
    this.musicBus.gain.setTargetAtTime((v.music ?? 0.6) * 0.8, t, 0.03);
  }

  test() {
    this.unlock();
    this.coin();
    this.#tone(220, 0.5, { type: 'sawtooth', vol: 0.15, slide: 660, bus: this.engineBus });
  }

  toggleMute() {
    this.muted = !this.muted;
    try { localStorage.setItem('f1spiel.muted', this.muted ? '1' : '0'); } catch {}
    this.applyVolumes();
    return this.muted;
  }

  #noiseBuffer() {
    const len = this.ctx.sampleRate * 2;
    const b = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  #noise() {
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuf;
    n.loop = true;
    n.start();
    return n;
  }

  // Motor aus echten Zündfolgen: Obertöne pro Arbeitstakt (Formel: hoher Zehnzylinder-Schrei, Straße: grollender V8 mit Turbo)
  #wave(h) { const n = 41, re = new Float32Array(n), im = new Float32Array(n); for (const [k, a] of Object.entries(h)) { const p = k * 2.399; re[k] = a * Math.cos(p); im[k] = a * Math.sin(p); } return this.ctx.createPeriodicWave(re, im); }

  #engine() {
    const c = this.ctx;
    this.engOsc1 = c.createOscillator();
    this.engOsc2 = c.createOscillator();
    this.engOsc3 = c.createOscillator();
    this.waves = {
      f1: this.#wave({ 1: 0.05, 2: 0.08, 3: 0.12, 5: 0.75, 7: 0.1, 10: 1, 12: 0.12, 15: 0.5, 20: 0.55, 25: 0.2, 30: 0.25, 40: 0.12 }),
      gt: this.#wave({ 1: 0.18, 2: 0.4, 3: 0.55, 4: 0.9, 5: 0.5, 6: 0.38, 8: 1, 10: 0.24, 12: 0.4, 16: 0.42, 20: 0.16, 24: 0.18, 32: 0.08 }),
    };
    this.engKind = '';
    const shaper = c.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const x = (i / 1023) * 2 - 1;
      curve[i] = Math.tanh(x * 2.5);
    }
    shaper.curve = curve;
    this.engFilter = c.createBiquadFilter();
    this.engFilter.type = 'lowpass';
    this.engFilter.Q.value = 4;
    this.engGain = c.createGain();
    this.engGain.gain.value = 0;
    const g2 = c.createGain();
    g2.gain.value = 0.5;
    const g3 = c.createGain();
    g3.gain.value = 0.25;
    this.engOsc1.connect(shaper);
    this.engOsc2.connect(g2).connect(shaper);
    this.engOsc3.connect(g3).connect(shaper);
    shaper.connect(this.engFilter).connect(this.engGain).connect(this.engineBus);
    // Turbo-Pfeifen
    this.turbo = c.createOscillator();
    this.turbo.type = 'sine';
    this.turboGain = c.createGain();
    this.turboGain.gain.value = 0;
    this.turbo.connect(this.turboGain).connect(this.engineBus);
    // Rauheit: Lautstärke pulsiert mit der Zündfolge (klingt nach echtem V6 statt Summer)
    this.fireLfo = c.createOscillator();
    this.fireLfo.type = 'triangle';
    this.fireDepth = c.createGain();
    this.fireDepth.gain.value = 0.35;
    const fireAm = c.createGain();
    fireAm.gain.value = 0.65;
    this.fireLfo.connect(this.fireDepth).connect(fireAm.gain);
    this.engFilter.disconnect();
    this.engFilter.connect(fireAm).connect(this.engGain);
    // Vorbeifahrende Gegner (mit Doppler-Effekt)
    this.flyOsc = c.createOscillator();
    this.flyOsc.type = 'sawtooth';
    this.flyFilter = c.createBiquadFilter();
    this.flyFilter.type = 'lowpass';
    this.flyFilter.frequency.value = 1800;
    this.flyGain = c.createGain();
    this.flyGain.gain.value = 0;
    this.flyOsc.connect(this.flyFilter).connect(this.flyGain).connect(this.engineBus);
    // Hall im Tunnel: Motor-Signal mit kurzer Verzögerung und Rückkopplung
    this.echo = c.createDelay(0.5);
    this.echo.delayTime.value = 0.07;
    const fb = c.createGain();
    fb.gain.value = 0.38;
    this.echoGain = c.createGain();
    this.echoGain.gain.value = 0;
    this.engGain.connect(this.echo);
    this.echo.connect(fb).connect(this.echo);
    this.echo.connect(this.echoGain).connect(this.engineBus);
    // Ansaugen/Auspuff-Rauschen und Nitro-Fauchen
    const air = (type, f, q) => { const b = c.createBiquadFilter(), g = c.createGain(); b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; this.#noise().connect(b).connect(g).connect(this.engineBus); return { f: b, g }; };
    this.intake = air('bandpass', 500, 1.1); this.jet = air('bandpass', 900, 0.6);
    [this.engOsc1, this.engOsc2, this.engOsc3, this.turbo, this.fireLfo, this.flyOsc].forEach((o) => o.start());
    this.lastGear = 1;
  }

  // Hochschalten: kurzer Zündaussetzer + Knall. Runterschalten: Zwischengas.
  #shift(up, t, gt) {
    this.engGain.gain.cancelScheduledValues(t);
    this.engGain.gain.setValueAtTime(this.engGain.gain.value, t);
    if (up) {
      this.engGain.gain.linearRampToValueAtTime(0.03, t + 0.03);
      if (gt) { this.#pop(1); this.#burst(0.16, 3200, 0.05, 'bandpass', this.engineBus); } else { this.#burst(0.05, 1500, 0.1, 'bandpass', this.engineBus); this.#pop(0.45); }
    } else {
      this.#tone(gt ? 90 : 260, 0.16, { type: 'sawtooth', vol: 0.05, slide: gt ? 210 : 620, bus: this.engineBus }); if (gt) this.#pop(0.6);
    }
  }

  // Fehlzündung: dumpfer Schlag + helles Knallen
  #pop(v = 1) { this.#burst(0.09, 190, 0.34 * v, 'lowpass', this.engineBus); this.#burst(0.035, 1300 + Math.random() * 900, 0.16 * v, 'bandpass', this.engineBus); }
  // Turbo bläst ab: „Pschhh“ mit Flattern
  #blowOff(v) { for (let i = 0; i < 4; i++) this.#burst(0.09 + i * 0.02, 3600 - i * 520, 0.1 * v * (1 - i * 0.17), 'bandpass', this.engineBus, i * 0.055); }

  // Dauergeräusche: Reifenquietschen, Rasen/Kies-Rumpeln, Curbs, Fahrtwind, Publikum
  #loops() {
    const c = this.ctx;
    const make = (type, freq, q, bus = this.sfxBus) => {
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = c.createGain();
      g.gain.value = 0;
      this.#noise().connect(f).connect(g).connect(bus);
      return { f, g };
    };
    this.squeal = make('bandpass', 1900, 12);
    this.rumble = make('lowpass', 220, 1);
    this.wind = make('highpass', 900, 0.5, this.ambBus);
    this.crowd = make('bandpass', 1100, 0.7, this.ambBus);
    this.rain = make('highpass', 2500, 0.3, this.ambBus);
    // Curb-Rattern: Rechteck mit wechselnder Frequenz
    this.curbOsc = c.createOscillator();
    this.curbOsc.type = 'square';
    this.curbOsc.frequency.value = 40;
    this.curbGain = c.createGain();
    this.curbGain.gain.value = 0;
    this.curbOsc.connect(this.curbGain).connect(this.sfxBus);
    this.curbOsc.start();
  }

  // Jedes Bild aufrufen: Motor- und Umgebungsgeräusche an das Auto anpassen
  update(car, crowdDistance = Infinity, active = true, others = null) {
    if (!this.ctx) return;
    if (!car) {
      // Menü: alle Fahrgeräusche aus, leises Garagen-Summen über das Publikum
      const t = this.ctx.currentTime;
      for (const g of [this.flyGain, this.engGain, this.turboGain, this.intake.g, this.jet.g, this.squeal.g, this.rumble.g, this.wind.g, this.curbGain, this.rain.g]) g.gain.setTargetAtTime(0, t, 0.1);
      this.crowd.g.gain.setTargetAtTime(0.012, t, 0.5);
      return;
    }
    const t = this.ctx.currentTime, k = 0.04;
    const ph = car.physics;
    const rpm = ph.rpm, thr = car.controls.throttle;
    const gt = !!car.streetKind, kind = gt ? 'gt' : 'f1', bike = car.streetKind === 'bike';
    if (kind !== this.engKind) { this.engKind = kind; for (const o of [this.engOsc1, this.engOsc2, this.engOsc3]) o.setPeriodicWave(this.waves[kind]); }
    const engineRpm = gt ? 950 + rpm * (bike ? 10500 : 6500) : 4000 + rpm * 8500;
    const base = engineRpm / 120;   // ein Arbeitstakt
    this.engOsc1.frequency.setTargetAtTime(base, t, 0.03);
    this.engOsc2.frequency.setTargetAtTime(base * 1.006, t, 0.03);
    this.engOsc3.frequency.setTargetAtTime(base * (gt ? 0.5 : 0.997), t, 0.03);
    this.engFilter.frequency.setTargetAtTime(gt ? 320 + thr * 1500 + rpm * 1300 : 800 + thr * 3200 + rpm * 2200, t, 0.05);
    this.engGain.gain.setTargetAtTime(active ? (0.1 + thr * 0.12) * (1 + (this.tunnel || 0) * 0.3) : 0, t, 0.08);
    this.echoGain.gain.setTargetAtTime(active ? (this.tunnel || 0) * 0.7 : 0, t, 0.1);
    // Ladedruck baut sich auf; Gas weg -> Turbo bläst ab
    const nitro = active && !!car.ersActive; this.boost = (this.boost || 0) + ((thr > 0.5 ? rpm : 0) - (this.boost || 0)) * (thr > 0.5 ? 0.035 : 0.2);
    if (gt && active && (this.lastThr || 0) > 0.6 && thr < 0.3 && this.peak > 0.4) { this.#blowOff(this.peak); this.peak = 0; }
    this.peak = thr > 0.5 ? this.boost : (this.peak || 0) * 0.9; if (thr > 0.5 || thr < 0.3) this.lastThr = thr;
    this.turbo.frequency.setTargetAtTime(gt ? 1700 + this.boost * 3600 : 2400 + rpm * 2800, t, 0.05);
    this.turboGain.gain.setTargetAtTime(active ? (gt ? this.boost * 0.02 : thr * rpm * 0.012) : 0, t, 0.1);
    this.intake.f.frequency.setTargetAtTime(gt ? 260 + rpm * 900 : 900 + rpm * 2200, t, 0.05); this.intake.g.gain.setTargetAtTime(active ? thr * (0.02 + rpm * 0.05) : 0, t, 0.06);
    this.jet.f.frequency.setTargetAtTime(700 + rpm * 900, t, 0.1); this.jet.g.gain.setTargetAtTime(nitro ? (gt ? 0.09 : 0.03) : 0, t, nitro ? 0.05 : 0.15); if (nitro && !this.wasNitro && gt) this.#pop(1); this.wasNitro = nitro;
    this.fireLfo.frequency.setTargetAtTime(gt ? base * 2 : base * 5, t, 0.03);
    this.fireDepth.gain.setTargetAtTime(0.15 + thr * 0.3, t, 0.05);
    const gear = ph.gear | 0;
    if (active && gear !== this.lastGear && gear > 0 && this.lastGear > 0) this.#shift(gear > this.lastGear, t, gt);
    this.lastGear = gear;
    // Gas weg bei hoher Drehzahl: Knallen und Knistern aus dem Auspuff
    if (active && thr < 0.1 && rpm > (gt ? 0.4 : 0.55) && ph.kmh > (gt ? 35 : 60) && t > (this.popAt || 0)) { this.popAt = t + 0.05 + Math.random() * 0.2; this.#pop((gt ? 0.35 : 0.2) + Math.random() * 0.4); }
    // Nächster Gegner: Lautstärke nach Abstand, Tonhöhe mit Doppler
    let near = null, nd = 70;
    if (active && others) for (const o of others) {
      if (o === car) continue;
      const d = o.physics.position.distanceTo(ph.position);
      if (d < nd) { nd = d; near = o; }
    }
    if (near) {
      const dir = near.physics.position.clone().sub(ph.position).normalize();
      const rel = near.physics.velocity.dot(dir) - ph.velocity.dot(dir);   // >0: entfernt sich
      const dop = 343 / (343 + rel);
      const st = !!near.streetKind, oRpm = (st ? 1200 : 4000) + (near.physics.rpm || 0.6) * (st ? 6200 : 8500);
      this.flyOsc.frequency.setTargetAtTime((oRpm / 60) * (st ? 2 : 2.5) * dop, t, 0.05);
      this.flyGain.gain.setTargetAtTime(0.06 * Math.pow(1 - nd / 70, 2), t, 0.05);
    } else this.flyGain.gain.setTargetAtTime(0, t, 0.2);

    const spd = Math.min(1, ph.kmh / 300);
    const slip = Math.max(0, Math.abs(ph.lateral) - 1.2) / 6;
    const onRoad = ph.surface === 'road' || ph.surface === 'curb';
    this.squeal.g.gain.setTargetAtTime(active && onRoad ? Math.min(0.18, slip * 0.25) : 0, t, k);
    this.rumble.g.gain.setTargetAtTime(active && !onRoad ? Math.min(0.5, 0.1 + spd * 0.6) : 0, t, k);
    this.wind.g.gain.setTargetAtTime(active ? spd * spd * 0.06 : 0, t, 0.2);
    this.curbGain.gain.setTargetAtTime(active && ph.surface === 'curb' ? 0.05 * Math.min(1, ph.kmh / 60) : 0, t, 0.02);
    this.curbOsc.frequency.setTargetAtTime(20 + ph.kmh * 0.4, t, 0.05);
    this.rain.g.gain.setTargetAtTime(active && this.raining ? 0.16 : 0, t, 0.5);
    const crowdVol = Math.max(0, 1 - crowdDistance / 160);
    this.crowd.g.gain.setTargetAtTime(active ? 0.02 + crowdVol * 0.12 : 0, t, 0.3);
  }

  // ---------------------------------------------------------------- kurze Effekte

  #tone(freq, dur, { type = 'sine', vol = 0.2, delay = 0, slide = null, bus = null } = {}) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus || this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  #burst(dur, freq, vol, type = 'lowpass', bus = null, delay = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay;
    const n = c.createBufferSource();
    n.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f).connect(g).connect(bus || this.sfxBus);
    n.start(t, Math.random());
    n.stop(t + dur);
  }

  discoBeat(b) { this.#burst(0.16, 130, 0.42); if (b % 2) this.#burst(0.05, 5200, 0.07, 'highpass'); this.#tone([110, 110, 131, 98][(b >> 2) % 4] * (b % 2 ? 2 : 1), 0.2, { type: 'sawtooth', vol: 0.035 }); }
  rev() { this.#burst(0.5, 260, 0.3); this.#tone(70, 0.75, { type: 'sawtooth', vol: 0.16, slide: 260 }); this.#tone(105, 0.75, { type: 'sawtooth', vol: 0.09, slide: 390 }); this.#burst(0.3, 900, 0.12, 'bandpass'); }   // Motor heult auf
  airBoost() { this.#burst(0.9, 700, 0.3, 'bandpass'); this.#burst(0.25, 160, 0.35); this.#tone(120, 0.8, { type: 'sawtooth', vol: 0.05, slide: 420 }); }
  knips() { this.#burst(0.04, 4200, 0.16, 'highpass'); this.#burst(0.05, 2600, 0.14, 'bandpass', null, 0.09); }   // Handy-Kamera
  zupfen(f, k = 1) { this.#tone(f, 0.75, { type: 'triangle', vol: 0.07 * k }); this.#tone(f * 2, 0.3, { type: 'sine', vol: 0.02 * k }); }   // Gitarre vom Straßenmusiker
  atem(ein, k = 1) { this.#burst(ein ? 0.2 : 0.28, ein ? 1500 : 950, 0.035 + 0.05 * k, 'bandpass'); }   // Schnaufen beim Rennen
  wusch(sek = 3) { this.#burst(sek * 0.55, 420, 0.16); this.#burst(sek * 0.5, 900, 0.1, 'bandpass', null, sek * 0.45); }   // Flug über die Stadt
  alarmBell(hi, k = 1) { this.#tone(hi ? 920 : 690, 0.34, { type: 'square', vol: 0.045 * k }); }
  flatter() { for (let i = 0; i < 7; i++) setTimeout(() => this.#burst(0.05, 1500 + i * 90, 0.05), i * 62); }   // Tauben fliegen auf
  donner(s = 1) { setTimeout(() => { this.#burst(1.6, 160, 0.3); this.#burst(2.6, 90, 0.26); }, s * 1000); }   // fernes Grollen
  startLight() { this.#tone(660, 0.25, { vol: 0.18 }); }
  go() { this.#tone(1320, 0.6, { vol: 0.2, type: 'triangle' }); }

  crash(strength) {
    const s = Math.min(1, strength / 25);
    this.#burst(0.5 + s * 0.4, 900, 0.4 + s * 0.6);
    this.#tone(90, 0.35, { type: 'sine', vol: 0.4 * s + 0.1, slide: 40 });
    this.#burst(0.25, 3500, 0.15 * s, 'highpass'); // Carbon-Splittern
  }

  coin() {
    this.#tone(1318, 0.12, { vol: 0.12, type: 'square' });
    this.#tone(1760, 0.3, { vol: 0.12, type: 'square', delay: 0.08 });
  }

  coinLoss() {
    this.#tone(520, 0.35, { vol: 0.12, type: 'sawtooth', slide: 180 });
  }

  // Boxenstopp: Schlagschrauber (4 Räder)
  pitStop() {
    for (let i = 0; i < 4; i++) {
      this.#tone(900, 0.35, { type: 'sawtooth', vol: 0.05, delay: 0.3 + i * 0.45, slide: 1400 });
      this.#tone(120, 0.08, { type: 'square', vol: 0.08, delay: 0.3 + i * 0.45 });
    }
  }

  // Kauf einer Tuning-Stufe: aufsteigender Ton (höher bei höheren Stufen)
  upgrade(level = 1) {
    const f = 330 * 2 ** (Math.min(50, level) / 24);
    this.#tone(f, 0.12, { vol: 0.1, type: 'square' });
    this.#tone(f * 1.5, 0.18, { vol: 0.08, type: 'triangle', delay: 0.07 });
  }

  // Hupe aus dem Item-Shop
  horn(kind) {
    if (!this.ctx) return;
    const T = (f, d, o = {}) => this.#tone(f, d, { vol: 0.16, ...o });
    if (kind === 'classic') { T(415, 0.38, { type: 'square', vol: 0.09 }); T(523, 0.38, { type: 'square', vol: 0.07 }); }
    else if (kind === 'beep') { T(1320, 0.09, { type: 'square', vol: 0.08 }); T(1320, 0.09, { type: 'square', vol: 0.08, delay: 0.14 }); }
    else if (kind === 'truck') { T(155, 0.9, { type: 'sawtooth', vol: 0.12 }); T(196, 0.9, { type: 'sawtooth', vol: 0.09 }); }
    else if (kind === 'clown') { T(700, 0.12, { type: 'triangle', slide: 980 }); T(500, 0.18, { type: 'triangle', slide: 360, delay: 0.16 }); }
    else if (kind === 'air') [392, 392, 392, 523].forEach((f, i) => T(f, i === 3 ? 0.55 : 0.13, { type: 'sawtooth', vol: 0.1, delay: i * 0.17 }));
    else if (kind === 'duck') { T(900, 0.14, { type: 'square', vol: 0.06, slide: 620 }); T(900, 0.14, { type: 'square', vol: 0.06, slide: 620, delay: 0.2 }); }
    else if (kind === 'retro') [523, 659, 784, 1046, 784].forEach((f, i) => T(f, 0.08, { type: 'square', vol: 0.07, delay: i * 0.08 }));
    else if (kind === 'ship') { T(98, 1.4, { type: 'sawtooth', vol: 0.13 }); T(147, 1.4, { type: 'sawtooth', vol: 0.08 }); }
    else if (kind === 'champ') [523, 523, 523, 659, 784, 659, 784, 1046].forEach((f, i) => T(f, i === 7 ? 0.6 : 0.14, { type: 'triangle', vol: 0.11, delay: i * 0.15 }));
    else if (kind === 'laser') { T(2400, 0.35, { type: 'sawtooth', vol: 0.07, slide: 140 }); T(1800, 0.3, { type: 'square', vol: 0.05, slide: 90, delay: 0.12 }); T(2600, 0.4, { type: 'sawtooth', vol: 0.06, slide: 120, delay: 0.3 }); }
    else if (kind === 'siren') { T(650, 0.45, { type: 'triangle', slide: 1100 }); T(1100, 0.45, { type: 'triangle', slide: 650, delay: 0.45 }); }
  }

  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) => this.#tone(f, 0.4, { vol: 0.12, type: 'triangle', delay: i * 0.12 }));
  }

  cheer() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.crowd.g.gain.cancelScheduledValues(t);
    this.crowd.g.gain.setTargetAtTime(0.35, t, 0.1);
  }

  // Feuerwerk: dumpfer Knall
  firework() {
    if (!this.ctx) return;
    this.#burst(0.5, 180 + Math.random() * 120, 0.25, 'lowpass');
    this.#burst(0.25, 2500, 0.05, 'highpass');
  }

  // Funk-Knacken: kurzes Rauschen + Piep
  radioClick() {
    if (!this.ctx) return;
    this.#burst(0.06, 2400, 0.12, 'bandpass');
    this.#tone(1650, 0.07, { vol: 0.06, type: 'square', delay: 0.04 });
  }
  tuer(auf) { this.#burst(0.05, 2600, 0.12, 'bandpass'); if (auf) { this.#tone(210, 0.32, { type: 'triangle', vol: 0.035, slide: 330, delay: 0.08 }); this.#burst(0.3, 500, 0.07); } else { this.#burst(0.14, 170, 0.4); } }   // Klinke und Tür
  click() { this.#tone(1800, 0.05, { vol: 0.08, type: 'square' }); }
  // Einladung von einem Freund: freundlicher Drei-Ton-Gong
  // Startseite: kurzer Gasstoß bzw. leise Sirene beim Drüberfahren
  hoverF1() { for (const [f, v] of [[95, 0.07], [190, 0.045], [288, 0.02]]) this.#tone(f, 0.75, { type: 'sawtooth', vol: v, slide: f * 3.6 }); }
  hoverPolice() { this.#tone(620, 0.5, { type: 'triangle', vol: 0.05, slide: 1080 }); this.#tone(1080, 0.5, { type: 'triangle', vol: 0.05, slide: 620, delay: 0.5 }); }

  invite() {
    this.#tone(880, 0.18, { vol: 0.14, type: 'triangle' });
    this.#tone(1109, 0.18, { vol: 0.14, type: 'triangle', delay: 0.12 });
    this.#tone(1319, 0.4, { vol: 0.14, type: 'triangle', delay: 0.24 });
  }
}
