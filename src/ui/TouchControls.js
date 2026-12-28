// Touch-Steuerung für Handy und Tablet: Lenk-Tasten links, Gas/Bremse rechts, DRS/ERS daneben.
// Lenken wahlweise mit Tasten, Lenk-Slider oder durch Kippen des Geräts.
const SVG = {
  left: '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  hand: '<svg viewBox="0 0 24 24"><path d="M7 12V5.6a1.4 1.4 0 0 1 2.8 0V11m0-1V4.2a1.4 1.4 0 0 1 2.8 0V11m0-5.6a1.4 1.4 0 0 1 2.8 0V12m0-3.6a1.4 1.4 0 0 1 2.8 0V15c0 4-2.6 6.4-6 6.4-2.9 0-4.5-1.2-5.8-3.6L4 13.9a1.4 1.4 0 0 1 2.3-1.6L8 14.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  right: '<svg viewBox="0 0 24 24"><path d="m9 4 8 8-8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

export class TouchControls {
  constructor(input, settings) {
    this.input = input;
    this.settings = settings;
    this.root = document.querySelector('#touch');
    this.root.innerHTML = `
      <div class="t-left">
        <button class="t-btn t-steer" data-act="left" aria-label="Links">${SVG.left}</button>
        <button class="t-btn t-steer" data-act="right" aria-label="Rechts">${SVG.right}</button>
        <div class="t-slider hidden"><div class="t-knob"></div></div>
        <div class="t-tilt hidden"><span class="label">Kippen zum Lenken</span><div class="t-tilt-bar"><i></i></div></div>
      </div>
      <div class="t-stick" aria-label="Laufen"><i></i><b></b></div>
      <div class="t-right">
        <div class="t-extra">
          <button class="t-btn t-small t-drs" data-act="drs">DRS</button>
          <button class="t-btn t-small t-jump" data-act="jump">Sprung</button>
          <button class="t-btn t-small t-ers" data-act="boost">ERS</button>
        </div>
        <button class="t-btn t-pedal t-brake" data-act="brake" aria-label="Bremse"><span>Bremse</span></button>
        <button class="t-btn t-pedal t-gas" data-pedal="gas" aria-label="Gas"><span>Gas</span></button>
        <button class="t-btn t-pedal t-gas t-gasb" data-pedal="boost" aria-label="Gas mit Boost"><span>Boost</span></button>
        <button class="t-btn t-hand" aria-label="Benutzen">${SVG.hand}<em></em></button>
      </div>`;
    this.#bindButtons();
    this.#bindPedals();
    this.#bindStick();
    this.#bindSlider();
    this.tiltHandler = (e) => this.#onTilt(e);
    this.apply();
    settings.onChange((path) => {
      if (path.startsWith('touch') || path === 'device' || path === '*') this.apply();
    });
  }

  #bindButtons() {
    // Mehrere Finger gleichzeitig: jeder Knopf merkt sich seinen eigenen Finger
    this.root.querySelectorAll('[data-act]').forEach((b) => {
      const act = b.dataset.act;
      const down = (e) => {
        e.preventDefault();
        b.setPointerCapture?.(e.pointerId);
        b.classList.add('on');
        this.input.press(act, true);
        navigator.vibrate?.(8);
      };
      const up = (e) => {
        e.preventDefault();
        b.classList.remove('on');
        this.input.press(act, false);
      };
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('lostpointercapture', up);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    });
  }

  // Zwei Gaspedale: links normal, rechts mit Boost. Der Finger darf zwischen beiden hin- und herrutschen.
  #bindPedals() {
    const P = [...this.root.querySelectorAll('[data-pedal]')], F = new Map();
    const set = () => {
      const on = new Set(F.values());
      for (const b of P) b.classList.toggle('on', on.has(b.dataset.pedal));
      this.input.press('throttle', on.size > 0);
      if (on.has('boost') !== !!this.pedalBoost) { this.pedalBoost = on.has('boost'); this.input.press('boost', this.pedalBoost); }
    };
    const which = (e, now) => {
      const [g, b] = P.map((q) => q.getBoundingClientRect());
      if (!b.width) return 'gas';
      const mid = (g.right + b.left) / 2;
      return e.clientX > mid + (now === 'gas' ? 6 : -6) ? 'boost' : 'gas';
    };
    for (const b of P) {
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); F.set(e.pointerId, b.dataset.pedal); set(); navigator.vibrate?.(8); });
      b.addEventListener('pointermove', (e) => { const n = F.get(e.pointerId); if (!n) return; const w = which(e, n); if (w !== n) { F.set(e.pointerId, w); set(); navigator.vibrate?.(8); } });
      const up = (e) => { e.preventDefault(); if (F.delete(e.pointerId)) set(); };
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    this.freePedals = () => { if (F.size) { F.clear(); set(); } };
  }

  // Joystick zum Laufen: Richtung und Tempo stufenlos, ganz außen = rennen, zweimal kurz antippen = ducken
  #bindStick() {
    const s = this.root.querySelector('.t-stick'), k = s.querySelector('b'); let id = null, t0 = 0, weit = 0, tipp = -1e9;
    const move = (e) => {
      const r = s.getBoundingClientRect(), R = r.width / 2 - 8; let x = (e.clientX - r.left - r.width / 2) / R, y = (e.clientY - r.top - r.height / 2) / R;
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      weit = Math.max(weit, Math.hypot(e.clientX - s._x, e.clientY - s._y));
      const run = l > (this.input.stick?.run ? 0.82 : 0.92), m = Math.min(1, l);
      if (run && !this.input.stick?.run) navigator.vibrate?.(12);
      this.input.stick = m < 0.14 ? { x: 0, y: 0, run: false } : { x, y: -y, run };
      k.style.transform = `translate(${x * R * 0.72}px, ${y * R * 0.72}px)`; s.classList.toggle('run', run); s.classList.add('on');
    };
    const end = () => { id = null; this.input.stick = null; k.style.transform = ''; s.classList.remove('run', 'on'); };
    s.addEventListener('pointerdown', (e) => { if (id != null) return; e.preventDefault(); id = e.pointerId; s.setPointerCapture?.(id); s._x = e.clientX; s._y = e.clientY; weit = 0; t0 = performance.now(); move(e); });
    s.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) s.addEventListener(t, (e) => {
      if (e.pointerId !== id) return; end();
      if (t !== 'pointerup' || !document.body.classList.contains('pu-foot')) return;
      const n = performance.now(); if (n - t0 > 220 || weit > 14) { tipp = -1e9; return; }
      if (n - tipp < 380) { tipp = -1e9; navigator.vibrate?.(14); this.input.press('drs', true); setTimeout(() => this.input.press('drs', false), 120); } else tipp = n;
    });
    s.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('blur', () => { end(); this.freePedals?.(); }); this.freeStick = end;
    const h = this.root.querySelector('.t-hand');
    h.addEventListener('pointerdown', (e) => { e.preventDefault(); h.classList.add('on'); navigator.vibrate?.(10); this.onHand?.(); });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) h.addEventListener(t, () => h.classList.remove('on'));
    h.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // Lenk-Slider: Finger links/rechts ziehen = stufenlos lenken
  #bindSlider() {
    const sl = this.root.querySelector('.t-slider'), knob = sl.querySelector('.t-knob');
    const move = (e) => {
      const r = sl.getBoundingClientRect();
      const v = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      const sens = this.settings.data.touch.sensitivity;
      this.input.analogSteer = Math.max(-1, Math.min(1, v * sens));
      knob.style.transform = `translateX(${v * (r.width / 2 - 34)}px)`;
    };
    const end = () => {
      this.input.analogSteer = this.settings.data.touch.steering === 'slider' ? 0 : null;
      knob.style.transform = '';
    };
    sl.addEventListener('pointerdown', (e) => { sl.setPointerCapture(e.pointerId); move(e); });
    sl.addEventListener('pointermove', (e) => { if (sl.hasPointerCapture(e.pointerId)) move(e); });
    sl.addEventListener('pointerup', end);
    sl.addEventListener('pointercancel', end);
  }

  // Erster Tipp im Spiel: jetzt darf der Kipp-Sensor gefragt werden (iPhone und iPad wollen dafür einen Tipp)
  start() { this.started = true; this.apply(); }

  // Kippen: Gerät wie ein Lenkrad halten
  async enableTilt() {
    this.tiltOn = true;
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r !== 'granted') throw new Error('abgelehnt');
      }
      addEventListener('deviceorientation', this.tiltHandler);
      this.tiltOk = false;
      setTimeout(() => {
        if (!this.tiltOk) this.#tiltFailed();
      }, 1500);
      return true;
    } catch {
      this.#tiltFailed();
      return false;
    }
  }

  #tiltFailed() {
    removeEventListener('deviceorientation', this.tiltHandler);
    this.root.querySelector('.t-tilt .label').textContent = 'Kippen hier nicht möglich – nutze Tasten';
    this.input.analogSteer = null;
    if (this.settings.data.touch.steering === 'tilt') this.settings.set('touch.steering', 'buttons');
  }

  #onTilt(e) {
    if (e.beta == null) return;
    this.tiltOk = true;
    const angle = screen.orientation?.angle ?? window.orientation ?? 0;
    // Im Querformat ist "beta" das Kippen nach links/rechts
    let t = angle === 90 ? e.beta : angle === -90 || angle === 270 ? -e.beta : e.gamma;
    const sens = this.settings.data.touch.sensitivity;
    const v = Math.max(-1, Math.min(1, (t / 28) * sens));
    this.input.analogSteer = Math.abs(v) < 0.04 ? 0 : v;
    this.root.querySelector('.t-tilt-bar i').style.transform = `translateX(${v * 50}%)`;
  }

  apply() {
    const t = this.settings.data.touch;
    const on = this.settings.touchMode;
    document.body.classList.toggle('touch-mode', on);
    this.root.classList.toggle('hidden', !on);
    // Knöpfe an die Bildschirmhöhe anpassen: auf dem Handy (quer ~390 px hoch) deutlich kleiner
    const fit = () => {
      const h = Math.min(innerHeight, innerWidth);
      this.root.style.setProperty('--tsize', (t.size * Math.max(0.5, Math.min(1, h / 640))).toFixed(3));
    };
    fit();
    if (!this.fitBound) { this.fitBound = true; addEventListener('resize', () => this.apply()); }
    this.root.style.opacity = t.opacity;
    const mode = t.steering;
    this.root.querySelectorAll('.t-steer').forEach((b) => b.classList.toggle('hidden', mode !== 'buttons'));
    this.root.querySelector('.t-slider').classList.toggle('hidden', mode !== 'slider');
    this.root.querySelector('.t-tilt').classList.toggle('hidden', mode !== 'tilt');
    this.input.analogSteer = mode === 'slider' ? 0 : null;
    if (!on || mode !== 'tilt') { this.tiltOn = false; removeEventListener('deviceorientation', this.tiltHandler); }
    else if (this.started && !this.tiltOn) this.enableTilt();
    if (!on) {
      this.freeStick?.(); this.freePedals?.();
      this.input.virtual.clear();
      this.input.analogSteer = null;
    }
  }
}
