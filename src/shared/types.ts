/**
 * Contracts shared by simulation, rendering, input, audio and UI.
 * FROZEN CONTRACT: only the lead changes this file. If you need a change, report it instead of editing.
 */

export const SIM_HZ = 60;
export const SIM_DT = 1 / SIM_HZ;

/** 0 = Heim (home), 1 = Gast (away) */
export type TeamId = 0 | 1;
export type Role = 'C' | 'LW' | 'RW' | 'LD' | 'RD' | 'G';
export type Hand = 'L' | 'R';
export type Quality = 'low' | 'mid' | 'high';

/** One tick of player input in WORLD axes (the game shell maps screen axes to world axes). */
export interface InputFrame {
  /** desired move direction; each component in [-1, 1], quantised to steps of 1/127 */
  moveX: number;
  moveZ: number;
  sprint: boolean;
  /** SCHUSS button held */
  shoot: boolean;
  /** PASS button held */
  pass: boolean;
}

export type SkaterAction =
  | 'none'
  | 'windup'
  | 'shoot'
  | 'pass'
  | 'receive'
  | 'check'
  | 'poke'
  | 'stumble'
  | 'down'
  | 'celebrate'
  | 'faceoff';

export type GoalieStance = 'stand' | 'butterfly' | 'slide' | 'cover';

/** Every player on the ice, goalies included (role 'G'). */
export interface SkaterState {
  /** index in MatchState.skaters, stable during a match */
  id: number;
  team: TeamId;
  role: Role;
  /** index into TeamInfo.roster */
  rosterIndex: number;
  /** position on the ice (m) and velocity (m/s) */
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** body heading (rad): direction vector = (cos, sin) in (x, z) */
  facing: number;
  /** direction of the stick / upper body / next shot or pass (rad, same convention) */
  aim: number;
  /** skating backwards: velocity roughly opposite to facing */
  backward: boolean;
  /** hockey-stop intensity 0..1 */
  braking: number;
  sprinting: boolean;
  /** 0..1 */
  stamina: number;
  action: SkaterAction;
  /** seconds since the action started */
  actionT: number;
  /** planned duration in seconds; 0 = open-ended */
  actionDur: number;
  /** shot power 0..1 while winding up and at release */
  charge: number;
  hasPuck: boolean;
  /** steered by a human this tick */
  controlled: boolean;
  /** goalies only; skaters keep 'stand' */
  stance: GoalieStance;
  /** seconds in the current stance */
  stanceT: number;
  /** goalies: true while reaching for a save; reach* is the world point the save goes to */
  saving: boolean;
  reachX: number;
  reachY: number;
  reachZ: number;
}

export interface PuckState {
  /** centre of the puck (m); y = height above the ice surface (0 = lying on the ice) */
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** id of the skater carrying the puck, or -1 */
  carrier: number;
  /** id of the skater who touched the puck last, or -1 */
  lastTouch: number;
}

/** Things that happened during the last sim step. Positions are world coordinates on the ice. */
export type SimEvent =
  | { type: 'shot'; skater: number; kind: 'wrist' | 'slap'; power: number }
  | { type: 'pass'; from: number; to: number }
  | { type: 'receive'; skater: number }
  | { type: 'boards'; x: number; z: number; speed: number }
  | { type: 'post'; x: number; z: number; speed: number }
  | { type: 'save'; goalie: number; x: number; z: number; speed: number; covered: boolean }
  | { type: 'goal'; team: TeamId; scorer: number; assist: number }
  | { type: 'hit'; a: number; b: number; x: number; z: number; force: number }
  | { type: 'stop'; skater: number; x: number; z: number; intensity: number }
  | { type: 'whistle'; reason: 'goal' | 'cover' | 'out' | 'periodEnd' | 'offside' | 'icing' | 'penalty' }
  | { type: 'faceoff'; spot: number; winner: TeamId }
  | { type: 'periodStart'; period: number }
  | { type: 'periodEnd'; period: number }
  | { type: 'gameEnd' };

export type MatchPhase = 'pregame' | 'faceoff' | 'play' | 'goal' | 'whistle' | 'intermission' | 'ended';

export interface MatchState {
  tick: number;
  phase: MatchPhase;
  /** seconds in the current phase */
  phaseT: number;
  /** 1-based */
  period: number;
  /** seconds left in the period */
  clock: number;
  score: [number, number];
  shots: [number, number];
  /** x direction each team attacks in the current period */
  attackDir: [1 | -1, 1 | -1];
  /** index into FACEOFF_SPOTS of the current or next faceoff */
  faceoffSpot: number;
  /** all players on the ice; index = SkaterState.id */
  skaters: SkaterState[];
  puck: PuckState;
  /** events of the last step only; replaced on every step */
  events: SimEvent[];
  /** id of the skater steered by the human of each team, or -1 if the team is AI-only */
  controlledId: [number, number];
}

export interface KitColors {
  /** CSS hex colours, e.g. '#16325c' */
  jersey: string;
  /** shoulder yoke and stripes */
  jersey2: string;
  /** thin trim lines */
  trim: string;
  /** numbers and name bar */
  text: string;
  pants: string;
  helmet: string;
  socks: string;
  gloves: string;
}

export interface PlayerInfo {
  name: string;
  number: number;
  role: Role;
  hand: Hand;
  /** body height in metres, about 1.75-1.95 */
  height: number;
}

export interface TeamInfo {
  id: string;
  name: string;
  /** three capital letters for the scoreboard and the crest monogram */
  short: string;
  kit: KitColors;
  roster: PlayerInfo[];
}

export interface MatchConfig {
  seed: number;
  /** 'training': one human skater plus team-mates against a goalie; 'match': full game */
  mode: 'training' | 'match';
  periods: number;
  periodSeconds: number;
  /** skaters per team on the ice, goalie not counted (1-5) */
  skatersPerTeam: number;
  /** whether each team has a goalie */
  goalies: [boolean, boolean];
  /** whether each team is steered by a human */
  human: [boolean, boolean];
  /** 0 = Anfaenger .. 3 = Profi */
  difficulty: 0 | 1 | 2 | 3;
  teams: [TeamInfo, TeamInfo];
}

/** The deterministic simulation. Implemented in src/sim (createSim). No rendering, no browser APIs. */
export interface Sim {
  readonly config: MatchConfig;
  readonly state: MatchState;
  /** Advance one tick (SIM_DT). inputs[t] = the human input of team t, or null for AI. */
  step(inputs: readonly [InputFrame | null, InputFrame | null]): void;
  /** 32-bit hash of the full state, for determinism checks */
  hash(): number;
}

export type CreateSim = (config: MatchConfig) => Sim;
