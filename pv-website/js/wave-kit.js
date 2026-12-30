/* Shared by the two wave tabs: theme colours, canvas set-up, small line charts and the play/pause clock. */
(function () {
  'use strict';
  const FONT = '"Helvetica Neue",Helvetica,Arial,sans-serif', DAY = 86400;
  let cache = null;
  const forget = () => { cache = null; };
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', forget);
  new MutationObserver(forget).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  // North/south wind colours are separate from the cyclonic/anticyclonic pair used for PV
  const style = document.createElement('style');
  style.textContent = `:root{--north:light-dark(#a8780a,#d0a03a);--south:light-dark(#6a55b0,#9a86e0)}
.play{display:grid;grid-template-columns:1fr 1fr;gap:8px}.play button{font:inherit;min-height:44px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--ink);cursor:pointer}
.play button:first-child{background:var(--accent);border-color:var(--accent);color:var(--bg);font-weight:600}
.ticks{position:relative;height:26px;font-size:13px;color:var(--mute);font-variant-numeric:tabular-nums}.ticks i{position:absolute;top:0;font-style:normal;transform:translateX(-50%);line-height:1.2;text-align:center}.ticks i::before{content:"";display:block;width:1.5px;height:7px;margin:0 auto 2px;background:currentColor}.ticks .on{color:var(--accent);font-weight:700}
.wnstep{display:grid;grid-template-columns:44px 1fr 44px;align-items:center;text-align:center;font-weight:600;font-variant-numeric:tabular-nums}
.wnstep button,.still{font:inherit;min-height:44px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--ink);cursor:pointer}.wnstep button:disabled{opacity:.4;cursor:default}.still{font-size:15px}.still[aria-pressed=true]{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.controls .fine{margin:-8px 0 0;font-size:14px;color:var(--mute)}
.stages{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:0 0 8px}.stages button{font:inherit;font-size:15px;line-height:1.2;min-height:44px;padding:4px 8px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--ink);cursor:pointer}
.stages button[aria-pressed=true]{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent);font-weight:600}.stagetext{min-height:4.5em;margin:0 0 10px}
@media(max-width:600px){.view .stages{grid-template-columns:1fr 1fr}.controls .stages{gap:6px;margin:0}.controls .stages button{font-size:13px;padding:2px 4px}.stagetext{min-height:9em}}
.trio{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:20px}.trio canvas{display:block;width:100%}
.notes details{margin:4px 0 12px}.notes details p{margin-top:4px}`;
  document.head.append(style);

  function colours() {
    if (cache) return cache;
    const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), o = {};
    for (const n of ['ink', 'mute', 'line', 'plot', 'mid', 'cyc', 'anti', 'accent', 'north', 'south']) {
      const s = document.createElement('span'); s.style.color = `var(--${n})`; document.body.append(s);
      g.clearRect(0, 0, 1, 1); g.fillStyle = getComputedStyle(s).color; g.fillRect(0, 0, 1, 1); s.remove();
      o[n] = [...g.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    }
    return (cache = o);
  }
  const rgb = (c, a = 1) => `rgba(${c.join(',')},${a})`;
  function setup(canvas, h) {
    const w = canvas.clientWidth, d = window.devicePixelRatio || 1, W = Math.round(w * d), Hh = Math.round(h * d);
    if (canvas.width !== W || canvas.height !== Hh) { canvas.style.height = h + 'px'; canvas.width = W; canvas.height = Hh; }
    const c = canvas.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h); return { c, w, h };
  }
  // Fill a rectangle from fn(u, v) in -1..1, blended from the background towards pos or neg
  const buf = document.createElement('canvas');
  function heat(c, x, y, w, h, nx, ny, fn, pos, neg, strength = 0.8) {
    const mid = colours().mid; buf.width = nx; buf.height = ny;
    const g = buf.getContext('2d'), im = g.createImageData(nx, ny);
    for (let j = 0, q = 0; j < ny; j++) for (let i = 0; i < nx; i++, q += 4) {
      const s = Math.max(-1, Math.min(1, fn((i + 0.5) / nx, (j + 0.5) / ny))), to = s > 0 ? pos : neg, t = Math.abs(s) * strength;
      for (let r = 0; r < 3; r++) im.data[q + r] = mid[r] + (to[r] - mid[r]) * t;
      im.data[q + 3] = 255;
    }
    g.putImageData(im, 0, 0); c.imageSmoothingEnabled = true; c.drawImage(buf, x, y, w, h);
  }
  function arrow(c, x0, y0, x1, y1, head = 5) {
    const a = Math.atan2(y1 - y0, x1 - x0); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1);
    for (const s of [-1, 1]) { c.moveTo(x1, y1); c.lineTo(x1 - head * Math.cos(a + s * 0.5), y1 - head * Math.sin(a + s * 0.5)); }
    c.stroke();
  }
  // Text with a halo, so that it reads on top of lines and fills
  function halo(c, t, x, y, { bold, align = 'center', size = 13, col } = {}) {
    const C = colours(); c.font = `${bold ? 600 : 400} ${size}px ${FONT}`; c.textAlign = align; c.textBaseline = 'middle';
    c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = rgb(C.plot); c.strokeText(t, x, y); c.fillStyle = rgb(col || C.ink); c.fillText(t, x, y);
  }
  /* series: [{pts, col, dash, label, at}], where label is written beside the point pts[at] */
  function chart(canvas, { title, x: [x0, x1], y: [y0, y1], xt, yt, xl, yfmt = String, log, band, hline, marks = [], series }) {
    const { c, w, h } = setup(canvas, 200), C = colours(), m = { l: 44, r: 12, t: 30, b: 42 }, pw = w - m.l - m.r, ph = h - m.t - m.b;
    const L = v => log ? Math.log10(v) : v, X = v => m.l + pw * (v - x0) / (x1 - x0), Y = v => m.t + ph * (L(y1) - L(v)) / (L(y1) - L(y0));
    c.font = `600 14px ${FONT}`; c.fillStyle = rgb(C.ink); c.textAlign = 'left'; c.textBaseline = 'top'; c.fillText(title, 0, 0);
    if (band) { c.fillStyle = rgb(C.mute, 0.14); c.fillRect(X(band.x[0]), m.t, X(band.x[1]) - X(band.x[0]), ph); }
    c.font = `13px ${FONT}`; c.lineWidth = 1; c.textBaseline = 'middle'; c.textAlign = 'right';
    for (const v of yt) { c.strokeStyle = rgb(C.line); c.beginPath(); c.moveTo(m.l, Y(v)); c.lineTo(m.l + pw, Y(v)); c.stroke(); c.fillStyle = rgb(C.mute); c.fillText(yfmt(v), m.l - 6, Y(v)); }
    c.textBaseline = 'top'; c.textAlign = 'center'; for (const v of xt) c.fillText(v.toLocaleString('en-GB').replace('-', '−'), X(v), m.t + ph + 6);
    c.fillText(xl, m.l + pw / 2, m.t + ph + 23);
    c.save(); c.beginPath(); c.rect(m.l, m.t - 4, pw, ph + 8); c.clip();
    if (hline != null) { c.strokeStyle = rgb(C.accent); c.lineWidth = 1.5; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(m.l, Y(hline)); c.lineTo(m.l + pw, Y(hline)); c.stroke(); c.setLineDash([]); }
    for (const s of series) {
      c.strokeStyle = rgb(s.col || C.ink); c.lineWidth = 2; c.setLineDash(s.dash || []); c.beginPath(); let pen = false;
      for (const p of s.pts) { if (!p) { pen = false; continue; } pen ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1])); pen = true; }
      c.stroke(); c.setLineDash([]);
    }
    c.restore();
    for (const s of series) if (s.label) { const p = s.pts[s.at]; halo(c, s.label, X(p[0]) + (s.dx || 0), Y(p[1]) + (s.dy || 0), { col: s.col, bold: true, align: s.align }); }
    if (band && X(band.x[1]) - X(band.x[0]) > 60) halo(c, band.label, (X(band.x[0]) + X(band.x[1])) / 2, m.t + 12);
    for (const [px, py] of marks) { c.beginPath(); c.arc(X(px), Math.max(m.t, Math.min(m.t + ph, Y(py))), 5.5, 0, 7); c.fillStyle = rgb(C.accent); c.fill(); c.lineWidth = 2; c.strokeStyle = rgb(C.plot); c.stroke(); }
  }

  /* Model clock. draw(t) is called with t in seconds; end is where it stops (end and daysPerSecond may be functions).
     intro is an optional build-up, in real seconds, played with t held at 0 before the model starts: draw(t, s) gets the time s into it. Runs only while the panel is showing. */
  function clock({ panel, daysPerSecond, end, draw, intro = 0 }) {
    const val = x => typeof x === 'function' ? x() : x; let s = 0, t = 0, on = !matchMedia('(prefers-reduced-motion: reduce)').matches, last = 0, id = 0;
    const el = PVSite.el, play = el('button', { type: 'button', on: { click: () => { if (t >= val(end)) { t = 0; s = 0; on = false; } on = !on; last = 0; label(); kick(); } } });
    const reset = el('button', { type: 'button', on: { click: () => { t = 0; s = 0; last = 0; kick(); } } }, 'Back to start');
    const label = () => { play.textContent = on ? 'Pause' : 'Play'; };
    function frame(now) {
      id = 0; if (panel.hidden) { last = 0; return; }
      if (on) { const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; if (s < intro) s = Math.min(intro, s + dt); else t += dt * val(daysPerSecond) * DAY; last = now; if (t >= val(end)) { t = val(end); on = false; label(); } }
      draw(t, s); if (on) kick();
    }
    const kick = () => { if (!id) id = requestAnimationFrame(frame); };
    label();
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', kick);
    new MutationObserver(kick).observe(document.documentElement, { attributeFilter: ['data-theme'] });
    return { node: el('div', { class: 'play' }, play, reset), kick, hold(at) { t = 0; s = at; last = 0; on = false; label(); kick(); }, play() { t = 0; s = intro; last = 0; on = true; label(); kick(); }, restart() { t = 0; s = 0; last = 0; if (!matchMedia('(prefers-reduced-motion: reduce)').matches) on = true; label(); kick(); } };
  }
  const stat = t => { const d = PVSite.el('dd'); return { d, n: PVSite.el('div', {}, PVSite.el('dt', {}, t), d) }; };
  const signed = (x, n = 0) => { const t = Math.abs(x).toFixed(n); return (+t === 0 ? '' : x < 0 ? '−' : '+') + t; };
  // Guided questions, each with an answer the student opens
  const questions = qs => PVSite.el('div', {}, PVSite.el('h3', {}, 'Guided questions'), PVSite.el('ol', {}, ...qs.map(([q, a]) => PVSite.el('li', {}, q, PVSite.el('details', {}, PVSite.el('summary', {}, 'Check your answer'), PVSite.el('p', {}, a))))));
  window.WaveKit = { colours, rgb, setup, heat, arrow, halo, chart, clock, stat, signed, questions, DAY };
})();
