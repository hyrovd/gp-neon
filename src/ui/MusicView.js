import { MUSIC_TRACKS, findTrack } from '../audio/MusicTracks.js?v=20261220031727';
import { writeSave } from '../utils/storage.js?v=20261220031727';
import { esc } from './Menu.js?v=20261220031727';

const BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const EQ = '<span class="eq"><i></i><i></i><i></i><i></i></span>';

// Musik-Shop: Lobby-Songs probehören, mit Coins kaufen und auswählen.
export class MusicView {
  constructor(game) {
    this.game = game;
    this.listening = null;     // gerade probegehörter Song
  }

  get music() { return this.game.save.music; }

  #now() {
    return this.listening === 'off' ? null : this.listening || this.music.selected;
  }

  mounted() {
    const id = this.#now();
    if (id) this.game.music.play(id); else this.game.music.stop();
  }

  render() {
    const save = this.game.save, m = this.music;
    const now = this.#now();
    const cards = MUSIC_TRACKS.map((t, i) => {
      const owned = m.owned.includes(t.id), sel = m.selected === t.id, playing = now === t.id;
      let btn;
      if (sel) btn = '<span class="mu-badge">In der Lobby</span>';
      else if (owned) btn = `<button class="btn small cyan" data-musel="${t.id}">Auswählen</button>`;
      else {
        const can = save.coins >= t.price;
        btn = `<button class="btn small ${can ? 'gold' : 'ghost'}" data-mubuy="${t.id}" ${can ? '' : 'disabled'}><span class="coin-icon small"></span> ${t.price.toLocaleString('de-DE')}</button>`;
      }
      return `
        <div class="mu-card ${playing ? 'playing' : ''} ${owned ? '' : 'locked'}" style="--c:${t.color};--i:${i}">
          <button class="mu-play" data-mulisten="${t.id}" aria-label="${playing ? 'Stopp' : 'Probehören'}">
            <span class="vinyl"><i></i></span>${playing ? EQ : '<span class="mu-tri">▶</span>'}
          </button>
          <div class="mu-txt"><small>${esc(t.genre)} · ${t.bpm} BPM</small><b>${esc(t.name)}</b><span>${esc(t.desc)}</span></div>
          ${btn}
        </div>`;
    }).join('');
    const cur = findTrack(now);
    return `
      <div class="m-back"><button class="icon-btn" data-go="main" aria-label="Zurück">${BACK}</button><h2>Musik</h2>
        <div class="mu-now">${cur ? `${EQ}<span>${this.listening ? 'Probe' : 'Läuft'}: <b>${esc(cur.name)}</b></span>` : '<span>Musik aus</span>'}</div></div>
      <div class="music-shop">
        <div class="mu-head panel">Tippe auf eine Platte zum <b>Probehören</b>. Gekaufte Songs laufen im Menü und in der Garage. Lautstärke: Einstellungen → Ton.</div>
        <div class="mu-list">${cards}
          <div class="mu-card off ${m.selected ? '' : 'playing'}"><span class="mu-play"><span class="mu-tri">✕</span></span>
            <div class="mu-txt"><small>Ruhe</small><b>Musik aus</b><span>Nur Motor- und Garagen-Geräusche.</span></div>
            ${m.selected ? '<button class="btn small ghost" data-musel="">Ausschalten</button>' : '<span class="mu-badge">Aktiv</span>'}</div>
        </div>
      </div>`;
  }

  click(b, menu) {
    const d = b.dataset, g = this.game, m = this.music;
    if (d.mulisten) {
      if (this.#now() === d.mulisten) this.listening = 'off';          // läuft schon -> anhalten
      else this.listening = d.mulisten === m.selected ? null : d.mulisten;
      g.audio.unlock();
      g.music.play(this.#now());
      if (!this.#now()) g.music.stop();
      return menu.render();
    }
    if (d.mubuy) {
      const t = findTrack(d.mubuy);
      if (!t || g.save.coins < t.price) return;
      g.wallet.add(-t.price, `Song: ${t.name}`);
      m.owned.push(t.id);
      m.selected = t.id;
      this.listening = null;
      writeSave(g.save);
      g.audio.upgrade(20);
      g.celebrate(t.name, 'läuft jetzt in der Lobby');
      return menu.render();
    }
    if ('musel' in d) {
      m.selected = d.musel || null;
      this.listening = null;
      writeSave(g.save);
      if (m.selected) g.music.play(m.selected); else g.music.stop();
      return menu.render();
    }
  }

  leave() {
    this.listening = null;
  }
}
