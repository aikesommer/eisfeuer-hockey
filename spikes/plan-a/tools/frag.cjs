// Convert the vite-plugin-singlefile output into the artifact fragment form (title + style + markup + inline scripts)
// and produce two host emulations: (1) strict CSP wrapper, (2) sandboxed iframe (storage throws).
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const root = path.join(__dirname, '..'), html = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8');
const title = (html.match(/<title>[\s\S]*?<\/title>/) || [''])[0];
const styles = (html.match(/<style[\s\S]*?<\/style>/g) || []).join('\n');
const scripts = (html.match(/<script[\s\S]*?<\/script>/g) || []).join('\n');
let body = (html.match(/<body[^>]*>([\s\S]*)<\/body>/) || ['', ''])[1].replace(/<script[\s\S]*?<\/script>/g, '');
const frag = `${title}\n${styles}\n${body}\n${scripts}\n`;
fs.writeFileSync(path.join(root, 'dist/fragment.html'), frag);
const bad = ['<html', '<head', '<body', 'fetch(', 'XMLHttpRequest', 'WebSocket(', 'serviceWorker', 'RTCPeerConnection', 'importScripts', 'http://', 'https://'].map((k) => [k, frag.split(k).length - 1]).filter((x) => x[1] > 0);
const csp = "default-src 'none'; script-src 'unsafe-inline' blob: https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; worker-src blob:; connect-src 'none'";
const host = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${csp}"></head><body>\n${frag}</body></html>`;
fs.writeFileSync(path.join(root, 'dist/host-csp.html'), host);
const esc = host.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
fs.writeFileSync(path.join(root, 'dist/host-sandbox.html'), `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%;display:block}</style></head><body><iframe sandbox="allow-scripts" srcdoc="${esc}"></iframe></body></html>`);
console.log(JSON.stringify({ singlefileBytes: html.length, fragmentBytes: frag.length, gzipBytes: zlib.gzipSync(frag, { level: 9 }).length, brotliBytes: zlib.brotliCompressSync(frag).length, flaggedTokens: bad }));
