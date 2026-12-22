// Handy: kein Hineinzoomen durch schnelles Doppeltippen oder mit zwei Fingern (Safari hält sich nicht immer an CSS)
const stop = (e) => { if (e.cancelable) e.preventDefault(); };
for (const ev of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(ev, stop, { passive: false });
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) stop(e); }, { passive: false });

let last = 0, lx = 0, ly = 0, sx = 0, sy = 0;
document.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; sx = t.clientX; sy = t.clientY; }, { passive: true });
document.addEventListener('touchend', (e) => {
  const t = e.changedTouches[0], now = performance.now();
  const moved = Math.hypot(t.clientX - sx, t.clientY - sy) > 12;
  const dbl = !moved && now - last < 350 && Math.hypot(t.clientX - lx, t.clientY - ly) < 50;
  last = moved ? 0 : now; lx = t.clientX; ly = t.clientY;
  if (!dbl || !e.cancelable || e.target.closest?.('input, textarea, select, label')) return;
  // zweiter schneller Tipp: Zoom verhindern, aber der Knopf wird trotzdem gedrückt
  e.preventDefault();
  if (e.target.closest?.('.t-btn')) return;   // Fahr-Knöpfe hören schon auf den Finger
  e.target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: t.clientX, clientY: t.clientY }));
}, { passive: false });
