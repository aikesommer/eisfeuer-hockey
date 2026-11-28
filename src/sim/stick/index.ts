/** Possession: carrying, picking up, shooting and passing the puck. */
import { RINK } from '../../shared/rink';
import { SIM_DT } from '../../shared/types';
import type { SkaterState } from '../../shared/types';
import { clamp, clamp01, datan2, dcos, dsin, TAU, wrapAngle } from '../math';
import { boardContact, contact, GOAL_HW, GOAL_X, inNetBox } from '../rink';
import { TUNING } from '../tuning';
import { emit, releasePuck, setAction, touchPuck } from '../world';
import type { SkX, World } from '../world';

const DT = SIM_DT;
const PR = RINK.puckR;

/** blade point of the last bladePoint call */
export const blade = { x: 0, z: 0 };

/** Point on the ice where the blade of the stick rests (forehand side, in front of the body). */
export function bladePoint(s: SkaterState, x: SkX): void {
  const T = TUNING.stick;
  const c = dcos(s.aim);
  const sn = dsin(s.aim);
  blade.x = s.x + c * T.reach - sn * x.side * T.side;
  blade.z = s.z + sn * T.reach + c * x.side * T.side;
}

/** Put the carried puck on the blade of its carrier. The carried puck stays the authoritative PuckState. */
export function carryPuck(w: World): void {
  const T = TUNING.stick;
  const p = w.st.puck;
  const s = w.st.skaters[p.carrier]!;
  const x = w.ext[p.carrier]!;
  bladePoint(s, x);
  // stick-handling: a small sway across the blade, stronger when moving
  w.swayT += DT;
  const sp = Math.sqrt(s.vx * s.vx + s.vz * s.vz);
  const sway = T.swayAmp * dsin(TAU * T.swayHz * w.swayT) * clamp01(0.3 + sp / 4);
  let nx = blade.x - dsin(s.aim) * sway;
  let nz = blade.z + dcos(s.aim) * sway;
  if (boardContact(nx, nz, PR)) {
    nx = contact.x;
    nz = contact.z;
  }
  if (inNetBox(nx, 0, nz)) {
    const sg = nx < 0 ? -1 : 1;
    if (p.x * sg < GOAL_X && p.x * sg > 0 && p.z < GOAL_HW && p.z > -GOAL_HW) {
      // carried across the line through the mouth: let go, the puck is in the net
      releasePuck(w, T.releaseCooldown);
      w.puckNet = sg;
      p.x = nx;
      p.y = 0;
      p.z = nz;
      p.vx = s.vx;
      p.vy = 0;
      p.vz = s.vz;
      return;
    }
    if (!inNetBox(p.x, 0, p.z)) {
      // the net cannot be entered from the side or from behind
      nx = p.x;
      nz = p.z;
    }
  }
  p.x = nx;
  p.y = 0;
  p.z = nz;
  p.vx = s.vx;
  p.vy = 0;
  p.vz = s.vz;
}

/** A free puck inside the reach zone of a skater, slow enough relative to him, is picked up. */
export function tryPickup(w: World): void {
  const T = TUNING.stick;
  const st = w.st;
  const p = st.puck;
  if (p.carrier >= 0 || p.y > T.pickupMaxHeight || w.puckNet !== 0) return;
  let best = -1;
  let bestD = 1e9;
  for (let i = 0; i < st.skaters.length; i++) {
    const s = st.skaters[i]!;
    if (s.role === 'G') continue;
    const x = w.ext[i]!;
    if (x.pickupCd > 0) continue;
    const assisted = w.passTo === i;
    const rvx = p.vx - s.vx;
    const rvz = p.vz - s.vz;
    const lim = assisted ? T.assistMaxRelSpeed : T.pickupMaxRelSpeed;
    if (rvx * rvx + rvz * rvz > lim * lim) continue;
    bladePoint(s, x);
    const bx = p.x - blade.x;
    const bz = p.z - blade.z;
    const dx = p.x - s.x;
    const dz = p.z - s.z;
    const r = assisted ? T.assistRadius : T.pickupRadius;
    const db = Math.sqrt(bx * bx + bz * bz) - r;
    const dc = Math.sqrt(dx * dx + dz * dz) - T.bodyPickupRadius;
    const d = db < dc ? db : dc;
    if (d < 0 && d < bestD) {
      bestD = d;
      best = i;
    }
  }
  if (best < 0) return;
  const s = st.skaters[best]!;
  const x = w.ext[best]!;
  p.carrier = best;
  s.hasPuck = true;
  x.holdT = 0;
  x.holdGoal = w.rngAi.range(TUNING.ai.holdMin, TUNING.ai.holdMax);
  x.aiDecideT = 0;
  x.aiShootT = 0;
  setAction(s, 'receive', T.receiveDur);
  emit(w, { type: 'receive', skater: best });
  touchPuck(w, best);
  w.passTo = -1;
  w.shotBy = -1;
}

