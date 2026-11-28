/** Goalies: positioning on the arc between puck and goal, geometric saves, rebounds and covering. */
import { RINK } from '../../shared/rink';
import { SIM_DT } from '../../shared/types';
import type { SkaterState } from '../../shared/types';
import { clamp, clamp01, datan2, lerp, turnTowards, wrapAngle } from '../math';
import { GOAL_HW, GOAL_X } from '../rink';
import { TUNING } from '../tuning';
import { emit, releasePuck, setPhase } from '../world';
import type { SkX, World } from '../world';

const DT = SIM_DT;
const PR = RINK.puckR;
/** height of the resting glove / reach point */
const REST_Y = 0.6;

/** the goalie holds the puck: whistle, then a faceoff in his end */
function cover(w: World, s: SkaterState, speed: number, smother: boolean): void {
  const st = w.st;
  const p = st.puck;
  const sg = -st.attackDir[s.team];
  if (p.carrier >= 0) releasePuck(w, TUNING.stick.releaseCooldown);
  if (w.shotBy >= 0 && w.shotBy !== s.team) st.shots[w.shotBy as 0 | 1]++;
  w.shotBy = -1;
  w.passTo = -1;
  emit(w, { type: 'save', goalie: s.id, x: p.x, z: p.z, speed, covered: true });
  emit(w, { type: 'whistle', reason: 'cover' });
  st.faceoffSpot = (sg < 0 ? 5 : 7) + (p.z >= 0 ? 1 : 0);
  if (smother) {
    p.x = s.x - sg * 0.25;
    p.z = s.z + clamp(p.z - s.z, -0.3, 0.3);
    p.y = 0;
    s.stance = 'cover';
    s.stanceT = 0;
  }
  p.vx = 0;
  p.vy = 0;
  p.vz = 0;
  p.lastTouch = s.id;
  setPhase(w, 'whistle');
}

