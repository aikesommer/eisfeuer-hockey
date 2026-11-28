// Schaufenster (Vorschau 1): die Arena mit einem laufenden Spiel Computer gegen Computer.
// Der eigentliche Spielrahmen mit Steuerung, Menues und Ton (src/game) ersetzt diese Datei in Paket M1.4.
import { createStage } from './render/arena/index';
import { createPlayers } from './render/characters/index';
import { createSim } from './sim/index';
import { SAMPLE_TEAMS } from './data/teams';
import { SIM_DT } from './shared/types';
import type { MatchConfig, Quality, Sim } from './shared/types';

const app = document.getElementById('app') as HTMLDivElement;
const canvas = document.createElement('canvas');
canvas.style.display = 'block';
app.appendChild(canvas);

const hud = document.createElement('div');
hud.style.cssText =
  'position:absolute;inset:0;pointer-events:none;font:700 clamp(11px,2.2vmin,18px) system-ui,sans-serif;color:#fff;' +
  'padding:max(6px,env(safe-area-inset-top,0px)) max(10px,env(safe-area-inset-right,0px)) max(6px,env(safe-area-inset-bottom,0px)) max(10px,env(safe-area-inset-left,0px));box-sizing:border-box';
hud.innerHTML =
  '<div id="ef-bug" style="position:absolute;top:inherit;left:50%;transform:translateX(-50%);margin-top:6px;display:flex;white-space:nowrap;border-radius:8px;overflow:hidden;background:rgba(8,14,24,.86);letter-spacing:.04em;font-variant-numeric:tabular-nums"></div>' +
  '<div style="position:absolute;left:0;right:0;bottom:8px;text-align:center;font-weight:600;opacity:.85;text-shadow:0 1px 3px #000">Schaufenster: Computer gegen Computer</div>' +
  '<button id="ef-q" style="pointer-events:auto;position:absolute;right:10px;bottom:8px;font:inherit;color:#fff;background:rgba(8,14,24,.7);border:1px solid rgba(255,255,255,.4);border-radius:8px;padding:6px 10px"></button>';
app.appendChild(hud);
const bug = hud.querySelector('#ef-bug') as HTMLDivElement;
const qBtn = hud.querySelector('#ef-q') as HTMLButtonElement;

const teams = SAMPLE_TEAMS;
let quality: Quality = 'mid';
const stage = createStage(canvas, { quality, teams });
const players = createPlayers({ quality, teams, reflectLayer: stage.reflectLayer });
stage.scene.add(players.root);

const QUALITY_LABEL: Record<Quality, string> = { low: 'niedrig', mid: 'mittel', high: 'hoch' };
function showQuality(): void {
  qBtn.textContent = 'Qualität: ' + QUALITY_LABEL[quality];
}
qBtn.addEventListener('click', () => {
  quality = quality === 'low' ? 'mid' : quality === 'mid' ? 'high' : 'low';
  stage.setQuality(quality);
  players.setQuality(quality);
  layout();
  showQuality();
});
showQuality();

let seed = (Date.now() & 0x7fffffff) || 1;
function newSim(): Sim {
  const config: MatchConfig = {
    seed: seed++,
    mode: 'match',
    periods: 3,
    periodSeconds: 120,
    skatersPerTeam: 5,
    goalies: [true, true],
    human: [false, false],
    difficulty: 1,
    teams,
  };
  return createSim(config);
}
let sim = newSim();
let excitement = 0.25;
let endedT = 0;

function tick(): void {
  sim.step([null, null]);
  const s = sim.state;
  for (const e of s.events) {
    if (e.type === 'goal') excitement = 1;
    else if (e.type === 'shot' || e.type === 'save' || e.type === 'post') excitement = Math.max(excitement, 0.6);
  }
  stage.onTick(s);
  players.onTick(s);
  if (s.phase === 'ended') {
    endedT += SIM_DT;
    if (endedT > 6) {
      endedT = 0;
      sim = newSim();
    }
  }
}

function layout(): void {
  // Im Hochformat wird das Bild um 90 Grad gedreht, damit immer im Querformat gespielt wird.
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const portrait = vh > vw;
  const w = portrait ? vh : vw;
  const h = portrait ? vw : vh;
  app.style.position = 'fixed';
  app.style.inset = 'auto';
  app.style.left = '0';
  app.style.top = '0';
  app.style.width = w + 'px';
  app.style.height = h + 'px';
  app.style.transformOrigin = '0 0';
  app.style.transform = portrait ? `translateX(${vw}px) rotate(90deg)` : 'none';
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  stage.resize(w, h, window.devicePixelRatio || 1);
}
window.addEventListener('resize', layout);
layout();

let lastBug = '';
function drawHud(): void {
  const s = sim.state;
  const m = Math.floor(Math.max(0, s.clock) / 60);
  const sec = Math.floor(Math.max(0, s.clock) % 60);
  const mid = s.phase === 'ended' ? 'Endstand' : `${s.period}. Drittel ${m}:${sec < 10 ? '0' : ''}${sec}`;
  const key = `${s.score[0]}|${s.score[1]}|${mid}`;
  if (key === lastBug) return;
  lastBug = key;
  const cell = 'padding:.35em .7em;display:flex;align-items:center';
  bug.innerHTML =
    `<div style="${cell};background:${teams[0].kit.jersey}">${teams[0].short}</div>` +
    `<div style="${cell};background:#fff;color:#0b1320">${s.score[0]}</div>` +
    `<div style="${cell};font-weight:600;color:#cfe3f5">${mid}</div>` +
    `<div style="${cell};background:#fff;color:#0b1320">${s.score[1]}</div>` +
    `<div style="${cell};background:${teams[1].kit.jersey}">${teams[1].short}</div>`;
}

let last = performance.now();
let acc = 0;
let frames = 0;
function loop(now: number): void {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  acc += dt;
  let steps = 0;
  while (acc >= SIM_DT && steps < 8) {
    tick();
    acc -= SIM_DT;
    steps++;
  }
  if (acc >= SIM_DT) acc = 0;
  excitement = Math.max(0.2, excitement - dt * 0.12);
  stage.setExcitement(excitement);
  const alpha = acc / SIM_DT;
  stage.frame(alpha, dt);
  players.frame(alpha, dt);
  stage.render();
  drawHud();
  frames++;
  const w = window as unknown as { __ready?: boolean; __stats?: unknown };
  if (frames === 2) w.__ready = true;
  w.__stats = { drawCalls: stage.stats.drawCalls, triangles: stage.stats.triangles, quality };
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Testhaken: Simulation ohne Zeichnen vorspulen (fuer Bildschirmfotos).
(window as unknown as { __ef?: unknown }).__ef = {
  skip(seconds: number): void {
    const n = Math.round(seconds / SIM_DT);
    for (let i = 0; i < n; i++) tick();
  },
  state: () => sim.state,
};
