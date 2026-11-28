import { describe, expect, it } from 'vitest';
import { createSim, datan2, dcos, dsin, Rng } from '../../src/sim';
import { config, randomInputs } from './helpers';

function hashes(mode: 'training' | 'match', seed: number, ticks: number): number[] {
  const sim = createSim(
    mode === 'match'
      ? config({ seed, mode, skatersPerTeam: 5, goalies: [true, true], human: [true, false], periodSeconds: 60, periods: 2 })
      : config({ seed, mode, skatersPerTeam: 3 }),
  );
  const next = randomInputs(99);
  const out: number[] = [];
  for (let i = 0; i < ticks; i++) {
    sim.step([next(), null]);
    out.push(sim.hash());
  }
  return out;
}

describe('determinism', () => {
  it('same seed and inputs give the identical hash sequence (training)', () => {
    const a = hashes('training', 42, 3600);
    const b = hashes('training', 42, 3600);
    expect(b).toEqual(a);
    expect(new Set(a).size).toBeGreaterThan(3000);
  });

  it('same seed and inputs give the identical hash sequence (match)', () => {
    const a = hashes('match', 7, 3600);
    const b = hashes('match', 7, 3600);
    expect(b).toEqual(a);
  });

  it('another seed gives another game', () => {
    const a = hashes('match', 7, 1200);
    const b = hashes('match', 8, 1200);
    expect(b[b.length - 1]).not.toBe(a[a.length - 1]);
  });

  it('hash() does not change the state', () => {
    const sim = createSim(config());
    for (let i = 0; i < 300; i++) sim.step([null, null]);
    const h1 = sim.hash();
    expect(sim.hash()).toBe(h1);
  });

  it('deterministic trigonometry is accurate', () => {
    let errS = 0;
    let errA = 0;
    for (let k = -4000; k <= 4000; k++) {
      const x = k * 0.0137;
      errS = Math.max(errS, Math.abs(dsin(x) - Math.sin(x)), Math.abs(dcos(x) - Math.cos(x)));
      errA = Math.max(errA, Math.abs(datan2(x, 3.3 - k * 0.001) - Math.atan2(x, 3.3 - k * 0.001)));
    }
    expect(errS).toBeLessThan(1e-6);
    expect(errA).toBeLessThan(2e-4);
    expect(datan2(0, 0)).toBe(0);
  });

  it('random streams are independent and repeatable', () => {
    const a = new Rng(5, 1);
    const b = new Rng(5, 1);
    const c = new Rng(5, 2);
    const va = [a.next(), a.next(), a.next()];
    expect([b.next(), b.next(), b.next()]).toEqual(va);
    expect([c.next(), c.next(), c.next()]).not.toEqual(va);
    for (const v of va) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