/** v0 defence: an opponent right at the carried puck may knock it loose. */
export function tryStrip(w: World): void {
  const T = TUNING.stick;
  const st = w.st;
  const p = st.puck;
  if (p.carrier < 0) return;
  const c = st.skaters[p.carrier]!;
  for (let i = 0; i < st.skaters.length; i++) {
    const o = st.skaters[i]!;
    if (o.team === c.team || o.role === 'G' || w.ext[i]!.pickupCd > 0) continue;
    const dx = p.x - o.x;
    const dz = p.z - o.z;
    if (dx * dx + dz * dz > T.stripRange * T.stripRange) continue;
    // no poke from behind: the opponent must be level with or in front of the carrier
    const ox = o.x - c.x;
    const oz = o.z - c.z;
    if (ox * dcos(c.facing) + oz * dsin(c.facing) < -0.15) continue;
    if (w.rngMatch.next() >= T.stripChance * DT) continue;
    const a = w.rngMatch.next() * TAU;
    releasePuck(w, T.stripCooldown);
    p.vx = o.vx * 0.5 + dcos(a) * 3;
    p.vz = o.vz * 0.5 + dsin(a) * 3;
    p.vy = 0;
    setAction(o, 'poke', 0.3);
    touchPuck(w, i);
    return;
  }
}

/** Release a shot. held = seconds SCHUSS was held. */
function shoot(w: World, s: SkaterState, x: SkX, held: number): void {
  const T = TUNING.shot;
  const st = w.st;
  const p = st.puck;
  const slap = held >= T.tapMax;
  const charge = clamp01(held / T.chargeTime);
  const speed = slap
    ? T.slapMin + (T.slapMax - T.slapMin) * clamp01((held - T.tapMax) / (T.chargeTime - T.tapMax))
    : T.wristMin + (T.wristMax - T.wristMin) * clamp01(held / T.tapMax);

  const dir = st.attackDir[s.team];
  const gx = dir * GOAL_X;
  const toGoal = datan2(-p.z, gx - p.x);
  const mag2 = x.mx * x.mx + x.mz * x.mz;
  let raw: number;
  if (!s.controlled) raw = toGoal;
  else if (mag2 > T.inputDeflect * T.inputDeflect) raw = datan2(x.mz, x.mx);
  else raw = s.facing;

  let ang = raw;
  let vy = 1 + 3 * charge;
  const off = wrapAngle(raw - toGoal);
  if ((gx - p.x) * dir > 0.3 && off < T.assistCone && off > -T.assistCone) {
    // aim assist: bend the shot towards the most open part of the goal mouth
    const gid = w.goalieId[1 - s.team]!;
    let bestZ = 0;
    let bestScore = -1e9;
    let gAng = 0;
    let gDist = 0;
    if (gid >= 0) {
      const g = st.skaters[gid]!;
      gAng = datan2(g.z - p.z, g.x - p.x);
      gDist = Math.sqrt((g.x - p.x) * (g.x - p.x) + (g.z - p.z) * (g.z - p.z));
    }
    const corner = GOAL_HW - T.cornerInset;
    for (let k = 0; k < 5; k++) {
      const zc = k === 0 ? -corner : k === 1 ? -0.4 : k === 2 ? 0 : k === 3 ? 0.4 : corner;
      const a = datan2(zc - p.z, gx - p.x);
      let score = 0;
      if (gid >= 0) {
        const d = wrapAngle(a - gAng);
        score = clamp((d < 0 ? -d : d) * gDist, 0, 1.2);
      }
      const da = wrapAngle(a - raw);
      score -= T.sideBias * (da < 0 ? -da : da);
      if (score > bestScore) {
        bestScore = score;
        bestZ = zc;
      }
    }
    const tAng = datan2(bestZ - p.z, gx - p.x);
    ang = raw + wrapAngle(tAng - raw) * T.aimAssist;
    // elevation from charge and distance: aim for a height at the goal line
    const dx = gx - p.x;
    const dz = bestZ - p.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const hT = clamp(T.heightLow + T.heightRise * charge + (w.rngShot.next() - 0.5) * 2 * T.heightJitter, 0.03, RINK.goalH - 0.25);
    const t = dist / speed;
    vy = (hT + 0.5 * TUNING.puck.gravity * t * t) / (t > 0.02 ? t : 0.02);
    if (vy > speed * 0.4) vy = speed * 0.4;
  }
  ang += w.rngShot.gauss() * (slap ? T.slapSigma : T.wristSigma);

  const hs = Math.sqrt(speed * speed - vy * vy);
  releasePuck(w, TUNING.stick.releaseCooldown);
  p.vx = dcos(ang) * hs;
  p.vz = dsin(ang) * hs;
  p.vy = vy;
  s.charge = charge;
  setAction(s, 'shoot', T.followThrough);
  emit(w, { type: 'shot', skater: s.id, kind: slap ? 'slap' : 'wrist', power: charge });
  touchPuck(w, s.id);
  w.shotBy = s.team;
  w.passTo = -1;
}

