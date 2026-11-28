// Throwaway look probe: procedural arena + procedural gear-based players at broadcast camera distance.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

const L = 30.48, W = 12.955, R = 8.53, GX = 27.13, D2R = Math.PI / 180;
const w = window as any;
try { localStorage.setItem('eisfeuer.probe', '1'); w.__storage = 'ok'; } catch (e) { w.__storage = 'throws:' + (e as Error).name; }

const app = document.getElementById('app')!;
const canvas = document.createElement('canvas'); app.appendChild(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const DPR = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(DPR); renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x06080d);
const camera = new THREE.PerspectiveCamera(24, innerWidth / innerHeight, 1, 200);
camera.position.set(14, 13, 25); camera.lookAt(16.5, 0.8, -1.5);

scene.add(new THREE.HemisphereLight(0xffffff, 0x9fb4c8, 1.15));
const sun = new THREE.DirectionalLight(0xffffff, 1.7); sun.position.set(22, 30, 10); sun.target.position.set(16, 0, -2); scene.add(sun, sun.target);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -22; sc.right = 22; sc.top = 16; sc.bottom = -16; sc.near = 5; sc.far = 60; sun.shadow.radius = 6; sun.shadow.bias = -0.0005;

function rinkShape() {
  const s = new THREE.Shape();
  s.moveTo(-L + R, -W); s.lineTo(L - R, -W); s.absarc(L - R, -W + R, R, -Math.PI / 2, 0, false);
  s.lineTo(L, W - R); s.absarc(L - R, W - R, R, 0, Math.PI / 2, false);
  s.lineTo(-L + R, W); s.absarc(-L + R, W - R, R, Math.PI / 2, Math.PI, false);
  s.lineTo(-L, -W + R); s.absarc(-L + R, -W + R, R, Math.PI, Math.PI * 1.5, false); return s;
}
// ---- procedural ice texture (lines, creases, circles, pre-seeded skate marks)
function iceTexture() {
  const cw = 2048, ch = Math.round(cw * W / L), c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const g = c.getContext('2d')!, k = cw / (2 * L), X = (x: number) => (x + L) * k, Y = (y: number) => (y + W) * k;
  g.fillStyle = '#eef4f8'; g.fillRect(0, 0, cw, ch);
  let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${200 + rnd() * 40 | 0},${222 + rnd() * 25 | 0},240,${0.05 + rnd() * 0.06})`; g.beginPath(); g.ellipse(rnd() * cw, rnd() * ch, 30 + rnd() * 120, 20 + rnd() * 60, rnd() * 3, 0, 7); g.fill(); }
  const line = (x: number, wd: number, col: string) => { g.fillStyle = col; g.fillRect(X(x) - wd * k / 2, 0, wd * k, ch); };
  line(0, 0.30, '#c8202a'); line(-7.62, 0.30, '#1c4fa3'); line(7.62, 0.30, '#1c4fa3'); line(-GX, 0.07, '#c8202a'); line(GX, 0.07, '#c8202a');
  g.lineWidth = 0.07 * k; const circ = (x: number, y: number, r: number, col: string) => { g.strokeStyle = col; g.beginPath(); g.arc(X(x), Y(y), r * k, 0, 7); g.stroke(); };
  const dot = (x: number, y: number, col: string) => { g.fillStyle = col; g.beginPath(); g.arc(X(x), Y(y), 0.3 * k, 0, 7); g.fill(); };
  circ(0, 0, 4.57, '#1c4fa3'); dot(0, 0, '#1c4fa3');
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { circ(sx * 21.03, sy * 6.71, 4.57, '#c8202a'); dot(sx * 21.03, sy * 6.71, '#c8202a'); dot(sx * 6.1, sy * 6.71, '#c8202a'); }
  for (const sx of [-1, 1]) { g.fillStyle = '#a9d4ee'; g.strokeStyle = '#c8202a'; g.beginPath(); g.arc(X(sx * GX), Y(0), 1.83 * k, sx > 0 ? Math.PI / 2 : -Math.PI / 2, sx > 0 ? Math.PI * 1.5 : Math.PI / 2); g.closePath(); g.fill(); g.stroke(); }
  g.lineWidth = 1; for (let i = 0; i < 900; i++) { g.strokeStyle = `rgba(150,172,190,${0.25 + rnd() * 0.35})`; g.beginPath(); const x = rnd() * cw, y = rnd() * ch, r = 20 + rnd() * 160, a = rnd() * 6.28; g.arc(x, y, r, a, a + 0.3 + rnd() * 1.1); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const shapeGeo = new THREE.ShapeGeometry(rinkShape(), 20);
{ const p = shapeGeo.attributes.position, uv = shapeGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + L) / (2 * L), (p.getY(i) + W) / (2 * W)); }
const mirror = new Reflector(shapeGeo, { textureWidth: Math.round(innerWidth * DPR * 0.5), textureHeight: Math.round(innerHeight * DPR * 0.5), color: 0x9aa7b0, clipBias: 0.003 });
mirror.rotation.x = -Math.PI / 2; scene.add(mirror);
const iceMat = new THREE.MeshStandardMaterial({ map: iceTexture(), transparent: true, roughness: 0.22, metalness: 0 });
iceMat.onBeforeCompile = (sh) => { // fresnel-weighted transparency so grazing angles show the planar reflection
  sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n float fres = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);\n diffuseColor.a = mix(0.90, 0.42, fres);');
};
const ice = new THREE.Mesh(shapeGeo, iceMat); ice.rotation.x = -Math.PI / 2; ice.position.y = 0.004; ice.receiveShadow = true; scene.add(ice);

// ---- boards + glass as strips along the rink outline
function strip(y0: number, y1: number, mat: THREE.Material) {
  const pts = rinkShape().getPoints(18), pos: number[] = [], uv: number[] = [], idx: number[] = []; let len = 0;
  for (let i = 0; i <= pts.length; i++) { const a = pts[i % pts.length], b = pts[(i + pts.length - 1) % pts.length]; if (i > 0) len += a.distanceTo(b); pos.push(a.x, y0, -a.y, a.x, y1, -a.y); uv.push(len / 6, 0, len / 6, 1); if (i > 0) { const n = i * 2; idx.push(n - 2, n - 1, n, n - 1, n + 1, n); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
function boardTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d')!;
  g.fillStyle = '#f3f4f2'; g.fillRect(0, 0, 1024, 128); g.fillStyle = '#e6c62c'; g.fillRect(0, 108, 1024, 20); g.fillStyle = '#1c4fa3'; g.fillRect(0, 0, 1024, 9);
  const ads = [['#0e3b6e', 'NORDWIND'], ['#b3261e', 'EISFEUER LIGA'], ['#1d6b45', 'TANNWALD BRÄU'], ['#22262e', 'POLARSTROM']];
  ads.forEach((a, i) => { g.fillStyle = a[0]; g.fillRect(i * 256 + 14, 22, 228, 74); g.fillStyle = '#fff'; g.font = 'bold 30px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(a[1], i * 256 + 128, 60, 210); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
const boards = strip(0, 1.07, new THREE.MeshStandardMaterial({ map: boardTexture(), side: THREE.DoubleSide, roughness: 0.45 })); boards.receiveShadow = true; scene.add(boards);
scene.add(strip(1.07, 2.7, new THREE.MeshStandardMaterial({ color: 0xbfd9e6, transparent: true, opacity: 0.13, side: THREE.DoubleSide, roughness: 0.05, depthWrite: false })));

// ---- stands + instanced crowd cards
const standMat = new THREE.MeshStandardMaterial({ color: 0x1a1f29, roughness: 0.9 });
const farStand = new THREE.Mesh(new THREE.PlaneGeometry(84, 22), standMat); farStand.position.set(0, 6.4, -24.5); farStand.rotation.x = -Math.PI / 2 + Math.atan2(10.5, 18); scene.add(farStand);
function personTexture() { const c = document.createElement('canvas'); c.width = 64; c.height = 96; const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 22, 15, 0, 7); g.fill(); g.beginPath(); g.moveTo(4, 96); g.quadraticCurveTo(4, 40, 32, 40); g.quadraticCurveTo(60, 40, 60, 96); g.fill(); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(4, 62, 56, 34); return new THREE.CanvasTexture(c); }
const rows = 18, perRow = 150, crowd = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.52, 0.78), new THREE.MeshBasicMaterial({ map: personTexture(), alphaTest: 0.5 }), rows * perRow);
{ const m = new THREE.Matrix4(), col = new THREE.Color(); let s = 99, n = 0; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const pal = [0x12508f, 0xe8eef4, 0x30343c, 0x8b1f1a, 0x55606e, 0xc9a227, 0x2a4a3a, 0x7a8794];
  for (let r = 0; r < rows; r++) for (let i = 0; i < perRow; i++) { if (rnd() < 0.08) { m.makeScale(0, 0, 0); } else { m.makeTranslation(-41 + i * 0.55 + rnd() * 0.1, 1.75 + r * 0.58 + rnd() * 0.06, -15.6 - r * 1.0); }
    crowd.setMatrixAt(n, m); col.setHex(pal[(rnd() * pal.length) | 0]).multiplyScalar(0.55 + rnd() * 0.35); crowd.setColorAt(n, col); n++; } }
scene.add(crowd);

// ---- goal (frame + alpha-tested net)
function netTexture() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(14, 10); return t; }
function goal(sx: number) {
  const gr = new THREE.Group(), red = new THREE.MeshStandardMaterial({ color: 0xc8202a, roughness: 0.35, metalness: 0.3 });
  const pipe = (len: number) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, len, 8), red); m.castShadow = true; return m; };
  const p1 = pipe(1.22); p1.position.set(0, 0.61, 0.915); const p2 = pipe(1.22); p2.position.set(0, 0.61, -0.915); const cb = pipe(1.83); cb.rotation.x = Math.PI / 2; cb.position.set(0, 1.22, 0);
  const net = new THREE.MeshBasicMaterial({ map: netTexture(), alphaTest: 0.4, side: THREE.DoubleSide, color: 0xe8edf2 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(1.83, 1.22), net); back.rotation.y = Math.PI / 2; back.position.set(1.0, 0.61, 0);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.83), net); top.rotation.set(-Math.PI / 2, 0, 0); top.position.set(0.5, 1.22, 0);
  const s1 = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.22), net); s1.position.set(0.5, 0.61, 0.915); const s2 = s1.clone(); s2.position.z = -0.915;
  gr.add(p1, p2, cb, back, top, s1, s2); gr.position.set(sx * GX, 0, 0); if (sx < 0) gr.rotation.y = Math.PI; return gr;
}
scene.add(goal(1), goal(-1));

// ---- procedural gear-based player (segmented FK probe; the real plan uses one skinned mesh)
function numberTexture(n: number, col: string) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; g.fillStyle = col; g.font = '900 52px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 32, 35); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
type Kit = { jersey: number; trim: number; pants: number; socks: number; helmet: number; num: string };
function limb(rTop: number, rBot: number, len: number, mat: THREE.Material) {
  const g = new THREE.CylinderGeometry(rTop, rBot, len, 10, 1); g.translate(0, -len / 2, 0); const m = new THREE.Mesh(g, mat); m.castShadow = true;
  const j = new THREE.Mesh(new THREE.SphereGeometry(rTop, 10, 8), mat); j.castShadow = true; m.add(j); return m;
}
function ring(r: number, h: number, y: number, mat: THREE.Material) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12, 1, true), mat); m.position.y = y; return m; }
function player(kit: Kit, num: number, phase: number, goalie = false) {
  const M = (c: number, rough = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: rough });
  const jersey = M(kit.jersey, 0.85), trim = M(kit.trim, 0.85), pants = M(kit.pants, 0.8), socks = M(kit.socks, 0.85), helmet = M(kit.helmet, 0.25), glove = M(kit.trim === 0xffffff ? kit.jersey : kit.trim, 0.7), black = M(0x111317, 0.5), steel = M(0xcfd6dc, 0.2), skin = M(0xd9a988, 0.7), wood = M(0x2a2d33, 0.5), tape = M(0xf2f2f2, 0.8);
  const root = new THREE.Group(), s = Math.sin(phase), lean = (goalie ? 22 : 42) * D2R;
  const legs = [ // [flex, knee, abduct] support leg / push leg swap with phase sign
    s >= 0 ? [52, 88, 4] : [-12 - 10 * -s, 28, 24], s >= 0 ? [-12 - 10 * s, 28, 24] : [52, 88, 4]];
  if (goalie) { legs[0] = [38, 62, 14]; legs[1] = [38, 62, 14]; }
  const sup = legs[s >= 0 || goalie ? 0 : 1], hipH = 0.43 * Math.cos(sup[0] * D2R) + 0.42 * Math.cos((sup[0] - sup[1]) * D2R) + 0.17;
  const hips = new THREE.Group(); hips.position.y = hipH; root.add(hips);
  const torso = new THREE.Group(); torso.rotation.z = -lean; hips.add(torso);
  const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.185, 0.1, 6, 14), pants); pelvis.scale.set(0.82, 1, 1.12); pelvis.position.y = 0.02; pelvis.castShadow = true; torso.add(pelvis);
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.215, 0.26, 8, 16), jersey); chest.scale.set(0.74, 1, 1.18); chest.position.y = 0.36; chest.castShadow = true; torso.add(chest);
  const hem = ring(0.222, 0.05, 0.13, trim); hem.scale.set(0.74, 1, 1.18); torso.add(hem);
  const yoke = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.36, 6, 12), trim); yoke.rotation.x = Math.PI / 2; yoke.position.set(0, 0.56, 0); yoke.scale.set(1.15, 1, 0.8); yoke.castShadow = true; torso.add(yoke);
  const nb = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.25), new THREE.MeshBasicMaterial({ map: numberTexture(num, kit.num), transparent: true, depthWrite: false })); nb.position.set(-0.168, 0.36, 0); nb.rotation.y = -Math.PI / 2; torso.add(nb);
  const head = new THREE.Group(); head.position.set(0.02, 0.74, 0); head.rotation.z = lean * 0.85; torso.add(head);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), skin); face.position.set(0.012, -0.02, 0); face.scale.set(1, 1.1, 0.9); head.add(face);
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.122, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), helmet); helm.scale.set(1.12, 1.0, 0.95); helm.position.y = 0.012; helm.castShadow = true; head.add(helm);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 6, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.42, Math.PI * 0.2), new THREE.MeshStandardMaterial({ color: 0x1b2228, roughness: 0.05, metalness: 0.6 })); visor.scale.set(1.12, 1, 0.95); visor.position.y = 0.012; head.add(visor);
  const hands: THREE.Object3D[] = [];
  for (const side of [1, -1]) { // arms: side=+1 is right (+Z)
    const sh = new THREE.Group(); sh.position.set(0.0, 0.55, side * 0.235); torso.add(sh);
    const up = limb(0.082, 0.07, 0.3, jersey); up.rotation.z = (side > 0 ? 38 : 62) * D2R; up.rotation.x = side * (side > 0 ? -8 : 26) * D2R; sh.add(up);
    const fo = limb(0.07, 0.062, 0.27, jersey); fo.position.y = -0.3; fo.rotation.z = (side > 0 ? 42 : 50) * D2R; fo.rotation.x = side * (side > 0 ? 30 : 34) * D2R; up.add(fo);
    fo.add(ring(0.071, 0.045, -0.17, trim));
    const gl = new THREE.Mesh(new THREE.BoxGeometry(0.12, goalie ? 0.34 : 0.17, goalie ? 0.3 : 0.13), goalie ? tape : glove); gl.position.y = -0.33; gl.castShadow = true; fo.add(gl); hands.push(gl);
  }
  legs.forEach((lg, i) => {
    const side = i === 0 ? 1 : -1, th = limb(0.125, 0.1, 0.43, pants); th.position.set(0, -0.02, side * 0.115); th.rotation.z = lg[0] * D2R; th.rotation.x = side * lg[2] * D2R; hips.add(th);
    const shn = limb(0.088, 0.066, 0.42, socks); shn.position.y = -0.43; shn.rotation.z = -lg[1] * D2R; th.add(shn);
    shn.add(ring(0.084, 0.05, -0.12, trim), ring(0.08, 0.03, -0.2, trim));
    const ft = new THREE.Group(); ft.position.y = -0.42; ft.rotation.z = (lg[1] - lg[0]) * D2R; ft.rotation.x = -side * lg[2] * D2R; shn.add(ft);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.11, 0.095), black); boot.position.set(0.05, -0.06, 0); boot.castShadow = true; ft.add(boot);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.045, 0.012), steel); blade.position.set(0.05, -0.14, 0); ft.add(blade);
    if (goalie) { const pad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.8, 0.29), tape); pad.position.set(0.09, -0.12, side * 0.02); pad.castShadow = true; shn.add(pad); const st = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.09, 0.295), trim); st.position.set(0.09, -0.02, side * 0.02); shn.add(st); }
  });
  // stick: from top hand (left) to blade on the ice in front-right
  root.updateMatrixWorld(true); const hw = new THREE.Vector3(); hands[1].getWorldPosition(hw);
  const bladeP = new THREE.Vector3(0.95, 0.03, 0.42), dir = bladeP.clone().sub(hw), len = dir.length();
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.03, len, 0.022), wood); shaft.position.copy(hw).addScaledVector(dir, 0.5); shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()); shaft.castShadow = true; root.add(shaft);
  const bl = new THREE.Mesh(new THREE.BoxGeometry(goalie ? 0.36 : 0.27, 0.07, 0.012), tape); bl.position.set(bladeP.x + 0.1, 0.04, bladeP.z); bl.castShadow = true; root.add(bl);
  return root;
}
const A: Kit = { jersey: 0x12508f, trim: 0xffffff, pants: 0x0c2f57, socks: 0x12508f, helmet: 0x0c2f57, num: '#ffffff' };
const B: Kit = { jersey: 0xf2f3f1, trim: 0xb3261e, pants: 0x20242b, socks: 0xf2f3f1, helmet: 0xe9ebe8, num: '#b3261e' };
const spots: [Kit, number, number, number, number, boolean?][] = [
  [A, 9, 15.2, 1.6, -18], [A, 17, 22.6, -7.2, 78], [A, 88, 24.4, 0.4, -170], [A, 4, 9.6, 5.4, -25], [A, 27, 9.2, -5.6, 14],
  [B, 55, 17.6, 0.9, 168], [B, 12, 23.4, -5.8, -100], [B, 3, 24.9, 1.3, 20], [B, 71, 14.2, -4.1, 150], [B, 44, 13.0, 4.4, -150],
  [B, 30, 26.1, 0.25, 176, true]];
spots.forEach((p, i) => { const pl = player(p[0], p[1], i * 2.1 + 0.6, !!p[5]); pl.position.set(p[2], 0, p[3]); pl.rotation.y = -p[4] * D2R; scene.add(pl); });
const puck = new THREE.Mesh(new THREE.CylinderGeometry(0.038 * 1.7, 0.038 * 1.7, 0.0254 * 1.7, 16), new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.6 })); puck.position.set(16.25, 0.03, 1.72); puck.castShadow = true; scene.add(puck);
w.__puckPx = (() => { const a = new THREE.Vector3(16.25, 0.03, 1.72).project(camera), b = new THREE.Vector3(16.25 + 0.076, 0.03, 1.72).project(camera); return Math.abs(a.x - b.x) * innerWidth / 2; })();
w.__playerPx = (() => { const a = new THREE.Vector3(15.2, 0, 1.6).project(camera), b = new THREE.Vector3(15.2, 1.85, 1.6).project(camera); return Math.abs(a.y - b.y) * innerHeight / 2; })();

// ---- skinning sanity check: procedurally weighted SkinnedMesh (3 bones), bent on GPU + verified on CPU
{ const h = 2.4, geo = new THREE.CylinderGeometry(0.18, 0.18, h, 12, 24); geo.translate(0, h / 2, 0);
  const pos = geo.attributes.position, si: number[] = [], sw: number[] = []; let top = 0;
  for (let i = 0; i < pos.count; i++) { const t = pos.getY(i) / h * 2, b = Math.max(0, Math.min(1, Math.floor(t))), f = Math.min(1, Math.max(0, t - b)); si.push(b, b + 1, 0, 0); sw.push(1 - f, f, 0, 0); if (pos.getY(i) > pos.getY(top)) top = i; }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  const b0 = new THREE.Bone(), b1 = new THREE.Bone(), b2 = new THREE.Bone(); b1.position.y = h / 2; b2.position.y = h / 2; b0.add(b1); b1.add(b2);
  const sk = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xff2bd6 })); sk.add(b0); sk.bind(new THREE.Skeleton([b0, b1, b2]));
  sk.position.set(20.5, 0, 6.2); b1.rotation.z = -1.0; b2.rotation.z = -0.6; scene.add(sk); sk.updateMatrixWorld(true);
  const v = new THREE.Vector3(); sk.getVertexPosition(top, v); w.__skinTop = [+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)]; }
if (location.hash.includes('close')) { camera.fov = 30; camera.updateProjectionMatrix(); camera.position.set(18.4, 1.9, 6.4); camera.lookAt(15.5, 0.95, 1.7); (document.getElementById('hud') as HTMLElement).style.display = 'none'; }

const gl = renderer.getContext(); const times: number[] = [];
for (let i = 0; i < 6; i++) { const t0 = performance.now(); renderer.render(scene, camera); gl.finish(); times.push(performance.now() - t0); }
w.__info = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, programs: renderer.info.programs?.length, frameMs: times.slice(2).map((t) => Math.round(t)), dpr: DPR, size: [innerWidth, innerHeight], gl: gl.getParameter(gl.VERSION) };
w.__ready = true;
