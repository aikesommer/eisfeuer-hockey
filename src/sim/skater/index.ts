/** Momentum skating: thrust along a heading that turns slower the faster the skater goes. */
import { SIM_DT } from '../../shared/types';
import type { SkaterState } from '../../shared/types';
import { approach, clamp01, datan2, dcos, dsin, HPI, turnTowards, wrapAngle } from '../math';
import { boardContact, contact, goalFrameContact } from '../rink';
import { TUNING } from '../tuning';
import { emit } from '../world';
import type { SkX, World } from '../world';

const DT = SIM_DT;

/** Advance one skater (not a goalie) by one tick using the input stored in x. */
export function stepSkater(w: World, s: SkaterState, x: SkX): void {
  const T = TUNING.skater;
  let mx = x.mx;
  let mz = x.mz;
  let mag = Math.sqrt(mx * mx + mz * mz);
  if (mag > 1) {
    mx /= mag;
    mz /= mag;
    mag = 1;
  }
  const hasInput = mag > T.inputDeadzone;
  let vx = s.vx;
  let vz = s.vz;
  const v = Math.sqrt(vx * vx + vz * vz);

  // sprint and stamina
  if (x.exhausted && s.stamina >= T.staminaResume) x.exhausted = false;
  const sprinting = x.sprint && hasInput && !x.exhausted && s.stamina > 0;
  if (sprinting) {
    s.stamina -= T.staminaDrain * DT;
    if (s.stamina <= 0) {
      s.stamina = 0;
      x.exhausted = true;
    }
  } else if (s.stamina < 1) {
    s.stamina += T.staminaRecover * DT;
    if (s.stamina > 1) s.stamina = 1;
  }
  s.sprinting = sprinting;

  let vmax = sprinting ? T.sprintSpeed : T.topSpeed;
  if (s.hasPuck) vmax *= T.carrierSpeedMul;
  if (s.backward) vmax *= T.backwardSpeedMul;
  const a0 = sprinting ? T.sprintAccel : T.accel;

  // hockey stop: the input points against the velocity
  let stopping = false;
  // AI skaters carve instead of stopping at moderate speed (fewer spray events)
  const stopFrom = s.controlled ? T.stopMinSpeed : TUNING.ai.stopMinSpeed;
  if (hasInput && v > (x.stopRamp > 0 ? T.stopEndSpeed : stopFrom)) {
    const c = (mx * vx + mz * vz) / (mag * v);
    if (c < T.stopCos) stopping = true;
  }

  if (stopping) {
    x.stopRamp = x.stopRamp + T.stopRampRate * DT;
    if (x.stopRamp > 1) x.stopRamp = 1;
    const dec = T.stopDecel * x.stopRamp * DT;
    const f = v > dec ? (v - dec) / v : 0;
    vx *= f;
    vz *= f;
  } else {
    x.stopRamp = x.stopRamp > 6 * DT ? x.stopRamp - 6 * DT : 0;
    if (hasInput) {
      const want = datan2(mz, mx);
      if (v < 0.6) {
        // almost standing: the heading follows the stick at once
        x.mh = turnTowards(x.mh, want, T.turnRateMax * DT);
      } else {
        let rate = T.aLat / v;
        const off = wrapAngle(want - x.mh);
        const power = off > T.powerTurnAngle || off < -T.powerTurnAngle;
        if (power) rate *= T.powerTurnBoost;
        if (rate > T.turnRateMax) rate = T.turnRateMax;
        x.mh = turnTowards(x.mh, want, rate * DT);
        if (power && v > 2) {
          const f = (v - T.powerTurnScrub * DT) / v;
          vx *= f;
          vz *= f;
        }
      }
      const fx = dcos(x.mh);
      const fz = dsin(x.mh);
      let vf = vx * fx + vz * fz;
      let vl = -vx * fz + vz * fx;
      const vt = vmax * mag;
      if (vf < vt) {
        const acc = a0 * (1 - (T.accelTaper * (vf > 0 ? vf : 0)) / vmax);
        vf += acc * DT;
        if (vf > vt) vf = vt;
      } else if (vf > vt) {
        const brake = vf > vt + 1 ? T.overspeedBrake : T.passiveBrake;
        vf -= brake * DT;
        if (vf < vt) vf = vt;
      }
      const drag = (T.glideA + T.glideB * vf * vf) * DT;
      vf = vf > drag ? vf - drag : vf < -drag ? vf + drag : 0;
      vl = approach(vl, 0, T.aLat * DT);
      vx = vf * fx - vl * fz;
      vz = vf * fz + vl * fx;
    } else if (v > 0) {
      // stick released: glide and come to a gentle halt
      const dec = (T.glideA + T.glideB * v * v + T.passiveBrake) * DT;
      const f = v > dec ? (v - dec) / v : 0;
      vx *= f;
      vz *= f;
    }
  }

  // public braking intensity and the stop event
  const v2 = Math.sqrt(vx * vx + vz * vz);
  const braking = x.stopRamp * clamp01(v2 / 4);
  s.braking = braking;
  if (braking > T.stopEventLevel) {
    if (!x.stopLatched) {
      x.stopLatched = true;
      emit(w, { type: 'stop', skater: s.id, x: s.x, z: s.z, intensity: braking });
    }
  } else if (braking < 0.2) {
    x.stopLatched = false;
  }

  s.vx = vx;
  s.vz = vz;
  s.x += vx * DT;
  s.z += vz * DT;

  // body heading
  let faceTo = s.facing;
  if (stopping && v2 > 1) {
    // turn the body sideways, towards the side the stick points to
    const va = datan2(vz, vx);
    const side = wrapAngle(datan2(mz, mx) - va) >= 0 ? 1 : -1;
    faceTo = va + side * HPI;
  } else if (x.lookAt) {
    const dx = x.lookX - s.x;
    const dz = x.lookZ - s.z;
    if (dx * dx + dz * dz > 0.04) faceTo = datan2(dz, dx);
  } else if (v2 > 0.7) {
    faceTo = datan2(vz, vx);
  } else if (hasInput) {
    faceTo = datan2(mz, mx);
  }
  s.facing = wrapAngle(turnTowards(s.facing, faceTo, T.facingRate * DT));
  s.backward = v2 > 0.6 && vx * dcos(s.facing) + vz * dsin(s.facing) < -0.3 * v2;

  // stick / upper body direction
  const acting = s.hasPuck || s.action === 'windup' || s.action === 'shoot' || s.action === 'pass';
  const aimTo = acting && hasInput ? datan2(mz, mx) : s.facing;
  s.aim = wrapAngle(turnTowards(s.aim, aimTo, T.aimRate * DT));
}

