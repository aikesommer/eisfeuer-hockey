/** Match flow: phases, faceoffs, goals, periods, the controlled skater and the tick pipeline. */
import { FACEOFF_SPOTS, RINK } from '../../shared/rink';
import { SIM_DT } from '../../shared/types';
import type { InputFrame, MatchConfig, MatchState, Role, Sim, SkaterState, TeamId } from '../../shared/types';
import { aiThink, pickChasers } from '../ai';
import { goalieCover, stepGoalie } from '../goalie';
import { clamp, Hasher, PI, Rng } from '../math';
import { stepFreePuck } from '../puck';
import { GOAL_X } from '../rink';
import { confineSkater, separateSkaters, stepSkater } from '../skater';
import { carryPuck, stepStick, tryPickup, tryStrip } from '../stick';
import { TUNING } from '../tuning';
import { emit, newSkX, setAction, setPhase } from '../world';
import type { World } from '../world';

const DT = SIM_DT;
const ROLES: Role[] = ['C', 'LW', 'RW', 'LD', 'RD'];
const PHASES: MatchState['phase'][] = ['pregame', 'faceoff', 'play', 'goal', 'whistle', 'intermission', 'ended'];
const ACTIONS: SkaterState['action'][] = ['none', 'windup', 'shoot', 'pass', 'receive', 'check', 'poke', 'stumble', 'down', 'celebrate', 'faceoff'];
const STANCES: SkaterState['stance'][] = ['stand', 'butterfly', 'slide', 'cover'];

function makeSkater(id: number, team: TeamId, role: Role, rosterIndex: number): SkaterState {
  return {
    id, team, role, rosterIndex,
    x: 0, z: 0, vx: 0, vz: 0, facing: 0, aim: 0,
    backward: false, braking: 0, sprinting: false, stamina: 1,
    action: 'none', actionT: 0, actionDur: 0, charge: 0,
    hasPuck: false, controlled: false,
    stance: 'stand', stanceT: 0, saving: false, reachX: 0, reachY: 0.6, reachZ: 0,
  };
}

function buildWorld(cfg: MatchConfig): World {
  const skaters: SkaterState[] = [];
  const goalieId: [number, number] = [-1, -1];
  let n = cfg.skatersPerTeam | 0;
  if (!(n >= 1)) n = 1;
  if (n > 5) n = 5;
  for (let t = 0; t < 2; t++) {
    const team = t as TeamId;
    const roster = cfg.teams[team].roster;
    const used: boolean[] = [];
    const pick = (role: Role, fallback: number): number => {
      for (let i = 0; i < roster.length; i++) {
        if (!used[i] && roster[i]!.role === role) {
          used[i] = true;
          return i;
        }
      }
      return roster.length > 0 ? fallback % roster.length : 0;
    };
    const count = cfg.mode === 'training' && t === 1 ? 0 : n;
    for (let k = 0; k < count; k++) {
      const role = ROLES[k]!;
      skaters.push(makeSkater(skaters.length, team, role, pick(role, k)));
    }
    if (cfg.goalies[team]) {
      goalieId[team] = skaters.length;
      skaters.push(makeSkater(skaters.length, team, 'G', pick('G', 5)));
    }
  }
  const st: MatchState = {
    tick: 0,
    phase: 'pregame',
    phaseT: 0,
    period: 1,
    clock: cfg.periodSeconds,
    score: [0, 0],
    shots: [0, 0],
    attackDir: [1, -1],
    faceoffSpot: 0,
    skaters,
    puck: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, carrier: -1, lastTouch: -1 },
    events: [],
    controlledId: [-1, -1],
  };
  const ext = skaters.map((s) => {
    const x = newSkX();
    const info = cfg.teams[s.team].roster[s.rosterIndex];
    x.side = info && info.hand === 'L' ? -1 : 1;
    return x;
  });
  let field = 0;
  for (const s of skaters) if (s.role !== 'G') field++;
  const humans = (cfg.human[0] ? 1 : 0) + (cfg.human[1] ? 1 : 0);
  const seed = cfg.seed | 0;
  return {
    cfg,
    st,
    ext,
    rngAi: new Rng(seed, 1),
    rngShot: new Rng(seed, 2),
    rngGoalie: new Rng(seed, 3),
    rngMatch: new Rng(seed, 4),
    goalieId,
    puckNet: 0,
    passTo: -1,
    passT: 0,
    shotBy: -1,
    looseT: 0,
    restT: 0,
    touch: [-1, -1, -1, -1],
    ctrlT: [0, 0],
    chaser: [-1, -1],
    faceoffWinner: 0,
    scorer: -1,
    swayT: 0,
    hPrevPass: [false, false],
    hasAiSkater: field > humans,
  };
}