/** Pass to the best team-mate in a cone around the input direction (or the facing), leading the receiver. */
function pass(w: World, s: SkaterState, x: SkX): void {
  const T = TUNING.pass;
  const st = w.st;
  const p = st.puck;
  const mag2 = x.mx * x.mx + x.mz * x.mz;
  const raw = mag2 > TUNING.shot.inputDeflect * TUNING.shot.inputDeflect ? datan2(x.mz, x.mx) : s.facing;

  let to = -1;
  if (x.aiPassTo >= 0) {
    to = x.aiPassTo;
  } else {
    let bestScore = -1e9;
    let nearAng = 1e9;
    let nearId = -1;
    for (let i = 0; i < st.skaters.length; i++) {
      const m = st.skaters[i]!;
      if (m.team !== s.team || i === s.id || m.role === 'G') continue;
      const dx = m.x - p.x;
      const dz = m.z - p.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d < T.minDist || d > T.maxDist) continue;
      let a = wrapAngle(datan2(dz, dx) - raw);
      if (a < 0) a = -a;
      if (a < nearAng) {
        nearAng = a;
        nearId = i;
      }
      if (a > T.cone) continue;
      const dd = d - 12;
      const score = 1 - a / T.cone + 0.3 * (1 - (dd < 0 ? -dd : dd) / 20);
      if (score > bestScore) {
        bestScore = score;
        to = i;
      }
    }
    if (to < 0 && nearAng < T.fallbackCone) to = nearId;
  }
  x.aiPassTo = -1;

  let ang = raw;
  let speed = (T.speedMin + T.speedMax) / 2;
  if (to >= 0) {
    const m = st.skaters[to]!;
    let tx = m.x;
    let tz = m.z;
    for (let it = 0; it < 2; it++) {
      const dx = tx - p.x;
      const dz = tz - p.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      speed = clamp(T.speedBase + T.speedPerMetre * d, T.speedMin, T.speedMax);
      const t = d / speed;
      tx = m.x + m.vx * t;
      tz = m.z + m.vz * t;
    }
    ang = datan2(tz - p.z, tx - p.x);
  }
  releasePuck(w, TUNING.stick.releaseCooldown);
  p.vx = dcos(ang) * speed;
  p.vz = dsin(ang) * speed;
  p.vy = 0;
  p.y = 0;
  setAction(s, 'pass', T.actionDur);
  emit(w, { type: 'pass', from: s.id, to });
  touchPuck(w, s.id);
  w.passTo = to;
  w.passT = T.assistTime;
  w.shotBy = -1;
}

/** Turn the buttons of one skater into windup, shot and pass. */
export function stepStick(w: World, s: SkaterState, x: SkX): void {
  if (x.pickupCd > 0) x.pickupCd = x.pickupCd > DT ? x.pickupCd - DT : 0;
  if (s.hasPuck) {
    x.holdT += DT;
    if (x.shoot) {
      x.shootHeld += DT;
      s.charge = clamp01(x.shootHeld / TUNING.shot.chargeTime);
      if (s.action !== 'windup') setAction(s, 'windup', 0);
    } else if (x.shootHeld > 0) {
      shoot(w, s, x, x.shootHeld);
    } else if (x.passEdge) {
      pass(w, s, x);
    }
  } else {
    x.shootHeld = 0;
    if (s.action === 'windup') {
      setAction(s, 'none', 0);
      s.charge = 0;
    }
  }
}
