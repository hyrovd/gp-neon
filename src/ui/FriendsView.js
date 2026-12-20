import { validAvatar } from '../utils/avatar.js?v=20261220075148';
import { icon } from './icons.js?v=20261220075148';
import { TRACK_LAYOUTS } from '../track/TrackLayouts.js?v=20261220075148';
import { TIMES, WEATHER } from '../world/Environment.js?v=20261220075148';
import { trackSvg } from './trackSvg.js?v=20261220075148';
import { normalizeCode, EMOTES } from '../online/Friends.js?v=20261220075148';
import { esc } from './Menu.js?v=20261220075148';

const BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const safeColor = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#888');

// Freunde-Modus im Menü: Race erstellen (Code bekommen) oder mit Code beitreten, dann Lobby.
export class FriendsView {
  constructor(game) {
    this.game = game;
    this.codeInput = '';
    this.emoSeen = new Map();   // peer -> { key, at } (wann das Emote bei mir ankam)
    this.busy = false;
    this.error = '';
    game.friends.onChange(() => { if (game.inMenu && game.menu.view === 'friends') game.menu.render(); });
  }

  render() {
    const f = this.game.friends;
    const head = `<div class="m-back"><button class="icon-btn" data-go="main" aria-label="Zurück">${BACK}</button><h2>Freunde</h2></div>`;
    if (!f.available) {
      const st = f.status;
      const body = st === 'connecting'
        ? `<div class="fr-big"><span class="eq"><i></i><i></i><i></i><i></i></span></div>
           <b>Verbinde mit claude.ai …</b>
           <p>Das kann beim ersten Mal bis zu einer Minute dauern. Du kannst solange im Menü bleiben.</p>`
        : st === 'local'
          ? `<div class="fr-big">${icon('wifi')}</div>
             <b>Server ohne Freunde-Dienst</b>
             <p>Der Freunde-Modus im WLAN braucht den neuen Spiel-Server. Starte das Spiel auf dem Mac mit einem Doppelklick auf <b>start.command</b> neu und lade die Seite neu.</p>`
          : `<div class="fr-big">${icon('warn')}</div>
             <b>Keine Verbindung zum Freunde-Dienst</b>
             <p>claude.ai hat die Verbindung gerade nicht erlaubt. Lade die Seite neu (Cmd + R). Hilft das nicht, sag Claude Bescheid.</p>
             <button class="btn small cyan" data-frretry>Nochmal versuchen</button>`;
      return head + `<div class="friends panel fr-off">${body}</div>`;
    }
    if (!f.inRoom) return head + `
      <div class="friends">
        <div class="fr-choice">
          <div class="fr-card panel">
            <div class="fr-big">${icon('flag')}</div>
            <b>Race erstellen</b>
            <p>Du bekommst einen Code. Schick ihn deinen Freunden.</p>
            <button class="btn" data-frcreate ${this.busy ? 'disabled' : ''}>Race erstellen</button>
          </div>
          <div class="fr-card panel">
            <div class="fr-big">${icon('key')}</div>
            <b>Beitreten</b>
            <p>Gib den Code von deinem Freund ein.</p>
            <input id="fr-code" class="fr-code-in" maxlength="5" placeholder="CODE" value="${esc(this.codeInput)}" autocomplete="off" autocapitalize="characters" spellcheck="false">
            <button class="btn cyan" data-frjoin ${this.busy || this.codeInput.length !== 5 ? 'disabled' : ''}>${this.busy ? 'Verbinde … (bis 40 s)' : 'Beitreten'}</button>
          </div>
        </div>
        ${this.error || f.endMsg ? `<div class="fr-error">${esc(this.error || f.endMsg)}</div>` : ''}
        <p class="muted fr-note">${f.mode === 'lan'
          ? `${icon('wifi', 'inl')} WLAN-Modus: ohne Anmeldung. Alle müssen im selben WLAN sein und das Spiel über <b>${esc(location.host)}</b> öffnen.`
          : f.mode === 'p2p'
          ? `${icon('globe', 'inl')} Online ohne Anmeldung: Wer das Race erstellt, ist der Server. <b>Alle müssen denselben Link benutzen:</b> hyrovd.github.io/gp-neon – und vorher die Seite neu laden. Der Host lässt das Spiel offen, bis alle fertig sind.`
          : 'Alle brauchen den claude.ai-Link des Spiels und ein claude.ai-Konto.'} Jeder fährt mit seinem eigenen Auto.</p>
      </div>`;
    return head + this.#lobby(f);
  }

