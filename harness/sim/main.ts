// Test page of the simulation package: top-down "play strips" (several moments of one run side by side).
// URL parameters: mode=training|match, seed, n (skaters per team), t0 (s), dt (s between panels), cols, rows,
// bot=idle|attack|pass|stop (scripted human input), human=0|1.
import { SAMPLE_TEAMS } from '../../src/data/teams';
import { FACEOFF_SPOTS, RINK } from '../../src/shared/rink';
import type { InputFrame, MatchConfig, MatchState } from '../../src/shared/types';
import { createSim } from '../../src/sim';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number): number => (q.has(k) ? Number(q.get(k)) : d);
const mode = q.get('mode') === 'match' ? 'match' : 'training';
const bot = q.get('bot') ?? 'attack';
const human = num('human', mode === 'training' ? 1 : 0) === 1;
const cols = num('cols', 3);
const rows = num('rows', 2);
const t0 = num('t0', 2.5);
const dt = num('dt', 1.5);

const cfg: MatchConfig = {
  seed: num('seed', 7),
  mode,
  periods: 3,
  periodSeconds: num('period', 60),
  skatersPerTeam: num('n', mode === 'training' ? 3 : 5),
  goalies: [mode === 'match', true],
  human: [human, false],
  difficulty: 1,
  teams: SAMPLE_TEAMS,
};
const sim = createSim(cfg);
const st = sim.state;

function botInput(s: MatchState): InputFrame {
  const f: InputFrame = { moveX: 0, moveZ: 0, sprint: false, shoot: false, pass: false };
  const id = s.controlledId[0];
  if (id < 0 || bot === 'idle') return f;
  const me = s.skaters[id]!;
  const dir = s.attackDir[0];
  const t = s.tick / 60;
  if (bot === 'attack') {
    if (me.hasPuck) {
      const tx = dir * 17;
      const dx = tx - me.x;
      const dz = 1.5 - me.z;
      const d = Math.hypot(dx, dz) || 1;
      f.moveX = dx / d;
      f.moveZ = dz / d;
      if ((dir * me.x > 13 && dir * me.x < 22)) f.shoot = Math.floor(t * 60) % 40 < 7;
    } else {
      const dx = s.puck.x - me.x;
      const dz = s.puck.z - me.z;
      const d = Math.hypot(dx, dz) || 1;
      f.moveX = dx / d;
      f.moveZ = dz / d;
    }
  } else if (bot === 'pass') {
    f.moveX = dir * 0.7;
    f.moveZ = Math.sin(t * 1.3) * 0.7;
    f.pass = me.hasPuck && Math.floor(t * 60) % 90 < 5;
  } else if (bot === 'stop') {
    // skate up and down the ice with hockey stops
    f.moveX = Math.floor(t / 2.5) % 2 === 0 ? 1 : -1;
    f.sprint = true;
  }
  return f;
}

const PW = 420;
const PH = 196;
const cv = document.getElementById('c') as HTMLCanvasElement;
cv.width = cols * PW;
cv.height = rows * PH;
const g = cv.getContext('2d')!;
const S = (PW - 16) / RINK.length;
const X = (x: number): number => PW / 2 + x * S;
const Z = (z: number): number => PH / 2 + 8 + z * S;

interface Trail { px: number[]; pz: number[]; sx: number[][]; sz: number[][] }

function drawRink(): void {
  g.fillStyle = '#eef4f8';
  g.strokeStyle = '#33414f';
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(X(-RINK.halfL), Z(-RINK.halfW), RINK.length * S, RINK.width * S, RINK.cornerR * S);
  g.fill();
  g.stroke();
  g.lineWidth = 1;
  const vline = (x: number, c: string, w: number): void => {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(X(x), Z(-RINK.halfW));
    g.lineTo(X(x), Z(RINK.halfW));
    g.stroke();
  };
  vline(0, '#d04040', 2);
  vline(-RINK.blueLineX, '#3d6fd6', 2);
  vline(RINK.blueLineX, '#3d6fd6', 2);
  vline(-RINK.goalLineX, '#d04040', 0.7);
  vline(RINK.goalLineX, '#d04040', 0.7);
  g.fillStyle = '#d04040';
  for (const sp of FACEOFF_SPOTS) {
    g.beginPath();
    g.arc(X(sp.x), Z(sp.z), 1.5, 0, 6.3);
    g.fill();
  }
  g.strokeStyle = '#7a1c1c';
  g.lineWidth = 1.5;
  for (const sg of [-1, 1]) {
    g.strokeRect(X(sg > 0 ? RINK.goalLineX : -RINK.goalLineX - RINK.goalD), Z(-RINK.goalW / 2), RINK.goalD * S, RINK.goalW * S);
  }
}

