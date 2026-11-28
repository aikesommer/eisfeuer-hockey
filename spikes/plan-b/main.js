import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const L = 60, W = 26, R = 8.5;
const opt = Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
const REFL = opt.refl !== '0';
const CAM = opt.cam || 'broadcast';

// deterministic rng
let seed = 1234567; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.info.autoReset = false;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04060a);
const LAYER_REFL = 1; // objects that appear in the ice reflection

function rinkPath(off = 0, n = 14) {
  const a = L / 2 + off, b = W / 2 + off, r = R + off, pts = [];
  const corners = [[a - r, b - r, 0], [-(a - r), b - r, Math.PI / 2], [-(a - r), -(b - r), Math.PI], [a - r, -(b - r), 1.5 * Math.PI]];
  for (const [cx, cz, a0] of corners) for (let i = 0; i <= n; i++) { const t = a0 + i / n * Math.PI / 2; pts.push(new THREE.Vector2(cx + Math.cos(t) * r, cz + Math.sin(t) * r)); }
  pts.push(pts[0].clone());
  return pts;
}
function strip(pts, y0, y1, uPerMeter = 1) {
  const pos = [], uv = [], idx = []; let s = 0;
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) s += pts[i].distanceTo(pts[i - 1]);
    pos.push(pts[i].x, y0, pts[i].y, pts[i].x, y1, pts[i].y);
    uv.push(s * uPerMeter, 0, s * uPerMeter, 1);
    if (i > 0) { const k = 2 * i; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ---------- ICE TEXTURE (procedural) ----------
const iceTex = canvasTex(2048, 888, (g, w, h) => {
  const S = w / L, X = x => (x + L / 2) * S, Z = z => (z + W / 2) * S; // canvas top = z=-W/2 (far side)
  g.fillStyle = '#eef4f9'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { // cloudy ice variation
    g.fillStyle = `rgba(${200 + rnd() * 40 | 0},${220 + rnd() * 25 | 0},${238 + rnd() * 17 | 0},0.10)`;
    g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 30 + rnd() * 120, 14 + rnd() * 50, rnd() * 3, 0, 7); g.fill();
  }
  const line = (x, wd, col) => { g.fillStyle = col; g.fillRect(X(x) - wd * S / 2, 0, wd * S, h); };
  line(0, 0.3, '#cf1a2b'); line(-7.62, 0.3, '#1c4fb0'); line(7.62, 0.3, '#1c4fb0'); line(-26.65, 0.06, '#cf1a2b'); line(26.65, 0.06, '#cf1a2b');
  const circ = (x, z, r, col, lw = 0.06) => { g.strokeStyle = col; g.lineWidth = lw * S; g.beginPath(); g.arc(X(x), Z(z), r * S, 0, 7); g.stroke(); };
  const dot = (x, z, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(X(x), Z(z), r * S, 0, 7); g.fill(); };
  circ(0, 0, 4.57, '#1c4fb0'); dot(0, 0, 0.15, '#1c4fb0');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { circ(sx * 20.55, sz * 6.7, 4.57, '#cf1a2b'); dot(sx * 20.55, sz * 6.7, 0.3, '#cf1a2b'); dot(sx * 6.1, sz * 6.7, 0.3, '#cf1a2b'); }
  for (const sx of [-1, 1]) { // creases
    g.fillStyle = '#9fd0ee'; g.strokeStyle = '#cf1a2b'; g.lineWidth = 0.06 * S; g.beginPath();
    g.arc(X(sx * 26.65), Z(0), 1.83 * S, sx > 0 ? Math.PI / 2 : -Math.PI / 2, sx > 0 ? 1.5 * Math.PI : Math.PI / 2); g.closePath(); g.fill(); g.stroke();
  }
  // original center emblem: flame inside hex snow crystal
  g.save(); g.translate(X(0), Z(0)); g.globalAlpha = 0.9;
  g.strokeStyle = '#1c4fb0'; g.lineWidth = 0.22 * S;
  for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -3.3 * S); g.moveTo(0, -2.2 * S); g.lineTo(0.7 * S, -2.9 * S); g.moveTo(0, -2.2 * S); g.lineTo(-0.7 * S, -2.9 * S); g.stroke(); }
  g.fillStyle = '#f26a1b'; g.beginPath(); g.moveTo(0, -1.9 * S); g.bezierCurveTo(1.6 * S, -0.4 * S, 1.2 * S, 1.5 * S, 0, 1.7 * S); g.bezierCurveTo(-1.3 * S, 1.5 * S, -1.3 * S, 0.2 * S, -0.5 * S, -0.5 * S); g.bezierCurveTo(-0.5 * S, 0.2 * S, 0, 0.1 * S, 0, -1.9 * S); g.fill();
  g.fillStyle = '#ffd23a'; g.beginPath(); g.ellipse(0.05 * S, 0.9 * S, 0.45 * S, 0.7 * S, 0, 0, 7); g.fill();
  g.restore();
  g.globalAlpha = 0.55; g.fillStyle = '#0b3f8f'; g.font = `800 ${1.5 * S}px system-ui,Arial`; g.textAlign = 'center';
  g.fillText('NORDWERK', X(-14), Z(1.2)); g.fillText('FROSTQUELL', X(14), Z(1.2)); g.globalAlpha = 1;
});

