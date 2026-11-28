import { describe, expect, it } from 'vitest';
import { FACEOFF_SPOTS, RINK } from '../../src/shared/rink';
import { SAMPLE_TEAMS } from '../../src/data/teams';

describe('rink contract', () => {
  it('has consistent dimensions', () => {
    expect(RINK.halfL * 2).toBeCloseTo(RINK.length, 6);
    expect(RINK.halfW * 2).toBeCloseTo(RINK.width, 6);
    expect(RINK.goalLineX).toBeLessThan(RINK.halfL);
    expect(RINK.blueLineX).toBeLessThan(RINK.goalLineX);
  });
  it('has nine faceoff spots inside the rink', () => {
    expect(FACEOFF_SPOTS).toHaveLength(9);
    for (const s of FACEOFF_SPOTS) {
      expect(Math.abs(s.x)).toBeLessThan(RINK.halfL);
      expect(Math.abs(s.z)).toBeLessThan(RINK.halfW);
    }
  });
});

describe('sample teams', () => {
  it('have a full line and a goalie each', () => {
    for (const t of SAMPLE_TEAMS) {
      expect(t.short).toMatch(/^[A-Z]{3}$/);
      expect(t.roster.map((p) => p.role).sort()).toEqual(['C', 'G', 'LD', 'LW', 'RD', 'RW']);
    }
  });
});
