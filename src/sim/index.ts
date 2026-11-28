/*
 * Eisfeuer Hockey simulation (v0): deterministic, 60 Hz, no rendering and no browser API.
 * Public entry: createSim(config) -> Sim (contract in src/shared/types.ts).
 */
export { createSim, createSimWithWorld } from './match';
export { TUNING } from './tuning';
export type { Tuning } from './tuning';
export type { World, SkX } from './world';
export { dsin, dcos, datan2, wrapAngle, Rng, Hasher } from './math';
