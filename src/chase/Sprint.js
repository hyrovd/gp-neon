import * as THREE from 'three';

// Sprinten: Staub an den Füßen und Schnaufen, wenn die Puste knapp wird.
let bild = null;
function wolke() { if (bild) return bild; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(255,255,255,.8)'); g.addColorStop(0.5, 'rgba(255,255,255,.3)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); bild = new THREE.CanvasTexture(c); return bild; }

export class Sprint {
  constructor(P) {
    this.P = P; this.t = 0; this.atem = 0; this.i = 0; this.G = new THREE.Group(); this.G.name = 'Staub'; P.game.scene.add(this.G);
    this.q = Array.from({ length: P.game.settings.data.graphics.quality === 'low' ? 5 : 12 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: wolke(), color: '#b9ab95', transparent: true, opacity: 0, depthWrite: false })); s.visible = false; this.G.add(s); return { s, l: 1 }; });
  }
  update(dt, ph, an, puste, luft) {
    if (an && !luft && !this.P.indoor && (this.t -= dt) < 0) {
      this.t = 0.12; const o = this.q[this.i++ % this.q.length], f = this.i % 2 ? 0.14 : -0.14; o.l = 0; o.s.visible = true;
      o.s.position.set(ph.position.x - Math.sin(ph.yaw) * 0.35 + Math.cos(ph.yaw) * f, ph.position.y + 0.1, ph.position.z - Math.cos(ph.yaw) * 0.35 - Math.sin(ph.yaw) * f);
    }
    for (const o of this.q) if (o.s.visible) { o.l += dt * 1.7; if (o.l >= 1) { o.s.visible = false; continue; } o.s.position.y += dt * 0.35; o.s.scale.setScalar(0.25 + o.l * 0.85); o.s.material.opacity = 0.3 * (1 - o.l); }
    if (puste < 0.5 && (an || puste < 0.35) && (this.atem -= dt) < 0) { this.ein = !this.ein; this.atem = 0.34 + puste * 0.5; this.P.game.audio.atem?.(this.ein, 1 - puste); }
  }
  dispose() { this.G.removeFromParent(); for (const o of this.q) o.s.material.dispose(); }
}
