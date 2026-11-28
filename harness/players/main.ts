/**
 * Test page of the player package (M1.2). The picture depends only on the URL:
 *   ?mode=sheet|motion  &cam=near|far  &t=<seconds>  &q=low|mid|high  &ang=<deg>  (camera angle of the sheet tiles)
 * Sets window.__ready and window.__stats = { drawCalls, triangles, genMs, animMsPerFrame, checks, ... }.
 */
import * as THREE from 'three';
import { SAMPLE_TEAMS } from '../../src/data/teams';
import { createPlayersDebug, type PlayerProbe } from '../../src/render/characters';
import { RINK, SIM_DT } from '../../src/shared';
import type { GoalieStance, MatchState, Quality, Role, SkaterAction, SkaterState, TeamId } from '../../src/shared';

const params = new URLSearchParams(location.search);
const mode = params.get('mode') === 'motion' ? 'motion' : 'sheet';
const camMode = params.get('cam') === 'far' ? 'far' : 'near';
const tParam = Number(params.get('t') ?? '3');
const quality = (params.get('q') ?? 'high') as Quality;
const tileAng = (Number(params.get('ang') ?? '70') * Math.PI) / 180;
const REFLECT_LAYER = 3;

// ------------------------------------------------------------------ scene: neutral light ice, simple light
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = quality !== 'low';
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xaebbc8);
const ice = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), new THREE.MeshStandardMaterial({ color: 0xeef3f7, roughness: 0.45 }));
ice.rotation.x = -Math.PI / 2;
ice.receiveShadow = true;
scene.add(ice);
scene.add(new THREE.HemisphereLight(0xffffff, 0xc4d2e0, 1.25));
const sun = new THREE.DirectionalLight(0xffffff, 2.1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.02;
scene.add(sun);
scene.add(sun.target);
function aimSun(cx: number, cz: number, half: number): void {
  sun.position.set(cx + 7, 22, cz + 9);
  sun.target.position.set(cx, 0, cz);
  const c = sun.shadow.camera;
  c.left = -half;
  c.right = half;
  c.top = half;
  c.bottom = -half;
  c.near = 1;
  c.far = 60;
  c.updateProjectionMatrix();
}
const puckMesh = new THREE.Mesh(
  new THREE.CylinderGeometry(RINK.puckR, RINK.puckR, RINK.puckH, 16),
  new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.5 }),
);
puckMesh.castShadow = true;
scene.add(puckMesh);
{
  // a plain goal frame and goal line so the goalie has context
  const red = new THREE.MeshStandardMaterial({ color: 0xc8202a, roughness: 0.5 });
  const gx = RINK.goalLineX;
  const post = new THREE.CylinderGeometry(RINK.postR, RINK.postR, RINK.goalH, 8);
  for (const z of [-RINK.goalW / 2, RINK.goalW / 2]) {
    const m = new THREE.Mesh(post, red);
    m.position.set(gx, RINK.goalH / 2, z);
    scene.add(m);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(RINK.postR, RINK.postR, RINK.goalW, 8), red);
  bar.rotation.x = Math.PI / 2;
  bar.position.set(gx, RINK.goalH, 0);
  scene.add(bar);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(RINK.goalLineW, 26), new THREE.MeshBasicMaterial({ color: 0xd04a50 }));
  line.rotation.x = -Math.PI / 2;
  line.position.set(gx, 0.004, 0);
  scene.add(line);
  const blue = new THREE.Mesh(new THREE.PlaneGeometry(RINK.lineW, 26), new THREE.MeshBasicMaterial({ color: 0x3f6fc4 }));
  blue.rotation.x = -Math.PI / 2;
  blue.position.set(RINK.blueLineX, 0.004, 0);
  scene.add(blue);
}

