const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const root = path.join(__dirname, '..'), out = {};
  const browser = await chromium.launch();
  for (const [name, file, vp] of [['csp-landscape', 'host-csp.html', { width: 844, height: 390 }], ['sandbox-landscape', 'host-sandbox.html', { width: 844, height: 390 }]]) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage(); const errs = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); }); page.on('pageerror', (e) => errs.push('PAGEERROR ' + String(e).slice(0, 300)));
    const t0 = Date.now(); await page.goto('file://' + path.join(root, 'dist', file));
    const frame = name.startsWith('sandbox') ? page.frames()[1] : page.mainFrame();
    try { await frame.waitForFunction('window.__ready === true', null, { timeout: 90000 }); } catch (e) { errs.push('timeout waiting for __ready'); }
    out[name] = { loadMs: Date.now() - t0, info: await frame.evaluate('window.__info').catch((e) => String(e)), storage: await frame.evaluate('window.__storage').catch(() => null), puckPx: await frame.evaluate('window.__puckPx').catch(() => null), playerPx: await frame.evaluate('window.__playerPx').catch(() => null), errs };
    await page.screenshot({ path: path.join(root, `shot-${name}.png`) });
    await ctx.close();
  }
  await browser.close(); console.log(JSON.stringify(out, null, 1));
})();
