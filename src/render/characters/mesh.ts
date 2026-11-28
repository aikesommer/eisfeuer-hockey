/**
 * Procedural player mesh: every body part is a generalized cylinder lofted from superellipse rings in the
 * bind pose, with two-bone skin weights per ring. Rigid gear (helmet, gloves, skates, stick, goalie gear)
 * is lofted the same way with single-bone weights. One geometry, one draw call per player.
 */
import { B, D, REST } from '../anim/rig';
import { ATLAS, CELL, swatch, type Rect } from './kit';

const TAU = Math.PI * 2;

export interface Ring {
  /** position along the chain axis */
  y: number;
  rx: number;
  /** front radius (and back radius unless rzB is given) */
  rz: number;
  rzB?: number;
  cx?: number;
  cz?: number;
  /** superellipse exponent: 2 = ellipse, larger = boxier */
  e?: number;
  /** texture v inside the region, 0..1 */
  v?: number;
  b: number;
  b2?: number;
  w2?: number;
}

export interface UV {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

type XF = (p: number[]) => void;

interface LoftOpts {
  capA?: number;
  capB?: number;
  aOff?: number;
  arc?: [number, number];
  xf?: XF;
  e?: number;
}

export const uvCell = (r: Rect, inset = 2): UV => ({
  u0: (r.x + inset) / ATLAS,
  u1: (r.x + r.w - inset) / ATLAS,
  v0: (r.y + inset) / ATLAS,
  v1: (r.y + r.h - inset) / ATLAS,
});
const uvPoint = (r: Rect): UV => {
  const u = (r.x + r.w / 2) / ATLAS;
  const v = (r.y + r.h / 2) / ATLAS;
  return { u0: u, u1: u, v0: v, v1: v };
};

class Builder {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  si: number[] = [];
  sw: number[] = [];
  idx: number[] = [];

  get count(): number {
    return this.pos.length / 3;
  }

