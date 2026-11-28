/** Minimal AI for v0: training partners and simple role-based team play. */
import { SIM_DT } from '../../shared/types';
import type { SkaterState } from '../../shared/types';
import { clamp, dsin } from '../math';
import { GOAL_X } from '../rink';
import { TUNING } from '../tuning';
import type { SkX, World } from '../world';

const DT = SIM_DT;

/** steer towards a point; slows down on arrival. Returns the distance. */
function moveTo(s: SkaterState, x: SkX, tx: number, tz: number, speed: number, minMag: number): number {
  const dx = tx - s.x;
  const dz = tz - s.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 0.35) {
    x.mx = 0;
    x.mz = 0;
    return d;
  }
  let mag = d / TUNING.ai.arriveDist;
  if (mag > 1) mag = 1;
  if (mag < minMag) mag = minMag;
  mag *= speed;
  x.mx = (dx / d) * mag;
  x.mz = (dz / d) * mag;
  return d;
}

function lookAtPuck(w: World, x: SkX): void {
  x.lookAt = true;
  x.lookX = w.st.puck.x;
  x.lookZ = w.st.puck.z;
}

/** go for the free puck, aiming where it will be */
function chase(w: World, s: SkaterState, x: SkX): void {
  const p = w.st.puck;
  const dx = p.x - s.x;
  const dz = p.z - s.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  let t = d / 8;
  if (t > 1.2) t = 1.2;
  const tx = clamp(p.x + p.vx * t, -29.5, 29.5);
  const tz = clamp(p.z + p.vz * t, -12, 12);
  moveTo(s, x, tx, tz, 1, 0.45);
  x.sprint = d > 5;
}

/** move into the path of a pass that is on its way to this skater */
function meetPass(w: World, s: SkaterState, x: SkX): void {
  const p = w.st.puck;
  const sp2 = p.vx * p.vx + p.vz * p.vz;
  if (sp2 < 4) {
    chase(w, s, x);
    return;
  }
  // closest point of the puck's line to the skater, not behind the puck
  let t = ((s.x - p.x) * p.vx + (s.z - p.z) * p.vz) / sp2;
  if (t < 0) t = 0;
  moveTo(s, x, p.x + p.vx * t, p.z + p.vz * t, 1, 0.3);
  lookAtPuck(w, x);
}

/** distance to the nearest opponent skater (goalies ignored) */
function nearestOpponent(w: World, s: SkaterState): number {
  let best = 1e9;
  const sk = w.st.skaters;
  for (let i = 0; i < sk.length; i++) {
    const o = sk[i]!;
    if (o.team === s.team || o.role === 'G') continue;
    const dx = o.x - s.x;
    const dz = o.z - s.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < best) best = d2;
  }
  return Math.sqrt(best);
}

