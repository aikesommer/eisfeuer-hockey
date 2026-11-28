/**
 * Players: one skinned, kitted, procedurally animated mesh per entry of MatchState.skaters
 * (stick included), blob shadows on the low tier and the ring under the controlled skater.
 */
import * as THREE from 'three';
import { SIM_DT } from '../../shared';
import type { CreatePlayers, MatchState, Players, PlayersOptions, PlayerInfo, Quality, SkaterState } from '../../shared';
import { ACT, AnimInput, Animator, STANCE } from '../anim/animator';
import { B, D, NB, REST } from '../anim/rig';
import { ATLAS, createKitTexture, createRoughnessTexture, torsoCell } from './kit';
import { buildFigure, type FigureGeometry } from './mesh';

const MAX_PLAYERS = 32;

/** Measurements of one player for the harness gates (world metres). */
export interface PlayerProbe {
  plantedFeet: number;
  /** lowest / highest point of the blade ends of planted skates (0 when none is planted) */
  footMinY: number;
  footMaxY: number;
  /** true while the blade is meant to sit at the puck */
  bladeAtPuck: boolean;
  bladePuckDist: number;
  /** hands on the stick and their largest distance to the grip point */
  handsOnStick: number;
  handErr: number;
  nan: boolean;
}

export interface PlayersDebug {
  /** start-up cost: atlases, geometry and all player meshes created so far (ms) */
  genMs: number;
  atlasSize: number;
  count(): number;
  triangles(i: number): number;
  probe(i: number, puck: { x: number; y: number; z: number }, out: PlayerProbe): void;
  /** harness only: pin the stride phase of player i */
  setPhase(i: number, phase: number): void;
  /** harness only: show just player i (-1 = all) */
  solo(i: number): void;
}

class Rec {
  root = new THREE.Group();
  mesh!: THREE.SkinnedMesh;
  bones: THREE.Bone[] = [];
  anim!: Animator;
  inp = new AnimInput();
  scale = 1;
  team = 0;
  goalie = false;
  tris = 0;
  fresh = true;
  x0 = 0;
  z0 = 0;
  f0 = 0;
  vx0 = 0;
  vz0 = 0;
  aim0 = 0;
  acc0 = 0;
  turn0 = 0;
  x1 = 0;
  z1 = 0;
  f1 = 0;
  vx1 = 0;
  vz1 = 0;
  aim1 = 0;
  acc1 = 0;
  turn1 = 0;
  actionT = 0;
  rx = 0;
  ry = 0;
  rz = 0;
  controlled = false;
  seen = 0;
}

