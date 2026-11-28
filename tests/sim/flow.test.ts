import { describe, expect, it } from 'vitest';
import { FACEOFF_SPOTS, RINK } from '../../src/shared/rink';
import type { MatchState, SimEvent } from '../../src/shared/types';
import { createSim } from '../../src/sim';
import { config, IDLE, inp, insideGoalFrame, insideRink, puckLab, randomInputs, run, setPuck } from './helpers';

const matchCfg = (over: Parameters<typeof config>[0] = {}) =>
  config({ mode: 'match', skatersPerTeam: 5, goalies: [true, true], human: [false, false], periods: 3, periodSeconds: 60, ...over });

function finite(st: MatchState): boolean {
  const p = st.puck;
  let sum = p.x + p.y + p.z + p.vx + p.vy + p.vz + st.clock + st.phaseT;
  for (const s of st.skaters) sum += s.x + s.z + s.vx + s.vz + s.facing + s.aim + s.stamina + s.braking + s.charge + s.actionT + s.reachX + s.reachY + s.reachZ;
  return Number.isFinite(sum);
}

describe('match flow', () => {
  it('builds the line-ups from the config', () => {
    const t = createSim(config({ skatersPerTeam: 3 })).state;
    expect(t.skaters.map((s) => `${s.team}${s.role}`)).toEqual(['0C', '0LW', '0RW', '1G']);
    expect(t.skaters.map((s) => s.id)).toEqual([0, 1, 2, 3]);
    const m = createSim(matchCfg()).state;
    expect(m.skaters).toHaveLength(12);
    expect(m.skaters.filter((s) => s.role === 'G').map((s) => s.team)).toEqual([0, 1]);
    for (const s of m.skaters) expect(config().teams[s.team].roster[s.rosterIndex]!.role).toBe(s.role);
    expect(m.controlledId).toEqual([-1, -1]);
    expect(m.attackDir).toEqual([1, -1]);
    expect(m.phase).toBe('pregame');
  });

  it('pregame, faceoff at the spot, then play; the clock runs only during play', () => {
    const sim = createSim(matchCfg());
    const st = sim.state;
    const seen: string[] = [st.phase];
    const events: SimEvent[] = [];
    while (st.phase !== 'play' && st.tick < 600) {
      sim.step([null, null]);
      if (seen[seen.length - 1] !== st.phase) seen.push(st.phase);
      for (const e of st.events) events.push(e);
      if (st.phase === 'faceoff') {
        expect(st.clock).toBe(60);
        expect(st.puck.x).toBe(FACEOFF_SPOTS[0]!.x);
        expect(st.puck.z).toBe(FACEOFF_SPOTS[0]!.z);
        const c0 = st.skaters[0]!;
        const c1 = st.skaters[6]!;
        expect(c0.action).toBe('faceoff');
        expect(c0.x).toBeLessThan(0);
        expect(c1.x).toBeGreaterThan(0);
        expect(Math.abs(c0.x)).toBeLessThan(1.5);
        for (const s of st.skaters) expect(Math.hypot(s.vx, s.vz)).toBe(0);
      }
    }
    expect(seen).toEqual(['pregame', 'faceoff', 'play']);
    expect(events.map((e) => e.type)).toEqual(['periodStart', 'faceoff']);
    const fo = events[1]!;
    expect(fo.type === 'faceoff' && fo.spot === 0 && (fo.winner === 0 || fo.winner === 1)).toBe(true);
    expect(st.clock).toBe(60);
    sim.step([null, null]);
    expect(st.clock).toBeCloseTo(60 - 1 / 60, 9);
    // the winner's centre gets the puck
    let guard = 0;
    while (st.puck.carrier < 0 && guard++ < 120) sim.step([null, null]);
    const carrier = st.skaters[st.puck.carrier]!;
    expect(carrier.role).toBe('C');
    expect(fo.type === 'faceoff' && carrier.team === fo.winner).toBe(true);
  });

  it('state.events holds only the events of the last step', () => {
    const sim = createSim(matchCfg());
    const st = sim.state;
    let withEvents = 0;
    let prev = st.events;
    for (let i = 0; i < 1200; i++) {
      sim.step([null, null]);
      expect(st.events).not.toBe(prev);
      prev = st.events;
      if (st.events.length > 0) {
        withEvents++;
        expect(st.events.length).toBeLessThan(8);
      }
    }
    expect(withEvents).toBeGreaterThan(5);
    expect(withEvents).toBeLessThan(600);
  });

  it('a goal: score, events, celebration for about 2.5 s, then a faceoff at centre', () => {
    const { sim, world, st } = puckLab();
    world.touch[0] = 0;
    setPuck(world, 20, 0, 0, 25, 0, 0);
    const ev = run(sim, 30);
    const goal = ev.find((e) => e.type === 'goal');
    expect(goal && goal.type === 'goal' && goal.team === 0 && goal.scorer === 0 && goal.assist === -1).toBe(true);
    expect(st.phase).toBe('goal');
    expect(st.score).toEqual([1, 0]);
    expect(st.shots).toEqual([1, 0]);
    expect(st.skaters[0]!.action).toBe('celebrate');
    const clock = st.clock;
    let ticks = 0;
    while (st.phase === 'goal' && ticks < 600) {
      sim.step([IDLE, null]);
      ticks++;
    }
    expect((ticks + 30) / 60).toBeGreaterThan(2.3);
    expect((ticks + 30) / 60).toBeLessThan(3.1);
    expect(st.phase).toBe('faceoff');
    expect(st.faceoffSpot).toBe(0);
    expect(st.clock).toBe(clock);
    expect(st.puck.x).toBe(0);
    expect(st.puck.z).toBe(0);
  });

  it('a full match with AI on both sides reaches the phase ended; ends are swapped every period', () => {
    const sim = createSim(matchCfg({ seed: 77 }));
    const st = sim.state;
    const events: SimEvent[] = [];
    const dirs: number[] = [];
    let playTicks = 0;
    let guard = 0;
    while (st.phase !== 'ended' && guard++ < 60 * 600) {
      sim.step([null, null]);
      for (const e of st.events) {
        events.push(e);
        if (e.type === 'periodStart') dirs.push(st.attackDir[0]);
      }
      if (st.phase === 'play') playTicks++;
      else if (st.phase === 'intermission') expect(st.clock).toBe(0);
    }
    const count0 = (t: SimEvent['type']): number => events.filter((e) => e.type === t).length;
    expect(st.phase).toBe('ended');
    expect(st.period).toBe(3);
    expect(st.clock).toBe(0);
    // the clock runs only in play: every tick that ends in play counts down, except the tick of a puck drop
    expect(Math.abs(playTicks - count0('faceoff') + 3 - 3 * 60 * 60)).toBeLessThanOrEqual(3);
    expect(dirs).toEqual([1, -1, 1]);
    expect(st.attackDir[1]).toBe(-st.attackDir[0]);
    const count = (t: SimEvent['type']): number => events.filter((e) => e.type === t).length;
    expect(count('periodStart')).toBe(3);
    expect(count('periodEnd')).toBe(3);
    expect(count('gameEnd')).toBe(1);
    expect(events[events.length - 1]!.type).toBe('gameEnd');
    expect(count('shot')).toBeGreaterThan(5);
    expect(count('pass')).toBeGreaterThan(5);
    expect(count('save') + count('goal')).toBeGreaterThan(3);
    expect(count('goal')).toBe(st.score[0] + st.score[1]);
    expect(st.shots[0] + st.shots[1]).toBeGreaterThanOrEqual(st.score[0] + st.score[1]);
    // after the end nothing happens any more
    const tick = st.tick;
    for (let i = 0; i < 120; i++) {
      sim.step([null, null]);
      expect(st.events).toHaveLength(0);
    }
    expect(st.phase).toBe('ended');
    expect(st.tick).toBe(tick + 120);
  });

  it('controlledId: the carrier, else the nearest to the puck, without flicker', () => {
    const sim = createSim(matchCfg({ human: [true, false], seed: 5 }));
    const st = sim.state;
    const next = randomInputs(3);
    let switches = 0;
    let quick = 0;
    let last = st.controlledId[0];
    let lastSwitch = -1000;
    for (let i = 0; i < 60 * 60; i++) {
      sim.step([next(), null]);
      const id = st.controlledId[0];
      expect(st.controlledId[1]).toBe(-1);
      expect(id).toBeGreaterThanOrEqual(0);
      expect(st.skaters[id]!.team).toBe(0);
      expect(st.skaters[id]!.role).not.toBe('G');
      expect(st.skaters.filter((s) => s.controlled).map((s) => s.id)).toEqual([id]);
      const c = st.puck.carrier;
      if (c >= 0 && st.skaters[c]!.team === 0) expect(id).toBe(c);
      if (id !== last) {
        switches++;
        if (st.tick - lastSwitch < 12 && !(c >= 0 && st.skaters[c]!.team === 0)) quick++;
        lastSwitch = st.tick;
        last = id;
      }
    }
    expect(switches).toBeGreaterThan(2);
    expect(switches).toBeLessThan(150);
    expect(quick).toBeLessThanOrEqual(2);
  });

  it('the human steers only the controlled skater', () => {
    const sim = createSim(config({ skatersPerTeam: 1, goalies: [false, false] }));
    const st = sim.state;
    while (st.phase !== 'play') sim.step([IDLE, null]);
    const s = st.skaters[0]!;
    const x0 = s.x;
    for (let i = 0; i < 60; i++) sim.step([inp(0, 1), null]);
    expect(s.z).toBeGreaterThan(1.5);
    expect(Math.abs(s.x - x0)).toBeLessThan(0.5);
    // null input = no input
    const sim2 = createSim(config({ skatersPerTeam: 1, goalies: [false, false] }));
    for (let i = 0; i < 400; i++) sim2.step([null, null]);
    expect(Math.hypot(sim2.state.skaters[0]!.vx, sim2.state.skaters[0]!.vz)).toBe(0);
  });
});

