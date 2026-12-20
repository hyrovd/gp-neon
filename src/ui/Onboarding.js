// Erster Start: Steuerung -> Sprache -> Name -> Team. Danach geht's direkt ins Menü.
import { TEAMS } from '../config.js?v=20261220022343';
import { writeSave } from '../utils/storage.js?v=20261220022343';
import { esc } from './Menu.js?v=20261220022343';
import { icon } from './icons.js?v=20261220022343';

const STEPS = ['device', 'lang', 'name', 'team'];

export class Onboarding {
  // onlyTeam: Spieler mit altem Spielstand sehen nur die Team-Auswahl
  constructor(game, onDone, onlyTeam = false) {
    this.game = game;
    this.onDone = onDone;
    this.steps = onlyTeam ? ['team'] : STEPS;
    this.step = 0;
    this.team = null;
    this.root = document.createElement('div');
    this.root.className = 'screen onboard';
    document.body.appendChild(this.root);
    this.root.addEventListener('click', (e) => this.#click(e));
    this.root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') this.#next(); });
    this.render();
  }

  render() {
    const g = this.game, st = this.steps[this.step];
    const dots = this.steps.map((_, i) => `<i class="${i <= this.step ? 'on' : ''}"></i>`).join('');
    let body = '';
    if (st === 'device') {
      const touch = matchMedia('(pointer: coarse)').matches;
      body = `<h2>Wie willst du fahren?</h2><p>Kannst du später in den Einstellungen ändern.</p>
        <div class="ob-choices">
          <button class="ob-choice ${!touch ? 'rec' : ''}" data-device="pc">${icon('settings')}<b>Tastatur</b><small>W A S D oder Pfeiltasten</small></button>
          <button class="ob-choice ${touch ? 'rec' : ''}" data-device="touch">${icon('phone')}<b>Touch</b><small>Gas, Bremse und Lenken auf dem Bildschirm</small></button>
        </div>`;
    } else if (st === 'lang') {
      body = `<h2>Sprache</h2><p>Language</p>
        <div class="ob-choices">
          <button class="ob-choice" data-lang="de"><span class="ob-flag">DE</span><b>Deutsch</b></button>
          <button class="ob-choice" data-lang="en"><span class="ob-flag">EN</span><b>English</b></button>
        </div>`;
    } else if (st === 'name') {
      const n = g.save.profile.name === 'Rookie' ? '' : g.save.profile.name;
      body = `<h2>Wie heißt du?</h2><p>Dein Fahrername für Rennen und Freunde.</p>
        <input class="ob-name" maxlength="16" placeholder="Dein Name" value="${esc(n)}" autocomplete="off" spellcheck="false">
        <button class="btn ob-next" data-next>Weiter</button>`;
    } else {
      const list = Object.entries(TEAMS);
      body = `<h2>Wähle dein Team</h2><p>${this.steps.length === 1 ? 'Neu: Du fährst jetzt für ein Team! Alle Teams sind gleich schnell – wähl einfach dein Lieblingsteam.' : 'Dein Team bekommst du geschenkt. Dein Auto fährt in seinen Farben.'}</p>
        <div class="ob-teams">${list.map(([id, t]) => `
          <button class="ob-team ${this.team === id ? 'on' : ''}" data-team="${id}" style="--p:${t.colors.primary};--s:${t.colors.secondary};--a:${t.colors.accent}">
            <span class="ob-livery"><i></i><i></i><i></i></span><b>${esc(t.name)}</b><small>#${t.number}</small>
          </button>`).join('')}</div>
        <button class="btn ob-next" data-next ${this.team ? '' : 'disabled'}>Los geht's!</button>`;
    }
    this.root.innerHTML = `<div class="ob-box panel"><div class="ob-dots">${dots}</div>${body}</div>`;
    this.root.classList.toggle('ob-wide', st === 'team');
    if (st === 'name') setTimeout(() => this.root.querySelector('input')?.focus(), 50);
  }

  #click(e) {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const d = b.dataset, g = this.game;
    g.audio.click?.();
    if (d.device) { g.settings.set('device', d.device); return this.#next(); }
    if (d.lang) { g.settings.set('lang', d.lang); return this.#next(); }
    if (d.team) {
      this.team = d.team;
      const t = TEAMS[d.team];
      g.showroom.showCar({ ...t.colors }, { helmet: g.save.profile.helmet, number: t.number, text: t.name });
      return this.render();
    }
    if ('next' in d) this.#next();
  }

  #next() {
    const g = this.game, st = this.steps[this.step];
    if (st === 'name') {
      const v = this.root.querySelector('input').value.trim().replace(/[<>]/g, '').slice(0, 16);
      if (!v) { this.root.querySelector('input').classList.add('shake'); return; }
      g.save.profile.name = v;
      writeSave(g.save);
    }
    if (st === 'team') {
      if (!this.team) return;
      const s = g.save, t = TEAMS[this.team];
      if (!s.ownedCars.includes(this.team)) s.ownedCars.push(this.team);
      s.selectedCar = this.team;
      s.profile.team = this.team;
      s.profile.number = t.number;
      // eigenes Auto startet in den Teamfarben (solange es noch nicht lackiert wurde)
      if (s.custom && !s.custom.painted) Object.assign(s.custom, { primary: t.colors.primary, secondary: t.colors.secondary, accent: t.colors.accent, finish: t.colors.finish || 'gloss' });
      s.profile.onboarded = true;
      s.profile.teamChosen = true;
      writeSave(s);
      this.root.remove();
      g.menu.render();
      g.showPlayerCar();
      g.celebrate?.(`Willkommen bei ${t.name}!`);
      return this.onDone?.();
    }
    this.step++;
    this.render();
  }
}
