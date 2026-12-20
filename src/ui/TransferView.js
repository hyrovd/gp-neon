import { icon } from './icons.js?v=20261220034937';
import { startSending, receive, applySave, downloadSave, readSaveFile } from '../online/SaveTransfer.js?v=20261220034937';
import { levelInfo } from '../utils/storage.js?v=20261220034937';
import { esc } from './Menu.js?v=20261220034937';

const BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// Spielstand auf ein anderes Gerät bringen: Senden (Code) / Empfangen (Code eingeben) / Datei
export class TransferView {
  constructor(game) {
    this.game = game;
    this.code = '';
    this.sender = null;      // { code, stop }
    this.sendState = '';     // '', 'wait', 'sending', 'done'
    this.pending = null;     // empfangener, noch nicht übernommener Spielstand
    this.msg = '';
    this.busy = false;
  }

  render() {
    const s = this.game.save;
    const p = this.pending;
    const confirm = p ? `
      <div class="tr-confirm panel">
        <b>Spielstand gefunden</b>
        <p>${esc(p.summary.name)} · Level ${levelInfo(p.summary.level).level} · ${p.summary.coins.toLocaleString('de-DE')} Coins · ${p.summary.cars} Autos</p>
        <p class="muted">Dein jetziger Spielstand auf diesem Gerät (${s.coins.toLocaleString('de-DE')} Coins) wird dadurch ersetzt.</p>
        <div class="tr-row"><button class="btn gold" data-trapply>Übernehmen</button><button class="btn ghost small" data-trcancel>Abbrechen</button></div>
      </div>` : '';
    const sendBody = this.sender ? `
        <div class="tr-code">${esc(this.sender.code)}</div>
        <p>${this.sendState === 'done' ? '✅ Übertragen! Du kannst das hier jetzt schließen.' : this.sendState === 'sending' ? 'Wird gesendet …' : 'Gib diesen Code auf dem anderen Gerät ein. Lass diese Seite so lange offen.'}</p>
        <button class="btn small ghost" data-trstop>Beenden</button>`
      : `<p>Auf <b>diesem</b> Gerät ist dein Fortschritt. Du bekommst einen Code für das andere Gerät.</p>
        <button class="btn" data-trsend ${this.busy ? 'disabled' : ''}>Code erstellen</button>`;
    return `
      <div class="m-back"><button class="icon-btn" data-go="profile" aria-label="Zurück">${BACK}</button><h2>Spielstand übertragen</h2></div>
      <div class="transfer">
        ${confirm}
        <div class="tr-grid">
          <div class="panel tr-card"><div class="fr-big">${icon('upload')}</div><b>Senden</b>${sendBody}</div>
          <div class="panel tr-card"><div class="fr-big">${icon('download')}</div><b>Empfangen</b>
            <p>Auf dem Gerät, das den Fortschritt <b>bekommen</b> soll:</p>
            <input id="tr-code" class="fr-code-in" maxlength="6" placeholder="CODE" value="${esc(this.code)}" autocomplete="off" autocapitalize="characters" spellcheck="false">
            <button class="btn cyan" data-trrecv ${this.busy || this.code.length !== 6 ? 'disabled' : ''}>Spielstand holen</button>
          </div>
        </div>
        ${this.msg ? `<div class="fr-error">${esc(this.msg)}</div>` : ''}
        <div class="panel tr-file">
          <b>Oder als Datei</b>
          <span class="muted">z. B. per AirDrop aufs Handy schicken</span>
          <div class="tr-row">
            <button class="btn small ghost" data-trdown>Als Datei sichern</button>
            <label class="btn small ghost tr-upload">Datei laden<input type="file" id="tr-file" accept=".json,application/json"></label>
          </div>
        </div>
        <p class="muted tr-note">Übertragen werden Coins, Autos, Tuning, eigenes Auto, Musik, Erfolge und Bestzeiten. Die Einstellungen bleiben pro Gerät.</p>
      </div>`;
  }

  click(b, menu) {
    const d = b.dataset;
    if ('trsend' in d) return this.#send(menu);
    if ('trstop' in d) { this.sender?.stop(); this.sender = null; this.sendState = ''; return menu.render(); }
    if ('trrecv' in d) return this.#run(menu, () => receive(this.code));
    if ('trdown' in d) return downloadSave();
    if ('trcancel' in d) { this.pending = null; return menu.render(); }
    if ('trapply' in d) {
      applySave(this.pending);
      this.game.celebrate?.('Spielstand übernommen', 'Lädt neu …');
      setTimeout(() => location.reload(), 900);
    }
  }

  async #send(menu) {
    this.busy = true; this.msg = ''; menu.render();
    try {
      this.sender = await startSending((st) => { this.sendState = st; if (this.game.menu.view === 'transfer') menu.render(); });
      this.sendState = 'wait';
    } catch (e) { this.msg = e.message || 'Hat nicht geklappt.'; }
    this.busy = false;
    menu.render();
  }

  async #run(menu, fn) {
    this.busy = true; this.msg = ''; menu.render();
    try { this.pending = await fn(); } catch (e) { this.msg = e.message || 'Hat nicht geklappt.'; }
    this.busy = false;
    menu.render();
  }

  input(e, menu) {
    const t = e.target;
    if (t.id === 'tr-code') {
      const v = t.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      if (v !== t.value) t.value = v;
      this.code = v;
      const btn = menu.root.querySelector('[data-trrecv]');
      if (btn) btn.disabled = this.busy || v.length !== 6;
    }
    if (t.id === 'tr-file' && t.files?.[0]) {
      const f = t.files[0];
      t.value = '';
      this.#run(menu, () => readSaveFile(f));
    }
  }
}
