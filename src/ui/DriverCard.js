import { levelInfo } from '../utils/storage.js?v=20261220042641';

// Fahrerkarte: ein Bild (1200×675) mit Name, Nummer, Level, Statistik und dem eigenen Auto aus dem Showroom.
// Zum Speichern oder Teilen (Handy: Teilen-Menü, Computer: Download).
export async function makeDriverCard(game) {
  const W = 1200, H = 675;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const save = game.save, p = save.profile, s = save.stats;
  const info = game.playerCarInfo();
  const col = info.colors || info.livery || { primary: '#FF2E88', secondary: '#0A0E1A' };
  const F = '"Barlow Condensed", "Arial Narrow", sans-serif';
  try { await document.fonts?.load(`italic 900 40px "Barlow Condensed"`); } catch { /* egal */ }

  // Hintergrund: dunkler Verlauf, Karbon-Raster, Neon-Streifen in Autofarbe
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0b1022'); bg.addColorStop(1, '#05070f');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 0.05;
  ctx.strokeStyle = '#ffffff';
  for (let x = -H; x < W; x += 14) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + H, H); ctx.stroke(); }
  ctx.globalAlpha = 1;
  const stripe = (x, w, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + w, 0); ctx.lineTo(x + w - 260, H); ctx.lineTo(x - 260, H); ctx.fill(); };
  ctx.globalAlpha = 0.85; stripe(760, 70, col.primary); stripe(850, 26, col.secondary || '#ffffff'); stripe(890, 10, '#00E5FF');
  ctx.globalAlpha = 1;

  // Das Auto aus dem Showroom (gerade frisch gezeichnet, damit das Bild nicht leer ist)
  try {
    const sr = game.showroom, ox = sr.offsetX, oy = sr.offsetY;
    sr.offsetX = 0; sr.offsetY = 0;
    sr.render(0);
    sr.offsetX = ox; sr.offsetY = oy;
    const src = game.renderer.domElement;
    const sw = src.width, sh = src.height, chh = sh * 0.62, cw = Math.min(sw, chh * 1.25);
    // weicher Rand, damit der Showroom-Hintergrund in die Karte übergeht
    const tmp = document.createElement('canvas');
    tmp.width = 600; tmp.height = 480;
    const t = tmp.getContext('2d');
    t.drawImage(src, (sw - cw) / 2, sh * 0.2, cw, chh, 0, 0, 600, 480);
    t.globalCompositeOperation = 'destination-in';
    const fade = t.createRadialGradient(300, 250, 140, 300, 250, 310);
    fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
    t.fillStyle = fade; t.fillRect(0, 0, 600, 480);
    ctx.drawImage(tmp, 570, 130);
  } catch { /* ohne Auto */ }

  // Rahmen mit abgeschrägten Ecken
  ctx.strokeStyle = '#FF2E88'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(30, 18); ctx.lineTo(W - 18, 18); ctx.lineTo(W - 18, H - 46); ctx.lineTo(W - 46, H - 18); ctx.lineTo(18, H - 18); ctx.lineTo(18, 30); ctx.closePath(); ctx.stroke();

  // Kopf: Logo, Nummer, Name
  ctx.fillStyle = '#00E5FF'; ctx.font = `italic 900 30px ${F}`; ctx.fillText('APEX RUSH · FAHRERKARTE', 56, 74);
  ctx.font = `italic 900 190px ${F}`;
  ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillText(String(p.number), 50, 250);
  // Helm
  const hx = 120, hy = 170;
  ctx.fillStyle = p.helmet; ctx.beginPath(); ctx.arc(hx, hy, 54, Math.PI, 0); ctx.lineTo(hx + 54, hy + 30); ctx.lineTo(hx - 54, hy + 30); ctx.fill();
  ctx.fillStyle = p.helmet2 || '#0A0E1A'; ctx.fillRect(hx - 54, hy - 2, 108, 18);
  ctx.fillStyle = '#ffffff'; ctx.font = `italic 900 76px ${F}`;
  ctx.fillText(String(p.name || 'Rookie').toUpperCase().slice(0, 16), 200, 200);
  const lv = levelInfo(p.xp || 0);
  ctx.font = `italic 800 30px ${F}`; ctx.fillStyle = '#FFC83D';
  ctx.fillText(`LEVEL ${lv.level}  ·  #${p.number}  ·  ${String(info.name || '').toUpperCase().slice(0, 24)}`, 202, 244);

  // Statistik-Kacheln
  const medals = Object.values(save.medals || {}).filter((m) => m >= 3).length;
  const ach = Object.keys(save.achievements || {}).length;
  const tiles = [['SIEGE', s.wins || 0], ['PODIEN', s.podiums || 0], ['RENNEN', s.races || 0], ['POKALE', save.trophies || 0], ['GOLD', medals], ['ERFOLGE', ach]];
  tiles.forEach(([n, v], i) => {
    const x = 56 + (i % 3) * 170, y = 300 + Math.floor(i / 3) * 140;
    ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(x, y, 156, 120);
    ctx.fillStyle = i === 0 ? '#FF2E88' : '#00E5FF'; ctx.fillRect(x, y, 5, 120);
    ctx.fillStyle = '#ffffff'; ctx.font = `italic 900 64px ${F}`; ctx.fillText(String(v), x + 20, y + 74);
    ctx.fillStyle = '#8a93b0'; ctx.font = `700 22px ${F}`; ctx.fillText(n, x + 22, y + 104);
  });
  ctx.fillStyle = '#8a93b0'; ctx.font = `600 22px ${F}`;
  ctx.fillText(`${Math.round(s.km || 0).toLocaleString('de-DE')} km gefahren · ${(s.overtakes || 0)} Überholmanöver`, 56, 612);
  return cv;
}

// Karte zeigen: Vorschau mit Teilen-/Download-Knopf. Langes Drücken aufs Bild speichert es auf Handy/iPad.
export async function shareDriverCard(game) {
  const cv = await makeDriverCard(game);
  const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const file = new File([blob], 'apex-rush-fahrerkarte.png', { type: 'image/png' });
  document.querySelector('#dcard')?.remove();
  const box = document.createElement('div');
  box.id = 'dcard';
  box.className = 'screen overlay';
  box.innerHTML = `
    <div class="dc-wrap">
      <img src="${url}" alt="Fahrerkarte">
      <div class="dc-hint">Tipp: Lange aufs Bild drücken zum Speichern</div>
      <div class="dc-btns">
        <button class="btn" data-dcsave>Speichern / Teilen</button>
        <button class="btn ghost" data-dcclose>Schließen</button>
      </div>
    </div>`;
  document.body.appendChild(box);
  const close = () => { box.remove(); URL.revokeObjectURL(url); };
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) { if (e.target === box) close(); return; }
    game.audio.click();
    if ('dcclose' in b.dataset) return close();
    try {
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Meine Apex Rush Fahrerkarte' }); return; }
    } catch { /* abgebrochen -> Download */ }
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  });
  return true;
}