/** Move the goalie, track shots and drive stance and reach. */
export function stepGoalie(w: World, s: SkaterState, x: SkX): void {
  const T = TUNING.goalie;
  const st = w.st;
  const p = st.puck;
  const sg = -st.attackDir[s.team];
  const gx = sg * GOAL_X;

  // perceived puck position lags behind the real one
  const k = DT / T.trackLag;
  x.seenX += (p.x - x.seenX) * (k < 1 ? k : 1);
  x.seenZ += (p.z - x.seenZ) * (k < 1 ? k : 1);

  let tx: number;
  let tz: number;
  if ((gx - x.seenX) * sg < 0.3) {
    // puck at or below the goal line: seal the post on that side
    tx = gx - sg * 0.45;
    tz = clamp(x.seenZ, -0.7, 0.7);
  } else {
    const dx = x.seenX - gx;
    const dz = x.seenZ;
    const d = Math.sqrt(dx * dx + dz * dz);
    let depth = lerp(T.depthMin, T.depthMax, clamp01((d - 5) / 12));
    if (depth > d - 0.6) depth = d - 0.6;
    tx = gx + (dx / d) * depth;
    tz = (dz / d) * depth;
    if ((gx - tx) * sg < 0.45) tx = gx - sg * 0.45;
  }
  let vx = (tx - s.x) * T.trackGain;
  let vz = (tz - s.z) * T.trackGain;
  const sp = Math.sqrt(vx * vx + vz * vz);
  const lim = s.saving ? T.speed * 0.3 : T.speed;
  if (sp > lim) {
    vx *= lim / sp;
    vz *= lim / sp;
  }
  if (st.phase === 'whistle') {
    vx = 0;
    vz = 0;
  }
  s.vx = vx;
  s.vz = vz;
  s.x += vx * DT;
  s.z += vz * DT;
  // stay in front of the goal line and near the crease
  if ((gx - s.x) * sg < 0.42) s.x = gx - sg * 0.42;
  s.z = clamp(s.z, -GOAL_HW - 0.6, GOAL_HW + 0.6);

  const fa = datan2(x.seenZ - s.z, x.seenX - s.x);
  s.facing = wrapAngle(turnTowards(s.facing, fa, T.facingRate * DT));
  s.aim = s.facing;

  // is a shot on its way?
  let threat = false;
  if (p.carrier < 0 && st.phase === 'play' && p.vx * sg > T.threatSpeed) {
    const tGoal = (gx - p.x) / p.vx;
    if (tGoal > 0 && tGoal < T.threatTime) {
      const zc = p.z + p.vz * tGoal;
      if (zc < GOAL_HW + 0.6 && zc > -GOAL_HW - 0.6) threat = true;
    }
  }
  if (threat) {
    if (!x.threat) {
      x.threat = true;
      x.commit = false;
      x.reactT = T.reactBase + T.reactJitter * w.rngGoalie.next();
    }
    if (!x.commit) {
      x.reactT -= DT;
      if (x.reactT <= 0) {
        // commit: predict where the puck crosses the goalie's plane and send a limb there
        x.commit = true;
        let tP = (s.x - p.x) / p.vx;
        if (tP < 0) tP = 0;
        const py = p.y + p.vy * tP - 0.5 * TUNING.puck.gravity * tP * tP;
        x.tgtZ = p.z + p.vz * tP + w.rngGoalie.gauss() * T.predictNoise;
        x.tgtY = (py > 0 ? py : 0) + w.rngGoalie.gauss() * T.predictNoise;
        if (x.tgtY < 0.05) x.tgtY = 0.05;
        if (!s.saving) {
          s.reachX = s.x - sg * 0.15;
          s.reachY = REST_Y;
          s.reachZ = s.z;
        }
        s.saving = true;
        const fly = x.tgtY < T.flyBelow;
        if (fly && s.stance !== 'butterfly') {
          s.stance = 'butterfly';
          s.stanceT = 0;
        } else if (!fly && s.stance !== 'stand') {
          s.stance = 'stand';
          s.stanceT = 0;
        }
      }
    }
  } else if (x.threat) {
    x.threat = false;
    x.saveHold = T.saveHold;
  }

  if (s.saving) {
    const limb = x.tgtY > T.flyBelow ? T.gloveSpeed : T.padSpeed;
    const ty = clamp(x.tgtY, 0.05, 1.5);
    const tzr = s.z + clamp(x.tgtZ - s.z, -1.15, 1.15);
    const dy = ty - s.reachY;
    const dz = tzr - s.reachZ;
    const d = Math.sqrt(dy * dy + dz * dz);
    const step = limb * DT;
    if (d <= step) {
      s.reachY = ty;
      s.reachZ = tzr;
    } else {
      s.reachY += (dy / d) * step;
      s.reachZ += (dz / d) * step;
    }
    s.reachX = s.x - sg * 0.15;
    if (!x.threat) {
      x.saveHold -= DT;
      if (x.saveHold <= 0) {
        s.saving = false;
        if (s.stance !== 'cover') {
          s.stance = 'stand';
          s.stanceT = 0;
        }
      }
    }
  } else {
    s.reachX = s.x - sg * 0.15;
    s.reachY = REST_Y;
    s.reachZ = s.z;
  }
  s.stanceT += DT;
}

/** Test the free puck against the goalie's body and reaching limb (called for every puck substep). */
export function goaliePuckContact(w: World, s: SkaterState, x: SkX): void {
  const T = TUNING.goalie;
  const st = w.st;
  const p = st.puck;
  if (p.carrier >= 0 || w.puckNet !== 0) return;
  const dx = p.x - s.x;
  if (dx > 0.8 || dx < -0.8) return;
  const dz = p.z - s.z;
  if (dz > 1.6 || dz < -1.6) return;
  const az = dz < 0 ? -dz : dz;

  let hit = false;
  let glove = false;
  if (dx < T.bodyHalfD + PR && dx > -T.bodyHalfD - PR) {
    if (s.stance === 'butterfly') {
      const drop = clamp01(s.stanceT / T.flyDrop);
      const padW = lerp(T.standHalfW, T.flyHalfW, drop);
      const torsoH = lerp(T.standH, T.flyTorsoH, drop);
      if ((p.y < T.flyPadH && az < padW + PR) || (p.y < torsoH && az < T.standHalfW + PR)) hit = true;
    } else if (p.y < T.standH && az < T.standHalfW + PR) {
      hit = true;
    }
  }
  if (!hit && s.saving) {
    const rx = p.x - s.reachX;
    const ry = p.y - s.reachY;
    const rz = p.z - s.reachZ;
    const rr = T.reachRadius + PR;
    if (rx * rx + ry * ry + rz * rz < rr * rr) {
      hit = true;
      glove = s.reachY > 0.45;
    }
  }
  if (!hit) return;
  void x;

  const sg = -st.attackDir[s.team];
  const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy + p.vz * p.vz);
  if (st.phase !== 'play') {
    // dead puck: just keep it out of the body
    p.x = s.x - sg * (T.bodyHalfD + PR + 0.02);
    p.vx = 0;
    p.vz = 0;
    return;
  }
  if (p.vx * sg > 0.5) {
    // a save: hold the puck or let a rebound out
    const caught = speed < 8 || (glove && w.rngGoalie.next() < T.catchChance);
    if (caught) {
      cover(w, s, speed, !glove);
      return;
    }
    if (w.shotBy >= 0 && w.shotBy !== s.team) st.shots[w.shotBy as 0 | 1]++;
    w.shotBy = -1;
    w.passTo = -1;
    emit(w, { type: 'save', goalie: s.id, x: p.x, z: p.z, speed, covered: false });
    p.x = s.x - sg * (T.bodyHalfD + PR + 0.02);
    p.vx = -p.vx * T.reboundRestitution;
    p.vz = p.vz * 0.4 + (dz >= 0 ? 1 : -1) * T.reboundScatter * w.rngGoalie.next();
    p.vy = (p.vy < 0 ? -p.vy : p.vy) * 0.3 + 1.5 * w.rngGoalie.next();
    p.lastTouch = s.id;
  } else {
    // puck drifting into the goalie from the side or from behind
    // always out to the front, never towards the own net
    p.x = s.x - sg * (T.bodyHalfD + PR + 0.02);
    p.vx = -sg * (p.vx < 0 ? -p.vx : p.vx) * 0.3;
    p.vz *= 0.6;
  }
}