// ------------------------------------------------------------------ fake match state
function skater(id: number, team: TeamId, role: Role, rosterIndex: number): SkaterState {
  return {
    id,
    team,
    role,
    rosterIndex,
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    facing: 0,
    aim: 0,
    backward: false,
    braking: 0,
    sprinting: false,
    stamina: 1,
    action: 'none',
    actionT: 0,
    actionDur: 0,
    charge: 0,
    hasPuck: false,
    controlled: false,
    stance: 'stand',
    stanceT: 0,
    saving: false,
    reachX: 0,
    reachY: 0,
    reachZ: 0,
  };
}
function matchState(skaters: SkaterState[]): MatchState {
  return {
    tick: 0,
    phase: 'play',
    phaseT: 0,
    period: 1,
    clock: 1200,
    score: [0, 0],
    shots: [0, 0],
    attackDir: [1, -1],
    faceoffSpot: 0,
    skaters,
    puck: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, carrier: -1, lastTouch: -1 },
    events: [],
    controlledId: [0, -1],
  };
}
const sm = (x: number): number => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

// ------------------------------------------------------------------ motion script (12 players)
const T1 = 1.2;
const TL = 4.4;
const T2 = T1 + TL;
const TS = 0.7;
const T3 = T2 + TS;
const T_SH = T3 + 0.65;
const SH_DUR = 0.4;
const T_END = 7.6;
const CX = 15;
const LA = 3.6;
const LB = 1.4;
const W = (Math.PI * 2) / TL;
const V0 = W * Math.hypot(LA, 2 * LB);
const D0X = (LA * W) / V0;
const D0Z = (2 * LB * W) / V0;
const GOALIE_X = RINK.goalLineX - 0.9;
const SAVE = { x: GOALIE_X - 0.25, y: 1.18, z: 0.62 };

function posA(t: number, out: { x: number; z: number }): void {
  if (t < T1) {
    const s = 0.5 * (V0 / T1) * t * t - (V0 * T1) / 2;
    out.x = CX + D0X * s;
    out.z = D0Z * s;
  } else if (t < T2) {
    const u = t - T1;
    out.x = CX + LA * Math.sin(W * u);
    out.z = LB * Math.sin(2 * W * u);
  } else {
    const u = Math.min(t - T2, TS);
    const s = V0 * u - 0.5 * (V0 / TS) * u * u;
    out.x = CX + D0X * s;
    out.z = D0Z * s;
  }
}

interface Ambient {
  team: TeamId;
  role: Role;
  ri: number;
  cx: number;
  cz: number;
  r: number;
  w: number;
  ph: number;
  sprint?: boolean;
  facing?: number;
}
const AMBIENT: Ambient[] = [
  { team: 0, role: 'LW', ri: 1, cx: 8, cz: -6, r: 3.2, w: 1.5, ph: 0.3, sprint: true },
  { team: 0, role: 'RW', ri: 2, cx: 21, cz: 7, r: 2.8, w: -1.3, ph: 1.9 },
  { team: 0, role: 'LD', ri: 3, cx: 5.5, cz: 5, r: 3.6, w: 1.0, ph: 4.0 },
  { team: 0, role: 'RD', ri: 4, cx: 10, cz: 8.5, r: 0, w: 0, ph: 0, facing: -0.9 },
  { team: 0, role: 'G', ri: 5, cx: 3.2, cz: 0, r: 0, w: 0, ph: 0, facing: 0 },
  { team: 1, role: 'C', ri: 0, cx: 13, cz: -7.5, r: 2.6, w: -1.7, ph: 2.6, sprint: true },
  { team: 1, role: 'LW', ri: 1, cx: 24, cz: -6.5, r: 2.2, w: 1.4, ph: 5.1 },
  { team: 1, role: 'RW', ri: 2, cx: 15.5, cz: 5.5, r: 2.4, w: 1.2, ph: 0.9 },
  { team: 1, role: 'RD', ri: 4, cx: 19.5, cz: -4.2, r: 0, w: 0, ph: 0, facing: 2.6 },
];

function motionSkaters(): SkaterState[] {
  const list = [skater(0, 0, 'C', 0), skater(1, 1, 'LD', 3), skater(2, 1, 'G', 5)];
  AMBIENT.forEach((a, i) => list.push(skater(3 + i, a.team, a.role, a.ri)));
  return list;
}

