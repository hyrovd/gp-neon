import * as THREE from 'three';

// Fotomodus (Taste P): Spiel anhalten, Anzeige ausblenden, Kamera frei um das Auto drehen, Filter wählen.
const FILTERS = [
  { name: 'Normal', css: 'none' },
  { name: 'Kräftig', css: 'saturate(1.5) contrast(1.1)' },
  { name: 'Neon', css: 'saturate(1.6) hue-rotate(-20deg) contrast(1.15) brightness(1.05)' },
  { name: 'Retro', css: 'sepia(.55) contrast(1.1) saturate(1.2)' },
  { name: 'Schwarz-Weiß', css: 'grayscale(1) contrast(1.25)' },
];

export class PhotoMode {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.yaw = 0.8;
    this.pitch = 0.25;
    this.dist = 8;
    this.filter = 0;
    this.el = document.querySelector('#photo');
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.pf) this.setFilter(+b.dataset.pf);
      if ('pclose' in b.dataset) this.toggle(false);
    });
    const canvas = game.renderer.domElement;
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => { if (this.active) drag = { x: e.clientX, y: e.clientY, yaw: this.yaw, pitch: this.pitch }; });
    addEventListener('pointermove', (e) => {
      if (!drag) return;
      this.yaw = drag.yaw - (e.clientX - drag.x) * 0.008;
      this.pitch = THREE.MathUtils.clamp(drag.pitch + (e.clientY - drag.y) * 0.006, 0.02, 1.3);
    });
    addEventListener('pointerup', () => (drag = null));
    canvas.addEventListener('wheel', (e) => {
      if (!this.active) return;
      e.preventDefault();
      this.dist = THREE.MathUtils.clamp(this.dist * (1 + Math.sign(e.deltaY) * 0.1), 3.5, 40);
    }, { passive: false });
  }

  toggle(force) {
    const g = this.game;
    const want = force ?? !this.active;
    if (want && ((!g.race && !g.pursuit) || g.inMenu || g.paused || g.replay)) return;
    const pu = g.pursuit;
    if (want && pu && (pu.online || pu.over || pu.indoor || pu.cine?.locked)) return g.toast('Fotomodus', 'Geht hier gerade nicht');   // zu zweit läuft das Spiel weiter, im Haus ist kein Platz
    this.active = want;
    document.body.classList.toggle('photo-mode', want);
    this.el.classList.toggle('hidden', !want);
    if (want) {
      this.yaw = g.player.physics.yaw + Math.PI * 0.8;
      this.render();
    } else g.renderer.domElement.style.filter = '';
    if (!want) this.setFilter(0, true);
  }

  setFilter(i, silent) {
    this.filter = i;
    this.game.renderer.domElement.style.filter = this.active ? FILTERS[i].css : '';
    if (!silent) this.render();
  }

  render() {
    this.el.innerHTML = `<div class="photo-bar panel">
      <b>Fotomodus</b><span class="muted">Ziehen = drehen · Mausrad = Zoom · Screenshot mit deinem Gerät</span>
      <div class="seg">${FILTERS.map((f, i) => `<button class="${i === this.filter ? 'on' : ''}" data-pf="${i}">${f.name}</button>`).join('')}</div>
      <button class="btn small" data-pclose>Fertig (P)</button></div>`;
  }

  // Kamera um das Auto
  update(camera, target) {
    const p = target.clone().add(new THREE.Vector3(0, 0.7, 0));
    camera.position.set(
      p.x + Math.sin(this.yaw) * Math.cos(this.pitch) * this.dist,
      p.y + Math.sin(this.pitch) * this.dist,
      p.z + Math.cos(this.yaw) * Math.cos(this.pitch) * this.dist,
    );
    camera.lookAt(p);
  }
}
