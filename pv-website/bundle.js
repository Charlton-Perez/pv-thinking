// Inline the stylesheet and scripts of index.html into one file: dist/pv-thinking.html
const fs = require('fs'), path = require('path'), at = p => path.join(__dirname, p);
let h = fs.readFileSync(at('index.html'), 'utf8');
h = h.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, p) => `<style>\n${fs.readFileSync(at(p), 'utf8')}</style>`);
h = h.replace(/<script src="([^"]+)"><\/script>/g, (_, p) => `<script>\n${fs.readFileSync(at(p), 'utf8')}</script>`);
h = h.replace(/<img ([^>]*)src="([^":]+\.(png|svg))"/g, (_, a, p, x) => `<img ${a}src="data:image/${x === 'svg' ? 'svg+xml' : x};base64,${fs.readFileSync(at(p), 'base64')}"`);
fs.mkdirSync(at('dist'), { recursive: true });
fs.writeFileSync(at('dist/pv-thinking.html'), h);
