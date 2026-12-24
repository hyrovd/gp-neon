import { SCALES, findTrack } from './MusicTracks.js?v=20261224155852';

// Spielt die Lobby-Musik live (Web Audio): Schlagzeug, Bass, Flächen, Arpeggio und Melodie
// werden aus dem Rezept in MusicTracks.js Schritt für Schritt erzeugt.
const BAR = 16, BARS = 4, LOOP = BAR * BARS;
const midi = (m) => 440 * 2 ** ((m - 69) / 12);

export class Music {
  constructor(audio) {
    this.audio = audio;
    this.wanted = null;      // welcher Song laufen soll (auch bevor Ton erlaubt ist)
    this.song = null;        // { track, gain, step, next, melody }
    this.level = 1;          // Straßenrennen: 0 = nur dumpfer Bass, 1 = voll, 2–3 = extra Trommeln und Glocken
    this.rate = 1;           // Tempo (letztes Stück schneller, Zeitlupe langsamer)
    setInterval(() => this.#tick(), 25);
  }

  get playing() { return this.song?.track.id || null; }

  play(id) {
    this.wanted = id;
    if (this.song?.track.id === id) return;
    this.#fadeOut();
    if (id && this.audio.ctx) this.#start(id);
  }

  stop() {
    this.wanted = null;
    this.#fadeOut();
  }

  #start(id) {
    const track = findTrack(id), a = this.audio, ctx = a.ctx;
    if (!track || !a.musicBus) return;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.2);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = track.street && this.level < 1 ? 230 : 20000; gain.connect(lp).connect(a.musicBus);
    // Echo für Melodie & Arpeggio
    const stepDur = 60 / track.bpm / 4;
    const delay = ctx.createDelay(2);
    delay.delayTime.value = stepDur * 3;
    const fb = ctx.createGain();
    fb.gain.value = 0.35;
    const wet = ctx.createGain();
    wet.gain.value = track.delay || 0;
    delay.connect(fb).connect(delay);
    delay.connect(wet).connect(gain);
    this.song = { lp, track, gain, send: delay, step: 0, next: ctx.currentTime + 0.1, stepDur, melody: track.riff ? riff(track) : melody(track) };
    if (track.lofi) this.#crackle(gain);
  }

  // Beim Startzeichen: Takt neu beginnen, voller Beat
  drop() { const s = this.song; if (!s?.track.street) return; this.level = 1; s.step = 0; s.next = this.audio.ctx.currentTime + 0.03; this.#noise(s, s.next, 1.1, 'highpass', 5000, 0.2); }

  #fadeOut() {
    const s = this.song;
    this.song = null;
    if (!s) return;
    const t = this.audio.ctx.currentTime;
    s.gain.gain.cancelScheduledValues(t);
    s.gain.gain.setValueAtTime(s.gain.gain.value, t);
    s.gain.gain.linearRampToValueAtTime(0, t + 0.6);
    s.crackle?.stop(t + 0.7);
    setTimeout(() => s.gain.disconnect(), 900);
  }

  #tick() {
    const a = this.audio;
    if (!a.ctx || a.ctx.state !== 'running') return;
    if (this.wanted && !this.song) this.#start(this.wanted);
    const s = this.song;
    if (!s) return;
    if (s.track.street) s.lp.frequency.setTargetAtTime(this.level < 1 ? 230 : 20000, a.ctx.currentTime, this.level < 1 ? 0.25 : 0.04);
    const ahead = a.ctx.currentTime + 0.15, stepDur = s.stepDur / (s.track.street ? this.rate : 1);
    if (s.next < a.ctx.currentTime - 0.5) s.next = a.ctx.currentTime + 0.05;   // nach Pause neu einsetzen
    while (s.next < ahead) {
      const swing = s.step % 2 ? (s.track.swing || 0) * s.stepDur * 2 : 0;
      this.#playStep(s, s.step, s.next + swing);
      s.next += stepDur;
      s.step = (s.step + 1) % LOOP;
    }
  }

  // ------------------------------------------------------------ ein 16tel-Schritt

  #playStep(s, step, t) {
    const tr = s.track, i = step % BAR, bar = Math.floor(step / BAR);
    const deg = tr.prog[bar % tr.prog.length];
    const note = (d, oct = 0) => scaleNote(tr, deg + d) + 12 * oct;
    const d = tr.drums;
    if (d.k[i] === 'k') this.#kick(s, t);
    if (d.s[i] === 's') this.#snare(s, t, false);
    if (d.s[i] === 'c') this.#snare(s, t, true);
    if (bar === BARS - 1 && i >= 12 && tr.bpm > 95) this.#snare(s, t, false, 0.5);   // kleiner Fill am Ende
    if (d.h[i] === 'h') this.#hat(s, t, 0.04);
    if (d.h[i] === 'o') this.#hat(s, t, 0.18);

    if (tr.street) this.#street(s, tr, step, i, bar, t, note);
    const b = tr.bass[i];
    if (b && b !== '.' && !tr.sub) {
      const off = { 1: 0, 3: 2, 5: 4, 8: 7 }[b] ?? 0;
      let len = 1;
      if (tr.bassLong) while (len < 8 && tr.bass[i + len] === '.') len++;
      this.#voice(s, midi(note(off, -1)), t, s.stepDur * len * 0.92, { wave: tr.bassWave, vol: 0.11, cut: tr.bassCut, q: 4 });
    }

    const p = tr.pad;
    if (p) {
      const chord = p.power ? [0, 4, 7] : [0, 2, 4];
      if (p.stab) {
        if (i % 4 === 2) chord.forEach((c) => this.#voice(s, midi(note(c, 1)), t, s.stepDur * 0.8, { wave: p.wave, vol: p.vol, cut: p.cut }));
      } else if (i === 0) {
        chord.forEach((c) => this.#voice(s, midi(note(c, 1)), t, s.stepDur * BAR, { wave: p.wave, vol: p.vol, cut: p.cut, attack: p.brass ? 0.15 : 0.4, detune: [-7, 7] }));
      }
    }

    if (tr.arp && bar % 2 === 1) {
      const seq = [0, 2, 4, 7, 4, 2];
      this.#voice(s, midi(note(seq[i % seq.length], tr.arp.oct - 1)), t, s.stepDur * 0.7, { wave: tr.arp.wave, vol: tr.arp.vol, cut: 3500, send: 0.6 });
    }

    const m = s.melody[step];
    if (m && tr.bell) this.#bell(s, midi(note(m.d, tr.lead.oct)), t, tr.lead.vol);
    else if (m) {
      const L = tr.lead;
      this.#voice(s, midi(note(m.d, L.oct)), t, s.stepDur * m.len * 0.9, { wave: L.wave, vol: L.vol, cut: L.cut, send: 0.8, detune: L.supersaw ? [-12, 0, 12] : [0] });
    }
  }

  // Straßen-Beat: tiefer 808-Bass, Trommeln und zweite Glocken-Stimme je nach Stimmung (level)
  #street(s, tr, step, i, bar, t, note) {
    const b = tr.bass[i];
    if (b && b !== '.') { let len = 1; while (len < 7 && i + len < BAR && tr.bass[i + len] === '.') len++; this.#sub(s, midi(note({ 1: 0, 3: 2, 5: 4, 8: 7 }[b] ?? 0, -1)), t, s.stepDur * len, tr.dirt || 1); }
    if (tr.taiko?.[(bar % 2) * BAR + i] === 't') this.#taiko(s, t, bar % 2 && i > 10 ? 1.25 : 1);
    if (this.level > 1.6 && [0, 3, 6, 8, 11, 14].includes(i)) this.#taiko(s, t, i % 8 ? 1.6 : 1.1);
    if (this.level > 1.3 && i % 2) this.#hat(s, t, 0.03);
    if (this.level > 2.2 && i % 4 === 2) this.#bell(s, midi(note([0, 4, 2, 6][(step >> 2) % 4], tr.lead.oct + 1)), t, tr.lead.vol * 0.55);
  }
  #dirt(k) { const key = 'd' + k; if (!this[key]) { const n = 512, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n / 2) - 1; c[i] = Math.tanh(x * (1.5 + k * 2)); } this[key] = c; } return this[key]; }
  #sub(s, f, t, dur, dirt) {
    const ctx = this.audio.ctx, o = ctx.createOscillator(), g = ctx.createGain(), w = ctx.createWaveShaper(), l = ctx.createBiquadFilter(); w.curve = this.#dirt(dirt); l.type = 'lowpass'; l.frequency.value = 320 + dirt * 260;
    o.frequency.setValueAtTime(f * 2.2, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.05); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 0.008); g.gain.setTargetAtTime(0, t + dur * 0.75, 0.09); o.connect(w).connect(l).connect(g).connect(s.gain); o.start(t); o.stop(t + dur + 0.5);
  }
  #taiko(s, t, k = 1) { const ctx = this.audio.ctx, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(155 * k, t); o.frequency.exponentialRampToValueAtTime(72 * k, t + 0.18); g.gain.setValueAtTime(0.24, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(g).connect(s.gain); o.start(t); o.stop(t + 0.32); this.#noise(s, t, 0.05, 'bandpass', 900, 0.08); }
  #bell(s, f, t, vol) { for (const [m, v, d] of [[1, 1, 0.7], [2.76, 0.45, 0.28], [5.4, 0.2, 0.12]]) { const ctx = this.audio.ctx, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f * m; g.gain.setValueAtTime(vol * v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(g).connect(s.gain); if (m === 1) { const sg = ctx.createGain(); sg.gain.value = 0.7; g.connect(sg).connect(s.send); } o.start(t); o.stop(t + d + 0.05); } }

  // ------------------------------------------------------------ Instrumente

  #voice(s, freq, t, dur, { wave = 'sine', vol = 0.05, cut = 2000, q = 1, attack = 0.01, detune = [0], send = 0 } = {}) {
    const ctx = this.audio.ctx;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cut;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol / Math.sqrt(detune.length), t + attack);
    g.gain.setTargetAtTime(0, t + Math.max(attack, dur - 0.05), 0.06);
    f.connect(g).connect(s.gain);
    if (send) {
      const sg = ctx.createGain();
      sg.gain.value = send;
      g.connect(sg).connect(s.send);
    }
    for (const dt of detune) {
      const o = ctx.createOscillator();
      o.type = wave;
      o.frequency.value = freq;
      o.detune.value = dt;
      o.connect(f);
      o.start(t);
      o.stop(t + dur + 0.4);
    }
  }

  #kick(s, t) {
    const ctx = this.audio.ctx;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    o.connect(g).connect(s.gain);
    o.start(t);
    o.stop(t + 0.4);
  }

  #noise(s, t, dur, type, freq, vol) {
    const ctx = this.audio.ctx;
    const n = ctx.createBufferSource();
    n.buffer = this.audio.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.connect(f).connect(g).connect(s.gain);
    n.start(t, Math.random());
    n.stop(t + dur + 0.05);
  }

  #snare(s, t, clap, vol = 1) {
    this.#noise(s, t, clap ? 0.12 : 0.18, 'bandpass', clap ? 1400 : 1900, 0.25 * vol);
    if (!clap) this.#voice(s, 190, t, 0.06, { wave: 'triangle', vol: 0.1 * vol, cut: 2000 });
  }

  #hat(s, t, dur) {
    this.#noise(s, t, dur, 'highpass', 7500, 0.07);
  }

  #crackle(gain) {
    const ctx = this.audio.ctx;
    const n = ctx.createBufferSource();
    n.buffer = this.audio.noiseBuf;
    n.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 3000;
    const g = ctx.createGain();
    g.gain.value = 0.012;
    n.connect(f).connect(g).connect(gain);
    n.start();
    this.song.crackle = n;
  }
}

