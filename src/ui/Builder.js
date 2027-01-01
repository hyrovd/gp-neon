import { icon } from './icons.js?v=20270101133318';
import { PART_SLOTS, RIMS, FINISHES, PATTERNS, COLOR_PRESETS, DEFAULT_CUSTOM, newCustom, ownsPart, customBonus, missingSlots, slotUnlocked, findOption } from '../progress/Parts.js?v=20270101133318';
import { writeSave } from '../utils/storage.js?v=20270101133318';
import { esc } from './Menu.js?v=20270101133318';

const BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const FX_NAMES = { speed: 'Tempo', accel: 'Beschl.', grip: 'Kurven', aero: 'Abtrieb', brake: 'Bremse', ers: 'ERS', surface: 'Offroad' };

// Baukasten: eigenes Auto aus gekauften Teilen bauen und lackieren.
export class BuilderView {
  constructor(game) {
    this.game = game;
    this.tab = null;           // null = erster fehlender Bauschritt
    this.preview = null;       // { key } = Teil zum Anprobieren
  }

  get custom() {
    const s = this.game.save;
    if (!s.custom) {
      s.custom = newCustom(s);
      writeSave(s);
    }
    s.custom.parts = { ...DEFAULT_CUSTOM.parts, ...s.custom.parts };
    return s.custom;
  }

  mounted() {
    this.#show();
  }

