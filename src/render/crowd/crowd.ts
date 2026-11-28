/**
 * The crowd: one instanced draw of camera-facing people impostors (seated and cheering sprites from a Canvas2D atlas),
 * tinted per person, with colour clusters of the two teams, distance haze, idle motion and an excitement wave.
 */
import * as THREE from 'three';
import type { TeamInfo } from '../../shared/types';
import { canvasTexture, lin } from '../core/util';

export interface CrowdSeat {
  x: number;
  y: number;
  z: number;
  row: number;
  section: number;
  bench: -1 | 0 | 1 | 2;
}

const CELL_W = 64;
const CELL_H = 96;
const COLS = 8;

const SKIN = ['#e8c2a0', '#d9a982', '#f0d0b4', '#b98660', '#8a5a3c', '#e2b594', '#c99673', '#f2d6c0'];
const HAIR = ['#3a2a1c', '#1c1612', '#c9a55a', '#6b4a2c', '#8a3a1e', '#2a2018', '#b08a50', '#4a3626'];

function grey(v: number): string {
  return `rgb(${v},${v},${v})`;
}

function paintAtlas(g: CanvasRenderingContext2D): void {
  g.clearRect(0, 0, CELL_W * COLS, CELL_H * 2);
  g.lineCap = 'round';
  for (let i = 0; i < COLS; i++) {
    // ----- seated -----
    g.save();
    g.translate(i * CELL_W, 0);
    g.beginPath();
    g.rect(3, 3, CELL_W - 6, CELL_H - 6);
    g.clip();
    const base = 112 + ((i * 37) % 40);
    const sh = 42 + (i % 3) * 2; // shoulder line
    const hy = sh - 13 - (i % 2);
    g.fillStyle = grey(base - 30); // arms
    g.beginPath();
    g.roundRect(7, sh + 6, 12, 50, 6);
    g.roundRect(45, sh + 6, 12, 50, 6);
    g.fill();
    g.fillStyle = grey(base); // torso
    g.beginPath();
    g.roundRect(11, sh, 42, 60, 13);
    g.fill();
    if (i % 4 === 1) {
      g.fillStyle = grey(base + 70); // scarf
      g.fillRect(19, sh - 1, 26, 8);
      g.fillRect(34, sh + 4, 8, 18);
    }
    if (i % 4 === 2) {
      g.fillStyle = grey(base - 45); // open jacket
      g.fillRect(29, sh + 4, 6, 50);
    }
    if (i === 5) {
      g.strokeStyle = grey(base - 30); // folded arms
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(14, sh + 30);
      g.lineTo(50, sh + 30);
      g.stroke();
    }
    const lap = g.createLinearGradient(0, 62, 0, 96);
    lap.addColorStop(0, 'rgba(0,0,0,0)');
    lap.addColorStop(1, 'rgba(0,0,0,0.5)');
    g.fillStyle = lap;
    g.fillRect(0, 62, CELL_W, 34);
    g.fillStyle = SKIN[i]; // head
    g.beginPath();
    g.arc(32, hy, 11, 0, 7);
    g.fill();
    if (i === 3 || i === 6) {
      g.fillStyle = grey(base + 50); // beanie, tinted with the clothes
      g.beginPath();
      g.arc(32, hy - 2, 11.5, Math.PI, 0);
      g.fill();
      g.fillRect(20.5, hy - 3, 23, 4);
    } else if (i !== 7) {
      g.fillStyle = HAIR[i];
      g.beginPath();
      g.arc(32, hy - 2.5, 11.3, Math.PI * 1.02, -0.02 * Math.PI);
      g.fill();
      if (i % 2 === 0) g.fillRect(20.5, hy - 3, 4, 10), g.fillRect(39.5, hy - 3, 4, 10);
    }
    g.restore();

    // ----- cheering: 4 body styles x 2 arm frames -----
    g.save();
    g.translate(i * CELL_W, CELL_H);
    g.beginPath();
    g.rect(3, 3, CELL_W - 6, CELL_H - 6);
    g.clip();
    const style = i >> 1;
    const frame = i & 1;
    const cb = 118 + style * 12;
    g.fillStyle = grey(cb);
    g.beginPath();
    g.roundRect(14, 46, 36, 56, 11);
    g.fill();
    const shade = g.createLinearGradient(0, 70, 0, 96);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(0,0,0,0.45)');
    g.fillStyle = shade;
    g.fillRect(0, 70, CELL_W, 26);
    const hands: Array<[number, number, number, number]> = frame === 0 ? [[17, 52, 7, 14], [47, 52, 57, 14]] : [[17, 52, 14, 9], [47, 52, 50, 9]];
    g.strokeStyle = grey(cb - 22);
    g.lineWidth = 9;
    for (const [ax, ay, hx, hyy] of hands) {
      g.beginPath();
      g.moveTo(ax, ay);
      g.lineTo(hx, hyy + 6);
      g.stroke();
    }
    g.fillStyle = SKIN[(style * 3 + 1) % SKIN.length];
    for (const [, , hx, hyy] of hands) {
      g.beginPath();
      g.arc(hx, hyy + 2, 5, 0, 7);
      g.fill();
    }
    g.beginPath();
    g.arc(32, 33, 10.5, 0, 7);
    g.fill();
    if (style === 1) {
      g.fillStyle = grey(cb + 60);
      g.beginPath();
      g.arc(32, 31, 11, Math.PI, 0);
      g.fill();
      g.fillRect(22, 44, 20, 7);
    } else {
      g.fillStyle = HAIR[(style * 2 + 3) % HAIR.length];
      g.beginPath();
      g.arc(32, 30.5, 10.8, Math.PI, 0);
      g.fill();
    }
    g.restore();
  }
}

