// Funk-Aufträge vom Renningenieur: kleine Ziele mitten im Rennen, für die es Coins gibt.
const pick = (a) => a[(Math.random() * a.length) | 0];

export class Missions {
  constructor(game) {
    this.g = game; this.wait = 14; this.cur = null; this.done = 0; this.total = 0; this.last = '';
    this.el = document.querySelector('#mission') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'mission' })); this.el.className = 'hidden';
  }

  // Welche Aufträge passen gerade?
  #options() {
    const g = this.g, r = g.race, me = g.player, pos = r.positionOf(me), o = [], ahead = r.order[pos - 2], behind = r.order[pos], t = r.tracker(me), left = (r.totalLaps - t.lap) * g.track.length - me.proj.s;
    if (left < 900) return o;
    const ga = ahead && r.gapTo(me, ahead), gb = behind && r.gapTo(behind, me);
    if (ahead && ga < 4) o.push({ id: 'pass', w: 3, text: `Überhole ${ahead.team.name}`, say: `Auftrag: Hol dir ${ahead.team.name}! Du bist ${ga.toFixed(1)} Sekunden dahinter.`, time: 35, coins: 40, target: ahead, ok: () => r.positionOf(me) < r.positionOf(ahead) });
    if (ahead && ga < 3) o.push({ id: 'tow', w: 1.5, text: 'Bleib 3 s im Windschatten', say: `Auftrag: Häng dich in den Windschatten von ${ahead.team.name}.`, time: 30, coins: 25, need: 3, add: (dt) => ((me.slipstream || 0) > 0.2 ? dt : 0) });
    if (behind && gb < 2) o.push({ id: 'hold', w: 2.5, text: `Halte ${behind.team.name} hinter dir`, say: `Auftrag: ${behind.team.name} drückt von hinten. Halt die Position!`, time: 22, coins: 30, hold: true, bad: () => r.positionOf(behind) < r.positionOf(me) });
    o.push({ id: 'clean', w: 1.6, text: 'Fahr 25 s ohne Fehler', say: 'Auftrag: Saubere Runde jetzt. Kein Crash, nicht neben die Strecke.', time: 25, coins: 25, hold: true, bad: () => me.physics.surface === 'grass' || me.physics.surface === 'gravel' || g.raceCrashes > this.crash0 });
    if (me.ers > 0.5) o.push({ id: 'ers', w: 1, text: 'Nutze 3 s lang ERS', say: 'Auftrag: Die Batterie ist voll. Setz ERS ein!', time: 25, coins: 20, need: 3, add: (dt) => (me.ersActive ? dt : 0) });
    if (t.nextSector === 0 || me.proj.s < g.track.length * 0.12) o.push({ id: 'pb', w: 1.4, text: 'Fahr deine schnellste Runde', say: 'Auftrag: Diese Runde zählt. Gib alles, wir wollen eine Bestzeit!', time: 140, coins: 50, lap: t.laps.length, best: t.best, ok: () => t.laps.length > this.cur.lap && t.laps.at(-1) < (this.cur.best || Infinity), fail: () => t.laps.length > this.cur.lap && t.laps.at(-1) >= (this.cur.best || Infinity), only: t.best > 0 && isFinite(t.best) });
    return o.filter((q) => q.id !== this.last && q.only !== false);
  }

  #start(m) {
    this.cur = m; m.t = 0; m.p = 0; this.last = m.id; this.crash0 = this.g.raceCrashes; this.total++;
    this.g.radio?.say(m.say, { key: 'mission' + this.total }); this.g.audio.click();
    this.el.innerHTML = `<small>FUNK-AUFTRAG</small><b></b><span>+${m.coins}</span><i><u></u></i>`; this.el.querySelector('b').textContent = m.text; this.bar = this.el.querySelector('u'); this.el.className = 'in';
  }

  #end(ok) {
    const m = this.cur; this.cur = null; this.wait = 12 + Math.random() * 10; this.el.className = ok ? 'in ok' : 'in bad'; this.el.querySelector('small').textContent = ok ? 'AUFTRAG GESCHAFFT' : 'NICHT GESCHAFFT'; clearTimeout(this.hideT); this.hideT = setTimeout(() => { if (!this.cur) this.el.className = 'hidden'; }, 2200);
    if (!ok) return; this.done++; this.g.wallet.add(m.coins, 'Funk-Auftrag'); this.g.save.stats.missions = (this.g.save.stats.missions || 0) + 1;
    if (this.done === 3) setTimeout(() => { this.g.wallet.add(60, '3 Aufträge geschafft'); this.g.radio?.say('Drei Aufträge erledigt. Das Team ist begeistert!', { key: 'm3' }); }, 900); else if (Math.random() < 0.5) this.g.radio?.say(pick(['Perfekt gemacht!', 'Genau so. Weiter!', 'Stark, das haben wir gebraucht.']), { key: 'mok', cooldown: 15 });
  }

  update(dt) {
    const g = this.g; if (g.race.state !== 'racing' || g.race.finish.has(g.player)) { if (this.cur || !this.el.classList.contains('hidden')) this.hide(); return; }
    const m = this.cur; if (!m) { if ((this.wait -= dt) > 0 || g.vsc || g.pit) return; const o = this.#options(); if (!o.length) { this.wait = 6; return; } let s = o.reduce((a, q) => a + q.w, 0) * Math.random(); this.#start(o.find((q) => (s -= q.w) <= 0) || o[0]); return; }
    if (g.pit || g.vsc) { this.cur = null; this.wait = 8; this.hide(); return; }
    m.t += dt; if (m.add) m.p += m.add(dt); const f = m.need ? m.p / m.need : m.hold ? m.t / m.time : 1 - m.t / m.time; this.bar.style.width = `${Math.max(0, Math.min(1, f)) * 100}%`;
    if (m.bad?.() || m.fail?.()) return this.#end(false);
    if (m.need ? m.p >= m.need : m.hold ? m.t >= m.time : m.ok()) return this.#end(true);
    if (m.t >= m.time) this.#end(false);
  }
  hide() { this.cur = null; this.el.className = 'hidden'; }
  dispose() { clearTimeout(this.hideT); this.el.remove(); }
}
