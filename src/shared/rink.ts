/**
 * Rink geometry in metres (NHL-size sheet). FROZEN CONTRACT: only the lead changes this file.
 *
 * Origin = centre ice. +x = right on the broadcast picture, +z = towards the broadcast camera side, +y = up.
 * Angles: direction vector = (cos a, sin a) in (x, z); 0 = +x, PI/2 = +z.
 */
export const RINK = {
  length: 60.96,
  width: 25.91,
  halfL: 30.48,
  halfW: 12.955,
  /** radius of the rounded corners */
  cornerR: 8.53,
  /** |x| of the goal lines */
  goalLineX: 27.13,
  /** |x| of the centre of the blue lines */
  blueLineX: 7.62,
  /** width of the blue lines and the red centre line */
  lineW: 0.3,
  goalLineW: 0.05,
  boardH: 1.07,
  glassHSide: 1.6,
  glassHEnd: 2.4,
  /** goal: opening width, height, depth at the base; the goal mouth is centred on z = 0 at |x| = goalLineX */
  goalW: 1.83,
  goalH: 1.22,
  goalD: 1.02,
  postR: 0.03,
  creaseR: 1.83,
  /** faceoff circle radius */
  circleR: 4.57,
  /** end-zone faceoff spots: |x|, |z| */
  endSpotX: 21.03,
  endSpotZ: 6.71,
  /** neutral-zone faceoff spots: |x|, |z| */
  neutralSpotX: 6.1,
  neutralSpotZ: 6.71,
  /** real puck size; the renderer may draw the puck larger for readability */
  puckR: 0.0381,
  puckH: 0.0254,
} as const;

export interface FaceoffSpot {
  x: number;
  z: number;
  zone: 'centre' | 'neutral' | 'end';
}

/** Index 0 = centre; 1-4 = neutral zone; 5-8 = end zones. Order within a group: (-x,-z), (-x,+z), (+x,-z), (+x,+z). */
export const FACEOFF_SPOTS: readonly FaceoffSpot[] = [
  { x: 0, z: 0, zone: 'centre' },
  { x: -RINK.neutralSpotX, z: -RINK.neutralSpotZ, zone: 'neutral' },
  { x: -RINK.neutralSpotX, z: RINK.neutralSpotZ, zone: 'neutral' },
  { x: RINK.neutralSpotX, z: -RINK.neutralSpotZ, zone: 'neutral' },
  { x: RINK.neutralSpotX, z: RINK.neutralSpotZ, zone: 'neutral' },
  { x: -RINK.endSpotX, z: -RINK.endSpotZ, zone: 'end' },
  { x: -RINK.endSpotX, z: RINK.endSpotZ, zone: 'end' },
  { x: RINK.endSpotX, z: -RINK.endSpotZ, zone: 'end' },
  { x: RINK.endSpotX, z: RINK.endSpotZ, zone: 'end' },
];