const pa = { x: 0, z: 0 };
const pb = { x: 0, z: 0 };
function motion(state: MatchState, t: number): void {
  const s = state.skaters;
  const h = 0.002;
  // --- A: accelerate, figure-eight with the puck, hockey stop, windup, shot
  const A = s[0];
  posA(t, pa);
  posA(t + h, pb);
  let vx = (pb.x - pa.x) / h;
  let vz = (pb.z - pa.z) / h;
  if (t >= T3) {
    vx = 0;
    vz = 0;
  }
  A.x = pa.x;
  A.z = pa.z;
  A.vx = vx;
  A.vz = vz;
  A.aim = Math.atan2(-A.z, GOALIE_X - A.x);
  const d0 = Math.atan2(D0Z, D0X);
  if (Math.hypot(vx, vz) > 0.5) A.facing = Math.atan2(vz, vx);
  else A.facing = d0 + wrap(A.aim - d0) * sm((t - T3) / 0.45);
  A.sprinting = t < T1;
  A.braking = t >= T2 && t < T3 ? 1 : 0;
  A.controlled = true;
  A.hasPuck = t < T_SH;
  A.action = 'none';
  A.actionT = 0;
  A.actionDur = 0;
  A.charge = 0;
  if (t >= T3 + 0.05 && t < T_SH) {
    A.action = 'windup';
    A.actionT = t - T3 - 0.05;
    A.charge = Math.min(1, A.actionT / 0.5);
  } else if (t >= T_SH && t < T_SH + SH_DUR) {
    A.action = 'shoot';
    A.actionT = t - T_SH;
    A.actionDur = SH_DUR;
    A.charge = 1;
  }
  // puck: carried on the forehand side with a little stickhandling, then shot at the glove side
  const p = state.puck;
  const carry = (tt: number, out: { x: number; y: number; z: number }): void => {
    const f = A.facing;
    const side = 0.36 + 0.14 * Math.sin(Math.PI * 2 * 2.2 * tt);
    out.x = A.x + Math.cos(f) * 1.05 + Math.sin(f) * side;
    out.z = A.z + Math.sin(f) * 1.05 - Math.cos(f) * side;
    out.y = 0;
  };
  if (t < T_SH) {
    carry(Math.min(t, T3), p);
    p.carrier = 0;
  } else {
    carry(T3, p);
    const rel = T_SH + 0.12;
    const fl = Math.hypot(SAVE.x - p.x, SAVE.z - p.z) / 28;
    const k = Math.min(1, Math.max(0, (t - rel) / fl));
    p.x += (SAVE.x - p.x) * k;
    p.z += (SAVE.z - p.z) * k;
    p.y = SAVE.y * k;
    p.carrier = -1;
  }
  // --- B: skating backwards on a circle
  const Bk = s[1];
  {
    const a = 0.4 + 1.1 * t;
    Bk.x = 22.3 + 2.4 * Math.cos(a);
    Bk.z = 2.4 * Math.sin(a) - 3.6;
    Bk.vx = -2.4 * 1.1 * Math.sin(a);
    Bk.vz = 2.4 * 1.1 * Math.cos(a);
    Bk.facing = Math.atan2(-Bk.vz, -Bk.vx);
    Bk.aim = Bk.facing;
    Bk.backward = true;
  }
  // --- goalie: follows the puck, drops once, glove save at the end
  const G = s[2];
  {
    const gz = (tt: number): number => Math.max(-0.45, Math.min(0.45, 0.35 * Math.sin(0.9 * tt)));
    G.x = GOALIE_X;
    G.z = gz(t);
    G.vx = 0;
    G.vz = (gz(t + h) - gz(t)) / h;
    G.facing = Math.PI;
    G.aim = Math.atan2(p.z - G.z, p.x - G.x);
    G.stance = t > 3.0 && t < 3.7 ? 'butterfly' : 'stand';
    G.saving = t >= T_SH + 0.14;
    G.reachX = SAVE.x;
    G.reachY = SAVE.y;
    G.reachZ = SAVE.z;
  }
  // --- nine more players so both teams are on the ice
  for (let i = 0; i < AMBIENT.length; i++) {
    const a = AMBIENT[i];
    const k = s[3 + i];
    if (a.r === 0) {
      k.x = a.cx;
      k.z = a.cz;
      k.facing = a.facing ?? 0;
      k.aim = Math.atan2(p.z - k.z, p.x - k.x);
      continue;
    }
    const ang = (tt: number): number => a.ph + a.w * tt + 0.45 * Math.sin(0.9 * tt + a.ph);
    const a0 = ang(t);
    const a1 = ang(t + h);
    k.x = a.cx + a.r * Math.cos(a0);
    k.z = a.cz + a.r * Math.sin(a0);
    k.vx = (a.cx + a.r * Math.cos(a1) - k.x) / h;
    k.vz = (a.cz + a.r * Math.sin(a1) - k.z) / h;
    k.facing = Math.atan2(k.vz, k.vx);
    k.aim = k.facing;
    k.sprinting = !!a.sprint && Math.sin(0.9 * t + a.ph) > 0;
  }
  state.tick = Math.round(t / SIM_DT);
}