  // Autos für die Lobby-Aufstellung: ich in der Mitte, Freunde links/rechts, freie Plätze mit "+"
  lineup() {
    const f = this.game.friends;
    if (!f.inRoom) return null;
    const ps = f.players();
    const n = Math.min(8, Math.max(4, ps.length + 1));
    const order = [];
    const mid = Math.floor((n - 1) / 2);
    for (let k = 0; order.length < n; k++) { const i = mid + (k % 2 ? (k + 1) / 2 : -k / 2); if (i >= 0 && i < n) order.push(i); }
    const me = ps.find((p) => p.sameTab), others = ps.filter((p) => !p.sameTab);
    const seq = [me, ...others].filter(Boolean);
    const slots = new Array(n).fill(null);
    seq.slice(0, n).forEach((p, k) => { slots[order[k]] = p; });
    this.slotPeers = slots;
    return slots.map((p) => {
      if (!p) return null;
      const c = p.presence.colors || {};
      return { key: p.peer, livery: { primary: safeColor(c.primary), secondary: safeColor(c.secondary), accent: safeColor(c.accent) },
        num: Math.max(1, Math.min(99, Math.round(Number(p.presence.num) || 1))), text: String(p.presence.name || '').slice(0, 16), me: p.sameTab };
    });
  }

