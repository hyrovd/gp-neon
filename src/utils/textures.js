import * as THREE from 'three';

// Alle Texturen werden zur Laufzeit gemalt – keine Bilddateien nötig.

function canvasTexture(w, h, draw, { repeat = true, anisotropy = 8 } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function noise(ctx, w, h, count, size, colors) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[(Math.random() * colors.length) | 0];
    ctx.fillRect(Math.random() * w, Math.random() * h, size * Math.random() + 1, size * Math.random() + 1);
  }
}

// Asphalt: u = quer zur Fahrbahn (0..1), v = entlang der Strecke. Weiße Randlinien inklusive.
export function asphaltTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#2a2c31';
    ctx.fillRect(0, 0, w, h);
    noise(ctx, w, h, 22000, 2, ['#232529', '#303238', '#36383e', '#26282c', '#3b3d43']);
    // Ideallinien-Gummi (dunklere Spur in der Mitte)
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0.25, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, 'rgba(10,10,12,0.25)');
    g.addColorStop(0.75, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#eef0f4';
    ctx.fillRect(w * 0.015, 0, w * 0.018, h);
    ctx.fillRect(w * 0.967, 0, w * 0.018, h);
  });
}

// Gemähter Rasen mit Streifen
export function grassTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#3f7d2c' : '#4a8c33';
      ctx.fillRect(0, (i * h) / 8, w, h / 8);
    }
    noise(ctx, w, h, 30000, 2, ['#3a7428', '#55993a', '#447f2f', '#2f6622']);
  });
}

// Rot-weiße Curbs (v = entlang der Strecke)
export function curbTexture() {
  return canvasTexture(64, 128, (ctx, w, h) => {
    ctx.fillStyle = '#e3122b';
    ctx.fillRect(0, 0, w, h / 2);
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect(0, h / 2, w, h / 2);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, 0, w * 0.25, h);
  });
}

// Leitplanke / Bande mit Neon-Streifen
export function barrierTexture() {
  return canvasTexture(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#e9ecf2';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0A0E1A';
    ctx.fillRect(0, h * 0.62, w, h * 0.38);
    ctx.fillStyle = '#FF2E88';
    ctx.fillRect(0, h * 0.55, w, h * 0.07);
    ctx.fillStyle = '#00E5FF';
    ctx.fillRect(0, h * 0.08, w, h * 0.05);
    ctx.fillStyle = '#c9ced8';
    for (let x = 0; x < w; x += 64) ctx.fillRect(x, 0, 3, h * 0.55);
  });
}

// Zielflagge (Karomuster) für die Start-/Ziellinie
export function checkerTexture(cols = 16, rows = 2) {
  return canvasTexture(cols * 16, rows * 16, (ctx) => {
    for (let x = 0; x < cols; x++)
      for (let y = 0; y < rows; y++) {
        ctx.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4';
        ctx.fillRect(x * 16, y * 16, 16, 16);
      }
  }, { repeat: false });
}

// Kiesbett
export function gravelTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#c9b48a';
    ctx.fillRect(0, 0, w, h);
    noise(ctx, w, h, 14000, 2.5, ['#b8a276', '#d8c59c', '#a8946a', '#e2d3ae', '#9c8862']);
  });
}

// Werbetafel / Banner mit Text (erfundene Marken)
export function adTexture(text, bg, fg = '#ffffff', accent = '#FF2E88') {
  const t = canvasTexture(1024, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, bg);
    g.addColorStop(1, '#0A0E1A');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, h); ctx.lineTo(70, 0); ctx.lineTo(110, 0); ctx.lineTo(40, h); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w - 40, h); ctx.lineTo(w - 110 + 70, 0); ctx.lineTo(w, 0); ctx.lineTo(w, h); ctx.fill();
    ctx.font = 'italic 900 150px "Avenir Next Condensed", "Arial Narrow", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = accent;
    ctx.shadowBlur = 24;
    ctx.fillStyle = fg;
    ctx.fillText(text, w / 2, h / 2 + 8, w - 220);
  }, { repeat: false });
  return t;
}

// Sand mit feinen Wellen (Wüste)
export function sandTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#d9b47c';
    ctx.fillRect(0, 0, w, h);
    noise(ctx, w, h, 26000, 2, ['#cfa66e', '#e2c08c', '#d4ac74', '#c99c62', '#e8c995']);
    ctx.strokeStyle = 'rgba(150,105,60,0.18)';
    ctx.lineWidth = 3;
    for (let y = 0; y < h; y += 22) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 16) ctx.lineTo(x, y + Math.sin(x * 0.05 + y) * 5);
      ctx.stroke();
    }
  });
}

// Beton-Platten (Stadt)
export function concreteTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#3a3d45';
    ctx.fillRect(0, 0, w, h);
    noise(ctx, w, h, 22000, 2, ['#34373e', '#41444c', '#383b42', '#2f3238']);
    ctx.strokeStyle = 'rgba(20,22,26,0.7)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath(); ctx.moveTo(0, (i * h) / 4); ctx.lineTo(w, (i * h) / 4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo((i * w) / 4, 0); ctx.lineTo((i * w) / 4, h); ctx.stroke();
    }
  });
}

// Schnee (Polar-Ring): fast weiß, leicht bläuliche Mulden und Glitzerpunkte
export function snowTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#eef3fa';
    ctx.fillRect(0, 0, w, h);
    noise(ctx, w, h, 22000, 3, ['#e3eaf5', '#f7faff', '#dde6f2', '#ffffff', '#e8eef8']);
    for (let i = 0; i < 90; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = 10 + Math.random() * 40;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(170,190,225,0.22)');
      g.addColorStop(1, 'rgba(170,190,225,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
}
