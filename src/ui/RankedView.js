import { icon } from './icons.js?v=20261222231928';
import { esc } from './Menu.js?v=20261222231928';
import { RANK_TIERS, RANK_STEPS, RANKED_OPPONENTS, RANKED_LAPS, rankOf, rankedState, rankedBots, botStrengthPct, rpChange } from '../race/Ranked.js?v=20261222231928';

const BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// Abzeichen: Sechseck in Rangfarbe mit Stufe (I/II/III) – Champion mit Krone
export function rankBadge(r, size = 'big') {
  const roman = r.div ? ['I', 'II', 'III'][r.div - 1] : '';
  return `<div class="rk-badge ${size}" style="--rk:${r.tier.color}">
    <svg viewBox="0 0 100 100"><path d="M50 4 92 27v46L50 96 8 73V27z" class="rk-hex"/><path d="M50 14 83 32v36L50 86 17 68V32z" class="rk-in"/>
    ${r.tier.id === 'champion' ? '<path d="M30 60 34 38l9 10 7-14 7 14 9-10 4 22z" class="rk-crown"/>' : `<text x="50" y="62" text-anchor="middle">${roman}</text>`}</svg></div>`;
}

const botText = (step) => {
  const b = rankedBots(step);
  const err = b.mistakes > 0.5 ? 'machen oft Fehler' : b.mistakes > 0.25 ? 'machen manchmal Fehler' : b.mistakes > 0.08 ? 'machen kaum Fehler' : 'machen fast nie Fehler';
  const agg = b.aggression > 0.75 ? 'greifen hart an' : b.aggression > 0.5 ? 'überholen mutig' : 'fahren vorsichtig';
  return `${err} · ${agg}`;
};

export class RankedView {
  constructor(game) {
    this.game = game;
  }

  render() {
    const st = rankedState(this.game.save), r = rankOf(st.rp), best = rankOf(st.best);
    const field = RANKED_OPPONENTS + 1;
    const pct = r.need ? Math.min(100, (r.into / r.need) * 100) : 100;
    const ladder = RANK_TIERS.map((t, i) => {
      const first = i * 3, reached = best.step >= first, cur = r.tier.id === t.id;
      return `<div class="rk-step ${reached ? 'got' : ''} ${cur ? 'cur' : ''}" style="--rk:${t.color}">
        ${rankBadge({ tier: t, div: t.id === 'champion' ? 0 : cur ? r.div : 1 }, 'small')}
        <b>${t.name}</b><small>${botStrengthPct(Math.min(first, RANK_STEPS - 1))} %</small></div>`;
    }).join('');
    const rp = (pos) => { const d = rpChange(pos, field, r.step); return `<b class="${d >= 0 ? 'plus' : 'minus'}">${d >= 0 ? '+' : ''}${d}</b>`; };
    return `
      <div class="m-back"><button class="icon-btn" data-go="play" aria-label="Zurück">${BACK}</button><h2>Ranked</h2></div>
      <div class="rk">
        <div class="rk-main panel" style="--rk:${r.tier.color}">
          ${rankBadge(r)}
          <div class="rk-info">
            <small>Dein Rang</small>
            <b class="rk-name">${r.name}</b>
            <div class="rk-bar"><i style="width:${pct}%"></i></div>
            <div class="rk-rp">${r.need ? `${r.into} / ${r.need} RP bis ${rankOf((r.step + 1) * 100).name}` : `${st.rp.toLocaleString('de-DE')} RP · höchster Rang!`}</div>
            <div class="rk-bots">${icon('car', 'inl')} Bots: <b>${botStrengthPct(r.step)} % Tempo</b> · ${botText(r.step)}</div>
          </div>
          <button class="btn go-btn rk-go" data-rkstart>${icon('play', 'inl')} Ranked-Rennen</button>
        </div>
        <div class="rk-cols">
          <div class="panel rk-rules">
            <b>So funktioniert's</b>
            <p>${RANKED_LAPS} Runden gegen ${RANKED_OPPONENTS} Bots auf einer zufälligen Strecke. Je höher dein Rang, desto stärker die Bots – die Stärke kann man <b>nicht</b> auswählen.</p>
            <div class="rk-table">
              <span>Platz 1</span>${rp(1)}<span>Platz 2</span>${rp(2)}<span>Platz 3</span>${rp(3)}<span>Platz ${field}</span>${rp(field)}
            </div>
            <small class="muted">100 RP = eine Stufe höher. Top 3 bringt extra Coins.</small>
          </div>
          <div class="panel rk-stats">
            <b>Statistik</b>
            <div class="rk-table">
              <span>Rennen</span><b>${st.played}</b><span>Siege</span><b>${st.wins}</b>
              <span>Bester Rang</span><b>${best.name}</b><span>Serie Top 3</span><b>${st.streak}</b>
            </div>
          </div>
        </div>
        <div class="rk-ladder">${ladder}</div>
        ${this.#friendBoard(st)}
      </div>`;
  }

  // Rangliste mit Freunden (Rang kommt über die Freundesliste mit)
  #friendBoard(st) {
    const fl = this.game.friendList;
    if (!fl?.friends.length) return '';
    const rows = [{ name: this.game.save.profile?.name || 'Du', step: st.played ? rankOf(st.rp).step : -1, me: true }];
    for (const f of fl.friends) {
      const s = fl.info(f.code);
      rows.push({ name: f.name || 'Freund', step: s?.rank ?? -1, on: fl.isOnline(f.code) });
    }
    rows.sort((a, b) => b.step - a.step);
    return `<div class="panel rk-board"><b>Freunde-Rangliste</b>
      ${rows.map((r, i) => {
        const rk = r.step >= 0 ? rankOf(r.step * 100) : null;
        return `<div class="rk-brow ${r.me ? 'me' : ''}" style="--rk:${rk ? rk.tier.color : '#59607a'}"><em>${i + 1}</em>${rk ? rankBadge(rk, 'small') : '<span class="rk-none">–</span>'}
          <span>${esc(r.name)}${r.me ? ' (Du)' : ''}${r.on ? ' <i class="fl-dot inl"></i>' : ''}</span><b>${rk ? rk.name : 'noch kein Ranked'}</b></div>`;
      }).join('')}
      <small class="muted">Den Rang deiner Freunde siehst du, sobald sie einmal online waren.</small></div>`;
  }

  click(b) {
    if ('rkstart' in b.dataset) this.game.startRanked();
  }
}
