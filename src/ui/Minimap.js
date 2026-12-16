// Streckenkarte: Strecke wird einmal vorgezeichnet, pro Bild kommen nur die Autos dazu.
export class Minimap {
  constructor(track, canvas) {
    this.track = track;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.size = canvas.width;
    this.rotate = false;
    const xs = track.samples.map((s) => s.pos.x), zs = track.samples.map((s) => s.pos.z);
    this.minX = Math.min(...xs); this.maxX = Math.max(...xs);
    this.minZ = Math.min(...zs); this.maxZ = Math.max(...zs);
    this.cx = (this.minX + this.maxX) / 2;
    this.cz = (this.minZ + this.maxZ) / 2;
    const span = Math.max(this.maxX - this.minX, this.maxZ - this.minZ);
    this.scale = (this.size * 0.84) / span;
    this.#prerender();
  }

  // Weltkoordinaten -> Kartenpunkt (Norden oben = -Z)
  toMap(x, z) {
    return [this.size / 2 + (x - this.cx) * this.scale, this.size / 2 + (z - this.cz) * this.scale];
  }

  #path(ctx) {
    ctx.beginPath();
    this.track.samples.forEach((s, i) => {
      const [x, y] = this.toMap(s.pos.x, s.pos.z);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.closePath();
  }

  #prerender() {
    const c = document.createElement('canvas');
    c.width = c.height = this.size;
    const ctx = c.getContext('2d');
    ctx.lineJoin = 'round';
    this.#path(ctx);
    ctx.strokeStyle = 'rgba(0,229,255,0.25)';
    ctx.lineWidth = 14;
    ctx.stroke();
    this.#path(ctx);
    ctx.strokeStyle = '#e9eefb';
    ctx.lineWidth = 5;
    ctx.stroke();
    // Sektoren farbig
    const n = this.track.samples.length;
    ['#FF2E88', '#00E5FF', '#FFC83D'].forEach((col, k) => {
      ctx.beginPath();
      for (let i = Math.floor((k * n) / 3); i <= Math.floor(((k + 1) * n) / 3); i++) {
        const s = this.track.at(i);
        const [x, y] = this.toMap(s.pos.x, s.pos.z);
        i === Math.floor((k * n) / 3) ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.stroke();
    });
    // Start/Ziel
    const s0 = this.track.samples[0];
    const [sx, sy] = this.toMap(s0.pos.x, s0.pos.z);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.atan2(s0.tangent.z, s0.tangent.x));
    ctx.fillStyle = '#fff';
    ctx.fillRect(-2, -9, 4, 18);
    ctx.restore();
    this.base = c;
  }

  // cars: [{ x, z, yaw, color, player }]
  draw(cars, playerYaw = 0) {
    const ctx = this.ctx, S = this.size;
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    if (this.rotate) {
      ctx.translate(S / 2, S / 2);
      ctx.rotate(Math.PI + playerYaw);
      ctx.translate(-S / 2, -S / 2);
    }
    ctx.drawImage(this.base, 0, 0);
    for (const c of [...cars].sort((a, b) => a.player - b.player)) {
      const [x, y] = this.toMap(c.x, c.z);
      if (c.player) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-c.yaw + Math.PI);
        ctx.shadowColor = '#FFC83D';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#FFC83D';
        ctx.beginPath();
        ctx.moveTo(0, -8); ctx.lineTo(6, 6); ctx.lineTo(0, 3); ctx.lineTo(-6, 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = c.color;
        ctx.strokeStyle = '#0A0E1A';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}
