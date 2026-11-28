/**
 * Shared helpers of the stage packages (arena, ice, crowd, camera): seeded random numbers, Canvas2D textures,
 * a small geometry builder and the rink outline as "stations" that can be offset outwards.
 */
import * as THREE from 'three';
import { RINK } from '../../shared/rink';

export type Col = ArrayLike<number>;

/** Deterministic random numbers in [0, 1). */
export function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const tmpColor = new THREE.Color();

/** sRGB colour (hex number or CSS string) -> linear RGB triple, optionally scaled. */
export function lin(color: number | string, mul = 1): [number, number, number] {
  tmpColor.set(color);
  return [tmpColor.r * mul, tmpColor.g * mul, tmpColor.b * mul];
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function smoothstep(a: number, b: number, v: number): number {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

export interface CanvasTexOptions {
  srgb?: boolean;
  repeatS?: boolean;
  repeatT?: boolean;
  anisotropy?: number;
}

export function canvasTexture(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
  opts: CanvasTexOptions = {},
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) throw new Error('Canvas2D ist nicht verfuegbar');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (opts.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeatS) t.wrapS = THREE.RepeatWrapping;
  if (opts.repeatT) t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = opts.anisotropy ?? 4;
  return t;
}

/**
 * Accumulates indexed triangles with optional vertex colours (3 or 4 components) and UVs.
 * Winding convention: a quad (a, b, c, d) is front-facing when the corners run counter-clockwise for the viewer.
 */
export class MeshBuilder {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  private readonly uvs: number[] = [];
  private readonly idx: number[] = [];
  private n = 0;

  constructor(private readonly opts: { color?: 3 | 4; uv?: boolean; normals?: boolean } = {}) {}

  v(x: number, y: number, z: number, c?: Col, u = 0, w = 0): number {
    this.pos.push(x, y, z);
    if (this.opts.color) {
      const k = c ?? [1, 1, 1, 1];
      this.col.push(k[0], k[1], k[2]);
      if (this.opts.color === 4) this.col.push(k.length > 3 ? k[3] : 1);
    }
    if (this.opts.uv) this.uvs.push(u, w);
    return this.n++;
  }

  tri(a: number, b: number, c: number): void {
    this.idx.push(a, b, c);
  }

  quadI(a: number, b: number, c: number, d: number): void {
    this.idx.push(a, b, c, a, c, d);
  }

  /** Quad from four corner points (counter-clockwise seen from the front), one colour. */
  quad(p0: Col, p1: Col, p2: Col, p3: Col, c?: Col): void {
    this.quadI(this.v(p0[0], p0[1], p0[2], c), this.v(p1[0], p1[1], p1[2], c), this.v(p2[0], p2[1], p2[2], c), this.v(p3[0], p3[1], p3[2], c));
  }

  /**
   * Vertical wall from (px, pz) to (qx, qz). Front-facing for a viewer who sees p on the left and q on the right.
   * cTop defaults to c (vertical gradient otherwise).
   */
  wall(px: number, pz: number, qx: number, qz: number, y0: number, y1: number, c?: Col, cTop?: Col): void {
    const t = cTop ?? c;
    this.quadI(this.v(px, y0, pz, c), this.v(qx, y0, qz, c), this.v(qx, y1, qz, t), this.v(px, y1, pz, t));
  }

  /** Horizontal quad facing up, axis-aligned. */
  floor(x0: number, z0: number, x1: number, z1: number, y: number, c?: Col): void {
    this.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], c);
  }

  /** Horizontal quad facing down, axis-aligned. */
  ceiling(x0: number, z0: number, x1: number, z1: number, y: number, c?: Col): void {
    this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], c);
  }

  /** Axis-aligned box without a bottom, faces outwards. Side faces along x are darkened a little for form. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: Col, cTop?: Col): void {
    const d: Col = [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, c.length > 3 ? c[3] : 1];
    this.floor(x0, z0, x1, z1, y1, cTop ?? c);
    this.wall(x0, z1, x1, z1, y0, y1, c);
    this.wall(x1, z0, x0, z0, y0, y1, c);
    this.wall(x1, z1, x1, z0, y0, y1, d);
    this.wall(x0, z0, x0, z1, y0, y1, d);
  }

  /** Open tube between two points. */
  cyl(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, c: Col, seg = 6): void {
    const d = new THREE.Vector3(bx - ax, by - ay, bz - az);
    const dn = d.clone().normalize();
    const h = Math.abs(dn.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const u = new THREE.Vector3().crossVectors(h, dn).normalize();
    const w = new THREE.Vector3().crossVectors(dn, u).normalize();
    const base = this.n;
    for (let i = 0; i <= seg; i++) {
      const t = (i / seg) * Math.PI * 2;
      const ox = (u.x * Math.cos(t) + w.x * Math.sin(t)) * r;
      const oy = (u.y * Math.cos(t) + w.y * Math.sin(t)) * r;
      const oz = (u.z * Math.cos(t) + w.z * Math.sin(t)) * r;
      this.v(ax + ox, ay + oy, az + oz, c);
      this.v(bx + ox, by + oy, bz + oz, c);
    }
    for (let i = 0; i < seg; i++) {
      const k = base + i * 2;
      this.quadI(k, k + 2, k + 3, k + 1);
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    if (this.opts.color) g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, this.opts.color));
    if (this.opts.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    g.setIndex(this.idx);
    if (this.opts.normals) g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

/**
 * A point of the rink outline with its outward normal. The point at offset `off` (metres outside the boards) is
 * (cx + nx * off, cz + nz * off). `s` is the arc length along the boards (off = 0). `aisle` marks the segment
 * from this station to the next one as a stair aisle of the stands.
 */
export interface Station {
  cx: number;
  cz: number;
  nx: number;
  nz: number;
  s: number;
  aisle: boolean;
}

export const AISLE_HALF = 0.55;
const LONG_AISLES = [-21.2, -12.75, -4.25, 4.25, 12.75, 21.2];
const SHORT_AISLES = [-2.9, 2.9];
const CORNER_AISLE_FRAC = 0.045;

/**
 * Rink outline as a closed list (last station = first station, s = perimeter). Order as seen from inside the rink:
 * left to right, i.e. along the far side (-z) the list runs towards +x.
 */
export function makeStations(cornerSegs: number, withAisles: boolean): Station[] {
  const a = RINK.halfL;
  const b = RINK.halfW;
  const R = RINK.cornerR;
  const res: Station[] = [];
  let s = 0;
  const push = (cx: number, cz: number, nx: number, nz: number, aisle: boolean): void => {
    if (res.length) {
      const p = res[res.length - 1];
      s += Math.hypot(cx - p.cx, cz - p.cz);
    }
    res.push({ cx, cz, nx, nz, s, aisle });
  };
  const corners: Array<[number, number, number]> = [
    [a - R, b - R, 0],
    [-(a - R), b - R, Math.PI / 2],
    [-(a - R), -(b - R), Math.PI],
    [a - R, -(b - R), 1.5 * Math.PI],
  ];
  // straights after each corner: start point, direction, normal, length, aisle centres measured from the start
  const straights: Array<{ x: number; z: number; dx: number; dz: number; nx: number; nz: number; len: number; long: boolean }> = [
    { x: a - R, z: b, dx: -1, dz: 0, nx: 0, nz: 1, len: 2 * (a - R), long: true },
    { x: -a, z: b - R, dx: 0, dz: -1, nx: -1, nz: 0, len: 2 * (b - R), long: false },
    { x: -(a - R), z: -b, dx: 1, dz: 0, nx: 0, nz: -1, len: 2 * (a - R), long: true },
    { x: a, z: -(b - R), dx: 0, dz: 1, nx: 1, nz: 0, len: 2 * (b - R), long: false },
  ];
  for (let k = 0; k < 4; k++) {
    const [ccx, ccz, a0] = corners[k];
    const fr: number[] = [];
    for (let i = 0; i <= cornerSegs; i++) fr.push(i / cornerSegs);
    if (withAisles) fr.push(0.5 - CORNER_AISLE_FRAC, 0.5 + CORNER_AISLE_FRAC);
    fr.sort((p, q) => p - q);
    const fu = fr.filter((f, i) => i === 0 || f - fr[i - 1] > 1e-6);
    for (let i = 0; i < fu.length; i++) {
      const t = a0 + (fu[i] * Math.PI) / 2;
      const mid = i + 1 < fu.length ? (fu[i] + fu[i + 1]) / 2 : 2;
      const aisle = withAisles && Math.abs(mid - 0.5) < CORNER_AISLE_FRAC;
      push(ccx + Math.cos(t) * R, ccz + Math.sin(t) * R, Math.cos(t), Math.sin(t), aisle);
    }
    const st = straights[k];
    if (withAisles) {
      const centres = (st.long ? LONG_AISLES : SHORT_AISLES).map((c) => st.len / 2 + c);
      for (const c of centres) {
        res[res.length - 1].aisle = false;
        push(st.x + st.dx * (c - AISLE_HALF), st.z + st.dz * (c - AISLE_HALF), st.nx, st.nz, true);
        push(st.x + st.dx * (c + AISLE_HALF), st.z + st.dz * (c + AISLE_HALF), st.nx, st.nz, false);
      }
    }
  }
  const f = res[0];
  push(f.cx, f.cz, f.nx, f.nz, false);
  return res;
}
