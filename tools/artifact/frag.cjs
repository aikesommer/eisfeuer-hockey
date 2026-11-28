// Turns the vite-plugin-singlefile output (dist/index.html) into the preview fragment
// (title + style + markup + inline scripts, no html/head/body) and writes two host emulations
// for testing: a strict-CSP wrapper and a sandboxed iframe (storage throws there).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const MAX_BYTES = 3.5 * 1024 * 1024;
const dist = path.join(__dirname, '..', '..', 'dist');
const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');

const title = (html.match(/<title>[\s\S]*?<\/title>/) || [''])[0];
const styles = (html.match(/<style[\s\S]*?<\/style>/g) || []).join('\n');
const scripts = (html.match(/<script[\s\S]*?<\/script>/g) || []).join('\n');
const body = (html.match(/<body[^>]*>([\s\S]*)<\/body>/) || ['', ''])[1].replace(/<script[\s\S]*?<\/script>/g, '').trim();
const frag = `${title}\n${styles}\n${body}\n${scripts}\n`;
fs.writeFileSync(path.join(dist, 'fragment.html'), frag);

const csp =
  "default-src 'none'; script-src 'unsafe-inline' blob: https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com; " +
  "style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; worker-src blob:; connect-src 'none'";
const host =
  `<!doctype html><html lang="de"><head><meta charset="utf-8">` +
  `<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">` +
  `<meta http-equiv="Content-Security-Policy" content="${csp}"></head><body>\n${frag}</body></html>`;
fs.writeFileSync(path.join(dist, 'host-csp.html'), host);
const esc = host.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
fs.writeFileSync(
  path.join(dist, 'host-sandbox.html'),
  `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%;display:block}</style></head>` +
    `<body><iframe sandbox="allow-scripts" srcdoc="${esc}"></iframe></body></html>`,
);

const bytes = Buffer.byteLength(frag);
const report = {
  fragmentBytes: bytes,
  gzipBytes: zlib.gzipSync(frag, { level: 9 }).length,
  hasDocumentTags: /<html|<head|<body/i.test(frag.replace(scripts, '')),
  externalScripts: (frag.match(/<script[^>]+src=/g) || []).length,
  limitBytes: MAX_BYTES,
};
console.log(JSON.stringify(report));
if (bytes > MAX_BYTES) {
  console.error(`Fragment zu gross: ${bytes} > ${MAX_BYTES}`);
  process.exit(1);
}
if (report.hasDocumentTags || report.externalScripts > 0) {
  console.error('Fragment enthaelt Dokument-Tags oder externe Skripte');
  process.exit(1);
}
