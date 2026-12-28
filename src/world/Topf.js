import * as THREE from 'three';
import { fotoAn, TOEPFE } from '../utils/foto.js?v=20261228145448';

// Sammelt viele gefärbte Einzelteile und macht daraus ein einziges Mesh (ein Zeichen-Aufruf)
const M = new THREE.Matrix4(), W = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), C = new THREE.Color(), V = new THREE.Vector3(), N3 = new THREE.Matrix3();
export class Topf {
  constructor() { this.p = []; this.n = []; this.c = []; this.w = new THREE.Matrix4(); }
  // Ort für alle folgenden Teile
  ort(x = 0, y = 0, z = 0, ry = 0) { this.w.makeRotationY(ry).setPosition(x, y, z); return this; }
  // alle folgenden Teile mit diesem Foto aus dem F1-Topf belegen (null = ohne); wirkt nur mit einem Material aus F1Foto.teile()
  mit(foto = null) { if (!fotoAn('f1')) return this; this.f ||= new Array(this.p.length / 3).fill(-1); this.fn = foto ? TOEPFE.f1.indexOf(foto) : -1; return this; }
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S).premultiply(this.w); this.#rein(geo, M, color); return this;
  }
  // fertige Teile mit eigenen Farben (z. B. Menschen)
  fertig(list, x = 0, y = 0, z = 0, ry = 0, gr = 1) { M.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), V.set(gr, gr, gr)).premultiply(this.w); W.copy(M); for (const g of [].concat(list)) this.#rein(g, W, null, true); return this; }
  #rein(geo, m, color, bleibt = false) {
    const a = geo.attributes.position, b = geo.attributes.normal, f = color ? null : geo.attributes.color, ix = geo.index?.array, n = ix ? ix.length : a.count; N3.getNormalMatrix(m); if (color) C.set(color);
    for (let k = 0; k < n; k++) { const i = ix ? ix[k] : k; V.fromBufferAttribute(a, i).applyMatrix4(m); this.p.push(V.x, V.y, V.z); V.fromBufferAttribute(b, i).applyMatrix3(N3).normalize(); this.n.push(V.x, V.y, V.z); if (f) this.c.push(f.getX(i), f.getY(i), f.getZ(i)); else this.c.push(C.r, C.g, C.b); if (this.f) this.f.push(this.fn); }
    if (!bleibt) geo.dispose();
  }
  get leer() { return !this.p.length; }
  mesh(mat, schatten = false) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); if (this.f || mat.userData.foto === 'teile') g.setAttribute('aFo', new THREE.BufferAttribute(this.f ? new Float32Array(this.f) : new Float32Array(this.p.length / 3).fill(-1), 1)); this.p = this.n = this.c = this.f = null;
    const o = new THREE.Mesh(g, mat); o.castShadow = schatten; o.receiveShadow = true; return o;
  }
}
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (a, b, h, n = 10, offen = false) => new THREE.CylinderGeometry(a, b, h, n, 1, offen);
export const ring = (r, t, n = 16, bogen = Math.PI * 2) => new THREE.TorusGeometry(r, t, 5, n, bogen);
export const kugel = (r, a = 10, b = 8) => new THREE.SphereGeometry(r, a, b);
