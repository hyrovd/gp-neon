import { esc } from './Menu.js?v=20261230232346';
import { icon } from './icons.js?v=20261230232346';
import { analyze, randomTrack, registerCustomTracks, SCENERIES, MAX_CUSTOM } from '../track/CustomTracks.js?v=20261230232346';
import { writeSave } from '../utils/storage.js?v=20261230232346';
import { TRACK_LAYOUTS } from '../track/TrackLayouts.js?v=20261230232346';

const BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// Sichtbarer Bereich passt sich der Strecke an (mindestens dieser Bereich in Metern)
const MIN_BOX = [-650, -120, 650, 600];

// Strecken-Editor: Punkte setzen und ziehen, das Spiel macht daraus eine Rennstrecke.
export class EditorView {
  constructor(game) {
    this.game = game;
    this.edit = null;
    this.undo = [];
    this.selected = -1;
  }

  get save() {
    return this.game.save;
  }

  #newEdit(points = randomTrack()) {
    const n = (this.save.customTracks || []).length + 1;
    this.edit = { id: null, name: `Meine Strecke ${n}`, scenery: 'park', points };
    this.undo = [];
    this.selected = -1;
  }

  render() {
    if (!this.edit) this.#newEdit();
    const e = this.edit;
    const list = this.save.customTracks || [];
    const scen = Object.entries(SCENERIES).map(([id, s]) => `<button class="${e.scenery === id ? 'on' : ''}" data-tescen="${id}">${s.name}</button>`).join('');
    const saved = list.map((t) => `
      <div class="te-item ${e.id === t.id ? 'on' : ''}">
        <span>${esc(t.name)}</span>
        <button class="icon-btn small" data-teedit="${t.id}" title="Bearbeiten">${icon('wrench')}</button>
        <button class="icon-btn small" data-tedel="${t.id}" title="Löschen">✕</button>
      </div>`).join('') || '<div class="muted small-t">Noch keine eigenen Strecken.</div>';
    return `
      <div class="m-back"><button class="icon-btn" data-go="play" aria-label="Zurück">${BACK}</button><h2>Strecken-Editor</h2></div>
      <div class="te">
        <div class="te-canvas panel">
          <canvas id="te-cv"></canvas>
          <div class="te-help">Tippen = Punkt setzen · Punkt ziehen = verschieben · Punkt antippen = auswählen</div>
        </div>
        <div class="te-side panel">
          <label class="label" for="te-name">Name</label>
          <input id="te-name" class="te-name" maxlength="22" value="${esc(e.name)}">
          <div class="label">Landschaft</div>
          <div class="seg te-seg">${scen}</div>
          <div class="te-tools">
            <button class="btn small cyan" data-terandom>🎲 Zufall</button>
            <button class="btn small ghost" data-teundo>Rückgängig</button>
            <button class="btn small ghost" data-tedelpt>Punkt löschen</button>
            <button class="btn small ghost" data-teclear>Leeren</button>
          </div>
          <div class="te-status" id="te-status"></div>
          <div class="te-actions">
            <button class="btn" data-tesave>Speichern</button>
            <button class="btn go-btn" data-tedrive>Probefahrt</button>
          </div>
          <div class="te-share">
            <button class="btn small ghost" data-tecopy>Code kopieren</button>
            <button class="btn small ghost" data-tepaste>Code einfügen</button>
          </div>
          <div class="label">Meine Strecken (${list.length}/${MAX_CUSTOM})</div>
          <div class="te-list">${saved}</div>
          ${e.id ? '<button class="btn small ghost" data-tenew>+ Neue Strecke</button>' : ''}
        </div>
      </div>`;
  }

  mounted() {
    const cv = document.querySelector('#te-cv');
    if (!cv) return;
    this.cv = cv;
    const fit = () => {
      const r = cv.getBoundingClientRect();
      const dpr = Math.min(2, devicePixelRatio || 1);
      cv.width = Math.round(r.width * dpr);
      cv.height = Math.round(r.height * dpr);
      this.dpr = dpr;
      this.fitView();
    };
    this.fitView = () => {
      const b = [...MIN_BOX];
      for (const [x, z] of this.edit.points) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); }
      const m = 120;
      this.center = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
      this.scale = Math.min(cv.width / (b[2] - b[0] + m * 2), cv.height / (b[3] - b[1] + m * 2));
      this.draw();
    };
    fit();
    let drag = null;
    const toWorld = (ev) => {
      const r = cv.getBoundingClientRect();
      const px = (ev.clientX - r.left) * this.dpr, py = (ev.clientY - r.top) * this.dpr;
      return [(px - cv.width / 2) / this.scale + this.center[0], (py - cv.height / 2) / this.scale + this.center[1]];
    };
    const hit = (w) => {
      const pts = this.edit.points;
      let best = -1, bd = (22 * this.dpr) / this.scale;
      pts.forEach((p, i) => { const d = Math.hypot(p[0] - w[0], p[1] - w[1]); if (d < bd) { bd = d; best = i; } });
      return best;
    };
    cv.onpointerdown = (ev) => {
      ev.preventDefault();
      cv.setPointerCapture(ev.pointerId);
      const w = toWorld(ev);
      const i = hit(w);
      if (i >= 0) {
        drag = { i, moved: false, start: w, before: this.#snapshot() };
      } else {
        if (this.edit.points.length >= 60) return this.#flash('Maximal 60 Punkte.');
        this.#push();
        this.#insert(w);
        this.changed();
      }
    };
    cv.onpointermove = (ev) => {
      if (!drag) return;
      const w = toWorld(ev);
      if (!drag.moved && Math.hypot(w[0] - drag.start[0], w[1] - drag.start[1]) < 6 / this.scale) return;
      if (!drag.moved) { this.undo.push(drag.before); drag.moved = true; }
      this.edit.points[drag.i] = [Math.round(w[0]), Math.round(w[1])];
      this.selected = drag.i;
      this.changed(true);
    };
    cv.onpointerup = () => {
      if (drag && !drag.moved) { this.selected = this.selected === drag.i ? -1 : drag.i; this.draw(); }
      if (drag?.moved) this.changed();
      drag = null;
    };
    this.onResize ||= () => { if (document.querySelector('#te-cv') === this.cv) fit(); };
    removeEventListener('resize', this.onResize);
    addEventListener('resize', this.onResize);
    this.changed();
  }

  #snapshot() {
    return this.edit.points.map((p) => [...p]);
  }

  #push() {
    this.undo.push(this.#snapshot());
    if (this.undo.length > 60) this.undo.shift();
  }

  // Neuen Punkt dort einfügen, wo er am wenigsten Umweg macht
  #insert(w) {
    const pts = this.edit.points;
    const p = [Math.round(w[0]), Math.round(w[1])];
    if (pts.length < 3) { pts.push(p); this.selected = pts.length - 1; return; }
    let best = 0, bestCost = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const cost = Math.hypot(a[0] - p[0], a[1] - p[1]) + Math.hypot(b[0] - p[0], b[1] - p[1]) - Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (cost < bestCost) { bestCost = cost; best = i; }
    }
    pts.splice(best + 1, 0, p);
    this.selected = best + 1;
  }

  // Nach jeder Änderung: prüfen, zeichnen, Status anzeigen (live = beim Ziehen, ohne schwere Prüfung jedes Mal)
  changed(live = false) {
    const now = performance.now();
    if (!live || !this.lastCheck || now - this.lastCheck > 60) {
      this.lastCheck = now;
      try { this.result = analyze(this.edit.points); } catch { this.result = null; }
    }
    this.draw();
    const st = document.querySelector('#te-status');
    if (!st || !this.result) return;
    const r = this.result;
    st.className = `te-status ${r.ok ? 'ok' : 'bad'}`;
    st.innerHTML = `
      <div class="te-stats"><span>Länge <b>${(r.len / 1000).toFixed(2)} km</b></span><span>Punkte <b>${this.edit.points.length}</b></span><span>Engste Kurve <b>${r.minRadius > 999 ? '–' : Math.round(r.minRadius) + ' m'}</b></span></div>
      ${r.ok ? '<div class="te-ok">✓ Strecke ist fahrbar</div>' : r.problems.map((p) => `<div class="te-prob">${esc(p)}</div>`).join('')}`;
    document.querySelectorAll('[data-tesave],[data-tedrive]').forEach((b) => { b.disabled = !r.ok; });
  }

  draw() {
    const cv = this.cv;
    if (!cv || !document.body.contains(cv)) return;
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height, s = this.scale, C = this.center;
    const X = (x) => (x - C[0]) * s + W / 2, Y = (z) => (z - C[1]) * s + H / 2;
    ctx.clearRect(0, 0, W, H);
    // Raster alle 100 m
    ctx.strokeStyle = 'rgba(0,229,255,.07)';
    ctx.lineWidth = 1;
    for (let x = Math.ceil((C[0] - W / 2 / s) / 100) * 100; X(x) < W; x += 100) { ctx.beginPath(); ctx.moveTo(X(x), 0); ctx.lineTo(X(x), H); ctx.stroke(); }
    for (let z = Math.ceil((C[1] - H / 2 / s) / 100) * 100; Y(z) < H; z += 100) { ctx.beginPath(); ctx.moveTo(0, Y(z)); ctx.lineTo(W, Y(z)); ctx.stroke(); }
    // Maßstab
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.fillRect(16 * this.dpr, H - 20 * this.dpr, 200 * s, 3 * this.dpr);
    ctx.font = `${11 * this.dpr}px sans-serif`;
    ctx.fillText('200 m', 16 * this.dpr, H - 26 * this.dpr);
    const pts = this.edit.points;
    const r = this.result;
    if (r?.sample) {
      const sp = r.sample.pts;
      const path = () => { ctx.beginPath(); sp.forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); ctx.closePath(); };
      ctx.lineJoin = 'round';
      // Auslauf + Fahrbahn
      path(); ctx.strokeStyle = 'rgba(255,255,255,.06)'; ctx.lineWidth = 42 * s; ctx.stroke();
      path(); ctx.strokeStyle = '#2a2f3d'; ctx.lineWidth = Math.max(4, 14 * s); ctx.stroke();
      path(); ctx.strokeStyle = r.ok ? '#00E5FF' : 'rgba(0,229,255,.55)'; ctx.lineWidth = Math.max(1.5, 2 * this.dpr); ctx.stroke();
      // Problemstellen rot
      ctx.fillStyle = '#FF3B5C';
      r.bad.forEach((i) => { const p = sp[i]; ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), Math.max(3, 9 * s), 0, Math.PI * 2); ctx.fill(); });
      // Start/Ziel mit Fahrtrichtung
      if (r.start >= 0) {
        const p = sp[r.start], q = sp[(r.start + 6) % sp.length];
        const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
        ctx.save();
        ctx.translate(X(p[0]), Y(p[1]));
        ctx.rotate(a);
        const w = Math.max(10, 16 * s);
        for (let k = 0; k < 4; k++) { ctx.fillStyle = k % 2 ? '#111' : '#fff'; ctx.fillRect(-2 * this.dpr, -w + (k * w) / 2, 4 * this.dpr, w / 2); }
        ctx.fillStyle = r.startRadius >= 260 ? '#FFC83D' : 'rgba(255,200,61,.4)';
        ctx.beginPath(); ctx.moveTo(30 * this.dpr, 0); ctx.lineTo(18 * this.dpr, -7 * this.dpr); ctx.lineTo(18 * this.dpr, 7 * this.dpr); ctx.fill();
        ctx.restore();
      }
    } else if (pts.length > 1) {
      ctx.strokeStyle = 'rgba(0,229,255,.5)';
      ctx.lineWidth = 2 * this.dpr;
      ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); ctx.stroke();
    }
    // Kontrollpunkte
    pts.forEach((p, i) => {
      ctx.beginPath();
      ctx.arc(X(p[0]), Y(p[1]), (i === this.selected ? 9 : 6) * this.dpr, 0, Math.PI * 2);
      ctx.fillStyle = i === this.selected ? '#FF2E88' : '#0A0E1A';
      ctx.fill();
      ctx.lineWidth = 2 * this.dpr;
      ctx.strokeStyle = i === this.selected ? '#fff' : '#FF2E88';
      ctx.stroke();
    });
  }

  #flash(text) {
    const st = document.querySelector('#te-status');
    if (!st) return;
    const el = document.createElement('div');
    el.className = 'te-flash';
    el.textContent = text;
    st.prepend(el);
    setTimeout(() => el.remove(), 2600);
  }

  #persist() {
    const e = this.edit;
    const list = (this.save.customTracks ||= []);
    if (!e.id) {
      if (list.length >= MAX_CUSTOM) { this.#flash('Alle 6 Plätze voll – lösch erst eine alte Strecke.'); return null; }
      e.id = 'my' + Date.now().toString(36);
      list.push({ id: e.id, name: e.name, scenery: e.scenery, points: this.#snapshot() });
    } else {
      const t = list.find((x) => x.id === e.id);
      if (!t) return null;
      const neu = this.#snapshot(), anders = t.scenery !== e.scenery || JSON.stringify(t.points) !== JSON.stringify(neu);
      Object.assign(t, { name: e.name, scenery: e.scenery, points: neu });
      if (anders) {
        // Geänderte Strecke = neu bauen, alte Bestzeit/Geist gilt nicht mehr
        this.game.worldKey = null;
        delete this.save.bestLaps[e.id];
        try { localStorage.removeItem(`f1spiel.ghost.${e.id}`); localStorage.removeItem(`f1spiel.delta.${e.id}`); } catch { /* egal */ }
      }
    }
    writeSave(this.save);
    registerCustomTracks(this.save);
    if (!TRACK_LAYOUTS[e.id]) return null;
    this.game.checkAchievements?.({ editor: true });
    return e.id;
  }

  // Strecke als Text-Code (zum Verschicken an Freunde). Format: GPN1.<base64url(JSON)>
  #exportCode() {
    const e = this.edit;
    const json = JSON.stringify({ n: e.name, s: e.scenery, p: this.#snapshot().map(([x, z]) => [Math.round(x), Math.round(z)]) });
    const b64 = btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return 'GPN1.' + b64;
  }

  // Code prüfen und in den Editor laden (nie ungeprüft übernehmen)
  #importCode(code) {
    const m = String(code || '').trim().match(/^GPN1\.([A-Za-z0-9_-]{10,4000})$/);
    if (!m) return null;
    let data;
    try {
      const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
      data = JSON.parse(decodeURIComponent(escape(atob(b64))));
    } catch { return null; }
    if (!data || !Array.isArray(data.p) || data.p.length < 4 || data.p.length > 60) return null;
    const points = [];
    for (const q of data.p) {
      if (!Array.isArray(q) || q.length !== 2) return null;
      const [x, z] = q.map(Number);
      if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 5000 || Math.abs(z) > 5000) return null;
      points.push([x, z]);
    }
    const name = String(data.n || 'Geteilte Strecke').replace(/[<>&"'`]/g, '').trim().slice(0, 22) || 'Geteilte Strecke';
    const scenery = SCENERIES[data.s] ? data.s : 'park';
    return { id: null, name, scenery, points };
  }

  click(b, menu) {
    const d = b.dataset;
    if ('tecopy' in d) {
      if (!this.result?.ok) return this.#flash('Die Strecke ist noch nicht fertig.');
      const code = this.#exportCode();
      const done = () => this.#flash('Code kopiert! Schick ihn deinen Freunden.');
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(code).then(done, () => prompt('Code zum Kopieren:', code));
      else prompt('Code zum Kopieren:', code);
      return;
    }
    if ('tepaste' in d) {
      const code = prompt('Strecken-Code einfügen (fängt mit GPN1. an):');
      if (code == null) return;
      const t = this.#importCode(code);
      if (!t) return this.#flash('Der Code stimmt nicht.');
      this.#push();
      this.edit = t;
      this.selected = -1;
      menu.render();
      this.fitView?.();
      this.changed();
      return this.#flash('Strecke geladen – zum Behalten „Speichern“ drücken.');
    }
    if ('terandom' in d) { this.#push(); this.edit.points = randomTrack(); this.selected = -1; this.fitView?.(); return this.changed(); }
    if ('teundo' in d) { if (this.undo.length) { this.edit.points = this.undo.pop(); this.selected = -1; } this.fitView?.(); return this.changed(); }
    if ('teclear' in d) { this.#push(); this.edit.points = []; this.selected = -1; this.fitView?.(); return this.changed(); }
    if ('tedelpt' in d) {
      if (this.selected < 0) return this.#flash('Tipp erst einen Punkt an.');
      this.#push();
      this.edit.points.splice(this.selected, 1);
      this.selected = -1;
      return this.changed();
    }
    if (d.tescen) { this.edit.scenery = d.tescen; return menu.render(); }
    if ('tenew' in d) { this.#newEdit(); return menu.render(); }
    if (d.teedit) {
      const t = this.save.customTracks.find((x) => x.id === d.teedit);
      if (t) { this.edit = { id: t.id, name: TRACK_LAYOUTS[t.id]?.name || t.name, scenery: t.scenery, points: t.points.map((p) => [...p]) }; this.undo = []; this.selected = -1; }
      return menu.render();
    }
    if (d.tedel) {
      const list = this.save.customTracks || [];
      const t = list.find((x) => x.id === d.tedel);
      if (!t || !confirm(`„${t.name}“ löschen?`)) return;
      this.save.customTracks = list.filter((x) => x.id !== d.tedel);
      delete this.save.bestLaps[d.tedel];
      try { localStorage.removeItem(`f1spiel.ghost.${d.tedel}`); localStorage.removeItem(`f1spiel.delta.${d.tedel}`); } catch { /* egal */ }
      if (this.edit?.id === d.tedel) this.#newEdit();
      writeSave(this.save);
      registerCustomTracks(this.save);
      return menu.render();
    }
    if ('tesave' in d) {
      if (!this.result?.ok) return;
      if (this.#persist()) { this.game.celebrate?.(this.edit.name, 'Strecke gespeichert – jetzt bei Rennen, Zeitfahren und Knockout wählbar'); menu.render(); }
      return;
    }
    if ('tedrive' in d) {
      if (!this.result?.ok) return;
      const id = this.#persist();
      if (id) this.game.startFromMenu('timetrial', { track: id });
    }
  }

  input(e, menu, committed) {
    if (e.target.id !== 'te-name') return;
    this.edit.name = e.target.value.replace(/[<>&"'`]/g, '').trim().slice(0, 22) || 'Meine Strecke';
    if (committed && this.edit.id) {
      const t = this.save.customTracks.find((x) => x.id === this.edit.id);
      if (t) { t.name = this.edit.name; writeSave(this.save); registerCustomTracks(this.save); }
    }
  }
}
