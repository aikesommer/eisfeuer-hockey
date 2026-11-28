/**
 * createStage: renderer, ice, boards, glass, goals, benches, stands with crowd, scoreboard cube, lights,
 * broadcast camera and the puck. Players are drawn by src/render/characters and added to `scene` by the shell.
 */
import * as THREE from 'three';
import type { Stage, StageOptions } from '../../shared/render';
import type { MatchState, Quality } from '../../shared/types';
import { CameraOperator } from '../camera/operator';
import { makeRng } from '../core/util';
import { createCrowd } from '../crowd/crowd';
import { createIce } from '../ice/ice';
import { buildArena, NEAR_CLIP_Z, RIG_Y } from './build';
import { createPuck } from './puck';

const REFLECT_LAYER = 1;
const DPR_CAP: Record<Quality, number> = { low: 1, mid: 1.5, high: 2 };
const SHADOW_SIZE: Record<Quality, number> = { low: 0, mid: 1024, high: 2048 };
const CROWD_DENSITY: Record<Quality, number> = { low: 0.7, mid: 0.9, high: 1 };
/** half extent of the shadow frustum around the camera focus (m): covers about 30 m */
const SHADOW_HALF = 15;

/** The stage plus a few extras for test pages and tools (not part of the frozen contract). */
export interface ArenaStage extends Stage {
  /** time spent generating all textures and geometry at start-up (ms) */
  readonly genMs: number;
  readonly quality: Quality;
  /** Force the camera focus point on the ice; null = follow the puck. */
  setFocusOverride(p: { x: number; z: number } | null): void;
  /** The point on the ice the camera currently looks at. */
  getFocus(out: { x: number; z: number }): void;
}