// ------------------------------------------------------------------ pose sheet
interface Pose {
  name: string;
  role?: Role;
  speed?: (tau: number) => number;
  lat?: number;
  omega?: number;
  backward?: boolean;
  braking?: (tau: number) => number;
  sprint?: boolean;
  action?: (tau: number) => SkaterAction;
  actionT?: (tau: number) => number;
  actionDur?: number;
  charge?: number;
  hasPuck?: boolean;
  stance?: GoalieStance;
  /** save target in the player's frame: [left, up, forward] */
  reach?: [number, number, number];
  phase?: number;
}
const accel = (tau: number): number => Math.max(0, 6 + 4.5 * tau);
const ALL_POSES: Pose[] = [
  { name: 'Bereit' },
  { name: 'Schritt 1', speed: accel, sprint: true, phase: 0.05 },
  { name: 'Schritt 2', speed: accel, sprint: true, phase: 0.3 },
  { name: 'Schritt 3', speed: accel, sprint: true, phase: 0.55 },
  { name: 'Schritt 4', speed: accel, sprint: true, phase: 0.8 },
  { name: 'Gleiten', speed: () => 6.5 },
  { name: 'Kurve links', speed: () => 6, omega: -1.4, sprint: true, phase: 0.62 },
  { name: 'Kurve rechts', speed: () => 6, omega: 1.4 },
  { name: 'Rückwärts', speed: () => 4, backward: true },
  { name: 'Stopp', speed: (t) => (t < -0.3 ? 7 : Math.max(0, 7 * (1 - (t + 0.3) / 0.6))), braking: (t) => (t > -0.3 ? 1 : 0) },
  { name: 'Mit Puck', speed: () => 5, hasPuck: true },
  { name: 'Ausholen', action: (t) => (t > -0.7 ? 'windup' : 'none'), actionT: (t) => t + 0.7, charge: 0.95 },
  {
    name: 'Schuss',
    action: (t) => (t > -0.2 ? 'shoot' : t > -0.8 ? 'windup' : 'none'),
    actionT: (t) => (t > -0.2 ? t + 0.2 : t + 0.8),
    actionDur: 0.4,
    charge: 0.95,
  },
  { name: 'Pass', action: (t) => (t > -0.16 ? 'pass' : 'none'), actionT: (t) => t + 0.16, actionDur: 0.3 },
  { name: 'Check', speed: () => 5, action: (t) => (t > -0.2 ? 'check' : 'none'), actionT: (t) => t + 0.2, actionDur: 0.4 },
  { name: 'Am Boden', action: (t) => (t > -1.5 ? 'down' : 'none'), actionT: (t) => t + 1.5 },
  { name: 'Jubel', speed: () => 2, action: (t) => (t > -1.2 ? 'celebrate' : 'none'), actionT: (t) => t + 1.2 },
  { name: 'Torwart: Grundstellung', role: 'G' },
  { name: 'Torwart: Butterfly', role: 'G', stance: 'butterfly' },
  { name: 'Torwart: Fanghand hoch', role: 'G', reach: [0.78, 1.3, 0.3] },
  { name: 'Torwart: Schoner tief', role: 'G', stance: 'butterfly', reach: [-0.75, 0.14, 0.2] },
  { name: 'Stockstoß (Poke)', speed: () => 3, action: (t) => (t > -0.22 ? 'poke' : 'none'), actionT: (t) => t + 0.22, actionDur: 0.45 },
  { name: 'Bully', action: () => 'faceoff', actionT: (t) => t + 2 },
  { name: 'Straucheln', speed: () => 4, action: (t) => (t > -0.3 ? 'stumble' : 'none'), actionT: (t) => t + 0.3, actionDur: 0.6 },
  { name: 'Annahme', speed: () => 3, action: (t) => (t > -0.12 ? 'receive' : 'none'), actionT: (t) => t + 0.12, actionDur: 0.25 },
  { name: 'Torwart: Stockhand hoch', role: 'G', reach: [-0.7, 1.15, 0.3] },
  { name: 'Torwart: Puck sichern', role: 'G', stance: 'cover' },
  { name: 'Torwart: Rutschen', role: 'G', stance: 'slide', lat: 2.2 },
];
// ?sel=0,5,17 shows only these poses (bigger tiles)
const sel = params.get('sel');
const POSES: Pose[] = sel ? sel.split(',').map((v) => ALL_POSES[Number(v)]).filter(Boolean) : ALL_POSES;
const COLS = Math.min(7, POSES.length);
const ROWS = Math.ceil(POSES.length / COLS);
const SHEET_T = 1.8;
const SHEET_N = Math.round(SHEET_T / SIM_DT);
const SHEET_H = 1.2;
const spotOf = (i: number): { x: number; z: number } => ({ x: ((i % COLS) - (COLS - 1) / 2) * 3.3, z: (Math.floor(i / COLS) - (ROWS - 1) / 2) * 3.6 });