const VERT = /* glsl */ `
attribute vec3 iPos;
attribute vec3 iTint;
attribute vec4 iData;   // x = sprite variant 0..7, y = phase 0..1, z = size, w = excitement threshold
attribute vec2 iLight;  // x = brightness, y = 1 for bench people
uniform float uTime;
uniform float uExcite;
uniform float uSide;
uniform float uClipZ;
uniform float uScale;
varying vec2 vUv;
varying vec3 vTint;
varying float vLight;
varying float vHaze;
void main() {
  float ph = iData.y;
  float ripple = 0.07 * sin(uTime * 1.9 + iPos.x * 0.22 + iPos.z * 0.13);
  float up = smoothstep(iData.w, iData.w + 0.1, uExcite + ripple * step(0.03, uExcite));
  float frame = step(0.5, fract(uTime * (1.5 + ph) + ph * 7.0));
  vec2 cell = up > 0.5 ? vec2(floor(mod(iData.x, 4.0)) * 2.0 + frame, 0.0) : vec2(iData.x, 1.0);
  vUv = (cell + uv) / vec2(8.0, 2.0);
  float w = 0.64 * iData.z * uScale;
  float h = 0.98 * iData.z * uScale * (1.0 + 0.36 * up);
  float bob = sin(uTime * (1.0 + ph * 0.9) + ph * 40.0) * 0.013 + up * abs(sin(uTime * 5.5 + ph * 30.0)) * 0.08;
  float sway = sin(uTime * (0.5 + ph * 0.4) + ph * 17.0) * 0.012 * position.y;
  vec3 toCam = cameraPosition - iPos;
  vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x));
  vec3 p = iPos + right * (position.x * w + sway) + vec3(0.0, position.y * h + bob - 0.06, 0.0);
  // the stands on the camera side are hidden: collapse those people to nothing
  if (iPos.z * uSide > uClipZ) p = vec3(0.0, -50.0, 0.0);
  vTint = iTint;
  vLight = iLight.x;
  vHaze = clamp((length(toCam) - 34.0) / 95.0, 0.0, 0.42) * (1.0 - iLight.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */ `
