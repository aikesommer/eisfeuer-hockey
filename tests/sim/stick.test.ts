import { describe, expect, it } from 'vitest';
import { RINK } from '../../src/shared/rink';
import type { MatchState, Sim, SimEvent } from '../../src/shared/types';
import { createSimWithWorld, TUNING } from '../../src/sim';
import type { World } from '../../src/sim';
import { config, IDLE, inp, toPlay } from './helpers';

const GX = RINK.goalLineX;

/** training rink in play with the human on the puck after the opening faceoff */
function start(over: Parameters<typeof config>[0] = {}): { sim: Sim; world: World; st: MatchState } {
  const { sim, world } = createSimWithWorld(config({ periodSeconds: 1e6, ...over }));
  toPlay(sim);
  let guard = 0;
  while (sim.state.puck.carrier < 0 && guard++ < 120) sim.step([IDLE, null]);
  return { sim, world, st: sim.state };
}

/** put skater 0 with the puck at `dist` metres in front of the +x goal, facing it, and let the goalie settle */
function place(world: World, sim: Sim, dist: number, z: number): void {
  const s = sim.state.skaters[0]!;
  s.x = GX - dist;
  s.z = z;
  s.vx = 0;
  s.vz = 0;
  s.facing = Math.atan2(-z, dist);
  s.aim = s.facing;
  world.ext[0]!.mh = s.facing;
  for (let i = 0; i < 90; i++) sim.step([IDLE, null]);
}

type Outcome = { kind: string; speed: number; power: number; result: 'goal' | 'save' | 'none' };

function shootOnce(seed: number, dist: number, z: number, holdTicks: number): Outcome {
  const { sim, world, st } = start({ seed, skatersPerTeam: 1 });
  place(world, sim, dist, z);
  for (let i = 0; i < holdTicks; i++) sim.step([inp(0, 0, false, true), null]);
  const out: Outcome = { kind: '', speed: 0, power: 0, result: 'none' };
  for (let i = 0; i < 150 && out.result === 'none'; i++) {
    sim.step([IDLE, null]);
    for (const e of st.events) {
      if (e.type === 'shot') {
        out.kind = e.kind;
        out.power = e.power;
        out.speed = Math.hypot(st.puck.vx, st.puck.vy, st.puck.vz);
      } else if (e.type === 'goal') out.result = 'goal';
      else if (e.type === 'save') out.result = 'save';
    }
  }
  return out;
}

describe('possession', () => {
  it('the centre picks the puck up after the faceoff and carries it on the blade', () => {
    const { sim, st } = start();
    const s = st.skaters[0]!;
    expect(st.puck.carrier).toBe(0);
    expect(s.hasPuck).toBe(true);
    expect(st.puck.lastTouch).toBe(0);
    for (let i = 0; i < 120; i++) {
      sim.step([inp(1, 0.3), null]);
      const d = Math.hypot(st.puck.x - s.x, st.puck.z - s.z);
      expect(d).toBeGreaterThan(0.7);
      expect(d).toBeLessThan(1.4);
      expect(st.puck.y).toBe(0);
    }
    // the puck is in front of the body
    const fx = Math.cos(s.aim);
    const fz = Math.sin(s.aim);
    expect((st.puck.x - s.x) * fx + (st.puck.z - s.z) * fz).toBeGreaterThan(0.7);
  });

  it('a slow free puck in reach is received, a fast one is not', () => {
    const { sim, world, st } = start({ skatersPerTeam: 1 });
    const s = st.skaters[0]!;
    const free = (vz: number): SimEvent[] => {
      s.hasPuck = false;
      st.puck.carrier = -1;
      world.ext[0]!.pickupCd = 0;
      s.x = 0; s.z = 0; s.vx = 0; s.vz = 0; s.facing = 0; s.aim = 0;
      st.puck.x = 1.0; st.puck.z = -4; st.puck.y = 0; st.puck.vx = 0; st.puck.vy = 0; st.puck.vz = vz;
      const ev: SimEvent[] = [];
      for (let i = 0; i < 40; i++) {
        sim.step([IDLE, null]);
        for (const e of st.events) ev.push(e);
      }
      return ev;
    };
    const slow = free(8);
    expect(slow.some((e) => e.type === 'receive' && e.skater === 0)).toBe(true);
    expect(s.hasPuck).toBe(true);
    const fast = free(30);
    expect(fast.some((e) => e.type === 'receive')).toBe(false);
    expect(s.hasPuck).toBe(false);
  });
});

