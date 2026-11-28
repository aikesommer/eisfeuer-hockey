// The simulation must be deterministic and independent of rendering and the browser.
// Fails if files under src/sim use APIs that break this.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..', 'src', 'sim');
const banned = [
  [/\bMath\.(sin|cos|tan|asin|acos|atan|atan2|pow|exp|log|log2|log10|cbrt|hypot|random|sinh|cosh|tanh)\b/, 'native Math function (use src/sim/math)'],
  [/\bDate\b|\bperformance\b/, 'clock access'],
  [/from\s+['"]three['"]|from\s+['"]three\//, 'three.js import'],
  [/\b(document|window|navigator|localStorage|requestAnimationFrame)\b/, 'browser API'],
  [/\*\*/, 'exponent operator (use multiplication or src/sim/math)'],
];

function walk(dir, out) {
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) walk(p, out);
    else if (/\.ts$/.test(f.name)) out.push(p);
  }
  return out;
}

let problems = 0;
for (const file of walk(root, [])) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    const code = line.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
    if (/^\s*\*/.test(line)) return;
    for (const [re, why] of banned) {
      if (re.test(code)) {
        problems++;
        console.error(`${path.relative(process.cwd(), file)}:${i + 1}: ${why}: ${line.trim().slice(0, 120)}`);
      }
    }
  });
}
if (problems) {
  console.error(`sim-purity: ${problems} Problem(e)`);
  process.exit(1);
}
console.log('sim-purity: ok');
