/**
 * Procedural, IK-first player animation. Pure TypeScript (no three.js, no DOM), no per-frame allocations.
 *
 * Everything is solved in the player's model space (+z forward, +x left, +y up, reference-figure metres):
 *   1. gait: skate targets from parametric stride / C-cut / stop curves, planted blades exactly on y = 0
 *   2. pelvis and spine from crouch, lean (turns, stops) and acceleration pitch
 *   3. stick: rigid shaft from the blade target (ready pose, action track, or the puck) to the top hand
 *   4. analytic two-bone IK for both arms and both legs
 * The result is one model-space matrix per bone in `pose` (column-major, 16 floats per bone).
 */
import { B, D, NB } from './rig';

const PI = Math.PI;
const TAU = PI * 2;
const DEG = PI / 180;

export const ACT = {
  none: 0,
  windup: 1,
  shoot: 2,
  pass: 3,
  receive: 4,
  check: 5,
  poke: 6,
  stumble: 7,
  down: 8,
  celebrate: 9,
  faceoff: 10,
} as const;
export const STANCE = { stand: 0, butterfly: 1, slide: 2, cover: 3 } as const;
const N_ACT = 11;

/** Input of one frame, already converted to the player's model space. */
export class AnimInput {
  speed = 0;
  /** velocity along forward / left (model m/s) */
  vf = 0;
  vl = 0;
  /** rate of change of the speed (m/s^2) */
  accel = 0;
  /** heading turn rate in the world convention (rad/s, > 0 = turning to the player's right) */
  turn = 0;
  /** aim relative to the body as a model yaw (> 0 = towards the player's left) */
  aimYaw = 0;
  backward = false;
  braking = 0;
  sprinting = false;
  action = 0;
  actionT = 0;
  actionDur = 0;
  charge = 0;
  hasPuck = false;
  /** puck in model space */
  px = 0;
  py = 0;
  pz = 1;
  stance = 0;
  saving = false;
  /** save target in model space */
  rx = 0;
  ry = 0;
  rz = 0;
}

const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
const sm = (x: number): number => {
  const t = x < 0 ? 0 : x > 1 ? 1 : x;
  return t * t * (3 - 2 * t);
};
const sstep = (a: number, b: number, x: number): number => sm((x - a) / (b - a));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const kf = (dt: number, rate: number): number => 1 - Math.exp(-rate * dt);

// ---- scratch (module level: no allocations per frame)
const Fh = new Float64Array(9);
const Fs = new Float64Array(9);
const Fc = new Float64Array(9);
const Fn = new Float64Array(9);
const Fd = new Float64Array(9);
const mid = new Float64Array(3);
const end = new Float64Array(3);
const footA = new Float64Array(6);
const footY = new Float64Array(6);
const footZ = new Float64Array(6);
const pole = new Float64Array(6);
const hipJ = new Float64Array(6);
const sh = new Float64Array(6);
let tAx = 0;
let tAz = 0;
let tS = 0;
let tC = 1;

function setTilt(lx: number, lz: number): void {
  const l = Math.hypot(lx, lz);
  if (l < 1e-6) {
    tAx = 0;
    tAz = 0;
    tS = 0;
    tC = 1;
    return;
  }
  tAx = lz / l;
  tAz = -lx / l;
  tS = Math.sin(l);
  tC = Math.cos(l);
}

function tiltInto(F: Float64Array, o: number, x: number, y: number, z: number): void {
  // Rodrigues rotation about the horizontal axis (tAx, 0, tAz)
  const d = (tAx * x + tAz * z) * (1 - tC);
  F[o] = x * tC + -tAz * y * tS + tAx * d;
  F[o + 1] = y * tC + (tAz * x - tAx * z) * tS;
  F[o + 2] = z * tC + tAx * y * tS + tAz * d;
}

/** Basis (X, Y, Z columns) for yaw about y, then pitch forward about x, then the body tilt. */
function frameYP(F: Float64Array, yaw: number, pitch: number): void {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  tiltInto(F, 0, cy, 0, -sy);
  tiltInto(F, 3, sp * sy, cp, sp * cy);
  tiltInto(F, 6, cp * sy, -sp, cp * cy);
}

function put(pose: Float32Array, i: number, F: Float64Array, px: number, py: number, pz: number): void {
  const o = i * 16;
  pose[o] = F[0];
  pose[o + 1] = F[1];
  pose[o + 2] = F[2];
  pose[o + 4] = F[3];
  pose[o + 5] = F[4];
  pose[o + 6] = F[5];
  pose[o + 8] = F[6];
  pose[o + 9] = F[7];
  pose[o + 10] = F[8];
  pose[o + 12] = px;
  pose[o + 13] = py;
  pose[o + 14] = pz;
}

/** Bone from its origin, its y axis and a hint for its z axis. */
function putYZ(
  pose: Float32Array,
  i: number,
  px: number,
  py: number,
  pz: number,
  yx: number,
  yy: number,
  yz: number,
  zx: number,
  zy: number,
  zz: number,
): void {
  let l = Math.hypot(yx, yy, yz) || 1;
  yx /= l;
  yy /= l;
  yz /= l;
  let xx = yy * zz - yz * zy;
  let xy = yz * zx - yx * zz;
  let xz = yx * zy - yy * zx;
  l = Math.hypot(xx, xy, xz);
  if (l < 1e-5) {
    // hint parallel to the axis: pick any perpendicular
    if (Math.abs(yy) < 0.9) {
      xx = -yz;
      xy = 0;
      xz = yx;
    } else {
      xx = 1;
      xy = 0;
      xz = 0;
    }
    l = Math.hypot(xx, xy, xz) || 1;
  }
  xx /= l;
  xy /= l;
  xz /= l;
  const o = i * 16;
  pose[o] = xx;
  pose[o + 1] = xy;
  pose[o + 2] = xz;
  pose[o + 4] = yx;
  pose[o + 5] = yy;
  pose[o + 6] = yz;
  pose[o + 8] = xy * yz - xz * yy;
  pose[o + 9] = xz * yx - xx * yz;
  pose[o + 10] = xx * yy - xy * yx;
  pose[o + 12] = px;
  pose[o + 13] = py;
  pose[o + 14] = pz;
}