/** Put everybody on their faceoff positions around FACEOFF_SPOTS[faceoffSpot] and hold the puck above the dot. */
function placeForFaceoff(w: World): void {
  const st = w.st;
  const spot = FACEOFF_SPOTS[st.faceoffSpot] ?? FACEOFF_SPOTS[0]!;
  for (let i = 0; i < st.skaters.length; i++) {
    const s = st.skaters[i]!;
    const x = w.ext[i]!;
    const dir = st.attackDir[s.team];
    let px = spot.x;
    let pz = spot.z;
    if (s.role === 'C') px -= dir * 0.95;
    else if (s.role === 'LW') { px -= dir * 1.6; pz -= dir * 4.2; }
    else if (s.role === 'RW') { px -= dir * 1.6; pz += dir * 4.2; }
    else if (s.role === 'LD') { px -= dir * 6.5; pz -= dir * 2.6; }
    else if (s.role === 'RD') { px -= dir * 6.5; pz += dir * 2.6; }
    else { px = -dir * (GOAL_X - 1.1); pz = 0; }
    s.x = px;
    s.z = clamp(pz, -RINK.halfW + 1, RINK.halfW - 1);
    s.vx = 0;
    s.vz = 0;
    s.facing = dir > 0 ? 0 : -PI;
    s.aim = s.facing;
    s.backward = false;
    s.braking = 0;
    s.sprinting = false;
    s.charge = 0;
    s.hasPuck = false;
    s.stance = 'stand';
    s.stanceT = 0;
    s.saving = false;
    s.reachX = s.x;
    s.reachY = 0.6;
    s.reachZ = s.z;
    setAction(s, s.role === 'C' ? 'faceoff' : 'none', 0);
    confineSkater(s);
    x.mh = s.facing;
    x.mx = 0;
    x.mz = 0;
    x.sprint = false;
    x.shoot = false;
    x.passEdge = false;
    x.shootHeld = 0;
    x.pickupCd = 0;
    x.stopRamp = 0;
    x.stopLatched = false;
    x.lookAt = false;
    x.holdT = 0;
    x.aiShootT = 0;
    x.aiPassTo = -1;
    x.aiDecideT = 0;
    x.seenX = spot.x;
    x.seenZ = spot.z;
    x.threat = false;
    x.commit = false;
    x.reactT = 0;
    x.saveHold = 0;
  }
  const p = st.puck;
  p.x = spot.x;
  p.y = TUNING.match.dropHeight;
  p.z = spot.z;
  p.vx = 0;
  p.vy = 0;
  p.vz = 0;
  p.carrier = -1;
  p.lastTouch = -1;
  w.puckNet = 0;
  w.passTo = -1;
  w.shotBy = -1;
  w.looseT = 0;
  w.restT = 0;
  w.chaser[0] = -1;
  w.chaser[1] = -1;
  w.touch[0] = w.touch[1] = w.touch[2] = w.touch[3] = -1;
  w.scorer = -1;
}

function beginFaceoff(w: World): void {
  placeForFaceoff(w);
  setPhase(w, 'faceoff');
}

/** The puck is dropped: one centre wins the draw, the other may not touch the puck for a moment. */
function dropPuck(w: World): void {
  const st = w.st;
  let has0 = false;
  let has1 = false;
  for (const s of st.skaters) {
    if (s.role === 'G') continue;
    if (s.team === 0) has0 = true;
    else has1 = true;
  }
  let winner: TeamId = 0;
  if (has0 && has1) winner = w.rngMatch.next() < 0.5 ? 0 : 1;
  else if (has1) winner = 1;
  w.faceoffWinner = winner;
  for (let i = 0; i < st.skaters.length; i++) {
    const s = st.skaters[i]!;
    if (s.role === 'G') continue;
    if (s.action === 'faceoff') setAction(s, 'none', 0);
    if (s.role !== 'C') w.ext[i]!.pickupCd = 0.3;
    else if (s.team !== winner) w.ext[i]!.pickupCd = TUNING.match.faceoffLock;
  }
  emit(w, { type: 'faceoff', spot: st.faceoffSpot, winner });
  setPhase(w, 'play');
}

