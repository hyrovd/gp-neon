// Touch-Steuerung für Handy und Tablet: Lenk-Tasten links, Gas/Bremse rechts, DRS/ERS daneben.
// Lenken wahlweise mit Tasten, Lenk-Slider oder durch Kippen des Geräts.
const SVG = {
  left: '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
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
      <div class="t-right">
        <div class="t-extra">
          <button class="t-btn t-small t-drs" data-act="drs">DRS</button>
          <button class="t-btn t-small t-ers" data-act="boost">ERS</button>
        </div>
        <button class="t-btn t-pedal t-brake" data-act="brake" aria-label="Bremse"><span>Bremse</span></button>
        <button class="t-btn t-pedal t-gas" data-act="throttle" aria-label="Gas"><span>Gas</span></button>
      </div>`;
    this.#bindButtons();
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

  // Kippen: Gerät wie ein Lenkrad halten
  async enableTilt() {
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
    if (mode !== 'tilt') removeEventListener('deviceorientation', this.tiltHandler);
    this.input.analogSteer = mode === 'slider' ? 0 : null;
    if (!on) {
      this.input.virtual.clear();
      this.input.analogSteer = null;
    }
  }
}
