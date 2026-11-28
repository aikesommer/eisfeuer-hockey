/** Internal state of one simulation: the public MatchState plus everything the sim needs privately. */
import type { MatchConfig, MatchState, SimEvent, SkaterState } from '../shared/types';
import { Rng } from './math';

/** Private per-skater data (index = SkaterState.id). All of it is part of the state hash. */
export interface SkX {
  /** movement heading: the direction of thrust (rad) */
  mh: number;
  /** forehand side of the stick: +1 = right of the body, -1 = left */
  side: number;
  /** input of this tick (from the human or from the AI) */
  mx: number;
  mz: number;
  sprint: boolean;
  shoot: boolean;
  /** PASS pressed this tick (rising edge) */
  passEdge: boolean;
  /** seconds SCHUSS has been held with the puck */
  shootHeld: number;
  /** seconds until this skater may pick the puck up again */
  pickupCd: number;
  exhausted: boolean;
  stopRamp: number;
  stopLatched: boolean;
  /** the body faces (lookX, lookZ) instead of the direction of travel */
  lookAt: boolean;
  lookX: number;
  lookZ: number;
  /** AI */
  holdT: number;
  holdGoal: number;
  aiShootT: number;
  aiPassTo: number;
  aiDecideT: number;
  /** goalie */
  seenX: number;
  seenZ: number;
  threat: boolean;
  reactT: number;
  commit: boolean;
  tgtY: number;
  tgtZ: number;
  saveHold: number;
}

export interface World {
  cfg: MatchConfig;
  st: MatchState;
  ext: SkX[];
  rngAi: Rng;
  rngShot: Rng;
  rngGoalie: Rng;
  rngMatch: Rng;
  /** id of the goalie of each team, or -1 */
  goalieId: [number, number];
  /** 0 = the puck is not in a net; +1 / -1 = it entered the net at +x / -x through the mouth */
  puckNet: number;
  /** receiver of the pass in flight (-1 = none) and the seconds the assist still lasts */
  passTo: number;
  passT: number;
  /** team whose shot is on its way (-1 = none); counts one shot on goal when it is saved or scores */
  shotBy: number;
  /** seconds the puck has been without a carrier / has been lying still */
  looseT: number;
  restT: number;
  /** last and previous toucher per team: [last0, prev0, last1, prev1] */
  touch: [number, number, number, number];
  /** seconds since the controlled skater of each team changed */
  ctrlT: [number, number];
  /** skater chasing the puck for each team (-1 = none) */
  chaser: [number, number];
  faceoffWinner: number;
  /** skater celebrating during the goal phase */
  scorer: number;
  /** phase of the stick-handling sway */
  swayT: number;
  /** SCHUSS / PASS state of the human of each team in the previous tick */
  hPrevPass: [boolean, boolean];
  /** true if at least one skater is steered by the AI (then stuck pucks are whistled) */
  hasAiSkater: boolean;
}

export function newSkX(): SkX {
  return {
    mh: 0,
    side: 1,
    mx: 0,
    mz: 0,
    sprint: false,
    shoot: false,
    passEdge: false,
    shootHeld: 0,
    pickupCd: 0,
    exhausted: false,
    stopRamp: 0,
    stopLatched: false,
    lookAt: false,
    lookX: 0,
    lookZ: 0,
    holdT: 0,
    holdGoal: 1,
    aiShootT: 0,
    aiPassTo: -1,
    aiDecideT: 0,
    seenX: 0,
    seenZ: 0,
    threat: false,
    reactT: 0,
    commit: false,
    tgtY: 0,
    tgtZ: 0,
    saveHold: 0,
  };
}

export function setPhase(w: World, phase: MatchState['phase']): void {
  w.st.phase = phase;
  w.st.phaseT = 0;
}

/** the carrier lets go of the puck (shot, pass, strip, cover) */
export function releasePuck(w: World, cooldown: number): void {
  const p = w.st.puck;
  if (p.carrier < 0) return;
  const s = w.st.skaters[p.carrier]!;
  const x = w.ext[p.carrier]!;
  s.hasPuck = false;
  x.pickupCd = cooldown;
  x.shootHeld = 0;
  x.holdT = 0;
  p.carrier = -1;
}

export function emit(w: World, e: SimEvent): void {
  w.st.events.push(e);
}

export function setAction(s: SkaterState, action: SkaterState['action'], dur: number): void {
  s.action = action;
  s.actionT = 0;
  s.actionDur = dur;
}

/** record a touch of the puck by skater `id` */
export function touchPuck(w: World, id: number): void {
  const s = w.st.skaters[id]!;
  const k = s.team * 2;
  if (w.touch[k] !== id) {
    w.touch[k + 1] = w.touch[k]!;
    w.touch[k] = id;
  }
  w.st.puck.lastTouch = id;
}

/** x direction (+1 / -1) in which the team of `s` attacks */
export function attackDirOf(w: World, s: SkaterState): number {
  return w.st.attackDir[s.team];
}
