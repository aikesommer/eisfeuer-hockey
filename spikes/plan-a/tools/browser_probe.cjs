const { chromium } = require('playwright'); const path = require('path'); require('../sim/core.js');
(async () => {
  const out = {}; const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.setContent(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;touch-action:none}#l{position:fixed;left:0;top:0;width:45%;height:100%;background:#234}#b{position:fixed;right:30px;bottom:30px;width:80px;height:80px;border-radius:50%;background:#a42}</style><div id="l"></div><div id="b"></div><script>
    window.log=[]; window.active=new Map(); window.maxActive=0;
    for (const id of ['l','b']) { const el=document.getElementById(id);
      el.addEventListener('pointerdown',e=>{el.setPointerCapture(e.pointerId);active.set(e.pointerId,id);maxActive=Math.max(maxActive,active.size);log.push(['down',id,e.pointerId,e.pointerType,Math.round(e.clientX),Math.round(e.clientY)])});
      el.addEventListener('pointermove',e=>{log.push(['move',id,e.pointerId,Math.round(e.clientX),Math.round(e.clientY)])});
      el.addEventListener('pointerup',e=>{active.delete(e.pointerId);log.push(['up',id,e.pointerId])});
      el.addEventListener('pointercancel',e=>{active.delete(e.pointerId);log.push(['cancel',id,e.pointerId])}); }
  </script>`);
  const cdp = await ctx.newCDPSession(page);
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p) => ({ x: p[0], y: p[1], id: p[2], radiusX: 10, radiusY: 10, force: 1 })) });
  await T('touchStart', [[120, 300, 1]]);                       // left thumb down on the stick zone
  await T('touchMove', [[160, 280, 1]]);                        // drag stick
  await T('touchStart', [[160, 280, 1], [774, 320, 2]]);        // right thumb presses the button while the stick is held
  await T('touchMove', [[190, 260, 1], [774, 320, 2]]);         // stick keeps moving during the button hold
  await T('touchEnd', [[190, 260, 1]]);                         // right thumb lifts (remaining list = still-down touches)
  await T('touchEnd', []);
  out.multitouch = await page.evaluate('({maxActive: window.maxActive, activeAfter: window.active.size, events: window.log.length, sample: window.log.slice(0,6)})');
  // audio: render a synthesized "post ping" + noise burst offline and measure it without ears
  out.audio = await page.evaluate(async () => {
    const sr = 44100, oc = new OfflineAudioContext(1, sr * 1, sr);
    const o1 = oc.createOscillator(), o2 = oc.createOscillator(), g = oc.createGain(); o1.frequency.value = 2350; o2.frequency.value = 3920; g.gain.setValueAtTime(0.5, 0); g.gain.exponentialRampToValueAtTime(0.001, 0.6); o1.connect(g); o2.connect(g); g.connect(oc.destination); o1.start(0); o2.start(0); o1.stop(0.7); o2.stop(0.7);
    const nb = oc.createBuffer(1, sr * 0.2, sr), d = nb.getChannelData(0); let s = 1; for (let i = 0; i < d.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = (s / 2147483648 - 1) * (1 - i / d.length); }
    const ns = oc.createBufferSource(); ns.buffer = nb; const bp = oc.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; ns.connect(bp); bp.connect(oc.destination); ns.start(0.75);
    const buf = await oc.startRendering(), x = buf.getChannelData(0); let peak = 0, sq = 0, zc = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > peak) peak = a; sq += x[i] * x[i]; if (i && (x[i] > 0) !== (x[i - 1] > 0)) zc++; }
    return { samples: x.length, peak: +peak.toFixed(3), rms: +Math.sqrt(sq / x.length).toFixed(4), zeroCrossRateHz: Math.round(zc / 2), audioCtxState: new AudioContext().state };
  });
  // determinism: identical match hash in Node (V8 12.x) and Chromium (V8 of this build)?
  await page.addScriptTag({ path: path.join(__dirname, '../sim/core.js') });
  const inPage = await page.evaluate('({m: runMatch(12345, 32400), p: mathProbe(), ua: navigator.userAgent})');
  const inNode = { m: runMatch(12345, 32400), p: mathProbe() };
  out.determinism = { nodeV8: process.versions.v8, chromium: (inPage.ua.match(/Chrome\/[\d.]+/) || [''])[0], matchHashNode: inNode.m.hash, matchHashChromium: inPage.m.hash, equal: inNode.m.hash === inPage.m.hash, customMathEqual: inNode.p.custom === inPage.p.custom, nativeMathEqual: inNode.p.native === inPage.p.native, maxErrCustomVsNative: inNode.p.maxErr };
  // sim speed inside the browser with 4x CPU throttle (rough mid-range phone proxy)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  out.simInBrowserThrottled4x = await page.evaluate('(()=>{const t0=performance.now(); runMatch(777, 6000); return {usPerTick: +((performance.now()-t0)/6000*1000).toFixed(1)}})()');
  for (const b of ['firefox', 'webkit']) { try { const br = await require('playwright')[b].launch(); await br.close(); out[b] = 'available'; } catch (e) { out[b] = 'not installed'; } }
  await browser.close(); console.log(JSON.stringify(out, null, 1));
})();
