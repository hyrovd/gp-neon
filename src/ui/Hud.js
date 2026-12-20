import { COMPOUNDS } from '../config.js?v=20261220024742';
import { formatTime } from '../utils/format.js?v=20261220024742';

// Anzeige im Rennen: Runden/Zeiten, Startampel, Tacho mit Schaltlichtern, Meldungen.
const $ = (sel) => document.querySelector(sel);

const ARC_LEN = 0.75; // Tacho-Bogen: 270°

export class Hud {
  constructor() {
    // Anzeige mit der Fenstergröße skalieren (Basis: 1400 x 820)
    const fit = () => document.documentElement.style.setProperty('--hud', Math.max(0.42, Math.min(1.15, innerWidth / 1400, innerHeight / 820)).toFixed(3));
    addEventListener('resize', fit);
    fit();
    this.root = $('#hud');
    this.el = {
      lap: $('#lap-panel .lap'),
      pos: $('#lap-panel .pos'),
      drs: $('#speedo .drs'),
      ers: $('#speedo .ers'),
      ersBar: $('#speedo .ers .bar i'),
      tyre: $('#speedo .tyre'),
      tyreVal: $('#speedo .tyre b'),
      tower: $('#tower'),
      current: $('#lap-panel .current'),
      last: $('#lap-panel .last'),
      best: $('#lap-panel .best'),
      sectors: [...document.querySelectorAll('#lap-panel .sectors i')],
      lights: $('#lights'),
      pods: [...document.querySelectorAll('#lights .pod')],
      speed: $('#speedo .speed'),
      gear: $('#speedo .gear'),
      rpmArc: $('#speedo .rpm'),
      speedArc: $('#speedo .spd'),
      shift: [...document.querySelectorAll('#speedo .shift i')],
      message: $('#message'),
      info: $('#info'),
      cam: $('#info .cam'),
      vignette: $('#speedlines'),
    };
    this.msgTimer = null;
    setTimeout(() => (this.el.info.style.opacity = 0.35), 12000);
  }

  show(on) {
    this.root.classList.toggle('hidden', !on);
  }

  setLights(count) {
    this.el.pods.forEach((p, i) => p.classList.toggle('on', i < count));
    this.el.lights.classList.remove('off');
  }

  lightsOut() {
    this.setLights(0);
    setTimeout(() => this.el.lights.classList.add('off'), 1200);
  }

  setMuted(muted) {
    const el = document.querySelector('#info .mute');
    el.textContent = muted ? 'aus' : 'an';
  }

  setCamera(name) {
    this.el.cam.textContent = name;
  }

  message(text, kind = '', sub = '', duration = 1600) {
    const m = this.el.message;
    m.className = kind;
    m.innerHTML = text + (sub ? `<span class="sub">${sub}</span>` : '');
    void m.offsetWidth; // Animation neu starten
    m.classList.add('show');
    clearTimeout(this.msgTimer);
    this.msgTimer = setTimeout(() => m.classList.remove('show'), duration);
  }

  // Reifenmischung anzeigen (farbiger Buchstabe wie in der TV-Grafik)
  setCompound(c) {
    const sp = this.el.tyre?.querySelector('span');
    if (sp && c) sp.innerHTML = `<i class="tyre-dot" style="--tc:${c.color}">${c.letter}</i>Reifen`;
  }

