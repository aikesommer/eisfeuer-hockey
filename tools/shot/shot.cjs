// Headless screenshot tool (Playwright + Chromium are preinstalled; never run "playwright install").
//
//   node tools/shot/shot.cjs --url <url|file> --out <file.png> [--w 844] [--h 390] [--dpr 1]
//        [--ready] [--wait 0] [--timeout 90000] [--frame] [--eval "<js expression>"]
//
//   --ready    wait until the page sets window.__ready === true
//   --wait     extra milliseconds to wait before the shot
//   --frame    take the shot inside the first iframe (sandbox host emulation)
//   --eval     evaluate an expression in the page after ready and print its JSON result
//
// Prints one JSON line: { ok, loadMs, errors, requests, stats, evalResult }.
// "requests" lists every network request other than the page itself (must stay empty for the preview).
const { chromium } = require('playwright');
const path = require('path');

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  if (i < 0) return fallback;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
}

(async () => {
  let url = String(arg('url', ''));
  const out = String(arg('out', 'out/shot.png'));
  if (!url) {
    console.error('missing --url');
    process.exit(2);
  }
  if (!/^https?:|^file:/.test(url)) url = 'file://' + path.resolve(url);
  const w = Number(arg('w', 844));
  const h = Number(arg('h', 390));
  const dpr = Number(arg('dpr', 1));
  const timeout = Number(arg('timeout', 90000));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  const requests = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 400));
  });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 400)));
  page.on('request', (r) => {
    const u = r.url();
    if (u !== url && !u.startsWith('data:') && !u.startsWith('blob:') && !u.startsWith('http://localhost')) requests.push(u.slice(0, 200));
  });
  const t0 = Date.now();
  await page.goto(url);
  const frame = arg('frame', false) ? page.frames()[1] || page.mainFrame() : page.mainFrame();
  let ok = true;
  if (arg('ready', false)) {
    try {
      // function predicate: string predicates need eval, which the preview CSP forbids
      await frame.waitForFunction(() => window.__ready === true, null, { timeout });
    } catch (e) {
      ok = false;
      errors.push('timeout waiting for window.__ready');
    }
  }
  const wait = Number(arg('wait', 0));
  if (wait > 0) await page.waitForTimeout(wait);
  let evalResult = null;
  const expr = arg('eval', '');
  if (expr && expr !== true) evalResult = await frame.evaluate(expr).catch((e) => 'EVAL ERROR ' + String(e).slice(0, 300));
  const stats = await frame.evaluate(() => window.__stats || null).catch(() => null);
  await page.screenshot({ path: out });
  await browser.close();
  console.log(JSON.stringify({ ok: ok && errors.length === 0, loadMs: Date.now() - t0, errors, requests, stats, evalResult }));
  process.exit(ok ? 0 : 1);
})();
