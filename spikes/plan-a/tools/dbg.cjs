const { chromium } = require('playwright'); const path = require('path');
(async () => { const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 844, height: 390 } }); const errs = [];
  page.on('pageerror', (e) => errs.push('PAGEERROR ' + String(e.stack || e).slice(0, 600))); page.on('console', (m) => errs.push(m.type() + ': ' + m.text().slice(0, 300)));
  await page.goto('file://' + path.join(__dirname, '..', 'dist', 'host-csp.html')); await page.waitForTimeout(6000);
  console.log(JSON.stringify(errs, null, 1)); await browser.close(); })();
