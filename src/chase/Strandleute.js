import * as THREE from 'three';
import { buildFigure, stillFigure } from './Figure.js?v=20261230163028';

// Sommerlich angezogene Menschen für den Strand
export const SOMMER = ['Female_Adult_17', 'Male_Adult_01', 'Female_Adult_08', 'Male_Adult_16', 'Female_Adult_13', 'Male_Adult_08', 'Female_Adult_01'];
// Echte Menschen, die auf den Decken sitzen: feste Haltung, je Mensch ein Zeichen-Aufruf, nur die nächsten sind da
export class Strandleute {
  constructor(liste, group) { this.liste = liste.map((p) => ({ p, d: 0 })); this.group = group; this.t = 0; this.arten = null; this.i = 0; }
  tick(dt, pp) {
    if ((this.t -= dt) > 0) return; this.t = 0.5; const nah = pp.z > 400;
    if (!nah) { for (const m of this.arten || []) m.visible = false; return; }
    if (!this.arten || this.i < 6) {   // eine Figur je Durchgang bauen, damit nichts hängt
      const f = buildFigure({ nr: this.i, kind: 'guest', mensch: SOMMER[this.i] }); if (!f.mensch) { this.t = 2; return; }
      f.animate(0, 0, this.i % 2 ? 'knie' : 'decke'); f.root.updateMatrixWorld(true); const s = stillFigure(f), m = new THREE.InstancedMesh(s.geometry, s.material, 8); m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.name = 'Strandleute'; this.group.add(m); (this.arten ||= []).push(m); this.i++; this.t = 0.12;
    }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0), n = this.arten.map(() => 0);
    for (const o of this.liste) o.d = Math.hypot(o.p[0] - pp.x, o.p[1] - pp.z);
    for (const o of this.liste.filter((q) => q.d < 110).sort((a, b) => a.d - b.d)) { const k = o.p[3] % 6, m = this.arten[k]; if (!m || n[k] >= 8) continue; m.setMatrixAt(n[k]++, M.compose(P.set(o.p[0], 0.02, o.p[1]), Q.setFromAxisAngle(Y, o.p[2]), S)); }
    this.arten.forEach((m, k) => { m.count = n[k]; m.visible = n[k] > 0; m.instanceMatrix.needsUpdate = true; });
  }
}