/** Analytic two-bone IK. Writes the middle joint to `mid` and the (reach-clamped) end to `end`. */
function ik2(
  rx: number,
  ry: number,
  rz: number,
  tx: number,
  ty: number,
  tz: number,
  l1: number,
  l2: number,
  px: number,
  py: number,
  pz: number,
): void {
  let dx = tx - rx;
  let dy = ty - ry;
  let dz = tz - rz;
  const dist = Math.hypot(dx, dy, dz) || 1e-6;
  dx /= dist;
  dy /= dist;
  dz /= dist;
  const c = clamp(dist, Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.998);
  const a = (l1 * l1 - l2 * l2 + c * c) / (2 * c);
  const h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  const pd = px * dx + py * dy + pz * dz;
  px -= dx * pd;
  py -= dy * pd;
  pz -= dz * pd;
  let pl = Math.hypot(px, py, pz);
  if (pl < 1e-5) {
    px = -dz;
    py = 0;
    pz = dx;
    pl = Math.hypot(px, py, pz) || 1;
  }
  mid[0] = rx + dx * a + (px / pl) * h;
  mid[1] = ry + dy * a + (py / pl) * h;
  mid[2] = rz + dz * a + (pz / pl) * h;
  end[0] = rx + dx * c;
  end[1] = ry + dy * c;
  end[2] = rz + dz * c;
}

const frac = (x: number): number => x - Math.floor(x);

/** piecewise-linear key track; keys = [t0, v0, t1, v1, ...] */
function track(u: number, k: readonly number[]): number {
  const n = k.length;
  if (u <= k[0]) return k[1];
  for (let i = 2; i < n; i += 2) {
    if (u <= k[i]) return lerp(k[i - 1], k[i + 1], (u - k[i - 2]) / (k[i] - k[i - 2]));
  }
  return k[n - 1];
}

const SH_SIDE = [0, 0.62, 0.32, 0.52, 0.6, 0.3, 1, 0.02];
const SH_FWD = [0, 0.2, 0.32, 0.8, 0.6, 1.3, 1, 1.22];
const SH_H = [0, D.heelH, 0.32, D.heelH, 0.6, 0.3, 1, 1.0];
const SH_YAW = [0, 0.45, 0.32, 0.1, 0.6, -0.35, 1, -0.55];
const PA_SIDE = [0, 0.6, 0.45, 0.45, 1, 0.22];
const PA_FWD = [0, 0.5, 0.45, 1.05, 1, 1.32];
const PA_H = [0, D.heelH, 0.45, D.heelH, 1, 0.08];

const ARM_R = 0.555;

export class Animator {
  readonly pose = new Float32Array(NB * 16);
  /** planted (upright, on the ice) flags of the left and right skate */
  plantedL = true;
  plantedR = true;
  /** hands that hold the stick this frame */
  topOn = true;
  lowOn = true;
  /** true while the blade is meant to sit exactly at the puck */
  bladeAtPuck = false;
  /** bone index of the top / stick hand and of the other hand */
  readonly topHand: number;
  readonly lowHand: number;
  /** distance from the butt to the grip of each hand (m) */
  gripTop: number;
  gripLow = 0.43;

  private readonly goalie: boolean;
  /** x sign of the forehand / blade side (skater) or of the catching glove (goalie) */
  private readonly o: number;
  private readonly crouch: number;
  private readonly amp: number;
  private readonly cad: number;
  private readonly lg: number;
  private readonly lie: number;
  /** stride cycle 0..1 (public so the harness can pin a phase for the contact sheet) */
  phase: number;
  private time = 0;
  private strideW = 0;
  private backW = 0;
  private stopW = 0;
  private accelS = 0;
  private turnS = 0;
  private lx = 0;
  private lz = 0;
  private tvx = 0;
  private tvz = 1;
  private aimS = 0;
  private headYaw = 0;
  private chargeS = 0;
  private readonly wAct = new Float64Array(N_ACT);
  private readonly tAct = new Float64Array(N_ACT);
  private readonly dAct = new Float64Array(N_ACT);
  private puckW = 0;
  private b1x = 0;
  private b1y = 0;
  private b1z = 1;
  private b2x = 0;
  private b2y = 0;
  private b2z = 1;
  private init = false;
  private gS = 0.36;
  private elev: number;
  private wBf = 0;
  private wCover = 0;
  private wSlide = 0;
  private slideSide = 1;
  private readonly wSave = new Float64Array(4);
  private saveLimb = 0;
  private padSide = 1;
  private wasSaving = false;
  private sx = 0;
  private sy = 0.5;
  private sz = 0.3;
  private gyx = 0;
  private gyy = -1;
  private gyz = 0;

  constructor(seed: number, hand: 'L' | 'R', goalie: boolean) {
    this.goalie = goalie;
    this.o = hand === 'L' ? 1 : -1;
    // small per-player differences so the players do not move in unison
    const r = (n: number): number => frac(Math.sin((seed + 1) * 12.9898 + n * 78.233) * 43758.5453);
    this.crouch = r(1);
    this.amp = 0.88 + 0.22 * r(2);
    this.cad = 0.93 + 0.14 * r(3);
    this.phase = r(4);
    this.topHand = B.HAND + (this.o > 0 ? 1 : 0);
    this.lowHand = B.HAND + (this.o > 0 ? 0 : 1);
    this.gripTop = goalie ? D.gStickGrip : D.stickGrip;
    this.lg = (goalie ? D.gStickLen : D.stickLen) - this.gripTop;
    this.lie = goalie ? D.gLie : D.lie;
    this.elev = this.lie;
  }

  /** normalised time of action i (0..1.5); def = duration used when the sim gives none */
  private env(i: number, def: number): number {
    const d = this.dAct[i] > 0 ? this.dAct[i] : def;
    return clamp(this.tAct[i] / d, 0, 1.5);
  }

