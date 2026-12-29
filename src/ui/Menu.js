import { kartenBilder } from './kartenBilder.js?v=20261229122943';
import { rankOf, rankedState } from '../race/Ranked.js?v=20261229122943';
import { getCounts } from '../online/Counter.js?v=20261229122943';
import { validAvatar, makeAvatar } from '../utils/avatar.js?v=20261229122943';
import { canSpin, shopResetIn } from '../progress/Cosmetics.js?v=20261229122943';
import { icon } from './icons.js?v=20261229122943';
import { TEAMS, CAR_MODELS, modelById } from '../config.js?v=20261229122943';
import { PUBLIC } from '../brand.js?v=20261229122943';
import { levelInfo, writeSave } from '../utils/storage.js?v=20261229122943';
import { formatTime } from '../utils/format.js?v=20261229122943';
import { CALENDAR } from '../progress/Championship.js?v=20261229122943';
import { TUNING_PARTS, MAX_LEVEL, upgradeCost, tuningOf, totalLevel } from '../progress/Tuning.js?v=20261229122943';
import { missingSlots, DEFAULT_CUSTOM, newCustom } from '../progress/Parts.js?v=20261229122943';
import { COUPS } from '../chase/Coup.js?v=20261229122943';
import { gtLook } from '../progress/ChaseTuning.js?v=20261229122943';
import { findTrack } from '../audio/MusicTracks.js?v=20261229122943';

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
    this.root.addEventListener('click', (e) => { if (e.target.closest('[data-stadt]')) { this.game.audio.click(); this.game.stadt(); } else this.#click(e); });
    this.root.addEventListener('input', (e) => this.#input(e));
    this.root.addEventListener('change', (e) => this.#input(e, true));
  }

  get save() {
    return this.game.save;
  }

  // Zurück aus Garage, Shop oder Rennauswahl führt in die Stadt, nicht auf die alte Startseite
  heim() { const g = this.game; if (g.altesMenue || g.friends?.inRoom || g.loadingNow || !this.save.profile.onboarded) return false; if (g.heimat) g.stadt(g.heimOrt); else g.menue(); return true; }

  registerView(name, view) {
    this.views[name] = view;
  }

  show(view = 'main') {
    this.view = view;
    this.root.classList.remove('hidden');
    this.render();
  }

  hide() {
    this.lastView = null;
    this.root.classList.add('hidden'); document.body.classList.remove('on-home');
  }

  get isOpen() {
    return !this.root.classList.contains('hidden');
  }

  render() {
    const g = this.game;
    if (!g.inMenu) return;   // späte Aufrufe (z. B. Glücksrad fertig) dürfen das Menü nicht über das Rennen legen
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
    if (this.view === 'main') body = this.#party ? this.#main() : this.#home();
    else if (this.view === 'cars') body = this.#cars();
    else if (this.view === 'play') body = this.#play();
    else if (this.view === 'profile') body = this.#profile(lv);
    else if (this.views[this.view]) body = this.views[this.view].render(this);
    // Gleiche Ansicht nochmal zeichnen (z. B. Freund schickt ein Update): keine Einblend-Animationen
    // und gar nichts anfassen, wenn sich nichts geändert hat -> kein Flackern
    const again = this.lastView === this.view && !this.root.classList.contains('hidden');
    this.lastView = this.view;
    this.root.className = `screen menu-screen view-${this.view}${again ? ' re' : ''}`;
    const html = header + body;
    if (!again || html !== this.lastHtml) {
      // Neu zeichnen, ohne dass Listen nach oben springen (z. B. nach "Upgraden" in der Garage)
      const pos = again ? this.#scrollPos() : [];
      this.root.innerHTML = html;
      for (const [cls, n, top, left] of pos) {
        const el = this.root.getElementsByClassName(cls)[n];
        if (el) { el.scrollTop = top; el.scrollLeft = left; }
      }
    }
    this.lastHtml = html;
    const portrait = innerHeight > innerWidth;
    g.showroom.offsetX = (innerWidth < 700 && this.view !== 'builder') || portrait ? 0 : this.view === 'main' ? 0.16 : this.view === 'cars' ? 0.18 : this.view === 'builder' ? 0.24 : 0.2;
    g.showroom.offsetY = this.view === 'builder' && portrait && innerWidth <= 900 ? 0.26 : 0;
    // Rennauswahl: Strecken oben, Einstellungen rechts -> Auto unten in die Mitte
    if (this.view === 'race' && !portrait && innerWidth >= 700) { g.showroom.offsetX = -0.08; g.showroom.offsetY = -0.24; }
    // Freunde-Lobby: alle Autos nebeneinander (wie in Fortnite)
    const lu = this.view === 'friends' ? this.views.friends?.lineup?.() : this.view === 'main' && this.#party ? this.views.friends?.lineup?.(true) : null;
    const st = this.view === 'main' && !this.#party ? 'home' : this.view === 'play' ? 'f1' : this.view === 'pursuit' || this.view === 'gtshop' || this.view === 'life' ? 'police' : null, col = gtLook(this.save, g.playerCarInfo().colors);
    g.showroom.onHover ||= (h) => { if (Date.now() - (this.hoverAt || 0) < 1500 || !this.isOpen) return; this.hoverAt = Date.now(); h === 'f1' ? g.audio.hoverF1() : g.audio.hoverPolice(); };
    g.showroom.setStage(st, col);
    this.root.classList.toggle('home', st === 'home'); document.body.classList.toggle('on-home', st === 'home');
    g.showroom.setLineup(lu);
    g.showroom.lineupExtra = lu && this.view === 'main' ? 3.2 : 0;
    g.showroom.lineupFar = lu && this.view === 'main' && !portrait && innerHeight <= 520;   // Handy quer: Autos kleiner rechts neben das Menü
    if (lu && this.view === 'main') { g.showroom.offsetX = portrait ? 0 : innerHeight <= 520 ? 0.27 : innerWidth < 900 ? 0 : 0.24; g.showroom.offsetY = portrait ? 0.12 : -0.02; }
    else if (lu) { g.showroom.offsetX = portrait || innerWidth < 900 ? -0.08 : -0.12; g.showroom.offsetY = portrait ? 0.1 : -0.1; }
    if (this.view !== 'music') { this.views.music?.leave?.(); g.lobbyMusic?.(); }
    this.views[this.view]?.mounted?.(this);
    if (this.view === 'profile') this.#loadOnline();
  }

  // Wie weit ist was gescrollt? [erste Klasse, wievieltes Element damit, oben, links]
  #scrollPos() {
    const out = [];
    for (const el of this.root.querySelectorAll('[class]')) {
      if (!el.scrollTop && !el.scrollLeft) continue;
      const cls = el.classList[0];
      if (cls) out.push([cls, [...this.root.getElementsByClassName(cls)].indexOf(el), el.scrollTop, el.scrollLeft]);
    }
    return out;
  }

  // ------------------------------------------------------------ Fahren: Modus wählen
  #play() {
    kartenBilder();
    const FARBE = { race: '#ff2e88', friends: '#00e5ff', ranked: '#ffc83d', timetrial: '#7d8bff', drift: '#ff8a3d', championship: '#ffd86b', knockout: '#ff4d5e', license: '#4dff9d', editor: '#b07cff' };
    const g = this.game, save = this.save, fr = g.friends, ch = save.championship;
    const chTxt = !ch ? `${CALENDAR.length} Rennen um den Titel` : ch.done ? 'Saison fertig – neue starten' : `Rennen ${ch.round + 1} von ${CALENDAR.length}`;
    const lic = Object.values(save.license || {}).filter((x) => x.level >= 3).length;
    const modes = [
      ['race', 'play', 'Rennen', 'Gegen 10 Computer-Fahrer', 'big'],
      ['friends', 'friends', 'Freunde', fr?.inRoom ? `Im Raum ${fr.code} · ${fr.players().length} Fahrer` : 'Race mit Code erstellen oder beitreten', 'big'],
      ...(this.views.ranked ? [['ranked', 'trophy', 'Ranked', `${rankOf(rankedState(save).rp).name} · Bots werden mit dem Rang stärker`]] : []),
      ['timetrial', 'timer', 'Zeitfahren', 'Allein gegen die Uhr und dein Geister-Auto'],
      ['drift', 'fire', 'Drift-Challenge', '60 Sekunden: Bremsen + Lenken = Drift!'],
      ...(this.views.championship ? [['championship', 'trophy', 'Meisterschaft', chTxt]] : []),
      ...(this.views.knockout ? [['knockout', 'fire', 'Knockout', 'Jede Runde fliegt der Letzte raus']] : []),
      ...(this.views.license ? [['license', 'flag', 'Fahrschule', lic ? `${lic}/4 Gold` : 'Lerne wie ein Profi']] : []),
      ...(this.views.editor ? [['editor', 'build', 'Strecken-Editor', (save.customTracks || []).length ? `${save.customTracks.length} eigene Strecken` : 'Bau deine eigene Strecke']] : []),
    ];
    return `
      <div class="m-back"><button class="icon-btn" data-go="main" aria-label="Zurück"><svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button><h2>Modus wählen</h2></div>
      <div class="play-grid">
        ${modes.map(([id, ic, name, sub, big], i) => `
          <button class="play-card ${big ? 'big' : ''}" data-go="${id}" style="--i:${i};--b:var(--b-${id},none);--c:${FARBE[id] || '#ff2e88'}">
            <i class="m-ic">${icon(ic)}</i><b>${name}</b><small>${esc(sub)}</small><em>${icon('play')}</em>
          </button>`).join('')}
      </div>`;
  }

  // ------------------------------------------------------------ Startseite: zwei große Filmszenen (F1 / Police Chase)
  // In einer Lobby mit Freunden bleibt die Aufstellung mit allen Autos (siehe #main).
  get #party() { const f = this.game.friends; return f?.inRoom && f.players().length > 1; }

  #home() {
    const g = this.game, save = this.save, lv = levelInfo(save.profile.xp), fr = g.friends, team = g.playerCarInfo(), sv = save.pursuit || {};
    const canTune = TUNING_PARTS.some((p) => { const l = tuningOf(save, save.selectedCar)[p.id] || 0; return l < MAX_LEVEL && save.coins >= upgradeCost(l); });
    const nextModel = CAR_MODELS.find((m) => !save.models.includes(m.id)), canCar = nextModel && save.coins >= nextModel.price;
    const req = g.friendList?.newRequests, on = g.friendList?.onlineCount, open = g.challenges ? 3 - g.challenges.doneCount : 0;
    const coup = COUPS[Math.min(COUPS.length, sv.coup || 1) - 1], rank = this.views.ranked ? rankOf(rankedState(save).rp).name : '';
    const item = (id, ic, name, badge) => `<button class="hm-i" data-go="${id}">${icon(ic)}<b>${name}</b>${badge ? `<em class="${badge === '!' ? 'hot' : ''}">${badge}</em>` : ''}</button>`;
    const more = [...(this.views.builder ? [['builder', 'build', 'Eigenes Auto']] : []), ...(this.views.music ? [['music', 'music', 'Musik']] : []), ['profile', 'user', 'Profil'], ['settings', 'settings', 'Einstellungen']];
    return `
      <div class="hm">
        <button class="hm-half f1" data-go="play" aria-label="F1">
          <span class="hm-txt"><small>${esc(team.name)}${rank ? ` · ${esc(rank)}` : ''}</small><b>F1</b><i>Rennen · Ranked · Zeitfahren</i><em>Fahren ${icon('play')}</em></span>
        </button>
        <button class="hm-half po" data-go="pursuit" aria-label="Police Chase">
          <span class="hm-txt"><small>${sv.escapes ? `${sv.escapes}x entkommen · Rekord ${'★'.repeat(sv.best || 0)}` : 'Häng die Polizei ab'}</small><b>Police<br>Chase</b><i>Nächster Coup: ${coup.icon} ${coup.name}</i><em>Fliehen ${icon('play')}</em></span>
        </button>
        <i class="hm-seam"></i>
        <button class="hm-life" data-stadt><i>🏡</i><span><b>Apex City</b><small>Deine Villa · Läden · Rennen · Coups</small></span></button>
        <div class="hm-top">
          <h1 class="hm-logo">Apex <span>Rush</span></h1>
          <button class="hm-me" data-go="profile"><span class="helmet tiny" style="--h:${safeColor(save.profile.helmet)};--h2:${safeColor(save.profile.helmet2, '#0A0E1A')}"></span><b>${esc(save.profile.name)}</b><small>Level ${lv.level}</small><i class="xp"><i style="width:${Math.round(lv.progress * 100)}%"></i></i></button>
          ${g.daily?.available ? g.daily.bannerHtml() : ''}
        </div>
        ${this.more ? `<div class="hm-more">${more.map(([id, ic, n]) => item(id, ic, n)).join('')}</div>` : ''}
        <nav class="hm-bar">
          ${item('friends', 'friends', 'Freunde', req || (on ? `${on} online` : ''))}
          ${this.views.garage ? item('garage', 'wrench', 'Garage', canTune && '!') : ''}
          ${item('cars', 'car', 'Autohaus', canCar && '!')}
          ${this.views.shop ? item('shop', 'gift', 'Shop', canSpin(save) && '!') : ''}
          ${g.challenges ? item('challenges', 'flag', 'Aufgaben', open || '') : ''}
          <button class="hm-i ${this.more ? 'on' : ''}" data-hmmore><svg viewBox="0 0 24 24"><g fill="currentColor"><circle cx="5" cy="12" r="2.3"/><circle cx="12" cy="12" r="2.3"/><circle cx="19" cy="12" r="2.3"/></g></svg><b>Mehr</b></button>
          ${fr?.inRoom ? '' : '<span class="party-bar hm-lob"><button class="hm-i" data-partyopen><strong>+</strong><b>Lobby</b></button></span>'}
        </nav>
      </div>
      ${this.views.friends?.mainParty?.(true) || ''}`;
  }

  // ------------------------------------------------------------ Startseite in einer Lobby

  #main() {
    const g = this.game, save = this.save, team = g.playerCarInfo();
    const lv = levelInfo(save.profile.xp);
    const ch = save.championship;
    const chTxt = !ch ? `${CALENDAR.length} Rennen um den Titel` : ch.done ? 'Saison fertig – neue starten' : `Rennen ${ch.round + 1} von ${CALENDAR.length}`;
    const tun = totalLevel(save, save.selectedCar), tunMax = TUNING_PARTS.length * MAX_LEVEL;
    const canTune = TUNING_PARTS.some((p) => { const l = tuningOf(save, save.selectedCar)[p.id] || 0; return l < MAX_LEVEL && save.coins >= upgradeCost(l); });
    const miss = missingSlots(save.custom || DEFAULT_CUSTOM).length;
    const nextModel = CAR_MODELS.find((m) => !save.models.includes(m.id));
    const canCar = nextModel && save.coins >= nextModel.price;
    const song = findTrack(save.music?.selected);
    const fr = g.friends;
    const party = fr?.inRoom ? fr.players().length : 0;
    const tiles = [
      ...(g.challenges ? [['challenges', icon('flag'), 'Tagesaufgaben', `${g.challenges.doneCount} / 3 geschafft`]] : []),
      ...(this.views.garage ? [['garage', icon('wrench'), 'Garage', `Tuning ${tun} / ${tunMax}`, canTune && 'Upgrade möglich']] : []),
      ...(this.views.builder ? [['builder', icon('build'), 'Eigenes Auto', miss ? `Bauplan ${7 - miss} / 7 Teile` : 'Fahrbereit ✓']] : []),
      ['cars', icon('car'), 'Autohaus', `Modell ${modelById(save.model).name} · ${save.models.length}/${CAR_MODELS.length}`, canCar && 'Neues Modell kaufbar'],
      ...(this.views.shop ? [['shop', icon('gift'), 'Item-Shop', canSpin(save) ? 'Glücksrad bereit!' : `Neu in ${shopResetIn()}`, canSpin(save) && 'Gratis drehen']] : []),
      ...(this.views.music ? [['music', icon('music'), 'Musik', song ? `Läuft: ${song.name}` : 'Musik aus']] : []),
      ['profile', icon('user'), 'Profil', `${save.profile.name} · Level ${lv.level}`],
      ['settings', icon('settings'), 'Einstellungen', 'Steuerung · Kamera · Ton'],
    ];
    return `
      <div class="m-main">
        <h1 class="neon-title m-logo">Apex Rush</h1>
        ${g.daily?.bannerHtml?.() || ''}
        <div class="m-start">
          ${party > 1 ? this.views.friends.mainRace()
            : `<button class="m-race" data-go="play"><span>Fahren</span><small>Rennen · Zeitfahren · Meisterschaft</small><b>${icon('play')}</b></button>`}
          <button class="m-race m-friends" data-go="friends"><span>Freunde${g.friendList?.newRequests ? ` <em class="nbadge">${g.friendList.newRequests}</em>` : ''}</span><small>${g.friendList?.newRequests ? 'Neue Anfrage!' : fr?.inRoom ? `Im Raum ${esc(fr.code)} · ${fr.players().length} Fahrer` : g.friendList?.onlineCount ? `<i class="fl-dot inl"></i>${g.friendList.onlineCount} online` : 'Freundesliste · Beitreten'}</small><b>${icon('friends')}</b></button>
        </div>
        <nav class="m-grid">
          ${tiles.map(([id, ic, name, sub, badge], i) => `
            <button class="m-tile" data-go="${id}" style="--i:${i}">
              <i class="m-ic">${ic}</i><span><b>${name}</b><small>${esc(sub)}</small></span>
              ${badge ? `<em class="m-badge" title="${badge}">!</em>` : ''}
            </button>`).join('')}
        </nav>
      </div>
      ${this.views.friends?.mainParty?.() || ''}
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

  #customCar() {
    const save = this.save;
    if (!save.custom) { save.custom = newCustom(save); writeSave(save); }
    return save.custom;
  }

  #cars() {
    const save = this.save, g = this.game;
    const teamId = save.profile.team && TEAMS[save.profile.team] ? save.profile.team : g.playerTeamId() === 'custom' ? 'haas' : g.playerTeamId();
    const t = TEAMS[teamId];
    const custom = save.selectedCar === 'custom';
    const BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    if (this.teamPick) {
      return `
        <div class="m-back"><button class="icon-btn" data-teampick="0" aria-label="Zurück">${BACK}</button><h2>Team wechseln</h2></div>
        <p class="muted dl-note">Alle Teams fahren gleich gut. Deine gekauften Modelle und dein Tuning nimmst du mit.</p>
        <div class="ob-teams dl-teams">${Object.entries(TEAMS).map(([id, x]) => `
          <button class="ob-team ${id === teamId ? 'on' : ''}" data-team="${id}" style="--p:${x.colors.primary};--s:${x.colors.secondary};--a:${x.colors.accent}">
            <span class="ob-livery"><i></i><i></i><i></i></span><b>${esc(x.name)}</b><small>#${x.number}</small></button>`).join('')}</div>`;
    }
    const ci = g.customCarInfo(), miss = missingSlots(this.#customCar()).length;
    const cards = CAR_MODELS.map((m, i) => {
      const owned = save.models.includes(m.id), sel = !custom && save.model === m.id;
      const prevOwned = i === 0 || save.models.includes(CAR_MODELS[i - 1].id);
      let act;
      if (sel) act = `<button class="btn ghost" disabled>Ausgewählt</button>`;
      else if (owned) act = `<button class="btn cyan" data-model="${m.id}">Fahren</button>`;
      else if (!prevOwned) act = `<button class="btn ghost" disabled>Erst ${CAR_MODELS[i - 1].name}</button>`;
      else if (save.coins >= m.price) act = `<button class="btn gold" data-buymodel="${m.id}">Kaufen <span class="coin-icon small"></span> ${m.price.toLocaleString('de-DE')}</button>`;
      else act = `<button class="btn ghost" disabled>Noch ${(m.price - save.coins).toLocaleString('de-DE')} Coins</button>`;
      const pct = Math.round((m.bonus - 1) * 100);
      return `
        <div class="dl-model ${sel ? 'on' : ''} ${owned ? 'owned' : 'locked'}" style="--i:${i}">
          <div class="dl-tier">${i < 5 ? `${'★'.repeat(i + 1)}<span>${'★'.repeat(4 - i)}</span>` : `<em class="dl-prem">★★★★★</em><small class="dl-plus">+${i - 4}</small>`}</div>
          <b>${esc(t.name)} ${m.name}</b>
          <small>${pct ? `+${pct} % Tempo, Beschleunigung & Kurven` : 'Das Startmodell'}</small>
          <div class="dl-bar"><i style="width:${Math.round(((i + 1) / CAR_MODELS.length) * 100)}%"></i></div>
          ${act}
        </div>`;
    }).join('');
    return `
      <div class="m-back"><button class="icon-btn" data-go="main" aria-label="Zurück">${BACK}</button><h2>Autohaus</h2></div>
      <div class="dl-wrap">
        <div class="dl-team panel">
          <span class="ob-livery"><i style="background:${t.colors.primary}"></i><i style="background:${t.colors.secondary}"></i><i style="background:${t.colors.accent}"></i></span>
          <div><div class="label">Dein Team</div><b>${esc(t.name)}</b></div>
          <button class="btn ghost small" data-teampick="1">Team wechseln</button>
        </div>
        <div class="dl-models">${cards}</div>
        <div class="dl-own panel ${custom ? 'on' : ''}">
          <div><div class="label">Eigenes Auto ${miss ? '· im Bau' : ''}</div>
            <label class="dc-rename"><i style="background:${ci.colors.primary}"></i><input id="dc-name" maxlength="18" value="${esc(ci.name)}" autocomplete="off" aria-label="Auto benennen"><span>✎</span></label>
            <small class="muted">Voll ausgebaut das schnellste Auto im Spiel.</small></div>
          ${miss ? `<button class="btn gold" data-go="builder">Weiterbauen · ${7 - miss}/7 Teile</button>` : custom ? `<button class="btn ghost" disabled>Ausgewählt</button>` : `<button class="btn cyan" data-select="custom">Fahren</button>`}
        </div>
      </div>`;
  }


  previewCar() {
    if (this.view === 'cars') this.game.showPlayerCar();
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
            <div class="pf-av">
              ${validAvatar(p.avatar) ? `<img class="avatar big" src="${validAvatar(p.avatar)}" alt="Profilbild">` : `<span class="helmet big" style="--h:${safeColor(p.helmet)};--h2:${safeColor(p.helmet2, '#0A0E1A')}"></span>`}
              <label class="btn small cyan pf-av-btn">Bild wählen<input type="file" accept="image/*" id="pf-avatar" hidden></label>
              ${p.avatar ? '<button class="btn small ghost" data-pfavdel>Entfernen</button>' : ''}
              <small class="pf-av-err muted"></small>
            </div>
            <div>
              <label class="label" for="pf-name">Fahrername</label>
              <input id="pf-name" maxlength="16" value="${esc(p.name)}" autocomplete="off">
              <label class="label" for="pf-num">Startnummer</label>
              <input id="pf-num" type="number" min="1" max="99" value="${p.number}">
            </div>
          </div>
          <div class="pf-team"><span class="label">Dein Team</span><b>${esc(TEAMS[this.save.profile.team]?.name || '–')}</b><button class="btn small ghost" data-pfteam>Team wechseln</button></div>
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
      const c = PUBLIC ? await getCounts() : null;
      if (!box.isConnected) return;
      box.innerHTML = PUBLIC
        ? (c ? `<div class="pf-stats small"><div><b>${c.players.toLocaleString('de-DE')}</b><span>Spieler</span></div><div><b>${c.visits.toLocaleString('de-DE')}</b><span>Besuche</span></div><div><b>${c.races.toLocaleString('de-DE')}</b><span>Rennen</span></div></div>` : '')
          + '<div class="muted">Deine Zeiten werden auf diesem Gerät gespeichert. Fordere deine Freunde im <b>Freunde-Modus</b> heraus!</div>'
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
    if ('hmmore' in d) { this.more = !this.more; return this.render(); }
    if (d.go) {
      this.more = false; if (d.go === 'main' && this.heim()) return;
      if (d.go === 'settings') return g.openSettings();
      if (d.go === 'cars') {
        this.teamPick = false;
        g.showPlayerCar();
        this.show(d.go);
      } else {
        g.showPlayerCar();
        this.show(d.go);
      }
      return;
    }
    if (d.teampick) { this.teamPick = d.teampick === '1'; return this.render(); }
    if ('pfteam' in d) { this.teamPick = true; return this.show('cars'); }
    if ('pfavdel' in d) { delete this.save.profile.avatar; writeSave(this.save); this.game.friends?.refreshInfo?.(); return this.render(); }
    if (d.team) {
      const old = this.save.profile.team, s2 = this.save;
      if (old && old !== d.team && s2.tuning?.[old]) { s2.tuning[d.team] = s2.tuning[old]; delete s2.tuning[old]; }
      s2.profile.team = d.team;
      s2.profile.teamChosen = true;
      s2.ownedCars = [d.team, ...(s2.ownedCars.includes('custom') ? ['custom'] : [])];
      if (s2.selectedCar !== 'custom') s2.selectedCar = d.team;
      s2.profile.number = TEAMS[d.team].number;
      writeSave(s2);
      this.teamPick = false;
      g.showPlayerCar();
      g.celebrate?.(`Willkommen bei ${TEAMS[d.team].name}!`);
      return this.render();
    }
    if (d.buymodel) {
      const m = CAR_MODELS.find((x) => x.id === d.buymodel);
      if (!m || this.save.coins < m.price || this.save.models.includes(m.id)) return;
      g.wallet.add(-m.price, `${m.name} gekauft`);
      this.save.models.push(m.id);
      this.save.model = m.id;
      if (this.save.selectedCar === 'custom') this.save.selectedCar = this.save.profile.team || 'haas';
      writeSave(this.save);
      g.audio.fanfare();
      g.celebrate?.(`${g.playerCarInfo().name} gehört dir!`);
      g.showPlayerCar();
      g.checkAchievements?.({});
      return this.render();
    }
    if (d.model) {
      this.save.model = d.model;
      this.save.selectedCar = this.save.profile.team || 'haas';
      writeSave(this.save);
      g.showPlayerCar();
      return this.render();
    }
    if (d.select) {
      if (d.select === 'custom') {
        if (missingSlots(this.#customCar()).length) return;
        if (!this.save.ownedCars.includes('custom')) this.save.ownedCars.push('custom');
      }
      this.save.selectedCar = d.select;
      writeSave(this.save);
      g.showPlayerCar();
      return this.render();
    }
    if ('daily' in d) return g.daily.show();
    if ('drivercard' in d) {
      b.disabled = true;
      import('./DriverCard.js?v=20261229122943').then((m) => m.shareDriverCard(g)).finally(() => { b.disabled = false; });
      return;
    }
    if (d.helmet || d.helmet2) {
      if (d.helmet) this.save.profile.helmet = d.helmet;
      else this.save.profile.helmet2 = d.helmet2;
      writeSave(this.save);
      g.showPlayerCar();
      return this.render();
    }
    // Startseite: Party (Autos, "+", Einladen-Fenster) gehört zur Freunde-Ansicht
    if (this.view === 'main' && b.closest('.lu-tags, .party-pop, .party-bar, .party-race')) return this.views.friends?.click?.(b, this);
    this.views[this.view]?.click?.(b, this);
  }

  #input(e, committed) {
    const t = e.target;
    if (t.id === 'pf-avatar' && committed && t.files?.[0]) {
      makeAvatar(t.files[0]).then((a) => {
        this.save.profile.avatar = a;
        writeSave(this.save);
        this.game.friends?.refreshInfo?.();
        this.render();
      }).catch((err) => { const el = this.root.querySelector('.pf-av-err'); if (el) el.textContent = err.message; });
      return;
    }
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
    if (this.view === 'main' && e.target.closest?.('.party-pop')) return this.views.friends?.input?.(e, this, committed);
    this.views[this.view]?.input?.(e, this, committed);
  }
}
