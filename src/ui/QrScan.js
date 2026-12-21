// QR-Codes für die Freundesliste: eigenen Freundes-Code als QR zeigen und den QR eines Freundes scannen.
// Erstellen: qrcode-generator. Lesen: eingebauter BarcodeDetector (Chrome/Android), sonst jsQR (lädt erst beim Scannen).
import qrcode from '../vendor/qrcode.js?v=20261221091416';
import { normFriendCode } from '../online/FriendList.js?v=20261221091416';

export const FRIEND_URL = 'https://hyrovd.github.io/gp-neon/';

// Link im QR: mit dem Handy-Kamera-App gescannt öffnet er das Spiel und fragt "Freund hinzufügen?"
export function friendQrSvg(code) {
  const qr = qrcode(0, 'M');
  qr.addData(`${FRIEND_URL}?f=${code}`);
  qr.make();
  const n = qr.getModuleCount(), m = 2;
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
  return `<svg class="fl-qr-svg" viewBox="0 0 ${n + 2 * m} ${n + 2 * m}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#05070f"/></svg>`;
}

// Freundes-Code aus dem gescannten Text holen (Link mit ?f=… oder nur der Code)
export function codeFromQr(text) {
  const t = String(text || '').trim();
  const m = t.match(/[?&#]f=([A-Za-z0-9-]{6,7})/);
  const c = normFriendCode(m ? m[1] : /^[A-Za-z0-9]{3}-?[A-Za-z0-9]{3}$/.test(t) ? t : '');
  return c.length === 6 ? c : null;
}

let jsqrP = null;
const loadJsQR = () => (jsqrP ||= import('../vendor/jsqr.js?v=20261221091416').then((m) => m.default));

async function detector() {
  try {
    if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) return new BarcodeDetector({ formats: ['qr_code'] });
  } catch {}
  return null;
}

// Bild (Video-Bild oder Foto) nach QR-Text durchsuchen
async function readQr(src, w, h, canvas, det) {
  if (det) {
    try { const r = await det.detect(src); if (r[0]?.rawValue) return r[0].rawValue; } catch {}
  }
  const jsQR = await loadJsQR();
  const s = Math.min(1, 640 / Math.max(w, h));
  canvas.width = Math.max(1, Math.round(w * s)); canvas.height = Math.max(1, Math.round(h * s));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' })?.data || null;
}

// Scanner-Fenster öffnen. onCode(code) wird mit einem gültigen Freundes-Code aufgerufen.
export function openQrScanner(onCode) {
  const el = document.createElement('div');
  el.id = 'qr-scan';
  el.innerHTML = `<div class="qs-box panel">
      <div class="qs-head"><b>QR-Code scannen</b><button class="icon-btn" data-qs="close" aria-label="Schließen">×</button></div>
      <div class="qs-view"><video playsinline muted></video><i class="qs-frame"></i><p class="qs-msg">Kamera startet …</p></div>
      <p class="qs-hint">Halte den Freundes-QR-Code von deinem Freund in den Rahmen.</p>
      <label class="btn small ghost qs-photo">Foto auswählen<input type="file" accept="image/*" capture="environment" hidden></label>
    </div>`;
  document.body.appendChild(el);
  const video = el.querySelector('video'), msg = el.querySelector('.qs-msg'), canvas = document.createElement('canvas');
  let stream = null, alive = true, det = null;
  const close = () => {
    alive = false;
    stream?.getTracks().forEach((t) => t.stop());
    el.remove();
    removeEventListener('keydown', onKey, true);
  };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  addEventListener('keydown', onKey, true);
  const found = (text) => {
    const code = codeFromQr(text);
    if (!code) { msg.textContent = 'Das ist kein Apex-Rush-Freundes-Code.'; msg.hidden = false; return false; }
    close();
    onCode(code);
    return true;
  };
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-qs=close]')) close(); });
  el.querySelector('input[type=file]').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    msg.hidden = false; msg.textContent = 'Lese Foto …';
    try {
      const bmp = await createImageBitmap(f);
      const t = await readQr(bmp, bmp.width, bmp.height, canvas, det);
      if (!t) msg.textContent = 'Kein QR-Code auf dem Foto gefunden.';
      else found(t);
    } catch { msg.textContent = 'Foto konnte nicht gelesen werden.'; }
  });

  (async () => {
    det = await detector();
    if (!det) loadJsQR();   // schon mal laden
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
    } catch {
      msg.textContent = 'Kamera geht hier nicht (keine Erlaubnis?). Mach ein Foto vom QR-Code und wähl es unten aus.';
      el.classList.add('no-cam');
      return;
    }
    if (!alive) { stream.getTracks().forEach((t) => t.stop()); return; }
    video.srcObject = stream;
    await video.play().catch(() => {});
    msg.hidden = true;
    let last = '';
    const tick = async () => {
      if (!alive) return;
      if (video.videoWidth) {
        const t = await readQr(video, video.videoWidth, video.videoHeight, canvas, det).catch(() => null);
        if (t && t !== last) { last = t; if (found(t)) return; }
      }
      setTimeout(tick, 180);
    };
    tick();
  })();
  return close;
}
