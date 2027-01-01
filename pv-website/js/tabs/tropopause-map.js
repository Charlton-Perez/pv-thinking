// Tab: maps of a real atmosphere (ERA5): the tropopause, PV level by level, low levels, and a section through any point.
(function () {
  'use strict';
  const K = window.RealMap, FONT = '"Helvetica Neue",Helvetica,Arial,sans-serif', INK = '#15181c', RED = '#a3174f', SOUTH = 20;
  // Colours stay the same in dark mode, because contours and coasts are drawn on top of them. Dark blue always means stratospheric air.
  const PVB = [0.5, 1, 1.5, 2, 3, 4, 6, 8, 12, 20, 40], PVC = ['#fffdf6', '#fbeecb', '#f6dca0', '#eec274', '#cfe6f2', '#a9d0e8', '#7fb6da', '#5a98c8', '#4179b0', '#325b96', '#2b4079', '#291f55'];
  const SEQ = ['#291f55', '#2b4079', '#325b96', '#4179b0', '#5a98c8', '#7fb6da', '#a9d0e8', '#cfe6f2', '#f6e3b0', '#f1cb82', '#e8b061'];
  const TEMP = ['#2b4079', '#325b96', '#4179b0', '#5a98c8', '#7fb6da', '#a9d0e8', '#cfe6f2', '#fbeecb', '#f7d69a', '#f0b56a', '#e18e48', '#c96532', '#a34026'];
  const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const TPB = [280, 290, 300, 310, 320, 330, 340, 350, 360, 370];
  const SCALE = {
    tp: { b: TPB, c: SEQ, unit: 'K', name: 'Potential temperature on the tropopause' },
    ptp: { b: [100, 150, 200, 250, 300, 350, 400, 450, 500, 550], c: [...SEQ].reverse(), unit: 'hPa', name: 'Pressure at the tropopause' },
    pv: { b: PVB, c: PVC, unit: 'PVU', name: 'Potential vorticity' },
    th850: { b: [250, 255, 260, 265, 270, 275, 280, 285, 290, 295, 300, 305], c: TEMP, unit: 'K', name: 'Potential temperature at 850 hPa' }
  };
  const SHOW = [['tp', 'Tropopause temperature (θ)'], ['ptp', 'Tropopause pressure'], ['level', 'PV, from the level explorer'], ['th850', 'Low-level warmth (850 hPa θ)'], ['low', 'Low-level PV (900–700 hPa)']];
  const VIEWS = { nh: { name: 'Northern hemisphere', c: null, r: 0.7003, down: 0, ds: 8 }, atl: { name: 'North Atlantic and Europe', c: [-25, 53], r: 0.31, down: -25, ds: 4 }, am: { name: 'North America', c: [-95, 50], r: 0.31, down: -95, ds: 4 }, asia: { name: 'East Asia and North Pacific', c: [165, 50], r: 0.31, down: 165, ds: 4 } };
  const CASES = {
    latest: { view: 'nh' },
    oct1987: { view: 'atl' }
  };
  const DATE = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const DAY = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
  const when = t => DATE.format(new Date(t)).replace(/,? at |, (?=\d\d:)/, ', ') + ' UTC';
  const place = ([lon, lat]) => `${Math.abs(lat).toFixed(0)}°N, ${Math.abs(lon).toFixed(0)}°${lon < 0 ? 'W' : 'E'}`;

  let redraw = () => {};
  PVSite.registerTab({
    id: 'tropopause-map', title: 'Tropopause map', onShow: () => redraw(),
    mount(panel, { el, ui, store }) {
      if (!document.getElementById('realmap-style')) document.head.append(el('style', { id: 'realmap-style' }, `
.rm-map{max-width:760px}.rm-map canvas{cursor:crosshair}.rm-scale{max-width:760px;margin:6px 0 10px}.rm-scale canvas{display:block;width:100%}
.rm-steps{display:grid;grid-template-columns:44px 1fr 44px;gap:8px;align-items:center}.rm-steps button,.rm-act{font:inherit;min-height:44px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--ink);cursor:pointer;padding:4px 10px}
.rm-steps button:disabled{opacity:.4;cursor:default}.rm-steps strong{text-align:center;font-size:15px;line-height:1.3}.rm-act.on{background:var(--accent);border-color:var(--accent);color:var(--bg);font-weight:600}
.rm-level{border:1px solid var(--line);border-radius:8px;padding:4px 14px 12px;margin:0 0 14px;max-width:760px;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:6px 24px;align-items:end}.rm-level p{grid-column:1/-1}.rm-level p{margin:0;font-size:14px;color:var(--mute)}`));
      const D = () => window.PVRealMaps, wait = el('p', { class: 'warn' }, 'Loading the analyses…');
      if (!K || typeof DecompressionStream === 'undefined') { panel.append(el('p', { class: 'warn' }, 'This tool needs a browser from 2023 or later.')); return; }
      panel.append(wait);
      if (D()) build(); else addEventListener('pvrealmaps', build, { once: true });

      function build() {
        const data = D(), saved = store.get('tropopause-map') || {};
        const S = { cs: 'latest', show: 'tp', kind: 'iso', iso: 330, bar: 300, view: '', msl: true, wind: false, dir: 'we' };
        for (const k in S) if (typeof saved[k] === typeof S[k]) S[k] = saved[k];
        if (!CASES[S.cs]) S.cs = 'latest'; if (S.kind !== 'bar') S.kind = 'iso'; if (!SHOW.some(s => s[0] === S.show)) S.show = 'tp'; if (!data.isentropes.includes(S.iso)) S.iso = 330; if (!data.isobars.includes(S.bar)) S.bar = 300; if (!VIEWS[S.view]) S.view = CASES[S.cs].view;
        const last = c => data.cases[c].length - 1;
        let at = data.mark[S.cs].slice(), fr = last(S.cs), predict = null, raf = 0;            // predict: null, {} (waiting) or {lon, lat}
        const frames = () => data.cases[S.cs], cache = new Map();
        const get = (name, f = fr) => { const F = frames()[f], key = F.time + name; if (!cache.has(key)) { cache.set(key, null); K.unpack(data, name, F.f[name]).then(v => { cache.set(key, v); kick(); }, () => { wait.hidden = false; wait.textContent = 'The analyses could not be read.'; }); } return cache.get(key); };
        const keep = () => store.set('tropopause-map', S), kick = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (!panel.hidden) draw(); }); };
        const change = (k, v) => { S[k] = v; keep(); sync(); kick(); };

        // ---- controls
        const T = data.isentropes, B = [...data.isobars].reverse(), prev = el('button', { type: 'button', 'aria-label': 'Earlier map', on: { click: () => step(-1) } }, '‹'), next = el('button', { type: 'button', 'aria-label': 'Later map', on: { click: () => step(1) } }, '›'), clock = el('strong', { 'aria-live': 'polite' });
        const step = d => { fr = Math.max(0, Math.min(frames().length - 1, fr + d)); if (predict) predict = {}; sync(); kick(); };
        const span = c => { const f = data.cases[c]; return [f[0].time, f[f.length - 1].time].map(t => DAY.format(new Date(t))); };
        const level = {
          iso: ui.slider({ label: 'Potential temperature surface', min: 0, max: T.length - 1, step: 1, value: T.indexOf(S.iso), format: i => T[i] + ' K', onInput: i => { S.show = 'level'; showSel.set('level'); change('iso', T[i]); } }),
          bar: ui.slider({ label: 'Pressure level', min: 0, max: B.length - 1, step: 1, value: B.indexOf(S.bar), format: i => B[i] + ' hPa', onInput: i => { S.show = 'level'; showSel.set('level'); change('bar', B[i]); } })
        }, note = el('p', { 'aria-live': 'polite' }), box = el('fieldset', { class: 'rm-level', 'data-dock': '' }, el('legend', {}, 'Level explorer'), el('p', {}, 'Climb from the troposphere, through the tropopause, into the stratosphere.'), level.iso.node, level.bar.node,
          ui.select({ label: 'Levels are', options: [['iso', 'Potential temperature surfaces'], ['bar', 'Pressure levels']], value: S.kind, onInput: v => { S.kind = v; S.show = 'level'; showSel.set('level'); change('kind', v); } }).node, note);
        const showSel = ui.select({ label: 'Colour shows', options: SHOW, value: S.show, onInput: v => change('show', v) });
        const windBox = ui.toggle({ label: 'Winds on the level shown', value: S.wind, onInput: v => change('wind', v) });
        const guess = el('button', { type: 'button', class: 'rm-act', on: { click: () => { predict = predict ? null : {}; if (predict) S.msl = false; else S.msl = true; mslBox.set(S.msl); sync(); kick(); } } });
        const mslBox = ui.toggle({ label: 'Sea-level pressure, every 8 hPa', value: S.msl, onInput: v => { predict = null; change('msl', v); } });
        const viewSel = ui.select({ label: 'Region', options: Object.entries(VIEWS).map(([k, v]) => [k, v.name]), value: S.view, onInput: v => change('view', v) });
        const controls = el('div', { class: 'controls' },
          ui.select({ label: 'Event', options: [['latest', `Latest: to ${span('latest')[1]}`], ['oct1987', 'The storm of 15–16 October 1987']], value: S.cs, onInput: v => { S.cs = v; fr = last(v); at = data.mark[v].slice(); S.view = CASES[v].view; viewSel.set(S.view); predict = null; keep(); sync(); kick(); } }).node,
          el('div', { class: 'rm-steps' }, prev, clock, next), viewSel.node,
          showSel.node,
          el('fieldset', {}, el('legend', {}, 'Draw on top'), mslBox.node, windBox.node),
          el('fieldset', {}, el('legend', {}, 'Predict the surface lows'), el('p', { style: 'margin:0;font-size:14px;color:var(--mute)' }, 'Hide the surface pressure, click where you expect a low, then compare it with the analysis.'), guess));

        const is = k => S.show === 'level' && S.kind === k, windy = () => S.show === 'tp' || S.show === 'ptp' || is('iso');

        // ---- view
        const stat = t => { const d = el('dd'); return { n: el('div', {}, el('dt', {}, t), d), d }; };
        const st = { th: stat('Tropopause potential temperature'), p: stat('Tropopause pressure'), msl: stat('Sea-level pressure'), where: stat('Marked point') };
        const map = el('canvas', { role: 'application', tabindex: '0', 'aria-label': 'Polar stereographic map. Click to move the marked point, or use the arrow keys.' }), tip = el('div', { class: 'tip', hidden: true }), scale = el('canvas', { role: 'img' }), scale2 = el('canvas', { role: 'img' }), scaleBox = el('div', { class: 'rm-scale' }, scale), result = el('p', { class: 'warn', hidden: true, 'aria-live': 'polite' });
        const sect = el('canvas', { role: 'img', 'aria-label': 'Vertical section through the marked point' }), title = el('h3'), key = (t, k) => el('span', { style: '--k:' + k }, t);
        const heading = el('h2', {}, 'Can you find these ideas in a real atmosphere?');
        const dirSel = ui.select({ label: 'Section runs', options: [['we', 'West to east'], ['sn', 'South to north']], value: S.dir, onInput: v => change('dir', v) });
        const view = el('div', { class: 'view' }, heading, el('p', {}, 'A tropopause map puts the upper-level PV on one chart. Cold (low) potential temperature marks places where stratospheric air reaches down, which are cyclonic PV anomalies. Click the map to cut a section through any feature.'),
          box, result, el('div', { class: 'plot rm-map' }, map, tip), scaleBox,
          el('div', { class: 'key' }, key('Tropopause (2 PVU), on the level explorer', `3px solid ${RED}`), key('Sea-level pressure (black)', '2px solid var(--ink)'), key('Line of the section', '2px dashed var(--ink)')),
          el('dl', { class: 'stats' }, ...[st.where, st.th, st.p, st.msl].map(s => s.n)), title, el('div', { style: 'max-width:290px;margin-bottom:10px' }, dirSel.node), el('div', { class: 'plot' }, sect), el('div', { class: 'rm-scale' }, scale2),
          el('div', { class: 'key' }, key('Tropopause (2 PVU)', `3px solid ${RED}`), key('Potential temperature, every 10 K', '1px solid var(--ink)'), key('Level shown on the map', '4px solid var(--ink)')));
        const latestTime = data.cases.latest[data.cases.latest.length - 1].time;
        wait.hidden = true;
        panel.append(el('div', { class: 'tool' }, controls, view), el('div', { class: 'notes' }, WaveKit.questions(QUESTIONS), el('div', {}, el('h3', {}, 'What you are looking at'), ...NOTES.map(t => el('p', {}, t)),
          el('p', {}, `The newest map is for ${when(latestTime)}, the last hour that the data store held when this copy was made, on ${DAY.format(new Date(data.made))}. ERA5 runs about six days behind. ERA5 values from the last few months are preliminary and can change slightly.`),
          el('h3', {}, 'Source'), el('p', {}, 'Contains modified Copernicus Climate Change Service information ' + data.made.slice(0, 4) + '. Neither the European Commission nor ECMWF is responsible for any use that may be made of the Copernicus information or data it contains. ERA5 hourly data (Hersbach and others, 2020), ', el('a', { href: 'https://doi.org/10.24381/cds.bd0915c6' }, 'pressure levels'), ' and ', el('a', { href: 'https://doi.org/10.24381/cds.adbb2d47' }, 'single levels'), ', read from ', el('a', { href: 'https://github.com/google-research/arco-era5' }, 'ARCO-ERA5'), ' (Carver and Merose, 2023). Licence: ', el('a', { href: 'https://creativecommons.org/licenses/by/4.0/' }, 'CC BY 4.0'), '. Coastlines: Natural Earth.'))));

        function sync() {
          const f = frames(); clock.textContent = when(f[fr].time); prev.disabled = !fr; next.disabled = fr === f.length - 1;
          level.iso.node.hidden = S.kind !== 'iso'; level.bar.node.hidden = S.kind !== 'bar'; note.hidden = S.show !== 'level'; windBox.node.hidden = !windy();
          guess.textContent = predict ? (predict.lon === undefined ? 'Now click the map (or cancel)' : 'Finish') : 'Start a prediction'; guess.classList.toggle('on', !!predict);
        }

        // ---- drawing
        const geo = () => { const v = VIEWS[S.view], c = v.c ? K.project(v.c[0], v.c[1], v.down) : [0, 0], w = map.clientWidth, h = w, s = w / 2 / v.r; return { v, w, h, s, x: (lon, lat) => { const p = K.project(lon, lat, v.down); return [w / 2 + (p[0] - c[0]) * s, h / 2 + (p[1] - c[1]) * s]; }, inv: (x, y) => K.unproject((x - w / 2) / s + c[0], (y - h / 2) / s + c[1], v.down) }; };
        const setup = (cv, h) => { const w = cv.clientWidth, d = window.devicePixelRatio || 1, W = Math.round(w * d), H = Math.round(h * d); cv.style.height = h + 'px'; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } const c = cv.getContext('2d'); PVSite.wipe(c); c.setTransform(d, 0, 0, d, 0, 0); c.lineCap = c.lineJoin = 'round'; return c; };
        const shown = () => is('iso') ? { f: get('ipv'), k: T.indexOf(S.iso), sc: SCALE.pv } : is('bar') ? { f: get('xpv'), k: data.isobars.indexOf(S.bar), sc: SCALE.pv } : { f: get(S.show), k: 0, sc: S.show === 'low' ? SCALE.pv : SCALE[S.show] };
        const paint = (im, q, v, sc, rgb) => { let c = [150, 153, 157]; if (v === v) { let i = 0; while (i < sc.b.length && v >= sc.b[i]) i++; c = rgb[i]; } im.data[q] = c[0]; im.data[q + 1] = c[1]; im.data[q + 2] = c[2]; im.data[q + 3] = 255; };
        const text = (c, t, x, y, { bold, align = 'center', size = 13, col = INK } = {}) => { c.font = `${bold ? 700 : 400} ${size}px ${FONT}`; c.textAlign = align; c.textBaseline = 'middle'; c.lineWidth = 3.5; c.strokeStyle = 'rgba(255,255,255,.9)'; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); };
        const lines = (c, segs, fx, fy, passes) => { const p = new Path2D(); for (const s of segs) { p.moveTo(fx(s[0]), fy(s[1])); p.lineTo(fx(s[2]), fy(s[3])); } for (const [col, w] of passes) { c.strokeStyle = col; c.lineWidth = w; c.stroke(p); } };
        const buf = document.createElement('canvas'), places = {};
        // Longitude and latitude of an n by n grid of points (i + off) * px on the map. They only change with the region and the size, so keep them
        function spots(name, g, n, px, off) {
          const key = [S.view, g.w, n].join(); let o = places[name]; if (o && o.key === key) return o;
          o = places[name] = { key, lon: new Float64Array(n * n), lat: new Float64Array(n * n) };
          for (let j = 0, q = 0; j < n; j++) for (let i = 0; i < n; i++, q++) { const p = g.inv((i + off) * px, (j + off) * px); o.lon[q] = p[0]; o.lat[q] = p[1]; }
          return o;
        }

        function sectionPoint(u) {                       // u from -1 to 1 along the section
          if (S.dir === 'sn') return [at[0], SOUTH + (u + 1) / 2 * (90 - SOUTH)];
          return [at[0] + u * 40, at[1]];
        }
        function drawMap() {
          const g = geo(), { f, k, sc } = shown(); if (!g.w) return; if (f) PVSite.fade(map, [S.cs, fr, S.view, S.show, S.show === 'level' ? S.kind + S[S.kind] : ''].join()); const c = setup(map, g.h);
          c.save(); c.beginPath(); if (S.view === 'nh') c.arc(g.w / 2, g.h / 2, g.w / 2 - 1, 0, 7); else c.rect(0, 0, g.w, g.h); c.clip();
          c.fillStyle = '#96999d'; c.fillRect(0, 0, g.w, g.h);
          if (f) {
            const n = Math.min(900, Math.round(g.w * Math.min(1.5, window.devicePixelRatio || 1))), rgb = sc.c.map(hex); buf.width = buf.height = n; const b = buf.getContext('2d'), im = b.createImageData(n, n), { lon, lat } = spots('fill', g, n, g.w / n, .5);
            for (let q = 0; q < n * n; q++) paint(im, 4 * q, lat[q] < SOUTH ? NaN : K.sample(f, lon[q], lat[q], k), sc, rgb);
            b.putImageData(im, 0, 0); c.drawImage(buf, 0, 0, g.w, g.h);
          }
          c.strokeStyle = 'rgba(21,24,28,.22)'; c.lineWidth = 1;
          for (let lat = 30; lat < 90; lat += 15) { c.beginPath(); for (let l = 0; l <= 360; l += 3) c.lineTo(...g.x(l, lat)); c.stroke(); }
          for (let l = 0; l < 360; l += 30) { c.beginPath(); c.moveTo(...g.x(l, 85)); c.lineTo(...g.x(l, SOUTH)); c.stroke(); }
          c.strokeStyle = 'rgba(21,24,28,.62)'; c.lineWidth = S.view === 'nh' ? .8 : 1.1; c.beginPath();
          for (const l of window.PVCoast) for (let i = 0; i < l.length; i += 2) c[i ? 'lineTo' : 'moveTo'](...g.x(l[i] / 10, l[i + 1] / 10)); c.stroke();
          // Contours are found on a grid of points g.w / 4 across, so that they are smooth at any zoom
          const px = 4, nx = Math.ceil(g.w / px) + 1, grid = (fl, kk) => { const z = new Float32Array(nx * nx), { lon, lat } = spots('lines', g, nx, px, 0); for (let q = 0; q < nx * nx; q++) z[q] = lat[q] < SOUTH ? NaN : K.sample(fl, lon[q], lat[q], kk); return z; }, X = x => x * px;
          const msl = S.msl && get('msl');
          if (msl) { const z = grid(msl, 0); for (let p = 920; p <= 1080; p += 8) lines(c, K.contour(z, nx, nx, p), X, X, [['rgba(255,255,255,.55)', 3], [INK, 1.2]]); }
          if (f && S.show === 'level') lines(c, K.contour(grid(f, k), nx, nx, 2), X, X, [['rgba(255,255,255,.8)', 4.6], [RED, 2.6]]);
          if (S.wind && windy()) {
            const iso = is('iso'), u = get(iso ? 'iu' : 'u'), v = get(iso ? 'iv' : 'v');
            if (u && v) { const gap = Math.max(26, g.w / 22); c.strokeStyle = INK; c.lineWidth = 1.3; for (let y = gap / 2; y < g.h; y += gap) for (let x = gap / 2; x < g.w; x += gap) { const p = g.inv(x, y); if (p[1] < SOUTH + 1 || p[1] > 87) continue; const kk = iso ? k : 0, a = (p[0] - g.v.down) * Math.PI / 180, U = K.sample(u, p[0], p[1], kk), V = K.sample(v, p[0], p[1], kk); if (!(U === U)) continue; const q = gap / 55, dx = (U * Math.cos(a) - V * Math.sin(a)) * q, dy = (-U * Math.sin(a) - V * Math.cos(a)) * q; if (Math.hypot(dx, dy) > 4) WaveKit.arrow(c, x - dx / 2, y - dy / 2, x + dx / 2, y + dy / 2, 5); } }
          }
          c.setLineDash([7, 5]); for (const [col, w] of [['rgba(255,255,255,.85)', 4], [INK, 1.8]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (let i = -40; i <= 40; i++) c.lineTo(...g.x(...sectionPoint(i / 40))); c.stroke(); } c.setLineDash([]);
          if (msl) for (const [sign, letter] of [[1, 'L'], [-1, 'H']]) for (const m of K.centres(msl, sign, 900)) { if (m.lat < 28 || (sign > 0 ? m.value > 1008 : m.value < 1024)) continue; const [x, y] = g.x(m.lon, m.lat); if (x < 14 || y < 14 || x > g.w - 14 || y > g.h - 22) continue; const near = Math.hypot(x - g.x(...at)[0], y - g.x(...at)[1]) < 16 ? -24 : 0; text(c, letter, x, y - 6 + near, { bold: true, size: 17 }); text(c, m.value.toFixed(0), x, y + 9 + near, { size: 12 }); }
          const dot = (lon, lat, col) => { const [x, y] = g.x(lon, lat); c.beginPath(); c.arc(x, y, 6, 0, 7); c.fillStyle = col; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); };
          dot(at[0], at[1], RED); c.restore();
          if (predict && predict.lon !== undefined) { const [x, y] = g.x(predict.lon, predict.lat); c.strokeStyle = '#fff'; c.lineWidth = 6; const cross = () => { c.beginPath(); c.moveTo(x - 8, y - 8); c.lineTo(x + 8, y + 8); c.moveTo(x + 8, y - 8); c.lineTo(x - 8, y + 8); c.stroke(); }; cross(); c.strokeStyle = INK; c.lineWidth = 3; cross(); }
          if (S.wind && windy()) { const n = 50 * Math.max(26, g.w / 22) / 55; c.fillStyle = '#fff'; c.fillRect(0, g.h - 26, n + 76, 26); c.strokeStyle = INK; c.lineWidth = 1.3; WaveKit.arrow(c, 8, g.h - 13, 8 + n, g.h - 13, 5); text(c, '50 m/s', n + 16, g.h - 12, { align: 'left' }); }
          c.strokeStyle = '#7b8087'; c.lineWidth = 1; c.beginPath(); if (S.view === 'nh') c.arc(g.w / 2, g.h / 2, g.w / 2 - 1, 0, 7); else c.rect(.5, .5, g.w - 1, g.h - 1); c.stroke();
        }
        function drawScale(cv, sc, words) {
          const c = setup(cv, 50), w = cv.clientWidth, n = sc.c.length, bw = w / n, css = getComputedStyle(panel).color; cv.setAttribute('aria-label', `Colour scale: ${words} in ${sc.unit}`);
          c.font = `600 13px ${FONT}`; c.fillStyle = css; c.textBaseline = 'top'; c.fillText(`${words} (${sc.unit})`, 0, 0);
          sc.c.forEach((col, i) => { c.fillStyle = col; c.fillRect(i * bw, 18, bw + .5, 14); }); c.strokeStyle = '#7b8087'; c.lineWidth = 1; c.strokeRect(.5, 18.5, w - 1, 13);
          c.fillStyle = css; c.font = `12px ${FONT}`; c.textAlign = 'center'; sc.b.forEach((v, i) => c.fillText(String(v), (i + 1) * bw, 36));
        }
        function drawSection() {
          const pv = get('xpv'), th = get('xth'), h = 330, c = setup(sect, h), w = sect.clientWidth, m = { l: 48, r: 34, t: 8, b: 40 }, pw = w - m.l - m.r, ph = h - m.t - m.b, P = data.isobars, L = P.map(Math.log), top = Math.log(50), bot = Math.log(1000); if (!pv || !th) return;
          const css = getComputedStyle(panel).color, nx = 161, ny = 90, zp = new Float32Array(nx * ny), zt = new Float32Array(nx * ny), Y = p => m.t + ph * (Math.log(p) - top) / (bot - top);
          for (let i = 0; i < nx; i++) {
            const [lon, lat] = sectionPoint(i / (nx - 1) * 2 - 1), cp = P.map((_, k) => K.sample(pv, lon, Math.min(90, lat), k)), ct = P.map((_, k) => K.sample(th, lon, Math.min(90, lat), k));
            for (let j = 0; j < ny; j++) { const l = top + (bot - top) * j / (ny - 1); let k = 1; while (k < L.length - 1 && L[k] < l) k++; const u = (l - L[k - 1]) / (L[k] - L[k - 1]), mix = a => u < 1e-6 ? a[k - 1] : u > 1 - 1e-6 ? a[k] : a[k - 1] * (1 - u) + a[k] * u; zp[j * nx + i] = mix(cp); zt[j * nx + i] = mix(ct); }
          }
          const f = { a: zp }, W = Math.round(pw), H = Math.round(ph), rgb = PVC.map(hex); buf.width = W; buf.height = H; const b = buf.getContext('2d'), im = b.createImageData(W, H);
          for (let j = 0, q = 0; j < H; j++) for (let i = 0; i < W; i++, q += 4) { const x = i / (W - 1) * (nx - 1.001), y = j / (H - 1) * (ny - 1.001), i0 = x | 0, j0 = y | 0, u = x - i0, v = y - j0, o = j0 * nx + i0; paint(im, q, (f.a[o] * (1 - u) + f.a[o + 1] * u) * (1 - v) + (f.a[o + nx] * (1 - u) + f.a[o + nx + 1] * u) * v, SCALE.pv, rgb); }
          b.putImageData(im, 0, 0); c.drawImage(buf, m.l, m.t, pw, ph);
          const X = x => m.l + x / (nx - 1) * pw, YY = y => m.t + y / (ny - 1) * ph;
          c.save(); c.beginPath(); c.rect(m.l, m.t, pw, ph); c.clip();
          const label = []; for (let t = 240; t <= 520; t += 10) { const s = K.contour(zt, nx, ny, t); lines(c, s, X, YY, [['rgba(21,24,28,.7)', t % 50 ? .8 : 1.6]]); if (t % 20 === 0 && t <= 400) { const e = s.filter(q => Math.abs(q[0] - nx * (t % 40 ? .12 : .86)) < 1).sort((a, b) => b[1] - a[1])[0]; if (e) label.push([t, X(e[0]), YY(e[1])]); } }
          if (is('iso')) { const s = K.contour(zt, nx, ny, S.iso); lines(c, s, X, YY, [['#fff', 5], [INK, 3]]); }
          if (is('bar')) { for (const [col, lw] of [['#fff', 5], [INK, 3]]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(m.l, Y(S.bar)); c.lineTo(m.l + pw, Y(S.bar)); c.stroke(); } }
          lines(c, K.contour(zp, nx, ny, 2), X, YY, [['rgba(255,255,255,.85)', 5], [RED, 3]]);
          for (const [t, x, y] of label) if (y > m.t + 8 && y < m.t + ph - 8) text(c, String(t), x, y, { size: 12 });
          const xm = S.dir === 'we' ? m.l + pw / 2 : m.l + pw * (at[1] - SOUTH) / (90 - SOUTH); c.setLineDash([3, 4]); c.strokeStyle = RED; c.lineWidth = 1.6; c.beginPath(); c.moveTo(xm, m.t); c.lineTo(xm, m.t + ph); c.stroke(); c.setLineDash([]); c.restore();
          c.strokeStyle = '#7b8087'; c.lineWidth = 1; c.strokeRect(m.l, m.t, pw, ph); c.fillStyle = css; c.font = `13px ${FONT}`; c.textBaseline = 'middle'; c.textAlign = 'right';
          for (const p of [50, 100, 200, 300, 500, 700, 850, 1000]) c.fillText(String(p), m.l - 6, Math.min(h - m.b - 3, Y(p)));
          c.textAlign = 'center'; const nt = w < 480 ? 2 : 4; for (let i = 0; i <= nt; i++) { const [lon, lat] = sectionPoint(i / nt * 2 - 1), l = ((lon + 540) % 360) - 180; c.fillText(S.dir === 'sn' ? `${Math.round(lat)}°N` : `${Math.abs(l).toFixed(0)}°${l < 0 ? 'W' : 'E'}`, m.l + pw * i / nt, h - m.b + 13); }
          c.fillText('Pressure in hPa. Grey is below the ground.', m.l + pw / 2, h - 10);
          title.textContent = S.dir === 'we' ? `Section from west to east along ${at[1].toFixed(0)}°N` : `Section from 20°N to the pole along ${Math.abs(at[0]).toFixed(0)}°${at[0] < 0 ? 'W' : 'E'}`;
        }
        function drawText() {
          const tp = get('tp'), pt = get('ptp'), ms = get('msl'), v = f => f ? K.sample(f, at[0], at[1]) : NaN, hidden = !S.msl, num = (x, u) => x === x ? `${Math.round(x)} ${u}` : 'No value';
          st.where.d.textContent = place(at); st.th.d.textContent = v(tp) >= 399 ? 'Above 400 K' : num(v(tp), 'K'); st.p.d.textContent = num(v(pt), 'hPa'); st.msl.d.textContent = hidden ? 'Hidden' : num(v(ms), 'hPa');
          const { f, k } = shown();
          if (f && !note.hidden) { const a = K.areaShare(f, k, x => x >= 2, 30), pc = x => Math.round(x * 100) + '%', p = is('iso') && get('ip'), here = p ? K.sample(p, at[0], at[1], k) : NaN, pvh = K.sample(f, at[0], at[1], k);
            note.textContent = `North of 30°N, ${pc(a.share)} of this level is stratospheric (above 2 PVU).` + (a.missing > .005 ? ` Grey: the level is below the ground (${pc(a.missing)} of the area).` : '') + (pvh === pvh ? ` At the marked point the PV is ${pvh.toFixed(1)} PVU${here === here ? ` and this surface is at ${Math.round(here)} hPa` : ''}.` : ' At the marked point the level is below the ground.'); }
          if (predict && predict.lon !== undefined && ms) { const near = K.centres(ms, 1, 900).filter(l => l.lat > 25).map(l => ({ ...l, d: K.distance(l.lon, l.lat, predict.lon, predict.lat) })).sort((a, b) => a.d - b.d)[0];
            result.hidden = false; result.textContent = `You put the low (×) at ${place([predict.lon, predict.lat])}. The nearest low in the analysis is ${near.value.toFixed(0)} hPa at ${place([near.lon, near.lat])}, ${Math.round(near.d / 10) * 10 || 'less than 10'} km away. Which upper-level anomaly goes with it, and is that anomaly to the west of the low?`; }
          else if (predict) { result.hidden = false; result.textContent = 'Surface pressure is hidden. Click where you expect the centre of a surface low. The arrow keys and Enter also work.'; } else result.hidden = true;
        }
        function draw() { drawMap(); const { sc } = shown(); drawScale(scale, sc, S.show === 'low' ? 'Average potential vorticity, 900 to 700 hPa' : sc.name + (is('iso') ? ` on the ${S.iso} K surface` : is('bar') ? ` at ${S.bar} hPa` : '')); drawSection(); drawScale(scale2, SCALE.pv, 'Potential vorticity in the section'); drawText(); }

        // ---- pointing at the map
        const pick = (lon, lat, place) => { lat = Math.max(SOUTH + 1, Math.min(88, lat)); if (place && predict && predict.lon === undefined) { predict = { lon, lat }; S.msl = true; mslBox.set(true); } at = [((lon + 540) % 360) - 180, lat]; sync(); kick(); };
        const where = e => { const r = map.getBoundingClientRect(), g = geo(); return { x: e.clientX - r.left, y: e.clientY - r.top, p: g.inv(e.clientX - r.left, e.clientY - r.top) }; };
        map.addEventListener('click', e => { const { p } = where(e); if (p[1] >= SOUTH) pick(p[0], p[1], true); });
        map.addEventListener('keydown', e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (e.key === 'Enter') { pick(at[0], at[1], true); e.preventDefault(); } if (!d) return; const g = geo(), [x, y] = g.x(at[0], at[1]), p = g.inv(x + d[0] * 12, y + d[1] * 12); if (p[1] >= SOUTH) pick(p[0], p[1]); e.preventDefault(); });
        map.addEventListener('pointerleave', () => { tip.hidden = true; });
        map.addEventListener('pointermove', e => { const { x, y, p } = where(e), { f, k, sc } = shown(); if (!f || p[1] < SOUTH) { tip.hidden = true; return; } const v = K.sample(f, p[0], p[1], k), ms = S.msl && get('msl');
          tip.textContent = `${place(p)}\n${v === v ? (sc.unit === 'PVU' ? v.toFixed(1) : Math.round(v)) + ' ' + sc.unit : 'Below the ground'}${ms ? `\n${K.sample(ms, p[0], p[1]).toFixed(0)} hPa at sea level` : ''}`; tip.hidden = false; tip.style.left = Math.max(0, x > map.clientWidth - 170 ? x - tip.offsetWidth - 12 : x + 14) + 'px'; tip.style.top = y + 14 + 'px'; });
        redraw = kick; new ResizeObserver(kick).observe(view); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', kick); new MutationObserver(kick).observe(document.documentElement, { attributeFilter: ['data-theme'] });
        sync(); kick();
      }
    }
  });
  const QUESTIONS = [
    ['Set the level explorer to 280 K and climb to 500 K. Where does the map change from tropospheric to stratospheric air, and does it change everywhere at once?', 'It changes first near the pole and last in the tropics. At 300 K most of the map is tropospheric or below the ground. In winter nearly everything north of 30°N is stratospheric by 350 K. In summer, when the troposphere is warmer, you have to climb to between 370 and 400 K. The surfaces in between cross the tropopause (red line), so air can pass from one side to the other without changing its potential temperature. Now try pressure levels: they cross it too, from about 500 hPa up to 100 hPa.'],
    ['Go back to “Tropopause temperature (θ)” and click a dark blue patch that reaches towards the equator. What do the tropopause and the potential temperature lines do in the section? Which idealised anomaly is it?', 'The tropopause dips, and high-PV air sits where you would normally find tropospheric air. Below the dip the potential temperature lines usually bow upwards, so the troposphere there is cold. Inside it they are packed closely together. This is the lowered tropopause of Hoskins, McIntyre and Robertson (1985), Fig. 15a: a cyclonic PV anomaly.'],
    ['On the latest map, start a prediction. Use only the tropopause and the low-level warmth to place a surface low. How close were you?', 'Growing lows tend to sit just east of a dark blue (cyclonic) feature on the tropopause, above or beside a tongue of low-level warm air. If your low lies directly under the dark blue patch, it may be a mature one that has stopped growing. Lows can also form without a strong upper feature, so expect some misses.'],
    ['Choose the October 1987 storm and step back to 15 October, 12:00 UTC. Where is the 969 hPa low compared with the trough on the tropopause map? What do you expect next, and does it happen?', 'The low is on the eastern side of the trough, so the upper cyclonic anomaly lies to its west. In that position the winds of each anomaly strengthen the other, as in baroclinic growth. Twelve hours later the low has moved to the English Channel and deepened to 957 hPa on this grid.'],
    ['Stay with the storm at 16 October, 00:00 UTC. Look at the section through the low, then switch the colours to “Low-level PV”. There is high PV near the ground. Did it come down from the stratosphere?', 'Probably not all of it. In the section the stratospheric air reaches far down, but there is a separate maximum near the ground, right at the low. Latent heating in the clouds makes PV below the level of strongest heating, so this is the usual explanation. One map cannot prove it. You would need to trace the air back or work out the heating.'],
    ['Stay on one potential temperature surface, such as 330 K, and step through the times. Why can you recognise features from one map to the next?', 'Without heating or friction, air keeps both its potential temperature and its PV. The PV pattern on a potential temperature surface is therefore carried along and stretched by the wind. Where a feature fades or appears without being carried there, suspect heating, mixing or detail too fine for this grid.']];
  const NOTES = [
    'These are analyses, not a model you can change. ERA5 combines observations with a weather forecast model. One PV unit (PVU) is 10⁻⁶ K m² kg⁻¹ s⁻¹.',
    'The tropopause here is the 2 PVU surface: going down from 70 hPa, the first place where PV falls below 2 PVU. θ is potential temperature. Near the equator PV is always small, so this definition does not work there, and the map stops at 20°N.',
    'PV above 2 PVU does not always mean stratospheric air. Heating in clouds and very stable air near the ground can also exceed it, so small red loops low down are not the tropopause.',
    'Nothing is inverted here, so the tool makes no assumption about the ground. The maps show which winds, pressures and PV anomalies occur together. They do not show how much of the wind each anomaly accounts for.',
    'The fields are averaged to a 1° grid (1.5° for pressure levels and sections, 3° for winds), so the deepest lows are slightly weaker than in ERA5 itself and thin filaments are lost.'];
})();
