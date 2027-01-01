// Copy the tool lines from ../pv-website/index.html into index.html, then write dist/pv-learning-path.html (one file).
// Run after a tab is added to pv-website: node build.js [address for the "tools on their own" link in the one-file copy]
const fs = require('fs'), path = require('path'), at = p => path.join(__dirname, p);
const hold = (process.env.HOLD || '').split(',').filter(Boolean); // HOLD=stretch-column leaves an unfinished tool out
const site = fs.readFileSync(at('../pv-website/index.html'), 'utf8');
const pull = re => [...site.matchAll(re)].map(m => m[1]);
const css = pull(/<link rel="stylesheet" href="([^":]+)">/g), js = pull(/<script src="([^":]+)"><\/script>/g).filter(p => p !== 'js/shell.js' && !hold.some(id => p.endsWith('/' + id + '.js')));
if (!css.length || !js.length) throw new Error('No tool lines found in pv-website/index.html');
let h = fs.readFileSync(at('index.html'), 'utf8');
const fill = (name, lines) => { h = h.replace(new RegExp(`(<!-- tools:${name} [^>]*-->\\n)[\\s\\S]*?(<!-- /tools:${name} -->)`), (_, a, b) => a + lines.map(l => l + '\n').join('') + b); };
fill('css', css.map(p => `<link rel="stylesheet" href="../pv-website/${p}">`));
fill('js', js.filter(p => !(site.indexOf(`src="${p}"`) > site.indexOf('PVSite.start()'))).map(p => `<script src="../pv-website/${p}"></script>`));
const late = js.filter(p => site.indexOf(`src="${p}"`) > site.indexOf('PVSite.start()'));
fill('late', late.map(p => `<script src="../pv-website/${p}"></script>`));
fs.writeFileSync(at('index.html'), h);
h = h.replace(/<link rel="stylesheet" href="([^":]+)">/g, (_, p) => `<style>\n${fs.readFileSync(at(p), 'utf8')}</style>`)
  .replace(/<script src="([^":]+)"><\/script>/g, (_, p) => `<script>\n${fs.readFileSync(at(p), 'utf8')}</script>`);
if (process.argv[2]) h = h.replace('href="../pv-website/index.html"', () => `href="${process.argv[2]}"`);
h = h.replace(/<img ([^>]*)src="([^":]+\.(png|svg))"/g, (_, a, p, x) => `<img ${a}src="data:image/${x === 'svg' ? 'svg+xml' : x};base64,${fs.readFileSync(at(p), 'base64')}"`);
fs.mkdirSync(at('dist'), { recursive: true });
fs.writeFileSync(at('dist/pv-learning-path.html'), h);
const ids = new Set(); global.window = {}; require('./js/steps.js');
for (const p of js) for (const m of fs.readFileSync(at('../pv-website/' + p), 'utf8').matchAll(/\bid: '([\w-]+)', title:/g)) ids.add(m[1]);
const want = window.PATH_STEPS.flatMap(s => s.tools.map(t => t.id));
console.log('In the path:', want.filter(i => ids.has(i)).join(', '));
console.log('Still to come:', want.filter(i => !ids.has(i)).join(', ') || 'none');
const extra = [...ids].filter(i => !want.includes(i)); if (extra.length) console.log('Tabs with no step (add them in js/steps.js):', extra.join(', '));
