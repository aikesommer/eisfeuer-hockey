/**
 * Broadcast camera operator: an elevated tele camera outside the boards that follows the puck with a critically
 * damped lag and a look-ahead along the puck velocity, and tightens a little when play is near a goal.
 */
import type * as THREE from 'three';
import { RINK } from '../../shared/rink';
import { clamp, smoothstep } from '../core/util';

/** camera height above the ice (m) */
export const CAM_HEIGHT = 11;
/** distance outside the boards (m) */
export const CAM_OUTSIDE = 17.5;
const FOV_WIDE = 25.5;
const FOV_GOAL = 23;
const LOOK_Y = 0.7;
const OMEGA = 3.2;
const LOOK_AHEAD = 0.45;
const REF_ASPECT = 2.0;

/** One step of a critically damped spring (implicit, stable for any dt). Returns the new [value, velocity]. */
function spring(x: number, v: number, target: number, omega: number, dt: number, out: { x: number; v: number }): void {
  const f = 1 + 2 * dt * omega;
  const hoo = dt * omega * omega;
  const hhoo = dt * hoo;
  const inv = 1 / (f + hhoo);
  out.x = (f * x + dt * v + hhoo * target) * inv;
  out.v = (v + hoo * (target - x)) * inv;
}

export class CameraOperator {
  side: 1 | -1 = 1;
  /** the point on the ice the camera looks at */
  readonly focus = { x: 0, z: 0 };
  private vx = 0;
  private vz = 0;
  private fov = FOV_WIDE;
  private fovV = 0;
  private started = false;
  private override: { x: number; z: number } | null = null;
  private readonly tmp = { x: 0, v: 0 };

  constructor(private readonly camera: THREE.PerspectiveCamera) {}

  setSide(side: 1 | -1): void {
    if (side !== this.side) {
      this.side = side;
      this.started = false;
    }
  }

  /** Force the focus point (testing); null = follow the puck again. */
  setOverride(p: { x: number; z: number } | null): void {
    this.override = p ? { x: p.x, z: p.z } : null;
    this.started = false;
  }

  /** Jump to the target on the next update instead of gliding there. */
  cut(): void {
    this.started = false;
  }

  update(dt: number, px: number, pz: number, pvx: number, pvz: number): void {
    let tx: number;
    let tz: number;
    let speed = 0;
    if (this.override) {
      tx = this.override.x;
      tz = this.override.z;
    } else {
      speed = Math.hypot(pvx, pvz);
      tx = clamp(px + clamp(pvx * LOOK_AHEAD, -5, 5), -23.5, 23.5);
      // look a little beyond the puck towards the far side so play along the near boards stays in the picture
      const zs = this.side * (pz + clamp(pvz * LOOK_AHEAD, -3, 3));
      tz = this.side * clamp(0.6 * zs - 1.5, -5, 6);
    }
    const goal = smoothstep(14, 22, Math.abs(tx));
    const fovT = FOV_WIDE + (FOV_GOAL - FOV_WIDE) * goal + clamp((speed - 9) / 20, 0, 1) * 0.9 * (1 - goal);
    if (!this.started || this.override) {
      this.started = true;
      this.focus.x = tx;
      this.focus.z = tz;
      this.vx = 0;
      this.vz = 0;
      this.fov = fovT;
      this.fovV = 0;
    } else {
      const h = Math.min(dt, 0.1);
      spring(this.focus.x, this.vx, tx, OMEGA, h, this.tmp);
      this.focus.x = this.tmp.x;
      this.vx = this.tmp.v;
      spring(this.focus.z, this.vz, tz, OMEGA, h, this.tmp);
      this.focus.z = this.tmp.x;
      this.vz = this.tmp.v;
      spring(this.fov, this.fovV, fovT, 2.0, h, this.tmp);
      this.fov = this.tmp.x;
      this.fovV = this.tmp.v;
    }
    const cam = this.camera;
    cam.position.set(clamp(0.72 * this.focus.x, -18, 18), CAM_HEIGHT, this.side * (RINK.halfW + CAM_OUTSIDE));
    cam.up.set(0, 1, 0);
    cam.lookAt(this.focus.x, LOOK_Y, this.focus.z);
    // on screens narrower than 2:1 keep the horizontal field of view instead of cropping the sides
    let fov = this.fov;
    if (cam.aspect < REF_ASPECT) {
      const t = (Math.tan((fov * Math.PI) / 360) * REF_ASPECT) / cam.aspect;
      fov = Math.min((Math.atan(t) * 360) / Math.PI, 36);
    }
    if (Math.abs(cam.fov - fov) > 1e-4) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
  }
}