describe('shooting', () => {
  it('a tap is a wrist shot with 22 to 30 m/s', () => {
    for (const hold of [1, 4, 8, 14]) {
      const o = shootOnce(3, 12, 1, hold);
      expect(o.kind).toBe('wrist');
      expect(o.speed).toBeGreaterThanOrEqual(22);
      expect(o.speed).toBeLessThanOrEqual(30.01);
    }
  });

  it('holding SCHUSS winds up and releases a slap shot with 30 to 42 m/s', () => {
    const { sim, world, st } = start({ skatersPerTeam: 1 });
    place(world, sim, 12, 0);
    const s = st.skaters[0]!;
    let last = 0;
    for (let i = 0; i < 60; i++) {
      sim.step([inp(0, 0, false, true), null]);
      expect(s.action).toBe('windup');
      expect(s.charge).toBeGreaterThanOrEqual(last);
      last = s.charge;
    }
    expect(last).toBe(1);
    sim.step([IDLE, null]);
    const shot = st.events.find((e) => e.type === 'shot');
    expect(shot && shot.type === 'shot' && shot.kind === 'slap' && shot.power === 1 && shot.skater === 0).toBe(true);
    const speed = Math.hypot(st.puck.vx, st.puck.vy, st.puck.vz);
    expect(speed).toBeGreaterThan(41);
    expect(speed).toBeLessThanOrEqual(42.01);
    expect(s.action).toBe('shoot');
    expect(s.hasPuck).toBe(false);
    for (let i = 0; i < 30; i++) sim.step([IDLE, null]);
    expect(s.action).toBe('none');
    for (const hold of [16, 24, 36]) {
      const o = shootOnce(4, 12, -1, hold);
      expect(o.kind).toBe('slap');
      expect(o.speed).toBeGreaterThanOrEqual(30);
      expect(o.speed).toBeLessThanOrEqual(42.01);
    }
  });

  it('the aim assist bends a shot towards the goal; a strongly deflected stick shoots where it points', () => {
    const run = (mx: number, mz: number): number => {
      const { sim, world, st } = start({ skatersPerTeam: 1, goalies: [false, false] });
      place(world, sim, 10, 4);
      for (let i = 0; i < 5; i++) sim.step([inp(mx, mz, false, true), null]);
      sim.step([inp(mx, mz), null]);
      expect(st.events.some((e) => e.type === 'shot')).toBe(true);
      // z where the shot crosses the goal line
      const p = st.puck;
      return p.z + (p.vz * (GX - p.x)) / p.vx;
    };
    // straight down the ice (misses the net by 4 m without the assist)
    expect(Math.abs(run(1, 0))).toBeLessThan(RINK.goalW / 2);
    // pointing across the ice: no assist
    const { sim, world, st } = start({ skatersPerTeam: 1, goalies: [false, false] });
    place(world, sim, 10, 4);
    for (let i = 0; i < 5; i++) sim.step([inp(0, -1, false, true), null]);
    sim.step([inp(0, -1), null]);
    expect(st.puck.vz).toBeLessThan(-20);
    expect(Math.abs(st.puck.vx)).toBeLessThan(5);
  });

  it('scripted training attack: skate at the goal and shoot gives a shot, then a save or a goal', () => {
    const { sim } = createSimWithWorld(config({ seed: 21 }));
    const st = sim.state;
    const log: string[] = [];
    let shotTick = -1;
    let resultTick = -1;
    for (let i = 0; i < 60 * 20 && resultTick < 0; i++) {
      const me = st.controlledId[0] >= 0 ? st.skaters[st.controlledId[0]]! : null;
      let f = IDLE;
      if (me && st.phase === 'play') {
        if (me.hasPuck) f = inp(1, me.z > 0.5 ? -0.3 : me.z < -0.5 ? 0.3 : 0, false, me.x > 14 && me.x < 20);
        else f = inp(Math.sign(st.puck.x - me.x), Math.sign(st.puck.z - me.z));
      }
      sim.step([f, null]);
      for (const e of st.events) {
        log.push(e.type);
        if (e.type === 'shot' && shotTick < 0) shotTick = st.tick;
        if ((e.type === 'save' || e.type === 'goal') && shotTick >= 0) resultTick = st.tick;
      }
    }
    expect(log).toContain('faceoff');
    expect(log).toContain('receive');
    expect(shotTick).toBeGreaterThan(0);
    expect(resultTick).toBeGreaterThan(shotTick);
    expect(resultTick - shotTick).toBeLessThan(120);
    expect(st.shots[0]).toBe(1);
  });
});

