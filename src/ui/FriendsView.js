import { FOLLOWER } from '../flags.js?v=20270101133318';
import { COUPS, DIFFS } from '../chase/Coup.js?v=20270101133318';
import { validAvatar } from '../utils/avatar.js?v=20270101133318';
import { icon } from './icons.js?v=20270101133318';
import { TRACK_LAYOUTS } from '../track/TrackLayouts.js?v=20270101133318';
import { TIMES, WEATHER } from '../world/Environment.js?v=20270101133318';
import { trackSvg } from './trackSvg.js?v=20270101133318';
import { normalizeCode, EMOTES } from '../online/Friends.js?v=20270101133318';
import { esc } from './Menu.js?v=20270101133318';
import { normFriendCode, fmtFriendCode, friendStateText, friendRank } from '../online/FriendList.js?v=20270101133318';
import { friendQrSvg, openQrScanner } from './QrScan.js?v=20270101133318';

const BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const QR_ICON = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 3h8v8H3zm2 2v4h4V5zm8-2h8v8h-8zm2 2v4h4V5zM3 13h8v8H3zm2 2v4h4v-4zm8-2h3v3h-3zm3 3h2v2h-2zm2-3h3v3h-3zm-5 5h3v3h-3zm5 0h3v3h-3z"/><path d="M6 6h2v2H6zm10 0h2v2h-2zM6 16h2v2H6z"/></svg>';
const SCAN_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4M3 12h18"/></svg>';
const SPIN = '<i class="spin"></i> ';   // kleiner Lade-Kreis im Knopf
const NO_INV = 'Einladung nicht verschickt: gerade keine Verbindung. Versuch es gleich nochmal.';
const safeColor = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#888');

