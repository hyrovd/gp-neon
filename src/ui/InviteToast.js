// Einladung von einem Freund: kleine Meldung oben (auch mitten im Rennen) mit "Beitreten" / "Später"
import { esc } from './Menu.js?v=20261228220001';
import { fmtFriendCode } from '../online/FriendList.js?v=20261228220001';

export class InviteToast {
  constructor(game) {
    this.game = game;
    this.el = document.createElement('div');
    this.el.id = 'invite-toast';
    this.el.className = 'hidden';
    document.body.appendChild(this.el);
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      e.stopPropagation();
      if (b.dataset.req) { game.friendList.answerRequest(b.dataset.req === 'yes'); game.audio?.click?.(); return; }
      const inv = game.friendList.invite;
      game.friendList.dismissInvite();
      if (b.dataset.inv === 'join' && inv) this.#join(inv.room);
    });
    game.friendList.onChange(() => this.render());
    // Wer mich eingeladen hat, ist inzwischen schon bei mir -> Einladung wegnehmen
    game.friends.onChange(() => { const inv = game.friendList.invite; if (inv && game.friends.players().some((p) => !p.sameTab && p.presence.fc === inv.from)) game.friendList.dismissInvite(); });
    // kleine Meldung: Freund ist online gekommen
    this.on = document.createElement('div'); this.on.id = 'friend-on'; this.on.className = 'hidden'; document.body.appendChild(this.on);
    this.on.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); game.audio?.click?.(); this.on.className = 'hidden'; if (game.inMenu) { game.openMenu('friends'); game.menu.views.friends.click({ dataset: { flinv: b.dataset.code } }, game.menu); } });
  }

  #hello() {
    const g = this.game, c = g.friendList.cameOn; if (!c || c.at === this.onAt) return; this.onAt = c.at; if (!g.inMenu) return;
    this.on.innerHTML = `<i class="fl-dot inl"></i><span><b>${esc(c.name)}</b> ist jetzt online</span><button class="btn small cyan" data-code="${esc(c.code)}">Einladen</button>`; this.on.className = '';
    clearTimeout(this.onT); this.onT = setTimeout(() => { this.on.className = 'hidden'; }, 7000);
  }

  render() {
    this.#hello();
    const inv = this.game.friendList.invite;
    const show = !!inv && !(this.game.friends.inRoom && this.game.friends.code === inv.room);
    const req = !show && this.game.friendList.req;
    if (req) {
      if (this.shownAt !== 'r' + req.at) {
        this.shownAt = 'r' + req.at;
        this.el.innerHTML = `<span class="it-ic">🤝</span><div>${req.src === 'qr' ? `<b>${fmtFriendCode(req.code)}</b> als Freund hinzufügen?<small>Aus dem QR-Code</small>` : req.src === 'code' ? `<b>${esc(req.name || 'Jemand')}</b> hat dich als Freund hinzugefügt!<small>Code ${fmtFriendCode(req.code)} · annehmen?</small>` : `<b>${esc(req.name || 'Spieler')}</b> will dein Freund sein!<small>Aus deiner Lobby</small>`}</div>
          <button class="btn small cyan" data-req="yes">${req.src === 'qr' ? 'Hinzufügen' : 'Annehmen'}</button><button class="btn small ghost" data-req="no">Nein</button>`;
        this.game.audio?.invite?.();
        clearTimeout(this.hideT);
        this.hideT = setTimeout(() => this.game.friendList.req?.at === req.at && this.game.friendList.hideRequest(), 30000);   // nur ausblenden, bleibt unter „Anfragen“
      }
      this.el.className = '';
      return;
    }
    if (show && this.shownAt !== inv.at) {
      this.shownAt = inv.at;
      this.el.innerHTML = `<span class="it-ic">🏁</span><div><b>${esc(inv.name)}</b> lädt dich ein!<small>${{ race: 'Rennen', hotlap: 'Schnellste Runde', knockout: 'Knockout', coup: '💰 Coup zu zweit', life: '🏙️ Freies Leben zu zweit', street: '🌙 Midnight Drift' }[inv.mode] || 'Rennen'} · Code ${esc(inv.room)}</small></div>
        <button class="btn small cyan" data-inv="join">Beitreten</button><button class="btn small ghost" data-inv="later">Später</button>`;
      this.game.audio?.invite?.();
      clearTimeout(this.hideT);
      this.hideT = setTimeout(() => this.game.friendList.dismissInvite(), 45000);
    }
    this.el.className = show ? '' : 'hidden';
  }

  async #join(room) {
    const g = this.game;
    if (g.friends.inRoom) await g.friends.leave();
    // solange verbunden wird (oder es nicht klappt), die Freunde-Seite zeigen: dort sieht man es
    if (!g.inMenu) g.openMenu('friends'); else if (g.menu.view !== 'friends') g.menu.show('friends');
    const ok = await g.menu.views.friends?.joinCode?.(room, g.menu);
    // wie in Fortnite: auf der Startseite neben dem Freund stehen
    if (ok && g.inMenu && !g.loadingNow && g.menu.view === 'friends') g.menu.show('main');
  }
}
