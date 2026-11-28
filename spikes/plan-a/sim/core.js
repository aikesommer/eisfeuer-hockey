// Throwaway probe: representative bespoke hockey sim load (12 skaters incl. 2 goalies + puck),
// deterministic math only (+,-,*,/,sqrt,floor), seeded RNG, state hash.
(function (g) {
  const TAU = 6.283185307179586, PI = 3.141592653589793, HPI = PI / 2;
  function dsin(x) {
    x = x - Math.floor(x / TAU + 0.5) * TAU;
    if (x > HPI) x = PI - x; else if (x < -HPI) x = -PI - x;
    const s = x * x;
    return x * (1 + s * (-0.16666666666666666 + s * (0.008333333333333333 + s * (-0.0001984126984126984 + s * (2.7557319223985893e-6 + s * -2.505210838544172e-8)))));
  }
  function dcos(x) { return dsin(x + HPI); }
  function datan2(y, x) {
    const ax = x < 0 ? -x : x, ay = y < 0 ? -y : y;
    if (ax === 0 && ay === 0) return 0;
    const mn = ax < ay ? ax : ay, mx = ax < ay ? ay : ax, a = mn / mx, s = a * a;
    let r = ((-0.0464964749 * s + 0.15931422) * s - 0.327622764) * s * a + a;
    if (ay > ax) r = HPI - r; if (x < 0) r = PI - r; if (y < 0) r = -r; return r;
  }
  function sfc32(a, b, c, d) {
    return function () {
      a |= 0; b |= 0; c |= 0; d |= 0;
      const t = (((a + b) | 0) + d) | 0; d = (d + 1) | 0;
      a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + t) | 0;
      return (t >>> 0) / 4294967296;
    };
  }
  const L = 30.48, W = 12.955, R = 8.53, GX = 27.13, DT = 1 / 60, N = 12;
  function boards(S, i, r, e) { // S = state Float64Array, i = offset of x,y,vx,vy
    let x = S[i], y = S[i + 1], vx = S[i + 2], vy = S[i + 3], hit = 0;
    const cx = L - R, cy = W - R, ax = x < 0 ? -x : x, ay = y < 0 ? -y : y;
    if (ax > cx && ay > cy) {
      const sx = x < 0 ? -1 : 1, sy = y < 0 ? -1 : 1, dx = ax - cx, dy = ay - cy, d = Math.sqrt(dx * dx + dy * dy);
      if (d > R - r) {
        const nx = dx / d * sx, ny = dy / d * sy, vn = vx * nx + vy * ny;
        x = sx * (cx + dx / d * (R - r)); y = sy * (cy + dy / d * (R - r));
        if (vn > 0) { vx -= (1 + e) * vn * nx; vy -= (1 + e) * vn * ny; hit = 1; }
      }
    } else {
      if (ax > L - r) { x = (x < 0 ? -1 : 1) * (L - r); if (vx * x > 0) { vx = -e * vx; hit = 1; } }
      if (ay > W - r) { y = (y < 0 ? -1 : 1) * (W - r); if (vy * y > 0) { vy = -e * vy; hit = 1; } }
    }
    S[i] = x; S[i + 1] = y; S[i + 2] = vx; S[i + 3] = vy; return hit;
  }
  g.runMatch = function (seed, ticks) {
    const rnd = sfc32(seed, seed ^ 0x9e3779b9, 0x1234567, 0xdeadbeef);
    for (let i = 0; i < 20; i++) rnd();
    // per player: x,y,vx,vy,th  (5) ; puck: x,y,vx,vy (4)
    const S = new Float64Array(N * 5 + 4), P = N * 5;
    const slot = [[-26.2, 0], [-12, -5], [-12, 5], [-3, -8], [-3, 0], [-3, 8]];
    let owner = -1, cool = 0, goals = [0, 0], shots = 0, passes = 0, steals = 0, hash = 2166136261 >>> 0, boardHits = 0;
    const bytes = new Uint8Array(S.buffer);
    function faceoff() {
      for (let t = 0; t < 2; t++) for (let k = 0; k < 6; k++) {
        const i = (t * 6 + k) * 5, s = t ? -1 : 1;
        S[i] = slot[k][0] * s; S[i + 1] = slot[k][1] * s; S[i + 2] = 0; S[i + 3] = 0; S[i + 4] = t ? PI : 0;
      }
      S[P] = 0; S[P + 1] = 0; S[P + 2] = (rnd() - 0.5) * 4; S[P + 3] = (rnd() - 0.5) * 4; owner = -1; cool = 30;
    }
    faceoff();
    const dist = new Float64Array(N);
    for (let tick = 0; tick < ticks; tick++) {
      const px = S[P], py = S[P + 1];
      let best0 = -1, best1 = -1, d0 = 1e9, d1 = 1e9;
      for (let p = 0; p < N; p++) {
        const i = p * 5, dx = S[i] - px, dy = S[i + 1] - py, d = Math.sqrt(dx * dx + dy * dy); dist[p] = d;
        if (p % 6 !== 0) { if (p < 6) { if (d < d0) { d0 = d; best0 = p; } } else if (d < d1) { d1 = d; best1 = p; } }
      }
      const ownTeam = owner < 0 ? -1 : (owner < 6 ? 0 : 1);
      for (let p = 0; p < N; p++) {
        const i = p * 5, team = p < 6 ? 0 : 1, s = team ? -1 : 1, k = p % 6;
        let tx, ty, sprint = 0, vmax = 6.4;
        if (k === 0) { // goalie: on line puck->goal centre, 1.1 m out
          const gx = -GX * s, dx = px - gx, dy = py, d = Math.sqrt(dx * dx + dy * dy) + 1e-9;
          tx = gx + dx / d * 1.1; ty = dy / d * 1.1; vmax = 3.0;
        } else if (owner === p) { // carrier: attack with weave
          tx = GX * s; ty = 2.5 * dsin(tick * 0.02 + p); sprint = 1;
        } else if (p === (team ? best1 : best0) && ownTeam !== team) { // chaser: lead intercept
          const t = dist[p] / 8; tx = px + S[P + 2] * t; ty = py + S[P + 3] * t; sprint = 1;
        } else { // formation slot shifted with puck, plus openness sampling (8 candidates) as AI load
          const bx = slot[k][0] * s * 0.6 + px * 0.7 + (ownTeam === team ? 6 * s : -4 * s), by = slot[k][1] * s * 0.9 + py * 0.3;
          let bs = -1e9; tx = bx; ty = by;
          for (let c = 0; c < 8; c++) {
            const a = c * 0.7853981633974483, qx = bx + 3 * dcos(a), qy = by + 3 * dsin(a); let sc = 0;
            for (let q = (team ? 0 : 6); q < (team ? 6 : 12); q++) { const j = q * 5, ex = S[j] - qx, ey = S[j + 1] - qy; sc += Math.sqrt(ex * ex + ey * ey) < 4 ? -1 : 0; }
            sc -= 0.02 * ((qx - bx) * (qx - bx) + (qy - by) * (qy - by));
            if (sc > bs) { bs = sc; tx = qx; ty = qy; }
          }
        }
        if (sprint) vmax = 8.6;
        let dx = tx - S[i], dy = ty - S[i + 1]; const dd = Math.sqrt(dx * dx + dy * dy);
        const want = dd > 0.3 ? 1 : dd / 0.3; if (dd > 1e-6) { dx /= dd; dy /= dd; }
        // skating model: turn-rate limited facing, thrust along facing, lateral edge grip
        const vx = S[i + 2], vy = S[i + 3], v = Math.sqrt(vx * vx + vy * vy);
        let th = S[i + 4]; const thT = datan2(dy, dx); let dth = thT - th; dth = dth - Math.floor(dth / TAU + 0.5) * TAU;
        const wmax = Math.min(7, Math.max(1.2, 11 / Math.max(v, 1.5))) * DT;
        th += dth > wmax ? wmax : dth < -wmax ? -wmax : dth; S[i + 4] = th;
        const fx = dcos(th), fy = dsin(th); let vf = vx * fx + vy * fy, vl = -vx * fy + vy * fx;
        const acc = 6.5 * want * (1 - vf / vmax); vf += (acc > -9 ? acc : -9) * DT; vf -= (0.35 + 0.012 * vf * vf) * DT * (vf > 0 ? 1 : -1);
        const grip = 9 * DT; vl = vl > grip ? vl - grip : vl < -grip ? vl + grip : 0;
        S[i + 2] = vf * fx - vl * fy; S[i + 3] = vf * fy + vl * fx;
        S[i] += S[i + 2] * DT; S[i + 1] += S[i + 3] * DT;
        if (boards(S, i, 0.4, 0.1)) boardHits++;
      }
      // player-player separation
      for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) {
        const i = a * 5, j = b * 5, dx = S[j] - S[i], dy = S[j + 1] - S[i + 1], d2 = dx * dx + dy * dy;
        if (d2 < 0.64 && d2 > 1e-9) { const d = Math.sqrt(d2), o = (0.8 - d) * 0.5 / d; S[i] -= dx * o; S[i + 1] -= dy * o; S[j] += dx * o; S[j + 1] += dy * o; }
      }
      // puck
      if (cool > 0) cool--;
      if (owner >= 0) {
        const i = owner * 5, th = S[i + 4], s = owner < 6 ? 1 : -1;
        S[P] = S[i] + dcos(th) * 0.9; S[P + 1] = S[i + 1] + dsin(th) * 0.9; S[P + 2] = S[i + 2]; S[P + 3] = S[i + 3];
        const gx = GX * s - S[P], gy = -S[P + 1], gd = Math.sqrt(gx * gx + gy * gy);
        let press = 0; for (let q = (owner < 6 ? 7 : 1); q < (owner < 6 ? 12 : 6); q++) if (dist[q] < 1.6) press = q;
        if (gd < 11 && cool === 0) { // shoot with aim noise
          const aim = datan2(gy + (rnd() - 0.5) * 1.6, gx) + (rnd() - 0.5) * 0.08, sp = 28 + rnd() * 10;
          S[P + 2] = dcos(aim) * sp; S[P + 3] = dsin(aim) * sp; owner = -1; cool = 20; shots++;
        } else if (press && cool === 0) {
          if (rnd() < 0.5) { // lead pass to a teammate
            const m = (owner < 6 ? 1 : 7) + ((rnd() * 5) | 0), j = m * 5, t = 0.6, ex = S[j] + S[j + 2] * t - S[P], ey = S[j + 1] + S[j + 3] * t - S[P + 1], a = datan2(ey, ex);
            S[P + 2] = dcos(a) * 17; S[P + 3] = dsin(a) * 17; owner = -1; cool = 12; passes++;
          } else if (rnd() < 0.08) { owner = press; cool = 15; steals++; }
        }
      } else {
        const sp = Math.sqrt(S[P + 2] * S[P + 2] + S[P + 3] * S[P + 3]);
        let n = Math.ceil(sp * DT / 0.03); if (n < 1) n = 1; if (n > 16) n = 16; const h = DT / n;
        for (let k = 0; k < n; k++) {
          const ox = S[P]; S[P] += S[P + 2] * h; S[P + 1] += S[P + 3] * h;
          const ay = S[P + 1] < 0 ? -S[P + 1] : S[P + 1];
          if (ay < 0.915 && ((ox < GX && S[P] >= GX) || (ox > -GX && S[P] <= -GX))) { goals[S[P] > 0 ? 0 : 1]++; faceoff(); break; }
          if (boards(S, P, 0.04, 0.6)) boardHits++;
          for (let p = 0; p < N; p += 6) { // goalies as circles
            const i = p * 5, dx = S[P] - S[i], dy = S[P + 1] - S[i + 1], d2 = dx * dx + dy * dy;
            if (d2 < 0.3 && d2 > 1e-9) { const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, vn = S[P + 2] * nx + S[P + 3] * ny; if (vn < 0) { S[P + 2] -= 1.25 * vn * nx; S[P + 3] -= 1.25 * vn * ny; } S[P] = S[i] + nx * 0.55; S[P + 1] = S[i + 1] + ny * 0.55; }
          }
        }
        const s2 = Math.sqrt(S[P + 2] * S[P + 2] + S[P + 3] * S[P + 3]);
        if (s2 > 1e-6) { const f = Math.max(0, s2 - 1.2 * DT) / s2; S[P + 2] *= f; S[P + 3] *= f; }
        if (cool === 0) for (let p = 0; p < N; p++) {
          if (p % 6 === 0) continue;
          const i = p * 5, bx = S[i] + dcos(S[i + 4]) * 0.9 - S[P], by = S[i + 1] + dsin(S[i + 4]) * 0.9 - S[P + 1];
          if (bx * bx + by * by < 0.36 && (s2 < 14 || rnd() < 0.1)) { owner = p; cool = 10; break; }
        }
      }
      if (tick % 600 === 599) for (let b = 0; b < bytes.length; b++) { hash ^= bytes[b]; hash = Math.imul(hash, 16777619) >>> 0; }
    }
    return { hash: hash.toString(16), goals: goals, shots: shots, passes: passes, steals: steals, boardHits: boardHits };
  };
  g.mathProbe = function () { // hash of deterministic math outputs over a grid
    let h = 2166136261 >>> 0; const f = new Float64Array(3), b = new Uint8Array(f.buffer);
    for (let k = -4000; k <= 4000; k++) { const x = k * 0.0137; f[0] = dsin(x); f[1] = dcos(x * 1.7); f[2] = datan2(x, 3.3 - k * 0.001); for (let q = 0; q < 24; q++) { h ^= b[q]; h = Math.imul(h, 16777619) >>> 0; } }
    let hn = 2166136261 >>> 0; // same with native Math.* for comparison across engines
    for (let k = -4000; k <= 4000; k++) { const x = k * 0.0137; f[0] = Math.sin(x); f[1] = Math.cos(x * 1.7); f[2] = Math.atan2(x, 3.3 - k * 0.001); for (let q = 0; q < 24; q++) { hn ^= b[q]; hn = Math.imul(hn, 16777619) >>> 0; } }
    let maxErr = 0; for (let k = -4000; k <= 4000; k++) { const x = k * 0.0137; maxErr = Math.max(maxErr, Math.abs(dsin(x) - Math.sin(x)), Math.abs(datan2(x, 3.3 - k * 0.001) - Math.atan2(x, 3.3 - k * 0.001))); }
    return { custom: h.toString(16), native: hn.toString(16), maxErr: maxErr };
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
