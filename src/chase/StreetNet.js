import { validAvatar } from '../utils/avatar.js?v=20270101230446';

// Midnight Drift gegen einen Freund: jeder rechnet sein eigenes Auto und schickt nur Ort, Tempo, Tor und Punkte.
const r2 = (v) => Math.round(v * 100) / 100, num = (v, a = -1e4, b = 1e4) => (Number.isFinite(+v) ? Math.max(a, Math.min(b, +v)) : 0), hex = (v, q) => (/^#[0-9a-f]{6}$/i.test(v) ? v : q), RATE = 1 / 12;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class StreetNet {
  constructor(game, o) {
    this.g = game; this.f = game.friends; this.host = !!o.host; this.go = o.go; this.rdy = 0; this.sendT = 0; this.d = null; this.age = 0; this.lostT = 0; this.waitT = 0; this.slip = 0; this.left = false;
    const p = this.peer(), pr = p?.presence || {}, c = pr.colors || {}, gt = Array.isArray(pr.gt) ? pr.gt : []; this.id = p?.peer; this.name = String(pr.name || 'Freund').slice(0, 16); this.av = validAvatar(pr.av);
    this.col = { primary: hex(gt[0], hex(c.primary, '#27a7ff')), accent: hex(gt[1], hex(c.accent, '#ffffff')), rim: hex(gt[2], undefined) };
    this.f.r?.presence({ st: { g: this.go, r: 0 } }).catch(() => {});
  }
  peer() { return this.f.players?.().find((p) => !p.sameTab && (!this.id || p.peer === this.id)) || null; }
  get peerReady() { return this.d?.r || 0; }

  tick(dt) {
    const R = this.R, p = this.peer(), s = p?.presence?.st; this.age += dt;
    if (s && s.g === this.go && s.n !== this.last) { this.last = s.n; this.d = s; this.age = 0; if (R.state !== 'film') { R.rs.i = Math.round(num(s.i, 0, R.way.n - 1)); R.rs.gate = Math.round(num(s.k, 0, 60)); R.rs.pts = num(s.q, 0, 1e6); if (s.f != null) R.rs.fin = num(s.f, 0, 3600); } }
    // Freund weg? (Lobby verlassen, Verbindung lange weg)
    const gone = !p || ((p.presence?.state === 'lobby' || !s || s.g !== this.go) && this.d?.r > 0 && R.rs.fin == null); this.lostT = gone || (this.peerReady >= 3 && this.age > 12 && R.rs.fin == null) ? this.lostT + dt : 0;
    if (!this.left && (this.lostT > 5 || (R.state === 'wait' && this.waitT > 75) || (R.state === 'line' && this.waitT > 45))) { this.left = true; if (R.ms.fin == null && !R.ended) R.P.banner(`${this.name} ist weg`, '', 2.5); R.friendGone(); }
    if (this.left) return;
    if (R.state === 'wait' || R.state === 'line') {
      const need = R.state === 'wait' ? 1 : 2; this.waitT += dt; if (this.rdy < need) { this.rdy = need; this.sendT = 0; }
      if (this.waitT > (this.hint || 0)) { this.hint = this.waitT + 3; if (this.waitT > 0.8) R.P.banner('', `Warte auf ${this.name} …`, 3.2); }
      if (need === 1 && this.peerReady >= 1) { this.waitT = 0; this.hint = 0; R.begin(); }
      else if (need === 2 && this.peerReady >= (this.host ? 2 : 3)) { this.rdy = 3; this.sendT = 0; R.count(); }
    }
    this.sendT -= dt; if (this.sendT <= 0) { this.sendT = RATE; this.#send(); }
    // Auto des Freundes: Ort aus Tempo weiterrechnen und weich nachziehen
    const d = this.d?.p; if (!Array.isArray(d) || !(R.state === 'go' || R.state === 'done')) return;
    const ph = R.rival.physics, yaw = num(d[2], -20, 20), v = num(d[3], -40, 130), dir = num(d[5], -20, 20), a = Math.min(0.5, this.age + 0.06), x = num(d[0]) + Math.sin(dir) * v * a, z = num(d[1]) + Math.cos(dir) * v * a, k = Math.min(1, dt * 10), far = Math.hypot(x - ph.position.x, z - ph.position.z) > 25;
    if (far) ph.position.set(x, 0, z); else { ph.position.x += (x - ph.position.x) * k; ph.position.z += (z - ph.position.z) * k; }
    ph.yaw += wrap(yaw - ph.yaw) * (far ? 1 : k); ph.speed = v; ph.velocity.set(Math.sin(dir) * v, 0, Math.cos(dir) * v); this.slip = num(d[4], -1, 1);
  }
  #send() {
    const R = this.R, ph = R.me.physics, v = Math.hypot(ph.velocity.x, ph.velocity.z), dir = v > 1 ? Math.atan2(ph.velocity.x, ph.velocity.z) : ph.yaw; this.n = (this.n || 0) + 1;
    this.f.r?.presence({ st: { g: this.go, n: this.n, r: this.rdy, p: [r2(ph.position.x), r2(ph.position.z), r2(wrap(ph.yaw)), r2(v), ph.drifting ? 0.25 * Math.sign(ph.driftAngle || 0) : 0, r2(dir)], i: R.ms.i, k: R.ms.gate, q: Math.round(R.ms.pts + R.chain), f: R.ms.fin != null ? r2(R.ms.fin) : null } }).catch(() => {});
  }
  // Zurück in die Lobby melden (außer es läuft schon das nächste Rennen)
  dispose() { const f = this.f; f.r?.presence({ st: null, ...(f.lastGo === this.go ? { state: 'lobby', ready: f.isHost } : {}) }).catch(() => {}); }
}
