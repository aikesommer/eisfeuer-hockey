const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const out = path.join(__dirname, 'out'); fs.mkdirSync(out, { recursive: true });
const file = 'file://' + path.join(__dirname, 'dist', 'index.html');
(async () => {
  const browser = await chromium.launch();
  const res = {};
  async function shot(name, hash, vp = { width: 844, height: 390 }, dsf = 2) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: dsf, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(file + '#' + hash);
    await page.waitForFunction(() => document.title === 'ready', null, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(out, name + '.png') });
    const stats = await page.evaluate(() => window.__stats && window.__stats()).catch(e => String(e));
    res[name] = { stats, errs };
    return { ctx, page };
  }
  let { ctx, page } = await shot('broadcast', 'cam=broadcast');
  // relative frame cost with / without reflection pass (software GL proxy)
  res.benchRefl = await page.evaluate(() => window.__bench(8));
  // multi-touch via CDP
  const cdp = await ctx.newCDPSession(page);
  const sb = await page.locator('#stick').boundingBox(), bb = await page.locator('#bShot').boundingBox();
  const p1 = { x: sb.x + sb.width / 2, y: sb.y + sb.height / 2, id: 1 }, p2 = { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2, id: 2 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p1] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p1, p2] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...p1, x: p1.x + 30, y: p1.y - 20 }, p2] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ ...p1, x: p1.x + 30, y: p1.y - 20 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  res.touch = await page.evaluate(() => ({ maxSimul: window.__touch.maxSimul, log: window.__touch.log }));
  // audio
  const pcm = await page.evaluate(() => window.__synth());
  const buf = Buffer.alloc(44 + pcm.length * 2); buf.write('RIFF', 0); buf.writeUInt32LE(36 + pcm.length * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(44100, 24); buf.writeUInt32LE(88200, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(pcm.length * 2, 40);
  pcm.forEach((v, i) => buf.writeInt16LE(Math.max(-32768, Math.min(32767, v)), 44 + i * 2));
  fs.writeFileSync(path.join(out, 'synth.wav'), buf);
  res.audio = { samples: pcm.length, peak: Math.max(...pcm.map(Math.abs)) };
  await ctx.close();
  ({ ctx, page } = await shot('broadcast_norefl', 'cam=broadcast&refl=0'));
  res.benchNoRefl = await page.evaluate(() => window.__bench(8)); await ctx.close();
  ({ ctx, page } = await shot('close', 'cam=close')); await ctx.close();
  ({ ctx, page } = await shot('ice', 'cam=ice')); await ctx.close();
  ({ ctx, page } = await shot('small', 'cam=broadcast', { width: 667, height: 375 }, 2)); await ctx.close();
  await browser.close();
  console.log(JSON.stringify(res, null, 1));
})();
