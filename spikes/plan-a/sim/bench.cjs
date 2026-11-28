require('./core.js');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const TICKS = 32400; // 3 x 3 min at 60 Hz
if (!isMainThread) {
  let g = 0, s = 0;
  for (const seed of workerData.seeds) { const r = runMatch(seed, TICKS); g += r.goals[0] + r.goals[1]; s += r.shots; }
  parentPort.postMessage({ g, s, n: workerData.seeds.length });
} else {
  const a = runMatch(12345, TICKS), b = runMatch(12345, TICKS), c = runMatch(12346, TICKS);
  console.log('same seed twice :', a.hash, b.hash, a.hash === b.hash ? 'IDENTICAL' : 'DIFFERENT');
  console.log('other seed      :', c.hash);
  console.log('sample match    :', JSON.stringify(a));
  console.log('math probe      :', JSON.stringify(mathProbe()));
  let t0 = process.hrtime.bigint();
  for (let i = 0; i < 20; i++) runMatch(1000 + i, TICKS);
  let dt = Number(process.hrtime.bigint() - t0) / 1e9;
  console.log(`single thread   : 20 matches (${20 * TICKS} ticks) in ${dt.toFixed(2)} s -> ${(dt / 20 * 1000).toFixed(0)} ms/match, ${(dt / (20 * TICKS) * 1e6).toFixed(2)} us/tick`);
  const NW = 4, PER = 250; t0 = process.hrtime.bigint(); let done = 0, G = 0, Sh = 0;
  for (let w = 0; w < NW; w++) {
    const seeds = Array.from({ length: PER }, (_, i) => 50000 + w * PER + i);
    new Worker(__filename, { workerData: { seeds } }).on('message', (m) => {
      G += m.g; Sh += m.s; if (++done === NW) {
        dt = Number(process.hrtime.bigint() - t0) / 1e9;
        console.log(`4 workers       : ${NW * PER} matches in ${dt.toFixed(2)} s; goals/match ${(G / (NW * PER)).toFixed(2)}, shots/match ${(Sh / (NW * PER)).toFixed(1)}`);
      }
    });
  }
}
