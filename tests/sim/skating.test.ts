import { describe, expect, it } from 'vitest';
import { createSimWithWorld } from '../../src/sim';
import type { SimEvent } from '../../src/shared/types';
import { config, IDLE, inp, insideGoalFrame, insideRink, speedOf, toPlay } from './helpers';

/** one skater without the puck at (-22, 5), standing still, in play */
function lab() {
  const { sim, world } = createSimWithWorld(config({ skatersPerTeam: 1, goalies: [false, false] }));
  toPlay(sim);
  const st = sim.state;
  const s = st.skaters[0]!;
  s.hasPuck = false;
  st.puck.carrier = -1;
  st.puck.x = 0;
  st.puck.z = -11;
  world.ext[0]!.pickupCd = 1e9;
  s.x = -22;
  s.z = 5;
  s.vx = 0;
  s.vz = 0;
  s.facing = 0;
  world.ext[0]!.mh = 0;
  return { sim, world, st, s };
}

describe('skating', () => {
  it('reaches about 8.2 m/s in 2.0 to 2.6 s', () => {
    const { sim, s } = lab();
    let t95 = -1;
    let t99 = -1;
    for (let i = 1; i <= 360; i++) {
      sim.step([inp(1, 0), null]);
      const v = speedOf(s);
      if (t95 < 0 && v >= 0.95 * 8.2) t95 = i / 60;
      if (t99 < 0 && v >= 0.99 * 8.2) t99 = i / 60;
    }
    const top = speedOf(s);
    expect(top).toBeGreaterThan(8.0);
    expect(top).toBeLessThan(8.4);
    expect(t99).toBeGreaterThanOrEqual(2.0);
    expect(t99).toBeLessThanOrEqual(2.6);
    expect(t95).toBeGreaterThan(1.6);
  });

  it('sprints at about 9.4 m/s; stamina drains and recovers', () => {
    const { sim, s } = lab();
    for (let i = 0; i < 300; i++) sim.step([inp(1, 0, true), null]);
    expect(s.sprinting).toBe(true);
    expect(speedOf(s)).toBeGreaterThan(9.2);
    expect(speedOf(s)).toBeLessThan(9.6);
    expect(s.stamina).toBeLessThan(0.75);
    const low = s.stamina;
    for (let i = 0; i < 300; i++) sim.step([IDLE, null]);
    expect(s.stamina).toBeGreaterThan(low + 0.15);
    // empty tank: no sprint any more
    s.stamina = 0.01;
    for (let i = 0; i < 60; i++) sim.step([inp(-1, 0, true), null]);
    expect(s.sprinting).toBe(false);
  });

  it('hockey stop from top speed within 3 to 4.5 m and with a stop event', () => {
    const { sim, st, s } = lab();
    for (let i = 0; i < 240; i++) sim.step([inp(1, 0), null]);
    expect(speedOf(s)).toBeGreaterThan(8.0);
    const x0 = s.x;
    const events: SimEvent[] = [];
    let maxBraking = 0;
    let ticks = 0;
    while (speedOf(s) > 1.0 && ticks < 200) {
      sim.step([inp(-1, 0), null]);
      ticks++;
      maxBraking = Math.max(maxBraking, s.braking);
      for (const e of st.events) if (e.type === 'stop') events.push(e);
    }
    const dist = s.x - x0;
    expect(dist).toBeGreaterThanOrEqual(3);
    expect(dist).toBeLessThanOrEqual(4.5);
    expect(ticks / 60).toBeLessThan(1.2);
    expect(maxBraking).toBeGreaterThan(0.9);
    expect(maxBraking).toBeLessThanOrEqual(1);
    expect(events).toHaveLength(1);
    const e = events[0]!;
    expect(e.type === 'stop' && e.skater === 0 && e.intensity > 0.5).toBe(true);
  });

  it('drifts gently to a halt without input', () => {
    const { sim, s } = lab();
    for (let i = 0; i < 240; i++) sim.step([inp(1, 0), null]);
    const x0 = s.x;
    let ticks = 0;
    while (speedOf(s) > 0.01 && ticks < 2000) {
      sim.step([IDLE, null]);
      ticks++;
    }
    expect(ticks / 60).toBeGreaterThan(2.5);
    expect(ticks / 60).toBeLessThan(7);
    expect(s.x - x0).toBeGreaterThan(8);
    expect(s.braking).toBe(0);
  });

  it('turns in a wider arc the faster it goes', () => {
    const radius = (run: number): number => {
      const { sim, s } = lab();
      s.x = -5;
      s.z = 0;
      for (let i = 0; i < run; i++) sim.step([inp(1, 0), null]);
      const z0 = s.z;
      let maxZ = 0;
      // steer 90 degrees to the side and measure how far the arc drifts on
      const x0 = s.x;
      let drift = 0;
      for (let i = 0; i < 120; i++) {
        sim.step([inp(0, 1), null]);
        drift = Math.max(drift, s.x - x0);
        maxZ = Math.max(maxZ, s.z - z0);
      }
      expect(maxZ).toBeGreaterThan(2);
      return drift;
    };
    const slow = radius(40);
    const fast = radius(200);
    expect(fast).toBeGreaterThan(slow * 1.5);
    expect(fast).toBeGreaterThan(3);
  });

  it('facing follows the direction of travel and the carrier is slower', () => {
    const { sim, world, st, s } = lab();
    for (let i = 0; i < 120; i++) sim.step([inp(0, 1), null]);
    expect(Math.abs(s.facing - Math.PI / 2)).toBeLessThan(0.05);
    expect(s.backward).toBe(false);
    // give him the puck and skate down the ice
    s.x = -20;
    s.z = 0;
    s.vx = 0;
    s.vz = 0;
    world.ext[0]!.pickupCd = 0;
    st.puck.x = s.x;
    st.puck.z = s.z + 0.8;
    st.puck.vx = 0;
    st.puck.vz = 0;
    for (let i = 0; i < 240; i++) sim.step([inp(1, 0), null]);
    expect(s.hasPuck).toBe(true);
    expect(speedOf(s)).toBeLessThan(8.2 * 0.96);
    expect(speedOf(s)).toBeGreaterThan(7.4);
  });

  it('cannot leave the rink or enter the goal frames', () => {
    const { sim, s } = lab();
    const dirs: Array<[number, number]> = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
    for (const [dx, dz] of dirs) {
      for (let i = 0; i < 480; i++) {
        sim.step([inp(dx, dz, true), null]);
        expect(insideRink(s.x, s.z)).toBe(true);
      }
    }
    // straight into the goal mouth, then into the frame from behind
    s.x = 20;
    s.z = 0;
    for (let i = 0; i < 240; i++) {
      sim.step([inp(1, 0, true), null]);
      expect(insideGoalFrame(s.x, s.z)).toBe(false);
    }
    expect(s.x).toBeLessThan(27.13);
    s.x = 29.6;
    s.z = 0.3;
    s.vx = 0;
    for (let i = 0; i < 120; i++) {
      sim.step([inp(-1, 0, true), null]);
      expect(insideGoalFrame(s.x, s.z)).toBe(false);
    }
  });

  it('overlapping skaters are pushed apart', () => {
    const { sim } = createSimWithWorld(config({ skatersPerTeam: 3, goalies: [false, false] }));
    toPlay(sim);
    const st = sim.state;
    const a = st.skaters[1]!;
    const b = st.skaters[2]!;
    a.x = -10; a.z = 0; a.vx = 0; a.vz = 0;
    b.x = -10.1; b.z = 0.05; b.vx = 0; b.vz = 0;
    for (let i = 0; i < 30; i++) sim.step([IDLE, null]);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.7);
  });
});