/** After the puck moved: cover slow loose pucks and smother a puck carried into the goalie. */
export function goalieCover(w: World, s: SkaterState): void {
  const T = TUNING.goalie;
  const st = w.st;
  const p = st.puck;
  if (st.phase !== 'play' || w.puckNet !== 0) return;
  const dx = p.x - s.x;
  const dz = p.z - s.z;
  const d2 = dx * dx + dz * dz;
  const sg = -st.attackDir[s.team];
  // only pucks in front of the goal line can be reached
  if ((sg * GOAL_X - p.x) * sg < 0.05) return;
  if (p.carrier < 0) {
    if (d2 > T.coverRange * T.coverRange || p.y > 0.5) return;
    const speed = Math.sqrt(p.vx * p.vx + p.vz * p.vz);
    if (speed > T.coverSpeed) return;
    // without pressure the goalie plays the puck to a team-mate instead of freezing it
    let press = 1e9;
    let mate = -1;
    let mateD = 1e9;
    for (let i = 0; i < st.skaters.length; i++) {
      const o = st.skaters[i]!;
      if (o.role === 'G') continue;
      const ox = o.x - p.x;
      const oz = o.z - p.z;
      const od = ox * ox + oz * oz;
      if (o.team !== s.team) {
        if (od < press) press = od;
      } else if (od < mateD && od > 9) {
        mateD = od;
        mate = i;
      }
    }
    if (mate >= 0 && press > T.coverPressure * T.coverPressure) {
      const m = st.skaters[mate]!;
      // play it from in front of the pads so that it does not run into the goalie himself
      const front = s.x - sg * (T.bodyHalfD + PR + 0.05);
      if ((front - p.x) * sg < 0) p.x = front;
      let cx = m.x - p.x;
      let cz = m.z - p.z;
      let cd = Math.sqrt(cx * cx + cz * cz);
      if (cx * -sg < 0.3 * cd) {
        // never play the puck back towards the own net: out to the side instead
        cx = -sg * 0.5;
        cz = m.z >= p.z ? 1 : -1;
        cd = Math.sqrt(cx * cx + cz * cz);
      }
      if (w.shotBy >= 0 && w.shotBy !== s.team) {
        st.shots[w.shotBy as 0 | 1]++;
        emit(w, { type: 'save', goalie: s.id, x: p.x, z: p.z, speed, covered: false });
      }
      w.shotBy = -1;
      p.vx = (cx / cd) * T.clearSpeed;
      p.vz = (cz / cd) * T.clearSpeed;
      p.vy = 0;
      p.lastTouch = s.id;
      w.passTo = mate;
      w.passT = 2;
      emit(w, { type: 'pass', from: s.id, to: mate });
      return;
    }
    cover(w, s, speed, true);
  } else if (st.skaters[p.carrier]!.team !== s.team && d2 < T.smotherRange * T.smotherRange) {
    const c = st.skaters[p.carrier]!;
    cover(w, s, Math.sqrt(c.vx * c.vx + c.vz * c.vz), true);
  }
}
