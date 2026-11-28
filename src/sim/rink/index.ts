/** Rink geometry tests: the rounded-rectangle boards and the two goal frames. */
import { RINK } from '../../shared/rink';

const CX = RINK.halfL - RINK.cornerR;
const CZ = RINK.halfW - RINK.cornerR;

/** half width of the goal mouth (post centre to goal centre) */
export const GOAL_HW = RINK.goalW / 2;
export const GOAL_X = RINK.goalLineX;
export const GOAL_H = RINK.goalH;
export const GOAL_D = RINK.goalD;

/** result of the last boardContact call that returned true */
export const contact = { x: 0, z: 0, nx: 0, nz: 0 };

/*
 * Circle of radius r against the boards. Returns true if the circle touches or crosses them;
 * `contact` then holds the corrected centre and the outward normal of the boards at that point.
 */
export function boardContact(x: number, z: number, r: number): boolean {
  const ax = x < 0 ? -x : x;
  const az = z < 0 ? -z : z;
  const sx = x < 0 ? -1 : 1;
  const sz = z < 0 ? -1 : 1;
  if (ax > CX && az > CZ) {
    const dx = ax - CX;
    const dz = az - CZ;
    const d2 = dx * dx + dz * dz;
    const lim = RINK.cornerR - r;
    if (d2 > lim * lim) {
      const d = Math.sqrt(d2);
      contact.nx = (dx / d) * sx;
      contact.nz = (dz / d) * sz;
      contact.x = sx * (CX + (dx / d) * lim);
      contact.z = sz * (CZ + (dz / d) * lim);
      return true;
    }
    return false;
  }
  if (ax > RINK.halfL - r) {
    contact.x = sx * (RINK.halfL - r);
    contact.z = z;
    contact.nx = sx;
    contact.nz = 0;
    return true;
  }
  if (az > RINK.halfW - r) {
    contact.x = x;
    contact.z = sz * (RINK.halfW - r);
    contact.nx = 0;
    contact.nz = sz;
    return true;
  }
  return false;
}

/** true if the point lies inside the boards with margin r */
export function insideBoards(x: number, z: number, r: number): boolean {
  return !boardContact(x, z, r);
}

/** height of the top of the glass at the boards near (x, z) */
export function glassTop(x: number): number {
  const ax = x < 0 ? -x : x;
  return RINK.boardH + (ax > RINK.halfL - RINK.cornerR ? RINK.glassHEnd : RINK.glassHSide);
}

/*
 * Circle of radius r against the footprint of a goal frame (a rectangle behind each goal line).
 * Returns true and fills `contact` (corrected centre, outward normal) if they overlap.
 */
export function goalFrameContact(x: number, z: number, r: number): boolean {
  const s = x < 0 ? -1 : 1;
  const lx = x * s - GOAL_X; // depth behind the goal line
  if (lx < -r || lx > GOAL_D + r) return false;
  const az = z < 0 ? -z : z;
  if (az > GOAL_HW + r) return false;
  // closest point of the rectangle [0, GOAL_D] x [-GOAL_HW, GOAL_HW]
  const qx = lx < 0 ? 0 : lx > GOAL_D ? GOAL_D : lx;
  const qz = z < -GOAL_HW ? -GOAL_HW : z > GOAL_HW ? GOAL_HW : z;
  let dx = lx - qx;
  let dz = z - qz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return false;
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    dx /= d;
    dz /= d;
    contact.x = (GOAL_X + qx + dx * r) * s;
    contact.z = qz + dz * r;
    contact.nx = dx * s;
    contact.nz = dz;
    return true;
  }
  // centre inside the rectangle: leave through the nearest side
  const toFront = lx;
  const toBack = GOAL_D - lx;
  const toSide = GOAL_HW - az;
  if (toFront <= toBack && toFront <= toSide) {
    contact.x = (GOAL_X - r) * s;
    contact.z = z;
    contact.nx = -s;
    contact.nz = 0;
  } else if (toBack <= toSide) {
    contact.x = (GOAL_X + GOAL_D + r) * s;
    contact.z = z;
    contact.nx = s;
    contact.nz = 0;
  } else {
    const sz = z < 0 ? -1 : 1;
    contact.x = x;
    contact.z = sz * (GOAL_HW + r);
    contact.nx = 0;
    contact.nz = sz;
  }
  return true;
}

/** true if the point is inside the net volume of the goal at the sign of x */
export function inNetBox(x: number, y: number, z: number): boolean {
  const lx = (x < 0 ? -x : x) - GOAL_X;
  return lx >= 0 && lx <= GOAL_D && z >= -GOAL_HW && z <= GOAL_HW && y <= GOAL_H;
}
