import { describe, expect, it } from 'vitest';
import { RINK } from '../../src/shared/rink';
import type { SimEvent } from '../../src/shared/types';
import { IDLE, insideRink, puckLab, run, setPuck, testRng } from './helpers';

const GX = RINK.goalLineX;
const HW = RINK.goalW / 2;

function hspeed(p: { vx: number; vz: number }): number {
  return Math.hypot(p.vx, p.vz);
}

describe('puck', () => {
  it('slides with about 1.2 m/s2 of deceleration', () => {
    const { sim, world, st } = puckLab();
    setPuck(world, -15, 0, 0, 10, 0, 0);
    run(sim, 60);
    const dec = 10 - hspeed(st.puck);
    expect(dec).toBeGreaterThan(1.15);
    expect(dec).toBeLessThan(1.45);
    expect(st.puck.y).toBe(0);
    // comes to rest and stays there
    run(sim, 60 * 12);
    expect(hspeed(st.puck)).toBe(0);
    const x = st.puck.x;
    run(sim, 30);
    expect(st.puck.x).toBe(x);
  });

  it('bounces off the boards with a restitution of about 0.55 and emits boards', () => {
    const { sim, world, st } = puckLab();
    setPuck(world, 0, 0, 10, 0, 0, 12);
    let before = 0;
    let after = 0;
    const events: SimEvent[] = [];
    for (let i = 0; i < 60 && after === 0; i++) {
      const v = st.puck.vz;
      sim.step([IDLE, null]);
      for (const e of st.events) events.push(e);
      if (st.puck.vz < 0) {
        before = v;
        after = -st.puck.vz;
      }
    }
    expect(after / before).toBeGreaterThan(0.5);
    expect(after / before).toBeLessThan(0.6);
    const hits = events.filter((e) => e.type === 'boards');
    expect(hits).toHaveLength(1);
    const e = hits[0]!;
    expect(e.type === 'boards' && e.speed > 11 && e.speed < 12.1 && e.z > 12.8).toBe(true);
    // oblique hit: the tangential part is damped only a little
    setPuck(world, 0, 0, 10, 10, 0, 10);
    run(sim, 30);
    expect(st.puck.vz).toBeLessThan(0);
    expect(st.puck.vx).toBeGreaterThan(8);
    expect(st.puck.vx).toBeLessThan(9.2);
  });

  it('flies under gravity and bounces low on the ice', () => {
    const { sim, world, st } = puckLab();
    setPuck(world, -10, 0, 0, 8, 6, 0);
    let top = 0;
    let landed = -1;
    let second = 0;
    for (let i = 0; i < 240; i++) {
      sim.step([IDLE, null]);
      if (landed < 0) {
        top = Math.max(top, st.puck.y);
        if (i > 5 && st.puck.y < 0.02) landed = i;
      } else {
        second = Math.max(second, st.puck.y);
      }
    }
    // v^2 / 2g = 1.83 m without drag
    expect(top).toBeGreaterThan(1.6);
    expect(top).toBeLessThan(1.9);
    expect(landed / 60).toBeGreaterThan(1.1);
    expect(landed / 60).toBeLessThan(1.3);
    expect(second).toBeGreaterThan(0.02);
    expect(second).toBeLessThan(top * 0.2);
    expect(st.puck.y).toBe(0);
  });

  it('never tunnels through the boards at 45 m/s', () => {
    const { sim, world, st } = puckLab();
    const r = testRng(5);
    let hits = 0;
    for (let k = 0; k < 400; k++) {
      const a = r() * Math.PI * 2;
      const x = (r() * 2 - 1) * 20;
      const z = (r() * 2 - 1) * 8;
      setPuck(world, x, r() < 0.3 ? 0.5 : 0, z, Math.cos(a) * 45, r() < 0.3 ? 4 : 0, Math.sin(a) * 45);
      for (let i = 0; i < 90; i++) {
        sim.step([IDLE, null]);
        if (st.phase !== 'play') break;
        const p = st.puck;
        expect(insideRink(p.x, p.z)).toBe(true);
        expect(Number.isFinite(p.x + p.y + p.z + p.vx + p.vy + p.vz)).toBe(true);
        expect(Math.hypot(p.vx, p.vy, p.vz)).toBeLessThan(45.5);
        for (const e of st.events) if (e.type === 'boards') hits++;
      }
      while (st.phase !== 'play') sim.step([IDLE, null]);
    }
    expect(hits).toBeGreaterThan(400);
  });

  it('never tunnels through posts, crossbar or net at 45 m/s', () => {
    const { sim, world, st } = puckLab();
    const r = testRng(11);
    let posts = 0;
    // straight at the posts and the crossbar from the front: always a bounce, never a goal
    for (let k = 0; k < 300; k++) {
      const side = k % 2 === 0 ? 1 : -1;
      const bar = k % 3 === 0;
      const off = (r() * 2 - 1) * 0.02;
      const x0 = GX - 3 - r() * 5;
      if (bar) setPuck(world, x0, RINK.goalH + off, (r() * 2 - 1) * 0.8, 45, 0, 0);
      else setPuck(world, x0, r() * 0.3, side * HW + off, 45, 0, 0);
      st.puck.vy = bar ? ((GX - x0) / 45) * 9.81 * 0.5 : 0; // keep the height at the bar
      let hit = false;
      let goal = false;
      for (let i = 0; i < 20; i++) {
        sim.step([IDLE, null]);
        for (const e of st.events) {
          if (e.type === 'post') hit = true;
          if (e.type === 'goal') goal = true;
        }
      }
      expect(hit).toBe(true);
      expect(goal).toBe(false);
      if (hit) posts++;
      while (st.phase !== 'play') sim.step([IDLE, null]);
    }
    expect(posts).toBe(300);
    // at the net from the side, from behind and from above: the puck never gets inside
    for (let k = 0; k < 300; k++) {
      const tx = GX + 0.1 + r() * 0.8;
      const tz = (r() * 2 - 1) * 0.8;
      const ty = r() * 1.0;
      let x: number;
      let y = ty;
      let z: number;
      const mode = k % 3;
      if (mode === 0) { x = Math.max(GX + 0.08, tx + (r() - 0.5)); z = (k % 2 ? 1 : -1) * (HW + 0.5 + r() * 3); }
      else if (mode === 1) { x = GX + RINK.goalD + 0.3 + r() * 1.5; z = tz + (r() - 0.5); }
      else { x = tx + 0.3; z = tz; y = RINK.goalH + 0.5 + r() * 2; }
      const dx = tx - x;
      const dy = ty - y;
      const dz = tz - z;
      const d = Math.hypot(dx, dy, dz);
      setPuck(world, x, y, z, (dx / d) * 45, (dy / d) * 45, (dz / d) * 45);
      for (let i = 0; i < 40; i++) {
        sim.step([IDLE, null]);
        const p = st.puck;
        const inside = p.x > GX && p.x < GX + RINK.goalD && Math.abs(p.z) < HW && p.y < RINK.goalH;
        expect(inside).toBe(false);
        expect(st.phase).toBe('play');
        expect(insideRink(p.x, p.z)).toBe(true);
      }
    }
    expect(st.score).toEqual([0, 0]);
  });

  it('a puck over the glass is put back in play', () => {
    const { sim, world, st } = puckLab();
    setPuck(world, 0, 1, 8, 0, 14, 20);
    let maxY = 0;
    for (let i = 0; i < 180; i++) {
      sim.step([IDLE, null]);
      maxY = Math.max(maxY, st.puck.y);
      expect(insideRink(st.puck.x, st.puck.z)).toBe(true);
    }
    expect(maxY).toBeGreaterThan(RINK.boardH + RINK.glassHSide);
    expect(st.phase).toBe('play');
    expect(st.puck.y).toBe(0);
    expect(Math.abs(st.puck.z)).toBeLessThan(RINK.halfW - 1);
  });
});