// tiling scratch/wear texture (stand-in for dynamic skate mark RT)
const wearTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
  for (let i = 0; i < 420; i++) {
    g.strokeStyle = `rgba(255,255,255,${0.10 + rnd() * 0.35})`; g.lineWidth = 0.6 + rnd() * 1.2;
    const x = rnd() * w, y = rnd() * h, a = rnd() * 7, len = 20 + rnd() * 150, bend = (rnd() - 0.5) * 80;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * len / 2 + bend, y + Math.sin(a) * len / 2, x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
}, false);
wearTex.wrapS = wearTex.wrapT = THREE.RepeatWrapping;

// ---------- REFLECTION RT ----------
const reflRT = new THREE.WebGLRenderTarget(512, 256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
const vcam = new THREE.PerspectiveCamera();
const texMatrix = new THREE.Matrix4();

const iceShape = new THREE.Shape(rinkPath(0, 20));
const iceGeo = new THREE.ShapeGeometry(iceShape, 1); iceGeo.rotateX(Math.PI / 2);
const iceMat = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  uniforms: { tIce: { value: iceTex }, tRefl: { value: reflRT.texture }, tWear: { value: wearTex }, uTexMatrix: { value: texMatrix }, uRefl: { value: REFL ? 1 : 0 } },
  vertexShader: `uniform mat4 uTexMatrix; varying vec3 vW; varying vec4 vR;
    void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vR = uTexMatrix*w; gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform sampler2D tIce, tRefl, tWear; uniform float uRefl; varying vec3 vW; varying vec4 vR;
    void main(){
      vec2 uv = vec2(vW.x/60.0+0.5, 0.5 - vW.z/26.0);
      vec3 base = texture2D(tIce, uv).rgb;
      float wear = texture2D(tWear, uv*vec2(9.0,3.9)).r*0.8 + texture2D(tWear, uv*vec2(3.1,1.35)+0.37).r*0.5;
      vec3 V = normalize(cameraPosition - vW);
      float ndv = clamp(V.y, 0.0, 1.0);
      float fres = 0.04 + 0.96*pow(1.0-ndv, 5.0);
      vec2 ruv = vR.xy / vR.w;
      vec3 refl = vec3(0.0);
      for (int i=0;i<5;i++){ float o = (float(i)-2.0)*0.010; refl += texture2D(tRefl, ruv + vec2(0.0,o), 1.2).rgb; }
      refl *= 0.2;
      float k = clamp(fres*1.9 + 0.07, 0.0, 0.62) * (1.0 - 0.5*clamp(wear,0.0,1.0)) * uRefl;
      vec3 lit = base * 1.10;                      // flat arena key light
      lit += wear * 0.05;                          // scratches catch light
      vec3 col = lit*(1.0 - 0.42*k) + refl*k*1.05;
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const ice = new THREE.Mesh(iceGeo, iceMat); scene.add(ice);

// ---------- BOARDS / GLASS ----------
const boardTex = canvasTex(2048, 128, (g, w, h) => {
  g.fillStyle = '#f3f3f0'; g.fillRect(0, 0, w, h);
  const ads = [['NORDWERK', '#0b3f8f', '#fff'], ['FROSTQUELL', '#fff', '#0a7a6a'], ['KRONBERG ENERGIE', '#e2531f', '#fff'], ['ALPENFUNK', '#fff', '#b3122a'], ['EISFEUER LIGA', '#101820', '#ffd23a'], ['BÄCKEREI HOLM', '#fff', '#1c4fb0']];
  const aw = w / ads.length; g.textAlign = 'center'; g.textBaseline = 'middle';
  ads.forEach(([t, bg, fg], i) => { g.fillStyle = bg; g.fillRect(i * aw + 14, 14, aw - 28, 86); g.fillStyle = fg; g.font = `800 ${t.length > 12 ? 30 : 40}px system-ui,Arial`; g.fillText(t, i * aw + aw / 2, 58); });
  g.fillStyle = '#f2c400'; g.fillRect(0, h - 22, w, 22);   // kick plate
  g.fillStyle = '#1c4fb0'; g.fillRect(0, 0, w, 9);          // top rail
});
boardTex.wrapS = THREE.RepeatWrapping;
const boards = new THREE.Mesh(strip(rinkPath(0, 16), 0, 1.07, 1 / 18), new THREE.MeshBasicMaterial({ map: boardTex, side: THREE.DoubleSide }));
boards.layers.enable(LAYER_REFL); scene.add(boards);
const glassTex = canvasTex(256, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(190,225,255,0.10)'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(235,245,255,0.75)'; g.fillRect(0, 0, 5, h); g.fillRect(0, 0, w, 3); const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0.3, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.10)'); gr.addColorStop(0.7, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
glassTex.wrapS = THREE.RepeatWrapping;
const glass = new THREE.Mesh(strip(rinkPath(0, 16), 1.07, 2.9, 1 / 2.4), new THREE.MeshBasicMaterial({ map: glassTex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
glass.renderOrder = 5; scene.add(glass);

// ---------- STANDS + CROWD ----------
const risers = []; const seats = [];
for (let i = 0; i < 20; i++) {
  const off = 1.2 + i * 0.85, y = 0.7 + i * 0.5;
  risers.push(strip(rinkPath(off - 0.42, 8), y - 0.5, y, 1));
  const p = rinkPath(off, 10); let acc = 0;
  for (let j = 1; j < p.length; j++) {
    const a = p[j - 1], b = p[j], d = a.distanceTo(b); let s = 0.56 - acc;
    while (s < d) { const t = s / d; if (rnd() > 0.06) seats.push([a.x + (b.x - a.x) * t, y, a.y + (b.y - a.y) * t]); s += 0.56; }
    acc = d - (s - 0.56);
  }
}
const riserMesh = new THREE.Mesh(mergeGeometries(risers), new THREE.MeshBasicMaterial({ color: 0x0c1016, side: THREE.DoubleSide })); scene.add(riserMesh);
const bodyTex = canvasTex(32, 48, (g) => { g.clearRect(0, 0, 32, 48); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(2, 8, 28, 44, 9); g.fill(); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(2, 30, 28, 18); });
const headTex = canvasTex(32, 32, (g) => { g.clearRect(0, 0, 32, 32); g.fillStyle = '#fff'; g.beginPath(); g.arc(16, 17, 13, 0, 7); g.fill(); g.fillStyle = 'rgba(40,25,15,0.85)'; g.beginPath(); g.arc(16, 12, 13, Math.PI, 0); g.fill(); });
const bodyMat = new THREE.MeshBasicMaterial({ map: bodyTex, alphaTest: 0.5 }), headMat = new THREE.MeshBasicMaterial({ map: headTex, alphaTest: 0.5 });
const bodies = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.52, 0.62), bodyMat, seats.length);
const heads = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.24, 0.26), headMat, seats.length);
const m4 = new THREE.Matrix4(), col = new THREE.Color();
const palette = [0x1d6fd1, 0x1d6fd1, 0x1d6fd1, 0x2a62b0, 0xc9d2dc, 0x22262c, 0x30363f, 0x4a4f58, 0x7a1f2a, 0x555b3a, 0x8a8f99, 0x2b3b55, 0xb8a27a];
const skins = [0xe8c2a0, 0xd9a982, 0xf0d0b4, 0xb98660, 0x8a5a3c];
seats.forEach(([x, y, z], i) => {
  const dim = (0.10 + rnd() * 0.12) * (1.0 - 0.35 * (y / 10.5));
  const jx = (rnd() - 0.5) * 0.14, jy = (rnd() - 0.5) * 0.10; m4.makeTranslation(x + jx, y + 0.36 + jy, z); bodies.setMatrixAt(i, m4); col.setHex(palette[rnd() * palette.length | 0]).multiplyScalar(dim); bodies.setColorAt(i, col);
  m4.makeTranslation(x + jx + (rnd() - 0.5) * 0.06, y + 0.76 + jy + rnd() * 0.05, z + 0.01); heads.setMatrixAt(i, m4); col.setHex(skins[rnd() * skins.length | 0]).multiplyScalar(dim * 1.15); heads.setColorAt(i, col);
});
scene.add(bodies, heads);
// upper ring LED ribbon + ceiling light rig
const ribbonTex = canvasTex(1024, 32, (g, w, h) => { g.fillStyle = '#081425'; g.fillRect(0, 0, w, h); g.font = '800 22px system-ui,Arial'; g.textBaseline = 'middle'; g.fillStyle = '#ffd23a'; g.fillText('EISFEUER LIGA', 20, 17); g.fillStyle = '#58c7ff'; g.fillText('POLARWÖLFE  2 : 1  STAHLFALKEN', 290, 17); g.fillStyle = '#ff7a3a'; g.fillText('2. DRITTEL', 820, 17); });
ribbonTex.wrapS = THREE.RepeatWrapping;
const ribbon = new THREE.Mesh(strip(rinkPath(18.4, 10), 10.6, 11.5, 1 / 40), new THREE.MeshBasicMaterial({ map: ribbonTex, side: THREE.DoubleSide }));
ribbon.layers.enable(LAYER_REFL); scene.add(ribbon);
const lightGeos = [];
for (const z of [-9, -3, 3, 9]) for (let x = -26; x <= 26; x += 4) { const g = new THREE.PlaneGeometry(1.6, 0.6); g.rotateX(Math.PI / 2); g.translate(x, 17, z); lightGeos.push(g); }
const rig = new THREE.Mesh(mergeGeometries(lightGeos), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })); rig.material.color.setScalar(3.0);
rig.layers.enable(LAYER_REFL); scene.add(rig);

// ---------- PLAYERS (procedural, IK-first point puppet) ----------
const UP = new THREE.Vector3(0, 1, 0), V = (x, y, z) => new THREE.Vector3(x, y, z);
function paint(g, color) { const n = g.attributes.position.count, a = new Float32Array(n * 3), c = new THREE.Color(color); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
function sph(parts, c, r, color, s) { const g = new THREE.SphereGeometry(r, 12, 9); if (s) g.scale(s[0], s[1], s[2]); g.translate(c.x, c.y, c.z); parts.push(paint(g, color)); }
function cap(parts, a, b, r0, r1, color, joints = true) {
  const len = a.distanceTo(b); const g = new THREE.CylinderGeometry(r1, r0, len, 12, 1, true); g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize())); g.translate(a.x, a.y, a.z); parts.push(paint(g, color));
  if (joints) { sph(parts, a, r0, color); sph(parts, b, r1, color); }
}
function box(parts, c, sx, sy, sz, yaw, color, pitch = 0) { const g = new THREE.BoxGeometry(sx, sy, sz); if (pitch) g.rotateX(pitch); g.rotateY(yaw); g.translate(c.x, c.y, c.z); parts.push(paint(g, color)); }
function ik2(root, target, l1, l2, pole) {
  const d = target.clone().sub(root); const dist = Math.min(d.length(), (l1 + l2) * 0.998); const dir = d.normalize();
  const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  const p = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
  return { mid: root.clone().add(dir.clone().multiplyScalar(a)).add(p.multiplyScalar(h)), end: root.clone().add(dir.clone().multiplyScalar(dist)) };
}
const numberQuads = [];
function buildPlayer(o) {
  const parts = [], T = o.team, s = o.shoots, G = !!o.goalie;
  const ph = o.phase * 2 * Math.PI, sL = G ? 0 : Math.max(0, Math.sin(ph)) * o.stride, sR = G ? 0 : Math.max(0, Math.sin(ph + Math.PI)) * o.stride;
  const hipY = (G ? 0.80 : 0.87) - 0.05 * o.crouch, pitch = ((G ? 26 : 36) + 9 * o.crouch) * Math.PI / 180, lean = o.lean || 0;
  const hip = V(lean * 0.10, hipY, 0);
  const chest = V(lean * 0.24, hipY + 0.40 * Math.cos(pitch), 0.40 * Math.sin(pitch));
  const neck = V(lean * 0.30, chest.y + 0.19 * Math.cos(pitch * 0.7), chest.z + 0.19 * Math.sin(pitch * 0.7));
  const head = V(lean * 0.32, neck.y + 0.115, neck.z + 0.045);
  const fw = G ? 0.34 : 0.17;
  const feet = [V(-fw - 0.30 * sL, 0, 0.04 - 0.38 * sL), V(fw + 0.30 * sR, 0, 0.04 - 0.38 * sR)], yaw = [0.12 + 0.6 * sL + (G ? 0.25 : 0), -0.12 - 0.6 * sR - (G ? 0.25 : 0)];
  // legs
  [-1, 1].forEach((sd, i) => {
    const hj = hip.clone().add(V(sd * 0.105, -0.03, 0)), ank = feet[i].clone().add(V(0, 0.15, -0.03));
    const k = ik2(hj, ank, 0.45, 0.44, V(sd * 0.35, 0, 1));
    const thighEnd = hj.clone().lerp(k.mid, 0.86);
    cap(parts, hj, thighEnd, 0.118, 0.105, T.pants);                    // padded pants
    cap(parts, thighEnd, k.mid, 0.085, 0.082, T.socks);
    sph(parts, k.mid.clone().add(V(0, 0, 0.02)), 0.088, T.socks);        // knee cap of shin guard
    const m1 = k.mid.clone().lerp(k.end, 0.33), m2 = k.mid.clone().lerp(k.end, 0.52);
    cap(parts, k.mid, m1, 0.082, 0.078, T.socks, false); cap(parts, m1, m2, 0.079, 0.075, T.trim, false); cap(parts, m2, k.end, 0.074, 0.058, T.socks);
    const f = feet[i], yw = yaw[i], fwd = V(Math.sin(yw), 0, Math.cos(yw));
    box(parts, f.clone().add(fwd.clone().multiplyScalar(0.035)).add(V(0, 0.115, 0)), 0.105, 0.11, 0.27, yw, 0x111316);          // boot
    box(parts, f.clone().add(fwd.clone().multiplyScalar(0.10)).add(V(0, 0.16, 0)), 0.10, 0.10, 0.10, yw, 0x111316);
    box(parts, f.clone().add(fwd.clone().multiplyScalar(0.03)).add(V(0, 0.048, 0)), 0.035, 0.03, 0.25, yw, 0xe8e8e8);            // holder
    box(parts, f.clone().add(fwd.clone().multiplyScalar(0.03)).add(V(0, 0.018, 0)), 0.006, 0.036, 0.295, yw, 0xb9c2cc);          // blade
    if (G) { // leg pads
      const pc = k.mid.clone().lerp(k.end, 0.45).add(V(sd * 0.03, -0.02, 0.10));
      box(parts, pc, 0.29, 0.86, 0.17, yw * 0.6, 0xf2f2ee, 0.12); box(parts, pc.clone().add(V(0, 0.18, 0.09)), 0.292, 0.07, 0.02, yw * 0.6, T.jersey, 0.12);
    }
  });
  // pelvis + torso (jersey over shoulder pads)
  sph(parts, hip.clone().add(V(0, -0.03, -0.01)), 0.2, T.pants, [1.08, 0.9, 0.92]);
  const k = G ? 1.18 : 1.0;
  cap(parts, hip.clone().add(V(0, 0.07, 0.0)), chest, 0.2 * k, 0.205 * k, T.jersey);
  sph(parts, hip.clone().add(V(0, 0.03, 0.0)), 0.205 * k, T.trim, [1.03, 0.36, 1.0]);          // hem stripe
  const shL = chest.clone().add(V(-0.215 * k, 0.05, 0.0)), shR = chest.clone().add(V(0.215 * k, 0.05, 0.0));
  cap(parts, shL, shR, 0.118 * k, 0.118 * k, T.jersey);
  sph(parts, chest.clone().add(V(0, 0.02, -0.03)), 0.2 * k, T.jersey, [1.2, 0.95, 1.0]);
  cap(parts, chest.clone().add(V(0, 0.08, 0.0)), neck, 0.075, 0.062, T.trim);                  // collar
  // head: face + helmet + visor
  sph(parts, head, 0.097, 0xd9a982);
  sph(parts, head.clone().add(V(0, 0.032, -0.012)), 0.118, T.helmet, [1.0, 0.9, 1.14]);
  box(parts, head.clone().add(V(0, 0.012, 0.108)), 0.17, 0.065, 0.012, 0, 0x1a2630, -0.2);
  // stick + arms
  const topHand = V(-s * 0.07 + lean * 0.2, hipY + (G ? 0.05 : 0.13), 0.24 + (o.reach || 0) * 0.3);
  const slen = 1.5, horiz = Math.sqrt(slen * slen - topHand.y * topHand.y), ang = (G ? 8 : 26 + (o.reach || 0) * 20) * Math.PI / 180;
  const B = V(topHand.x + s * horiz * Math.sin(ang), 0.012, topHand.z + horiz * Math.cos(ang));
  const dir = B.clone().sub(topHand).normalize();
  const lowHand = topHand.clone().add(dir.clone().multiplyScalar(G ? 0.62 : 0.42));
  const buttEnd = topHand.clone().sub(dir.clone().multiplyScalar(0.07));
  cap(parts, buttEnd, B, 0.0135, 0.0135, T.stick, false);
  box(parts, B.clone().add(V(-s * 0.12, 0.028, 0.02)), 0.27, 0.07, 0.012, s * 0.25, 0x15171a);
  if (G) box(parts, B.clone().lerp(topHand, 0.28), 0.085, 0.60, 0.02, 0, T.stick, -0.75);
  const arms = [[s > 0 ? shL : shR, topHand, V(-s * 1.0, -0.5, -0.5)], [s > 0 ? shR : shL, lowHand, V(s * 0.9, -0.6, -0.3)]];
  arms.forEach(([sh, hand, pole], i) => {
    const e = ik2(sh, hand, 0.30, 0.27, pole);
    cap(parts, sh, e.mid, 0.088, 0.078, T.jersey); const mid = e.mid.clone().lerp(e.end, 0.45);
    cap(parts, e.mid, mid, 0.078, 0.07, T.jersey); cap(parts, mid, e.mid.clone().lerp(e.end, 0.72), 0.071, 0.068, T.trim, false); cap(parts, e.mid.clone().lerp(e.end, 0.72), e.end, 0.068, 0.07, T.gloves);
    if (G) { if (i === 0) box(parts, hand.clone().add(V(0, 0.02, 0.07)), 0.24, 0.38, 0.07, 0, 0xf2f2ee); else sph(parts, hand.clone().add(V(s * 0.06, 0.04, 0.04)), 0.15, 0xf2f2ee, [1, 1.1, 0.6]); }
    else sph(parts, hand, 0.072, T.gloves, [1.0, 1.0, 1.35]);
  });
  const g = mergeGeometries(parts); g.rotateY(o.heading); g.translate(o.x, 0, o.z);
  // back number quad
  const q = new THREE.PlaneGeometry(0.27, 0.27); const n = o.number % 16; const u0 = (n % 4) / 4, v0 = 1 - Math.floor(n / 4) / 4 - 0.25;
  const uv = q.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * 0.25, v0 + uv.getY(i) * 0.25);
  q.rotateY(Math.PI); q.rotateX(pitch); const bc = hip.clone().lerp(chest, 0.62); q.translate(bc.x, bc.y + 0.208 * k * Math.sin(pitch), bc.z - 0.212 * k * Math.cos(pitch));
  q.rotateY(o.heading); q.translate(o.x, 0, o.z); numberQuads.push(q);
  return g;
}
const TEAM_A = { jersey: 0x1b5fc4, trim: 0xf4f6f8, pants: 0x0e2a5c, helmet: 0x0e2a5c, socks: 0x1b5fc4, gloves: 0x0e2a5c, stick: 0x20242a };
const TEAM_B = { jersey: 0xf2f3f5, trim: 0xc8102e, pants: 0x9e0d24, helmet: 0xf2f3f5, socks: 0xf2f3f5, gloves: 0x9e0d24, stick: 0xd9c9a0 };
const playerMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.0 });
const spots = [ // x,z,heading,team
  [-1.5, 1.2, 1.2, 0], [3.5, -4.5, 1.9, 0], [-6, -6, 1.4, 0], [-9.5, 4.5, 1.6, 0], [-11, -2.5, 1.5, 0],
  [1.2, 0.2, -1.9, 1], [5.5, 3.8, -1.4, 1], [7.5, -2.2, -1.7, 1], [11, 5.5, -1.5, 1], [12, -5, -1.6, 1],
];
const shadowGeos = [];
const players = spots.map(([x, z, h, t], i) => {
  const g = buildPlayer({ team: t ? TEAM_B : TEAM_A, x, z, heading: h, phase: rnd(), stride: 0.4 + rnd() * 0.6, crouch: rnd(), shoots: rnd() > 0.4 ? 1 : -1, lean: (rnd() - 0.5) * 0.8, reach: rnd() * 0.5, number: (i * 7 + 3) % 16 });
  const sg = new THREE.CircleGeometry(0.62, 20); sg.rotateX(-Math.PI / 2); sg.translate(x + Math.sin(h) * 0.15, 0.012, z + Math.cos(h) * 0.15); shadowGeos.push(sg); const sg2 = new THREE.CircleGeometry(0.34, 16); sg2.rotateX(-Math.PI / 2); sg2.translate(x, 0.013, z); shadowGeos.push(sg2);
  return g;
});
players.push(buildPlayer({ team: TEAM_A, x: -26.0, z: 0.3, heading: Math.PI / 2, phase: 0, stride: 0, crouch: 0.8, shoots: -1, goalie: true, number: 1 }));
players.push(buildPlayer({ team: TEAM_B, x: 26.0, z: -0.3, heading: -Math.PI / 2, phase: 0, stride: 0, crouch: 0.8, shoots: 1, goalie: true, number: 5 }));
// one mesh per player to mirror the real draw-call count (12 skinned meshes)
players.forEach(g => { const m = new THREE.Mesh(g, playerMat); m.layers.enable(LAYER_REFL); scene.add(m); });
const numTex = canvasTex(512, 512, (g, w, h) => { g.clearRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 100px system-ui,Arial'; for (let i = 0; i < 16; i++) { const x = (i % 4) * 128 + 64, y = Math.floor(i / 4) * 128 + 68; g.lineWidth = 12; g.strokeStyle = i % 2 ? '#101820' : '#101820'; g.strokeText(String(i * 5 + 4), x, y); g.fillStyle = '#fff'; g.fillText(String(i * 5 + 4), x, y); } });
scene.add(new THREE.Mesh(mergeGeometries(numberQuads), new THREE.MeshBasicMaterial({ map: numTex, transparent: true, alphaTest: 0.4, polygonOffset: true, polygonOffsetFactor: -2 })));
const shTex = canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
const shadows = new THREE.Mesh(mergeGeometries(shadowGeos), new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false })); shadows.renderOrder = 2; scene.add(shadows);
// puck (visual scale 1.8x) + controlled-player ring
const puck = new THREE.Mesh(new THREE.CylinderGeometry(0.038 * 1.8, 0.038 * 1.8, 0.0254 * 1.5, 16), new THREE.MeshBasicMaterial({ color: 0x08090b }));
puck.position.set(-0.75, 0.02, 2.05); puck.layers.enable(LAYER_REFL); scene.add(puck);
const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.74, 40), new THREE.MeshBasicMaterial({ color: 0xffc21a, transparent: true, opacity: 0.9, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(-1.5, 0.015, 1.2); ring.renderOrder = 3; scene.add(ring);
// goals (simple frames)
for (const sx of [-1, 1]) { const parts = []; const gx = sx * 26.65; cap(parts, V(gx, 0, -0.915), V(gx, 1.22, -0.915), 0.03, 0.03, 0xd01020, false); cap(parts, V(gx, 0, 0.915), V(gx, 1.22, 0.915), 0.03, 0.03, 0xd01020, false); cap(parts, V(gx, 1.22, -0.915), V(gx, 1.22, 0.915), 0.03, 0.03, 0xd01020, false); const m = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ vertexColors: true })); m.layers.enable(LAYER_REFL); scene.add(m);
  const net = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.2, 1.83), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false })); net.position.set(gx + sx * 0.52, 0.6, 0); scene.add(net); }

// lights: strong hemisphere (ice bounce) + two soft keys
scene.add(new THREE.HemisphereLight(0xffffff, 0xcfe3f5, 1.9));
const d1 = new THREE.DirectionalLight(0xffffff, 1.5); d1.position.set(8, 30, 14); scene.add(d1);
const d2 = new THREE.DirectionalLight(0xdfeaff, 0.7); d2.position.set(-12, 25, -10); scene.add(d2);

// ---------- CAMERA ----------
const cam = new THREE.PerspectiveCamera(27, innerWidth / innerHeight, 0.5, 200);
const look = new THREE.Vector3();
if (CAM === 'broadcast') { cam.fov = 25.5; cam.position.set(-0.6, 18.5, 35); look.set(-0.3, 0, -1.9); }
else if (CAM === 'close') { cam.fov = 20; cam.position.set(-6.5, 2.4, 7.5); look.set(-0.3, 0.8, 0.9); }
else if (CAM === 'ice') { cam.fov = 30; cam.position.set(-9, 1.3, 9); look.set(1, 0.7, -1); }
cam.updateProjectionMatrix(); cam.lookAt(look);
cam.layers.enable(LAYER_REFL);

function renderFrame() {
  renderer.info.reset();
  if (REFL) {
    vcam.fov = cam.fov; vcam.aspect = cam.aspect; vcam.near = cam.near; vcam.far = cam.far;
    vcam.position.set(cam.position.x, -cam.position.y, cam.position.z);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion); up.y = -up.y; vcam.up.copy(up);
    vcam.lookAt(look.x, -look.y, look.z); vcam.updateMatrixWorld(); vcam.projectionMatrix.copy(cam.projectionMatrix);
    vcam.layers.set(LAYER_REFL);
    texMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    const bg = scene.background; scene.background = new THREE.Color(0x020305);
    renderer.setRenderTarget(reflRT); renderer.clear(); renderer.render(scene, vcam); renderer.setRenderTarget(null); scene.background = bg;
  }
  renderer.render(scene, cam);
}
renderFrame();
window.__stats = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, seats: seats.length, dpr: devicePixelRatio, size: [canvas.width, canvas.height], gl: renderer.getContext().getParameter(renderer.getContext().VERSION) });
window.__bench = (n = 12) => { const gl = renderer.getContext(); const t0 = performance.now(); for (let i = 0; i < n; i++) { renderFrame(); } gl.finish(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); return (performance.now() - t0) / n; };
window.__setRefl = (on) => { iceMat.uniforms.uRefl.value = on ? 1 : 0; };

// ---------- touch probe ----------
window.__touch = { active: {}, maxSimul: 0, log: [] };
for (const id of ['stick', 'bShot', 'bPass', 'bSprint']) {
  const el = document.getElementById(id);
  el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); window.__touch.active[e.pointerId] = id; window.__touch.maxSimul = Math.max(window.__touch.maxSimul, Object.keys(window.__touch.active).length); window.__touch.log.push('down:' + id + ':' + e.pointerType); });
  el.addEventListener('pointermove', e => { if (window.__touch.active[e.pointerId]) window.__touch.log.push('move:' + id); });
  el.addEventListener('pointerup', e => { delete window.__touch.active[e.pointerId]; window.__touch.log.push('up:' + id); });
}

// ---------- audio probe: modal "post ping" + skate scrape rendered offline ----------
window.__synth = async () => {
  const sr = 44100, ctx = new OfflineAudioContext(1, sr * 1.6, sr);
  // goal post ping at t=0.1: inharmonic partials with long decay + short impact noise
  const modes = [[2140, 0.9, 0.5], [3390, 0.7, 0.35], [5230, 0.45, 0.25], [7480, 0.3, 0.15], [1280, 0.25, 0.3]];
  for (const [f, tau, a] of modes) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, 0); g.gain.setValueAtTime(a, 0.1); g.gain.exponentialRampToValueAtTime(0.0005, 0.1 + tau); o.connect(g).connect(ctx.destination); o.start(0.1); o.stop(0.1 + tau + 0.05); }
  const nb = ctx.createBuffer(1, sr * 1.6, sr), d = nb.getChannelData(0); let s = 99; for (let i = 0; i < d.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = s / 2147483648 - 1; }
  const n1 = ctx.createBufferSource(); n1.buffer = nb; const g1 = ctx.createGain(); g1.gain.setValueAtTime(0, 0); g1.gain.setValueAtTime(0.6, 0.1); g1.gain.exponentialRampToValueAtTime(0.001, 0.13); n1.connect(g1).connect(ctx.destination); n1.start(0);
  // skate hockey-stop scrape at t=0.9: band-passed noise with swell
  const n2 = ctx.createBufferSource(); n2.buffer = nb; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(5200, 0.9); bp.frequency.exponentialRampToValueAtTime(2600, 1.4); bp.Q.value = 0.8;
  const g2 = ctx.createGain(); g2.gain.setValueAtTime(0, 0); g2.gain.setValueAtTime(0.0001, 0.9); g2.gain.exponentialRampToValueAtTime(0.5, 0.96); g2.gain.exponentialRampToValueAtTime(0.001, 1.45); n2.connect(bp).connect(g2).connect(ctx.destination); n2.start(0);
  const buf = await ctx.startRendering(); return Array.from(buf.getChannelData(0), v => Math.round(v * 32767 * 0.8));
};
document.title = 'ready';