  #lobby(f) {
    const ps = f.players(), host = f.host(), isHost = f.isHost;
    const lob = f.lobby || {};
    this.lineup();
    const tags = (this.slotPeers || []).map((p, i) => {
      if (!p) return `<button class="lu-tag lu-plus" data-slot="${i}" data-frcopy title="Code kopieren und Freunde einladen"><i>+</i><small>${this.copied ? 'Code kopiert!' : 'Einladen'}</small></button>`;
      const pr = p.presence, isH = p === host, rd = isH || pr.ready;
      // Emote-Blase 3 Sekunden zeigen
      let bubble = '';
      if (EMOTES.includes(pr.emo)) {
        const key = `${pr.emo}|${pr.emoT}`, seen = this.emoSeen.get(p.peer);
        if (!seen || seen.key !== key) { this.emoSeen.set(p.peer, { key, at: Date.now() }); clearTimeout(this.emoTimer); this.emoTimer = setTimeout(() => this.game.inMenu && this.game.menu.view === 'friends' && this.game.menu.render(), 3100); }
        if (Date.now() - this.emoSeen.get(p.peer).at < 3000) bubble = `<span class="lu-emo">${pr.emo}</span>`;
      }
      const av = validAvatar(pr.av);
      return `<div class="lu-tag ${p.sameTab ? 'me' : ''} ${rd ? 'ready' : ''}" data-slot="${i}">${bubble}
        ${av ? `<img class="avatar lu-av" src="${av}" alt="">` : ''}
        <b>${isH ? icon('crown', 'inl') + ' ' : ''}${esc(pr.name || 'Spieler')}${p.sameTab ? ' <em>Du</em>' : ''}</b>
        <small>#${Number(pr.num) || 1} · ${esc(pr.car || '')}</small>
        <span class="lu-st">${pr.state === 'race' ? 'fährt noch' : isH ? 'Host' : rd ? '✓ Bereit' : 'Nicht bereit'}</span>
      </div>`;
    }).join('');
    const tracks = Object.entries(TRACK_LAYOUTS).filter(([, t]) => !t.custom).map(([id, t]) => `
      <button class="trk small ${id === lob.track ? 'on' : ''}" data-frtrack="${id}" ${isHost ? '' : 'disabled'}>${trackSvg(id)}<b>${t.name}</b></button>`).join('')
      + (isHost ? (this.game.save.customTracks || []).filter((t) => TRACK_LAYOUTS[t.id]).map((t) => `
      <button class="trk small ${lob.custom && this.sharedFrom === t.id && TRACK_LAYOUTS[lob.track] ? 'on' : ''}" data-frmytrack="${t.id}">${trackSvg(t.id)}<b>${esc(TRACK_LAYOUTS[t.id].name)}</b><i class="fr-own">Eigene</i></button>`).join('')
      : lob.custom && TRACK_LAYOUTS[lob.track] ? `
      <button class="trk small on" disabled>${trackSvg(lob.track)}<b>${esc(TRACK_LAYOUTS[lob.track].name)}</b><i class="fr-own">Vom Host</i></button>` : '');
    const seg = (key, opts) => `<div class="seg">${Object.entries(opts).map(([v, n]) => `<button class="${String(lob[key]) === v ? 'on' : ''}" data-frset="${key}" data-val="${v}" ${isHost ? '' : 'disabled'}>${n}</button>`).join('')}</div>`;
    const tName = TRACK_LAYOUTS[lob.track]?.name || '';
    const waiting = ps.filter((p) => p !== host && !p.presence.ready).length;
    const all = f.allReady();
    const action = isHost
      ? `<button class="btn go-btn lu-go" data-frstart ${all ? '' : 'disabled'}>${!all ? `Warte auf ${waiting} ${waiting === 1 ? 'Fahrer' : 'Fahrer'} …` : ps.length < 2 ? 'Allein starten' : `Rennen starten · ${ps.length} Fahrer`}</button>`
      : `<button class="btn go-btn lu-go ${f.myReady ? 'is-ready' : ''}" data-frready>${f.myReady ? '✓ Bereit – warte auf Host' : 'Bereit'}</button>`;
    return `
      <div class="lu-tags">${tags}</div>
      <div class="friends lobby lu">
        <button class="lu-code panel" data-frcopy title="Code kopieren">
          <span class="label">Race-Code</span><b>${esc(f.code)}</b><small>${this.copied ? '✓ Kopiert' : 'Tippen zum Kopieren'}</small>
        </button>
        <div class="lu-side panel">
          <div class="opt"><div class="label">Modus</div>${seg('fmode', { race: 'Rennen', hotlap: 'Schnellste Runde', knockout: 'Knockout' })}</div>
          <p class="lu-mode-info">${{ race: 'Wer zuerst ins Ziel kommt, gewinnt.', hotlap: 'Fahrt so viele Runden ihr wollt – die schnellste Runde gewinnt. Keine Zusammenstöße.', knockout: 'Nach jeder Runde fliegt der Letzte raus. Wer übrig bleibt, gewinnt.' }[lob.fmode || 'race']}</p>
          <div class="label">${isHost ? 'Strecke wählen' : `Strecke: ${esc(tName)} (wählt der Host)`}</div>
          <div class="fr-tracks">${tracks}</div>
          ${lob.fmode === 'hotlap' ? `<div class="opt"><div class="label">Zeit</div>${seg('dur', { 2: '2 Min', 3: '3 Min', 5: '5 Min' })}</div>`
            : lob.fmode === 'knockout' ? '' : `<div class="opt"><div class="label">Runden</div>${seg('laps', { 1: '1', 3: '3', 5: '5', 10: '10' })}</div>`}
          <div class="opt"><div class="label">Tageszeit</div>${seg('time', Object.fromEntries(Object.entries(TIMES).map(([k, v]) => [k, v.name])))}</div>
          <div class="opt"><div class="label">Wetter</div>${seg('weather', Object.fromEntries(Object.entries(WEATHER).map(([k, v]) => [k, v.name])))}</div>
        </div>
        <div class="lu-bottom">
          <button class="btn small ghost" data-frleave>Raum verlassen</button>
          ${action}
          <div class="lu-emotes">${EMOTES.map((e) => `<button data-fremo="${e}" aria-label="Emote">${e}</button>`).join('')}</div>
          <span class="lu-count">${ps.length} ${ps.length === 1 ? 'Fahrer' : 'Fahrer'} im Raum</span>
        </div>
      </div>`;
  }

  click(b, menu) {
    const d = b.dataset, f = this.game.friends;
    if ('frretry' in d) return f.retry();
    if ('frcreate' in d) return this.#run(menu, () => f.create());
    if ('frjoin' in d) return this.#run(menu, () => f.join(this.codeInput));
    if ('frleave' in d) { f.leave(); return; }
    if ('frcopy' in d) {
      const done = () => { this.copied = true; menu.render(); setTimeout(() => { this.copied = false; menu.render(); }, 1800); };
      if (navigator.share && matchMedia('(pointer: coarse)').matches) navigator.share({ title: 'Apex Rush', text: `Fahr mit mir! Race-Code: ${f.code}`, url: location.href }).catch(() => {});
      navigator.clipboard?.writeText(f.code).then(done).catch(done);
      return;
    }
    if (d.frtrack) {
      const t = TRACK_LAYOUTS[d.frtrack].theme || {};
      return f.setLobby({ track: d.frtrack, time: t.time || 'day', weather: t.weather || 'clear' });
    }
    if (d.frmytrack) {
      const t = (this.game.save.customTracks || []).find((x) => x.id === d.frmytrack);
      const L = TRACK_LAYOUTS[d.frmytrack];
      if (!t || !L) return;
      this.sharedFrom = t.id;
      return f.setLobby({ track: 'frc', custom: { name: L.name, scenery: t.scenery, points: t.points }, time: L.theme?.time || 'day', weather: L.theme?.weather || 'clear' });
    }
    if (d.frset) return f.setLobby({ [d.frset]: d.frset === 'laps' || d.frset === 'dur' ? +d.val : d.val });
    if ('frstart' in d) return f.start();
    if ('frready' in d) return f.setReady(!f.myReady);
    if (d.fremo) return f.emote(d.fremo);
  }

  async #run(menu, fn) {
    this.busy = true;
    this.error = '';
    menu.render();
    this.game.friends.endMsg = '';
    try { await fn(); } catch (e) { this.error = /Code|Verbindung|Vermittlung/.test(e?.message || '') ? e.message : 'Hat nicht geklappt. Prüf den Code und versuch es nochmal.'; }
    this.busy = false;
    menu.render();
  }

  input(e, menu) {
    if (e.target.id !== 'fr-code') return;
    const v = normalizeCode(e.target.value);
    if (v !== e.target.value) e.target.value = v;
    const was = this.codeInput.length === 5;
    this.codeInput = v;
    const btn = menu.root.querySelector('[data-frjoin]');
    if (btn) btn.disabled = this.busy || v.length !== 5;
    if (!was && v.length === 5) btn?.focus();
  }
}