function sheetSkaters(): SkaterState[] {
  let ns = 0;
  return POSES.map((p, i) => {
    const team = (i % 2) as TeamId;
    const g = p.role === 'G';
    return skater(i, team, g ? 'G' : (['C', 'LW', 'RW', 'LD', 'RD'] as Role[])[ns % 5], g ? 5 : ns++ % 5);
  });
}
// trajectories, integrated backwards from the spot so every pose ends on its spot at tau = 0
const traj = POSES.map((p, i) => {
  const xs = new Float64Array(SHEET_N + 1);
  const zs = new Float64Array(SHEET_N + 1);
  const spot = spotOf(i);
  xs[SHEET_N] = spot.x;
  zs[SHEET_N] = spot.z;
  for (let k = SHEET_N; k > 0; k--) {
    const tau = (k - SHEET_N) * SIM_DT;
    const hd = SHEET_H + (p.omega ?? 0) * tau;
    const v = (p.speed ? p.speed(tau) : 0) * (p.backward ? -1 : 1);
    const lat = p.lat ?? 0;
    xs[k - 1] = xs[k] - (v * Math.cos(hd) + lat * Math.sin(hd)) * SIM_DT;
    zs[k - 1] = zs[k] - (v * Math.sin(hd) - lat * Math.cos(hd)) * SIM_DT;
  }
  return { xs, zs };
});
function sheet(state: MatchState, k: number): void {
  const tau = (k - SHEET_N) * SIM_DT;
  for (let i = 0; i < POSES.length; i++) {
    const p = POSES[i];
    const s = state.skaters[i];
    const hd = SHEET_H + (p.omega ?? 0) * tau;
    const v = (p.speed ? p.speed(tau) : 0) * (p.backward ? -1 : 1);
    const lat = p.lat ?? 0;
    s.x = traj[i].xs[k];
    s.z = traj[i].zs[k];
    s.vx = v * Math.cos(hd) + lat * Math.sin(hd);
    s.vz = v * Math.sin(hd) - lat * Math.cos(hd);
    s.facing = hd;
    s.aim = hd;
    s.backward = !!p.backward;
    s.braking = p.braking ? p.braking(tau) : 0;
    s.sprinting = !!p.sprint;
    s.action = p.action ? p.action(tau) : 'none';
    s.actionT = p.actionT ? Math.max(0, p.actionT(tau)) : 0;
    s.actionDur = p.actionDur ?? 0;
    s.charge = p.charge ?? 0;
    s.hasPuck = !!p.hasPuck;
    s.stance = p.stance ?? 'stand';
    s.saving = !!p.reach && tau > -0.5;
    if (p.reach) {
      s.reachX = s.x + Math.cos(hd) * p.reach[2] + Math.sin(hd) * p.reach[0];
      s.reachZ = s.z + Math.sin(hd) * p.reach[2] - Math.cos(hd) * p.reach[0];
      s.reachY = p.reach[1];
    }
    if (p.hasPuck) {
      // roster hand decides the forehand side; the sample centre shoots left
      const side = SAMPLE_TEAMS[s.team].roster[s.rosterIndex].hand === 'L' ? 1 : -1;
      state.puck.x = s.x + Math.cos(hd) * 1.05 + Math.sin(hd) * 0.36 * side;
      state.puck.z = s.z + Math.sin(hd) * 1.05 - Math.cos(hd) * 0.36 * side;
      state.puck.y = 0;
    }
  }
  state.tick = k;
}