/** Which skater the human of each team steers: the carrier, the receiver of a pass, else the nearest to the puck. */
function updateControlled(w: World): void {
  const st = w.st;
  const p = st.puck;
  const M = TUNING.match;
  for (let t = 0; t < 2; t++) {
    if (!w.cfg.human[t as TeamId]) {
      st.controlledId[t] = -1;
      continue;
    }
    const cur = st.controlledId[t]!;
    w.ctrlT[t] += DT;
    let want = cur;
    if (p.carrier >= 0 && st.skaters[p.carrier]!.team === t) {
      want = p.carrier;
    } else if (p.carrier < 0 && w.passTo >= 0 && st.skaters[w.passTo]!.team === t) {
      want = w.passTo;
    } else {
      let best = -1;
      let bestD = 1e9;
      let curD = 1e9;
      for (let i = 0; i < st.skaters.length; i++) {
        const s = st.skaters[i]!;
        if (s.team !== t || s.role === 'G') continue;
        const dx = p.x - s.x;
        const dz = p.z - s.z;
        const d = Math.sqrt(dx * dx + dz * dz);
        if (i === cur) curD = d;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      if (cur < 0) want = best;
      else if (best !== cur && bestD < curD - M.switchHysteresis && w.ctrlT[t]! >= M.switchMinTime) want = best;
    }
    if (want !== cur) {
      st.controlledId[t] = want;
      w.ctrlT[t] = 0;
    }
  }
  for (const s of st.skaters) s.controlled = st.controlledId[s.team] === s.id;
}

function clean(v: number): number {
  return v === v ? (v < -1 ? -1 : v > 1 ? 1 : v) : 0;
}

function scoreGoal(w: World, team: TeamId): void {
  const st = w.st;
  st.score[team]++;
  st.shots[team]++;
  w.shotBy = -1;
  const scorer = w.touch[team * 2]!;
  const assist = scorer >= 0 ? w.touch[team * 2 + 1]! : -1;
  emit(w, { type: 'goal', team, scorer, assist });
  emit(w, { type: 'whistle', reason: 'goal' });
  w.scorer = scorer;
  if (scorer >= 0) setAction(st.skaters[scorer]!, 'celebrate', TUNING.match.goal);
  setPhase(w, 'goal');
}

function nearestSpot(x: number, z: number): number {
  let best = 0;
  let bestD = 1e9;
  for (let i = 0; i < FACEOFF_SPOTS.length; i++) {
    const s = FACEOFF_SPOTS[i]!;
    const d = (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** One tick of physics. live = the game is on (inputs, AI, possession and goals are active). */
function simulate(w: World, inputs: readonly [InputFrame | null, InputFrame | null], live: boolean): void {
  const st = w.st;
  const sk = st.skaters;
  const p = st.puck;
  if (live) pickChasers(w);

  // inputs
  let slot0 = 0;
  let slot1 = 0;
  for (let i = 0; i < sk.length; i++) {
    const s = sk[i]!;
    if (s.role === 'G') continue;
    const x = w.ext[i]!;
    if (!live) {
      x.mx = 0;
      x.mz = 0;
      x.sprint = false;
      x.shoot = false;
      x.passEdge = false;
      x.lookAt = false;
    } else if (s.controlled) {
      const inp = inputs[s.team];
      x.lookAt = false;
      if (inp) {
        x.mx = clean(inp.moveX);
        x.mz = clean(inp.moveZ);
        x.sprint = !!inp.sprint;
        x.shoot = !!inp.shoot;
        x.passEdge = !!inp.pass && !w.hPrevPass[s.team];
      } else {
        x.mx = 0;
        x.mz = 0;
        x.sprint = false;
        x.shoot = false;
        x.passEdge = false;
      }
    } else {
      aiThink(w, s, x, s.team === 0 ? slot0++ : slot1++);
    }
  }
  for (let t = 0; t < 2; t++) {
    const inp = inputs[t];
    w.hPrevPass[t] = !!inp && !!inp.pass;
  }

  // sticks, bodies
  // all sticks first, then all bodies, then the goalies: nobody sees a shot a tick earlier than the others
  if (live) {
    for (let i = 0; i < sk.length; i++) {
      const s = sk[i]!;
      if (s.role !== 'G') stepStick(w, s, w.ext[i]!);
    }
  }
  for (let i = 0; i < sk.length; i++) {
    const s = sk[i]!;
    if (s.role !== 'G') stepSkater(w, s, w.ext[i]!);
  }
  for (let i = 0; i < sk.length; i++) {
    const s = sk[i]!;
    if (s.role === 'G') stepGoalie(w, s, w.ext[i]!);
  }
  separateSkaters(sk);
  for (let i = 0; i < sk.length; i++) {
    const s = sk[i]!;
    if (s.role !== 'G') confineSkater(s);
  }

  // puck
  if (p.carrier >= 0) carryPuck(w);
  else if (st.phase !== 'whistle') stepFreePuck(w);

  if (live && st.phase === 'play') {
    tryPickup(w);
    tryStrip(w);
    if (w.goalieId[0] >= 0) goalieCover(w, sk[w.goalieId[0]]!);
    if (st.phase === 'play' && w.goalieId[1] >= 0) goalieCover(w, sk[w.goalieId[1]]!);
  }
  if (live && st.phase === 'play') {
    // goal: the puck came in through the mouth and is completely behind the line
    if (w.puckNet !== 0 && (p.x < 0 ? -p.x : p.x) - GOAL_X > RINK.puckR) {
      scoreGoal(w, st.attackDir[0] === w.puckNet ? 0 : 1);
    } else {
      if (w.passTo >= 0) {
        w.passT -= DT;
        if (w.passT <= 0) w.passTo = -1;
      }
      if (p.carrier < 0) {
        w.looseT += DT;
        const sp2 = p.vx * p.vx + p.vy * p.vy + p.vz * p.vz;
        if (sp2 < TUNING.match.stuckSpeed * TUNING.match.stuckSpeed) w.restT += DT;
        else w.restT = 0;
        if (w.restT > TUNING.match.stuckTime && w.hasAiSkater) {
          emit(w, { type: 'whistle', reason: 'out' });
          st.faceoffSpot = nearestSpot(p.x, p.z);
          setPhase(w, 'whistle');
        }
      } else {
        w.looseT = 0;
        w.restT = 0;
      }
    }
  }

  // action timers
  for (let i = 0; i < sk.length; i++) {
    const s = sk[i]!;
    if (s.action === 'none') continue;
    s.actionT += DT;
    if (s.actionDur > 0 && s.actionT >= s.actionDur) {
      if (s.action === 'shoot') s.charge = 0;
      setAction(s, 'none', 0);
    }
  }
  // the state after the step already names the skater the next input goes to
  updateControlled(w);
}

function step(w: World, inputs: readonly [InputFrame | null, InputFrame | null]): void {
  const st = w.st;
  const M = TUNING.match;
  st.tick++;
  st.events = [];
  st.phaseT += DT;
  switch (st.phase) {
    case 'pregame':
      if (st.phaseT >= M.pregame) {
        emit(w, { type: 'periodStart', period: st.period });
        beginFaceoff(w);
      }
      break;
    case 'faceoff':
      updateControlled(w);
      if (st.phaseT >= M.faceoff) dropPuck(w);
      break;
    case 'play':
      simulate(w, inputs, true);
      if (st.phase === 'play') {
        st.clock -= DT;
        if (st.clock <= 0) {
          st.clock = 0;
          emit(w, { type: 'whistle', reason: 'periodEnd' });
          emit(w, { type: 'periodEnd', period: st.period });
          if (st.period < w.cfg.periods) {
            setPhase(w, 'intermission');
          } else {
            emit(w, { type: 'gameEnd' });
            setPhase(w, 'ended');
          }
        }
      }
      break;
    case 'goal':
      simulate(w, inputs, false);
      if (st.phaseT >= M.goal) {
        st.faceoffSpot = 0;
        beginFaceoff(w);
      }
      break;
    case 'whistle':
      simulate(w, inputs, false);
      if (st.phaseT >= M.whistle) beginFaceoff(w);
      break;
    case 'intermission':
      simulate(w, inputs, false);
      if (st.phaseT >= M.intermission) {
        st.period++;
        st.clock = w.cfg.periodSeconds;
        st.attackDir[0] = -st.attackDir[0] as 1 | -1;
        st.attackDir[1] = -st.attackDir[1] as 1 | -1;
        st.faceoffSpot = 0;
        emit(w, { type: 'periodStart', period: st.period });
        beginFaceoff(w);
      }
      break;
    case 'ended':
      simulate(w, inputs, false);
      break;
  }
}

function hashWorld(w: World, h: Hasher): number {
  const st = w.st;
  h.reset();
  h.num(st.tick);
  h.num(PHASES.indexOf(st.phase));
  h.num(st.phaseT);
  h.num(st.period);
  h.num(st.clock);
  h.num(st.score[0]);
  h.num(st.score[1]);
  h.num(st.shots[0]);
  h.num(st.shots[1]);
  h.num(st.attackDir[0]);
  h.num(st.attackDir[1]);
  h.num(st.faceoffSpot);
  h.num(st.controlledId[0]);
  h.num(st.controlledId[1]);
  h.num(st.events.length);
  const p = st.puck;
  h.num(p.x); h.num(p.y); h.num(p.z); h.num(p.vx); h.num(p.vy); h.num(p.vz); h.num(p.carrier); h.num(p.lastTouch);
  for (let i = 0; i < st.skaters.length; i++) {
    const s = st.skaters[i]!;
    const x = w.ext[i]!;
    h.num(s.x); h.num(s.z); h.num(s.vx); h.num(s.vz); h.num(s.facing); h.num(s.aim);
    h.bool(s.backward); h.num(s.braking); h.bool(s.sprinting); h.num(s.stamina);
    h.num(ACTIONS.indexOf(s.action)); h.num(s.actionT); h.num(s.actionDur); h.num(s.charge);
    h.bool(s.hasPuck); h.bool(s.controlled);
    h.num(STANCES.indexOf(s.stance)); h.num(s.stanceT); h.bool(s.saving);
    h.num(s.reachX); h.num(s.reachY); h.num(s.reachZ);
    h.num(x.mh); h.num(x.mx); h.num(x.mz); h.bool(x.sprint); h.bool(x.shoot); h.bool(x.passEdge);
    h.num(x.shootHeld); h.num(x.pickupCd); h.bool(x.exhausted); h.num(x.stopRamp); h.bool(x.stopLatched);
    h.bool(x.lookAt); h.num(x.lookX); h.num(x.lookZ);
    h.num(x.holdT); h.num(x.holdGoal); h.num(x.aiShootT); h.num(x.aiPassTo); h.num(x.aiDecideT);
    h.num(x.seenX); h.num(x.seenZ); h.bool(x.threat); h.num(x.reactT); h.bool(x.commit);
    h.num(x.tgtY); h.num(x.tgtZ); h.num(x.saveHold);
  }
  for (const r of [w.rngAi, w.rngShot, w.rngGoalie, w.rngMatch]) {
    h.num(r.a); h.num(r.b); h.num(r.c); h.num(r.d);
  }
  h.num(w.puckNet); h.num(w.passTo); h.num(w.passT); h.num(w.shotBy); h.num(w.looseT); h.num(w.restT);
  h.num(w.touch[0]); h.num(w.touch[1]); h.num(w.touch[2]); h.num(w.touch[3]);
  h.num(w.ctrlT[0]); h.num(w.ctrlT[1]); h.num(w.chaser[0]); h.num(w.chaser[1]);
  h.num(w.faceoffWinner); h.num(w.scorer); h.num(w.swayT);
  h.bool(w.hPrevPass[0]); h.bool(w.hPrevPass[1]);
  return h.value();
}

/** Create a deterministic simulation. Same config and same inputs always give the same states. */
export function createSim(config: MatchConfig): Sim {
  const w = buildWorld(config);
  placeForFaceoff(w);
  updateControlled(w);
  const hasher = new Hasher();
  return {
    config,
    state: w.st,
    step(inputs: readonly [InputFrame | null, InputFrame | null]): void {
      step(w, inputs);
    },
    hash(): number {
      return hashWorld(w, hasher);
    },
  };
}

/** For tests and tools: the simulation together with its internal world. */
export function createSimWithWorld(config: MatchConfig): { sim: Sim; world: World } {
  const w = buildWorld(config);
  placeForFaceoff(w);
  updateControlled(w);
  const hasher = new Hasher();
  const sim: Sim = {
    config,
    state: w.st,
    step: (inputs) => step(w, inputs),
    hash: () => hashWorld(w, hasher),
  };
  return { sim, world: w };
}
