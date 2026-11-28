/**
 * The puck: black disc drawn larger than life for readability, soft contact shadow and a speed streak.
 * Positions are interpolated between the previous and the current sim tick.
 */
import * as THREE from 'three';
import { RINK } from '../../shared/rink';
import type { PuckState } from '../../shared/types';
import { clamp } from '../core/util';
import { makeBlobTexture } from './textures';

/** visual scale against the real puck */
export const PUCK_SCALE = 2.2;
const STREAK_FROM = 12;

export interface PuckView {
  readonly group: THREE.Group;
  /** interpolated position and velocity of the last frame() */
  readonly pos: THREE.Vector3;
  readonly vel: THREE.Vector3;
  onTick(p: PuckState): void;
  frame(alpha: number): void;
  dispose(): void;
}

export function createPuck(reflectLayer: number): PuckView {
  const r = RINK.puckR * PUCK_SCALE;
  const h = RINK.puckH * PUCK_SCALE;
  const group = new THREE.Group();
  group.name = 'puck';

  const geo = new THREE.CylinderGeometry(r, r, h, 18);
  const mat = new THREE.MeshBasicMaterial({ color: 0x08090b });
  const disc = new THREE.Mesh(geo, mat);
  disc.layers.enable(reflectLayer);
  disc.castShadow = true;
  group.add(disc);

  const blob = makeBlobTexture();
  const quad = new THREE.PlaneGeometry(1, 1);
  quad.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, opacity: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const shadow = new THREE.Mesh(quad, shadowMat);
  shadow.renderOrder = 2;
  group.add(shadow);

  const streakMat = new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, opacity: 0 });
  const streak = new THREE.Mesh(quad, streakMat);
  streak.renderOrder = 3;
  streak.visible = false;
  group.add(streak);

  const prev = new THREE.Vector3();
  const cur = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const vel = new THREE.Vector3();
  let ticks = 0;

  return {
    group,
    pos,
    vel,
    onTick(p: PuckState): void {
      prev.copy(cur);
      cur.set(p.x, p.y, p.z);
      vel.set(p.vx, p.vy, p.vz);
      // first tick or a teleport (faceoff reset): do not interpolate across the jump
      if (ticks === 0 || prev.distanceToSquared(cur) > 9) prev.copy(cur);
      ticks++;
    },
    frame(alpha: number): void {
      pos.lerpVectors(prev, cur, clamp(alpha, 0, 1));
      const lift = Math.max(pos.y, 0);
      disc.position.set(pos.x, lift + h / 2, pos.z);
      const s = r * 2 * 1.9 * (1 + lift * 0.9);
      shadow.position.set(pos.x, 0.004, pos.z);
      shadow.scale.set(s, 1, s);
      shadowMat.opacity = 0.75 / (1 + lift * 1.6);
      const speed = Math.hypot(vel.x, vel.z);
      const k = clamp((speed - STREAK_FROM) / 5, 0, 1);
      streak.visible = k > 0.01;
      if (streak.visible) {
        const len = clamp(speed / 30, 0.3, 1.6);
        const dx = vel.x / speed;
        const dz = vel.z / speed;
        streak.position.set(pos.x - dx * len * 0.5, lift + h * 0.6, pos.z - dz * len * 0.5);
        streak.rotation.y = Math.atan2(-dz, dx);
        streak.scale.set(len * 1.25, 1, r * 2.1);
        streakMat.opacity = 0.5 * k;
      }
    },
    dispose(): void {
      geo.dispose();
      mat.dispose();
      quad.dispose();
      shadowMat.dispose();
      streakMat.dispose();
      blob.dispose();
    },
  };
}