// ------------------------------------------------------------------ gates over the motion script
interface Checks {
  frames: number;
  plantedMinCm: number;
  plantedMaxCm: number;
  bladePuckMaxCm: number;
  bladePuckFrames: number;
  handGripMaxCm: number;
  handFrames: number;
  nanCount: number;
  /** where the worst values occurred: "skater id @ seconds" */
  bladePuckWorst: string;
  handGripWorst: string;
  pass: boolean;
}
function runChecks(): { checks: Checks; genMs: number; animMsPerFrame: number; atlas: number; tris: number[] } {
  const players = createPlayersDebug({ quality, teams: SAMPLE_TEAMS, reflectLayer: REFLECT_LAYER });
  const state = matchState(motionSkaters());
  const probe: PlayerProbe = { plantedFeet: 0, footMinY: 0, footMaxY: 0, bladeAtPuck: false, bladePuckDist: 0, handsOnStick: 0, handErr: 0, nan: false };
  const c: Checks = { frames: 0, plantedMinCm: 0, plantedMaxCm: 0, bladePuckMaxCm: 0, bladePuckFrames: 0, handGripMaxCm: 0, handFrames: 0, nanCount: 0, bladePuckWorst: '', handGripWorst: '', pass: false };
  const n = Math.round(T_END / SIM_DT);
  let animMs = 0;
  let genMs = 0;
  for (let k = 0; k <= n; k++) {
    motion(state, k * SIM_DT);
    players.onTick(state);
    if (k === 0) genMs = players.debug.genMs;
    const t0 = performance.now();
    players.frame(1, SIM_DT);
    animMs += performance.now() - t0;
    c.frames++;
    for (let i = 0; i < state.skaters.length; i++) {
      players.debug.probe(i, state.puck, probe);
      if (probe.nan) c.nanCount++;
      if (probe.plantedFeet) {
        c.plantedMinCm = Math.min(c.plantedMinCm, probe.footMinY * 100);
        c.plantedMaxCm = Math.max(c.plantedMaxCm, probe.footMaxY * 100);
      }
      if (probe.bladeAtPuck) {
        c.bladePuckFrames++;
        if (probe.bladePuckDist * 100 > c.bladePuckMaxCm) {
          c.bladePuckMaxCm = probe.bladePuckDist * 100;
          c.bladePuckWorst = `${i} @ ${(k * SIM_DT).toFixed(2)} s`;
        }
      }
      if (probe.handsOnStick) {
        c.handFrames++;
        if (probe.handErr * 100 > c.handGripMaxCm) {
          c.handGripMaxCm = probe.handErr * 100;
          c.handGripWorst = `${i} @ ${(k * SIM_DT).toFixed(2)} s`;
        }
      }
    }
  }
  const r3 = (v: number): number => Math.round(v * 1000) / 1000;
  c.plantedMinCm = r3(c.plantedMinCm);
  c.plantedMaxCm = r3(c.plantedMaxCm);
  c.bladePuckMaxCm = r3(c.bladePuckMaxCm);
  c.handGripMaxCm = r3(c.handGripMaxCm);
  c.pass = c.plantedMinCm >= -1 && c.plantedMaxCm <= 2 && c.bladePuckMaxCm < 8 && c.handGripMaxCm <= 3 && c.nanCount === 0 && c.bladePuckFrames > 0;
  const tris = state.skaters.map((_, i) => players.debug.triangles(i));
  const atlas = players.debug.atlasSize;
  players.dispose();
  return { checks: c, genMs: r3(genMs), animMsPerFrame: r3(animMs / c.frames), atlas, tris };
}

