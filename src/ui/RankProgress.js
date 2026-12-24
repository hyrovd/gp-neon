// Nach jedem Ranked-Rennen: Rang-Abzeichen mit Fortschritts-Ring drumherum (wie in Fortnite).
// Der Ring füllt sich mit den gewonnenen RP – ist er voll, kommt das nächste Abzeichen und der Ring fängt neu an.
// Bei Verlust läuft er rückwärts.
import { rankOf } from '../race/Ranked.js?v=20261224132232';
import { rankBadge } from './RankedView.js?v=20261224132232';

const PER = 100;
const absRp = (r) => r.step * PER + r.into;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export function showRankProgress(game, rr) {
  document.querySelector('#rankprog')?.remove();
  const from = absRp(rr.before), to = absRp(rr.after);
  const el = document.createElement('div');
  el.id = 'rankprog';
  el.innerHTML = `<div class="rp-card">
      <small class="rp-top">Ranked</small>
      <div class="rp-emblem">
        <svg class="rp-ring" viewBox="0 0 120 120">
          <circle cx="60" cy="60" r="54" class="rp-track"/>
          <circle cx="60" cy="60" r="54" class="rp-fill" pathLength="100"/>
          <circle cx="60" cy="60" r="54" class="rp-ticks" pathLength="100"/>
        </svg>
        <div class="rp-badge"></div>
        <b class="rp-delta ${rr.d >= 0 ? 'plus' : 'minus'}">${rr.d >= 0 ? '+' : ''}0 RP</b>
      </div>
      <b class="rp-name"></b>
      <span class="rp-pts"></span>
      <span class="rp-next"></span>
      <button class="btn rp-go">Weiter <span class="key">Enter</span></button>
    </div>`;
  document.body.appendChild(el);
  const q = (s) => el.querySelector(s);
  const fill = q('.rp-fill'), badge = q('.rp-badge'), delta = q('.rp-delta');
  let shownStep = -1;

  const draw = (v, d) => {
    const r = rankOf(v);
    if (r.step !== shownStep) {
      const first = shownStep < 0;
      const up = r.step > shownStep;
      shownStep = r.step;
      el.style.setProperty('--rk', r.tier.color);
      badge.innerHTML = rankBadge(r);
      q('.rp-name').textContent = r.name;
      if (!first) {
        el.classList.remove('rp-up', 'rp-down');
        void el.offsetWidth;   // Animation neu starten
        el.classList.add(up ? 'rp-up' : 'rp-down');
        q('.rp-top').textContent = up ? 'Aufstieg!' : 'Abstieg';
        if (up) game.audio?.fanfare?.();
      }
    }
    const pct = r.need ? Math.min(100, ((v - r.step * PER) / PER) * 100) : 100;
    fill.style.strokeDashoffset = String(100 - pct);
    q('.rp-pts').textContent = r.need ? `${Math.round(v - r.step * PER)} / ${PER} RP` : `${Math.round(v - r.step * PER)} RP`;
    const nx = r.need ? rankOf((r.step + 1) * PER) : null;
    q('.rp-next').textContent = nx ? `Noch ${Math.ceil((r.step + 1) * PER - v)} RP bis ${nx.name}` : 'Höchster Rang erreicht!';
    delta.textContent = `${d >= 0 ? '+' : ''}${Math.round(d)} RP`;
  };

  draw(from, 0);
  // Ring füllen: kurz warten, dann ~1,8 s (länger, wenn eine neue Stufe erreicht wird)
  const dur = 1300 + Math.min(1600, Math.abs(to - from) * 12) + (rr.up || rr.down ? 600 : 0);
  let t0 = 0, raf = 0, alive = true;
  const step = (now) => {
    if (!alive) return;
    t0 ||= now;
    const k = Math.min(1, (now - t0) / dur), e = ease(k);
    draw(from + (to - from) * e, rr.d * e);
    if (k < 1) raf = requestAnimationFrame(step);
    else { el.classList.add('rp-done'); autoT = setTimeout(close, 9000); }
  };
  let autoT = 0;
  const startT = setTimeout(() => { delta.classList.add('show'); raf = requestAnimationFrame(step); }, 700);
  requestAnimationFrame(() => el.classList.add('in'));

  function close() {
    if (!alive) return;
    alive = false;
    cancelAnimationFrame(raf); clearTimeout(startT); clearTimeout(autoT);
    removeEventListener('keydown', onKey, true);
    el.classList.add('out');
    setTimeout(() => el.remove(), 400);
  }
  // Enter/Leertaste/Esc schließt nur dieses Fenster (startet nicht gleich das nächste Rennen)
  const onKey = (e) => { if (['Enter', 'NumpadEnter', 'Space', 'Escape'].includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); close(); } };
  addEventListener('keydown', onKey, true);
  el.addEventListener('click', (e) => { e.stopPropagation(); close(); });
  return close;
}
