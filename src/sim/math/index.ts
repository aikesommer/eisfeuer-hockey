/*
 * Deterministic math for the simulation: only + - * / and Math.sqrt / Math.floor are used,
 * so results are bit-identical across JS engines.
 */
export const PI = 3.141592653589793;
export const TAU = 6.283185307179586;
export const HPI = 1.5707963267948966;

/** sine, max error about 6e-8 */
export function dsin(a: number): number {
  let x = a - Math.floor(a / TAU + 0.5) * TAU;
  if (x > HPI) x = PI - x;
  else if (x < -HPI) x = -PI - x;
  const s = x * x;
  return (
    x *
    (1 +
      s *
        (-0.16666666666666666 +
          s * (0.008333333333333333 + s * (-0.0001984126984126984 + s * (2.7557319223985893e-6 + s * -2.505210838544172e-8)))))
  );
}

export function dcos(a: number): number {
  return dsin(a + HPI);
}

/** atan2, max error about 1e-5 rad; datan2(0, 0) = 0 */
export function datan2(y: number, x: number): number {
  const ax = x < 0 ? -x : x;
  const ay = y < 0 ? -y : y;
  if (ax === 0 && ay === 0) return 0;
  const mn = ax < ay ? ax : ay;
  const mx = ax < ay ? ay : ax;
  const a = mn / mx;
  const s = a * a;
  let r = ((-0.0464964749 * s + 0.15931422) * s - 0.327622764) * s * a + a;
  if (ay > ax) r = HPI - r;
  if (x < 0) r = PI - r;
  if (y < 0) r = -r;
  return r;
}

/** wrap an angle to [-PI, PI) */
export function wrapAngle(a: number): number {
  return a - Math.floor(a / TAU + 0.5) * TAU;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function hypot2(x: number, z: number): number {
  return Math.sqrt(x * x + z * z);
}

/** turn angle `from` towards `to` by at most `maxStep` (rad) */
export function turnTowards(from: number, to: number, maxStep: number): number {
  const d = wrapAngle(to - from);
  if (d > maxStep) return from + maxStep;
  if (d < -maxStep) return from - maxStep;
  return from + d;
}

/** move `v` towards `target` by at most `step` */
export function approach(v: number, target: number, step: number): number {
  if (v < target) return v + step > target ? target : v + step;
  return v - step < target ? target : v - step;
}

/** Seeded generator (sfc32). Its four state words are part of the hashed sim state. */
export class Rng {
  a: number;
  b: number;
  c: number;
  d: number;

  constructor(seed: number, stream: number) {
    this.a = seed | 0;
    this.b = (seed ^ 0x9e3779b9) | 0;
    this.c = Math.imul(stream + 1, 0x85ebca6b) | 0;
    this.d = (0xdeadbeef ^ stream) | 0;
    for (let i = 0; i < 16; i++) this.next();
  }

  /** uniform in [0, 1) */
  next(): number {
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) | 0;
    return (t >>> 0) / 4294967296;
  }

  range(lo: number, hi: number): number {
    return lo + (hi - lo) * this.next();
  }

  /** roughly normal with sigma 1 (sum of three uniforms), in [-3, 3] */
  gauss(): number {
    return (this.next() + this.next() + this.next() - 1.5) * 2;
  }
}

/** FNV-1a over the bytes of the numbers fed in. */
export class Hasher {
  private h = 2166136261;
  private readonly f = new Float64Array(1);
  private readonly b = new Uint8Array(this.f.buffer);

  reset(): void {
    this.h = 2166136261;
  }

  num(v: number): void {
    this.f[0] = v;
    const b = this.b;
    let h = this.h;
    for (let i = 0; i < 8; i++) {
      h ^= b[i]!;
      h = Math.imul(h, 16777619);
    }
    this.h = h;
  }

  bool(v: boolean): void {
    this.num(v ? 1 : 0);
  }

  value(): number {
    return this.h >>> 0;
  }
}
