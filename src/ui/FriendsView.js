import { icon } from './icons.js';
import { TRACK_LAYOUTS } from '../track/TrackLayouts.js';
import { TIMES, WEATHER } from '../world/Environment.js';
import { trackSvg } from './trackSvg.js';
import { normalizeCode } from '../online/Friends.js';
import { esc } from './Menu.js';

const BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const safeColor = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#888');

// Freunde-Modus im Menü: Race erstellen (Code bekommen) oder mit Code beitreten, dann Lobby.
export class FriendsView {
  constructor(game) {
    this.game = game;
    this.codeInput = '';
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
            <button class="btn cyan" data-frjoin ${this.busy || this.codeInput.length !== 5 ? 'disabled' : ''}>Beitreten</button>
          </div>
        </div>
        ${this.error || f.endMsg ? `<div class="fr-error">${esc(this.error || f.endMsg)}</div>` : ''}
        <p class="muted fr-note">${f.mode === 'lan'
          ? `${icon('wifi', 'inl')} WLAN-Modus: ohne Anmeldung. Alle müssen im selben WLAN sein und das Spiel über <b>${esc(location.host)}</b> öffnen.`
          : f.mode === 'p2p'
          ? `${icon('globe', 'inl')} Online ohne Anmeldung: Wer das Race erstellt, ist der Server. Lass das Spiel beim Host offen, bis alle fertig sind.`
          : 'Alle brauchen den claude.ai-Link des Spiels und ein claude.ai-Konto.'} Jeder fährt mit seinem eigenen Auto.</p>
      </div>`;
    return head + this.#lobby(f);
  }

  #lobby(f) {
    const ps = f.players(), host = f.host(), isHost = f.isHost;
    const lob = f.lobby || {};
    const list = ps.map((p, i) => {
      const pr = p.presence;
      const racing = pr.state === 'race';
      return `<div class="fr-player ${p.sameTab ? 'me' : ''}" style="--i:${i}">
        <i class="fr-car" style="background:linear-gradient(135deg, ${safeColor(pr.colors?.primary)} 55%, ${safeColor(pr.colors?.accent)} 55%)"></i>
        <span><b>${esc(pr.name || 'Spieler')}</b><small>#${Number(pr.num) || 1} · ${esc(pr.car || '')}</small></span>
        <em>${p === host ? `${icon('crown', 'inl')} Host` : ''}${p.sameTab ? ' · Du' : ''}${racing ? ' · fährt' : ''}</em>
      </div>`;
    }).join('') || '<div class="muted">Verbinde …</div>';
    const tracks = Object.entries(TRACK_LAYOUTS).filter(([, t]) => !t.custom).map(([id, t]) => `
      <button class="trk small ${id === lob.track ? 'on' : ''}" data-frtrack="${id}" ${isHost ? '' : 'disabled'}>${trackSvg(id)}<b>${t.name}</b></button>`).join('')
      // Eigene Strecken (nur der Host kann sie wählen; die anderen bekommen sie automatisch)
      + (isHost ? (this.game.save.customTracks || []).filter((t) => TRACK_LAYOUTS[t.id]).map((t) => `
      <button class="trk small ${lob.custom && this.sharedFrom === t.id && TRACK_LAYOUTS[lob.track] ? 'on' : ''}" data-frmytrack="${t.id}">${trackSvg(t.id)}<b>${esc(TRACK_LAYOUTS[t.id].name)}</b><i class="fr-own">Eigene</i></button>`).join('')
      : lob.custom && TRACK_LAYOUTS[lob.track] ? `
      <button class="trk small on" disabled>${trackSvg(lob.track)}<b>${esc(TRACK_LAYOUTS[lob.track].name)}</b><i class="fr-own">Vom Host</i></button>` : '');
    const seg = (key, opts) => `<div class="seg">${Object.entries(opts).map(([v, n]) => `<button class="${String(lob[key]) === v ? 'on' : ''}" data-frset="${key}" data-val="${v}" ${isHost ? '' : 'disabled'}>${n}</button>`).join('')}</div>`;
    const tName = TRACK_LAYOUTS[lob.track]?.name || '';
    return `
      <div class="friends lobby">
        <div class="fr-left">
          <div class="fr-codebox panel">
            <div class="label">Race-Code</div>
            <div class="fr-code">${esc(f.code)}</div>
            <button class="btn small ghost" data-frcopy>${this.copied ? '✓ Kopiert' : 'Code kopieren'}</button>
          </div>
          <div class="fr-players panel">
            <div class="label">Spieler (${ps.length})</div>
            ${list}
          </div>
          <button class="btn small ghost" data-frleave>Raum verlassen</button>
        </div>
        <div class="fr-right panel">
          <div class="label">${isHost ? 'Strecke wählen' : `Strecke: ${esc(tName)} (wählt der Host)`}</div>
          <div class="fr-tracks">${tracks}</div>
          <div class="opt"><div class="label">Runden</div>${seg('laps', { 1: '1', 3: '3', 5: '5' })}</div>
          <div class="opt"><div class="label">Tageszeit</div>${seg('time', Object.fromEntries(Object.entries(TIMES).map(([k, v]) => [k, v.name])))}</div>
          <div class="opt"><div class="label">Wetter</div>${seg('weather', Object.fromEntries(Object.entries(WEATHER).map(([k, v]) => [k, v.name])))}</div>
          ${isHost
            ? `<button class="btn go-btn" data-frstart>Rennen starten${ps.length < 2 ? ' (allein)' : ` · ${ps.length} Fahrer`}</button>`
            : '<div class="fr-wait"><span class="eq"><i></i><i></i><i></i><i></i></span> Warte, bis der Host startet …</div>'}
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
      navigator.clipboard?.writeText(f.code).then(() => { this.copied = true; menu.render(); setTimeout(() => { this.copied = false; menu.render(); }, 1500); }).catch(() => {});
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
    if (d.frset) return f.setLobby({ [d.frset]: d.frset === 'laps' ? +d.val : d.val });
    if ('frstart' in d) return f.start();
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
