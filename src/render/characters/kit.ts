/**
 * Kit atlas: one Canvas2D texture per team (1024 x 1024) holding a jersey body cell per roster player
 * (yoke, hem stripes, crest, name and back number), the shared sleeve, sock, glove, goalie pad, helmet,
 * stick cells and flat colour swatches. Digits and letters come from a self-made block font built from paths.
 */
import * as THREE from 'three';
import type { KitColors, TeamInfo } from '../../shared/types';

export const ATLAS = 1024;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Atlas cell of the jersey body of roster player i (n = roster size). */
export function torsoCell(i: number, n: number): Rect {
  if (n <= 6) return { x: 8 + (i % 3) * 336, y: 8 + (Math.floor(i / 3) % 2) * 204, w: 320, h: 192 };
  return { x: 8 + (i % 4) * 252, y: 8 + (Math.floor(i / 4) % 3) * 136, w: 240, h: 128 };
}

export const CELL = {
  sleeve: { x: 8, y: 424, w: 224, h: 200 },
  sock: { x: 248, y: 424, w: 112, h: 200 },
  pad: { x: 376, y: 424, w: 160, h: 256 },
  glove: { x: 552, y: 424, w: 96, h: 128 },
  stick: { x: 664, y: 424, w: 24, h: 256 },
  gstick: { x: 704, y: 424, w: 24, h: 256 },
  cage: { x: 744, y: 424, w: 128, h: 128 },
  helmet: { x: 888, y: 424, w: 128, h: 96 },
  face: { x: 552, y: 568, w: 96, h: 96 },
} as const;

const SWATCH_NAMES = ['pants', 'skin', 'visor', 'boot', 'holder', 'steel', 'tape', 'white', 'helmet', 'dark'] as const;
export type SwatchName = (typeof SWATCH_NAMES)[number];

export function swatch(name: SwatchName): Rect {
  const i = SWATCH_NAMES.indexOf(name);
  return { x: 8 + i * 64, y: 720, w: 56, h: 56 };
}