// Freunde-Modus im Menü: Race erstellen (Code bekommen) oder mit Code beitreten, dann Lobby.
export class FriendsView {
  constructor(game) {
    this.game = game;
    this.codeInput = '';
    this.emoSeen = new Map();   // peer -> { key, at } (wann das Emote bei mir ankam)
    this.busy = false;
    this.error = '';
    this.addInput = '';
    this.flMsg = '';
    game.friends.onChange(() => { if (game.inMenu && game.menu.view === 'friends') game.menu.render(); });
    // Enter im Code-Feld = Knopf drücken
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !game.inMenu) return;
      const id = e.target?.id, btn = id === 'fl-add' ? game.menu.root.querySelector('[data-fladd]') : id === 'fr-code' ? game.menu.root.querySelector('[data-frjoin]') : null;
      if (btn && !btn.disabled) { e.preventDefault(); btn.click(); }
    });
    // Freundesliste: Online-Punkte aktualisieren (nicht neu zeichnen, während man tippt)
    game.friendList.onChange(() => {
      if (!game.inMenu || !(game.menu.view === 'friends' || (game.menu.view === 'main' && this.partyOpen === 'invite'))) return;
      const a = document.activeElement;
      if (a && (a.id === 'fl-add' || a.id === 'fr-code')) return;
      game.menu.render();
    });
  }

  render() {
    const f = this.game.friends;
    if (this.game.friendList.newRequests && !this.reqSeen) { this.reqSeen = true; this.flTab = 'req'; }   // neue Anfrage -> gleich zeigen
    if (!this.game.friendList.newRequests) this.reqSeen = false;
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
            <b>Zusammen spielen</b>
            <p>Such dir aus, was ihr spielt. Dann lädst du deine Freunde mit einem Tipp ein.</p>
            <div class="fr-modes">${[['race', '🏁', 'Rennen'], ['coup', '💰', 'Coup zu zweit'], ['life', '🏙️', 'Freies Leben'], ['street', '🌙', 'Midnight Drift'], ['knockout', '🥊', 'Knockout']].map(([m, ic, n]) => `<button data-frplay="${m}" ${this.busy ? 'disabled' : ''}><i>${ic}</i>${this.busy === 'create' && this.playMode === m ? SPIN : ''}${n}</button>`).join('')}</div>
          </div>
          <div class="fr-card panel">
            <div class="fr-big">${icon('key')}</div>
            <b>Beitreten</b>
            <p>Gib den Code von deinem Freund ein.</p>
            <input id="fr-code" class="fr-code-in" maxlength="5" placeholder="CODE" value="${esc(this.codeInput)}" autocomplete="off" autocapitalize="characters" spellcheck="false">
            <button class="btn cyan" data-frjoin ${this.busy || this.codeInput.length !== 5 ? 'disabled' : ''}>${this.busy === 'join' ? SPIN + 'Verbinde …' : 'Beitreten'}</button>
          </div>
        </div>
        ${this.error || f.endMsg ? `<div class="fr-error">${esc(this.error || f.endMsg)}</div>` : ''}
        ${this.#friendList(false)}
        <p class="muted fr-note">${f.mode === 'lan'
          ? `${icon('wifi', 'inl')} WLAN-Modus: ohne Anmeldung. Alle müssen im selben WLAN sein und das Spiel über <b>${esc(location.host)}</b> öffnen.`
          : f.mode === 'p2p'
          ? `${icon('globe', 'inl')} Online ohne Anmeldung: Wer das Race erstellt, ist der Server. <b>Alle müssen denselben Link benutzen:</b> hyrovd.github.io/gp-neon – und vorher die Seite neu laden. Der Host lässt das Spiel offen, bis alle fertig sind.`
          : 'Alle brauchen den claude.ai-Link des Spiels und ein claude.ai-Konto.'} Jeder fährt mit seinem eigenen Auto.</p>
      </div>`;
    return head + this.#lobby(f);
  }

  // Autos für die Lobby-Aufstellung: ich in der Mitte, Freunde links/rechts, freie Plätze mit "+"
  // main = Startseite: auch ohne Raum (nur ich + freie Plätze), 3 Plätze statt 4
  lineup(main = false) {
    const f = this.game.friends;
    if (!f.inRoom && !main) return null;
    const ps = f.inRoom ? f.players() : [this.#fakeMe()];
    if (!ps.some((p) => p.sameTab)) ps.unshift(this.#fakeMe());
    const n = Math.min(8, Math.max(main ? 3 : 4, ps.length + 1));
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
      return { own: p.sameTab, key: p.peer, livery: { primary: safeColor(c.primary), secondary: safeColor(c.secondary), accent: safeColor(c.accent) },
        num: Math.max(1, Math.min(99, Math.round(Number(p.presence.num) || 1))), text: String(p.presence.name || '').slice(0, 16), me: p.sameTab };
    });
  }

  // ich selbst, solange ich in keinem Raum bin (für die Startseite)
  #fakeMe() {
    const g = this.game, info = g.playerCarInfo(), c = info.livery || info.colors;
    return { peer: 'me', sameTab: true, presence: { v: 1, name: String(g.save.profile.name || 'Rookie').slice(0, 16), car: String(info.name || '').slice(0, 18),
      num: g.save.profile.number, colors: { primary: c.primary, secondary: c.secondary, accent: c.accent }, av: validAvatar(g.save.profile.avatar) || null } };
  }

  // Startseite: Party wie in Fortnite (Autos + Namensschilder + "+"), Einladen-Fenster
  mainParty(home = false) {   // home = neue Startseite: keine Autos aufgestellt, also auch keine Schilder
    const f = this.game.friends;
    const tags = home ? '' : this.#tags(f, true);
    const n = f.inRoom ? f.players().length : 1;
    return `<div class="lu-tags">${tags}</div>
      ${f.inRoom ? `<div class="party-bar"><button class="pb-code" data-frcopy title="Code kopieren">Lobby <b>${esc(f.code)}</b> <small>${this.copied ? '✓ kopiert' : 'kopieren'}</small></button><span>· ${n} Fahrer</span><button class="btn small ghost" data-frleave>Verlassen</button></div>` : ''}
      ${this.partyOpen === 'settings' && f.inRoom ? `<div class="party-pop panel pp-set">
        <div class="pp-head"><b>${f.isHost ? 'Race einstellen' : 'Race vom Host'}</b><button class="icon-btn" data-partyclose aria-label="Schließen">×</button></div>
        ${this.#settings(f)}
      </div>` : this.partyOpen === 'invite' ? `<div class="party-pop panel">
        <div class="pp-head"><b>Freunde einladen</b><button class="icon-btn" data-partyclose aria-label="Schließen">×</button></div>
        ${this.partyBusy ? `<p class="pp-busy">${SPIN}Lobby wird erstellt … (bis 40 s)</p>`
          : f.inRoom ? `<button class="pp-code" data-frcopy title="Code kopieren"><small>Race-Code für deine Freunde</small><b>${esc(f.code)}</b><small>${this.copied ? '✓ Kopiert' : 'Tippen zum Kopieren'}</small></button>`
          : `<button class="btn cyan pp-create" data-partycreate>🏁 Code erstellen <small>ohne jemanden einzuladen</small></button>`}
        ${this.error ? `<div class="fr-error">${esc(this.error)}</div>` : ''}
        ${this.#friendList(true)}
      </div>` : ''}`;
  }

  // Startseite in einer Lobby mit Freunden: was der Host ausgewählt hat + Bereit/Start
  mainRace() {
    const f = this.game.friends, lob = f.lobby || {}, L = TRACK_LAYOUTS[lob.track];
    if (lob.fmode === 'coup') { const c = COUPS[(lob.coup || 1) - 1], d = DIFFS[lob.diff ?? 1]; return `<div class="party-race"><button class="pr-card ${this.partyOpen === 'settings' ? 'on' : ''}" data-partyset title="${f.isHost ? 'Modus ändern' : 'Einstellungen ansehen'}"><span class="pr-map pr-coup">${c.icon}</span><span class="pr-txt"><small>Coup zu zweit</small><b>${c.name}</b><em>${d.icon} ${d.name} · Apex City</em></span><span class="pr-edit">${f.isHost ? '✎ Ändern' : 'Host wählt'}</span></button>${this.#action(f)}</div>`; }
    if (lob.fmode === 'street') return `<div class="party-race"><button class="pr-card ${this.partyOpen === 'settings' ? 'on' : ''}" data-partyset title="${f.isHost ? 'Modus ändern' : 'Einstellungen ansehen'}"><span class="pr-map pr-coup">🌙</span><span class="pr-txt"><small>Midnight Drift zu zweit</small><b>${lob.stype === 'drift' ? 'Drift-Duell' : 'Straßenrennen'}</b><em>${{ berg: 'Bergstraße', hafen: 'Hafen' }[lob.splace] || 'Neon-Viertel'} · 1 gegen 1</em></span><span class="pr-edit">${f.isHost ? '✎ Ändern' : 'Host wählt'}</span></button>${this.#action(f)}</div>`;
    if (lob.fmode === 'life') { const fc = lob.city === 'follower'; return `<div class="party-race"><button class="pr-card ${this.partyOpen === 'settings' ? 'on' : ''}" data-partyset title="${f.isHost ? 'Modus ändern' : 'Einstellungen ansehen'}"><span class="pr-map pr-coup">${fc ? '🏝️' : '🌆'}</span><span class="pr-txt"><small>Freies Leben zu zweit</small><b>${fc ? 'Follower City' : 'Apex City'}</b><em>${fc ? 'mit Skipark' : 'Häuser, Autos, Hubschrauber'}</em></span><span class="pr-edit">${f.isHost ? '✎ Ändern' : 'Host wählt'}</span></button>${this.#action(f)}</div>`; }
    const mode = { race: 'Rennen', hotlap: 'Schnellste Runde', knockout: 'Knockout' }[lob.fmode || 'race'];
    const det = [lob.fmode === 'hotlap' ? `${lob.dur || 3} Min` : lob.fmode === 'knockout' ? 'bis einer übrig ist' : `${lob.laps || 3} ${lob.laps === 1 ? 'Runde' : 'Runden'}`,
      TIMES[lob.time]?.name, WEATHER[lob.weather]?.name].filter(Boolean).join(' · ');
    return `<div class="party-race">
      <button class="pr-card ${this.partyOpen === 'settings' ? 'on' : ''}" data-partyset title="${f.isHost ? 'Strecke und Modus ändern' : 'Einstellungen ansehen'}">
        <span class="pr-map">${L ? trackSvg(lob.track) : ''}</span>
        <span class="pr-txt"><small>${esc(mode)}</small><b>${esc(L?.name || '')}</b><em>${esc(det)}</em></span>
        <span class="pr-edit">${f.isHost ? '✎ Ändern' : 'Host wählt'}</span>
      </button>
      ${this.#action(f)}
    </div>`;
  }

  #tags(f, main = false) {
    if (main) this.lineup();   // Plätze zuerst berechnen, sonst fehlen die Schilder beim ersten Mal
    const host = f.inRoom ? f.host() : null;
    return (this.slotPeers || []).map((p, i) => {
      if (!p) return `<button class="lu-tag lu-plus" data-slot="${i}" data-partyopen title="Freunde einladen"><i>+</i><small>Einladen</small></button>`;
      const pr = p.presence, isH = p === host, rd = isH || pr.ready;
      // Emote-Blase 3 Sekunden zeigen
      let bubble = '';
      if (EMOTES.includes(pr.emo)) {
        const key = `${pr.emo}|${pr.emoT}`, seen = this.emoSeen.get(p.peer);
        if (!seen || seen.key !== key) { this.emoSeen.set(p.peer, { key, at: Date.now() }); clearTimeout(this.emoTimer); this.emoTimer = setTimeout(() => this.game.inMenu && this.game.menu.view === 'friends' && this.game.menu.render(), 3100); }
        if (Date.now() - this.emoSeen.get(p.peer).at < 3000) bubble = `<span class="lu-emo">${pr.emo}</span>`;
      }
      const av = validAvatar(pr.av);
      // Fremder aus der Lobby: per Knopf als Freund anfragen
      const fl = this.game.friendList, fc = /^[A-Z0-9]{6}$/.test(pr.fc || '') ? pr.fc : null;
      this.reqSent ||= new Map();
      const addBtn = p.sameTab || !fc || fc === fl.myCode ? ''
        : fl.isFriend(fc) ? `<span class="lu-fr is">${this.reqSent.has(fc) ? '✓ Angefragt' : '✓ Freund'}</span>`
        : `<button class="lu-fr" data-frreq="${fc}" data-frname="${esc(String(pr.name || ''))}">+ Freund</button>`;
      return `<div class="lu-tag ${p.sameTab ? 'me' : ''} ${rd ? 'ready' : ''}" data-slot="${i}">${bubble}
        ${av ? `<img class="avatar lu-av" src="${av}" alt="">` : ''}
        <b>${isH ? icon('crown', 'inl') + ' ' : ''}${esc(pr.name || 'Spieler')}${p.sameTab ? ' <em>Du</em>' : ''}</b>
        <small>#${Number(pr.num) || 1} · ${esc(pr.car || '')}</small>
        ${main && !f.inRoom ? '' : `<span class="lu-st">${pr.state === 'race' ? 'fährt noch' : isH ? 'Host' : rd ? '✓ Bereit' : 'Nicht bereit'}</span>`}
        ${addBtn}
      </div>`;
    }).join('');
  }


  // Lobby-Einstellungen (nur der Host kann sie ändern, alle sehen sie)
  #settings(f) {
    const isHost = f.isHost, lob = f.lobby || {};
    const tracks = Object.entries(TRACK_LAYOUTS).filter(([id, t]) => !t.custom && (FOLLOWER || id !== 'followerCity')).map(([id, t]) => `
      <button class="trk small ${id === lob.track ? 'on' : ''}" data-frtrack="${id}" ${isHost ? '' : 'disabled'}>${trackSvg(id)}<b>${t.name}</b></button>`).join('')
      + (isHost ? (this.game.save.customTracks || []).filter((t) => TRACK_LAYOUTS[t.id]).map((t) => `
      <button class="trk small ${lob.custom && this.sharedFrom === t.id && TRACK_LAYOUTS[lob.track] ? 'on' : ''}" data-frmytrack="${t.id}">${trackSvg(t.id)}<b>${esc(TRACK_LAYOUTS[t.id].name)}</b><i class="fr-own">Eigene</i></button>`).join('')
      : lob.custom && TRACK_LAYOUTS[lob.track] ? `
      <button class="trk small on" disabled>${trackSvg(lob.track)}<b>${esc(TRACK_LAYOUTS[lob.track].name)}</b><i class="fr-own">Vom Host</i></button>` : '');
    const seg = (key, opts) => `<div class="seg">${Object.entries(opts).map(([v, n]) => `<button class="${String(lob[key]) === v ? 'on' : ''}" data-frset="${key}" data-val="${v}" ${isHost ? '' : 'disabled'}>${n}</button>`).join('')}</div>`;
    const tName = TRACK_LAYOUTS[lob.track]?.name || '';
    return `
          <div class="opt"><div class="label">Modus</div>${seg('fmode', { race: 'Rennen', hotlap: 'Schnellste Runde', knockout: 'Knockout', coup: '💰 Coup zu zweit', life: '🏙️ Freies Leben zu zweit', street: '🌙 Midnight Drift' })}</div>
          <p class="lu-mode-info">${{ race: 'Wer zuerst ins Ziel kommt, gewinnt.', hotlap: 'Fahrt so viele Runden ihr wollt – die schnellste Runde gewinnt. Keine Zusammenstöße.', knockout: 'Nach jeder Runde fliegt der Letzte raus. Wer übrig bleibt, gewinnt.', coup: 'Raubt zusammen aus: Einer lenkt den Wachmann ab, der andere holt die Beute. Genau 2 Spieler. Jeder bekommt die volle Beute!', life: 'Keine Polizei, keine Zeit. Fahrt zusammen herum, geht in Häuser und fahrt Ski. Genau 2 Spieler.', street: 'Straßenrennen 1 gegen 1 durch die Nacht. Die Strecke ist jedes Mal neu. Genau 2 Spieler.' }[lob.fmode || 'race']}</p>
          ${lob.fmode === 'street' ? `<div class="opt"><div class="label">Rennen</div>${seg('stype', { race: '🏁 Erster im Ziel', drift: '💨 Mehr Drift-Punkte' })}</div><div class="opt"><div class="label">Strecke</div>${seg('splace', { neon: '🌃 Neon-Viertel', berg: '⛰️ Bergstraße', hafen: '🚢 Hafen' })}</div>` : lob.fmode === 'life' ? `<div class="opt"><div class="label">Stadt</div>${seg('city', { big: '🌆 Apex City', ...(FOLLOWER ? { follower: '🏝️ Follower City' } : {}) })}</div>` : lob.fmode === 'coup' ? `<div class="opt"><div class="label">Ziel</div>${seg('coup', Object.fromEntries(COUPS.map((c, i) => [i + 1, c]).filter(([n]) => !isHost || n <= (this.game.save.pursuit?.coup || 1)).map(([n, c]) => [n, `${c.icon} ${c.name}`])))}</div>
          <div class="opt"><div class="label">Level</div>${seg('diff', Object.fromEntries(DIFFS.map((d, i) => [i, `${d.icon} ${d.name}`])))}</div>` : `<div class="label">${isHost ? 'Strecke wählen' : `Strecke: ${esc(tName)} (wählt der Host)`}</div>
          <div class="fr-tracks">${tracks}</div>
          ${lob.fmode === 'hotlap' ? `<div class="opt"><div class="label">Zeit</div>${seg('dur', { 2: '2 Min', 3: '3 Min', 5: '5 Min' })}</div>`
            : lob.fmode === 'knockout' ? '' : `<div class="opt"><div class="label">Runden</div>${seg('laps', { 1: '1', 3: '3', 5: '5', 10: '10' })}</div>`}
          <div class="opt"><div class="label">Tageszeit</div>${seg('time', Object.fromEntries(Object.entries(TIMES).map(([k, v]) => [k, v.name])))}</div>
          <div class="opt"><div class="label">Wetter</div>${seg('weather', Object.fromEntries(Object.entries(WEATHER).map(([k, v]) => [k, v.name])))}</div>`}`;
  }

  // Großer Knopf: Host startet, die anderen drücken "Bereit"
  #action(f) {
    const ps = f.players(), host = f.host(), isHost = f.isHost;
    const waiting = ps.filter((p) => p !== host && !p.presence.ready).length;
    const all = f.allReady();
    if (isHost && ['coup', 'life', 'street'].includes((f.lobby || {}).fmode) && ps.length !== 2) return `<button class="btn go-btn lu-go" disabled>${ps.length < 2 ? 'Lade einen Freund ein' : 'Nur für 2 Spieler'}</button>`;
    const action = isHost
      ? `<button class="btn go-btn lu-go" data-frstart ${all ? '' : 'disabled'}>${!all ? `Warte auf ${waiting} ${waiting === 1 ? 'Fahrer' : 'Fahrer'} …` : ps.length < 2 ? 'Allein starten' : (f.lobby || {}).fmode === 'coup' ? 'Coup starten' : (f.lobby || {}).fmode === 'life' ? 'Zusammen losfahren' : (f.lobby || {}).fmode === 'street' ? 'Rennen starten' : `Rennen starten · ${ps.length} Fahrer`}</button>`
      : `<button class="btn go-btn lu-go ${f.myReady ? 'is-ready' : ''}" data-frready>${f.myReady ? '✓ Bereit – warte auf Host' : 'Bereit'}</button>`;
    return action;
  }

  #lobby(f) {
    const ps = f.players(), host = f.host(), isHost = f.isHost;
    const lob = f.lobby || {};
    this.lineup();
    const tags = this.#tags(f);
    const action = this.#action(f);
    return `
      <div class="lu-tags">${tags}</div>
      <div class="friends lobby lu">
        <button class="lu-code panel" data-frcopy title="Code kopieren">
          <span class="label">Race-Code</span><b>${esc(f.code)}</b><small>${this.copied ? '✓ Kopiert' : 'Tippen zum Kopieren'}</small>
        </button>
        <div class="lu-side panel ${this.sideTab === 'friends' ? 'is-fl' : ''}">
          <div class="lu-tabs">
            <button class="${this.sideTab !== 'friends' ? 'on' : ''}" data-frtab="race">Einstellungen</button>
            <button class="${this.sideTab === 'friends' ? 'on' : ''}" data-frtab="friends">Freunde${this.game.friendList.onlineCount ? ` <i class="fl-dot inl"></i>${this.game.friendList.onlineCount}` : ''}</button>
          </div>
          ${this.sideTab === 'friends' ? this.#friendList(true) : this.#settings(f)}
        </div>
        <div class="lu-bottom">
          <button class="btn small ghost" data-frleave>Raum verlassen</button>
          ${action}
          <div class="lu-emotes">${EMOTES.map((e) => `<button data-fremo="${e}" aria-label="Emote">${e}</button>`).join('')}</div>
          <span class="lu-count">${ps.length} ${ps.length === 1 ? 'Fahrer' : 'Fahrer'} im Raum</span>
        </div>
      </div>`;
  }

  // Freundesliste (eigener Code, hinzufügen, wer ist online)
  #friendList(inLobby = false) {
    const fl = this.game.friendList, list = [...fl.friends], room = this.game.friends;
    this.sentInv ||= new Map();
    list.sort((a, b) => fl.isOnline(b.code) - fl.isOnline(a.code) || (a.name || a.code).localeCompare(b.name || b.code));
    const rows = list.map((fr) => {
      const on = fl.isOnline(fr.code), st = fl.info(fr.code);
      const canJoin = on && st?.state === 'room' && st.room;
      const rk = friendRank(st);
      return `<div class="fl-row ${on ? 'on' : ''}">
        <i class="fl-dot"></i>
        <button class="fl-who" data-flprof="${fr.code}" title="Profil ansehen">${validAvatar(st?.pf?.av) ? `<img class="avatar fl-av" src="${st.pf.av}" alt="">` : ''}<span><b>${esc(fr.name || 'Neuer Freund')}${rk ? ` <em class="fl-rank" style="--rk:${rk.color}">${esc(rk.name)}</em>` : ''}</b><small>${on ? esc(friendStateText(st)) : fl.requestsOut.some((q) => q.code === fr.code && q.state === 'wait') ? 'Anfrage gesendet' : 'offline'} · ${fmtFriendCode(fr.code)}</small></span></button>
        ${inLobby ? (on && (!room.inRoom || st?.room !== room.code) ? (Date.now() - (this.sentInv.get(fr.code) || 0) < 20000
            ? '<button class="btn small ghost" disabled>✓ Eingeladen</button>' : `<button class="btn small cyan" data-flinv="${fr.code}">Einladen</button>`) : '')
          : canJoin ? `<button class="btn small cyan" data-fljoin="${st.room}">Beitreten</button>` : on ? `<button class="btn small" data-flinv="${fr.code}">Einladen</button>` : ''}
        <button class="icon-btn fl-rm" data-flrm="${fr.code}" aria-label="Entfernen" title="Entfernen">×</button>
      </div>`;
    }).join('');
    const mine = `
        <div class="fl-me">
          <div class="fl-mine">
            <button class="fl-mycode" data-flcopy title="Code kopieren"><span class="label">Dein Freundes-Code</span><b>${fmtFriendCode(fl.myCode)}</b><small>${this.flCopied ? '✓ Kopiert' : 'Tippen zum Kopieren'}</small></button>
            <button class="fl-qrbtn ${this.showQr ? 'on' : ''}" data-flqr title="Meinen QR-Code zeigen">${QR_ICON}<small>${this.showQr ? 'Zu' : 'QR-Code'}</small></button>
          </div>
          ${this.showQr ? `<div class="fl-qr">${friendQrSvg(fl.myCode)}<p>Dein Freund scannt das mit <b>Scannen</b> im Spiel – oder einfach mit der Handy-Kamera.</p></div>` : ''}
          <div class="fl-add">
            <input id="fl-add" maxlength="7" placeholder="Code vom Freund" value="${esc(this.addInput)}" autocomplete="off" autocapitalize="characters" spellcheck="false">
            <button class="btn small" data-fladd ${normFriendCode(this.addInput).length === 6 ? '' : 'disabled'}>Hinzufügen</button>
            <button class="btn small cyan fl-scan" data-flscan title="QR-Code vom Freund scannen">${SCAN_ICON} Scannen</button>
          </div>
        </div>`;
    return `
      <div class="fl ${inLobby ? 'fl-lobby' : 'panel'}">
        <div class="fl-head">
          <b>Freundesliste</b>
          <span class="muted">${!fl.connected ? `${SPIN}Verbinde …` : fl.friends.length ? `${fl.onlineCount} von ${fl.friends.length} online` : ''}</span>
        </div>
        ${list.length ? '' : mine}
        ${this.flMsg ? `<div class="fr-error ${this.flOk ? 'ok' : ''}">${esc(this.flMsg)}</div>` : ''}
        ${this.profile ? this.#profileCard(this.profile, inLobby) : ''}
        <div class="lu-tabs fl-tabs">
          <button class="${this.flTab !== 'req' ? 'on' : ''}" data-fltab="list">Freunde</button>
          <button class="${this.flTab === 'req' ? 'on' : ''}" data-fltab="req">Anfragen${fl.newRequests ? ` <em class="nbadge">${fl.newRequests}</em>` : ''}</button>
        </div>
        ${this.flTab === 'req' ? this.#requests(fl) : rows || '<p class="muted fl-empty">Noch keine Freunde. Schick deinen Code an Freunde und trag ihren Code ein – dann siehst du, wann sie online sind.</p>'}
        ${list.length ? `<div class="label fl-more">Neuen Freund hinzufügen</div>${mine}` : ''}
        ${inLobby ? '' : `<p class="muted fl-note">Wer deinen Code hat, sieht, ob du online bist, sieht dein Spiel-Profil und kann dich einladen. Trägst du einen Code ein, bekommt dein Freund eine Anfrage und kann sie annehmen. Läuft verschlüsselt über öffentliche Nachrichten-Server.</p>`}
      </div>`;
  }

  // Bereich "Anfragen": bekommen (annehmen/ablehnen) und gesendet (wartet/angenommen)
  #requests(fl) {
    const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'gerade eben' : m < 60 ? `vor ${m} Min.` : m < 1440 ? `vor ${Math.round(m / 60)} Std.` : `vor ${Math.round(m / 1440)} T.`; };
    const inn = fl.requestsIn.map((r) => `<div class="fl-row rq"><span class="fl-who"><span><b>${esc(r.name || 'Jemand')}</b><small>${fmtFriendCode(r.code)} · ${ago(r.at)}</small></span></span>
      <button class="btn small cyan" data-rqyes="${r.code}">Annehmen</button><button class="btn small ghost" data-rqno="${r.code}">Ablehnen</button></div>`).join('');
    const ST = { wait: ['wartet auf Antwort', ''], yes: ['✓ angenommen', 'ok'], no: ['abgelehnt', 'bad'] };
    const out = fl.requestsOut.map((r) => { const [t, c] = ST[r.state] || ST.wait, f = fl.friends.find((x) => x.code === r.code); return `<div class="fl-row rq"><span class="fl-who"><span><b>${esc(f?.name || r.name || fmtFriendCode(r.code))}</b><small>${fmtFriendCode(r.code)} · ${ago(r.at)}</small></span></span>
      <em class="rq-st ${c}">${t}</em>${r.state === 'wait' ? `<button class="btn small ghost" data-rqdel="${r.code}">Zurückziehen</button>` : `<button class="icon-btn fl-rm" data-rqdel="${r.code}" aria-label="Aus der Liste nehmen">×</button>`}</div>`; }).join('');
    return `<div class="label">Bekommen</div>${inn || '<p class="muted fl-empty">Keine neuen Anfragen.</p>'}
      <div class="label">Gesendet</div>${out || '<p class="muted fl-empty">Du hast noch keine Anfrage geschickt. Trag oben den Code von einem Freund ein.</p>'}`;
  }

  // Profil eines Freundes (kommt mit seinem Status)
  #profileCard(code, inLobby) {
    const fl = this.game.friendList, fr = fl.friends.find((f) => f.code === code);
    if (!fr) { this.profile = null; return ''; }
    const st = fl.info(code), pf = st?.pf, on = fl.isOnline(code), rk = friendRank(st);
    const av = validAvatar(pf?.av);
    const c = pf?.c || ['#555555', '#333333', '#888888'];
    const room = this.game.friends;
    const stat = (v, l) => `<div><b>${v}</b><small>${l}</small></div>`;
    return `<div class="fl-prof panel">
      <button class="icon-btn fl-prof-x" data-flprofx aria-label="Schließen">×</button>
      <div class="fl-prof-head">
        ${av ? `<img class="avatar fl-prof-av" src="${av}" alt="">` : `<span class="fl-prof-av ph">${esc((fr.name || '?').slice(0, 1).toUpperCase())}</span>`}
        <div><b>${esc(st?.name || fr.name || 'Neuer Freund')}</b>
          <small><i class="fl-pd ${on ? 'on' : ''}"></i> ${on ? esc(friendStateText(st)) : st ? 'offline' : 'noch nie online gesehen'}</small>
          ${pf ? `<span class="fl-prof-tags"><em>Level ${pf.lv}</em>${rk ? `<em class="fl-rank" style="--rk:${rk.color}">${esc(rk.name)}</em>` : ''}<em>#${pf.num}</em></span>` : ''}</div>
      </div>
      ${pf ? `<div class="fl-prof-car"><span class="fl-swatch" style="--a:${c[0]};--b:${c[1]};--c:${c[2]}"></span><span>${esc(pf.car || 'Auto')}</span></div>
      <div class="fl-prof-stats">${stat(pf.s.races, 'Rennen')}${stat(pf.s.wins, 'Siege')}${stat(pf.s.pod, 'Podien')}${stat(pf.s.km.toLocaleString('de-DE'), 'km')}${stat(pf.s.top ? pf.s.top + ' km/h' : '–', 'Topspeed')}${stat(pf.pl ? 'Level ' + pf.pl : '–', 'Verfolgung')}</div>`
        : `<p class="muted">Das Profil erscheint, sobald ${esc(fr.name || 'dein Freund')} das Spiel einmal offen hat.</p>`}
      <div class="fl-prof-foot"><small>Code ${fmtFriendCode(code)}</small>
        ${on && st?.state === 'room' && st.room && st.room !== room.code ? `<button class="btn small cyan" data-fljoin="${st.room}">Beitreten</button>` : ''}
        ${on ? `<button class="btn small cyan" data-flinv="${code}">Einladen</button>` : ''}
        <button class="btn small ghost" data-flrm="${code}">Entfernen</button></div>
    </div>`;
  }

  // von der Einladungs-Meldung: direkt mit Code beitreten
  joinCode(code, menu) {
    this.codeInput = code = normalizeCode(code);
    // force: eine Einladung gilt auch, wenn gerade noch etwas anderes verbindet (das wird dann abgebrochen)
    return this.#run(menu, async () => { await this.game.friends.ready; await this.game.friends.join(code); }, 'join', true);
  }

  click(b, menu) {
    const d = b.dataset, f = this.game.friends, fl = this.game.friendList;
    if ('fladd' in d) {
      try {
        const code = normFriendCode(this.addInput);
        fl.add(this.addInput); this.addInput = '';
        this.flMsg = `✓ ${fmtFriendCode(code)} – Anfrage gesendet! Unter „Anfragen“ siehst du, ob sie angenommen wurde.`; this.flOk = true;
        clearTimeout(this.flMsgT);
        this.flMsgT = setTimeout(() => { if (this.flOk) { this.flMsg = ''; this.flOk = false; if (this.game.inMenu) menu.render(); } }, 8000);
      } catch (e) { this.flMsg = e.message; this.flOk = false; }
      return menu.render();
    }
    if (d.fltab) { this.flTab = d.fltab; return menu.render(); }
    if (d.rqyes) { try { fl.answer(d.rqyes, true); this.flMsg = ''; } catch (e) { this.flMsg = e.message; this.flOk = false; } return menu.render(); }
    if (d.rqno) { fl.answer(d.rqno, false); return menu.render(); }
    if (d.rqdel) { fl.withdraw(d.rqdel); return menu.render(); }
    if (d.flprof) { this.profile = this.profile === d.flprof ? null : d.flprof; return menu.render(); }
    if ('flprofx' in d) { this.profile = null; return menu.render(); }
    if (d.frtab) { this.sideTab = d.frtab; return menu.render(); }
    if ('partyopen' in d) {
      if (menu.view === 'friends') { this.sideTab = 'friends'; return menu.render(); }
      this.partyOpen = 'invite'; this.error = ''; return menu.render();
    }
    if ('partyclose' in d) { this.partyOpen = false; return menu.render(); }
    if ('partycreate' in d) {
      if (this.partyBusy || f.inRoom) return;
      if (!f.available) { this.error = 'Freunde-Dienst noch nicht bereit – kurz warten und nochmal versuchen.'; return menu.render(); }
      this.partyBusy = true; this.error = ''; menu.render();
      f.create().catch((e) => { if (!e?.cancelled) this.error = 'Lobby konnte nicht erstellt werden. Versuch es nochmal.'; })
        .finally(() => { this.partyBusy = false; if (this.game.inMenu) menu.render(); });
      return;
    }
    if ('partyset' in d) { this.partyOpen = this.partyOpen === 'settings' ? false : 'settings'; return menu.render(); }
    if ('flqr' in d) { this.showQr = !this.showQr; return menu.render(); }
    if ('flscan' in d) {
      openQrScanner((code) => {
        try { fl.add(code); this.flMsg = `✓ Freund ${fmtFriendCode(code)} hinzugefügt!`; this.flOk = true; this.game.audio?.invite?.(); }
        catch (e) { this.flMsg = e.message; this.flOk = false; }
        if (this.game.inMenu && menu.view === 'friends') menu.render();
        clearTimeout(this.flMsgT);
        this.flMsgT = setTimeout(() => { if (this.flOk) { this.flMsg = ''; this.flOk = false; if (this.game.inMenu && menu.view === 'friends') menu.render(); } }, 5000);
      });
      return;
    }
    if (d.frreq) {
      // ich trage ihn ein und er bekommt eine Anfrage zum Annehmen
      try { fl.add(d.frreq, d.frname); } catch {}
      this.reqSent ||= new Map();
      this.reqSent.set(d.frreq, Date.now());
      f.friendRequest(d.frreq);
      return menu.render();
    }
    if (d.flrm) { fl.remove(d.flrm); if (this.profile === d.flrm) this.profile = null; return menu.render(); }
    if (d.fljoin) return this.joinCode(d.fljoin, menu);
    if (d.flinv) {
      this.sentInv ||= new Map();
      const code = d.flinv;
      const send = () => {
        this.sentInv.set(code, Date.now());
        fl.sendInvite(code, f.code, f.lobby?.fmode).catch(() => false).then((ok) => {
          if (ok) { if (this.flMsg === NO_INV) this.flMsg = ''; return; }
          this.sentInv.delete(code); this.flMsg = NO_INV; this.flOk = false;
          if (this.game.inMenu) menu.render();
        });
        menu.render();
        setTimeout(() => this.game.inMenu && menu.render(), 20500);
      };
      if (f.inRoom) return send();
      // noch keine Lobby: automatisch eine erstellen, dann einladen
      if (this.partyBusy) return;
      if (!f.available) { this.error = 'Freunde-Dienst noch nicht bereit – kurz warten und nochmal versuchen.'; return menu.render(); }
      this.partyBusy = true; this.error = ''; menu.render();
      f.create().then(send, (e) => { if (!e?.cancelled) this.error = 'Lobby konnte nicht erstellt werden. Versuch es nochmal.'; })
        .finally(() => { this.partyBusy = false; if (this.game.inMenu) menu.render(); });
      return;
    }
    if ('flcopy' in d) {
      const done = () => { this.flCopied = true; menu.render(); setTimeout(() => { this.flCopied = false; menu.render(); }, 1800); };
      const txt = fmtFriendCode(fl.myCode);
      if (navigator.share && matchMedia('(pointer: coarse)').matches) navigator.share({ title: 'Apex Rush', text: `Füg mich in Apex Rush als Freund hinzu! Mein Freundes-Code: ${txt}`, url: location.href }).catch(() => {});
      navigator.clipboard?.writeText(txt).then(done).catch(done);
      return;
    }
    if ('frretry' in d) return f.retry();
    if (d.frplay) { this.playMode = d.frplay; return this.openFor({ fmode: d.frplay }, menu); }
    if ('frcreate' in d) return this.#run(menu, () => f.create(), 'create');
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
    if (d.frset) return f.setLobby({ [d.frset]: ['laps', 'dur', 'coup', 'diff'].includes(d.frset) ? +d.val : d.val });
    if ('frstart' in d) return f.start();
    if ('frready' in d) return f.setReady(!f.myReady);
    if (d.fremo) return f.emote(d.fremo);
  }

  // Direkt aus einem Spielmodus: Lobby erstellen, Modus einstellen, Freunde zum Einladen zeigen
  openFor(lobby, menu) {
    const f = this.game.friends; this.sideTab = 'friends'; this.game.openMenu('friends');
    if (!f.available) return; if (f.inRoom) { if (f.isHost) f.setLobby(lobby); return; }
    this.#run(menu, async () => { await f.create(lobby); }, 'create');
  }

  async #run(menu, fn, what = 'join', force = false) {
    if (this.busy && !force) return false;
    const n = this.runN = (this.runN || 0) + 1;
    let ok = false;
    this.busy = what;
    this.error = '';
    menu.render();
    this.game.friends.endMsg = '';
    try { await fn(); ok = true; } catch (e) { if (n === this.runN && !e?.cancelled) this.error = /Code|Verbindung|Vermittlung/.test(e?.message || '') ? e.message : 'Hat nicht geklappt. Prüf den Code und versuch es nochmal.'; }
    if (n !== this.runN) return false;   // inzwischen läuft ein neuerer Versuch
    this.busy = false;
    menu.render();
    return ok;
  }

  input(e, menu) {
    if (e.target.id === 'fl-add') {
      const v = e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 7);
      if (v !== e.target.value) e.target.value = v;
      this.addInput = v;
      const btn = menu.root.querySelector('[data-fladd]');
      if (btn) btn.disabled = normFriendCode(v).length !== 6;
      return;
    }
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
