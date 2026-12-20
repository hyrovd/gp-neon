// Einladung von einem Freund: kleine Meldung oben (auch mitten im Rennen) mit "Beitreten" / "Später"
import { esc } from './Menu.js?v=20261220131031';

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
      const inv = game.friendList.invite;
      game.friendList.dismissInvite();
      if (b.dataset.inv === 'join' && inv) this.#join(inv.room);
    });
    game.friendList.onChange(() => this.render());
  }

  render() {
    const inv = this.game.friendList.invite;
    const show = !!inv && !(this.game.friends.inRoom && this.game.friends.code === inv.room);
    if (show && this.shownAt !== inv.at) {
      this.shownAt = inv.at;
      this.el.innerHTML = `<span class="it-ic">🏁</span><div><b>${esc(inv.name)}</b> lädt dich ein!<small>Race-Code ${esc(inv.room)}</small></div>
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
    g.openMenu('friends');
    g.menu.views.friends?.joinCode?.(room, g.menu);
  }
}