function panel(col: number, row: number, tr: Trail): void {
  g.save();
  g.translate(col * PW, row * PH);
  g.fillStyle = '#10151c';
  g.fillRect(0, 0, PW, PH);
  drawRink();
  // trails
  for (let i = 0; i < st.skaters.length; i++) {
    g.strokeStyle = st.skaters[i]!.team === 0 ? 'rgba(30,70,150,0.35)' : 'rgba(210,90,30,0.35)';
    g.lineWidth = 1;
    g.beginPath();
    for (let k = 0; k < tr.sx[i]!.length; k++) {
      if (k === 0) g.moveTo(X(tr.sx[i]![k]!), Z(tr.sz[i]![k]!));
      else g.lineTo(X(tr.sx[i]![k]!), Z(tr.sz[i]![k]!));
    }
    g.stroke();
  }
  g.strokeStyle = '#000';
  g.lineWidth = 1;
  g.setLineDash([2, 2]);
  g.beginPath();
  for (let k = 0; k < tr.px.length; k++) {
    if (k === 0) g.moveTo(X(tr.px[k]!), Z(tr.pz[k]!));
    else g.lineTo(X(tr.px[k]!), Z(tr.pz[k]!));
  }
  g.stroke();
  g.setLineDash([]);
  for (const s of st.skaters) {
    const c = s.team === 0 ? '#1e4696' : '#d25a1e';
    g.fillStyle = s.role === 'G' ? (s.team === 0 ? '#7fa6e8' : '#f0b080') : c;
    g.beginPath();
    g.arc(X(s.x), Z(s.z), Math.max(3, 0.4 * S), 0, 6.3);
    g.fill();
    if (s.controlled) {
      g.strokeStyle = '#12b34a';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(X(s.x), Z(s.z), 0.75 * S, 0, 6.3);
      g.stroke();
    }
    // facing (dark) and aim / stick (thin)
    g.strokeStyle = '#111';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(X(s.x), Z(s.z));
    g.lineTo(X(s.x + Math.cos(s.facing) * 0.9), Z(s.z + Math.sin(s.facing) * 0.9));
    g.stroke();
    g.strokeStyle = c;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(X(s.x), Z(s.z));
    g.lineTo(X(s.x + Math.cos(s.aim) * 1.3), Z(s.z + Math.sin(s.aim) * 1.3));
    g.stroke();
    if (s.saving) {
      g.fillStyle = '#c0188f';
      g.beginPath();
      g.arc(X(s.reachX), Z(s.reachZ), 2, 0, 6.3);
      g.fill();
    }
    g.fillStyle = '#111';
    g.font = '8px sans-serif';
    let tag = s.role;
    if (s.action !== 'none') tag += ' ' + s.action;
    if (s.braking > 0.3) tag += ' STOP';
    if (s.backward) tag += ' rw';
    if (s.stance !== 'stand') tag += ' ' + s.stance;
    g.fillText(tag, X(s.x) + 5, Z(s.z) - 5);
  }
  const p = st.puck;
  g.fillStyle = '#000';
  g.beginPath();
  g.arc(X(p.x), Z(p.z), 2.5 + p.y * 2, 0, 6.3);
  g.fill();
  g.fillStyle = '#e6edf3';
  g.font = '10px sans-serif';
  const ev = evLog.slice(-6).join(' ');
  g.fillText(`t=${(st.tick / 60).toFixed(1)}s ${st.phase} P${st.period} ${st.clock.toFixed(0)}s  ${st.score[0]}:${st.score[1]}  Schuesse ${st.shots[0]}:${st.shots[1]}  ${ev}`, 6, 11);
  g.restore();
}

const evLog: string[] = [];
const counts: Record<string, number> = {};
function run(seconds: number, tr: Trail): void {
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i++) {
    sim.step([human ? botInput(st) : null, null]);
    for (const e of st.events) {
      counts[e.type] = (counts[e.type] ?? 0) + 1;
      if (e.type !== 'stop' && e.type !== 'boards' && e.type !== 'receive') evLog.push(e.type === 'shot' ? e.kind : e.type === 'whistle' ? 'w:' + e.reason : e.type);
    }
    tr.px.push(st.puck.x);
    tr.pz.push(st.puck.z);
    for (let k = 0; k < st.skaters.length; k++) {
      tr.sx[k]!.push(st.skaters[k]!.x);
      tr.sz[k]!.push(st.skaters[k]!.z);
    }
  }
}
function newTrail(): Trail {
  return { px: [], pz: [], sx: st.skaters.map(() => []), sz: st.skaters.map(() => []) };
}

let tr = newTrail();
run(t0, tr);
for (let r = 0; r < rows; r++) {
  for (let c = 0; c < cols; c++) {
    panel(c, r, tr);
    evLog.length = 0;
    tr = newTrail();
    run(dt, tr);
  }
}
const w = window as unknown as { __ready: boolean; __stats: unknown };
w.__stats = { counts, score: st.score, shots: st.shots, tick: st.tick, hash: sim.hash() };
w.__ready = true;
