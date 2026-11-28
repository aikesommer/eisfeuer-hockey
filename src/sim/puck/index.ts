/** Free puck: 3D motion in substeps, with swept tests against boards, goal frames and goalies. */
import { RINK } from '../../shared/rink';
import { SIM_DT } from '../../shared/types';
import { goaliePuckContact } from '../goalie';
import { boardContact, contact, glassTop, GOAL_D, GOAL_H, GOAL_HW, GOAL_X, inNetBox } from '../rink';
import { TUNING } from '../tuning';
import { emit } from '../world';
import type { World } from '../world';

const PR = RINK.puckR;
const POST_R = RINK.puckR + RINK.postR;

/** Reflect the puck off a post or the crossbar: (nx, ny, nz) = unit normal, (cx, cy, cz) = point on the bar axis. */
function barBounce(w: World, nx: number, ny: number, nz: number, cx: number, cy: number, cz: number): void {
  const p = w.st.puck;
  p.x = cx + nx * POST_R;
  p.y = cy + ny * POST_R;
  p.z = cz + nz * POST_R;
  if (p.y < 0) p.y = 0;
  const vn = p.vx * nx + p.vy * ny + p.vz * nz;
  if (vn < 0) {
    const k = (1 + TUNING.puck.postRestitution) * vn;
    p.vx -= k * nx;
    p.vy -= k * ny;
    p.vz -= k * nz;
    if (-vn > TUNING.puck.eventMinSpeed) emit(w, { type: 'post', x: p.x, z: p.z, speed: -vn });
  }
}

/** Posts, crossbar and net of the goal on the side of the puck. (ox, oy, oz) = position before this substep. */
function goalFrame(w: World, ox: number, oy: number, oz: number, h: number): void {
  const T = TUNING.puck;
  const p = w.st.puck;
  const s = p.x < 0 ? -1 : 1;
  const gx = s * GOAL_X;

  // posts: vertical bars from the ice to the crossbar
  if (p.y <= GOAL_H) {
    for (let k = -1; k <= 1; k += 2) {
      const z0 = k * GOAL_HW;
      const dx = p.x - gx;
      const dz = p.z - z0;
      const d2 = dx * dx + dz * dz;
      if (d2 < POST_R * POST_R) {
        if (d2 > 1e-12) {
          const d = Math.sqrt(d2);
          barBounce(w, dx / d, 0, dz / d, gx, p.y, z0);
        } else {
          barBounce(w, -s, 0, 0, gx, p.y, z0);
        }
      }
    }
  }
  // crossbar: horizontal bar between the tops of the posts
  {
    const zc = p.z < -GOAL_HW ? -GOAL_HW : p.z > GOAL_HW ? GOAL_HW : p.z;
    const dx = p.x - gx;
    const dy = p.y - GOAL_H;
    const dz = p.z - zc;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < POST_R * POST_R) {
      if (d2 > 1e-12) {
        const d = Math.sqrt(d2);
        barBounce(w, dx / d, dy / d, dz / d, gx, GOAL_H, zc);
      } else {
        barBounce(w, -s, 0, 0, gx, GOAL_H, zc);
      }
    }
  }

  // net: can only be entered through the mouth, and holds what is inside
  const wasIn = ox * s > 0 && inNetBox(ox, oy, oz);
  const isIn = inNetBox(p.x, p.y, p.z);
  if (isIn && !wasIn) {
    const plx = ox * s - GOAL_X;
    if (plx < 0) {
      w.puckNet = s;
    } else {
      const e = T.netOutsideRestitution;
      if (plx > GOAL_D) {
        p.vx = -p.vx * e;
        p.vy *= 0.6;
        p.vz *= 0.6;
      } else if (oz > GOAL_HW || oz < -GOAL_HW) {
        p.vz = -p.vz * e;
        p.vx *= 0.6;
        p.vy *= 0.6;
      } else {
        // landed on top of the net: slide off the back
        p.vy = p.vy < 0 ? -p.vy * e : p.vy;
        p.vx = p.vx * 0.6 + s * 1.5;
        p.vz *= 0.6;
      }
      p.x = ox;
      p.y = oy;
      p.z = oz;
    }
  } else if (wasIn && !isIn && w.puckNet !== 0) {
    const lx = p.x * s - GOAL_X;
    if (lx < 0) {
      w.puckNet = 0;
    } else {
      if (lx > GOAL_D) {
        p.x = s * (GOAL_X + GOAL_D - 0.002);
        p.vx = 0;
      }
      if (p.z > GOAL_HW) {
        p.z = GOAL_HW - 0.002;
        p.vz = 0;
      } else if (p.z < -GOAL_HW) {
        p.z = -GOAL_HW + 0.002;
        p.vz = 0;
      }
      if (p.y > GOAL_H) {
        p.y = GOAL_H - 0.002;
        if (p.vy > 0) p.vy = 0;
      }
      p.vx *= 0.3;
      p.vy *= 0.3;
      p.vz *= 0.3;
    }
  }
  if (w.puckNet !== 0 && isIn) {
    const f = 1 / (1 + T.netDrag * h);
    p.vx *= f;
    p.vz *= f;
    if (p.vy > 0) p.vy *= f;
  }
}

