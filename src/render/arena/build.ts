/**
 * Static arena geometry: boards, glass, near-side ghost shell, stands, benches, goals, scoreboard cube, light rig.
 * Everything is baked into a few merged meshes (one draw call each).
 */
import * as THREE from 'three';
import { RINK } from '../../shared/rink';
import type { TeamInfo } from '../../shared/types';
import { lin, makeStations, MeshBuilder, smoothstep } from '../core/util';
import type { Col, Station } from '../core/util';
import { BOARD_PANELS, makeBoardTexture, makeGlassTexture, makeNetTexture, makeScreenTexture, RIBBON_RECT, SCORE_RECT, SCREEN_H, SCREEN_W } from './textures';
import type { ScreenTexture } from './textures';

export const ROWS = 20;
const ROW_D = 0.85;
const ROW_H = 0.5;
const OFF0 = 2.2;
const Y0 = 1.0;
const TIER_ROW = 11;
/** height of the light rig above the ice */
export const RIG_Y = 17;
/** everything of the stands beyond this |z| on the camera side is hidden */
export const NEAR_CLIP_Z = RINK.halfW + 0.13;

export function rowOff(i: number): number {
  return OFF0 + i * ROW_D + (i >= TIER_ROW ? 1.3 : 0);
}
export function rowY(i: number): number {
  return Y0 + i * ROW_H + (i >= TIER_ROW ? 0.45 : 0);
}

export interface Seat {
  x: number;
  y: number;
  z: number;
  row: number;
  /** index of the block between two aisles; used for colour clusters */
  section: number;
  /** -1 = spectator, 0/1 = bench of that team, 2 = off-ice official */
  bench: -1 | 0 | 1 | 2;
}

export interface ArenaParts {
  /** opaque inner faces with sponsor panels, plus the rail cap */
  boards: THREE.Mesh;
  glass: THREE.Mesh;
  /** translucent outer faces: only visible on the camera side, never shows text */
  shell: THREE.Mesh;
  /** stands, benches, upper walls; clipped on the camera side */
  structure: THREE.Mesh;
  /** floor, trusses, cables */
  fixed: THREE.Mesh;
  /** light fixtures and cube body (bright vertex colours), mirrored in the ice */
  emissive: THREE.Mesh;
  /** cube faces and LED ribbon */
  screens: THREE.Mesh;
  goals: THREE.Mesh;
  nets: THREE.Mesh;
  seats: Seat[];
  clipPlane: THREE.Plane;
  screen: ScreenTexture;
  dispose(): void;
}

function pt(st: Station, off: number): [number, number] {
  return [st.cx + st.nx * off, st.cz + st.nz * off];
}

function glassTop(st: Station): number {
  const fx = (Math.abs(st.cx) - (RINK.halfL - RINK.cornerR)) / RINK.cornerR;
  return RINK.boardH + RINK.glassHSide + (RINK.glassHEnd - RINK.glassHSide) * smoothstep(0.25, 0.75, fx);
}

