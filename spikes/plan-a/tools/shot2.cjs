const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const root = path.join(__dirname, '..'), out = {}; const browser = await chromium.launch();
  for (const [name, hash, vp] of [['close', '#close', { width: 844, height: 390 }], ['wide', '', { width: 844, height: 390 }]]) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage(); const errs = []; let requests = 0;
    page.on('pageerror', (e) => errs.push(String(e).slice(0, 200))); page.on('console', (m) => { if (m.type() !== 'log') errs.push(m.type() + ': ' + m.text().slice(0, 200)); });
    page.on('request', (r) => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) requests++; });
    await page.goto('file://' + path.join(root, 'dist', 'host-csp.html') + hash);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 90000 });
    out[name] = { skinTop: await page.evaluate('window.__skinTop'), info: await page.evaluate('({calls: __info.calls, tris: __info.triangles, frameMs: __info.frameMs})'), externalRequests: requests, consoleNonLog: errs };
    await page.screenshot({ path: path.join(root, `shot2-${name}.png`) }); await ctx.close();
  }
  // multitouch summary again, with spec-conform single-finger release (touchMove with fewer points)
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }); const page = await ctx.newPage();
  await page.setContent(`<style>html,body{margin:0;height:100%;touch-action:none}</style><script>window.maxA=0;window.A=new Set();window.seq=[];addEventListener('pointerdown',e=>{A.add(e.pointerId);maxA=Math.max(maxA,A.size);seq.push('d'+e.pointerId)});addEventListener('pointerup',e=>{A.delete(e.pointerId);seq.push('u'+e.pointerId)});addEventListener('pointercancel',e=>{A.delete(e.pointerId);seq.push('c'+e.pointerId)});</script>`);
  const cdp = await ctx.newCDPSession(page); const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p) => ({ x: p[0], y: p[1], id: p[2] })) });
  await T('touchStart', [[120, 300, 1]]); await T('touchStart', [[120, 300, 1], [774, 320, 2]]); await T('touchMove', [[150, 280, 1], [774, 320, 2]]);
  await T('touchMove', [[150, 280, 1]]).catch((e) => (out.releaseViaMoveError = String(e).slice(0, 120)));
  out.afterPartialRelease = await page.evaluate('({maxActive: maxA, activeNow: A.size, seq: seq.join(",")})');
  await T('touchEnd', []); out.afterEnd = await page.evaluate('({activeNow: A.size, seq: seq.join(",")})');
  await browser.close(); console.log(JSON.stringify(out));
})();