describe('passing', () => {
  it('passes to the team-mate in the cone of the stick, leads him and switches control', () => {
    const { sim, world, st } = start({ skatersPerTeam: 3, goalies: [false, false] });
    const me = st.skaters[0]!;
    const mate = st.skaters[2]!;
    const other = st.skaters[1]!;
    me.x = 0; me.z = 0; me.vx = 0; me.vz = 0; me.facing = 0; me.aim = 0;
    mate.x = 6; mate.z = 8; mate.vx = 0; mate.vz = 0;
    other.x = 6; other.z = -8; other.vx = 0; other.vz = 0;
    sim.step([IDLE, null]);
    expect(st.controlledId[0]).toBe(0);
    // stick towards the mate at +z
    const dir = inp(0.6, 0.8, false, false, true);
    sim.step([dir, null]);
    const pass = st.events.find((e) => e.type === 'pass');
    expect(pass && pass.type === 'pass' && pass.from === 0 && pass.to === 2).toBe(true);
    const speed = Math.hypot(st.puck.vx, st.puck.vz);
    expect(speed).toBeGreaterThanOrEqual(13.9);
    expect(speed).toBeLessThanOrEqual(20);
    expect(st.puck.vy).toBe(0);
    expect(st.puck.carrier).toBe(-1);
    expect(me.action).toBe('pass');
    let received = false;
    let switched = false;
    for (let i = 0; i < 120 && !received; i++) {
      sim.step([inp(0, 0, false, false, true), null]); // still holding PASS: no second pass
      if (st.controlledId[0] === 2) switched = true;
      for (const e of st.events) {
        expect(e.type).not.toBe('pass');
        if (e.type === 'receive' && e.skater === 2) received = true;
      }
    }
    expect(switched).toBe(true);
    expect(received).toBe(true);
    expect(mate.hasPuck).toBe(true);
    expect(mate.controlled).toBe(true);
    expect(me.controlled).toBe(false);
    void world;
  });

  it('pass speed grows with the distance within 14 to 20 m/s', () => {
    const speedAt = (d: number): number => {
      const { sim, st } = start({ skatersPerTeam: 2, goalies: [false, false] });
      const me = st.skaters[0]!;
      const mate = st.skaters[1]!;
      me.x = -10; me.z = 0; me.vx = 0; me.vz = 0; me.facing = 0; me.aim = 0;
      mate.x = -10 + d; mate.z = 0.5; mate.vx = 0; mate.vz = 0;
      sim.step([IDLE, null]);
      sim.step([inp(0, 0, false, false, true), null]);
      expect(st.events.some((e) => e.type === 'pass')).toBe(true);
      return Math.hypot(st.puck.vx, st.puck.vz);
    };
    const near = speedAt(5);
    const far = speedAt(22);
    // measured one tick after the release, so a little ice friction is already off
    expect(near).toBeGreaterThanOrEqual(13.9);
    expect(far).toBeLessThanOrEqual(20);
    expect(far).toBeGreaterThan(near);
  });
});

