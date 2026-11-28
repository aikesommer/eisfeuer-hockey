/**
 * The ice sheet: under-ice paint (Canvas2D, exactly per src/shared/rink.ts), scratch layer, shader with a
 * Fresnel-weighted planar reflection added on top of the bright paint, and the mirror-camera pass.
 */
import * as THREE from 'three';
import { FACEOFF_SPOTS, RINK } from '../../shared/rink';
import type { Quality } from '../../shared/types';
import { canvasTexture, MeshBuilder, makeStations } from '../core/util';

const RED = '#c8102e';
const BLUE = '#1848a8';

export const ICE_WORDMARKS: readonly [string, string] = ['NORDWERK', 'FROSTQUELL'];

function paintIce(g: CanvasRenderingContext2D, w: number, h: number, rnd: () => number): void {
  const S = w / RINK.length;
  const X = (x: number): number => (x + RINK.halfL) * S;
  const Z = (z: number): number => (z + RINK.halfW) * (h / RINK.width); // canvas top = far side (-z)
  g.fillStyle = '#eef4fa';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 240; i++) {
    // soft cloudy variation of the ice
    g.fillStyle = `rgba(${(205 + rnd() * 35) | 0},${(224 + rnd() * 22) | 0},${(240 + rnd() * 15) | 0},0.10)`;
    g.beginPath();
    g.ellipse(rnd() * w, rnd() * h, 30 + rnd() * 120, 14 + rnd() * 50, rnd() * 3, 0, 7);
    g.fill();
  }
  const vline = (x: number, wd: number, col: string): void => {
    g.fillStyle = col;
    g.fillRect(X(x) - (wd * S) / 2, 0, wd * S, h);
  };
  const circle = (x: number, z: number, r: number, col: string, lw = 0.05): void => {
    g.strokeStyle = col;
    g.lineWidth = Math.max(lw * S, 1.6);
    g.beginPath();
    g.arc(X(x), Z(z), r * S, 0, 7);
    g.stroke();
  };
  const dot = (x: number, z: number, r: number, col: string): void => {
    g.fillStyle = col;
    g.beginPath();
    g.arc(X(x), Z(z), r * S, 0, 7);
    g.fill();
  };
  const seg = (x0: number, z0: number, x1: number, z1: number, col: string, lw = 0.05): void => {
    g.strokeStyle = col;
    g.lineWidth = Math.max(lw * S, 1.6);
    g.beginPath();
    g.moveTo(X(x0), Z(z0));
    g.lineTo(X(x1), Z(z1));
    g.stroke();
  };

  // creases first (light blue with red outline), then the lines on top
  for (const sx of [-1, 1]) {
    const gx = sx * RINK.goalLineX;
    const half = 1.22;
    const ang = Math.asin(half / RINK.creaseR);
    g.fillStyle = '#a9d4f0';
    g.strokeStyle = RED;
    g.lineWidth = Math.max(0.05 * S, 1.6);
    g.beginPath();
    g.moveTo(X(gx), Z(-half));
    if (sx < 0) g.arc(X(gx), Z(0), RINK.creaseR * S, -ang, ang);
    else g.arc(X(gx), Z(0), RINK.creaseR * S, Math.PI + ang, Math.PI - ang, true);
    g.lineTo(X(gx), Z(half));
    g.closePath();
    g.fill();
    g.stroke();
  }

  vline(-RINK.blueLineX, RINK.lineW, BLUE);
  vline(RINK.blueLineX, RINK.lineW, BLUE);
  vline(-RINK.goalLineX, Math.max(RINK.goalLineW, 2 / S), RED);
  vline(RINK.goalLineX, Math.max(RINK.goalLineW, 2 / S), RED);
  vline(0, RINK.lineW, RED);

  // referee crease at the scorer's side (+z)
  g.strokeStyle = RED;
  g.lineWidth = Math.max(0.05 * S, 1.6);
  g.beginPath();
  g.arc(X(0), Z(RINK.halfW), 3.05 * S, Math.PI, 2 * Math.PI);
  g.stroke();

  // centre motif: pale disc, snow crystal and flame (original design for "Eisfeuer")
  g.save();
  g.translate(X(0), Z(0));
  g.fillStyle = 'rgba(240,246,252,0.94)';
  g.beginPath();
  g.arc(0, 0, (RINK.circleR - 0.12) * S, 0, 7);
  g.fill();
  g.strokeStyle = '#2a63c4';
  g.lineCap = 'round';
  g.lineWidth = 0.2 * S;
  for (let i = 0; i < 6; i++) {
    g.rotate(Math.PI / 3);
    g.beginPath();
    g.moveTo(0, -1.2 * S);
    g.lineTo(0, -3.7 * S);
    g.moveTo(0, -2.4 * S);
    g.lineTo(0.75 * S, -3.15 * S);
    g.moveTo(0, -2.4 * S);
    g.lineTo(-0.75 * S, -3.15 * S);
    g.moveTo(0, -3.1 * S);
    g.lineTo(0.45 * S, -3.55 * S);
    g.moveTo(0, -3.1 * S);
    g.lineTo(-0.45 * S, -3.55 * S);
    g.stroke();
  }
  g.strokeStyle = '#8fc4ee';
  g.lineWidth = 0.09 * S;
  g.beginPath();
  for (let i = 0; i <= 6; i++) {
    const t = (i * Math.PI) / 3 + Math.PI / 6;
    const px = Math.cos(t) * 2.05 * S;
    const py = Math.sin(t) * 2.05 * S;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.stroke();
  g.fillStyle = '#ee5a1c';
  g.beginPath();
  g.moveTo(0, -1.75 * S);
  g.bezierCurveTo(1.5 * S, -0.4 * S, 1.15 * S, 1.4 * S, 0, 1.6 * S);
  g.bezierCurveTo(-1.25 * S, 1.4 * S, -1.25 * S, 0.2 * S, -0.5 * S, -0.5 * S);
  g.bezierCurveTo(-0.5 * S, 0.2 * S, 0, 0.1 * S, 0, -1.75 * S);
  g.fill();
  g.fillStyle = '#ffcf3a';
  g.beginPath();
  g.moveTo(0.05 * S, -0.35 * S);
  g.bezierCurveTo(0.75 * S, 0.4 * S, 0.6 * S, 1.3 * S, 0.02 * S, 1.42 * S);
  g.bezierCurveTo(-0.6 * S, 1.3 * S, -0.55 * S, 0.7 * S, -0.2 * S, 0.3 * S);
  g.bezierCurveTo(-0.15 * S, 0.6 * S, 0.05 * S, 0.5 * S, 0.05 * S, -0.35 * S);
  g.fill();
  g.restore();

  // circles, spots, hash marks
  circle(0, 0, RINK.circleR, BLUE);
  for (const sp of FACEOFF_SPOTS) {
    if (sp.zone === 'centre') {
      dot(sp.x, sp.z, 0.15, BLUE);
      continue;
    }
    dot(sp.x, sp.z, 0.3, RED);
    if (sp.zone !== 'end') continue;
    circle(sp.x, sp.z, RINK.circleR, RED);
    const hx = 0.86;
    const hz = Math.sqrt(RINK.circleR * RINK.circleR - hx * hx);
    for (const dx of [-1, 1]) {
      for (const dz of [-1, 1]) {
        seg(sp.x + dx * hx, sp.z + dz * hz, sp.x + dx * hx, sp.z + dz * (hz + 0.61), RED);
        seg(sp.x + dx * 0.6, sp.z + dz * 0.23, sp.x + dx * 1.8, sp.z + dz * 0.23, RED);
        seg(sp.x + dx * 0.6, sp.z + dz * 0.23, sp.x + dx * 0.6, sp.z + dz * 1.14, RED);
      }
    }
  }

  // two fictional in-ice wordmarks (readable from the +z camera side)
  g.globalAlpha = 0.6;
  g.fillStyle = '#0b3f8f';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const marks: Array<[string, number]> = [
    [ICE_WORDMARKS[0], -12.1],
    [ICE_WORDMARKS[1], 12.1],
  ];
  for (const [text, x] of marks) {
    let size = 1.45 * S;
    g.font = `800 ${size}px system-ui, Arial, sans-serif`;
    const mw = g.measureText(text).width;
    const maxW = 7.6 * S;
    if (mw > maxW) {
      size *= maxW / mw;
      g.font = `800 ${size}px system-ui, Arial, sans-serif`;
    }
    g.fillText(text, X(x), Z(0));
    g.fillRect(X(x) - 3.4 * S, Z(0) + size * 0.62, 6.8 * S, 0.1 * S);
  }
  g.globalAlpha = 1;
}

