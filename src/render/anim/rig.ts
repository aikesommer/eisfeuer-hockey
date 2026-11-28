/**
 * Skeleton of the procedural hockey player. Pure data, no three.js.
 *
 * Model space: +z = forward, +x = the player's LEFT, +y = up, metres for the reference figure
 * (1.85 m tall plus 7 cm of skate). The bones are flat (no hierarchy): the animator writes one
 * model-space matrix per bone. Paired bones: left = base index, right = base index + 1.
 */
export const B = {
  HIPS: 0,
  SPINE: 1,
  CHEST: 2,
  NECK: 3,
  HEAD: 4,
  CLAV: 5,
  UARM: 7,
  FARM: 9,
  HAND: 11,
  THIGH: 13,
  SHIN: 15,
  FOOT: 17,
  STICK: 19,
} as const;

export const NB = 20;

/** Segment lengths and joint offsets (m). */
export const D = {
  hipHalf: 0.105,
  hipDrop: 0.03,
  thigh: 0.45,
  shin: 0.44,
  ankle: 0.15,
  spine: 0.13,
  chest: 0.14,
  neck: 0.28,
  head: 0.08,
  shX: 0.215,
  shY: 0.18,
  clavX: 0.06,
  clavY: 0.2,
  uarm: 0.3,
  farm: 0.27,
  /** wrist to the centre of the closed glove */
  grip: 0.085,
  /** total height of the reference figure on skates, helmet included */
  refHeight: 1.925,
  /** skater stick: butt to heel, top hand below the butt, blade length, lie (rad) */
  stickLen: 1.55,
  stickGrip: 0.07,
  bladeLen: 0.27,
  lie: (48 * Math.PI) / 180,
  /** goalie stick */
  gStickLen: 1.37,
  gStickGrip: 0.67,
  gBladeLen: 0.39,
  gLie: (56 * Math.PI) / 180,
  /** shaft axis above the ice at the heel when the blade lies flat */
  heelH: 0.016,
} as const;

/** Rest (bind) position of every bone, xyz. */
export const REST: readonly number[] = [
  0, 1.07, 0, // hips
  0, 1.2, 0, // spine
  0, 1.34, 0, // chest
  0, 1.62, 0, // neck
  0, 1.7, 0.01, // head
  0.06, 1.54, 0, -0.06, 1.54, 0, // clavicles
  0.215, 1.52, 0, -0.215, 1.52, 0, // upper arms
  0.215, 1.22, 0, -0.215, 1.22, 0, // forearms
  0.215, 0.95, 0, -0.215, 0.95, 0, // hands
  0.105, 1.04, 0, -0.105, 1.04, 0, // thighs
  0.105, 0.59, 0, -0.105, 0.59, 0, // shins
  0.105, 0.15, 0, -0.105, 0.15, 0, // feet
  0.6, 1.7, 0.3, // stick (origin = butt end, shaft along -y)
];
