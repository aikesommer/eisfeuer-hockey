/**
 * Test page of work package M1.1 "Arena".
 * URL parameters: t (seconds, the picture depends only on t), q (low|mid|high), side (1|-1), fx/fz (force the focus),
 * players (0 = no stand-ins, for measuring the stage alone), ex (crowd excitement 0..1), live (1 = run in real time),
 * info (1 = show numbers on the page).
 */
import * as THREE from 'three';
import { SAMPLE_TEAMS } from '../../src/data/teams';
import { createStage } from '../../src/render/arena/index';
import type { MatchState, Quality } from '../../src/shared/types';
import { SIM_DT, SIM_HZ } from '../../src/shared/types';

declare global {
  interface Window {
    __ready?: boolean;
    __stage?: unknown;
    __stats?: { drawCalls: number; triangles: number; genMs: number; playerHeightPct: number; [k: string]: unknown };
  }
}

const params = new URLSearchParams(location.search);
const num = (k: string, d: number): number => {
  const v = params.get(k);
  const n = v === null ? NaN : Number(v);
  return Number.isFinite(n) ? n : d;
};
const qParam = params.get('q');
const quality: Quality = qParam === 'low' || qParam === 'high' ? qParam : 'mid';
const side: 1 | -1 = params.get('side') === '-1' ? -1 : 1;
const tEnd = Math.max(0, num('t', 0));
const forced = params.has('fx') || params.has('fz');
const fx = num('fx', 0);
const fz = num('fz', 0);
const withPlayers = params.get('players') !== '0';
const live = params.get('live') === '1';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const stage = createStage(canvas, { quality, teams: SAMPLE_TEAMS });
stage.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
stage.setCameraSide(side);
stage.setExcitement(num('ex', 0.12));
if (forced) stage.setFocusOverride({ x: fx, z: fz });
window.__stage = stage;

// ---- fake but valid match state: no skaters, a puck on a scripted path ----
const state: MatchState = {
  tick: 0,
  phase: 'play',
  phaseT: 0,
  period: 1,
  clock: 1200,
  score: [2, 1],
  shots: [9, 7],
  attackDir: [1, -1],
  faceoffSpot: 0,
  skaters: [],
  puck: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, carrier: -1, lastTouch: -1 },
  events: [],
  controlledId: [-1, -1],
};
const pinPuck = forced && !params.has('t');
function scriptPuck(t: number): void {
  const p = state.puck;
  if (pinPuck) {
    p.x = fx + 1.2;
    p.z = fz + 0.8;
    p.vx = 0;
    p.vz = 0;
    return;
  }
  // sweeps through both zones; faster than 12 m/s around centre ice (speed streak)
  p.x = 26 * Math.sin(0.5 * t);
  p.z = 10 * Math.sin(0.9 * t + 1.0);
  p.vx = 13 * Math.cos(0.5 * t);
  p.vz = 9 * Math.cos(0.9 * t + 1.0);
}
function step(k: number): void {
  state.tick = k;
  state.phaseT = k * SIM_DT;
  state.clock = 1200 - k * SIM_DT;
  scriptPuck(k * SIM_DT);
  stage.onTick(state);
}

// ---- capsule stand-ins for players (harness only) ----
const standIns: THREE.Mesh[] = [];
if (withPlayers) {
  const geo = new THREE.CapsuleGeometry(0.27, 1.31, 4, 12); // 1.85 m tall
  const mats = SAMPLE_TEAMS.map((t) => new THREE.MeshStandardMaterial({ color: t.kit.jersey, roughness: 0.75 }));
  const spots: Array<[number, number, 0 | 1]> = [
    [-2, 1.5, 0], [4, -4.5, 0], [-7, -6, 0], [-21, 3, 0], [-26.2, 0, 0],
    [2.2, 0.3, 1], [7, 4, 1], [21.5, -2.5, 1], [24, 5, 1], [26.2, 0.2, 1],
  ];
  for (const [x, z, team] of spots) {
    const m = new THREE.Mesh(geo, mats[team]);
    m.position.set(x, 0.925, z);
    standIns.push(m);
  }
  // one more at the focus point, so the scale can always be judged there
  standIns.push(new THREE.Mesh(geo, mats[0]));
  for (const m of standIns) {
    m.castShadow = true;
    m.layers.enable(stage.reflectLayer);
    stage.scene.add(m);
  }
}

const focus = { x: 0, z: 0 };
const pa = { x: 0, y: 0 };
const pb = { x: 0, y: 0 };
function present(): void {
  stage.getFocus(focus);
  if (withPlayers) standIns[standIns.length - 1].position.set(focus.x, 0.925, focus.z);
  stage.render();
}
function publish(): void {
  stage.getFocus(focus);
  stage.project(focus.x, 0, focus.z, pa);
  stage.project(focus.x, 1.85, focus.z, pb);
  const pct = (Math.abs(pa.y - pb.y) / window.innerHeight) * 100;
  window.__stats = {
    drawCalls: stage.stats.drawCalls,
    triangles: stage.stats.triangles,
    genMs: Math.round(stage.genMs * 10) / 10,
    playerHeightPct: Math.round(pct * 100) / 100,
    quality,
    standIns: standIns.length,
    focus: { x: Math.round(focus.x * 100) / 100, z: Math.round(focus.z * 100) / 100 },
    pixelRatio: stage.renderer.getPixelRatio(),
  };
  if (params.get('info') === '1') {
    const el = document.getElementById('info');
    if (el) el.textContent = JSON.stringify(window.__stats);
  }
}

// run the script from 0 to t in fixed steps (no wall clock), then draw
const ticks = Math.max(1, Math.round(tEnd * SIM_HZ));
for (let k = 1; k <= ticks; k++) {
  step(k);
  stage.frame(1, SIM_DT);
}
present();
present(); // second pass: all textures and programs are in place, mirror and shadow map are current
publish();
window.__ready = true;

if (live) {
  let k = ticks;
  let acc = 0;
  let last = performance.now();
  const loop = (now: number): void => {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    acc += dt;
    while (acc >= SIM_DT) {
      acc -= SIM_DT;
      step(++k);
    }
    stage.frame(acc / SIM_DT, dt);
    present();
    publish();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
window.addEventListener('resize', () => {
  stage.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
  present();
});