describe('fuzz', () => {
  const fuzz = (mode: 'training' | 'match', seed: number): void => {
    const sim = createSim(
      mode === 'match'
        ? matchCfg({ seed, human: [true, false], periods: 1, periodSeconds: 600 })
        : config({ seed, skatersPerTeam: 3, periodSeconds: 600 }),
    );
    const st = sim.state;
    const next = randomInputs(seed * 7 + 1, 30);
    const r = RINK.puckR;
    let restX = 0;
    let restZ = 0;
    let restTicks = 0;
    let maxRest = 0;
    let playTicks = 0;
    for (let i = 0; i < 5 * 60 * 60; i++) {
      sim.step([next(), null]);
      if (!finite(st)) throw new Error(`NaN at tick ${st.tick}`);
      const p = st.puck;
      if (!insideRink(p.x, p.z, 1e-6) || p.y < 0 || p.y > 30) throw new Error(`puck outside at tick ${st.tick}: ${p.x}, ${p.y}, ${p.z}`);
      for (const s of st.skaters) {
        if (!insideRink(s.x, s.z, 1e-6)) throw new Error(`skater ${s.id} outside at tick ${st.tick}: ${s.x}, ${s.z}`);
        if (s.role !== 'G' && insideGoalFrame(s.x, s.z)) throw new Error(`skater ${s.id} in the goal frame at tick ${st.tick}`);
        if (s.stamina < 0 || s.stamina > 1 || s.braking < 0 || s.braking > 1 || s.charge < 0 || s.charge > 1) throw new Error(`range at tick ${st.tick}`);
      }
      if (st.phase === 'play') {
        playTicks++;
        if (Math.hypot(p.x - restX, p.z - restZ) > 0.5) {
          restX = p.x;
          restZ = p.z;
          restTicks = 0;
        } else {
          restTicks++;
          if (restTicks > maxRest) maxRest = restTicks;
        }
      } else {
        restTicks = 0;
      }
    }
    void r;
    expect(maxRest / 60).toBeLessThan(20);
    expect(playTicks).toBeGreaterThan(5 * 60 * 60 * 0.6);
  };

  it('5 minutes of random input in training: no NaN, everything inside the rink, no stall', () => {
    fuzz('training', 11);
    fuzz('training', 12);
  });

  it('5 minutes of random input in a match: no NaN, everything inside the rink, no stall', () => {
    fuzz('match', 21);
    fuzz('match', 22);
  });
});

describe('cost', () => {
  it('a tick with 12 players costs well under 0.1 ms', () => {
    const sim = createSim(matchCfg({ periods: 1, periodSeconds: 1e6, seed: 3 }));
    for (let i = 0; i < 3000; i++) sim.step([null, null]); // warm-up
    const n = 30000;
    const t0 = performance.now();
    for (let i = 0; i < n; i++) sim.step([null, null]);
    const ms = (performance.now() - t0) / n;
    console.log(`sim cost: ${(ms * 1000).toFixed(1)} microseconds per tick with ${sim.state.skaters.length} players`);
    expect(sim.state.skaters).toHaveLength(12);
    expect(ms).toBeLessThan(0.1);
  });
});
