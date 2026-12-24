import * as THREE from 'three';
import { esc } from '../ui/Menu.js?v=20261224120627';

// Filmszenen im F1-Rennen: Startaufstellung vor der Ampel und Zeitlupe beim Zieleinlauf.
const V = new THREE.Vector3(), L = new THREE.Vector3();
const ease = (u) => u * u * (3 - 2 * u);

export class GridFilm {
  constructor(game) {
    this.g = game; this.t = 0; this.i = 0; this.done = false;
    const order = game.race.order, me = game.player; this.slot = Math.max(0, order.indexOf(me));
    const el = this.el = document.createElement('div'); el.id = 'gridfilm';
    el.innerHTML = `<div class="gf-list"><h3>STARTAUFSTELLUNG</h3>${order.slice(0, 11).map((c, i) => `<div class="${c === me ? 'me' : ''}" style="--c:${/^#[0-9a-f]{3,8}$/i.test(c.color) ? c.color : '#888'};--d:${i * 0.07}s"><b>${i + 1}</b><i></i><span>${c === me ? 'DU' : esc(c.team.name)}</span></div>`).join('')}</div>
      <div class="gf-me"><small>Startplatz</small><b>P${this.slot + 1}</b></div><div class="fo-hint">Tippen zum Überspringen</div>`;
    document.body.appendChild(el); document.body.classList.add('flyover-mode');
    this.skip = (e) => { if (e.type === 'keydown' && e.code === 'Escape') return; e.stopPropagation(); e.preventDefault?.(); this.end(); };
    this.armed = setTimeout(() => { if (this.done) return; addEventListener('keydown', this.skip, true); el.addEventListener('pointerdown', this.skip); }, 350);
    game.audio.cheer?.();
  }

  update(dt) {
    const g = this.g, cam = g.camera, tr = g.track, n = g.race.order.length; this.t += dt; let t = this.t, fov = 45;
    const ph = g.player.physics, f = ph.forward, sx = f.z, sz = -f.x, p = ph.position;
    if (t < 3) {   // flach an der ganzen Startaufstellung entlang
      const u = ease(t / 3), s = tr.length - 14 - (n - 1) * 8 - 6 + u * ((n - 1) * 8 + 16), a = tr.pointAt(s), b = tr.pointAt(s + 9);
      cam.position.copy(a.pos).addScaledVector(a.side, -tr.halfWidth + 0.3).setY(a.pos.y + 0.75 + u * 0.5); L.copy(b.pos).addScaledVector(b.side, 1.2).setY(b.pos.y + 0.55); fov = 50;
    } else if (t < 5) {   // Fahrer ganz nah
      const u = (t - 3) / 2; cam.position.set(p.x + f.x * (2.7 - u * 0.5) + sx * (1.5 - u * 0.7), p.y + 0.95 + u * 0.12, p.z + f.z * (2.7 - u * 0.5) + sz * (1.5 - u * 0.7)); L.set(p.x + f.x * 0.1, p.y + 0.72, p.z + f.z * 0.1); fov = 38; this.el.classList.add('close');
    } else {   // über das Auto hinweg hinter das Heck
      const u = ease(Math.min(1, (t - 5) / 1.5)); const a = 0.5 + u * (Math.PI - 0.5), r = 6 + u * 1.4, h = 1.6 + Math.sin(u * Math.PI) * 2.6 + u * 0.5; cam.position.set(p.x + f.x * Math.cos(a) * r + sx * Math.sin(a) * r, p.y + h, p.z + f.z * Math.cos(a) * r + sz * Math.sin(a) * r); L.set(p.x + f.x * u * 5, p.y + 0.8, p.z + f.z * u * 5); fov = 45 + u * 17;
    }
    cam.lookAt(L); if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    for (const c of g.cars) { c.lod(cam.position); c.syncVisual(0); }
    g.decor.update(dt, p, 0.6, cam.position); g.scenery?.update(dt, cam); g.life?.update(dt, 0.6, cam.position); g.env.follow(p, cam, dt); g.audio.update(g.player, 30, true, g.cars);
    if (t > 6.5) this.end();
  }

  end(silent = false) {
    if (this.done) return; this.done = true; clearTimeout(this.armed); removeEventListener('keydown', this.skip, true); this.el.remove(); document.body.classList.remove('flyover-mode'); if (this.g.gridFilm === this) this.g.gridFilm = null;
    if (!silent) { this.g.chase.first = true; this.g.chase.update(1, this.g.player); }
  }
}

// Zieleinlauf in Zeitlupe von der Ziellinie aus, mit Konfetti
export class FinishFilm {
  constructor(game, pos) {
    this.g = game; this.t = 0; const a = game.track.pointAt(16), sd = (game.player.proj?.offset || 0) > 0 ? -1 : 1; this.pos = a.pos.clone().addScaledVector(a.side, sd * (game.track.halfWidth + 1.4)).setY(a.pos.y + 1.05); this.win = pos <= 3; this.cT = 0;
    // knapper Zieleinlauf?
    const p = game.player.proj.s, near = game.cars.filter((c) => c !== game.player && Math.abs(((c.proj.s - p + game.track.length * 1.5) % game.track.length) - game.track.length / 2) < 6); this.photo = near.length > 0 && game.race.finish.size <= 6;
    this.tag = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'finishtag', innerHTML: `<b>${this.photo ? 'FOTOFINISH!' : pos === 1 ? 'SIEG!' : 'P' + pos}</b><small>${this.photo ? 'Das war hauchdünn' : 'Ziel erreicht'}</small>` }));
    document.body.classList.add('finish-film');
  }
  // Tempo der Zeit in diesem Moment
  get k() { return this.t < 1.7 ? 0.24 : 0.24 + Math.min(1, (this.t - 1.7) / 0.5) * 0.76; }
  update(dt) {
    const g = this.g, cam = g.camera, p = g.player.physics.position; this.t += dt;
    if (this.win && (this.cT -= dt) <= 0) { this.cT = 0.05; const a = g.track.pointAt(Math.random() * 26), c = ['#ff2e88', '#ffd21f', '#00c2e8', '#ffffff'][(Math.random() * 4) | 0]; g.sparks.emit(V.copy(a.pos).addScaledVector(a.side, (Math.random() - 0.5) * 24).setY(a.pos.y + 8), L.set(0, 1, 0), 7, 0.25, c); }
    cam.position.copy(this.pos); cam.lookAt(p.x, p.y + 0.6, p.z); const d = this.pos.distanceTo(p), fov = Math.max(14, Math.min(62, 2 * Math.atan(4.6 / Math.max(2, d)) * 57.3)); cam.fov += (fov - cam.fov) * Math.min(1, dt * 9); cam.updateProjectionMatrix();
    if (this.t > 2.4) { this.end(); return false; } return true;
  }
  end() { this.tag?.remove(); document.body.classList.remove('finish-film'); this.g.chase.first = true; if (this.g.finishFilm === this) this.g.finishFilm = null; }
}