function scaleNote(tr, degree) {
  const sc = SCALES[tr.scale] || SCALES.minor;
  const oct = Math.floor(degree / sc.length);
  return tr.root + sc[((degree % sc.length) + sc.length) % sc.length] + 12 * oct;
}

// Feste Melodie: '.' = Pause, Ziffer = Tonstufe
function riff(tr) { const q = tr.riff.join(''); return Array.from({ length: LOOP }, (_, i) => (q[i] && q[i] !== '.' ? { i, d: parseInt(q[i], 36), len: 1 } : null)); }

// Melodie aus Zufall mit festem Startwert: jeder Song hat immer dieselbe Melodie.
// Takt 1+2 = Motiv, Takt 3 = Motiv wiederholt, Takt 4 = Variation.
function melody(tr) {
  const L = tr.lead;
  let seed = L.seed * 9301 + 49297;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const out = new Array(LOOP).fill(null);
  let cur = 2;
  const motif = [];
  for (let i = 0; i < BAR * 2; i += L.step) {
    if (rnd() < L.density || i === 0) {
      const strong = i % 4 === 0;
      if (strong) cur = [0, 2, 4][Math.floor(rnd() * 3)] + (rnd() < 0.2 ? 7 : 0);
      else cur += [-2, -1, 1, 2, 0][Math.floor(rnd() * 5)];
      cur = Math.max(-2, Math.min(9, cur));
      motif.push({ i, d: cur, len: L.step });
    }
  }
  for (const n of motif) {
    out[n.i] = n;
    out[n.i + BAR * 2] = n.i < BAR ? n : { ...n, d: n.d + (n.i % 8 === 0 ? 2 : 0) };
  }
  // Notenlänge bis zur nächsten Note (max. 1 Takt)
  for (let i = 0; i < LOOP; i++) {
    if (!out[i]) continue;
    let len = 1;
    while (len < 8 && i + len < LOOP && !out[i + len]) len++;
    out[i] = { ...out[i], len: Math.min(len, L.step * 2) };
  }
  return out;
}