/** Keep a body inside the boards and outside the goal frames. */
export function confineSkater(s: SkaterState): void {
  const T = TUNING.skater;
  if (boardContact(s.x, s.z, T.radius)) {
    s.x = contact.x;
    s.z = contact.z;
    const vn = s.vx * contact.nx + s.vz * contact.nz;
    if (vn > 0) {
      s.vx -= (1 + T.boardRestitution) * vn * contact.nx;
      s.vz -= (1 + T.boardRestitution) * vn * contact.nz;
    }
  }
  if (goalFrameContact(s.x, s.z, T.radius)) {
    s.x = contact.x;
    s.z = contact.z;
    const vn = s.vx * contact.nx + s.vz * contact.nz;
    if (vn < 0) {
      s.vx -= vn * contact.nx;
      s.vz -= vn * contact.nz;
    }
  }
}

/** Push overlapping bodies apart softly. Goalies hold their ground. */
export function separateSkaters(skaters: SkaterState[]): void {
  const T = TUNING.skater;
  const minD = T.radius * 2;
  const n = skaters.length;
  for (let i = 0; i < n; i++) {
    const a = skaters[i]!;
    for (let j = i + 1; j < n; j++) {
      const b = skaters[j]!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= minD * minD) continue;
      let nx = 1;
      let nz = 0;
      let d = 0;
      if (d2 > 1e-9) {
        d = Math.sqrt(d2);
        nx = dx / d;
        nz = dz / d;
      }
      const push = (minD - d) * T.separation;
      const ga = a.role === 'G';
      const gb = b.role === 'G';
      const wa = ga ? 0 : gb ? 1 : 0.5;
      const wb = gb ? 0 : ga ? 1 : 0.5;
      a.x -= nx * push * wa;
      a.z -= nz * push * wa;
      b.x += nx * push * wb;
      b.z += nz * push * wb;
      // take out the closing speed
      const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (rv < 0) {
        a.vx += nx * rv * wa * 0.6;
        a.vz += nz * rv * wa * 0.6;
        b.vx -= nx * rv * wb * 0.6;
        b.vz -= nz * rv * wb * 0.6;
      }
    }
  }
}
