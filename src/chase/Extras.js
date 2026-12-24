import * as THREE from 'three';
import { N, roadLine, PITCH, ROAD } from './City.js?v=20261224155121';

// Extras für die Verfolgungsjagd: Neon-Chips zum Sammeln, Blitzer, Nagelbänder.

const CHIPS = 30;
const node = (i, j) => new THREE.Vector3(roadLine(i), 0, roadLine(j));

// zufälliger Punkt mitten auf einer Straße (zwischen zwei Kreuzungen)
function roadPoint(r = Math.random, net = null) {
  if (net) { const q = net.randomSpot(12, r), a = net.at(q.e, q.s, (r() - 0.5) * (q.e.w - 4)); return { pos: new THREE.Vector3(a.x, 0, a.z), q }; }
  const along = Math.floor(r() * (N + 1)), seg = Math.floor(r() * N);
  const s = roadLine(seg) + ROAD / 2 + 8 + r() * (PITCH - ROAD - 16);
  const lat = (r() - 0.5) * (ROAD - 5);
  return r() < 0.5 ? { pos: new THREE.Vector3(roadLine(along) + lat, 0, s), axis: 0 } : { pos: new THREE.Vector3(s, 0, roadLine(along) + lat), axis: 1 };
}

export class PursuitExtras {
  constructor(p) {
    this.p = p;
    this.group = new THREE.Group();
    this.#chips();
    this.#cameras();
    this.spikes = [];
    this.spikeGeo = new THREE.BoxGeometry(1, 0.08, 0.7);
    this.spikeMat = new THREE.MeshStandardMaterial({ map: this.#spikeTex(), roughness: 0.6, metalness: 0.5 });
    this.flash = document.createElement('div');
    this.flash.className = 'pu-flash';
    p.el?.appendChild(this.flash);
  }

  // ------------------------------------------------------------ Neon-Chips
  #chips() {
    const pts = [];
    // ein Teil in den Gassen (belohnt das Erkunden), Rest auf Straßen und Plätzen
    for (const a of (this.p.city.alleys || []).slice(0, 10)) pts.push(new THREE.Vector3(a.x + (a.axis === 'x' ? (Math.random() - 0.5) * 40 : 0), 0, a.z + (a.axis === 'z' ? (Math.random() - 0.5) * 40 : 0)));
    for (const [x, z] of this.p.city.plazas || []) pts.push(new THREE.Vector3(x + 14, 0, z));
    while (pts.length < CHIPS) { const v = roadPoint(Math.random, this.p.city.net).pos; if (this.p.city.isFree(v.x, v.z, 1.4)) pts.push(v); }
    this.chipPos = pts.slice(0, CHIPS);
    this.chipTaken = this.chipPos.map(() => false);
    const geo = new THREE.OctahedronGeometry(0.75, 0);
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.6, 2.2), toneMapped: false });
    this.chipMesh = new THREE.InstancedMesh(geo, mat, CHIPS);
    this.chipMesh.frustumCulled = false;
    // leuchtender Ring am Boden
    const ring = new THREE.InstancedMesh(new THREE.RingGeometry(1.1, 1.4, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.4, 1.8), toneMapped: false, transparent: true, opacity: 0.8, depthWrite: false }), CHIPS);
    ring.frustumCulled = false;
    const m = new THREE.Matrix4();
    this.chipPos.forEach((p, i) => { m.makeTranslation(p.x, 0.08, p.z); ring.setMatrixAt(i, m); });
    this.chipRing = ring;
    this.group.add(this.chipMesh, ring);
    this.taken = 0;
  }

  // ------------------------------------------------------------ Blitzer
  #cameras() {
    this.cams = [];
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 6).translate(0, 1.6, 0), new THREE.MeshStandardMaterial({ color: '#3a3d45', metalness: 0.6, roughness: 0.4 }), 6);
    const box = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.6, 0.5), new THREE.MeshStandardMaterial({ color: '#e0a21b', roughness: 0.5 }), 6);
    const lens = new THREE.InstancedMesh(new THREE.BoxGeometry(0.52, 0.18, 0.52), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 0.3, 0.2), toneMapped: false }), 6);
    const m = new THREE.Matrix4();
    for (let k = 0; k < 6; k++) {
      const { pos, axis, q } = roadPoint(Math.random, this.p.city.net);
      // an den Straßenrand stellen
      const edge = (ROAD / 2 + 0.8) * (Math.random() < 0.5 ? 1 : -1);
      const cp = q ? (() => { const a = this.p.city.net.at(q.e, q.s, Math.sign(edge) * (q.e.w / 2 + 0.5)); return new THREE.Vector3(a.x, 0, a.z); })() : axis === 0 ? new THREE.Vector3(Math.round((pos.x - roadLine(0)) / PITCH) * PITCH + roadLine(0) + edge, 0, pos.z) : new THREE.Vector3(pos.x, 0, Math.round((pos.z - roadLine(0)) / PITCH) * PITCH + roadLine(0) + edge);
      this.cams.push({ pos: cp, axis, at: -99, net: !!q });
      m.makeTranslation(cp.x, 0, cp.z); pole.setMatrixAt(k, m);
      m.makeTranslation(cp.x, 3.4, cp.z); box.setMatrixAt(k, m);
      m.makeTranslation(cp.x, 3.55, cp.z); lens.setMatrixAt(k, m);
    }
    this.group.add(pole, box, lens);
  }

  #spikeTex() {
    const c = document.createElement('canvas'); c.width = 128; c.height = 16;
    const x = c.getContext('2d');
    for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#111' : '#f5c400'; x.fillRect(i * 8, 0, 8, 16); }
    x.fillStyle = '#bbb'; for (let i = 0; i < 32; i++) x.fillRect(i * 4 + 1, 5, 2, 6);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  // Nagelband quer über die Straße, ein Stück vor dem Spieler
  layStrip() {
    const ph = this.p.player.physics, net = this.p.city.net;
    if (net) {
      const a = net.nearest(ph.position.x, ph.position.z), p0 = net.at(a.e, a.s), dir = p0.dx * ph.forward.x + p0.dz * ph.forward.z > 0 ? 1 : -1, s = a.s + dir * (70 + Math.min(60, ph.speed));
      if (s < 4 || s > a.e.len - 4) return;
      const p = net.at(a.e, s), mesh = new THREE.Mesh(this.spikeGeo, this.spikeMat);
      mesh.scale.set(a.e.w - 1.5, 1, 1); mesh.position.set(p.x, 0.05, p.z); mesh.rotation.y = p.yaw; mesh.receiveShadow = true;
      this.group.add(mesh);
      this.spikes.push({ mesh, pos: new THREE.Vector3(p.x, 0, p.z), dx: p.dx, dz: p.dz, w: a.e.w, until: this.p.time + 30 });
      return;
    }
    const alongX = Math.abs(ph.forward.x) > Math.abs(ph.forward.z);
    const ahead = ph.position.clone().addScaledVector(ph.forward, 70 + Math.min(80, ph.speed * 1.2));
    // auf die Straßenmitte schieben
    const snap = (v) => Math.round((v - roadLine(0)) / PITCH) * PITCH + roadLine(0);
    if (alongX) ahead.z = snap(ahead.z); else ahead.x = snap(ahead.x);
    const mesh = new THREE.Mesh(this.spikeGeo, this.spikeMat);
    mesh.scale.set(ROAD - 2, 1, 1);
    mesh.position.set(ahead.x, 0.05, ahead.z);
    if (!alongX) mesh.rotation.y = 0; else mesh.rotation.y = Math.PI / 2;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.spikes.push({ mesh, pos: ahead, alongX, until: this.p.time + 30 });
  }

  clearStrips() {
    for (const s of this.spikes) { this.group.remove(s.mesh); }
    this.spikes = [];
  }

  flashScreen() {
    this.flash.classList.remove('on'); void this.flash.offsetWidth; this.flash.classList.add('on');
  }

  update(dt) {
    const P = this.p, pl = P.player.physics, pp = pl.position, t = P.time;
    // Chips drehen sich und schweben; einsammeln im Vorbeifahren
    const m = this.mtx ||= new THREE.Matrix4(), q = this.qq ||= new THREE.Quaternion(), s = this.ss ||= new THREE.Vector3(), up = this.up ||= new THREE.Vector3(0, 1, 0), v = this.vv ||= new THREE.Vector3();
    for (let i = 0; i < this.chipPos.length; i++) {
      const c = this.chipPos[i];
      if (this.chipTaken[i]) { m.makeScale(0, 0, 0); this.chipMesh.setMatrixAt(i, m); this.chipRing.setMatrixAt(i, m); continue; }
      q.setFromAxisAngle(up, t * 2 + i);
      m.compose(v.set(c.x, 1.3 + Math.sin(t * 2.5 + i) * 0.25, c.z), q, s.set(1, 1.4, 1));
      this.chipMesh.setMatrixAt(i, m);
      if (pp.y < 5 && Math.abs(c.x - pp.x) < 3.2 && Math.abs(c.z - pp.z) < 3.2) {
        this.chipTaken[i] = true;
        this.taken++;
        P.earnChip(this.taken, this.chipPos.length);
      }
    }
    this.chipMesh.instanceMatrix.needsUpdate = true;
    this.chipRing.instanceMatrix.needsUpdate = true;
    // Blitzer: über 120 km/h vorbei -> Blitz (+ gesucht, falls noch nicht)
    if (P.driving) for (const c of this.cams) {
      const d = c.axis === 0 ? Math.abs(pp.z - c.pos.z) : Math.abs(pp.x - c.pos.x);
      const lat = c.axis === 0 ? Math.abs(pp.x - c.pos.x) : Math.abs(pp.z - c.pos.z);
      if ((c.net ? Math.hypot(pp.x - c.pos.x, pp.z - c.pos.z) < 12 : d < 4 && lat < ROAD) && pl.kmh > 120 && t - c.at > 6) {
        c.at = t;
        this.flashScreen();
        P.speedCamera(Math.round(pl.kmh));
      }
    }
    // Nagelbänder
    for (const sp of this.spikes) {
      const d = sp.alongX ? Math.abs(pp.x - sp.pos.x) : Math.abs(pp.z - sp.pos.z);
      const lat = sp.alongX ? Math.abs(pp.z - sp.pos.z) : Math.abs(pp.x - sp.pos.x);
      const hit = sp.w ? Math.abs((pp.x - sp.pos.x) * sp.dx + (pp.z - sp.pos.z) * sp.dz) < 1.6 && Math.abs((pp.x - sp.pos.x) * sp.dz - (pp.z - sp.pos.z) * sp.dx) < sp.w / 2 : d < 1.2 && lat < ROAD / 2;
      if (hit && !sp.hit && P.driving) { sp.hit = true; P.popTyres(); }
      if (t > sp.until) { this.group.remove(sp.mesh); sp.done = true; }
    }
    this.spikes = this.spikes.filter((x) => !x.done);
  }

  // für die Minikarte
  draw(x, H, k) {
    x.fillStyle = '#27e7ff';
    this.chipPos.forEach((c, i) => { if (!this.chipTaken[i]) { x.fillRect((c.x + H) * k - 1.5, (c.z + H) * k - 1.5, 3, 3); } });
    x.fillStyle = '#ffb02e';
    for (const c of this.cams) { x.beginPath(); x.arc((c.pos.x + H) * k, (c.pos.z + H) * k, 2.5, 0, Math.PI * 2); x.fill(); }
  }
}
export { node };