export function buildArena(teams: readonly [TeamInfo, TeamInfo], rnd: () => number, reflectLayer: number): ArenaParts {
  const H = RINK.boardH;
  const bs = makeStations(16, false);
  const perimeter = bs[bs.length - 1].s;

  // ---------- boards (inner faces + cap) ----------
  const boardTex = makeBoardTexture(teams[0].kit.jersey);
  const period = perimeter / 3;
  const bb = new MeshBuilder({ uv: true });
  for (let i = 0; i < bs.length - 1; i++) {
    const p = bs[i];
    const q = bs[i + 1];
    const up = p.s / period;
    const uq = q.s / period;
    bb.quadI(bb.v(p.cx, 0, p.cz, undefined, up, 0), bb.v(q.cx, 0, q.cz, undefined, uq, 0), bb.v(q.cx, H, q.cz, undefined, uq, 1), bb.v(p.cx, H, p.cz, undefined, up, 1));
    const [pox, poz] = pt(p, 0.11);
    const [qox, qoz] = pt(q, 0.11);
    bb.quadI(bb.v(p.cx, H, p.cz, undefined, 0.5, 0.97), bb.v(q.cx, H, q.cz, undefined, 0.5, 0.97), bb.v(qox, H, qoz, undefined, 0.5, 0.97), bb.v(pox, H, poz, undefined, 0.5, 0.97));
  }
  const boardMat = new THREE.MeshBasicMaterial({ map: boardTex });
  const boards = new THREE.Mesh(bb.build(), boardMat);
  boards.name = 'boards';
  boards.layers.enable(reflectLayer);

  // ---------- glass (inner faces only: seen from behind it is culled) ----------
  const glassTex = makeGlassTexture();
  const gb = new MeshBuilder({ uv: true });
  const PANE = 1.5;
  for (let i = 0; i < bs.length - 1; i++) {
    const p = bs[i];
    const q = bs[i + 1];
    gb.quadI(gb.v(p.cx, H, p.cz, undefined, p.s / PANE, 0), gb.v(q.cx, H, q.cz, undefined, q.s / PANE, 0), gb.v(q.cx, glassTop(q), q.cz, undefined, q.s / PANE, 1), gb.v(p.cx, glassTop(p), p.cz, undefined, p.s / PANE, 1));
  }
  const glassMat = new THREE.MeshBasicMaterial({ map: glassTex, transparent: true, depthWrite: false });
  const glass = new THREE.Mesh(gb.build(), glassMat);
  glass.name = 'glass';
  glass.renderOrder = 6;

  // ---------- near-side shell: plain translucent outer faces, no texture, no text ----------
  const sb = new MeshBuilder({ color: 4 });
  const shLo: Col = [0.72, 0.8, 0.9, 0.2];
  const shHi: Col = [0.8, 0.87, 0.95, 0.42];
  const edge: Col = [0.8, 0.9, 1.0, 0.3];
  for (let i = 0; i < bs.length - 1; i++) {
    const [px, pz] = pt(bs[i], 0.11);
    const [qx, qz] = pt(bs[i + 1], 0.11);
    sb.wall(qx, qz, px, pz, 0, H, shLo, shHi);
    const tp = glassTop(bs[i]);
    const tq = glassTop(bs[i + 1]);
    sb.quadI(sb.v(qx, tq - 0.05, qz, edge), sb.v(px, tp - 0.05, pz, edge), sb.v(px, tp, pz, edge), sb.v(qx, tq, qz, edge));
  }
  const shellMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  const shell = new THREE.Mesh(sb.build(), shellMat);
  shell.name = 'near-shell';
  shell.renderOrder = 7;

  // ---------- stands ----------
  const ss = makeStations(8, true);
  const st = new MeshBuilder({ color: 3 });
  const cTread = lin(0x1c222d);
  const cRiser = lin(0x12171f);
  const cStairT = lin(0x5d6676);
  const cStairR = lin(0x3b4352);
  const cFascia = lin(0x26334a);
  const cFasciaTop = lin(0x34445f);
  const cRail = lin(0xb4bfcc);
  const cTier = lin(teams[0].kit.jersey, 0.7);
  const seats: Seat[] = [];
  let section = 0;
  for (let j = 0; j < ss.length - 1; j++) {
    const p = ss[j];
    const q = ss[j + 1];
    if (!p.aisle) section++;
    for (let i = 0; i < ROWS; i++) {
      const o0 = rowOff(i) - 0.42;
      const o1 = (i + 1 < ROWS ? rowOff(i + 1) : rowOff(i) + ROW_D) - 0.42;
      const y = rowY(i);
      const yPrev = i === 0 ? 0 : rowY(i - 1);
      const [px0, pz0] = pt(p, o0);
      const [qx0, qz0] = pt(q, o0);
      const [px1, pz1] = pt(p, o1);
      const [qx1, qz1] = pt(q, o1);
      if (i === 0) st.wall(px0, pz0, qx0, qz0, 0, y, cFascia, cFasciaTop);
      else if (i === TIER_ROW) st.wall(px0, pz0, qx0, qz0, yPrev, y, cTier, cTier);
      else st.wall(px0, pz0, qx0, qz0, yPrev, y, p.aisle ? cStairR : cRiser);
      st.quad([px0, y, pz0], [qx0, y, qz0], [qx1, y, qz1], [px1, y, pz1], p.aisle ? cStairT : cTread);
      if ((i === 0 || i === TIER_ROW) && !p.aisle) {
        // railing bar in front of the first row of each tier
        const [rpx, rpz] = pt(p, o0 - 0.03);
        const [rqx, rqz] = pt(q, o0 - 0.03);
        st.wall(rpx, rpz, rqx, rqz, y + 0.4, y + 0.47, cRail);
      }
      if (p.aisle) continue;
      const [sx0, sz0] = pt(p, rowOff(i));
      const [sx1, sz1] = pt(q, rowOff(i));
      const len = Math.hypot(sx1 - sx0, sz1 - sz0);
      const n = Math.floor(len / 0.56);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        seats.push({ x: sx0 + (sx1 - sx0) * t, y, z: sz0 + (sz1 - sz0) * t, row: i, section, bench: -1 });
      }
    }
    // dark wall above the last row
    const oTop = rowOff(ROWS - 1) + ROW_D - 0.42;
    const [wx0, wz0] = pt(p, oTop);
    const [wx1, wz1] = pt(q, oTop);
    st.wall(wx0, wz0, wx1, wz1, rowY(ROWS - 1), 21, lin(0x0b0f16), lin(0x030406));
  }

  // benches (far side, -z) and penalty boxes with the scorer's table (+z)
  const b = RINK.halfW;
  const cFloor = lin(0x39424f);
  const cWood = lin(0x7a5a38);
  const cPart = lin(0xc9d0d8);
  const bench = (x0: number, x1: number, zs: 1 | -1, kind: 0 | 1 | 2, seat: Col): void => {
    const za = zs * (b + 0.16);
    const zb = zs * (b + 1.76);
    const z0 = Math.min(za, zb);
    const z1 = Math.max(za, zb);
    st.box(x0, 0, z0, x1, 0.22, z1, cFloor);
    const sa = zs * (b + 1.12);
    const sbz = zs * (b + 1.5);
    st.box(x0 + 0.25, 0.22, Math.min(sa, sbz), x1 - 0.25, 0.62, Math.max(sa, sbz), seat);
    st.box(x0 - 0.05, 0, z0, x0 + 0.05, 1.45, z1, cPart);
    st.box(x1 - 0.05, 0, z0, x1 + 0.05, 1.45, z1, cPart);
    const n = kind === 2 ? 3 : Math.floor((x1 - x0 - 0.9) / 0.66);
    for (let k = 0; k < n; k++) {
      const x = kind === 2 ? x0 + ((k + 0.5) * (x1 - x0)) / n : x0 + 0.6 + k * 0.66;
      seats.push({ x, y: 0.5, z: zs * (b + 1.3), row: 0, section: 0, bench: kind });
    }
  };
  bench(-10.6, -2.2, -1, 0, lin(teams[0].kit.jersey));
  bench(2.2, 10.6, -1, 1, lin(teams[1].kit.jersey));
  bench(-5.6, -1.5, 1, 2, cWood);
  bench(1.5, 5.6, 1, 2, cWood);
  st.box(-1.3, 0, b + 0.5, 1.3, 0.95, b + 1.1, lin(0x1b2230), lin(0xdfe4ea)); // scorer's table

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), NEAR_CLIP_Z);
  const structureMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, clippingPlanes: [clipPlane] });
  const structure = new THREE.Mesh(st.build(), structureMat);
  structure.name = 'stands';

  // ---------- floor, trusses, cables ----------
  const fb = new MeshBuilder({ color: 3 });
  fb.floor(-75, -60, 75, 60, -0.02, lin(0x1a202a));
  const cTruss = lin(0x1c2028);
  for (const z of [-9, -3, 3, 9]) fb.box(-28, RIG_Y + 0.05, z - 0.25, 28, RIG_Y + 0.5, z + 0.25, cTruss);
  for (const x of [-26, -13, 0, 13, 26]) fb.box(x - 0.2, RIG_Y + 0.5, -11, x + 0.2, RIG_Y + 0.9, 11, cTruss);
  for (const [cx, cz] of [[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6]]) fb.box(cx - 0.04, 14.5, cz - 0.04, cx + 0.04, RIG_Y + 0.5, cz + 0.04, lin(0x30343c));
  const fixedMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const fixed = new THREE.Mesh(fb.build(), fixedMat);
  fixed.name = 'floor-rig';

  // ---------- light fixtures and cube body ----------
  const eb = new MeshBuilder({ color: 3 });
  const cLamp: Col = [3.4, 3.3, 3.1];
  for (const z of [-9, -3, 3, 9]) for (let x = -26; x <= 26.01; x += 4) eb.ceiling(x - 0.8, z - 0.3, x + 0.8, z + 0.3, RIG_Y, cLamp);
  const cCube = lin(0x0c1018);
  eb.box(-3.3, 10.9, -3.3, 3.3, 14.5, 3.3, cCube);
  eb.ceiling(-3.3, -3.3, 3.3, 3.3, 10.9, cCube);
  eb.ceiling(-2.2, -2.2, 2.2, 2.2, 10.89, [1.6, 1.7, 1.9]);
  const emissiveMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const emissive = new THREE.Mesh(eb.build(), emissiveMat);
  emissive.name = 'rig-lights';
  emissive.layers.enable(reflectLayer);

  // ---------- cube faces and LED ribbon ----------
  const screen = makeScreenTexture(teams);
  const cb = new MeshBuilder({ uv: true });
  const u0 = SCORE_RECT.x / SCREEN_W + 0.002;
  const u1 = (SCORE_RECT.x + SCORE_RECT.w) / SCREEN_W - 0.002;
  const v1 = 1 - SCORE_RECT.y / SCREEN_H - 0.004;
  const v0 = 1 - (SCORE_RECT.y + SCORE_RECT.h) / SCREEN_H + 0.004;
  const face = (px: number, pz: number, qx: number, qz: number): void => {
    cb.quadI(cb.v(px, 11.55, pz, undefined, u0, v0), cb.v(qx, 11.55, qz, undefined, u1, v0), cb.v(qx, 13.75, qz, undefined, u1, v1), cb.v(px, 13.75, pz, undefined, u0, v1));
  };
  face(-2.95, 3.32, 2.95, 3.32);
  face(2.95, -3.32, -2.95, -3.32);
  face(3.32, 2.95, 3.32, -2.95);
  face(-3.32, -2.95, -3.32, 2.95);
  const rs = makeStations(8, false);
  const rOff = rowOff(ROWS - 1) + ROW_D - 0.5;
  const rv0 = 1 - (RIBBON_RECT.y + RIBBON_RECT.h) / SCREEN_H + 0.006;
  const rv1 = 1 - RIBBON_RECT.y / SCREEN_H - 0.006;
  const rPeriod = rs[rs.length - 1].s / 8;
  for (let i = 0; i < rs.length - 1; i++) {
    const [px, pz] = pt(rs[i], rOff);
    const [qx, qz] = pt(rs[i + 1], rOff);
    const up = rs[i].s / rPeriod;
    const uq = rs[i + 1].s / rPeriod;
    cb.quadI(cb.v(px, 11.4, pz, undefined, up, rv0), cb.v(qx, 11.4, qz, undefined, uq, rv0), cb.v(qx, 12.3, qz, undefined, uq, rv1), cb.v(px, 12.3, pz, undefined, up, rv1));
  }
  const screenMat = new THREE.MeshBasicMaterial({ map: screen.texture });
  const screens = new THREE.Mesh(cb.build(), screenMat);
  screens.name = 'screens';
  // not mirrored in the ice: the ribbon would lay a blurred band across the whole sheet

  // ---------- goals ----------
  const gf = new MeshBuilder({ color: 3, normals: true });
  const nb = new MeshBuilder({ uv: true });
  const cRed = lin(0xd31226);
  const hw = RINK.goalW / 2;
  const GH = RINK.goalH;
  const NET = 1 / 0.11;
  for (const sx of [-1, 1]) {
    const x0 = sx * RINK.goalLineX;
    const xT = x0 + sx * 0.5;
    const xB = x0 + sx * RINK.goalD;
    const zt = hw * 0.9;
    const zb = hw * 0.8;
    const R = 0.04;
    gf.cyl(x0, 0, -hw, x0, GH, -hw, R, cRed);
    gf.cyl(x0, 0, hw, x0, GH, hw, R, cRed);
    gf.cyl(x0, GH, -hw - R, x0, GH, hw + R, R, cRed);
    for (const sz of [-1, 1]) {
      gf.cyl(x0, GH, sz * hw, xT, GH, sz * zt, 0.025, cRed);
      gf.cyl(x0, 0.03, sz * hw, xB, 0.03, sz * zb, 0.03, cRed);
      gf.cyl(xT, GH, sz * zt, xB, 0.03, sz * zb, 0.022, cRed);
      nb.quadI(nb.v(x0, 0, sz * hw, undefined, x0 * NET, 0), nb.v(xB, 0, sz * zb, undefined, xB * NET, 0), nb.v(xT, GH, sz * zt, undefined, xT * NET, GH * NET), nb.v(x0, GH, sz * hw, undefined, x0 * NET, GH * NET));
    }
    gf.cyl(xT, GH, -zt, xT, GH, zt, 0.025, cRed);
    gf.cyl(xB, 0.03, -zb, xB, 0.03, zb, 0.03, cRed);
    nb.quadI(nb.v(x0, GH, -hw, undefined, -hw * NET, x0 * NET), nb.v(x0, GH, hw, undefined, hw * NET, x0 * NET), nb.v(xT, GH, zt, undefined, zt * NET, xT * NET), nb.v(xT, GH, -zt, undefined, -zt * NET, xT * NET));
    nb.quadI(nb.v(xT, GH, -zt, undefined, -zt * NET, GH * NET), nb.v(xT, GH, zt, undefined, zt * NET, GH * NET), nb.v(xB, 0, zb, undefined, zb * NET, 0), nb.v(xB, 0, -zb, undefined, -zb * NET, 0));
  }
  const goalMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const goals = new THREE.Mesh(gf.build(), goalMat);
  goals.name = 'goals';
  goals.castShadow = true;
  goals.layers.enable(reflectLayer);
  const netTex = makeNetTexture();
  const netMat = new THREE.MeshBasicMaterial({ map: netTex, color: 0xf4f6fa, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const nets = new THREE.Mesh(nb.build(), netMat);
  nets.name = 'nets';
  nets.renderOrder = 4;

  void rnd;
  void BOARD_PANELS;

  const meshes = [boards, glass, shell, structure, fixed, emissive, screens, goals, nets];
  return {
    boards,
    glass,
    shell,
    structure,
    fixed,
    emissive,
    screens,
    goals,
    nets,
    seats,
    clipPlane,
    screen,
    dispose(): void {
      for (const m of meshes) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
      boardTex.dispose();
      glassTex.dispose();
      netTex.dispose();
      screen.texture.dispose();
    },
  };
}