export function createStage(canvas: HTMLCanvasElement, options: StageOptions): ArenaStage {
  const t0 = performance.now();
  let quality: Quality = options.quality;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', alpha: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.info.autoReset = false;
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070b);
  const camera = new THREE.PerspectiveCamera(23, 844 / 390, 0.5, 220);
  camera.layers.enable(REFLECT_LAYER);
  const operator = new CameraOperator(camera);

  const rnd = makeRng(20261128);
  const ice = createIce(REFLECT_LAYER, rnd, RIG_Y);
  const arena = buildArena(options.teams, rnd, REFLECT_LAYER);
  const crowd = createCrowd(arena.seats, options.teams, rnd, NEAR_CLIP_Z);
  const puck = createPuck(REFLECT_LAYER);
  scene.add(ice.mesh, ice.catcher, arena.fixed, arena.structure, arena.boards, arena.emissive, arena.screens, arena.goals, crowd.mesh, arena.nets, arena.glass, arena.shell, puck.group);

  // lights: bright hemisphere (ice bounce), key with the shadow map, soft fill. They also light the mirror pass.
  const hemi = new THREE.HemisphereLight(0xffffff, 0xcfe3f5, 1.9);
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  const fill = new THREE.DirectionalLight(0xdfeaff, 0.7);
  fill.position.set(-12, 25, -10);
  const keyDir = new THREE.Vector3(8, 30, 14).normalize();
  key.shadow.camera.left = -SHADOW_HALF;
  key.shadow.camera.right = SHADOW_HALF;
  key.shadow.camera.top = SHADOW_HALF;
  key.shadow.camera.bottom = -SHADOW_HALF;
  key.shadow.camera.near = 5;
  key.shadow.camera.far = 80;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.03;
  for (const l of [hemi, key, fill]) l.layers.enable(REFLECT_LAYER);
  scene.add(hemi, key, key.target, fill);

  const genMs = performance.now() - t0;

  let cssW = canvas.clientWidth || 844;
  let cssH = canvas.clientHeight || 390;
  let deviceDpr = 1;
  let side: 1 | -1 = 1;
  let time = 0;
  let excite = 0;
  let exciteTarget = 0;
  let shadowsOn = false;
  let shadowPrimed = false;
  let contextLost = false;
  let disposed = false;
  let haveTick = false;
  const stats = { drawCalls: 0, triangles: 0 };
  const tmp = new THREE.Vector3();

  const applySize = (): void => {
    renderer.setPixelRatio(Math.min(deviceDpr, DPR_CAP[quality]));
    renderer.setSize(cssW, cssH, false);
    camera.aspect = cssW / Math.max(cssH, 1);
    camera.updateProjectionMatrix();
  };

  const applyQuality = (): void => {
    ice.setQuality(quality);
    crowd.setDensity(CROWD_DENSITY[quality]);
    const size = SHADOW_SIZE[quality];
    shadowsOn = size > 0;
    key.castShadow = shadowsOn;
    ice.catcher.visible = shadowsOn;
    if (shadowsOn && key.shadow.mapSize.x !== size) {
      key.shadow.mapSize.set(size, size);
      key.shadow.map?.dispose();
      key.shadow.map = null;
    }
    shadowPrimed = false;
    applySize();
  };

  const placeLights = (): void => {
    // the shadow frustum follows the camera focus in 1 m steps (no crawling shadow edges while it moves)
    const fx = Math.round(operator.focus.x);
    const fz = Math.round(operator.focus.z);
    key.target.position.set(fx, 0, fz);
    key.position.set(fx + keyDir.x * 45, keyDir.y * 45, fz + keyDir.z * 45);
    key.target.updateMatrixWorld();
  };

  const onLost = (e: Event): void => {
    e.preventDefault();
    contextLost = true;
  };
  const onRestored = (): void => {
    contextLost = false;
    shadowPrimed = false;
  };
  canvas.addEventListener('webglcontextlost', onLost, false);
  canvas.addEventListener('webglcontextrestored', onRestored, false);

  applyQuality();
  crowd.setSide(side);
  operator.update(0, 0, 0, 0, 0);
  puck.frame(1);
  placeLights();

  return {
    renderer,
    scene,
    camera,
    reflectLayer: REFLECT_LAYER,
    stats,
    genMs,
    get quality() {
      return quality;
    },

    onTick(state: MatchState): void {
      puck.onTick(state.puck);
      arena.screen.update(state.score, state.period);
      if (!haveTick) {
        haveTick = true;
        operator.cut();
      }
    },

    frame(alpha: number, dt: number): void {
      const h = dt > 0 ? Math.min(dt, 0.25) : 0;
      time += h;
      puck.frame(alpha);
      operator.update(h, puck.pos.x, puck.pos.z, puck.vel.x, puck.vel.z);
      excite += (exciteTarget - excite) * (1 - Math.exp(-h * 3.5));
      crowd.update(time, excite);
      placeLights();
    },

    render(): void {
      if (contextLost || disposed) return;
      renderer.info.reset();
      if (ice.reflectionEnabled) {
        // the mirror pass reuses the shadow map of the previous main pass (rendered once more only at start-up)
        renderer.shadowMap.needsUpdate = shadowsOn && !shadowPrimed;
        ice.renderReflection(renderer, scene, camera);
      }
      renderer.shadowMap.needsUpdate = shadowsOn;
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      shadowPrimed = shadowsOn;
      stats.drawCalls = renderer.info.render.calls;
      stats.triangles = renderer.info.render.triangles;
    },

    resize(w: number, h: number, dpr: number): void {
      cssW = Math.max(1, Math.round(w));
      cssH = Math.max(1, Math.round(h));
      deviceDpr = dpr > 0 ? dpr : 1;
      applySize();
    },

    setQuality(q: Quality): void {
      if (q === quality) return;
      quality = q;
      applyQuality();
    },

    setCameraSide(s: 1 | -1): void {
      side = s;
      operator.setSide(s);
      crowd.setSide(s);
      arena.clipPlane.normal.set(0, 0, -s);
      operator.update(0, puck.pos.x, puck.pos.z, puck.vel.x, puck.vel.z);
      placeLights();
    },

    setExcitement(v: number): void {
      exciteTarget = v < 0 ? 0 : v > 1 ? 1 : v;
      if (time === 0) excite = exciteTarget;
    },

    project(x: number, y: number, z: number, out: { x: number; y: number }): boolean {
      tmp.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
      if (tmp.z > -camera.near) return false;
      tmp.applyMatrix4(camera.projectionMatrix);
      out.x = (tmp.x * 0.5 + 0.5) * cssW;
      out.y = (0.5 - tmp.y * 0.5) * cssH;
      return true;
    },

    setFocusOverride(p: { x: number; z: number } | null): void {
      operator.setOverride(p);
      operator.update(0, puck.pos.x, puck.pos.z, puck.vel.x, puck.vel.z);
      placeLights();
    },

    getFocus(out: { x: number; z: number }): void {
      out.x = operator.focus.x;
      out.z = operator.focus.z;
    },

    dispose(): void {
      if (disposed) return;
      disposed = true;
      canvas.removeEventListener('webglcontextlost', onLost, false);
      canvas.removeEventListener('webglcontextrestored', onRestored, false);
      scene.remove(ice.mesh, ice.catcher, arena.fixed, arena.structure, arena.boards, arena.emissive, arena.screens, arena.goals, crowd.mesh, arena.nets, arena.glass, arena.shell, puck.group);
      ice.dispose();
      arena.dispose();
      crowd.dispose();
      puck.dispose();
      key.shadow.map?.dispose();
      key.dispose();
      fill.dispose();
      hemi.dispose();
      renderer.renderLists.dispose();
      renderer.dispose();
    },
  };
}