/** best team-mate to pass to: open and not behind the passer; -1 if none */
function pickMate(w: World, s: SkaterState, dir: number): number {
  let best = -1;
  let bestScore = 0.5;
  const sk = w.st.skaters;
  for (let i = 0; i < sk.length; i++) {
    const m = sk[i]!;
    if (m.team !== s.team || i === s.id || m.role === 'G') continue;
    const dx = m.x - s.x;
    const dz = m.z - s.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d < 4 || d > 26) continue;
    const open = nearestOpponent(w, m);
    if (open < 3 || dx * dir < -3) continue;
    const score = (open < 6 ? open : 6) * 0.5 + (dx * dir) * 0.15 - (d > 15 ? (d - 15) * 0.1 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

/** hold SCHUSS for a wrist or a slap shot */
function startShot(w: World, x: SkX, slapAllowed: boolean): void {
  const slap = slapAllowed && w.rngAi.next() < TUNING.ai.slapChance;
  x.aiShootT = slap ? w.rngAi.range(0.4, 0.7) : w.rngAi.range(0.06, 0.2);
}

/** carrier of an AI team in a match: skate at the goal, shoot in range, pass under pressure */
function carrierMatch(w: World, s: SkaterState, x: SkX, dir: number): void {
  const A = TUNING.ai;
  const gx = dir * GOAL_X;
  const ahead = (gx - s.x) * dir;
  const dz = -s.z;
  const dist = Math.sqrt(ahead * ahead + dz * dz);
  // skate at a point in front of the goal, weaving a little
  const wz = 2.5 * dsin(w.st.tick * 0.02 + s.id);
  moveTo(s, x, gx - dir * 6, clamp(wz, -6, 6), 1, 0.6);
  x.sprint = ahead > 14;
  if (x.aiShootT > 0) return;
  x.aiDecideT -= DT;
  if (x.aiDecideT > 0) return;
  x.aiDecideT = A.decideEvery;
  const press = nearestOpponent(w, s);
  if (ahead > 1 && dist < A.shootRange && (dz < ahead * 1.5 && dz > -ahead * 1.5)) {
    startShot(w, x, press > 4);
    return;
  }
  if (x.holdT > A.holdLimit) {
    const m = pickMate(w, s, dir);
    if (m >= 0 && ahead < 1) {
      x.aiPassTo = m;
      x.passEdge = true;
    } else {
      startShot(w, x, false);
    }
    return;
  }
  if (press < A.pressureRange && x.holdT > 0.4 && w.rngAi.next() < A.passChance) {
    const m = pickMate(w, s, dir);
    if (m >= 0) {
      x.aiPassTo = m;
      x.passEdge = true;
    }
  }
}

/** training partner with the puck: keep it for a moment, then pass back to the human or shoot */
function carrierTraining(w: World, s: SkaterState, x: SkX, dir: number): void {
  const A = TUNING.ai;
  const gx = dir * GOAL_X;
  moveTo(s, x, gx - dir * 8, clamp(s.z, -5, 5), 0.6, 0.3);
  if (x.aiShootT > 0 || x.holdT < x.holdGoal) return;
  x.aiDecideT -= DT;
  if (x.aiDecideT > 0) return;
  x.aiDecideT = A.decideEvery;
  const h = w.st.controlledId[s.team];
  const ahead = (gx - s.x) * dir;
  if (h >= 0 && h !== s.id && w.rngAi.next() < A.passBackChance) {
    const m = w.st.skaters[h]!;
    const dx = m.x - s.x;
    const dz = m.z - s.z;
    if (dx * dx + dz * dz > 9) {
      x.aiPassTo = h;
      x.passEdge = true;
      return;
    }
  }
  if (ahead > 1 && ahead < 22) startShot(w, x, true);
  else if (x.holdT > A.holdLimit) startShot(w, x, false);
}

/** open-ice spots of the training partners, in attack coordinates (distance from the goal line, z) */
const TRAIN_SLOTS: ReadonlyArray<readonly [number, number]> = [
  [7, -5.5],
  [12, 4.5],
  [16, -2],
  [5, 7],
];

/** formation offsets by role: [forward, lateral (towards the role's wing)] with / without the puck */
function roleSlot(role: SkaterState['role'], attack: boolean, out: { u: number; l: number }): void {
  if (attack) {
    if (role === 'C') { out.u = 2; out.l = 0; }
    else if (role === 'LW') { out.u = 4; out.l = -7; }
    else if (role === 'RW') { out.u = 4; out.l = 7; }
    else if (role === 'LD') { out.u = -10; out.l = -5; }
    else { out.u = -10; out.l = 5; }
  } else {
    if (role === 'C') { out.u = -3; out.l = 0; }
    else if (role === 'LW') { out.u = -2; out.l = -6; }
    else if (role === 'RW') { out.u = -2; out.l = 6; }
    else if (role === 'LD') { out.u = -9; out.l = -3; }
    else { out.u = -9; out.l = 3; }
  }
}
const slot = { u: 0, l: 0 };

/** Decide the input of one AI skater for this tick. */
export function aiThink(w: World, s: SkaterState, x: SkX, slotIndex: number): void {
  const st = w.st;
  const p = st.puck;
  const dir = st.attackDir[s.team];
  const training = w.cfg.mode === 'training';
  x.mx = 0;
  x.mz = 0;
  x.sprint = false;
  x.passEdge = false;
  x.lookAt = false;

  // a shot in progress: keep SCHUSS held until the timer runs out
  if (x.aiShootT > 0) {
    x.aiShootT -= DT;
    x.shoot = x.aiShootT > 0 && s.hasPuck;
    if (!s.hasPuck) x.aiShootT = 0;
  } else {
    x.shoot = false;
  }

  if (s.hasPuck) {
    if (training) carrierTraining(w, s, x, dir);
    else carrierMatch(w, s, x, dir);
    if (x.aiShootT > 0) x.shoot = true;
    return;
  }
  if (w.passTo === s.id && p.carrier < 0) {
    meetPass(w, s, x);
    return;
  }
  if (w.chaser[s.team] === s.id) {
    chase(w, s, x);
    return;
  }

  const carrierTeam: number = p.carrier >= 0 ? st.skaters[p.carrier]!.team : -1;
  if (training) {
    const sl = TRAIN_SLOTS[slotIndex % TRAIN_SLOTS.length]!;
    let tz = sl[1];
    // keep away from the human: mirror the spot if he is close to it
    const h = st.controlledId[s.team];
    if (h >= 0 && h !== s.id) {
      const m = st.skaters[h]!;
      const hx = m.x - (dir * (GOAL_X - sl[0]));
      const hz = m.z - tz;
      if (hx * hx + hz * hz < 25) tz = -tz;
    }
    const d = moveTo(s, x, dir * (GOAL_X - sl[0]), tz, 0.85, 0);
    if (d < 4) lookAtPuck(w, x);
    return;
  }

  // match: formation relative to the puck
  const attack = carrierTeam === s.team;
  roleSlot(s.role, attack, slot);
  const pu = p.x * dir;
  let u = pu + slot.u;
  // wings: LW is on the left of the attack direction, which is -z when attacking +x
  let z = slot.l * dir + p.z * (attack ? 0.3 : 0.45);
  if (attack) u = clamp(u, -GOAL_X + 5, GOAL_X - 4);
  else u = clamp(u, -GOAL_X + 3, GOAL_X - 8);
  z = clamp(z, -11, 11);
  const d = moveTo(s, x, u * dir, z, attack ? 0.9 : 1, 0);
  x.sprint = d > 9;
  if (!attack && (s.role === 'LD' || s.role === 'RD' || d < 4)) lookAtPuck(w, x);
  else if (attack && d < 3) lookAtPuck(w, x);
}

/** Choose the skater of each team that goes for the puck (with hysteresis). */
export function pickChasers(w: World): void {
  const A = TUNING.ai;
  const st = w.st;
  const p = st.puck;
  const carrierTeam: number = p.carrier >= 0 ? st.skaters[p.carrier]!.team : -1;
  for (let t = 0; t < 2; t++) {
    if (carrierTeam === t) {
      w.chaser[t] = -1;
      continue;
    }
    const human = st.controlledId[t]!;
    // team-mates of a human leave a loose puck to him at first
    if (human >= 0 && carrierTeam < 0 && w.looseT < A.helpAfter) {
      w.chaser[t] = -1;
      continue;
    }
    // in training nobody attacks the human's own team-mates; with an opponent on the puck one AI skater pressures
    let best = -1;
    let bestD = 1e9;
    for (let i = 0; i < st.skaters.length; i++) {
      const s = st.skaters[i]!;
      if (s.team !== t || s.role === 'G' || i === human) continue;
      const dx = p.x - s.x;
      const dz = p.z - s.z;
      let d = Math.sqrt(dx * dx + dz * dz);
      if (i === w.chaser[t]) d -= A.chaseHysteresis;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    w.chaser[t] = best;
  }
}