  loft(rings: Ring[], radial: number, uv: UV, o: LoftOpts = {}): void {
    const start = this.count;
    const cols = radial + 1;
    const rows = rings.length;
    const closed = !o.arc;
    const cen: number[] = [];
    const p = [0, 0, 0];
    for (let i = 0; i < rows; i++) {
      const r = rings[i];
      const ex = 2 / (r.e ?? o.e ?? 2);
      p[0] = r.cx ?? 0;
      p[1] = r.y;
      p[2] = r.cz ?? 0;
      o.xf?.(p);
      cen.push(p[0], p[1], p[2]);
      const v = uv.v0 + (uv.v1 - uv.v0) * (r.v ?? i / (rows - 1));
      const w2 = r.b2 === undefined ? 0 : (r.w2 ?? 0.5);
      for (let j = 0; j < cols; j++) {
        const t = j / radial;
        const a = o.arc ? o.arc[0] + (o.arc[1] - o.arc[0]) * t : (o.aOff ?? 0) + t * TAU;
        const c = Math.cos(a);
        const s = Math.sin(a);
        p[0] = (r.cx ?? 0) - r.rx * Math.sign(c) * Math.pow(Math.abs(c), ex);
        p[1] = r.y;
        p[2] = (r.cz ?? 0) + (s >= 0 ? r.rz : (r.rzB ?? r.rz)) * Math.sign(s) * Math.pow(Math.abs(s), ex);
        o.xf?.(p);
        this.pos.push(p[0], p[1], p[2]);
        this.nor.push(0, 0, 0);
        this.uv.push(uv.u0 + (uv.u1 - uv.u0) * t, v);
        this.si.push(r.b, r.b2 ?? r.b, 0, 0);
        this.sw.push(1 - w2, w2, 0, 0);
      }
    }
    const P = this.pos;
    const N = this.nor;
    const at = (i: number, j: number): number => (start + i * cols + j) * 3;
    let sign = 0;
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        let jm = j - 1;
        let jp = j + 1;
        if (closed) {
          if (j === 0) jm = radial - 1;
          if (j === radial) jp = 1;
        } else {
          jm = Math.max(jm, 0);
          jp = Math.min(jp, radial);
        }
        const a0 = at(i, jm);
        const a1 = at(i, jp);
        const b0 = at(Math.max(i - 1, 0), j);
        const b1 = at(Math.min(i + 1, rows - 1), j);
        const q = at(i, j);
        const ux = P[a1] - P[a0];
        const uy = P[a1 + 1] - P[a0 + 1];
        const uz = P[a1 + 2] - P[a0 + 2];
        const vx = P[b1] - P[b0];
        const vy = P[b1 + 1] - P[b0 + 1];
        const vz = P[b1 + 2] - P[b0 + 2];
        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nz = ux * vy - uy * vx;
        N[q] = nx;
        N[q + 1] = ny;
        N[q + 2] = nz;
        sign += nx * (P[q] - cen[i * 3]) + ny * (P[q + 1] - cen[i * 3 + 1]) + nz * (P[q + 2] - cen[i * 3 + 2]);
      }
    }
    const f = sign >= 0 ? 1 : -1;
    const ax = cen[(rows - 1) * 3] - cen[0];
    const ay = cen[(rows - 1) * 3 + 1] - cen[1];
    const az = cen[(rows - 1) * 3 + 2] - cen[2];
    const al = Math.hypot(ax, ay, az) || 1;
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const q = at(i, j);
        let nx = N[q] * f;
        let ny = N[q + 1] * f;
        let nz = N[q + 2] * f;
        let l = Math.hypot(nx, ny, nz);
        if (l < 1e-12) {
          nx = P[q] - cen[i * 3];
          ny = P[q + 1] - cen[i * 3 + 1];
          nz = P[q + 2] - cen[i * 3 + 2];
          l = Math.hypot(nx, ny, nz) || 1;
        }
        N[q] = nx / l;
        N[q + 1] = ny / l;
        N[q + 2] = nz / l;
      }
    }
    for (let i = 0; i < rows - 1; i++) {
      for (let j = 0; j < radial; j++) {
        const q00 = start + i * cols + j;
        const q01 = q00 + 1;
        const q10 = q00 + cols;
        const q11 = q10 + 1;
        if (f > 0) this.idx.push(q00, q01, q10, q01, q11, q10);
        else this.idx.push(q00, q10, q01, q01, q10, q11);
      }
    }
    const cap = (row: number, bulge: number, dir: number): void => {
      const r = rings[row];
      const pole = this.count;
      this.pos.push(
        cen[row * 3] + (ax / al) * bulge * dir,
        cen[row * 3 + 1] + (ay / al) * bulge * dir,
        cen[row * 3 + 2] + (az / al) * bulge * dir,
      );
      this.nor.push((ax / al) * dir, (ay / al) * dir, (az / al) * dir);
      const q = (start + row * cols) * 2;
      this.uv.push((uv.u0 + uv.u1) / 2, this.uv[q + 1]);
      const w2 = r.b2 === undefined ? 0 : (r.w2 ?? 0.5);
      this.si.push(r.b, r.b2 ?? r.b, 0, 0);
      this.sw.push(1 - w2, w2, 0, 0);
      for (let j = 0; j < radial; j++) {
        const a = start + row * cols + j;
        if (dir * f > 0) this.idx.push(pole, a, a + 1);
        else this.idx.push(pole, a + 1, a);
      }
    };
    if (o.capA !== undefined) cap(0, o.capA, -1);
    if (o.capB !== undefined) cap(rows - 1, o.capB, 1);
  }
}

const move =
  (ox: number, oy: number, oz: number): XF =>
  (p) => {
    p[0] += ox;
    p[1] += oy;
    p[2] += oz;
  };
/** chain axis (ring y) -> world z, ring z -> world y; used for boots and blades that lie along the foot */
const alongZ =
  (ox: number, oy: number, oz: number): XF =>
  (p) => {
    const y = p[1];
    p[0] += ox;
    p[1] = p[2] + oy;
    p[2] = y + oz;
  };