function paintScratches(g: CanvasRenderingContext2D, w: number, h: number, rnd: () => number): void {
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  g.lineCap = 'round';
  for (let i = 0; i < 460; i++) {
    g.strokeStyle = `rgba(255,255,255,${0.1 + rnd() * 0.35})`;
    g.lineWidth = 0.6 + rnd() * 1.2;
    const x = rnd() * w;
    const y = rnd() * h;
    const a = rnd() * 7;
    const len = 20 + rnd() * 150;
    const bend = (rnd() - 0.5) * 80;
    // draw each stroke with wrap-around copies so the texture tiles
    for (const ox of [0, -w, w]) {
      for (const oy of [0, -h, h]) {
        const ex = x + Math.cos(a) * len;
        const ey = y + Math.sin(a) * len;
        if (Math.max(x, ex) + ox < -90 || Math.min(x, ex) + ox > w + 90 || Math.max(y, ey) + oy < -90 || Math.min(y, ey) + oy > h + 90) continue;
        g.beginPath();
        g.moveTo(x + ox, y + oy);
        g.quadraticCurveTo(x + ox + (Math.cos(a) * len) / 2 + bend, y + oy + (Math.sin(a) * len) / 2, ex + ox, ey + oy);
        g.stroke();
      }
    }
  }
}

