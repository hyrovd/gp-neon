import { Car } from '../car/Car.js?v=20261220072250';
import { AIController } from '../car/AIController.js?v=20261220072250';
import { TEAMS } from '../config.js?v=20261220072250';
import { formatTime } from '../utils/format.js?v=20261220072250';
import { esc } from '../ui/Menu.js?v=20261220072250';

// Qualifying: Der Spieler fährt eine schnelle Runde allein. Die Gegner fahren ihre Runde
// unsichtbar im Hintergrund – mit derselben Fahrphysik und KI wie im Rennen (kein Würfeln).
// Danach bestimmt die Zeit den Startplatz.

const DT = 1 / 120;

// Runden eines KI-Autos simulieren (stückweise, damit das Bild nicht ruckelt).
// Ergebnis: Zeit der 1. Runde (stehender Start); mit laps = 2 zusätzlich die fliegende 2. Runde.
export function simulate(track, teamId, difficulty, skill, grip, laps = 1) {
  return new Promise((resolve) => {
    const car = new Car({ teamId, controller: new AIController(difficulty, skill), track });
    car.controller.others = [car];
    car.frozen = false;
    car.physics.gripFactor = grip;
    car.drsAvailable = true;
    car.ers = 1;
    car.placeAt(track.length - 14, 0);
    const marks = [];
    let need = track.length + 14;
    let dist = 0, prev = car.proj.s, steps = 0;
    const chunk = () => {
      for (let k = 0; k < 1500; k++) {
        car.update(DT);
        steps++;
        let d = car.proj.s - prev;
        if (d < -track.length / 2) d += track.length;
        if (d > track.length / 2) d -= track.length;
        dist += d;
        prev = car.proj.s;
        if (dist >= need) { marks.push(steps * DT); need += track.length; }
        if (marks.length >= laps || steps > 240 * laps / DT) {
          car.object.traverse((o) => o.geometry?.dispose?.());
          if (laps === 1) return resolve(marks[0] ?? steps * DT);
          return resolve(marks.map((m, i) => m - (marks[i - 1] || 0)));
        }
      }
      setTimeout(chunk, 0);
    };
    chunk();
  });
}

// KI-Runden aufzeichnen (für den Medaillen-Geist): 2 Runden ab stehendem Start, 20 Positionen pro Sekunde.
// Ergebnis: { times: [t1, t2], data: [[x, z, yaw, …] Runde 1, … Runde 2] }
export function recordLaps(track, grip, laps = 2) {
  return new Promise((resolve) => {
    const car = new Car({ teamId: 'redbull', controller: new AIController('pro', 1), track });
    car.controller.others = [car];
    car.frozen = false;
    car.physics.gripFactor = grip;
    car.drsAvailable = true;
    car.ers = 1;
    car.placeAt(track.length - 14, 0);
    const times = [], data = [[]];
    let need = track.length + 14, dist = 0, prev = car.proj.s, steps = 0, lapStart = 0, nextSample = 0;
    const chunk = () => {
      for (let k = 0; k < 1500; k++) {
        car.update(DT);
        steps++;
        const t = steps * DT;
        if (t - lapStart >= nextSample) {
          const p = car.physics;
          data[data.length - 1].push(+p.position.x.toFixed(2), +p.position.z.toFixed(2), +p.yaw.toFixed(3));
          nextSample += 1 / 20;
        }
        let d = car.proj.s - prev;
        if (d < -track.length / 2) d += track.length;
        if (d > track.length / 2) d -= track.length;
        dist += d;
        prev = car.proj.s;
        if (dist >= need) {
          times.push(t - lapStart);
          lapStart = t; nextSample = 0; need += track.length;
          if (times.length < laps) data.push([]);
        }
        if (times.length >= laps || steps > 240 * laps / DT) {
          car.object.traverse((o) => o.geometry?.dispose?.());
          return resolve(times.length >= laps ? { times, data } : null);
        }
      }
      setTimeout(chunk, 0);
    };
    chunk();
  });
}

// Alle Gegner simulieren. teams = [{ teamId, skill }]
export async function simulateQualifying(track, teams, difficulty, grip) {
  const out = [];
  for (const t of teams) {
    const time = await simulate(track, t.teamId, difficulty, t.skill, grip);
    out.push({ teamId: t.teamId, time });
  }
  return out;
}

// Ergebnis-Tafel (wie die TV-Grafik nach dem Qualifying)
export function showQualiResults(list, { playerName, invalid, onRace, onRetry, onMenu }) {
  document.querySelector('#quali-ui')?.remove();
  const el = document.createElement('div');
  el.id = 'quali-ui';
  const pole = list.find((r) => !r.invalid)?.time || 0;
  const rows = list.map((r, i) => `
    <div class="q-row ${r.player ? 'me' : ''}" style="--i:${i}">
      <span class="q-pos">${i + 1}</span>
      <i style="background:${r.color}"></i>
      <b>${esc(r.player ? playerName : r.name)}</b>
      <span class="q-time">${r.invalid ? 'gestrichen' : formatTime(r.time)}</span>
      <span class="q-gap">${r.invalid ? '' : i === 0 ? 'Pole' : '+' + (r.time - pole).toFixed(3)}</span>
    </div>`).join('');
  const me = list.findIndex((r) => r.player) + 1;
  el.innerHTML = `
    <div class="q-card panel">
      <div class="label">Qualifying</div>
      <h1 class="neon-title">${invalid ? 'Runde gestrichen' : me === 1 ? 'Pole Position!' : `Startplatz ${me}`}</h1>
      ${invalid ? '<p class="q-note">Track Limits: Du warst mit allen vier Rädern neben der Strecke. Du startest von hinten.</p>' : ''}
      <div class="q-list">${rows}</div>
      <div class="q-btns">
        <button class="btn go-btn" data-q="race">Zum Rennen</button>
        <button class="btn ghost" data-q="retry">Nochmal fahren</button>
        <button class="btn ghost" data-q="menu">Menü</button>
      </div>
    </div>`;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-q]');
    if (!b) return;
    el.remove();
    ({ race: onRace, retry: onRetry, menu: onMenu })[b.dataset.q]?.();
  });
  document.body.appendChild(el);
}

export function teamInfo(id) {
  const t = TEAMS[id];
  return { name: t?.name || id, color: t?.colors?.primary || '#888' };
}