describe('goalie', () => {
  it('stays on the arc between puck and goal, 1.0 to 1.4 m out', () => {
    const { sim, world, st } = start({ skatersPerTeam: 1 });
    const g = st.skaters[1]!;
    expect(g.role).toBe('G');
    for (const [d, z] of [[9, 0], [12, 5], [8, -6], [20, 3]] as const) {
      place(world, sim, d, z);
      const out = Math.hypot(g.x - GX, g.z);
      expect(out).toBeGreaterThan(0.95);
      expect(out).toBeLessThan(1.45);
      // on the line from the goal centre to the puck
      const p = st.puck;
      const cross = (g.x - GX) * p.z - g.z * (p.x - GX);
      expect(Math.abs(cross) / Math.hypot(p.x - GX, p.z)).toBeLessThan(0.15);
      expect(g.x).toBeLessThan(GX);
    }
  });

  it('saves 80 to 90 percent of unscreened wrist shots from 9 m; slap shots from the slot score clearly more often', () => {
    const N = 200;
    let wristSaved = 0;
    let wristGoals = 0;
    let slapGoals = 0;
    for (let k = 0; k < N; k++) {
      const w = shootOnce(5000 + k, 9, 0, 6);
      if (w.result === 'save') wristSaved++;
      if (w.result === 'goal') wristGoals++;
      const s = shootOnce(5000 + k, 9, 0, 40);
      if (s.result === 'goal') slapGoals++;
    }
    const saved = wristSaved / N;
    expect(saved).toBeGreaterThanOrEqual(0.8);
    expect(saved).toBeLessThanOrEqual(0.9);
    expect(wristGoals / N).toBeGreaterThan(0.05);
    expect(slapGoals / N).toBeGreaterThan((wristGoals / N) * 2);
    expect(slapGoals / N).toBeLessThan(0.75);
  });

  it('a save sets stance, saving and the reach point and emits save; slow pucks are covered and lead to a faceoff', () => {
    // take the first seed whose shot is saved (the run is deterministic)
    let seed = 9;
    while (seed < 40 && shootOnce(seed, 9, 0, 6).result !== 'save') seed++;
    expect(seed).toBeLessThan(40);
    const { sim, world, st } = start({ skatersPerTeam: 1, seed });
    place(world, sim, 9, 0);
    const g = st.skaters[1]!;
    for (let i = 0; i < 6; i++) sim.step([inp(0, 0, false, true), null]);
    let sawSaving = false;
    let save: SimEvent | undefined;
    for (let i = 0; i < 60 && !save; i++) {
      sim.step([IDLE, null]);
      if (g.saving) {
        sawSaving = true;
        expect(Math.hypot(g.reachX - g.x, g.reachZ - g.z)).toBeLessThan(1.3);
        expect(g.reachY).toBeGreaterThanOrEqual(0);
        expect(g.reachY).toBeLessThanOrEqual(1.5);
      }
      save = st.events.find((e) => e.type === 'save' || e.type === 'goal');
    }
    expect(save && save.type).toBe('save');
    expect(sawSaving).toBe(true);
    expect(['butterfly', 'stand', 'cover']).toContain(g.stance);
    if (save && save.type === 'save') {
      expect(save.goalie).toBe(1);
      expect(save.speed).toBeGreaterThan(15);
    }
    // a slow puck sliding to the goalie is covered: whistle, then a faceoff in that end
    const { sim: sim2, world: w2, st: st2 } = start({ skatersPerTeam: 1 });
    place(w2, sim2, 9, 0);
    const s = st2.skaters[0]!;
    s.hasPuck = false;
    w2.ext[0]!.pickupCd = 1e9;
    st2.puck.carrier = -1;
    st2.puck.x = GX - 5; st2.puck.z = 1.2; st2.puck.y = 0; st2.puck.vx = 4.5; st2.puck.vy = 0; st2.puck.vz = 0;
    const ev: SimEvent[] = [];
    for (let i = 0; i < 400 && st2.phase !== 'faceoff'; i++) {
      sim2.step([IDLE, null]);
      for (const e of st2.events) ev.push(e);
    }
    expect(ev.some((e) => e.type === 'save' && e.covered)).toBe(true);
    expect(ev.some((e) => e.type === 'whistle' && e.reason === 'cover')).toBe(true);
    expect(st2.phase).toBe('faceoff');
    expect(st2.faceoffSpot).toBe(8);
    expect(st2.score).toEqual([0, 0]);
    void TUNING;
  });
});
