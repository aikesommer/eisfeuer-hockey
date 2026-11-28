/**
 * Canvas2D textures of the arena: sponsor boards, glass, goal net, scoreboard cube and LED ribbon.
 * All names are invented; visible texts are German.
 */
import type * as THREE from 'three';
import type { TeamInfo } from '../../shared/types';
import { canvasTexture } from '../core/util';

const FONT = 'system-ui, Arial, sans-serif';

/** [text, background, foreground] of the fictional sponsor panels */
const SPONSORS: ReadonlyArray<readonly [string, string, string]> = [
  ['NORDWERK', '#0b3f8f', '#ffffff'],
  ['FROSTQUELL', '#ffffff', '#0a7a6a'],
  ['KRONBERG ENERGIE', '#e2531f', '#ffffff'],
  ['ALPENFUNK', '#ffffff', '#b3122a'],
  ['EISFEUER LIGA', '#101820', '#ffd23a'],
  ['BÄCKEREI HOLM', '#ffffff', '#1c4fb0'],
  ['SPARHAFEN BANK', '#12683a', '#ffffff'],
  ['TANNWALD MÖBEL', '#ffffff', '#5a3414'],
  ['RADIO POLARLICHT', '#5a1f8a', '#ffffff'],
  ['GLETSCHERBLICK REISEN', '#ffffff', '#0b6fb8'],
  ['KUFENSCHLIFF 24', '#f2c400', '#101820'],
  ['AUTOHAUS FERNBLICK', '#ffffff', '#c8102e'],
  ['OPTIK KLARSICHT', '#0e8f9c', '#ffffff'],
  ['ZIMMEREI HOLZBERG', '#ffffff', '#2c5a1e'],
  ['WINTERKORN VERSICHERT', '#1a2a4a', '#ffffff'],
  ['DRUCKEREI BLAUSTEIN', '#ffffff', '#1c3f9c'],
];

export const BOARD_PANELS = SPONSORS.length;

function fitText(g: CanvasRenderingContext2D, text: string, weight: number, size: number, maxW: number): void {
  g.font = `${weight} ${size}px ${FONT}`;
  const mw = g.measureText(text).width;
  if (mw > maxW) g.font = `${weight} ${Math.floor((size * maxW) / mw)}px ${FONT}`;
}

/** One strip of 16 panels; v = 0 is the ice, v = 1 the top of the boards. Kickplate and rail are baked in. */
export function makeBoardTexture(railColor: string): THREE.CanvasTexture {
  return canvasTexture(
    4096,
    128,
    (g, w, h) => {
      g.fillStyle = '#f4f4f1';
      g.fillRect(0, 0, w, h);
      const pw = w / SPONSORS.length;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      SPONSORS.forEach(([text, bg, fg], i) => {
        g.fillStyle = bg;
        g.fillRect(i * pw + 10, 17, pw - 20, 80);
        if (bg === '#ffffff') {
          g.strokeStyle = fg;
          g.lineWidth = 3;
          g.strokeRect(i * pw + 11.5, 18.5, pw - 23, 77);
        }
        g.fillStyle = fg;
        fitText(g, text, 800, 44, pw - 44);
        g.fillText(text, i * pw + pw / 2, 59);
      });
      g.fillStyle = '#f2c400'; // kickplate
      g.fillRect(0, h - 24, w, 24);
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.fillRect(0, h - 25, w, 2);
      g.fillStyle = railColor; // top rail
      g.fillRect(0, 0, w, 11);
    },
    { repeatS: true, anisotropy: 8 },
  );
}

/** One pane: stanchion at the left edge, bright top edge, faint tint and sheen. */
export function makeGlassTexture(): THREE.CanvasTexture {
  return canvasTexture(
    128,
    64,
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = 'rgba(190,225,255,0.07)';
      g.fillRect(0, 0, w, h);
      const gr = g.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0.3, 'rgba(255,255,255,0)');
      gr.addColorStop(0.5, 'rgba(255,255,255,0.09)');
      gr.addColorStop(0.7, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(214,224,234,0.85)';
      g.fillRect(0, 0, 4, h);
      g.fillStyle = 'rgba(235,245,255,0.7)';
      g.fillRect(0, 0, w, 3);
    },
    { repeatS: true, anisotropy: 4 },
  );
}

