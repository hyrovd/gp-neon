import { TRACK_LAYOUTS } from '../track/TrackLayouts.js?v=20270101230446';
import { COUPS } from '../chase/Coup.js?v=20270101230446';
import { EMOTES } from './Friends.js?v=20270101230446';

// Freunde in der Stadt: übers Handy einladen, zusammen leben, "Mitmachen?" fragen und danach wieder in die Stadt.
// Läuft über den normalen Freunde-Raum; das Feld lobby.stadt sagt, dass die Stadt der Treffpunkt ist.
const DREI = { race: 'F1-Rennen', street: 'Midnight Drift', coup: 'Überfall' };
const RUNDEN = [1, 3, 5, 10];
const STRECKEN = () => Object.keys(TRACK_LAYOUTS).filter((k) => !TRACK_LAYOUTS[k].custom && k !== 'follower');

export class Treff {
  constructor(game) {
    this.g = game; this.f = game.friends; this.plan = null; this.frage = null; this.mein = null; this.gesehen = 0; this.antwort = 0; this.emo = null;
    const el = this.el = document.createElement('div'); el.className = 'treff hidden'; document.body.appendChild(el);
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); this.g.audio.click(); if (b.dataset.tf === 'ja') this.sag(true); else if (b.dataset.tf === 'nein') this.sag(false); else if (b.dataset.tf === 'weg') { this.g.friends.leave(); this.zu(); this.g.stadt(); } });
    for (const n of ['pointerdown', 'touchstart']) el.addEventListener(n, (e) => e.stopPropagation(), { passive: true });
    addEventListener('keydown', (e) => { if (!this.frage || e.repeat || e.target?.tagName === 'INPUT') return; if (e.code === 'KeyJ') this.sag(true); else if (e.code === 'KeyN') this.sag(false); });
    this.f.onChange(() => { try { this.#schau(); } catch (e) { console.warn('Treff', e); } }); setInterval(() => { if (this.an) this.#schau(); }, 700);
  }
  get an() { return this.f.inRoom && !!this.f.lobby?.stadt; }
  get freund() { return this.f.players().find((p) => !p.sameTab) || null; }
  get zuzweit() { const d = this.g.pursuit?.duo; return this.an && !!d && !d.left && !!this.freund; }
  name() { return String(this.freund?.presence.name || 'Dein Freund').slice(0, 16); }
  #text(html, knopf = '') { this.el.replaceChildren(); const p = document.createElement('p'); p.textContent = html; this.el.appendChild(p); if (knopf) this.el.insertAdjacentHTML('beforeend', knopf); this.el.classList.remove('hidden'); }
  zu() { this.el.classList.add('hidden'); this.frage = null; clearTimeout(this.frT); }
  #sende(o) { this.f.r?.presence(o).catch(() => {}); }

  // ------------------------------------------------------------ Einladen (Handy)
  async einladen(code) {
    const f = this.f; if (!f.available) return 'Freunde sind gerade nicht erreichbar'; if (this.zuzweit) return 'Ihr seid schon zusammen';
    if (!this.an) { if (f.inRoom) await f.leave(); await f.create({ fmode: 'life', city: 'big', stadt: true }); }
    return (await this.g.friendList.sendInvite(code, f.code, 'life')) ? 'Einladung ist raus' : 'Das hat nicht geklappt, versuch es nochmal';
  }

  // ------------------------------------------------------------ Mitmachen?
  // o = { art: 'race' | 'street' | 'coup', n: Überfall 1-3 }
  vorschlagen(o) {
    const L = STRECKEN(), v = { t: Date.now(), art: o.art, n: o.n || 1, d: Math.min(3, Math.max(0, this.g.save.pursuit?.diff ?? 1)), track: L.includes(o.track) ? o.track : L[Math.floor(Math.random() * L.length)], r: RUNDEN.includes(o.r) ? o.r : 3 };
    if (this.mein && Date.now() - this.mein.t < 4000) return; this.mein = v; this.#sende({ vor: v }); this.g.pursuit?.banner(`${this.name()} wird gefragt …`, this.#was(v), 2.6);
  }
  #was(v) { return v.art === 'race' ? `${DREI.race}: ${TRACK_LAYOUTS[v.track]?.name || ''}` : v.art === 'coup' ? `${DREI.coup}: ${COUPS[v.n - 1]?.name || ''}` : DREI.street; }
  #sauber(v) { return v && typeof v === 'object' && Number.isFinite(v.t) && DREI[v.art] && [1, 2, 3].includes(v.n) && [0, 1, 2, 3].includes(v.d) && STRECKEN().includes(v.track) ? { t: v.t, art: v.art, n: v.n, d: v.d, track: v.track, r: RUNDEN.includes(v.r) ? v.r : 3 } : null; }
  sag(ja) {
    const v = this.frage; if (!v) return; this.zu(); this.#sende({ antw: { t: v.t, ja: ja ? 1 : 0 }, ...(ja && !this.f.isHost ? { ready: true } : {}) }); if (ja) { if (this.f.isHost) this.plan = v; this.#text('Gleich geht es los …'); setTimeout(() => { if (!this.frage) this.zu(); }, 5000); this.#schau(); }
  }

  // ------------------------------------------------------------ nach einem Rennen oder Überfall
  // liefert true, wenn es zusammen zurück in die Stadt geht
  zurueck() {
    if (!this.an) return false; const g = this.g;
    if (!this.freund) { this.f.leave(); setTimeout(() => g.stadt(), 0); return true; }
    this.plan = this.mein = null; this.heim = Date.now(); this.#text(`Zurück in die Stadt. ${this.name()} kommt gleich …`, '<button class="btn small ghost" data-tf="weg">Allein weiter</button>');
    if (this.f.isHost) this.f.setLobby({ fmode: 'life', city: 'big' }); this.#sende({ state: 'lobby', ready: true, vor: null, antw: null }); setTimeout(() => this.#schau(), 300); return true;
  }

  #schau() {
    const f = this.f, g = this.g; if (!this.an) { if (this.war) { this.war = false; this.plan = this.mein = null; this.zu(); } return; } this.war = true;
    const p = this.freund, me = f.me?.presence, pr = p?.presence; if (!me) return;
    const drin = g.pursuit?.duo && !g.pursuit.duo.left;
    if (!p) { if (this.frage) this.zu(); return; }
    // Emojis vom Freund
    const ek = String(pr.emoT ?? ''); if (this.emo !== null && this.emo !== ek && EMOTES.includes(pr.emo) && drin && Date.now() - Number(p.updatedAt || 0) < 4000) g.pursuit.banner(pr.emo, this.name(), 1.8); this.emo = ek;
    if (drin && !g.loadingNow && pr.state === 'race' && !this.frage && !this.plan && !this.el.classList.contains('hidden') && this.heim) { this.heim = 0; this.zu(); }
    // Gast: beim Ankommen gleich bereit, der Host holt ihn in die Stadt
    if (!f.isHost && f.lobby.fmode === 'life' && me.state === 'lobby' && !me.ready && !g.loadingNow && !drin) { this.heim = Date.now(); this.#text(`Du gehst zu ${this.name()} in die Stadt …`); this.#sende({ ready: true }); }
    if (f.isHost && !f.starting && !g.loadingNow && pr.ready) {
      const frei = g.inMenu ? !!this.heim : !!g.pursuit?.lifeMap && !drin;
      if (this.plan) { const v = this.plan; this.plan = null; f.setLobby(v.art === 'race' ? { fmode: 'race', track: v.track, laps: v.r || 3 } : v.art === 'coup' ? { fmode: 'coup', coup: v.n, diff: v.d } : { fmode: 'street', stype: 'race', splace: 'neon' }); f.start(); } else if (f.lobby.fmode === 'life' && pr.state === 'lobby' && frei && f.players().length === 2) f.start();
    }
    // Frage vom Freund
    const v = this.#sauber(pr.vor); if (v && v.t !== this.gesehen) { this.gesehen = v.t; if (drin && g.pursuit.lifeMap) { this.frage = v; this.#text(`${this.name()} fragt: Mitmachen? ${this.#was(v)}`, '<div><button class="btn small cyan" data-tf="ja">Ja</button><button class="btn small ghost" data-tf="nein">Nein</button></div>'); clearTimeout(this.frT); this.frT = setTimeout(() => this.sag(false), 25000); } }
    // Antwort auf meine Frage
    const a = pr.antw; if (this.mein && a?.t === this.mein.t && this.antwort !== a.t) { this.antwort = a.t; const m = this.mein; this.mein = null; if (!a.ja) g.pursuit?.banner(`${this.name()} will gerade nicht`, '', 2.4); else if (f.isHost) { this.plan = m; this.#schau(); } else this.#sende({ ready: true }); }
  }
}
