import { icon } from './icons.js?v=20261223225557';
import { LICENSE_TESTS, LICENSE_REWARD, limitsOf } from '../race/License.js?v=20261223225557';
import { TRACK_LAYOUTS } from '../track/TrackLayouts.js?v=20261223225557';

const BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const MEDAL = ['', 'Bronze', 'Silber', 'Gold'];

// Fahrschule: Übersicht über alle Prüfungen
export class LicenseView {
  constructor(game) {
    this.game = game;
  }

  render() {
    const lic = this.game.save.license || {};
    const golds = LICENSE_TESTS.filter((t) => (lic[t.id]?.level || 0) >= 3).length;
    const cards = LICENSE_TESTS.map((t, i) => {
      const r = lic[t.id] || { level: 0, best: null };
      const lim = limitsOf(t);
      const fmt = (v) => (t.unit === 'm' ? `${String(v).replace('.', ',')} m` : `${v.toFixed(2).replace('.', ',')} s`);
      return `
      <div class="lic-test panel" style="--i:${i}">
        <div class="lic-ic">${icon(t.icon)}</div>
        <div class="lic-body">
          <b>${t.name}</b>
          <p>${t.desc}</p>
          <small>${TRACK_LAYOUTS[t.track]?.short || ''} · Beste: ${r.best != null ? fmt(r.best) : '–'}</small>
          <div class="lic-goals">${[0, 1, 2].map((k) => `<span class="${r.level >= 3 - k ? 'got' : ''}"><i class="md md${3 - k}"></i>${fmt(lim[k])}</span>`).join('')}</div>
        </div>
        <div class="lic-side">
          <div class="lic-medal small md${r.level} ${r.level ? '' : 'none'}"></div>
          <button class="btn small" data-lic="${t.id}">${r.level ? 'Nochmal' : 'Starten'}</button>
        </div>
      </div>`;
    }).join('');
    return `
      <div class="m-back"><button class="icon-btn" data-go="play" aria-label="Zurück">${BACK}</button><h2>Fahrschule</h2></div>
      <div class="lic">
        <p class="muted lic-info">Kurze Prüfungen für echte Rennfahrer-Skills. Belohnung: Bronze ${LICENSE_REWARD[1]}, Silber ${LICENSE_REWARD[2]}, Gold ${LICENSE_REWARD[3]} Coins. <b>Gold: ${golds}/${LICENSE_TESTS.length}</b></p>
        ${cards}
      </div>`;
  }

  click(b) {
    if (b.dataset.lic) this.game.startLicense(b.dataset.lic);
  }
}