const VERT = /* glsl */ `
uniform mat4 uTexMatrix;
varying vec3 vW;
varying vec4 vR;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vR = uTexMatrix * w;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tPaint;
uniform sampler2D tScratch;
uniform sampler2D tRefl;
uniform float uBright;
uniform float uReflGain;
uniform float uOcclusion;
uniform float uSpec;
uniform float uRigY;
varying vec3 vW;
varying vec4 vR;
void main() {
  vec2 uv = vec2(vW.x / ${RINK.length.toFixed(3)} + 0.5, 0.5 - vW.z / ${RINK.width.toFixed(3)});
  vec3 paint = texture2D(tPaint, uv).rgb;
  vec2 suv = vW.xz * 0.19;
  float s1 = texture2D(tScratch, suv).r;
  float s2 = texture2D(tScratch, suv * 0.37 + 0.31).r;
  float wear = clamp(s1 * 0.8 + s2 * 0.55, 0.0, 1.0);

  vec3 V = normalize(cameraPosition - vW);
  float ndv = clamp(V.y, 0.0, 1.0);
  float fres = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
  // reflection weight: Fresnel, lifted for the flat TV angle, broken up by the scratches
  float k = clamp(1.9 * fres + 0.13, 0.0, 0.6) * (1.0 - 0.6 * wear);

  // the base stays bright: paint is never mixed away, reflection and sheen are added on top
  vec3 col = paint * uBright + wear * 0.03;

  // soft streaks of the light rig: four rows of fixtures along x. The rough-ice lobe is stretched towards the
  // viewer, so only its tail reaches the picture; the fixtures break the rows into separate streaks.
  vec2 v2 = normalize(V.yz);
  float lobe = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 l2 = normalize(vec2(uRigY, -9.0 + 6.0 * float(i) - vW.z));
    lobe += pow(max(normalize(v2 + l2).x, 0.0), 48.0);
  }
  float tt = uRigY / max(V.y, 0.08);
  float fix = 0.55 + 0.45 * cos((vW.x - V.x * tt) * 1.5708);
  col += vec3(1.0, 0.985, 0.96) * (min(lobe, 1.2) * fix * uSpec * (0.6 + 0.9 * s1) * (1.0 - 0.4 * s2));

#ifdef USE_REFL
  vec2 ruv = vR.xy / vR.w;
  ruv.y += (s1 - 0.25) * 0.007;
  vec4 refl = vec4(0.0);
  for (int i = 0; i < 5; i++) {
    float o = (float(i) - 2.0) * 0.011;
    refl += texture2D(tRefl, ruv + vec2(0.0, o), 0.8);
  }
  refl *= 0.2;
  // objects in the mirror shade the paint slightly (alpha = coverage) and add their own colour
  col = col * (1.0 - uOcclusion * refl.a * k) + refl.rgb * (k * uReflGain);
#endif

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export interface Ice {
  readonly mesh: THREE.Mesh;
  /** transparent sheet that only shows the shadow map (mid/high) */
  readonly catcher: THREE.Mesh;
  readonly reflectionEnabled: boolean;
  setQuality(q: Quality): void;
  /** Renders the mirror image of all objects on the reflect layer into the low-resolution target. */
  renderReflection(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void;
  dispose(): void;
}

const REFL_SIZE: Record<Quality, [number, number]> = { low: [0, 0], mid: [384, 192], high: [640, 320] };

export function createIce(reflectLayer: number, rnd: () => number, rigY: number): Ice {
  const paint = canvasTexture(2048, 872, (g, w, h) => paintIce(g, w, h, rnd), { anisotropy: 8 });
  const scratch = canvasTexture(512, 512, (g, w, h) => paintScratches(g, w, h, rnd), { srgb: false, repeatS: true, repeatT: true, anisotropy: 4 });

  const target = new THREE.WebGLRenderTarget(REFL_SIZE.mid[0], REFL_SIZE.mid[1], {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
  });
  const texMatrix = new THREE.Matrix4();
  const mirror = new THREE.PerspectiveCamera();
  mirror.layers.set(reflectLayer);

  const b = new MeshBuilder();
  const st = makeStations(16, false);
  const centre = b.v(0, 0, 0);
  const ring: number[] = [];
  for (let i = 0; i < st.length - 1; i++) ring.push(b.v(st[i].cx, 0, st[i].cz));
  for (let i = 0; i < ring.length; i++) b.tri(centre, ring[(i + 1) % ring.length], ring[i]);
  const geo = b.build();

  const material = new THREE.ShaderMaterial({
    uniforms: {
      tPaint: { value: paint },
      tScratch: { value: scratch },
      tRefl: { value: target.texture },
      uTexMatrix: { value: texMatrix },
      uBright: { value: 0.94 },
      uReflGain: { value: 1.25 },
      uOcclusion: { value: 1.5 },
      uSpec: { value: 0.55 },
      uRigY: { value: rigY },
    },
    defines: { USE_REFL: '' },
    vertexShader: VERT,
    fragmentShader: FRAG,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'ice';

  const catcherMat = new THREE.ShadowMaterial({ opacity: 0.3, color: 0x0a1830, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const catcher = new THREE.Mesh(geo, catcherMat);
  catcher.name = 'ice-shadow';
  catcher.position.y = 0.002;
  catcher.receiveShadow = true;
  catcher.renderOrder = 1;

  let enabled = true;
  const up = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const clearCol = new THREE.Color();

  return {
    mesh,
    catcher,
    get reflectionEnabled() {
      return enabled;
    },
    setQuality(q: Quality): void {
      const on = q !== 'low';
      if (on) {
        const [w, h] = REFL_SIZE[q];
        if (target.width !== w || target.height !== h) target.setSize(w, h);
      }
      if (on !== enabled) {
        enabled = on;
        if (on) material.defines = { USE_REFL: '' };
        else material.defines = {};
        material.needsUpdate = true;
      }
    },
    renderReflection(renderer, scene, camera): void {
      if (!enabled) return;
      // real camera mirrored about the ice plane (y = 0): same projection, looking up from below
      mirror.projectionMatrix.copy(camera.projectionMatrix);
      mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      mirror.position.set(camera.position.x, -camera.position.y, camera.position.z);
      up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      up.y = -up.y;
      mirror.up.copy(up);
      camera.getWorldDirection(fwd);
      mirror.lookAt(camera.position.x + fwd.x, -(camera.position.y + fwd.y), camera.position.z + fwd.z);
      mirror.updateMatrixWorld();
      texMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);

      const bg = scene.background;
      renderer.getClearColor(clearCol);
      const clearAlpha = renderer.getClearAlpha();
      scene.background = null;
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, mirror);
      renderer.setRenderTarget(null);
      renderer.setClearColor(clearCol, clearAlpha);
      scene.background = bg;
    },
    dispose(): void {
      geo.dispose();
      material.dispose();
      catcherMat.dispose();
      paint.dispose();
      scratch.dispose();
      target.dispose();
    },
  };
}
