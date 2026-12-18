import { icon } from './icons.js';
import { TEAMS } from '../config.js';
import { PUBLIC } from '../brand.js';
import { levelInfo, writeSave } from '../utils/storage.js';
import { formatTime } from '../utils/format.js';
import { CALENDAR } from '../progress/Championship.js';
import { TUNING_PARTS, MAX_LEVEL, upgradeCost, tuningOf, totalLevel } from '../progress/Tuning.js';
import { missingSlots, DEFAULT_CUSTOM } from '../progress/Parts.js';
import { findTrack } from '../audio/MusicTracks.js';

// Menüs: Hauptmenü, Autohaus (Autos kaufen/wählen), Profil, Online.
// Weitere Bildschirme (Garage, Baukasten, Meisterschaft) melden sich über `registerView` an.
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const safeColor = (c, fb = '#FFC83D') => (/^#[0-9a-f]{6}$/i.test(c) ? c : fb);

const HELMET_COLORS = ['#FFC83D', '#FF2E88', '#00E5FF', '#2bff88', '#ffffff', '#DB0A40', '#FF8000', '#1634CB', '#8A2BE2', '#111111', '#C6CBD0', '#00594F'];

export class Menu {
  constructor(game) {
    this.game = game;
    this.root = document.querySelector('#menu');
    this.view = 'main';
    this.views = {};
    this.carIndex = 0;
    this.root.addEventListener('click', (e) => this.#click(e));
    this.root.addEventListener('input', (e) => this.#input(e));
    this.root.addEventListener('change', (e) => this.#input(e, true));
  }

  get save() {
    return this.game.save;
  }

  registerView(name, view) {
    this.views[name] = view;
  }

  show(view = 'main') {
    this.view = view;
    this.root.classList.remove('hidden');
    this.render();
  }

  hide() {
    this.root.classList.add('hidden');
  }

  get isOpen() {
    return !this.root.classList.contains('hidden');
  }

  render() {
    const g = this.game;
    const lv = levelInfo(this.save.profile.xp);
    const p = this.save.profile;
    const header = `
      <header class="m-top">
        <button class="m-profile-chip" data-go="profile">
          <span class="helmet" style="--h:${safeColor(p.helmet)};--h2:${safeColor(p.helmet2, '#0A0E1A')}"></span>
          <span><b>${esc(p.name)}</b><small>Level ${lv.level}</small></span>
          <span class="xp"><i style="width:${Math.round(lv.progress * 100)}%"></i></span>
        </button>
      </header>`;
    let body = '';
    if (this.view === 'main') body = this.#main();
    else if (this.view === 'cars') body = this.#cars();
    else if (this.view === 'play') body = this.#play();
    else if (this.view === 'profile') body = this.#profile(lv);
    else if (this.views[this.view]) body = this.views[this.view].render(this);
    this.root.className = `screen menu-screen view-${this.view}`;
    this.root.innerHTML = header + body;
    const portrait = innerHeight > innerWidth;
    g.showroom.offsetX = (innerWidth < 700 && this.view !== 'builder') || portrait ? 0 : this.view === 'main' ? 0.16 : this.view === 'cars' ? 0.18 : this.view === 'builder' ? 0.24 : 0.2;
    g.showroom.offsetY = this.view === 'builder' && portrait && innerWidth <= 900 ? 0.26 : 0;
    // Rennauswahl: Strecken oben, Einstellungen rechts -> Auto unten in die Mitte
    if (this.view === 'race' && !portrait && innerWidth >= 700) { g.showroom.offsetX = -0.08; g.showroom.offsetY = -0.24; }
    if (this.view !== 'music') { this.views.music?.leave?.(); g.lobbyMusic?.(); }
    this.views[this.view]?.mounted?.(this);
    if (this.view === 'profile') this.#loadOnline();
  }

  // ------------------------------------------------------------ Fahren: Modus wählen
  #play() {
    const g = this.game, save = this.save, fr = g.friends, ch = save.championship;
    const chTxt = !ch ? `${CALENDAR.length} Rennen um den Titel` : ch.done ? 'Saison fertig – neue starten' : `Rennen ${ch.round + 1} von ${CALENDAR.length}`;
    const lic = Object.values(save.license || {}).filter((x) => x.level >= 3).length;
    const modes = [
      ['race', 'play', 'Rennen', 'Gegen 10 Computer-Fahrer', 'big'],
      ['friends', 'friends', 'Freunde', fr?.inRoom ? `Im Raum ${fr.code} · ${fr.players().length} Fahrer` : 'Race mit Code erstellen oder beitreten', 'big'],
      ['timetrial', 'timer', 'Zeitfahren', 'Allein gegen die Uhr und dein Geister-Auto'],
      ...(this.views.championship ? [['championship', 'trophy', 'Meisterschaft', chTxt]] : []),
      ...(this.views.knockout ? [['knockout', 'fire', 'Knockout', 'Jede Runde fliegt der Letzte raus']] : []),
      ...(this.views.license ? [['license', 'flag', 'Fahrschule', lic ? `${lic}/4 Gold` : 'Lerne wie ein Profi']] : []),
      ...(this.views.editor ? [['editor', 'build', 'Strecken-Editor', (save.customTracks || []).length ? `${save.customTracks.length} eigene Strecken` : 'Bau deine eigene Strecke']] : []),
    ];
    return `
      <div class="m-back"><button class="icon-btn" data-go="main" aria-label="Zurück"><svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button><h2>Modus wählen</h2></div>
      <div class="play-grid">
        ${modes.map(([id, ic, name, sub, big], i) => `
          <button class="play-card ${big ? 'big' : ''}" data-go="${id}" style="--i:${i}">
            <i class="m-ic">${icon(ic)}</i><b>${name}</b><small>${esc(sub)}</small><em>${icon('play')}</em>
          </button>`).join('')}
      </div>`;
  }

  // ------------------------------------------------------------ Hauptmenü

  #main() {
    const g = this.game, save = this.save, team = g.playerCarInfo();
    const lv = levelInfo(save.profile.xp);
    const ch = save.championship;
    const chTxt = !ch ? `${CALENDAR.length} Rennen um den Titel` : ch.done ? 'Saison fertig – neue starten' : `Rennen ${ch.round + 1} von ${CALENDAR.length}`;
    const tun = totalLevel(save, save.selectedCar), tunMax = TUNING_PARTS.length * MAX_LEVEL;
    const canTune = TUNING_PARTS.some((p) => { const l = tuningOf(save, save.selectedCar)[p.id] || 0; return l < MAX_LEVEL && save.coins >= upgradeCost(l); });
    const miss = missingSlots(save.custom || DEFAULT_CUSTOM).length;
    const teams = save.ownedCars.filter((c) => c !== 'custom').length, teamsAll = Object.keys(TEAMS).length;
    const canCar = Object.entries(TEAMS).some(([id, t]) => !save.ownedCars.includes(id) && save.coins >= t.price);
    const song = findTrack(save.music?.selected);
    const fr = g.friends;
    const tiles = [
      ...(g.challenges ? [['challenges', icon('flag'), 'Tagesaufgaben', `${g.challenges.doneCount} / 3 geschafft`]] : []),
      ...(this.views.garage ? [['garage', icon('wrench'), 'Garage', `Tuning ${tun} / ${tunMax}`, canTune && 'Upgrade möglich']] : []),
      ...(this.views.builder ? [['builder', icon('build'), 'Eigenes Auto', miss ? `Bauplan ${7 - miss} / 7 Teile` : 'Fahrbereit ✓']] : []),
      ['cars', icon('car'), 'Autohaus', `${teams} / ${teamsAll} Teams`, canCar && 'Neues Team kaufbar'],
      ...(this.views.music ? [['music', icon('music'), 'Musik', song ? `Läuft: ${song.name}` : 'Musik aus']] : []),
      ['profile', icon('user'), 'Profil', `${save.profile.name} · Level ${lv.level}`],
      ['settings', icon('settings'), 'Einstellungen', 'Steuerung · Kamera · Ton'],
    ];
    return `
      <div class="m-main">
        <h1 class="neon-title m-logo">GP Neon</h1>
        ${g.daily?.bannerHtml?.() || ''}
        <button class="m-race" data-go="play"><span>Fahren</span><small>${fr?.inRoom ? `Im Freunde-Raum ${esc(fr.code)}` : 'Rennen · Zeitfahren · Freunde · Meisterschaft'}</small><b>${icon('play')}</b></button>
        <nav class="m-grid">
          ${tiles.map(([id, ic, name, sub, badge], i) => `
            <button class="m-tile" data-go="${id}" style="--i:${i}">
              <i class="m-ic">${ic}</i><span><b>${name}</b><small>${esc(sub)}</small></span>
              ${badge ? `<em class="m-badge" title="${badge}">!</em>` : ''}
            </button>`).join('')}
        </nav>
      </div>
      <div class="m-car-info">
        <div class="label">Dein Auto</div>
        <div class="m-car-name"><i style="background:${team.colors.primary}"></i>${esc(team.name)}</div>
        ${this.#statBars(team.stats)}
      </div>`;
  }

  #statBars(st) {
    const bar = (name, v) => `<div class="sb"><span>${name}</span><div><i style="width:${Math.round(Math.min(1, (v - 0.9) / 0.25) * 100)}%"></i></div></div>`;
    return `<div class="statbars">${bar('Tempo', st.speed)}${bar('Beschleunigung', st.accel)}${bar('Kurven', st.grip)}</div>`;
  }

  // ------------------------------------------------------------ Autohaus

  // Eigenes Auto zuerst, danach die Teams nach Preis
  #carList() {
    const teams = Object.entries(TEAMS).sort((a, b) => a[1].price - b[1].price);
    const ci = this.game.customCarInfo();
    return [['custom', { ...ci, short: 'DEIN', price: 0, custom: true }], ...teams];
  }

  #customCar() {
    const save = this.save;
    if (!save.custom) { save.custom = structuredClone(DEFAULT_CUSTOM); writeSave(save); }
    return save.custom;
  }

  #cars() {
    const list = this.#carList();
    const [id, t] = list[this.carIndex] || list[0];
    const isCustom = id === 'custom';
    const miss = isCustom ? missingSlots(this.#customCar()).length : 0;
    const owned = isCustom ? miss === 0 : this.save.ownedCars.includes(id);
    const selected = this.save.selectedCar === id;
    const canBuy = this.save.coins >= t.price;
    let action;
    if (isCustom && miss) action = `<button class="btn gold" data-go="builder">Weiterbauen · ${7 - miss}/7 Teile</button>`;
    else if (selected) action = `<button class="btn ghost" disabled>Ausgewählt</button>`;
    else if (owned) action = `<button class="btn cyan" data-select="${id}">Auswählen</button>`;
    else if (canBuy) action = `<button class="btn gold" data-buy="${id}">Kaufen <span class="coin-icon small"></span> ${t.price.toLocaleString('de-DE')}</button>`;
    else action = `<button class="btn ghost" disabled>Noch ${(t.price - this.save.coins).toLocaleString('de-DE')} Coins</button>`;
    const thumbs = list.map(([cid, ct], i) => `
      <button class="car-thumb ${cid === 'custom' ? 'own-car' : ''} ${i === this.carIndex ? 'on' : ''} ${this.save.ownedCars.includes(cid) || cid === 'custom' ? 'owned' : 'locked'}" data-car="${i}" title="${esc(ct.name)}">
        <i style="background:linear-gradient(135deg, ${ct.colors.primary} 55%, ${ct.colors.secondary} 55% 75%, ${ct.colors.accent} 75%)"></i>
        <span>${esc(ct.short)}</span>
      </button>`).join('');
    return `
      <div class="m-back"><button class="icon-btn" data-go="main" aria-label="Zurück"><svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button><h2>Autohaus</h2></div>
      <div class="m-dealer">
        <button class="icon-btn big" data-step="-1" aria-label="Vorheriges"><svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <div class="dealer-card panel">
          <div class="label">${isCustom ? (miss ? 'Dein eigenes Auto · im Bau' : 'Dein eigenes Auto') : owned ? 'In deiner Garage' : 'Zu verkaufen'}</div>
          ${isCustom ? `<label class="dc-rename"><i style="background:${t.colors.primary}"></i><input id="dc-name" maxlength="18" value="${esc(t.name)}" autocomplete="off" aria-label="Auto benennen"><span>✎</span></label>
            <div class="muted dc-tip">Tippe auf den Namen, um dein Auto umzubenennen.</div>`
            : `<h3><i style="background:${t.colors.primary}"></i>${esc(t.name)}</h3>`}
          <div class="num">#${t.number}</div>
          ${this.#statBars(t.stats)}
          <div class="dealer-action">${action}</div>
        </div>
        <button class="icon-btn big" data-step="1" aria-label="Nächstes"><svg viewBox="0 0 24 24"><path d="m9 4 8 8-8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      </div>
      <div class="car-thumbs">${thumbs}</div>`;
  }

  previewCar() {
    if (this.view !== 'cars') return;
    const [cid, t] = this.#carList()[this.carIndex];
    if (cid === 'custom') return this.game.showCustomCar();
    this.game.showroom.showCar(t.colors, { helmet: this.save.profile.helmet });
  }

  // ------------------------------------------------------------ Profil

  #profile(lv) {
    const p = this.save.profile, s = this.save.stats;
    const stats = [
      ['Rennen', s.races], ['Siege', s.wins], ['Podien', s.podiums], ['Runden', s.laps],
      ['Überholt', s.overtakes], ['Crashs', s.crashes], ['Kilometer', Math.round(s.km)], ['Coins verdient', s.coinsEarned.toLocaleString('de-DE')],
    ];
    const best = Object.entries(this.save.bestLaps).map(([k, v]) => `<div class="row"><span>${esc(this.game.trackName(k))}</span><b>${formatTime(v)}</b></div>`).join('') || '<div class="muted">Noch keine Runde gefahren.</div>';
    return `
      <div class="m-back"><button class="icon-btn" data-go="main" aria-label="Zurück"><svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button><h2>Profil</h2></div>
      <div class="m-profile">
        <section class="panel">
          <div class="pf-head">
            <span class="helmet big" style="--h:${safeColor(p.helmet)};--h2:${safeColor(p.helmet2, '#0A0E1A')}"></span>
            <div>
              <label class="label" for="pf-name">Fahrername</label>
              <input id="pf-name" maxlength="16" value="${esc(p.name)}" autocomplete="off">
              <label class="label" for="pf-num">Startnummer</label>
              <input id="pf-num" type="number" min="1" max="99" value="${p.number}">
            </div>
          </div>
          <div class="label">Helmfarbe</div>
          <div class="swatches">${HELMET_COLORS.map((c) => `<button class="sw ${c === p.helmet ? 'on' : ''}" style="background:${c}" data-helmet="${c}" aria-label="Helmfarbe ${c}"></button>`).join('')}</div>
          <div class="label">Helm-Zweitfarbe</div>
          <div class="swatches">${HELMET_COLORS.map((c) => `<button class="sw ${c === p.helmet2 ? 'on' : ''}" style="background:${c}" data-helmet2="${c}" aria-label="Zweitfarbe ${c}"></button>`).join('')}</div>
          <button class="btn cyan small pf-transfer" data-go="transfer">${icon('phone', 'inl')} Spielstand auf anderes Gerät übertragen</button>
          <button class="btn small pf-transfer" data-drivercard>${icon('download', 'inl')} Fahrerkarte speichern</button>
          <div class="pf-level"><b>Level ${lv.level}</b><div class="xp big"><i style="width:${Math.round(lv.progress * 100)}%"></i></div><small>noch ${lv.next} XP bis Level ${lv.level + 1}</small></div>
        </section>
        <section class="panel">
          <h3>Statistik</h3>
          <div class="pf-stats">${stats.map(([n, v]) => `<div><b>${v}</b><span>${n}</span></div>`).join('')}</div>
          <h3>Bestzeiten</h3>
          <div class="pf-best">${best}</div>
          ${this.game.achievementsHtml?.() || ''}
        </section>
        <section class="panel pf-online">
          <h3>Online</h3>
          <div class="online-body"><div class="muted">Lädt …</div></div>
        </section>
      </div>`;
  }

  async #loadOnline() {
    const box = this.root.querySelector('.online-body');
    const data = await this.game.online.summary(this.game.track.id);
    if (!box.isConnected) return;
    if (!data) {
      box.innerHTML = PUBLIC
        ? '<div class="muted">Deine Zeiten werden auf diesem Gerät gespeichert. Fordere deine Freunde im <b>Freunde-Modus</b> heraus!</div>'
        : '<div class="muted">Online-Zähler und Bestenliste gibt es nur in der Online-Version auf claude.ai.</div>';
      return;
    }
    const board = data.board.map((r, i) => `<div class="row ${r.me ? 'me' : ''}"><b>${i + 1}</b><span class="helmet tiny" style="--h:${safeColor(r.helmet)};--h2:#0A0E1A"></span><span>${esc(r.name)}</span><b>${formatTime(r.time)}</b></div>`).join('') || '<div class="muted">Noch keine Zeiten.</div>';
    box.innerHTML = `
      <div class="pf-stats small">
        <div><b>${data.players}</b><span>Spieler</span></div><div><b>${data.visits}</b><span>Besuche</span></div>
        <div><b>${data.races}</b><span>Rennen</span></div><div><b>${data.laps}</b><span>Runden</span></div>
      </div>
      <div class="label">Bestenliste ${esc(this.game.trackName(this.game.track.id))}</div>
      <div class="board">${board}</div>`;
  }

  // ------------------------------------------------------------ Eingaben

  #click(e) {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const d = b.dataset;
    const g = this.game;
    g.audio.click();
    if (d.go) {
      if (d.go === 'settings') return g.openSettings();
      if (d.go === 'cars') {
        const list = this.#carList();
        this.carIndex = Math.max(0, list.findIndex(([id]) => id === this.save.selectedCar));
        this.show(d.go);
        this.previewCar();
      } else {
        g.showPlayerCar();
        this.show(d.go);
      }
      return;
    }
    if (d.step) {
      const n = this.#carList().length;
      this.carIndex = (this.carIndex + +d.step + n) % n;
      this.render();
      return this.previewCar();
    }
    if (d.car) {
      this.carIndex = +d.car;
      this.render();
      return this.previewCar();
    }
    if (d.buy) {
      const t = TEAMS[d.buy];
      if (this.save.coins < t.price) return;
      g.wallet.add(-t.price, `${t.short} gekauft`);
      this.save.ownedCars.push(d.buy);
      this.save.selectedCar = d.buy;
      writeSave(this.save);
      g.audio.fanfare();
      g.celebrate?.(`${t.name} gehört dir!`);
      return this.render();
    }
    if (d.select) {
      if (d.select === 'custom') {
        if (missingSlots(this.#customCar()).length) return;
        if (!this.save.ownedCars.includes('custom')) this.save.ownedCars.push('custom');
      }
      this.save.selectedCar = d.select;
      writeSave(this.save);
      return this.render();
    }
    if ('daily' in d) return g.daily.show();
    if ('drivercard' in d) {
      b.disabled = true;
      import('./DriverCard.js').then((m) => m.shareDriverCard(g)).finally(() => { b.disabled = false; });
      return;
    }
    if (d.helmet || d.helmet2) {
      if (d.helmet) this.save.profile.helmet = d.helmet;
      else this.save.profile.helmet2 = d.helmet2;
      writeSave(this.save);
      g.showPlayerCar();
      return this.render();
    }
    this.views[this.view]?.click?.(b, this);
  }

  #input(e, committed) {
    const t = e.target;
    if (t.id === 'pf-name') {
      this.save.profile.name = t.value.trim().slice(0, 16) || 'Rookie';
      writeSave(this.save);
      if (committed) { this.game.online.push(this.save); this.render(); }
    }
    if (t.id === 'dc-name') {
      const c = this.#customCar();
      c.name = t.value.trim().slice(0, 18) || 'Neon Racing';
      writeSave(this.save);
      if (committed) { this.render(); this.game.showCustomCar(); this.game.celebrate?.(c.name, 'neuer Name gespeichert'); }
    }
    if (t.id === 'pf-num' && committed) {
      this.save.profile.number = Math.max(1, Math.min(99, Math.round(+t.value || 7)));
      writeSave(this.save);
      this.render();
    }
    this.views[this.view]?.input?.(e, this, committed);
  }
}