  // Vorschau aufs Auto: gespeicherter Stand + evtl. anprobiertes Teil
  #show() {
    if (!this.preview) return this.game.showCustomCar();
    const [kind, id] = this.preview.split(':');
    const pv = PART_SLOTS.some((x) => x.id === kind) ? { parts: { [kind]: id } } : { [kind]: id };
    this.game.showCustomCar(pv);
  }

  render() {
    const c = this.custom, save = this.game.save;
    const missing = missingSlots(c);
    if (!this.tab) this.tab = missing[0] || 'paint';
    const done = PART_SLOTS.length - missing.length;
    const steps = PART_SLOTS.map((sl, i) => {
      const has = !missing.includes(sl.id), open = slotUnlocked(c, sl.id);
      const cls = `${sl.id === this.tab ? 'on' : ''} ${has ? 'done' : open ? 'next' : 'lock'}`;
      return `<button class="b-step ${cls}" data-tab="${sl.id}" ${open ? '' : 'disabled'} title="${sl.name}"><i>${has ? '✓' : open ? i + 1 : icon('lock')}</i><span>${sl.name}</span></button>`;
    }).join('');
    const extras = [['rims', 'Felgen'], ['paint', 'Lack'], ['pattern', 'Muster'], ['details', '✎ Name']]
      .map(([id, n]) => `<button class="b-tab ${id === this.tab ? 'on' : ''}" data-tab="${id}">${n}</button>`).join('');
    const complete = missing.length === 0;
    const driving = save.selectedCar === 'custom';
    let drive;
    if (!complete) drive = `<button class="btn ghost" disabled>Noch ${missing.length} ${missing.length === 1 ? 'Teil' : 'Teile'} fehlen</button>`;
    else drive = `<button class="btn ${driving ? 'ghost' : 'cyan'}" data-drive ${driving ? 'disabled' : ''}>${driving ? 'Wird gefahren' : 'Dieses Auto fahren'}</button>`;
    return `
      <div class="m-back"><button class="icon-btn" data-go="main" aria-label="Zurück">${BACK}</button><h2>Eigenes Auto</h2>
        <div class="b-progress"><span>Bauplan ${done}/${PART_SLOTS.length}</span><div><i style="width:${(done / PART_SLOTS.length) * 100}%"></i></div></div></div>
      <div class="builder">
        <div class="b-steps">${steps}</div>
        <div class="b-tabs">${extras}</div>
        <div class="b-body panel">${this.#tabBody(c, save)}</div>
        <div class="b-foot">
          ${this.#statsHtml(c)}
          ${drive}
        </div>
      </div>
      ${this.preview ? '<div class="b-preview-tag">Vorschau · nicht gekauft</div>' : ''}`;
  }

  #statsHtml(c) {
    const b = customBonus(c);
    const pct = (v) => Math.round((v - 1) * 1000) / 10;
    const items = ['speed', 'accel', 'grip', 'aero'].map((k) => {
      const v = pct(b[k]);
      return `<div class="bs"><span>${FX_NAMES[k]}</span><b class="${v >= 0 ? 'plus' : 'minus'}">${v >= 0 ? '+' : ''}${v}%</b></div>`;
    });
    return `<div class="b-stats">${items.join('')}</div>`;
  }

  #fx(fx = {}) {
    return Object.entries(fx).map(([k, v]) => {
      const p = Math.round((v - 1) * 1000) / 10;
      return `<span class="${p >= 0 ? 'plus' : 'minus'}">${FX_NAMES[k]} ${p >= 0 ? '+' : ''}${p}%</span>`;
    }).join('') || '<span class="muted">Ausgewogen</span>';
  }

  // Kauf-/Auswahl-Knopf für eine Option
  #option(key, name, price, equipped, extra = '', fx = '') {
    const owned = ownsPart(this.game.save, key, price);
    const can = this.game.save.coins >= price;
    const trying = this.preview === key;
    let btn;
    if (equipped) btn = '<span class="b-eq">Eingebaut</span>';
    else if (owned) btn = `<button class="btn small cyan" data-equip="${key}">Einbauen</button>`;
    else btn = `<button class="btn small ${can ? 'gold' : 'ghost'}" data-buypart="${key}" ${can ? '' : 'disabled'}><span class="coin-icon small"></span> ${price.toLocaleString('de-DE')}</button>`;
    return `<div class="b-opt ${equipped ? 'on' : ''} ${owned ? '' : 'locked'} ${trying ? 'trying' : ''}"><button class="b-try" data-try="${key}" title="Am Auto anschauen">${extra}<div class="b-opt-txt"><b>${esc(name)}</b><div class="b-fx">${fx}</div></div><em>${icon('eye')}${trying ? ' Vorschau' : ''}</em></button>${btn}</div>`;
  }

  #tabBody(c, save) {
    const slot = PART_SLOTS.find((s) => s.id === this.tab);
    if (slot) {
      const has = findOption(slot.id, c.parts[slot.id]);
      const idx = PART_SLOTS.indexOf(slot);
      const head = `<div class="b-hint"><b>Schritt ${idx + 1}: ${slot.name}</b> – ${slot.hint}${has ? '' : ' <span class="muted">Tippe auf ein Teil, um es am Auto anzuschauen.</span>'}</div>`;
      return head + `<div class="b-list">${slot.options.map((o) => this.#option(`${slot.id}:${o.id}`, o.name, o.price, c.parts[slot.id] === o.id, `<i class="b-shape s-${slot.id} o-${o.id}"></i>`, this.#fx(o.fx))).join('')}</div>`;
    }
    if (this.tab === 'rims') {
      return `<div class="b-list">${RIMS.map((r) => this.#option(`rim:${r.id}`, r.name, r.price, c.rim === r.id, `<i class="b-rim" style="--c:${r.color}"></i>`, r.glow ? '<span class="plus">Leuchtet</span>' : '')).join('')}</div>`;
    }
    if (this.tab === 'pattern') {
      return `<div class="b-list">${PATTERNS.map((p) => this.#option(`pattern:${p.id}`, p.name, p.price, c.pattern === p.id, `<i class="b-pat p-${p.id}" style="--a:${c.primary};--b:${c.secondary};--c:${c.accent}"></i>`)).join('')}</div>`;
    }
    if (this.tab === 'paint') {
      const picker = (field, label) => `
        <div class="b-color">
          <div class="label">${label}</div>
          <div class="swatches">
            ${COLOR_PRESETS.map((col) => `<button class="sw ${col.toLowerCase() === c[field].toLowerCase() ? 'on' : ''}" style="background:${col}" data-color="${field}" data-value="${col}" aria-label="${label} ${col}"></button>`).join('')}
            <label class="sw custom" title="Eigene Farbe"><input type="color" data-colorpick="${field}" value="${c[field]}"></label>
          </div>
        </div>`;
      return `
        ${picker('primary', 'Hauptfarbe')}${picker('secondary', 'Zweitfarbe')}${picker('accent', 'Akzentfarbe')}
        <div class="label" style="margin-top:8px">Lack-Art</div>
        <div class="b-list compact">${FINISHES.map((f) => this.#option(`finish:${f.id}`, f.name, f.price, c.finish === f.id, `<i class="b-fin f-${f.id}" style="--a:${c.primary}"></i>`)).join('')}</div>`;
    }
    if (this.tab === 'details') {
      return `
        <label class="label" for="b-name">Teamname (steht auf dem Heckflügel)</label>
        <input id="b-name" class="b-input" maxlength="18" value="${esc(c.name)}" autocomplete="off">
        <div class="label" style="margin-top:14px">Startnummer &amp; Helm</div>
        <div class="muted">Startnummer #${save.profile.number} und Helmfarbe stellst du im <button class="linkish" data-go="profile">Profil</button> ein.</div>`;
    }
    return '';
  }

  click(b, menu) {
    const d = b.dataset, g = this.game, save = g.save, c = this.custom;
    if (d.tab) { this.tab = d.tab; this.preview = null; this.#show(); return menu.render(); }
    if (d.try) {
      this.preview = this.preview === d.try ? null : d.try;
      this.#show();
      return menu.render();
    }
    if (d.buypart) {
      const { price, name } = this.#lookup(d.buypart);
      // Doppeltipp: nach einem Kauf springt die Liste zum nächsten Teil, der zweite Tipp darf das nicht mitkaufen
      if (save.coins < price || save.parts[d.buypart] || performance.now() - (this.boughtAt ?? -1e9) < 600) return;
      this.boughtAt = performance.now();
      const slotName = PART_SLOTS.find((x) => x.id === d.buypart.split(':')[0])?.name;
      g.wallet.add(-price, slotName ? `${slotName}: ${name}` : `${name} gekauft`);
      save.parts[d.buypart] = true;
      g.audio.upgrade(30);
      const before = missingSlots(c).length;
      this.#equip(d.buypart);
      const after = missingSlots(c);
      if (before > 0 && after.length === 0) {
        g.celebrate(c.name, 'ist fertig gebaut!');
        g.audio.fanfare();
      } else if (after.length < before) {
        this.tab = after[0];
        menu.render();
      }
      return;
    }
    if (d.equip) return this.#equip(d.equip);
    if (d.color) {
      c[d.color] = d.value;
      c.painted = true;
      this.preview = null;
      return this.#changed(menu);
    }
    if ('drive' in d) {
      if (missingSlots(c).length) return;
      if (!save.ownedCars.includes('custom')) save.ownedCars.push('custom');
      save.selectedCar = 'custom';
      writeSave(save);
      g.celebrate(c.name, 'ist startklar!');
      g.audio.fanfare();
      return menu.render();
    }
  }

  input(e, menu, committed) {
    const t = e.target, c = this.custom;
    if (t.dataset.colorpick) {
      c[t.dataset.colorpick] = t.value; c.painted = true;
      writeSave(this.game.save);
      this.game.showCustomCar();
      if (committed) menu.render();
    }
    if (t.id === 'b-name') {
      c.name = t.value.trim().slice(0, 18) || 'Neon Racing';
      writeSave(this.game.save);
      if (committed) this.#changed(menu);
    }
  }

  #lookup(key) {
    const [kind, id] = key.split(':');
    const slot = PART_SLOTS.find((s) => s.id === kind);
    if (slot) return slot.options.find((o) => o.id === id);
    const list = { rim: RIMS, finish: FINISHES, pattern: PATTERNS }[kind];
    return list.find((o) => o.id === id);
  }

  #equip(key) {
    const [kind, id] = key.split(':');
    const c = this.custom;
    if (PART_SLOTS.some((s) => s.id === kind)) c.parts[kind] = id;
    else c[kind] = id;
    this.#changed(this.game.menu);
  }

  #changed(menu) {
    writeSave(this.game.save);
    this.preview = null;
    this.game.showCustomCar();
    menu.render();
  }
}