precision mediump float;
uniform sampler2D tAtlas;
uniform vec3 uHaze;
uniform float uLight;
varying vec2 vUv;
varying vec3 vTint;
varying float vLight;
varying float vHaze;
void main() {
  vec4 t = texture2D(tAtlas, vUv);
  if (t.a < 0.5) discard;
  // grey texels are clothes and take the tint; coloured texels (skin, hair) keep their colour
  float cloth = 1.0 - smoothstep(0.015, 0.06, abs(t.r - t.b));
  vec3 c = mix(t.rgb, t.rgb * vTint * 3.4, cloth);
  c *= vLight * uLight;
  c = mix(c, uHaze, vHaze);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export interface Crowd {
  readonly mesh: THREE.Mesh;
  readonly total: number;
  /** share of the people that are drawn, 0..1 (quality) */
  setDensity(f: number): void;
  setSide(side: 1 | -1): void;
  update(time: number, excitement: number): void;
  dispose(): void;
}

export function createCrowd(seats: readonly CrowdSeat[], teams: readonly [TeamInfo, TeamInfo], rnd: () => number, clipZ: number): Crowd {
  const atlas = canvasTexture(CELL_W * COLS, CELL_H * 2, (g) => paintAtlas(g), { anisotropy: 2 });

  const mixWhite = (c: number[], f: number): number[] => [c[0] + (1 - c[0]) * f, c[1] + (1 - c[1]) * f, c[2] + (1 - c[2]) * f];
  const teamPal = (t: TeamInfo): number[][] => {
    const j = lin(t.kit.jersey);
    const j2 = lin(t.kit.jersey2);
    return [j, mixWhite(j, 0.18), j, j2, mixWhite(j2, 0.2), lin(t.kit.trim), mixWhite(j, 0.35)];
  };
  const home = teamPal(teams[0]);
  const away = teamPal(teams[1]);
  const neutral = [0x22262c, 0x30363f, 0x4a4f58, 0x7a1f2a, 0x555b3a, 0x8a8f99, 0x2b3b55, 0xb8a27a, 0xc9d2dc, 0x1d3f6b, 0x5a2d2d, 0x3a4a3a, 0x9a6a3a, 0x6a6f7a].map((c) => lin(c));
  const pick = (p: number[][]): number[] => p[(rnd() * p.length) | 0];

  // bench people first (always drawn), spectators in random order so a lower density thins the stands evenly
  const order = seats.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = (rnd() * (i + 1)) | 0;
    const t = order[i];
    order[i] = order[j];
    order[j] = t;
  }
  order.sort((p, q) => (seats[p].bench >= 0 ? 0 : 1) - (seats[q].bench >= 0 ? 0 : 1));
  let benchCount = 0;
  for (const s of seats) if (s.bench >= 0) benchCount++;

  // how strongly each block between two aisles leans towards the home colours
  const lean: number[] = [];
  const n = seats.length;
  const iPos = new Float32Array(n * 3);
  const iTint = new Float32Array(n * 3);
  const iData = new Float32Array(n * 4);
  const iLight = new Float32Array(n * 2);
  for (let k = 0; k < n; k++) {
    const s = seats[order[k]];
    if (lean[s.section] === undefined) lean[s.section] = rnd();
    let tint: number[];
    let light: number;
    let size = 0.94 + rnd() * 0.16;
    let thr = 0.12 + rnd() * 0.8;
    let jx = (rnd() - 0.5) * 0.12;
    let jy = (rnd() - 0.5) * 0.09;
    if (s.bench === 0 || s.bench === 1) {
      tint = lin(teams[s.bench].kit.jersey);
      light = 0.95;
      size = 1.12;
      thr = 0.55 + rnd() * 0.3;
      jx = 0;
      jy = 0;
    } else if (s.bench === 2) {
      tint = lin(0x23272e);
      light = 0.8;
      thr = 2;
    } else {
      const awayBlock = s.x > 17 && s.z < -5;
      const r = rnd();
      const l = lean[s.section];
      const pHome = awayBlock ? 0.06 : 0.22 + 0.5 * l * l;
      const pAway = awayBlock ? 0.72 : 0.035;
      if (r < pHome) {
        tint = pick(home);
        thr *= 0.75;
      } else if (r < pHome + pAway) {
        tint = pick(away);
      } else {
        tint = pick(neutral);
      }
      const depth = s.row / 19;
      light = (0.74 - 0.4 * depth) * (0.8 + rnd() * 0.4);
    }
    iPos[k * 3] = s.x + jx;
    iPos[k * 3 + 1] = s.y + jy;
    iPos[k * 3 + 2] = s.z;
    iTint[k * 3] = tint[0];
    iTint[k * 3 + 1] = tint[1];
    iTint[k * 3 + 2] = tint[2];
    iData[k * 4] = (rnd() * 8) | 0;
    iData[k * 4 + 1] = rnd();
    iData[k * 4 + 2] = size;
    iData[k * 4 + 3] = thr;
    iLight[k * 2] = light;
    iLight[k * 2 + 1] = s.bench >= 0 ? 1 : 0;
  }

  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0.06, 0.04, 0.94, 0.04, 0.94, 0.96, 0.06, 0.96], 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('iPos', new THREE.InstancedBufferAttribute(iPos, 3));
  geo.setAttribute('iTint', new THREE.InstancedBufferAttribute(iTint, 3));
  geo.setAttribute('iData', new THREE.InstancedBufferAttribute(iData, 4));
  geo.setAttribute('iLight', new THREE.InstancedBufferAttribute(iLight, 2));
  geo.instanceCount = n;

  const material = new THREE.ShaderMaterial({
    uniforms: {
      tAtlas: { value: atlas },
      uTime: { value: 0 },
      uExcite: { value: 0 },
      uSide: { value: 1 },
      uClipZ: { value: clipZ },
      uScale: { value: 1 },
      uLight: { value: 1 },
      uHaze: { value: new THREE.Color(0x2a3442) },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'crowd';
  mesh.frustumCulled = false;

  return {
    mesh,
    total: n,
    setDensity(f: number): void {
      geo.instanceCount = Math.min(n, benchCount + Math.round((n - benchCount) * f));
      // fewer people are drawn a little larger so the stands do not look empty
      material.uniforms.uScale.value = f < 0.7 ? 1.12 : 1;
    },
    setSide(side: 1 | -1): void {
      material.uniforms.uSide.value = side;
    },
    update(time: number, excitement: number): void {
      material.uniforms.uTime.value = time;
      material.uniforms.uExcite.value = excitement;
    },
    dispose(): void {
      geo.dispose();
      material.dispose();
      atlas.dispose();
    },
  };
}
