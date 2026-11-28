import { SAMPLE_TEAMS } from '../../src/data/teams';
import { RINK } from '../../src/shared/rink';
import type { InputFrame, MatchConfig, MatchState, Sim, SimEvent } from '../../src/shared/types';
import { createSimWithWorld } from '../../src/sim';
import type { World } from '../../src/sim';

export function config(over: Partial<MatchConfig> = {}): MatchConfig {
  return {
    seed: 1234,
    mode: 'training',
    periods: 1,
    periodSeconds: 180,
    skatersPerTeam: 3,
    goalies: [false, true],
    human: [true, false],
    difficulty: 1,
    teams: SAMPLE_TEAMS,
    ...over,
  };
}

export function inp(moveX = 0, moveZ = 0, sprint = false, shoot = false, pass = false): InputFrame {
  return { moveX, moveZ, sprint, shoot, pass };
}

export const IDLE: InputFrame = inp();

export function speedOf(s: { vx: number; vz: number }): number {
  return Math.hypot(s.vx, s.vz);
}

/** step until the phase is `play` */
export function toPlay(sim: Sim): void {
  let guard = 0;
  while (sim.state.phase !== 'play' && guard++ < 2000) sim.step([IDLE, null]);
}

/** A rink with one parked skater and no goalies, in play: a lab for the puck. */
export function puckLab(seed = 1): { sim: Sim; world: World; st: MatchState } {
  const { sim, world } = createSimWithWorld(config({ seed, skatersPerTeam: 1, goalies: [false, false], periodSeconds: 1e7 }));
  toPlay(sim);
  const s = sim.state.skaters[0]!;
  // park the only skater far away and keep him off the puck
  if (sim.state.puck.carrier >= 0) {
    s.hasPuck = false;
    sim.state.puck.carrier = -1;
  }
  s.x = -25;
  s.z = 9;
  s.vx = 0;
  s.vz = 0;
  world.ext[0]!.pickupCd = 1e9;
  return { sim, world, st: sim.state };
}

export function setPuck(world: World, x: number, y: number, z: number, vx: number, vy: number, vz: number): void {
  const p = world.st.puck;
  p.x = x;
  p.y = y;
  p.z = z;
  p.vx = vx;
  p.vy = vy;
  p.vz = vz;
  p.carrier = -1;
  world.puckNet = 0;
  world.restT = 0;
}

/** step n ticks with idle input and collect all events */
export function run(sim: Sim, n: number, input: InputFrame = IDLE, each?: (st: MatchState) => void): SimEvent[] {
  const out: SimEvent[] = [];
  for (let i = 0; i < n; i++) {
    sim.step([input, null]);
    for (const e of sim.state.events) out.push(e);
    if (each) each(sim.state);
  }
  return out;
}

const CX = RINK.halfL - RINK.cornerR;
const CZ = RINK.halfW - RINK.cornerR;

/** true if the point lies inside the boards (rounded rectangle), with tolerance eps */
export function insideRink(x: number, z: number, eps = 1e-6): boolean {
  const ax = Math.abs(x);
  const az = Math.abs(z);
  if (ax > RINK.halfL + eps || az > RINK.halfW + eps) return false;
  if (ax > CX && az > CZ) return Math.hypot(ax - CX, az - CZ) <= RINK.cornerR + eps;
  return true;
}

/** true if the point lies in the footprint of a goal frame */
export function insideGoalFrame(x: number, z: number): boolean {
  const lx = Math.abs(x) - RINK.goalLineX;
  return lx > 0 && lx < RINK.goalD && Math.abs(z) < RINK.goalW / 2;
}

/** small deterministic generator for test inputs (independent of the sim) */
export function testRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** random human input that changes every `hold` ticks, quantised like the real input */
export function randomInputs(seed: number, hold = 20): () => InputFrame {
  const r = testRng(seed);
  let left = 0;
  let cur = inp();
  return () => {
    if (left-- <= 0) {
      left = Math.floor(r() * hold) + 4;
      const q = (v: number): number => Math.round(v * 127) / 127;
      const idle = r() < 0.15;
      cur = inp(idle ? 0 : q(r() * 2 - 1), idle ? 0 : q(r() * 2 - 1), r() < 0.3, r() < 0.25, r() < 0.2);
    }
    return cur;
  };
}