// ------------------------------------------------------------------ run
const gate = runChecks();
const players = createPlayersDebug({ quality, teams: SAMPLE_TEAMS, reflectLayer: REFLECT_LAYER });
scene.add(players.root);
const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.3, 200);
const Wpx = window.innerWidth;
const Hpx = window.innerHeight;
let drawCalls = 0;
let triangles = 0;

if (mode === 'motion') {
  const state = matchState(motionSkaters());
  const n = Math.max(0, Math.round(tParam / SIM_DT));
  for (let k = 0; k <= n; k++) {
    motion(state, k * SIM_DT);
    players.onTick(state);
    players.frame(1, SIM_DT);
  }
  puckMesh.position.set(state.puck.x, state.puck.y + RINK.puckH / 2, state.puck.z);
  const A = state.skaters[0];
  if (camMode === 'near') {
    camera.fov = 30;
    camera.position.set(A.x - 3.4, 2.3, A.z + 6.1);
    camera.lookAt(A.x + 0.3, 0.9, A.z);
    aimSun(A.x, A.z, 9);
  } else {
    camera.fov = 22;
    camera.position.set(16, 11, 30);
    camera.lookAt(16, 0.5, 0);
    aimSun(15, 0, 17);
  }
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  drawCalls = renderer.info.render.calls;
  triangles = renderer.info.render.triangles;
} else {
  const state = matchState(sheetSkaters());
  for (let k = 0; k <= SHEET_N; k++) {
    sheet(state, k);
    players.onTick(state);
    players.frame(1, SIM_DT);
  }
  // pin the stride phase of the four stride poses, then re-solve without advancing time
  POSES.forEach((p, i) => {
    if (p.phase !== undefined) players.debug.setPhase(i, p.phase);
  });
  players.frame(1, 0);
  puckMesh.position.set(state.puck.x, state.puck.y + RINK.puckH / 2, state.puck.z);
  aimSun(0, 0, 14);
  if (camMode === 'far') {
    camera.fov = 22;
    camera.position.set(0, 11, 30);
    camera.lookAt(0, 0.5, 0);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    drawCalls = renderer.info.render.calls;
    triangles = renderer.info.render.triangles;
  } else {
    renderer.render(scene, camera);
    drawCalls = renderer.info.render.calls;
    triangles = renderer.info.render.triangles;
    renderer.autoClear = false;
    renderer.setScissorTest(true);
    const tw = Wpx / COLS;
    const th = Hpx / ROWS;
    camera.fov = Number(params.get('fov') ?? '18');
    camera.aspect = tw / th;
    camera.updateProjectionMatrix();
    for (let i = 0; i < POSES.length; i++) {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const s = state.skaters[i];
      const a = s.facing - tileAng;
      players.debug.solo(i);
      camera.position.set(s.x + Math.cos(a) * 6.9, 1.55, s.z + Math.sin(a) * 6.9);
      camera.lookAt(s.x + Math.cos(s.facing) * 0.25, 0.88, s.z + Math.sin(s.facing) * 0.25);
      renderer.setViewport(col * tw, Hpx - (row + 1) * th, tw, th);
      renderer.setScissor(col * tw, Hpx - (row + 1) * th, tw, th);
      renderer.clear();
      renderer.render(scene, camera);
      const lbl = document.createElement('div');
      lbl.className = 'lbl';
      lbl.textContent = POSES[i].name;
      lbl.style.left = `${col * tw + 4}px`;
      lbl.style.top = `${row * th + 4}px`;
      document.body.appendChild(lbl);
    }
    players.debug.solo(-1);
  }
}

const w = window as unknown as { __ready: boolean; __stats: unknown };
w.__stats = {
  drawCalls,
  triangles,
  genMs: gate.genMs,
  animMsPerFrame: gate.animMsPerFrame,
  checks: gate.checks,
  atlasSize: gate.atlas,
  perPlayer: { drawCalls: quality === 'low' ? '1 (+1 instanced blob draw for all players)' : 1, trianglesSkater: gate.tris[0], trianglesGoalie: gate.tris[2] },
  players: gate.tris.length,
  mode,
  cam: camMode,
  quality,
};
w.__ready = true;