export interface FigureGeometry {
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  skinIndex: Uint16Array;
  skinWeight: Float32Array;
  index: Uint16Array;
  /** vertex range of the jersey body; its uv is normalised (0..1) and must be mapped to the player's torso cell */
  torso: [number, number];
  triangles: number;
}

/**
 * @param goalie  build the goalie variant
 * @param glove   goalie only: side of the catching glove (+1 = left hand)
 */
export function buildFigure(goalie: boolean, glove: 1 | -1): FigureGeometry {
  const g = new Builder();
  const k = goalie ? 1.15 : 1;
  const ka = goalie ? 1.14 : 1;
  const SW = {
    pants: uvPoint(swatch('pants')),
    skin: uvPoint(swatch('skin')),
    visor: uvPoint(swatch('visor')),
    boot: uvPoint(swatch('boot')),
    holder: uvPoint(swatch('holder')),
    steel: uvPoint(swatch('steel')),
    tape: uvPoint(swatch('tape')),
    white: uvPoint(swatch('white')),
    helmet: uvPoint(swatch('helmet')),
  };

  // ---- jersey body (uv normalised; v = 0 collar, 1 hem; u: right side 0, front 0.25, left 0.5, back 0.75)
  const t0 = g.count;
  g.loft(
    [
      { y: 0.94, rx: 0.232 * k, rz: 0.19 * k, rzB: 0.19 * k, v: 1, b: B.HIPS },
      { y: 1.03, rx: 0.222 * k, rz: 0.176 * k, rzB: 0.178 * k, v: 0.86, b: B.HIPS },
      { y: 1.12, rx: 0.202 * k, rz: 0.152 * k, rzB: 0.152 * k, v: 0.7, b: B.HIPS, b2: B.SPINE, w2: 0.45 },
      { y: 1.22, rx: 0.206 * k, rz: 0.156 * k, rzB: 0.15 * k, v: 0.55, b: B.SPINE, b2: B.CHEST, w2: 0.35 },
      { y: 1.33, rx: 0.226 * k, rz: 0.17 * k, rzB: 0.16 * k, v: 0.38, b: B.CHEST, b2: B.SPINE, w2: 0.3 },
      { y: 1.43, rx: 0.266 * k, rz: 0.174 * k, rzB: 0.166 * k, v: 0.23, b: B.CHEST },
      { y: 1.52, rx: 0.3 * k, rz: 0.152 * k, rzB: 0.152 * k, e: 2.5, v: 0.11, b: B.CHEST },
      { y: 1.578, rx: 0.212 * k, rz: 0.116 * k, rzB: 0.122 * k, v: 0.045, b: B.CHEST },
      { y: 1.612, rx: 0.086, rz: 0.086, v: 0, b: B.CHEST, b2: B.NECK, w2: 0.4 },
    ],
    20,
    { u0: 0, u1: 1, v0: 0, v1: 1 },
    { capA: -0.03, capB: 0 },
  );
  const t1 = g.count;
  // drape: the front of the hem follows the thighs so it rides over them instead of cutting through
  for (let ring = 0; ring < 2; ring++) {
    for (let j = 0; j <= 20; j++) {
      const q = t0 + ring * 21 + j;
      const x = g.pos[q * 3];
      const z = g.pos[q * 3 + 2];
      if (z <= 0) continue;
      const wt = (ring === 0 ? 0.6 : 0.3) * Math.min(1, z / 0.12);
      const wl = Math.min(1, Math.max(0, 0.5 + x / 0.16));
      g.si[q * 4] = B.HIPS;
      g.si[q * 4 + 1] = B.THIGH;
      g.si[q * 4 + 2] = B.THIGH + 1;
      g.sw[q * 4] = 1 - wt;
      g.sw[q * 4 + 1] = wt * wl;
      g.sw[q * 4 + 2] = wt * (1 - wl);
    }
  }

  // ---- pants: pelvis shell and two thigh shells that end above the knee
  g.loft(
    [
      { y: 0.845, rx: 0.12, rz: 0.11, b: B.HIPS },
      { y: 0.89, rx: 0.19, rz: 0.15, b: B.HIPS },
      { y: 0.96, rx: 0.208, rz: 0.16, b: B.HIPS },
      { y: 1.05, rx: 0.202, rz: 0.155, b: B.HIPS },
      { y: 1.13, rx: 0.185, rz: 0.14, b: B.HIPS },
    ],
    14,
    SW.pants,
    { capA: 0.02, capB: 0 },
  );
  for (let s = 0; s < 2; s++) {
    const sd = s === 0 ? 1 : -1;
    const TH = B.THIGH + s;
    const SH = B.SHIN + s;
    const FT = B.FOOT + s;
    g.loft(
      [
        { y: 0.662, cx: sd * 0.11, rx: 0.082, rz: 0.088, b: TH },
        { y: 0.666, cx: sd * 0.111, rx: 0.114, rz: 0.124, b: TH },
        { y: 0.71, cx: sd * 0.112, rx: 0.118, rz: 0.128, b: TH },
        { y: 0.81, cx: sd * 0.116, rx: 0.123, rz: 0.134, b: TH },
        { y: 0.91, cx: sd * 0.114, rx: 0.118, rz: 0.126, b: TH, b2: B.HIPS, w2: 0.3 },
        { y: 1.0, cx: sd * 0.106, rx: 0.1, rz: 0.104, b: TH, b2: B.HIPS, w2: 0.6 },
      ],
      12,
      SW.pants,
      { capA: 0, capB: 0.02 },
    );
    // sock over the shin guard, knee cap bulge in front
    g.loft(
      [
        { y: 0.74, cx: sd * 0.108, rx: 0.078, rz: 0.082, v: 0, b: TH },
        { y: 0.66, cx: sd * 0.108, rx: 0.08, rz: 0.086, v: 0.14, b: TH },
        { y: 0.625, cx: sd * 0.107, rx: 0.082, rz: 0.094, rzB: 0.08, v: 0.2, b: TH, b2: SH, w2: 0.25 },
        { y: 0.59, cx: sd * 0.106, rx: 0.083, rz: 0.102, rzB: 0.076, v: 0.26, b: TH, b2: SH, w2: 0.5 },
        { y: 0.555, cx: sd * 0.106, rx: 0.08, rz: 0.096, rzB: 0.078, v: 0.33, b: SH, b2: TH, w2: 0.25 },
        { y: 0.48, cx: sd * 0.105, rx: 0.075, rz: 0.082, rzB: 0.086, v: 0.5, b: SH },
        { y: 0.36, cx: sd * 0.105, rx: 0.064, rz: 0.07, rzB: 0.07, v: 0.72, b: SH },
        { y: 0.26, cx: sd * 0.105, rx: 0.053, rz: 0.058, v: 0.92, b: SH },
        { y: 0.215, cx: sd * 0.105, rx: 0.05, rz: 0.055, v: 1, b: SH, b2: FT, w2: 0.3 },
      ],
      10,
      uvCell(CELL.sock),
      { capA: 0, capB: 0 },
    );
    // skate: boot, ankle cuff, holder, blade (foot bone at the ankle; blade bottom 0.15 below it)
    const fx = REST[FT * 3];
    const fy = REST[FT * 3 + 1];
    g.loft(
      [
        { y: -0.108, cz: -0.048, rx: 0.03, rz: 0.034, b: FT },
        { y: -0.075, cz: -0.036, rx: 0.044, rz: 0.052, b: FT },
        { y: 0.0, cz: -0.028, rx: 0.048, rz: 0.06, b: FT },
        { y: 0.07, cz: -0.046, rx: 0.049, rz: 0.042, b: FT },
        { y: 0.14, cz: -0.056, rx: 0.046, rz: 0.032, b: FT },
        { y: 0.176, cz: -0.06, rx: 0.032, rz: 0.024, b: FT },
      ],
      8,
      SW.boot,
      { capA: 0.012, capB: 0.012, e: 2.8, xf: alongZ(fx, fy, 0) },
    );
    g.loft(
      [
        { y: -0.03, cz: 0.0, rx: 0.046, rz: 0.058, b: FT },
        { y: 0.05, cz: 0.004, rx: 0.046, rz: 0.056, b: FT },
        { y: 0.108, cz: 0.006, rx: 0.049, rz: 0.058, b: FT },
      ],
      8,
      SW.boot,
      { capB: 0, xf: move(fx, fy, 0) },
    );
    g.loft(
      [
        { y: -0.112, cz: -0.097, rx: 0.01, rz: 0.011, b: FT },
        { y: -0.075, cz: -0.106, rx: 0.012, rz: 0.021, b: FT },
        { y: 0.125, cz: -0.106, rx: 0.012, rz: 0.021, b: FT },
        { y: 0.16, cz: -0.097, rx: 0.01, rz: 0.011, b: FT },
      ],
      4,
      SW.holder,
      { capA: 0, capB: 0, aOff: Math.PI / 4, e: 30, xf: alongZ(fx, fy, 0) },
    );
    g.loft(
      [
        { y: -0.14, cz: -0.132, rx: 0.0024, rz: 0.006, b: FT },
        { y: -0.118, cz: -0.138, rx: 0.0024, rz: 0.0122, b: FT },
        { y: 0.135, cz: -0.138, rx: 0.0024, rz: 0.0122, b: FT },
        { y: 0.162, cz: -0.132, rx: 0.0024, rz: 0.006, b: FT },
      ],
      4,
      SW.steel,
      { capA: 0, capB: 0, aOff: Math.PI / 4, e: 30, xf: alongZ(fx, fy, 0) },
    );

    // ---- arm: loose sleeve with a shoulder cap and an elbow pad bulge at the back
    const UA = B.UARM + s;
    const FA = B.FARM + s;
    const CL = B.CLAV + s;
    const HD = B.HAND + s;
    const ax = sd * D.shX;
    g.loft(
      [
        { y: 0.975, cx: ax, rx: 0.06 * ka, rz: 0.062 * ka, v: 1, b: FA },
        { y: 1.0, cx: ax, rx: 0.065 * ka, rz: 0.067 * ka, v: 0.9, b: FA },
        { y: 1.08, cx: ax, rx: 0.07 * ka, rz: 0.073 * ka, v: 0.73, b: FA },
        { y: 1.17, cx: ax, rx: 0.074 * ka, rz: 0.073 * ka, rzB: 0.083 * ka, v: 0.58, b: FA, b2: UA, w2: 0.2 },
        { y: 1.22, cx: ax, rx: 0.076 * ka, rz: 0.073 * ka, rzB: 0.092 * ka, v: 0.5, b: FA, b2: UA, w2: 0.5 },
        { y: 1.27, cx: ax, rx: 0.075 * ka, rz: 0.075 * ka, rzB: 0.082 * ka, v: 0.43, b: UA, b2: FA, w2: 0.2 },
        { y: 1.37, cx: ax, rx: 0.081 * ka, rz: 0.086 * ka, v: 0.3, b: UA },
        { y: 1.47, cx: ax, rx: 0.095 * ka, rz: 0.1 * ka, v: 0.17, b: UA },
        { y: 1.55, cx: ax + sd * 0.004, rx: 0.098 * ka, rz: 0.106 * ka, v: 0.07, b: UA, b2: CL, w2: 0.4 },
        { y: 1.6, cx: ax - sd * 0.01, rx: 0.062 * ka, rz: 0.078 * ka, v: 0.0, b: UA, b2: CL, w2: 0.55 },
      ],
      10,
      uvCell(CELL.sleeve),
      { capA: 0, capB: 0.02 },
    );

    // ---- hands
    const hx = REST[HD * 3];
    const hy = REST[HD * 3 + 1];
    const isCatcher = goalie && sd === glove;
    const isBlocker = goalie && sd === -glove;
    // cuff (all variants)
    if (!isCatcher) {
      g.loft(
        [
          { y: -0.162, rx: 0.036, rz: 0.042, v: 1, b: HD },
          { y: -0.135, rx: 0.055, rz: 0.062, v: 0.86, b: HD },
          { y: -0.09, rx: 0.061, rz: 0.07, v: 0.66, b: HD },
          { y: -0.04, rx: 0.059, rz: 0.064, v: 0.46, b: HD },
          { y: -0.008, rx: 0.054, rz: 0.054, v: 0.34, b: HD },
          { y: 0.035, rx: 0.06, rz: 0.06, v: 0.2, b: HD, b2: FA, w2: 0.3 },
          { y: 0.085, rx: 0.07, rz: 0.071, v: 0.02, b: HD, b2: FA, w2: 0.5 },
        ],
        8,
        uvCell(CELL.glove),
        { capA: 0.014, capB: 0, e: 2.4, xf: move(hx, hy, 0) },
      );
      // thumb
      g.loft(
        [
          { y: -0.105, cz: 0.066, rx: 0.02, rz: 0.02, v: 0.8, b: HD },
          { y: -0.07, cz: 0.074, rx: 0.025, rz: 0.026, v: 0.6, b: HD },
          { y: -0.02, cz: 0.058, rx: 0.024, rz: 0.024, v: 0.4, b: HD },
        ],
        5,
        uvCell(CELL.glove),
        { capA: 0.012, capB: 0.008, xf: move(hx, hy, 0) },
      );
    }
    if (isBlocker) {
      // blocker board on the back of the stick hand
      g.loft(
        [
          { y: -0.26, cx: glove * 0.07, rx: 0.02, rz: 0.115, v: 0.95, b: HD },
          { y: -0.23, cx: glove * 0.074, rx: 0.024, rz: 0.125, v: 0.85, b: HD },
          { y: 0.1, cx: glove * 0.074, rx: 0.024, rz: 0.125, v: 0.2, b: HD },
          { y: 0.13, cx: glove * 0.07, rx: 0.02, rz: 0.115, v: 0.1, b: HD },
        ],
        4,
        { ...uvCell(CELL.pad), u0: (CELL.pad.x + CELL.pad.w * 0.02) / ATLAS, u1: (CELL.pad.x + CELL.pad.w * 0.98) / ATLAS },
        { capA: 0, capB: 0, aOff: Math.PI / 4, e: 30, xf: move(hx, hy, 0) },
      );
    }
    if (isCatcher) {
      // catching glove: a thick disc, pocket towards +z of the hand bone, plus a cuff
      g.loft(
        [
          { y: -0.04, cz: -0.07, rx: 0.085, rz: 0.1, b: HD },
          { y: -0.012, cz: -0.075, rx: 0.132, rz: 0.152, b: HD },
          { y: 0.036, cz: -0.075, rx: 0.136, rz: 0.156, b: HD },
          { y: 0.052, cz: -0.075, rx: 0.112, rz: 0.13, b: HD },
        ],
        10,
        SW.white,
        { capA: 0.012, capB: -0.02, xf: alongZ(hx, hy, 0) },
      );
      g.loft(
        [
          { y: -0.02, rx: 0.058, rz: 0.058, v: 0.34, b: HD },
          { y: 0.035, rx: 0.062, rz: 0.062, v: 0.2, b: HD, b2: FA, w2: 0.3 },
          { y: 0.085, rx: 0.074, rz: 0.075, v: 0.02, b: HD, b2: FA, w2: 0.5 },
        ],
        8,
        uvCell(CELL.glove),
        { capA: 0, capB: 0, xf: move(hx, hy, 0) },
      );
    }

    // ---- goalie leg pad on the shin, rising above the knee
    if (goalie) {
      g.loft(
        [
          { y: 0.085, cx: sd * 0.125, cz: 0.07, rx: 0.125, rz: 0.08, v: 1, b: SH },
          { y: 0.14, cx: sd * 0.125, cz: 0.074, rx: 0.145, rz: 0.088, v: 0.94, b: SH },
          { y: 0.55, cx: sd * 0.125, cz: 0.07, rx: 0.145, rz: 0.084, v: 0.46, b: SH },
          { y: 0.62, cx: sd * 0.125, cz: 0.074, rx: 0.147, rz: 0.09, v: 0.38, b: SH },
          { y: 0.86, cx: sd * 0.125, cz: 0.07, rx: 0.14, rz: 0.074, v: 0.04, b: SH },
          { y: 0.895, cx: sd * 0.125, cz: 0.068, rx: 0.118, rz: 0.058, v: 0, b: SH },
        ],
        8,
        uvCell(CELL.pad),
        { capA: 0.01, capB: 0.01, e: 4 },
      );
    }
  }

  // ---- neck, head, helmet
  g.loft(
    [
      { y: 1.58, rx: 0.058, rz: 0.06, b: B.CHEST, b2: B.NECK, w2: 0.5 },
      { y: 1.655, rx: 0.055, rz: 0.058, b: B.NECK },
      { y: 1.71, rx: 0.055, rz: 0.06, b: B.HEAD },
    ],
    8,
    SW.skin,
  );
  g.loft(
    [
      { y: 1.67, cz: 0.022, rx: 0.046, rz: 0.06, rzB: 0.046, v: 0.98, b: B.HEAD },
      { y: 1.705, cz: 0.018, rx: 0.07, rz: 0.09, rzB: 0.07, v: 0.8, b: B.HEAD },
      { y: 1.755, cz: 0.015, rx: 0.078, rz: 0.098, rzB: 0.086, v: 0.55, b: B.HEAD },
      { y: 1.805, cz: 0.015, rx: 0.08, rz: 0.095, rzB: 0.092, v: 0.3, b: B.HEAD },
      { y: 1.855, cz: 0.012, rx: 0.07, rz: 0.08, rzB: 0.085, v: 0.12, b: B.HEAD },
      { y: 1.89, cz: 0.012, rx: 0.04, rz: 0.05, v: 0.02, b: B.HEAD },
    ],
    10,
    uvCell(CELL.face),
    { capA: 0.01, capB: 0.006 },
  );
  g.loft(
    [
      { y: 1.72, cz: 0.01, rx: 0.088, rz: 0.02, rzB: 0.106, v: 1, b: B.HEAD },
      { y: 1.755, cz: 0.01, rx: 0.097, rz: 0.036, rzB: 0.116, v: 0.82, b: B.HEAD },
      { y: 1.79, cz: 0.01, rx: 0.1, rz: 0.07, rzB: 0.119, v: 0.64, b: B.HEAD },
      { y: 1.812, cz: 0.01, rx: 0.101, rz: 0.12, rzB: 0.119, v: 0.52, b: B.HEAD },
      { y: 1.86, cz: 0.01, rx: 0.097, rz: 0.114, rzB: 0.113, v: 0.32, b: B.HEAD },
      { y: 1.905, cz: 0.01, rx: 0.076, rz: 0.088, rzB: 0.09, v: 0.14, b: B.HEAD },
      { y: 1.93, cz: 0.01, rx: 0.036, rz: 0.042, v: 0.03, b: B.HEAD },
    ],
    12,
    uvCell(CELL.helmet),
    { capB: 0.006 },
  );
  if (!goalie) {
    // half visor
    g.loft(
      [
        { y: 1.75, cz: 0.012, rx: 0.096, rz: 0.112, b: B.HEAD },
        { y: 1.78, cz: 0.012, rx: 0.099, rz: 0.117, b: B.HEAD },
        { y: 1.812, cz: 0.012, rx: 0.1, rz: 0.118, b: B.HEAD },
      ],
      8,
      SW.visor,
      { arc: [Math.PI / 2 - 1.15, Math.PI / 2 + 1.15] },
    );
  } else {
    // mask with cage
    g.loft(
      [
        { y: 1.655, cz: 0.02, rx: 0.07, rz: 0.085, v: 1, b: B.HEAD },
        { y: 1.7, cz: 0.018, rx: 0.095, rz: 0.118, v: 0.75, b: B.HEAD },
        { y: 1.76, cz: 0.014, rx: 0.103, rz: 0.128, v: 0.45, b: B.HEAD },
        { y: 1.815, cz: 0.012, rx: 0.103, rz: 0.124, v: 0.1, b: B.HEAD },
      ],
      10,
      uvCell(CELL.cage),
      { arc: [Math.PI / 2 - 1.5, Math.PI / 2 + 1.5] },
    );
  }

  // ---- stick: shaft along -y from the butt, blade in the y/z plane at the lie angle
  const sx = REST[B.STICK * 3];
  const sy = REST[B.STICK * 3 + 1];
  const sz = REST[B.STICK * 3 + 2];
  const L = goalie ? D.gStickLen : D.stickLen;
  const lie = goalie ? D.gLie : D.lie;
  const bl = goalie ? D.gBladeLen : D.bladeLen;
  const ST = B.STICK;
  if (!goalie) {
    g.loft(
      [
        { y: -L - 0.005, rx: 0.0105, rz: 0.0155, v: 1, b: ST },
        { y: 0, rx: 0.0105, rz: 0.0155, v: 0, b: ST },
      ],
      4,
      uvCell(CELL.stick),
      { capA: 0, capB: 0.004, aOff: Math.PI / 4, e: 30, xf: move(sx, sy, sz) },
    );
  } else {
    g.loft(
      [
        { y: -L - 0.005, rx: 0.011, rz: 0.046, v: 1, b: ST },
        { y: -0.72, rx: 0.011, rz: 0.046, v: 0.52, b: ST },
        { y: -0.66, rx: 0.011, rz: 0.016, v: 0.48, b: ST },
        { y: 0, rx: 0.011, rz: 0.016, v: 0, b: ST },
      ],
      4,
      uvCell(CELL.gstick),
      { capA: 0, capB: 0.004, aOff: Math.PI / 4, e: 30, xf: move(sx, sy, sz) },
    );
  }
  {
    const by = -Math.cos(lie);
    const bz = Math.sin(lie);
    const uy = Math.sin(lie);
    const uz = Math.cos(lie);
    const hh = goalie ? 0.046 : 0.0375;
    const lift = hh - D.heelH;
    const xf: XF = (p) => {
      const x = p[0];
      const t = p[1];
      const h = p[2] + lift;
      p[0] = sx + x;
      p[1] = sy - L + by * t + uy * h;
      p[2] = sz + bz * t + uz * h;
    };
    g.loft(
      [
        { y: -0.03, rx: 0.006, rz: hh * 0.55, b: ST },
        { y: 0.03, rx: 0.0048, rz: hh * 0.92, b: ST },
        { y: bl * 0.75, rx: 0.0036, rz: hh, b: ST },
        { y: bl - 0.006, rx: 0.003, rz: hh * 0.74, b: ST },
      ],
      4,
      SW.tape,
      { capA: 0, capB: 0.006, aOff: Math.PI / 4, e: 30, xf },
    );
  }

  const n = g.count;
  if (n > 65535) throw new Error('figure has too many vertices');
  return {
    position: new Float32Array(g.pos),
    normal: new Float32Array(g.nor),
    uv: new Float32Array(g.uv),
    skinIndex: new Uint16Array(g.si),
    skinWeight: new Float32Array(g.sw),
    index: new Uint16Array(g.idx),
    torso: [t0, t1],
    triangles: g.idx.length / 3,
  };
}