/** Advance the puck without a carrier by one tick. */
export function stepFreePuck(w: World): void {
  const T = TUNING.puck;
  const st = w.st;
  const p = st.puck;
  const sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy + p.vz * p.vz);
  let n = Math.ceil((sp * SIM_DT) / (T.substepRadii * PR));
  if (n < 1) n = 1;
  if (n > T.maxSubsteps) n = T.maxSubsteps;
  const h = SIM_DT / n;
  const g0 = w.goalieId[0];
  const g1 = w.goalieId[1];

  for (let k = 0; k < n; k++) {
    const ox = p.x;
    const oy = p.y;
    const oz = p.z;
    const flying = p.y > 0 || p.vy > 0;
    if (flying) p.vy -= T.gravity * h;
    p.x += p.vx * h;
    p.y += p.vy * h;
    p.z += p.vz * h;
    if (p.y <= 0) {
      p.y = 0;
      if (p.vy < -T.iceSettle) {
        p.vy = -p.vy * T.iceBounce;
        p.vx *= 0.96;
        p.vz *= 0.96;
      } else if (p.vy < 0) {
        p.vy = 0;
      }
    }
    if (p.y === 0 && p.vy === 0) {
      const hs = Math.sqrt(p.vx * p.vx + p.vz * p.vz);
      const dec = (T.iceFriction + T.slideDrag * hs * hs) * h;
      const f = hs > dec ? (hs - dec) / hs : 0;
      p.vx *= f;
      p.vz *= f;
    } else {
      const s3 = Math.sqrt(p.vx * p.vx + p.vy * p.vy + p.vz * p.vz);
      const f = 1 - T.airDrag * s3 * h;
      p.vx *= f;
      p.vy *= f;
      p.vz *= f;
    }

    // boards and glass
    if (boardContact(p.x, p.z, PR)) {
      if (p.y > glassTop(p.x)) {
        // over the glass: v0 puts the puck straight back in play
        p.x = contact.x - contact.nx * 1.5;
        p.z = contact.z - contact.nz * 1.5;
        p.y = 0;
        p.vx = 0;
        p.vy = 0;
        p.vz = 0;
        break;
      }
      p.x = contact.x;
      p.z = contact.z;
      const vn = p.vx * contact.nx + p.vz * contact.nz;
      if (vn > 0) {
        const tx = p.vx - vn * contact.nx;
        const tz = p.vz - vn * contact.nz;
        p.vx = tx * T.boardTangent - T.boardRestitution * vn * contact.nx;
        p.vz = tz * T.boardTangent - T.boardRestitution * vn * contact.nz;
        if (vn > T.eventMinSpeed) emit(w, { type: 'boards', x: p.x, z: p.z, speed: vn });
      }
    }

    // goal frames
    const ax = p.x < 0 ? -p.x : p.x;
    if (ax > GOAL_X - 0.3 && ax < GOAL_X + GOAL_D + 0.3 && p.z < GOAL_HW + 0.3 && p.z > -GOAL_HW - 0.3 && p.y < GOAL_H + 0.3) {
      goalFrame(w, ox, oy, oz, h);
    }

    // goalies
    if (g0 >= 0) goaliePuckContact(w, st.skaters[g0]!, w.ext[g0]!);
    if (g1 >= 0) goaliePuckContact(w, st.skaters[g1]!, w.ext[g1]!);
    if (p.carrier >= 0 || st.phase === 'whistle') break;
  }
}