  update(dt: number, a: AnimInput): void {
    const g = this.goalie;
    const o = this.o;
    const pose = this.pose;
    const w = this.wAct;
    const tA = this.tAct;
    this.time += dt;
    const time = this.time;

    // ---------------------------------------------------------------- smoothed kinematics and weights
    this.accelS += (a.accel - this.accelS) * kf(dt, 7);
    this.turnS += (a.turn - this.turnS) * kf(dt, 7);
    this.chargeS += (a.charge - this.chargeS) * kf(dt, 14);
    const speed = a.speed;
    const spd01 = clamp(speed / 8, 0, 1);
    if (speed > 0.25) {
      const k = kf(dt, 10);
      this.tvx += (a.vl / speed - this.tvx) * k;
      this.tvz += (a.vf / speed - this.tvz) * k;
    }
    for (let i = 0; i < N_ACT; i++) {
      const on = a.action === i;
      w[i] += ((on ? 1 : 0) - w[i]) * kf(dt, on ? (i === ACT.down ? 6 : 16) : i === ACT.down ? 4 : 9);
      if (on) {
        tA[i] = a.actionT;
        this.dAct[i] = a.actionDur;
      } else tA[i] += dt;
    }
    const wDown = sm(w[ACT.down]);
    const wCel = w[ACT.celebrate];
    const wFo = w[ACT.faceoff];
    const wWind = w[ACT.windup];
    const lift = sstep(0.35, 0.8, this.chargeS);

    const braking = a.braking;
    {
      const t = sstep(0.3, 0.65, braking);
      this.stopW += (t - this.stopW) * kf(dt, t > this.stopW ? 13 : 6);
    }
    const stopW = this.stopW;
    this.backW += ((a.backward && speed > 0.3 ? 1 : 0) - this.backW) * kf(dt, 6);
    const backW = this.backW;
    let strideT = 0;
    if (!g && !a.backward && braking < 0.3 && (speed > 0.2 || this.accelS > 1)) {
      strideT = clamp(Math.max((this.accelS - 0.3) / 1.8, a.sprinting ? 0.85 : 0), 0, 1);
    }
    strideT *= (1 - wDown) * (1 - wFo) * (1 - w[ACT.shoot]) * (1 - wWind) * (1 - 0.8 * wCel);
    this.strideW += (strideT - this.strideW) * kf(dt, strideT > this.strideW ? 7 : 4);
    const strideW = this.strideW;
    const cadence = (0.9 + 1.1 * clamp(Math.abs(this.accelS) / 5, 0, 1) + (speed < 3 && this.accelS > 2 ? 0.6 : 0)) * this.cad;
    this.phase = frac(this.phase + dt * (backW > 0.5 ? 1.25 * this.cad * sstep(0.3, 1.5, speed) : cadence * (0.2 + 0.8 * strideW)));
    const phase = this.phase;

    // lean: into turns, back against the travel direction when stopping
    {
      const roll = clamp(Math.atan((speed * this.turnS) / 9.81), -0.62, 0.62) * (g ? 0.3 : 0.85);
      const tx = -roll - this.tvx * 0.36 * stopW;
      const tz = -this.tvz * 0.36 * stopW;
      const k = kf(dt, 9);
      this.lx += (tx - this.lx) * k;
      this.lz += (tz - this.lz) * k;
    }
    let lx = this.lx;
    let lz = this.lz;

    // ---------------------------------------------------------------- pose accumulators
    let hip: number;
    let pitch: number;
    let widen = 0;
    let lowYaw = 0;
    let chestYaw = 0;
    let shiftX = 0;
    let shiftZ = 0.02;
    let headPitch = 0.22;
    // stick: blade heel target and top-hand locus in the chest-yaw frame (side, fwd) + absolute height
    let bS: number;
    let bF: number;
    let bH: number = D.heelH;
    let tS_: number;
    let tF: number;
    let tH: number;
    let gPref = 0.33;
    let lowOn = 1;
    // free hand (when it is not on the stick), absolute model space
    let fX = 0;
    let fY = 0;
    let fZ = 0;
    let freeAbs = 0;
    let bladeRate = 18;

    if (!g) {
      hip = 0.89 - 0.04 * this.crouch - 0.03 * spd01;
      pitch = 37 + 5 * this.crouch + 6 * spd01 + clamp(this.accelS * 2.0, -8, 13);
      hip -= 0.03 * backW + 0.06 * stopW;
      pitch = lerp(pitch, 27, backW) - 8 * stopW;
      this.aimS += (clamp(a.aimYaw, -1.2, 1.2) - this.aimS) * kf(dt, 10);
      chestYaw = this.aimS * 0.75 * (1 - wCel) * (1 - wDown) + 0.14 * strideW * Math.sin(TAU * phase);
      lowYaw = -o * 1.4 * stopW;
      bS = o * (0.45 + 0.05 * strideW * Math.sin(TAU * phase));
      bF = 1.0;
      tS_ = -o * 0.12;
      tF = 0.17;
      tH = hip + 0.21;

      // --- windup: load the body; a strong charge draws the stick back and up
      if (wWind > 0.001) {
        const c = this.chargeS;
        chestYaw += o * (0.22 + 0.35 * c) * wWind;
        shiftZ -= 0.05 * wWind;
        hip -= 0.03 * wWind;
        pitch += 4 * wWind;
        const wl = wWind * lift;
        bS = lerp(lerp(bS, o * 0.62, wWind), o * 0.86, wl);
        bF = lerp(lerp(bF, 0.55, wWind), -0.5, wl);
        bH = lerp(bH, 0.35 + 0.7 * c, wl);
      }
      // --- shoot: sweep through towards the aim, weight transfer, follow-through
      if (w[ACT.shoot] > 0.001) {
        const ws = w[ACT.shoot];
        const u = this.env(ACT.shoot, 0.4);
        const c = this.chargeS;
        const l0 = lift * clamp(1 - u / 0.2, 0, 1);
        const s0 = lerp(track(u, SH_SIDE), 0.86, l0);
        const f0 = lerp(track(u, SH_FWD), -0.5, l0);
        const h0 = lerp(track(u, SH_H), 0.35 + 0.7 * c, l0);
        bS = lerp(bS, o * s0, ws);
        bF = lerp(bF, f0, ws);
        bH = lerp(bH, h0, ws);
        chestYaw += o * track(u, SH_YAW) * ws;
        shiftZ += lerp(-0.05, 0.12, sm(u)) * ws;
        pitch += 6 * Math.sin(PI * clamp(u, 0, 1)) * ws;
        const ft = sstep(0.5, 1, u) * ws;
        tH += 0.22 * ft;
        tF += 0.14 * ft;
        bladeRate = 42;
      }
      if (w[ACT.pass] > 0.001) {
        const ws = w[ACT.pass];
        const u = this.env(ACT.pass, 0.3);
        bS = lerp(bS, o * track(u, PA_SIDE), ws);
        bF = lerp(bF, track(u, PA_FWD), ws);
        bH = lerp(bH, track(u, PA_H), ws);
        chestYaw += o * lerp(0.15, -0.2, sm(u)) * ws;
        shiftZ += 0.05 * sm(u) * ws;
        bladeRate = 34;
      }
      if (w[ACT.receive] > 0.001) {
        const ws = w[ACT.receive];
        const u = this.env(ACT.receive, 0.25);
        bS = lerp(bS, o * 0.55, ws);
        bF = lerp(bF, 1.32 - 0.28 * sm(u), ws);
      }
      if (w[ACT.check] > 0.001) {
        const ws = w[ACT.check];
        const e = Math.sin(PI * clamp(this.env(ACT.check, 0.4), 0, 1));
        pitch += 9 * ws;
        hip -= 0.05 * ws;
        shiftZ += 0.2 * e * ws;
        chestYaw += o * 0.5 * ws;
        lz += 0.12 * e * ws;
        bS = lerp(bS, o * 0.45, ws);
        bF = lerp(bF, 0.6, ws);
        bH = lerp(bH, 0.45, ws);
        tH += 0.07 * ws;
        tF -= 0.05 * ws;
      }
      if (w[ACT.poke] > 0.001) {
        const ws = w[ACT.poke];
        const e = Math.pow(Math.sin(PI * clamp(this.env(ACT.poke, 0.45), 0, 1)), 0.6);
        lowOn *= 1 - ws;
        bS = lerp(bS, o * 0.1, ws);
        bF = lerp(bF, 1.2 + 0.72 * e, ws);
        tS_ = lerp(tS_, -o * 0.14, ws);
        tF += 0.42 * e * ws;
        tH -= 0.16 * e * ws;
        pitch += 12 * e * ws;
        shiftZ += 0.1 * e * ws;
        hip -= 0.05 * e * ws;
        chestYaw += o * 0.35 * e * ws;
        fX = o * 0.24;
        fY = -0.38;
        fZ = -0.1;
        bladeRate = 30;
      }
      if (w[ACT.stumble] > 0.001) {
        const ws = w[ACT.stumble];
        const d = this.dAct[ACT.stumble];
        const e = d > 0 ? Math.sin(PI * clamp(tA[ACT.stumble] / d, 0, 1)) : 1 - Math.exp(-5 * tA[ACT.stumble]);
        pitch += 26 * e * ws;
        hip -= 0.09 * e * ws;
        lx += 0.2 * Math.sin(11 * time) * e * ws;
        widen += 0.08 * e * ws;
        bS = lerp(bS, o * 0.75, ws * e);
        bH = lerp(bH, 0.3, ws * e);
        tH += 0.1 * e * ws;
      }
      if (wCel > 0.001) {
        const bob = 0.05 * Math.sin(TAU * 1.7 * time);
        hip = lerp(hip, 0.93, wCel);
        pitch = lerp(pitch, 6, wCel);
        bS = lerp(bS, o * 1.1, wCel);
        bF = lerp(bF, 0.22, wCel);
        bH = lerp(bH, 2.02 + bob, wCel);
        tS_ = lerp(tS_, -o * 0.34, wCel);
        tF = lerp(tF, 0.18, wCel);
        tH = lerp(tH, 1.88 + bob, wCel);
        gPref = lerp(gPref, 0.5, wCel);
        headPitch = lerp(headPitch, -0.6, wCel);
      }
      if (wFo > 0.001) {
        hip = lerp(hip, 0.8, wFo);
        pitch = lerp(pitch, 63, wFo);
        widen += 0.11 * wFo;
        bS = lerp(bS, o * 0.1, wFo);
        bF = lerp(bF, 1.55, wFo);
        tS_ = lerp(tS_, -o * 0.1, wFo);
        tF = lerp(tF, 0.4, wFo);
        tH = lerp(tH, 0.82, wFo);
        gPref = lerp(gPref, 0.52, wFo);
        headPitch = lerp(headPitch, 0.0, wFo);
      }
      if (wDown > 0.001) {
        hip = lerp(hip, 0.27, wDown);
        pitch = lerp(pitch, 80, wDown);
        shiftZ -= 0.15 * wDown;
        lowOn *= 1 - wDown;
        bS = lerp(bS, o * 0.85, wDown);
        bF = lerp(bF, 1.75, wDown);
        bH = lerp(bH, 0.03, wDown);
        tS_ = lerp(tS_, -o * 0.28, wDown);
        tF = lerp(tF, 0.85, wDown);
        tH = lerp(tH, 0.09, wDown);
        fX = lerp(fX, o * 0.34, wDown);
        fY = lerp(fY, 0.075, wDown);
        fZ = lerp(fZ, 0.8, wDown);
        freeAbs = wDown;
        headPitch = lerp(headPitch, 0.35, wDown);
      }
    } else {
      // ------------------------------------------------------------ goalie
      const st = a.stance;
      const down = st === STANCE.butterfly || st === STANCE.slide || st === STANCE.cover;
      this.wBf += ((down ? 1 : 0) - this.wBf) * kf(dt, down ? 15 : 7);
      this.wCover += ((st === STANCE.cover ? 1 : 0) - this.wCover) * kf(dt, 8);
      if (st === STANCE.slide && this.wSlide < 0.05 && Math.abs(a.vl) > 0.2) this.slideSide = a.vl > 0 ? 1 : -1;
      this.wSlide += ((st === STANCE.slide ? 1 : 0) - this.wSlide) * kf(dt, 10);
      const bf = this.wBf;
      const cv = this.wCover;
      hip = lerp(0.77, 0.42, bf);
      hip = lerp(hip, 0.38, cv);
      pitch = lerp(lerp(30, 18, bf), 62, cv);
      widen = 0.14;
      lowOn = 0;
      freeAbs = 1;
      this.aimS += (clamp(a.aimYaw, -0.6, 0.6) - this.aimS) * kf(dt, 8);
      chestYaw = this.aimS * 0.4;
      bS = -o * 0.18;
      bF = lerp(0.45, 0.52, bf);
      tS_ = -o * 0.5;
      tF = 0.28;
      tH = lerp(0.61, 0.42, bf);
      fX = o * lerp(0.48, 0.52, bf);
      fY = lerp(1.0, 0.68, bf);
      fZ = 0.36;
      if (cv > 0.001) {
        bS = lerp(bS, -o * 0.1, cv);
        bF = lerp(bF, 0.72, cv);
        tS_ = lerp(tS_, -o * 0.42, cv);
        tF = lerp(tF, 0.52, cv);
        tH = lerp(tH, 0.24, cv);
        const near = Math.hypot(a.px, a.pz) < 1.1 ? 1 : 0;
        fX = lerp(fX, near ? a.px : o * 0.15, cv);
        fY = lerp(fY, near ? a.py + 0.1 : 0.1, cv);
        fZ = lerp(fZ, near ? a.pz : 0.7, cv);
        shiftZ += 0.06 * cv;
      }
      shiftX += this.slideSide * 0.1 * this.wSlide;
      lx += this.slideSide * 0.14 * this.wSlide;
      // saves: the nearest limb reaches for the target
      if (a.saving && !this.wasSaving) {
        if (a.ry > 0.4) this.saveLimb = a.rx * o >= -0.08 ? 0 : 1;
        else if (Math.abs(a.rx) > 0.3) {
          this.saveLimb = 2;
          this.padSide = a.rx > 0 ? 1 : -1;
        } else this.saveLimb = 3;
      }
      this.wasSaving = a.saving;
      if (a.saving) {
        const k = kf(dt, 30);
        this.sx += (a.rx - this.sx) * k;
        this.sy += (a.ry - this.sy) * k;
        this.sz += (a.rz - this.sz) * k;
      }
      for (let i = 0; i < 4; i++) {
        const on = a.saving && this.saveLimb === i;
        this.wSave[i] += ((on ? 1 : 0) - this.wSave[i]) * kf(dt, on ? 22 : 6);
      }
      const rx = this.sx;
      const ry = this.sy;
      const rz = clamp(this.sz, 0.05, 0.9);
      const wg = this.wSave[0];
      if (wg > 0.001) {
        fX = lerp(fX, rx, wg);
        fY = lerp(fY, ry, wg);
        fZ = lerp(fZ, rz, wg);
        shiftX += clamp(rx * 0.22, -0.2, 0.2) * wg;
        lx += clamp(rx * 0.28, -0.3, 0.3) * wg;
        hip += clamp((ry - 1.0) * 0.25, 0, 0.1) * wg * (1 - bf);
      }
      const wb = this.wSave[1];
      if (wb > 0.001) {
        tS_ = lerp(tS_, rx, wb);
        tF = lerp(tF, rz, wb);
        tH = lerp(tH, ry, wb);
        bS = lerp(bS, rx + o * 0.3, wb);
        bF = lerp(bF, rz + 0.2, wb);
        bH = lerp(bH, Math.max(ry - 0.6, 0.02), wb);
        shiftX += clamp(rx * 0.22, -0.2, 0.2) * wb;
        lx += clamp(rx * 0.28, -0.3, 0.3) * wb;
      }
      const wp = this.wSave[2];
      if (wp > 0.001) {
        shiftX += this.padSide * 0.08 * wp;
        lx += this.padSide * 0.18 * wp;
        hip = lerp(hip, 0.44, wp * (1 - bf));
      }
      const wst = this.wSave[3];
      if (wst > 0.001) {
        bS = lerp(bS, rx - o * 0.19, wst);
        bF = lerp(bF, rz, wst);
        tS_ = lerp(tS_, rx - o * 0.5, wst);
        tF = lerp(tF, rz - 0.18, wst);
        hip -= 0.05 * wst * (1 - bf);
      }
      bladeRate = 30;
    }

    // ---------------------------------------------------------------- skates
    const downFeet = wDown;
    for (let s = 0; s < 2; s++) {
      const sd = s === 0 ? 1 : -1;
      const u = frac(phase + (s === 0 ? 0 : 0.5));
      let e = 0;
      let lf = 0;
      if (u < 0.5) e = sm((u - 0.06) / 0.44);
      else if (u < 0.86) {
        const r = (u - 0.5) / 0.36;
        e = 1 - sm(r);
        lf = Math.sin(PI * r);
      }
      const ew = e * strideW * this.amp;
      let x = sd * (0.17 + widen + 0.3 * ew);
      let z = 0.04 - 0.38 * ew;
      let yaw = sd * (0.1 + 0.55 * ew + (g ? 0.12 : 0));
      let y = 0.085 * lf * strideW;
      // crossover hint: in a tight turn the outside skate recovers across the front of the inside one
      const cross = strideW * clamp((Math.abs(this.turnS) - 0.9) / 1.0, 0, 1) * sstep(2.5, 4, speed);
      if (cross > 0.001 && (this.turnS > 0 ? sd > 0 : sd < 0)) {
        x -= sd * 0.2 * cross * (1 - e);
        z += 0.1 * cross * (1 - e);
      }
      if (backW > 0.001) {
        // backward C-cuts: both skates stay on the ice and carve out and in
        const mv = sstep(0.3, 1.5, speed);
        const c = 0.5 - 0.5 * Math.cos(TAU * u);
        const sn = Math.sin(TAU * u);
        x = lerp(x, sd * (0.2 + widen + 0.13 * c * mv), backW);
        z = lerp(z, 0.03 + 0.09 * sn * mv, backW);
        yaw = lerp(yaw, sd * (0.06 - 0.3 * sn * mv), backW);
        y *= 1 - backW;
      }
      if (stopW > 0.001) {
        // hockey stop: both skates side by side, turned across the direction of travel
        x = lerp(x, sd * 0.2, stopW);
        z = lerp(z, sd * 0.03, stopW);
        yaw = lerp(yaw, 0, stopW);
        y *= 1 - stopW;
      }
      if (lowYaw !== 0) {
        const cs = Math.cos(lowYaw);
        const sn = Math.sin(lowYaw);
        const x0 = x;
        x = x0 * cs + z * sn;
        z = -x0 * sn + z * cs;
        yaw += lowYaw;
      }
      // skate edge follows the body lean; the blade line stays on the ice
      const cy = Math.cos(yaw);
      const sy = Math.sin(yaw);
      const rho = clamp((lx * cy - lz * sy) * 0.85, -0.6, 0.6);
      const sr = Math.sin(rho);
      const cr = Math.cos(rho);
      let yx = sr * cy;
      let yy = cr;
      let yz = -sr * sy;
      let zx = sy;
      let zy = 0;
      let zz = cy;
      let ax = x + yx * D.ankle;
      let ay = y + yy * D.ankle;
      let az = z + yz * D.ankle;
      let pX = Math.sin(yaw + sd * 0.35);
      let pY = 0;
      let pZ = Math.cos(yaw + sd * 0.35);
      let special = 0;
      if (downFeet > 0.001) {
        // lying on the ice: legs trail behind, insteps on the ice
        const k = downFeet;
        ax = lerp(ax, sd * 0.16, k);
        ay = lerp(ay, 0.085, k);
        az = lerp(az, -1.0, k);
        yx = lerp(yx, 0, k);
        yy = lerp(yy, -1, k);
        yz = lerp(yz, 0.15, k);
        zx = lerp(zx, sd * 0.1, k);
        zy = lerp(zy, 0, k);
        zz = lerp(zz, -1, k);
        pX = lerp(pX, sd * 0.1, k);
        pY = lerp(pY, -1, k);
        pZ = lerp(pZ, 0.3, k);
        special = k;
      }
      if (g) {
        let k = this.wBf;
        let tx = sd * 0.55;
        let tz = 0.08;
        let ty = 0.11;
        if (this.wSlide > 0.001 && sd === this.slideSide) {
          tx = lerp(tx, sd * 0.82, this.wSlide);
          tz = lerp(tz, 0.02, this.wSlide);
        }
        const wp = this.wSave[2];
        if (wp > 0.001 && sd === this.padSide) {
          // pad save: kick the leg out to the target
          k = Math.max(k, wp);
          tx = lerp(tx, sd * clamp(Math.abs(this.sx), 0.4, 0.86), wp);
          tz = lerp(tz, clamp(this.sz, 0.0, 0.4), wp);
          ty = lerp(ty, clamp(this.sy, 0.11, 0.3), wp);
        } else if (wp > 0.001) {
          k = Math.max(k, wp);
        }
        if (k > 0.001) {
          ax = lerp(ax, tx, k);
          ay = lerp(ay, ty, k);
          az = lerp(az, tz, k);
          yx = lerp(yx, -sd * 0.95, k);
          yy = lerp(yy, 0.12, k);
          yz = lerp(yz, 0.3, k);
          zx = lerp(zx, sd * 0.45, k);
          zy = lerp(zy, 0.2, k);
          zz = lerp(zz, 0.87, k);
          pX = lerp(-sd * 0.04, -sd * 0.3, k);
          pY = lerp(0, -0.55, k);
          pZ = 1;
          special = Math.max(special, k);
        } else {
          pX = -sd * 0.04;
          pZ = 1;
        }
      }
      const planted = y < 1e-4 && special < 0.02;
      if (s === 0) this.plantedL = planted;
      else this.plantedR = planted;
      const q = s * 3;
      footA[q] = ax;
      footA[q + 1] = ay;
      footA[q + 2] = az;
      footY[q] = yx;
      footY[q + 1] = yy;
      footY[q + 2] = yz;
      footZ[q] = zx;
      footZ[q + 1] = zy;
      footZ[q + 2] = zz;
      pole[q] = pX;
      pole[q + 1] = pY;
      pole[q + 2] = pZ;
    }

    // ---------------------------------------------------------------- pelvis and spine
    // stride: shift over the gliding skate and bob
    shiftX += -0.06 * strideW * Math.sin(TAU * phase);
    hip -= 0.025 * strideW * (0.5 - 0.5 * Math.cos(2 * TAU * phase));
    const pr = pitch * DEG;
    setTilt(lx, lz);
    frameYP(Fh, lowYaw, pr * 0.35);
    let Px = shiftX + lx * 0.5;
    let Py = hip + D.hipDrop;
    let Pz = shiftZ + lz * 0.5;
    for (let s = 0; s < 2; s++) {
      const sd = s === 0 ? 1 : -1;
      const q = s * 3;
      hipJ[q] = Px + Fh[0] * sd * D.hipHalf - Fh[3] * D.hipDrop;
      hipJ[q + 1] = Py + Fh[1] * sd * D.hipHalf - Fh[4] * D.hipDrop;
      hipJ[q + 2] = Pz + Fh[2] * sd * D.hipHalf - Fh[5] * D.hipDrop;
    }
    // the pelvis drops if a skate cannot be reached
    {
      const reach = (D.thigh + D.shin) * 0.994;
      let drop = 0;
      for (let s = 0; s < 2; s++) {
        const q = s * 3;
        const dh2 = (footA[q] - hipJ[q]) * (footA[q] - hipJ[q]) + (footA[q + 2] - hipJ[q + 2]) * (footA[q + 2] - hipJ[q + 2]);
        const maxY = footA[q + 1] + Math.sqrt(Math.max(reach * reach - dh2, 0.01));
        if (hipJ[q + 1] - maxY > drop) drop = hipJ[q + 1] - maxY;
      }
      if (drop > 0) {
        Py -= drop;
        hipJ[1] -= drop;
        hipJ[4] -= drop;
      }
    }
    const cYaw = lowYaw * 0.45 + chestYaw;
    frameYP(Fs, lowYaw * 0.75 + chestYaw * 0.35, pr * 0.7);
    frameYP(Fc, cYaw, pr);
    frameYP(Fn, cYaw, pr * 0.55);
    // head: look at the puck
    {
      const want = clamp(Math.atan2(a.px, Math.max(a.pz, 0.3)), -1.1, 1.1) * (1 - wDown) * (1 - wCel);
      this.headYaw += (want * 0.8 - this.headYaw) * kf(dt, 6);
    }
    frameYP(Fd, this.headYaw + lowYaw * 0.3, pr * headPitch);
    put(pose, B.HIPS, Fh, Px, Py, Pz);
    const spx = Px + Fh[3] * D.spine;
    const spy = Py + Fh[4] * D.spine;
    const spz = Pz + Fh[5] * D.spine;
    put(pose, B.SPINE, Fs, spx, spy, spz);
    const chx = spx + Fs[3] * D.chest;
    const chy = spy + Fs[4] * D.chest;
    const chz = spz + Fs[5] * D.chest;
    put(pose, B.CHEST, Fc, chx, chy, chz);
    const nkx = chx + Fc[3] * D.neck;
    const nky = chy + Fc[4] * D.neck;
    const nkz = chz + Fc[5] * D.neck;
    put(pose, B.NECK, Fn, nkx, nky, nkz);
    put(pose, B.HEAD, Fd, nkx + Fn[3] * D.head + Fn[6] * 0.01, nky + Fn[4] * D.head + Fn[7] * 0.01, nkz + Fn[5] * D.head + Fn[8] * 0.01);
    for (let s = 0; s < 2; s++) {
      const sd = s === 0 ? 1 : -1;
      const q = s * 3;
      sh[q] = chx + Fc[0] * sd * D.shX + Fc[3] * D.shY;
      sh[q + 1] = chy + Fc[1] * sd * D.shX + Fc[4] * D.shY;
      sh[q + 2] = chz + Fc[2] * sd * D.shX + Fc[5] * D.shY;
      put(pose, B.CLAV + s, Fc, chx + Fc[0] * sd * D.clavX + Fc[3] * D.clavY, chy + Fc[1] * sd * D.clavX + Fc[4] * D.clavY, chz + Fc[2] * sd * D.clavX + Fc[5] * D.clavY);
    }

    // ---------------------------------------------------------------- stick
    // skaters: targets relative to the pelvis in the chest-yaw frame; goalies: plain model space
    const cs = g ? 1 : Math.cos(cYaw);
    const sn = g ? 0 : Math.sin(cYaw);
    const ox = g ? 0 : Px;
    const oz = g ? 0 : Pz;
    // blade heel target in model space; keep the toe out of the ice when the shaft is steeper than the lie
    let bx = ox + bS * cs + bF * sn;
    let by = bH + (bH < 0.1 ? Math.max(0, Math.sin(this.elev - this.lie)) * (g ? 0.39 : 0.27) : 0);
    let bz = oz - bS * sn + bF * cs;
    const t0x = ox + tS_ * cs + tF * sn;
    const t0y = tH;
    const t0z = oz - tS_ * sn + tF * cs;
    if (!g && w[ACT.receive] > 0.001 && !a.hasPuck) {
      // cushion: the blade goes to meet a puck that is close
      const d = Math.hypot(a.px - bx, a.pz - bz);
      const k = w[ACT.receive] * 0.75 * sstep(1.2, 0.5, d);
      bx = lerp(bx, a.px, k);
      bz = lerp(bz, a.pz, k);
    }
    if (!this.init) {
      this.init = true;
      this.b1x = this.b2x = bx;
      this.b1y = this.b2y = by;
      this.b1z = this.b2z = bz;
    }
    {
      const k = kf(dt, bladeRate);
      this.b1x += (bx - this.b1x) * k;
      this.b1y += (by - this.b1y) * k;
      this.b1z += (bz - this.b1z) * k;
      this.b2x += (this.b1x - this.b2x) * k;
      this.b2y += (this.b1y - this.b2y) * k;
      this.b2z += (this.b1z - this.b2z) * k;
    }
    bx = this.b2x;
    by = this.b2y;
    bz = this.b2z;
    // the puck is authoritative: while carrying, the blade sits at the puck
    const liftOff = g ? 0 : Math.max(wWind * lift, wDown);
    this.puckW += ((a.hasPuck ? 1 : 0) - this.puckW) * kf(dt, a.hasPuck ? 28 : 12);
    const pw = sm(this.puckW) * (1 - liftOff);
    this.bladeAtPuck = a.hasPuck && this.puckW > 0.985 && liftOff < 0.02 && !g;
    if (pw > 0.001) {
      let hx = a.px - t0x;
      let hz = a.pz - t0z;
      const hl = Math.hypot(hx, hz) || 1;
      hx /= hl;
      hz /= hl;
      // blade centre just behind the puck (towards the player)
      let nx = -hz;
      let nz = hx;
      if (nz < 0) {
        nx = -nx;
        nz = -nz;
      }
      const half = (g ? D.gBladeLen : D.bladeLen) * 0.5;
      const lf2 = Math.max(0, Math.sin(this.elev - this.lie)) * 0.27;
      bx = lerp(bx, a.px - hx * half - nx * 0.03, pw);
      by = lerp(by, a.py + D.heelH + lf2, pw);
      bz = lerp(bz, a.pz - hz * half - nz * 0.03, pw);
    }
    // top hand: on the sphere around the blade heel, inside the reach of the top shoulder
    const ti = o > 0 ? 1 : 0;
    const li = 1 - ti;
    const stx = sh[ti * 3];
    const sty = sh[ti * 3 + 1];
    const stz = sh[ti * 3 + 2];
    let tx = t0x;
    let ty = t0y;
    let tz = t0z;
    const lg = this.lg;
    if (!g && by < 0.12) {
      // blade on the ice: prefer the hand position that lets the blade lie flat (shaft at the lie angle)
      const fw = 0.6 * (1 - sm(by / 0.12));
      let hx = t0x - bx;
      let hz = t0z - bz;
      const hl = Math.hypot(hx, hz) || 1;
      hx /= hl;
      hz /= hl;
      const hr = lg * Math.cos(this.lie);
      tx = lerp(tx, bx + hx * hr, fw);
      ty = lerp(ty, by + lg * Math.sin(this.lie), fw);
      tz = lerp(tz, bz + hz * hr, fw);
    }
    for (let it = 0; it < 4; it++) {
      let dx = tx - bx;
      let dy = ty - by;
      let dz = tz - bz;
      let l = Math.hypot(dx, dy, dz) || 1;
      tx = bx + (dx * lg) / l;
      ty = by + (dy * lg) / l;
      tz = bz + (dz * lg) / l;
      dx = tx - stx;
      dy = ty - sty;
      dz = tz - stz;
      l = Math.hypot(dx, dy, dz);
      if (l > ARM_R) {
        tx = stx + (dx * ARM_R) / l;
        ty = sty + (dy * ARM_R) / l;
        tz = stz + (dz * ARM_R) / l;
      }
    }
    let dx = bx - tx;
    let dy = by - ty;
    let dz = bz - tz;
    {
      const l = Math.hypot(dx, dy, dz) || 1;
      dx /= l;
      dy /= l;
      dz /= l;
    }
    this.elev = Math.asin(clamp(-dy, -1, 1));
    // stick bone: origin at the butt, y up the shaft, z in the vertical plane of the shaft
    {
      const gt = this.gripTop;
      const vert = Math.abs(dy) > 0.985;
      putYZ(pose, B.STICK, tx - dx * gt, ty - dy * gt, tz - dz * gt, -dx, -dy, -dz, vert ? 0 : 0, vert ? 0 : 1, vert ? 1 : 0);
    }
    // top arm
    {
      // wrist sits beside the shaft, towards the shoulder
      let nx = stx - tx;
      let ny = sty - ty;
      let nz = stz - tz;
      const d = nx * dx + ny * dy + nz * dz;
      nx -= dx * d;
      ny -= dy * d;
      nz -= dz * d;
      let l = Math.hypot(nx, ny, nz);
      if (l < 1e-4) {
        nx = 0;
        ny = 1;
        nz = 0;
        l = 1;
      }
      nx /= l;
      ny /= l;
      nz /= l;
      const wx = tx + nx * D.grip;
      const wy = ty + ny * D.grip;
      const wz = tz + nz * D.grip;
      // elbow out and back
      const ex = -o * 0.7 * cs - 0.4 * sn;
      const ez = o * 0.7 * sn - 0.4 * cs;
      ik2(stx, sty, stz, wx, wy, wz, D.uarm, D.farm, ex, -0.85, ez);
      putYZ(pose, B.UARM + ti, stx, sty, stz, stx - mid[0], sty - mid[1], stz - mid[2], end[0] - mid[0], end[1] - mid[1], end[2] - mid[2]);
      putYZ(pose, B.FARM + ti, mid[0], mid[1], mid[2], mid[0] - end[0], mid[1] - end[1], mid[2] - end[2], stx - mid[0], sty - mid[1], stz - mid[2]);
      putYZ(pose, B.HAND + ti, end[0], end[1], end[2], nx, ny, nz, -dx, -dy, -dz);
    }
    // lower arm (or free hand)
    {
      const slx = sh[li * 3];
      const sly = sh[li * 3 + 1];
      const slz = sh[li * 3 + 2];
      // slide the grip along the shaft until the lower shoulder can reach it
      let gp = gPref;
      {
        const px = tx + dx * gp - slx;
        const py = ty + dy * gp - sly;
        const pz = tz + dz * gp - slz;
        const dist = Math.hypot(px, py, pz);
        const gs = clamp((slx - tx) * dx + (sly - ty) * dy + (slz - tz) * dz, 0.2, 0.62);
        gp = lerp(gp, gs, sstep(ARM_R - 0.12, ARM_R - 0.01, dist));
      }
      this.gS += (gp - this.gS) * kf(dt, 14);
      let gr = this.gS;
      {
        // the smoothed grip may lag behind a fast stick: correct at once if the hand could not reach it
        const px = tx + dx * gr - slx;
        const py = ty + dy * gr - sly;
        const pz = tz + dz * gr - slz;
        const gs = clamp((slx - tx) * dx + (sly - ty) * dy + (slz - tz) * dz, 0.2, 0.62);
        gr = lerp(gr, gs, sstep(ARM_R - 0.07, ARM_R - 0.01, Math.hypot(px, py, pz)));
      }
      this.gripLow = this.gripTop + gr;
      const gx = tx + dx * gr;
      const gy = ty + dy * gr;
      const gz = tz + dz * gr;
      let nx = slx - gx;
      let ny = sly - gy;
      let nz = slz - gz;
      const d = nx * dx + ny * dy + nz * dz;
      nx -= dx * d;
      ny -= dy * d;
      nz -= dz * d;
      let l = Math.hypot(nx, ny, nz);
      if (l < 1e-4) {
        nx = 0;
        ny = 1;
        nz = 0;
        l = 1;
      }
      nx /= l;
      ny /= l;
      nz /= l;
      let wx = gx + nx * D.grip;
      let wy = gy + ny * D.grip;
      let wz = gz + nz * D.grip;
      let hzx = -dx;
      let hzy = -dy;
      let hzz = -dz;
      let ex = o * 0.9 * cs - 0.3 * sn;
      let ey = -0.6;
      let ez = -o * 0.9 * sn - 0.3 * cs;
      if (lowOn < 0.999) {
        // free hand: target relative to the shoulder (chest frame) or absolute
        const f = 1 - lowOn;
        let ax = slx + fX * cs + fZ * sn;
        let ay = sly + fY;
        let az = slz - fX * sn + fZ * cs;
        if (freeAbs > 0) {
          ax = lerp(ax, ox + fX, freeAbs);
          ay = lerp(ay, fY, freeAbs);
          az = lerp(az, oz + fZ, freeAbs);
        }
        if (g) {
          // catching glove: its centre (not the wrist) goes to the target, pocket facing forward
          ax += this.gyx * 0.075;
          ay += this.gyy * 0.075;
          az += this.gyz * 0.075;
        }
        wx = lerp(wx, ax, f);
        wy = lerp(wy, ay, f);
        wz = lerp(wz, az, f);
        ex = lerp(ex, o * 1.0, f);
        ey = lerp(ey, -0.7, f);
        ez = lerp(ez, -0.4, f);
      }
      ik2(slx, sly, slz, wx, wy, wz, D.uarm, D.farm, ex, ey, ez);
      putYZ(pose, B.UARM + li, slx, sly, slz, slx - mid[0], sly - mid[1], slz - mid[2], end[0] - mid[0], end[1] - mid[1], end[2] - mid[2]);
      putYZ(pose, B.FARM + li, mid[0], mid[1], mid[2], mid[0] - end[0], mid[1] - end[1], mid[2] - end[2], slx - mid[0], sly - mid[1], slz - mid[2]);
      if (lowOn < 0.999) {
        // free hand continues the forearm
        const f = 1 - lowOn;
        let fx2 = mid[0] - end[0];
        let fy2 = mid[1] - end[1];
        let fz2 = mid[2] - end[2];
        const fl = Math.hypot(fx2, fy2, fz2) || 1;
        fx2 /= fl;
        fy2 /= fl;
        fz2 /= fl;
        nx = lerp(nx, fx2, f);
        ny = lerp(ny, fy2, f);
        nz = lerp(nz, fz2, f);
        if (g) {
          this.gyx = fx2;
          this.gyy = fy2;
          this.gyz = fz2;
          hzx = sn * 0.9;
          hzy = lerp(0.35, -0.6, clamp((0.45 - end[1]) / 0.35, 0, 1));
          hzz = cs * 0.9;
        } else {
          hzx = lerp(hzx, sn, f);
          hzy = lerp(hzy, 0, f);
          hzz = lerp(hzz, cs, f);
        }
      }
      putYZ(pose, B.HAND + li, end[0], end[1], end[2], nx, ny, nz, hzx, hzy, hzz);
    }
    this.topOn = true;
    this.lowOn = lowOn > 0.999;

    // ---------------------------------------------------------------- legs
    for (let s = 0; s < 2; s++) {
      const q = s * 3;
      const hx = hipJ[q];
      const hy = hipJ[q + 1];
      const hz = hipJ[q + 2];
      const ax = footA[q];
      const ay = footA[q + 1];
      const az = footA[q + 2];
      ik2(hx, hy, hz, ax, ay, az, D.thigh, D.shin, pole[q], pole[q + 1], pole[q + 2]);
      putYZ(pose, B.THIGH + s, hx, hy, hz, hx - mid[0], hy - mid[1], hz - mid[2], pole[q], pole[q + 1], pole[q + 2]);
      putYZ(pose, B.SHIN + s, mid[0], mid[1], mid[2], mid[0] - ax, mid[1] - ay, mid[2] - az, footZ[q], footZ[q + 1], footZ[q + 2]);
      putYZ(pose, B.FOOT + s, ax, ay, az, footY[q], footY[q + 1], footY[q + 2], footZ[q], footZ[q + 1], footZ[q + 2]);
    }
    // constant last row / column
    for (let i = 0; i < NB; i++) {
      const q = i * 16;
      pose[q + 3] = 0;
      pose[q + 7] = 0;
      pose[q + 11] = 0;
      pose[q + 15] = 1;
    }
  }
}
