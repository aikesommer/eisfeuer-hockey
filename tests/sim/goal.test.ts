import { describe, expect, it } from 'vitest';
import { RINK } from '../../src/shared/rink';
import type { SimEvent } from '../../src/shared/types';
import { createSimWithWorld } from '../../src/sim';
import { config, IDLE, inp, puckLab, run, setPuck, toPlay } from './helpers';

const GX = RINK.goalLineX;
const HW = RINK.goalW / 2;

function fire(x: number, y: number, z: number, vx: number, vy: number, vz: number, ticks = 90): { events: SimEvent[]; score: [number, number]; phase: string } {
  const { sim, world, st } = puckLab();
  setPuck(world, x, y, z, vx, vy, vz);
  const events = run(sim, ticks);
  return { events, score: [st.score[0], st.score[1]], phase: st.phase };
}

const has = (ev: SimEvent[], type: SimEvent['type']): boolean => ev.some((e) => e.type === type);

describe('goal detection', () => {
  it('counts a puck that crosses the line from the front between the posts', () => {
    const r = fire(18, 0, 0.2, 25, 0, 0);
    expect(r.score).toEqual([1, 0]);
    const goal = r.events.find((e) => e.type === 'goal');
    expect(goal && goal.type === 'goal' && goal.team).toBe(0);
    expect(r.events.some((e) => e.type === 'whistle' && e.reason === 'goal')).toBe(true);
  });

  it('counts at the other end for the other team, and high shots under the bar', () => {
    const a = fire(-18, 0, -0.3, -25, 0, 0);
    expect(a.score).toEqual([0, 1]);
    // rises to about 0.9 m at the line
    const b = fire(18, 0, 0.5, 30, 4.6, 0);
    expect(b.score).toEqual([1, 0]);
  });

  it('counts only when the whole puck is over the line', () => {
    const { sim, world, st } = puckLab();
    // slow puck that stops on the line
    setPuck(world, GX - 0.2, 0, 0, 0.72, 0, 0);
    run(sim, 240);
    expect(Math.abs(st.puck.x - GX)).toBeLessThan(RINK.puckR);
    expect(st.score).toEqual([0, 0]);
    setPuck(world, GX - 0.2, 0, 0, 1.2, 0, 0);
    run(sim, 240);
    expect(st.score).toEqual([1, 0]);
  });

  it('does not count from behind', () => {
    const r = fire(GX + 2.5, 0, 0.1, -30, 0, 0);
    expect(r.score).toEqual([0, 0]);
    expect(has(r.events, 'goal')).toBe(false);
  });

  it('does not count through the side of the net', () => {
    for (const z of [3, -3]) {
      const r = fire(GX + 0.5, 0, z, 0, 0, z > 0 ? -30 : 30);
      expect(r.score).toEqual([0, 0]);
      expect(has(r.events, 'goal')).toBe(false);
    }
    // diagonal from the corner
    const d = fire(GX + 2.2, 0, 3, -20, 0, -28);
    expect(d.score).toEqual([0, 0]);
  });

  it('does not count over the crossbar or wide of the post', () => {
    const over = fire(18, 0, 0, 30, 6.5, 0);
    expect(over.score).toEqual([0, 0]);
    const wide = fire(18, 0, HW + 0.4, 30, 0, 0);
    expect(wide.score).toEqual([0, 0]);
    expect(has(wide.events, 'boards')).toBe(true);
  });

  it('a post hit emits post with the impact speed and is no goal', () => {
    const r = fire(18, 0, HW, 25, 0, 0, 30);
    const post = r.events.find((e) => e.type === 'post');
    expect(post).toBeDefined();
    expect(post && post.type === 'post' && post.speed > 15 && post.speed < 25.1 && Math.abs(post.x - GX) < 0.1).toBe(true);
    expect(r.score).toEqual([0, 0]);
    // off the inside of the post and in
    const inOff = fire(18, 0, HW - 0.055, 25, 0, 0, 60);
    expect(has(inOff.events, 'post')).toBe(true);
    expect(inOff.score).toEqual([1, 0]);
  });

  it('the net keeps the puck after a goal', () => {
    const { sim, world, st } = puckLab();
    setPuck(world, 18, 0, 0.3, 40, 2, 1.5);
    run(sim, 120);
    expect(st.score).toEqual([1, 0]);
    expect(st.phase).toBe('goal');
    const p = st.puck;
    expect(p.x).toBeGreaterThan(GX);
    expect(p.x).toBeLessThan(GX + RINK.goalD);
    expect(Math.abs(p.z)).toBeLessThan(HW);
  });

  it('a puck carried over the line from the front counts, one poked in from behind does not', () => {
    const carry = (x: number, z: number, mx: number): { score: number[]; events: SimEvent[] } => {
      const { sim, world } = createSimWithWorld(config({ skatersPerTeam: 1, goalies: [false, false], periodSeconds: 1e6 }));
      toPlay(sim);
      const st = sim.state;
      let guard = 0;
      while (st.puck.carrier < 0 && guard++ < 120) sim.step([IDLE, null]);
      const s = st.skaters[0]!;
      s.x = x;
      s.z = z;
      s.facing = mx > 0 ? 0 : -Math.PI;
      s.aim = s.facing;
      world.ext[0]!.mh = s.facing;
      sim.step([IDLE, null]);
      const events = run(sim, 180, inp(mx, 0));
      return { score: [st.score[0], st.score[1]], events };
    };
    const front = carry(GX - 6, 0, 1);
    expect(front.score).toEqual([1, 0]);
    const goal = front.events.find((e) => e.type === 'goal');
    expect(goal && goal.type === 'goal' && goal.scorer === 0).toBe(true);
    const behind = carry(GX + 2.6, 0, -1);
    expect(behind.score).toEqual([0, 0]);
    expect(has(behind.events, 'goal')).toBe(false);
  });
});