  // Sektorzeit einblenden (Farbe wie im TV)
  sector(index, time, cls, delta) {
    const el = document.querySelector('#sector-pop');
    if (!el) return;
    el.className = cls;
    el.innerHTML = `S${index + 1} ${time.toFixed(3)}${delta != null ? `<small>${delta <= 0 ? '−' : '+'}${Math.abs(delta).toFixed(3)}</small>` : ''}`;
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(this.secTimer);
    this.secTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  // Live-Delta zur besten Runde (grün = schneller, rot = langsamer), wie auf dem F1-Lenkrad
  delta(d) {
    const el = (this.deltaEl ||= document.querySelector('#lap-panel .t.delta'));
    if (!el) return;
    if (d == null || !isFinite(d)) {
      if (this.deltaShown !== '–') { el.textContent = '–'; el.className = 't delta'; this.deltaShown = '–'; }
      return;
    }
    const txt = `${d <= 0 ? '−' : '+'}${Math.abs(d).toFixed(2)}`;
    if (txt === this.deltaShown) return;
    this.deltaShown = txt;
    el.textContent = txt;
    el.className = `t delta ${d <= -0.005 ? 'faster' : d >= 0.005 ? 'slower' : ''}`;
  }

  // Positionsliste wie im TV (links)
  updateTower(race, player) {
    // Auf kleinen Bildschirmen: Top 3 + Plätze um den Spieler herum
    const me = race.order.indexOf(player);
    const maxRows = Math.max(5, Math.floor((innerHeight - 470) / 25));
    const show = new Set(race.order.length <= maxRows ? race.order.map((_, i) => i) : [0, 1, 2]);
    for (let d = -2; show.size < maxRows && d <= 6; d++) if (race.order[me + d]) show.add(me + d);
    const rows = race.order.map((c, i) => {
      if (!show.has(i)) return '';
      const lead = race.order[0];
      let gap = i === 0 ? 'Führt' : race.finish.has(c) ? 'Ziel' : `+${race.gapTo(c, lead).toFixed(1)}`;
      if (i > 0 && race.gapTo(c, lead) > 60) gap = '+1 Rd';
      if (c.pitStop > 0 || c.pitTarget?.near) gap = '<em class="box">BOX</em>';
      const cp = COMPOUNDS[c.compound];
      const tyre = cp ? `<u class="ty" style="--ty:${cp.color}">${cp.letter}</u>` : '<u></u>';
      return `<div class="r ${c === player ? 'me' : ''}${c.isRival ? ' rival' : ''}"><b>${i + 1}</b><i style="background:${c.color}"></i><span>${c.team.short}</span>${tyre}<span class="gap">${gap}</span></div>`;
    });
    this.el.tower.innerHTML = rows.join('');
  }

  update({ car, tracker, totalLaps, raceTime, best, position, carCount }) {
    // Nur ändern, was sich wirklich geändert hat: jedes Schreiben ins DOM zwingt den Browser
    // zum Neu-Berechnen des Layouts – bei 60 Bildern/s kostet das sonst spürbar Zeit (Ruckler).
    const c = (this.cache ||= {});
    const set = (key, el, prop, v) => { if (c[key] !== v) { c[key] = v; if (prop === 'html') el.innerHTML = v; else if (prop === 'text') el.textContent = v; else if (prop === 'class') el.className = v; else el.style[prop] = v; } };
    const ph = car.physics;
    set('pos', this.el.pos, 'html', `P${position}<small>/${carCount}</small>`);
    set('posD', this.el.pos, 'display', carCount > 1 ? '' : 'none');
    set('drs', this.el.drs, 'class', 'drs' + (car.drsOpen ? ' open' : car.drsAvailable && car.inDrsZone ? ' ready' : car.drsAvailable ? ' zone' : ''));
    set('ersBar', this.el.ersBar, 'width', `${Math.round(car.ers * 100)}%`);
    if (c.ersA !== car.ersActive) { c.ersA = car.ersActive; this.el.ers.classList.toggle('active', car.ersActive); }
    const dm = Math.round((car.damage || 0) * 100);
    if (dm !== this.lastDmg) {
      this.lastDmg = dm;
      const el = document.querySelector('#speedo .dmg');
      if (el) { el.classList.toggle('hidden', dm === 0); el.querySelector('b').textContent = `-${dm}%`; }
    }
    const ty = Math.round((car.tyres ?? 1) * 100);
    if (ty !== this.lastTyre) {
      this.lastTyre = ty;
      this.el.tyreVal.textContent = `${ty}%`;
      this.el.tyre.classList.toggle('low', ty < 70);
      this.el.tyre.classList.toggle('crit', ty < 45);
    }
    const lapNow = Math.min(totalLaps, tracker.lap + 1);
    set('lap', this.el.lap, 'html', `RUNDE ${lapNow}<small>/${totalLaps}</small>`);
    set('cur', this.el.current, 'text', formatTime(tracker.current(raceTime)));
    set('last', this.el.last, 'text', formatTime(tracker.laps.at(-1)));
    set('best', this.el.best, 'text', formatTime(best));
    const cols = this.sectorCols || [];
    this.el.sectors.forEach((s, i) => {
      const cls = i < tracker.nextSector ? (cols[i] || 'done') : '';
      if (s.dataset.c !== cls) { s.dataset.c = cls; s.className = cls; }
    });

    const kmh = Math.round(ph.kmh);
    set('spd', this.el.speed, 'text', String(this.units === 'mph' ? Math.round(kmh * 0.6214) : kmh));
    if (this.unitsShown !== this.units) {
      this.unitsShown = this.units;
      document.querySelector('#speedo .unit').textContent = this.units === 'mph' ? 'mph' : 'km/h';
    }
    set('gear', this.el.gear, 'text', String(ph.gear));
    const rpm = ph.rpm;
    set('rpmA', this.el.rpmArc, 'strokeDashoffset', String(Math.round((100 - rpm * ARC_LEN * 100) * 4) / 4));
    set('spdA', this.el.speedArc, 'strokeDashoffset', String(Math.round((100 - Math.min(1, kmh / 360) * ARC_LEN * 100) * 4) / 4));
    // Schaltlichter wie am F1-Lenkrad: grün, rot, blau
    const lit = Math.round(Math.max(0, (rpm - 0.55) / 0.43) * this.el.shift.length);
    if (c.lit !== lit) {
      c.lit = lit;
      this.el.shift.forEach((s, i) => { s.className = i < lit ? (i < 5 ? 'g' : i < 10 ? 'r' : 'b') : ''; });
    }
    set('vig', this.el.vignette, 'opacity', String(Math.round(Math.max(0, (kmh - 180) / 160) * 50) / 50));
  }
}
