/**
 * Contracts between the render packages and the game shell.
 * FROZEN CONTRACT: only the lead changes this file.
 */
import type * as THREE from 'three';
import type { MatchState, Quality, TeamInfo } from './types';

export interface StageOptions {
  quality: Quality;
  teams: readonly [TeamInfo, TeamInfo];
}

/**
 * The stage: renderer, arena, ice, crowd, lights, broadcast camera and the puck.
 * Implemented in src/render/arena (createStage). It does NOT draw the players.
 */
export interface Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  /** Layer index. Objects that enable this layer are mirrored in the ice (mid/high quality). */
  readonly reflectLayer: number;
  /** Call once after every sim step. */
  onTick(state: MatchState): void;
  /** Call every animation frame. alpha = fraction of the current tick that has elapsed (0..1), dt in seconds. */
  frame(alpha: number, dt: number): void;
  /** Draw all passes (reflection, shadows, main). */
  render(): void;
  resize(cssWidth: number, cssHeight: number, dpr: number): void;
  setQuality(q: Quality): void;
  /** +1: camera on the +z side (screen right = +x). -1: camera on the -z side (screen right = -x). */
  setCameraSide(side: 1 | -1): void;
  /** crowd excitement 0..1 */
  setExcitement(v: number): void;
  /** World point -> CSS pixels. Returns false if the point is behind the camera. */
  project(x: number, y: number, z: number, out: { x: number; y: number }): boolean;
  /** numbers of the last render() call, all passes included */
  readonly stats: { drawCalls: number; triangles: number };
  dispose(): void;
}

export type CreateStage = (canvas: HTMLCanvasElement, options: StageOptions) => Stage;

export interface PlayersOptions {
  quality: Quality;
  teams: readonly [TeamInfo, TeamInfo];
  /** from Stage.reflectLayer */
  reflectLayer: number;
}

/**
 * All players (skaters and goalies) with sticks, kits, animation, shadows and the marker of the controlled skater.
 * Implemented in src/render/characters (createPlayers). Add `root` to the stage scene.
 */
export interface Players {
  readonly root: THREE.Object3D;
  /** Call once after every sim step. */
  onTick(state: MatchState): void;
  /** Call every animation frame, before Stage.render(). */
  frame(alpha: number, dt: number): void;
  setQuality(q: Quality): void;
  dispose(): void;
}

export type CreatePlayers = (options: PlayersOptions) => Players;