/** Diamond mesh; averages to a translucent veil at a distance. */
export function makeNetTexture(): THREE.CanvasTexture {
  return canvasTexture(
    32,
    32,
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,255,255,0.95)';
      g.lineWidth = 3.2;
      for (const o of [-w, 0, w]) {
        g.beginPath();
        g.moveTo(o, 0);
        g.lineTo(o + w, h);
        g.moveTo(o + w, 0);
        g.lineTo(o, h);
        g.stroke();
      }
    },
    { repeatS: true, repeatT: true, anisotropy: 2 },
  );
}

export const SCREEN_W = 1024;
export const SCREEN_H = 256;
/** score face: top 192 px of the left half; ribbon: bottom 48 px over the full width */
export const SCORE_RECT = { x: 0, y: 0, w: 512, h: 192 };
export const RIBBON_RECT = { x: 0, y: 208, w: 1024, h: 48 };

export interface ScreenTexture {
  texture: THREE.CanvasTexture;
  /** repaints the score face when the shown values change */
  update(score: readonly [number, number], period: number): void;
}

export function makeScreenTexture(teams: readonly [TeamInfo, TeamInfo]): ScreenTexture {
  let canvas: HTMLCanvasElement | null = null;
  let ctx: CanvasRenderingContext2D | null = null;
  let shown = '';
  const paintScore = (g: CanvasRenderingContext2D, score: readonly [number, number], period: number): void => {
    const { x, y, w, h } = SCORE_RECT;
    g.fillStyle = '#060b14';
    g.fillRect(x, y, w, h);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = teams[0].kit.jersey;
    g.fillRect(x + 12, y + 14, 150, 60);
    g.fillStyle = teams[1].kit.jersey;
    g.fillRect(x + w - 162, y + 14, 150, 60);
    g.fillStyle = '#ffffff';
    g.font = `800 44px ${FONT}`;
    g.fillText(teams[0].short, x + 87, y + 46);
    g.fillText(teams[1].short, x + w - 87, y + 46);
    g.fillStyle = '#ffd23a';
    g.font = `900 84px ${FONT}`;
    g.fillText(`${score[0]} : ${score[1]}`, x + w / 2, y + 58);
    g.fillStyle = '#8fd3ff';
    g.font = `700 34px ${FONT}`;
    g.fillText(`${Math.max(1, period)}. DRITTEL`, x + w / 2, y + 128);
    g.fillStyle = '#ff7a3a';
    g.font = `700 26px ${FONT}`;
    g.fillText('EISFEUER LIGA', x + w / 2, y + 168);
  };
  const texture = canvasTexture(
    SCREEN_W,
    SCREEN_H,
    (g, w, h) => {
      canvas = g.canvas;
      ctx = g;
      g.fillStyle = '#05080e';
      g.fillRect(0, 0, w, h);
      paintScore(g, [0, 0], 1);
      shown = '0:0:1';
      const r = RIBBON_RECT;
      g.fillStyle = '#1a55d8';
      g.fillRect(r.x, r.y, r.w, r.h);
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      g.font = `800 30px ${FONT}`;
      g.fillStyle = '#ffd23a';
      g.fillText('EISFEUER LIGA', r.x + 18, r.y + 26);
      g.fillStyle = '#ffffff';
      const duel = `${teams[0].name.toUpperCase()}  –  ${teams[1].name.toUpperCase()}`;
      fitText(g, duel, 800, 30, 520);
      g.fillText(duel, r.x + 280, r.y + 26);
      g.font = `800 30px ${FONT}`;
      g.fillStyle = '#ffd23a';
      g.fillText('HEIMSPIEL', r.x + 840, r.y + 26);
    },
    { repeatS: true, anisotropy: 4 },
  );
  return {
    texture,
    update(score, period): void {
      const key = `${score[0]}:${score[1]}:${period}`;
      if (key === shown || !ctx || !canvas) return;
      shown = key;
      paintScore(ctx, score, period);
      texture.needsUpdate = true;
    },
  };
}

/** Soft round blob (black, alpha falls off to the edge) for contact shadows. */
export function makeBlobTexture(): THREE.CanvasTexture {
  return canvasTexture(
    64,
    64,
    (g) => {
      g.clearRect(0, 0, 64, 64);
      const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
      gr.addColorStop(0, 'rgba(0,0,0,0.9)');
      gr.addColorStop(0.45, 'rgba(0,0,0,0.5)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
    },
    { anisotropy: 2 },
  );
}