// ---------------------------------------------------------------- colour helpers

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(f, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function lum(hex: string): number {
  const [r, g, b] = rgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}
function dist(a: string, b: string): number {
  const p = rgb(a);
  const q = rgb(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / 441;
}
/** Picks the candidate that contrasts most with the background. */
function contrast(bg: string, ...cands: string[]): string {
  let best = cands[0];
  let bd = -1;
  for (const c of cands) {
    const d = dist(bg, c);
    if (d > bd) {
      bd = d;
      best = c;
    }
  }
  return best;
}

// ---------------------------------------------------------------- block font "EisBlock" (paths on a 2 x 4 grid)

const GLYPHS: Record<string, string> = {
  '0': '0,0 2,0 2,4 0,4 Z',
  '1': '0.35,1 1.1,0 1.1,4',
  '2': '0,0 2,0 2,2 0,2 0,4 2,4',
  '3': '0,0 2,0 2,4 0,4|0.6,2 2,2',
  '4': '0,0 0,2.4 2,2.4|2,0 2,4',
  '5': '2,0 0,0 0,2 2,2 2,4 0,4',
  '6': '2,0 0,0 0,4 2,4 2,2 0,2',
  '7': '0,0 2,0 2,4',
  '8': '0,0 2,0 2,4 0,4 Z|0,2 2,2',
  '9': '2,2 0,2 0,0 2,0 2,4 0,4',
  A: '0,4 0,1 1,0 2,1 2,4|0,2.6 2,2.6',
  B: '0,0 1.5,0 2,0.5 2,1.5 1.5,2 2,2.5 2,3.5 1.5,4 0,4 Z|0,2 1.5,2',
  C: '2,0 0,0 0,4 2,4',
  D: '0,0 1.3,0 2,0.8 2,3.2 1.3,4 0,4 Z',
  E: '2,0 0,0 0,4 2,4|0,2 1.5,2',
  F: '2,0 0,0 0,4|0,2 1.5,2',
  G: '2,0 0,0 0,4 2,4 2,2 1,2',
  H: '0,0 0,4|2,0 2,4|0,2 2,2',
  I: '1,0 1,4|0.2,0 1.8,0|0.2,4 1.8,4',
  J: '2,0 2,4 0,4 0,3',
  K: '0,0 0,4|2,0 0,2 2,4',
  L: '0,0 0,4 2,4',
  M: '0,4 0,0 1,1.8 2,0 2,4',
  N: '0,4 0,0 2,4 2,0',
  O: '0,0 2,0 2,4 0,4 Z',
  P: '0,4 0,0 2,0 2,2 0,2',
  Q: '0,0 2,0 2,4 0,4 Z|1.2,3 2.2,4.3',
  R: '0,4 0,0 2,0 2,2 0,2|1,2 2,4',
  S: '2,0 0,0 0,2 2,2 2,4 0,4',
  T: '0,0 2,0|1,0 1,4',
  U: '0,0 0,4 2,4 2,0',
  V: '0,0 1,4 2,0',
  W: '0,0 0,4 1,2.2 2,4 2,0',
  X: '0,0 2,4|2,0 0,4',
  Y: '0,0 1,2 2,0|1,2 1,4',
  Z: '0,0 2,0 0,4 2,4',
  '-': '0.3,2 1.7,2',
};

function glyphPath(ctx: CanvasRenderingContext2D, ch: string, x: number, y: number, w: number, h: number): void {
  const g = GLYPHS[ch];
  if (!g) return;
  for (const stroke of g.split('|')) {
    const pts = stroke.split(' ');
    let first = true;
    for (const p of pts) {
      if (p === 'Z') {
        ctx.closePath();
        continue;
      }
      const c = p.split(',');
      const px = x + (Number(c[0]) / 2) * w;
      const py = y + (Number(c[1]) / 4) * h;
      if (first) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
      first = false;
    }
  }
}

/** Draws block text centred on (cx, cy); h = cap height in px. Optional outline colour. */
export function drawBlockText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  h: number,
  color: string,
  outline?: string,
  maxW?: number,
): void {
  const chars = text
    .toUpperCase()
    .normalize('NFD')
    .replace(/[^A-Z0-9 -]/g, '')
    .split('');
  if (!chars.length) return;
  let lw = h * 0.19;
  let gw = h * 0.5;
  let gap = h * 0.36;
  let total = chars.length * gw + (chars.length - 1) * gap;
  if (maxW && total + lw > maxW) {
    const k = maxW / (total + lw);
    gw *= k;
    gap *= k;
    lw *= Math.max(k, 0.7);
    total = chars.length * gw + (chars.length - 1) * gap;
  }
  ctx.save();
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'butt';
  ctx.miterLimit = 4;
  for (let pass = outline ? 0 : 1; pass < 2; pass++) {
    ctx.beginPath();
    let x = cx - total / 2;
    for (const ch of chars) {
      if (ch !== ' ') glyphPath(ctx, ch, x, cy - h / 2 + lw / 2, gw, h - lw);
      x += gw + gap;
    }
    ctx.strokeStyle = pass === 0 ? (outline as string) : color;
    ctx.lineWidth = pass === 0 ? lw + Math.max(2, h * 0.09) : lw;
    if (pass === 0) ctx.lineCap = 'square';
    else ctx.lineCap = 'butt';
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- painters

function band(ctx: CanvasRenderingContext2D, r: Rect, y0: number, y1: number, fill: string, trim?: string, tw = 3): void {
  ctx.fillStyle = fill;
  ctx.fillRect(r.x, r.y + y0 * r.h, r.w, (y1 - y0) * r.h);
  if (trim) {
    ctx.fillStyle = trim;
    ctx.fillRect(r.x, r.y + y0 * r.h - tw, r.w, tw);
    ctx.fillRect(r.x, r.y + y1 * r.h, r.w, tw);
  }
}

function vShade(ctx: CanvasRenderingContext2D, r: Rect, y0: number, y1: number, a0: number, a1: number): void {
  const g = ctx.createLinearGradient(0, r.y + y0 * r.h, 0, r.y + y1 * r.h);
  g.addColorStop(0, `rgba(0,0,0,${a0})`);
  g.addColorStop(1, `rgba(0,0,0,${a1})`);
  ctx.fillStyle = g;
  ctx.fillRect(r.x, r.y + y0 * r.h, r.w, (y1 - y0) * r.h);
}

function shield(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number): void {
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy - h / 2);
  ctx.lineTo(cx + w / 2, cy - h / 2);
  ctx.lineTo(cx + w / 2, cy + h * 0.08);
  ctx.quadraticCurveTo(cx + w * 0.42, cy + h * 0.38, cx, cy + h / 2);
  ctx.quadraticCurveTo(cx - w * 0.42, cy + h * 0.38, cx - w / 2, cy + h * 0.08);
  ctx.closePath();
}

function paintTorso(ctx: CanvasRenderingContext2D, r: Rect, team: TeamInfo, num: number, name: string): void {
  const k = team.kit;
  const light = lum(k.jersey) > 0.8;
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
  ctx.clip();
  ctx.fillStyle = k.jersey;
  ctx.fillRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
  if (light) {
    // side panels keep a light jersey readable on white ice
    ctx.fillStyle = k.jersey2;
    ctx.fillRect(r.x - 4, r.y, r.w * 0.045 + 4, r.h);
    ctx.fillRect(r.x + r.w * 0.455, r.y, r.w * 0.09, r.h);
    ctx.fillRect(r.x + r.w * 0.955, r.y, r.w * 0.045 + 4, r.h);
  }
  // shoulder yoke
  band(ctx, r, -0.05, 0.2, k.jersey2, undefined);
  ctx.fillStyle = k.trim;
  ctx.fillRect(r.x - 4, r.y + 0.2 * r.h, r.w + 8, 3);
  // collar
  ctx.fillStyle = k.trim;
  ctx.fillRect(r.x - 4, r.y - 4, r.w + 8, 4 + 0.012 * r.h);
  // hem stripes
  band(ctx, r, 0.8, 0.92, k.jersey2, k.trim, 3);
  // crest: shield with the team short as monogram
  const cw = r.w * 0.2;
  const ch = r.h * 0.36;
  const ccx = r.x + r.w * 0.25;
  const ccy = r.y + r.h * 0.5;
  const crestFill = dist(k.jersey2, k.jersey) > 0.25 ? k.jersey2 : contrast(k.jersey, k.trim, k.text);
  shield(ctx, ccx, ccy, cw, ch);
  ctx.fillStyle = crestFill;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = contrast(crestFill, k.trim, k.text, k.jersey);
  ctx.stroke();
  drawBlockText(ctx, team.short, ccx, ccy - ch * 0.1, ch * 0.34, contrast(crestFill, k.text, k.trim, k.jersey), undefined, cw * 0.8);
  // name bar and back number
  const bx = r.x + r.w * 0.75;
  const txt = contrast(k.jersey, k.text, k.trim);
  const out = contrast(txt, k.jersey2, '#101418');
  const surname = name.split(' ').pop() ?? '';
  drawBlockText(ctx, surname, bx, r.y + r.h * 0.275, r.h * 0.075, txt, undefined, r.w * 0.3);
  drawBlockText(ctx, String(num), bx, r.y + r.h * 0.55, r.h * 0.4, txt, out);
  // baked shading: under the arms and under the hem overhang
  for (const sx of [0, 0.5, 1]) {
    const g = ctx.createRadialGradient(r.x + sx * r.w, r.y + r.h * 0.42, 2, r.x + sx * r.w, r.y + r.h * 0.42, r.w * 0.1);
    g.addColorStop(0, 'rgba(0,0,0,0.3)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(r.x + sx * r.w - r.w * 0.1, r.y + r.h * 0.1, r.w * 0.2, r.h * 0.7);
  }
  vShade(ctx, r, 0.86, 1.02, 0, 0.3);
  ctx.restore();
}

function paintShared(ctx: CanvasRenderingContext2D, k: KitColors): void {
  // sleeve: top = shoulder, bottom = cuff
  let r: Rect = CELL.sleeve;
  ctx.fillStyle = k.jersey;
  ctx.fillRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
  band(ctx, r, -0.03, 0.2, k.jersey2, undefined);
  ctx.fillStyle = k.trim;
  ctx.fillRect(r.x - 4, r.y + 0.2 * r.h, r.w + 8, 3);
  band(ctx, r, 0.56, 0.7, k.jersey2, k.trim, 3);
  band(ctx, r, 0.93, 1.03, k.jersey2, undefined);
  vShade(ctx, r, 0.9, 1.02, 0, 0.25);
  // sock: top = under the pants, bottom = ankle
  r = CELL.sock;
  ctx.fillStyle = k.socks;
  ctx.fillRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
  const sockStripe = dist(k.jersey2, k.socks) > 0.2 ? k.jersey2 : contrast(k.socks, k.trim, k.jersey);
  band(ctx, r, 0.42, 0.6, sockStripe, k.trim, 3);
  vShade(ctx, r, -0.02, 0.22, 0.4, 0);
  vShade(ctx, r, 0.85, 1.02, 0, 0.25);
  // goalie pad: white with team stripes
  r = CELL.pad;
  ctx.fillStyle = '#eceeed';
  ctx.fillRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
  // front face of the pad = 12.5 % .. 37.5 % of the cell width
  ctx.fillStyle = k.jersey;
  ctx.fillRect(r.x + r.w * 0.15, r.y, r.w * 0.035, r.h);
  ctx.fillRect(r.x + r.w * 0.315, r.y, r.w * 0.035, r.h);
  ctx.fillStyle = dist(k.jersey2, '#eceeed') > 0.2 ? k.jersey2 : k.jersey;
  ctx.fillRect(r.x + r.w * 0.235, r.y, r.w * 0.03, r.h);
  ctx.fillStyle = 'rgba(40,50,60,0.28)';
  for (const y of [0.08, 0.3, 0.38, 0.46, 0.9]) ctx.fillRect(r.x - 4, r.y + y * r.h, r.w + 8, 2);
  // glove: top = cuff, bottom = finger tips
  r = CELL.glove;
  ctx.fillStyle = k.gloves;
  ctx.fillRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
  band(ctx, r, 0.08, 0.24, dist(k.jersey, k.gloves) > 0.2 ? k.jersey : k.jersey2, k.trim, 2);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  for (const y of [0.52, 0.66, 0.8]) ctx.fillRect(r.x - 4, r.y + y * r.h, r.w + 8, 2);
  // skater stick: taped knob, dark shaft with a team band
  r = CELL.stick;
  ctx.fillStyle = '#20242a';
  ctx.fillRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
  ctx.fillStyle = '#e9e9e4';
  ctx.fillRect(r.x - 4, r.y - 4, r.w + 8, 4 + r.h * 0.07);
  ctx.fillStyle = k.jersey;
  ctx.fillRect(r.x - 4, r.y + r.h * 0.62, r.w + 8, r.h * 0.12);
  ctx.fillStyle = k.trim;
  ctx.fillRect(r.x - 4, r.y + r.h * 0.74, r.w + 8, r.h * 0.02);
  // goalie stick: light paddle with a team band
  r = CELL.gstick;
  ctx.fillStyle = '#e4dfd2';
  ctx.fillRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
  ctx.fillStyle = k.jersey;
  ctx.fillRect(r.x - 4, r.y + r.h * 0.55, r.w + 8, r.h * 0.2);
  ctx.fillStyle = '#23272c';
  ctx.fillRect(r.x - 4, r.y - 4, r.w + 8, 4 + r.h * 0.08);
  // goalie cage: bars over a dark opening, mask rim in the helmet colour
  r = CELL.cage;
  ctx.fillStyle = k.helmet;
  ctx.fillRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
  ctx.fillStyle = '#15181c';
  ctx.fillRect(r.x + r.w * 0.14, r.y + r.h * 0.2, r.w * 0.72, r.h * 0.6);
  ctx.strokeStyle = '#c8cdd3';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i <= 6; i++) {
    const x = r.x + r.w * (0.14 + (0.72 * i) / 6);
    ctx.moveTo(x, r.y + r.h * 0.2);
    ctx.lineTo(x, r.y + r.h * 0.8);
  }
  for (let i = 0; i <= 4; i++) {
    const y = r.y + r.h * (0.2 + (0.6 * i) / 4);
    ctx.moveTo(r.x + r.w * 0.14, y);
    ctx.lineTo(r.x + r.w * 0.86, y);
  }
  ctx.stroke();
  // helmet: u wraps (front at 25 %), top row = crown
  r = CELL.helmet;
  ctx.fillStyle = k.helmet;
  ctx.fillRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
  ctx.fillStyle = contrast(k.helmet, k.jersey2, k.trim);
  ctx.fillRect(r.x - 4, r.y + r.h * 0.8, r.w + 8, r.h * 0.07);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (const x of [0.17, 0.33, 0.67, 0.83]) ctx.fillRect(r.x + r.w * x - 5, r.y + r.h * 0.3, 10, 3);
  vShade(ctx, r, 0.88, 1.03, 0, 0.3);
  // face: skin with a hint of eyes and mouth (front at 25 %)
  r = CELL.face;
  ctx.fillStyle = '#d9a582';
  ctx.fillRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
  ctx.fillStyle = 'rgba(60,35,25,0.75)';
  ctx.fillRect(r.x + r.w * 0.19, r.y + r.h * 0.4, r.w * 0.035, 3);
  ctx.fillRect(r.x + r.w * 0.275, r.y + r.h * 0.4, r.w * 0.035, 3);
  ctx.fillStyle = 'rgba(120,60,50,0.6)';
  ctx.fillRect(r.x + r.w * 0.215, r.y + r.h * 0.66, r.w * 0.07, 2);
  vShade(ctx, r, 0.72, 1.03, 0, 0.25);
  // swatches
  const sw: Record<SwatchName, string> = {
    pants: k.pants,
    skin: '#d9a582',
    visor: '#a9c0d0',
    boot: '#15171a',
    holder: '#e9eaea',
    steel: '#b4bec8',
    tape: '#121416',
    white: '#eceeed',
    helmet: k.helmet,
    dark: '#191c20',
  };
  for (const n of SWATCH_NAMES) {
    const s = swatch(n);
    ctx.fillStyle = sw[n];
    ctx.fillRect(s.x - 4, s.y - 4, s.w + 8, s.h + 8);
  }
}

export function paintKitCanvas(team: TeamInfo): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = ATLAS;
  c.height = ATLAS;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = team.kit.jersey;
  ctx.fillRect(0, 0, ATLAS, ATLAS);
  const n = team.roster.length;
  const cells = n <= 6 ? 6 : 12;
  for (let i = 0; i < Math.min(n, cells); i++) {
    const p = team.roster[i];
    paintTorso(ctx, torsoCell(i, n), team, p.number, p.name);
  }
  paintShared(ctx, team.kit);
  return c;
}

export function createKitTexture(team: TeamInfo): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(paintKitCanvas(team));
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Shared roughness map (green channel) in the atlas layout at quarter size. */
export function createRoughnessTexture(): THREE.CanvasTexture {
  const S = 256;
  const k = S / ATLAS;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  const put = (r: Rect, rough: number): void => {
    const g = Math.round(rough * 255);
    ctx.fillStyle = `rgb(0,${g},0)`;
    ctx.fillRect(Math.floor((r.x - 4) * k), Math.floor((r.y - 4) * k), Math.ceil((r.w + 8) * k), Math.ceil((r.h + 8) * k));
  };
  put({ x: 4, y: 4, w: ATLAS - 8, h: ATLAS - 8 }, 0.88);
  put(CELL.pad, 0.7);
  put(CELL.glove, 0.75);
  put(CELL.stick, 0.45);
  put(CELL.gstick, 0.5);
  put(CELL.cage, 0.4);
  put(CELL.helmet, 0.3);
  put(CELL.face, 0.6);
  put(swatch('skin'), 0.6);
  put(swatch('visor'), 0.08);
  put(swatch('boot'), 0.5);
  put(swatch('holder'), 0.45);
  put(swatch('steel'), 0.25);
  put(swatch('tape'), 0.8);
  put(swatch('helmet'), 0.3);
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}