const wrap = (a: number): number => {
  a = (a + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
};

function blobTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(10,20,35,0.5)');
  g.addColorStop(0.55, 'rgba(10,20,35,0.28)');
  g.addColorStop(1, 'rgba(10,20,35,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createPlayersDebug(options: PlayersOptions): Players & { debug: PlayersDebug } {
  const tStart = performance.now();
  let quality: Quality = options.quality;
  const root = new THREE.Group();
  root.name = 'players';

  const kitTex = [createKitTexture(options.teams[0]), createKitTexture(options.teams[1])];
  const roughTex = createRoughnessTexture();
  const stdMat = kitTex.map((map) => new THREE.MeshStandardMaterial({ map, roughnessMap: roughTex, roughness: 1, metalness: 0 }));
  const lowMat = kitTex.map((map) => new THREE.MeshLambertMaterial({ map }));

  const figures = new Map<string, FigureGeometry>();
  const figure = (goalie: boolean, glove: 1 | -1): FigureGeometry => {
    const key = goalie ? (glove > 0 ? 'gl' : 'gr') : 's';
    let f = figures.get(key);
    if (!f) {
      f = buildFigure(goalie, glove);
      figures.set(key, f);
    }
    return f;
  };
  const shared = new Map<FigureGeometry, Record<string, THREE.BufferAttribute>>();
  const sharedAttrs = (f: FigureGeometry): Record<string, THREE.BufferAttribute> => {
    let s = shared.get(f);
    if (!s) {
      s = {
        position: new THREE.BufferAttribute(f.position, 3),
        normal: new THREE.BufferAttribute(f.normal, 3),
        skinIndex: new THREE.BufferAttribute(f.skinIndex, 4),
        skinWeight: new THREE.BufferAttribute(f.skinWeight, 4),
        index: new THREE.BufferAttribute(f.index, 1),
      };
      shared.set(f, s);
    }
    return s;
  };
  figure(false, 1);

  // marker ring under the controlled skaters (one per team at most)
  const markerGeo = new THREE.RingGeometry(0.5, 0.63, 48);
  markerGeo.rotateX(-Math.PI / 2);
  const markerMat = new THREE.MeshBasicMaterial({ color: 0xffd633, transparent: true, opacity: 0.92, depthWrite: false });
  const markers: THREE.Mesh[] = [];
  for (let i = 0; i < 2; i++) {
    const m = new THREE.Mesh(markerGeo, markerMat);
    m.visible = false;
    m.renderOrder = 2;
    m.position.y = 0.014;
    root.add(m);
    markers.push(m);
  }

  // soft blob shadows (low tier): one instanced draw call for all players
  const blobTex = blobTexture();
  const blobGeo = new THREE.PlaneGeometry(1, 1);
  blobGeo.rotateX(-Math.PI / 2);
  const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
  const blobs = new THREE.InstancedMesh(blobGeo, blobMat, MAX_PLAYERS);
  blobs.count = 0;
  blobs.frustumCulled = false;
  blobs.renderOrder = 1;
  blobs.visible = quality === 'low';
  root.add(blobs);

  const recs: (Rec | undefined)[] = [];
  let genMs = performance.now() - tStart;
  const tmpM = new THREE.Matrix4();
  const tmpV = new THREE.Vector3();
  const tmpV2 = new THREE.Vector3();
  const tmpQ = new THREE.Quaternion();
  const tmpS = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const puck = { x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, fresh: true };

  function create(sk: SkaterState): Rec {
    const t0 = performance.now();
    const team = options.teams[sk.team];
    const n = team.roster.length;
    const info: PlayerInfo = team.roster[sk.rosterIndex % n];
    const goalie = sk.role === 'G';
    const glove: 1 | -1 = info.hand === 'L' ? 1 : -1;
    const f = figure(goalie, glove);
    const sa = sharedAttrs(f);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', sa.position);
    geo.setAttribute('normal', sa.normal);
    geo.setAttribute('skinIndex', sa.skinIndex);
    geo.setAttribute('skinWeight', sa.skinWeight);
    geo.setIndex(sa.index);
    // per-player uv: the jersey body goes to this player's atlas cell (name, number)
    const uv = new Float32Array(f.uv);
    const cell = torsoCell(sk.rosterIndex % n, n);
    for (let i = f.torso[0]; i < f.torso[1]; i++) {
      uv[i * 2] = (cell.x + 2 + uv[i * 2] * (cell.w - 4)) / ATLAS;
      uv[i * 2 + 1] = (cell.y + 2 + uv[i * 2 + 1] * (cell.h - 4)) / ATLAS;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0.2), 3);

    const r = new Rec();
    const mesh = new THREE.SkinnedMesh(geo, quality === 'low' ? lowMat[sk.team] : stdMat[sk.team]);
    const inverses: THREE.Matrix4[] = [];
    for (let i = 0; i < NB; i++) {
      const b = new THREE.Bone();
      b.matrixAutoUpdate = false;
      b.matrix.makeTranslation(REST[i * 3], REST[i * 3 + 1], REST[i * 3 + 2]);
      mesh.add(b);
      r.bones.push(b);
      inverses.push(new THREE.Matrix4().makeTranslation(-REST[i * 3], -REST[i * 3 + 1], -REST[i * 3 + 2]));
    }
    mesh.bind(new THREE.Skeleton(r.bones, inverses), new THREE.Matrix4());
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0.2), 3);
    mesh.castShadow = quality !== 'low';
    mesh.receiveShadow = false;
    mesh.layers.enable(options.reflectLayer);
    r.mesh = mesh;
    r.root.add(mesh);
    r.scale = (info.height + 0.07) / D.refHeight;
    r.root.scale.setScalar(r.scale);
    r.team = sk.team;
    r.goalie = goalie;
    r.tris = f.triangles;
    r.anim = new Animator(sk.id * 7 + sk.team * 3 + info.number, info.hand, goalie);
    root.add(r.root);
    genMs += performance.now() - t0;
    return r;
  }

  let tickCount = 0;

  function onTick(state: MatchState): void {
    tickCount++;
    const sks = state.skaters;
    for (let i = 0; i < sks.length; i++) {
      const sk = sks[i];
      let r = recs[sk.id];
      if (!r) {
        r = create(sk);
        recs[sk.id] = r;
      }
      r.seen = tickCount;
      r.root.visible = true;
      const jump = Math.abs(sk.x - r.x1) + Math.abs(sk.z - r.z1) > 3;
      r.x0 = r.x1;
      r.z0 = r.z1;
      r.f0 = r.f1;
      r.vx0 = r.vx1;
      r.vz0 = r.vz1;
      r.aim0 = r.aim1;
      r.acc0 = r.acc1;
      r.turn0 = r.turn1;
      const sp0 = Math.hypot(r.vx1, r.vz1);
      r.x1 = sk.x;
      r.z1 = sk.z;
      r.f1 = sk.facing;
      r.vx1 = sk.vx;
      r.vz1 = sk.vz;
      r.aim1 = sk.aim;
      if (r.fresh || jump) {
        // first tick or a teleport (faceoff line-up): no interpolation, no derived rates
        r.fresh = false;
        r.x0 = r.x1;
        r.z0 = r.z1;
        r.f0 = r.f1;
        r.vx0 = r.vx1;
        r.vz0 = r.vz1;
        r.aim0 = r.aim1;
        r.acc1 = 0;
        r.turn1 = 0;
        r.acc0 = 0;
        r.turn0 = 0;
      } else {
        r.acc1 = (Math.hypot(sk.vx, sk.vz) - sp0) / SIM_DT;
        r.turn1 = wrap(r.f1 - r.f0) / SIM_DT;
      }
      const a = r.inp;
      a.backward = sk.backward;
      a.braking = sk.braking;
      a.sprinting = sk.sprinting;
      a.action = ACT[sk.action];
      a.actionDur = sk.actionDur;
      a.charge = sk.charge;
      a.hasPuck = sk.hasPuck;
      a.stance = STANCE[sk.stance];
      a.saving = sk.saving;
      r.actionT = sk.actionT;
      r.rx = sk.reachX;
      r.ry = sk.reachY;
      r.rz = sk.reachZ;
      r.controlled = sk.controlled;
    }
    for (let i = 0; i < recs.length; i++) {
      const r = recs[i];
      if (r && r.seen !== tickCount) r.root.visible = false;
    }
    const p = state.puck;
    puck.x0 = puck.x1;
    puck.y0 = puck.y1;
    puck.z0 = puck.z1;
    puck.x1 = p.x;
    puck.y1 = p.y;
    puck.z1 = p.z;
    if (puck.fresh) {
      puck.fresh = false;
      puck.x0 = p.x;
      puck.y0 = p.y;
      puck.z0 = p.z;
    }
  }

  function frame(alpha: number, dt: number): void {
    const al = alpha < 0 ? 0 : alpha > 1 ? 1 : alpha;
    const step = dt > 0.1 ? 0.1 : dt < 0 ? 0 : dt;
    const pX = puck.x0 + (puck.x1 - puck.x0) * al;
    const pY = puck.y0 + (puck.y1 - puck.y0) * al;
    const pZ = puck.z0 + (puck.z1 - puck.z0) * al;
    let nBlob = 0;
    let nMark = 0;
    for (let i = 0; i < recs.length; i++) {
      const r = recs[i];
      if (!r || !r.root.visible) continue;
      const x = r.x0 + (r.x1 - r.x0) * al;
      const z = r.z0 + (r.z1 - r.z0) * al;
      const h = r.f0 + wrap(r.f1 - r.f0) * al;
      const ch = Math.cos(h);
      const shn = Math.sin(h);
      const inv = 1 / r.scale;
      r.root.position.set(x, 0, z);
      r.root.rotation.y = Math.PI / 2 - h;
      const a = r.inp;
      const vx = r.vx0 + (r.vx1 - r.vx0) * al;
      const vz = r.vz0 + (r.vz1 - r.vz0) * al;
      a.vf = (vx * ch + vz * shn) * inv;
      a.vl = (vx * shn - vz * ch) * inv;
      a.speed = Math.hypot(a.vf, a.vl);
      a.accel = (r.acc0 + (r.acc1 - r.acc0) * al) * inv;
      a.turn = r.turn0 + (r.turn1 - r.turn0) * al;
      a.aimYaw = -wrap(r.aim0 + wrap(r.aim1 - r.aim0) * al - h);
      a.actionT = r.actionT + al * SIM_DT;
      let dx = pX - x;
      let dz = pZ - z;
      a.px = (dx * shn - dz * ch) * inv;
      a.pz = (dx * ch + dz * shn) * inv;
      a.py = pY * inv;
      dx = r.rx - x;
      dz = r.rz - z;
      a.rx = (dx * shn - dz * ch) * inv;
      a.rz = (dx * ch + dz * shn) * inv;
      a.ry = r.ry * inv;
      r.anim.update(step, a);
      const pose = r.anim.pose;
      const bones = r.bones;
      for (let b = 0; b < NB; b++) bones[b].matrix.fromArray(pose, b * 16);
      if (quality === 'low' && nBlob < MAX_PLAYERS) {
        // blob under the pelvis
        const px = pose[12];
        const pz = pose[14];
        tmpV.set(x + (px * shn + pz * ch) * r.scale, 0.012, z + (-px * ch + pz * shn) * r.scale);
        tmpQ.setFromAxisAngle(yAxis, Math.PI / 2 - h);
        tmpS.set(1.25 * r.scale, 1, 1.55 * r.scale);
        tmpM.compose(tmpV, tmpQ, tmpS);
        blobs.setMatrixAt(nBlob++, tmpM);
      }
      if (r.controlled && nMark < markers.length) {
        const m = markers[nMark++];
        m.visible = true;
        m.position.x = x;
        m.position.z = z;
      }
    }
    for (let i = nMark; i < markers.length; i++) markers[i].visible = false;
    if (quality === 'low') {
      blobs.count = nBlob;
      blobs.instanceMatrix.needsUpdate = true;
    }
  }

  function setQuality(q: Quality): void {
    quality = q;
    blobs.visible = q === 'low';
    for (const r of recs) {
      if (!r) continue;
      r.mesh.material = q === 'low' ? lowMat[r.team] : stdMat[r.team];
      r.mesh.castShadow = q !== 'low';
    }
  }

  function dispose(): void {
    for (const r of recs) {
      if (!r) continue;
      r.mesh.geometry.dispose();
      r.mesh.skeleton.dispose();
    }
    root.clear();
    for (const t of kitTex) t.dispose();
    roughTex.dispose();
    blobTex.dispose();
    for (const m of stdMat) m.dispose();
    for (const m of lowMat) m.dispose();
    markerGeo.dispose();
    markerMat.dispose();
    blobGeo.dispose();
    blobMat.dispose();
    blobs.dispose();
    recs.length = 0;
  }

  // ---- measurements for the harness (not used by the game)
  const segDist = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number => {
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / (abx * abx + aby * aby + abz * abz)));
    return Math.hypot(p.x - a.x - abx * t, p.y - a.y - aby * t, p.z - a.z - abz * t);
  };
  const debug: PlayersDebug = {
    get genMs() {
      return genMs;
    },
    atlasSize: ATLAS,
    count: () => recs.reduce((n, r) => n + (r ? 1 : 0), 0),
    triangles: (i) => recs[i]?.tris ?? 0,
    setPhase(i, phase) {
      const r = recs[i];
      if (r) r.anim.phase = phase;
    },
    solo(i) {
      for (let k = 0; k < recs.length; k++) {
        const r = recs[k];
        if (r) r.mesh.visible = i < 0 || k === i;
      }
    },
    probe(i, pk, out) {
      const r = recs[i];
      out.plantedFeet = 0;
      out.footMinY = 0;
      out.footMaxY = 0;
      out.bladeAtPuck = false;
      out.bladePuckDist = 0;
      out.handsOnStick = 0;
      out.handErr = 0;
      out.nan = false;
      if (!r) return;
      r.root.updateMatrixWorld(true);
      const an = r.anim;
      for (let k = 0; k < NB * 16; k++) if (!Number.isFinite(an.pose[k])) out.nan = true;
      let lo = Infinity;
      let hi = -Infinity;
      for (let s = 0; s < 2; s++) {
        if (!(s === 0 ? an.plantedL : an.plantedR)) continue;
        out.plantedFeet++;
        for (const zz of [-0.115, 0.13]) {
          tmpV.set(0, -D.ankle, zz).applyMatrix4(r.bones[B.FOOT + s].matrixWorld);
          lo = Math.min(lo, tmpV.y);
          hi = Math.max(hi, tmpV.y);
        }
      }
      if (out.plantedFeet) {
        out.footMinY = lo;
        out.footMaxY = hi;
      }
      const stick = r.bones[B.STICK].matrixWorld;
      const L = r.goalie ? D.gStickLen : D.stickLen;
      const lie = r.goalie ? D.gLie : D.lie;
      const bl = r.goalie ? D.gBladeLen : D.bladeLen;
      out.bladeAtPuck = an.bladeAtPuck;
      if (an.bladeAtPuck) {
        // blade centre line from heel to toe
        const hh = 0.0375 - D.heelH;
        tmpV.set(0, -L + Math.sin(lie) * hh, Math.cos(lie) * hh).applyMatrix4(stick);
        tmpV2.set(0, -L + Math.sin(lie) * hh - Math.cos(lie) * bl, Math.cos(lie) * hh + Math.sin(lie) * bl).applyMatrix4(stick);
        tmpS.set(pk.x, pk.y + 0.0127, pk.z);
        out.bladePuckDist = segDist(tmpS, tmpV, tmpV2);
      }
      for (let k = 0; k < 2; k++) {
        if (!(k === 0 ? an.topOn : an.lowOn)) continue;
        out.handsOnStick++;
        tmpV.set(0, -D.grip, 0).applyMatrix4(r.bones[k === 0 ? an.topHand : an.lowHand].matrixWorld);
        tmpV2.set(0, -(k === 0 ? an.gripTop : an.gripLow), 0).applyMatrix4(stick);
        out.handErr = Math.max(out.handErr, tmpV.distanceTo(tmpV2));
      }
    },
  };

  return { root, onTick, frame, setQuality, dispose, debug };
}

/** Contract entry point (CreatePlayers in src/shared/render.ts). */
export const createPlayers: CreatePlayers = (options) => createPlayersDebug(options);
