(function () {
'use strict';
// Small drawing and form helpers shared by the electrostatics tabs. No dependencies.

const shell = window.PVSite;
function el(tag, { class: cls, ...props } = {}, ...kids) {
  const on = {}, attrs = cls ? { class: cls } : {};
  for (const [n, v] of Object.entries(props)) n.startsWith('on') ? (on[n.slice(2)] = v) : (attrs[n] = String(v));
  return shell.el(tag, { ...attrs, on }, ...kids.flat().filter((x) => x !== null && x !== undefined));
}
let uid = 0;

/** Radio group drawn as a segmented control. options: [value, label] */
function segmented({ legend, options, value, onchange }) {
  const name = `es-g${++uid}`;
  const inputs = [];
  const node = el('fieldset', { class: 'es-seg' }, el('legend', {}, legend),
    el('div', {}, options.map(([v, text]) => {
      const input = el('input', { type: 'radio', name, value: v });
      input.checked = v === value;
      input.addEventListener('change', () => onchange(v));
      inputs.push(input);
      return el('label', {}, input, el('span', {}, text));
    })));
  return { node, set: (v) => inputs.forEach((i) => { i.checked = i.value === v; }) };
}

/** Coalesce redraws, and redraw on resize and theme change. Returns {request, stop}. */
function redraw(root, draw) {
  let queued = 0;
  const request = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; if (root.isConnected && root.clientWidth) draw(); }); };
  const ro = new ResizeObserver(request);
  ro.observe(root);
  const mo = new MutationObserver(request);
  mo.observe(document.documentElement, { attributes: true });
  const mq = matchMedia('(prefers-color-scheme: dark)');
  mq.addEventListener('change', request);
  return { request, stop() { ro.disconnect(); mo.disconnect(); mq.removeEventListener('change', request); cancelAnimationFrame(queued); } };
}

// Resolve any CSS colour, light-dark() included, to [r, g, b].
const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
function colour(node, name) {
  const s = el('span'); s.style.color = `var(${name})`; node.append(s);
  probe.clearRect(0, 0, 1, 1); probe.fillStyle = getComputedStyle(s).color; probe.fillRect(0, 0, 1, 1); s.remove();
  return [...probe.getImageData(0, 0, 1, 1).data.slice(0, 3)];
}
let themed = null;
const forget = () => { themed = null; };
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', forget);
new MutationObserver(forget).observe(document.documentElement, { attributes: true });
function theme(node) { return themed || (themed = readTheme(node)); }
function readTheme(node) {
  const c = (n) => colour(node, n), s = (n) => `rgb(${c(n).join(',')})`;
  return { neg: c('--anti'), pos: c('--cyc'), mid: c('--mid'), inkRgb: c('--ink'), surface: s('--plot'), ink: s('--ink'), muted: s('--mute'), grid: s('--line'), qg: s('--es-qg'), ertel: s('--es-ertel'), font: getComputedStyle(node).fontFamily };
}

function niceStep(range, count) {
  const raw = range / count, p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 4, 5, 10].map((m) => m * p).find((s) => s >= raw);
}
const signed = (v, d = 1) => (Math.abs(v) < 0.5 * 10 ** -d ? (0).toFixed(d) : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(d));

function prepare(canvas, height) {
  const w = canvas.clientWidth, dpr = window.devicePixelRatio || 1;
  canvas.style.height = `${height}px`;
  const W = Math.round(w * dpr), H = Math.round(height * dpr);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } // resizing is slow
  const c = canvas.getContext('2d');
  shell.wipe(c); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  return [c, w, height];
}

function ticks(lo, hi, n) {
  const s = niceStep(hi - lo, n), out = [];
  for (let k = Math.ceil(lo / s); k * s <= hi + 1e-9; k++) out.push(k * s);
  return out;
}
const tickText = (v) => String(+v.toPrecision(4)).replace('-', '−');

const pack = ([r, g, b]) => (255 << 24 | Math.round(b) << 16 | Math.round(g) << 8 | Math.round(r)) >>> 0;

/** A vertical section: shaded field, theta contours, outlines, field arrows, hover readout. */
function section({ label }) {
  const canvas = el('canvas', { role: 'img', 'aria-label': label });
  const tip = el('div', { class: 'tip', hidden: true });
  const node = el('div', { class: 'plot' }, canvas, tip);
  let last = null;
  canvas.addEventListener('pointermove', (e) => {
    if (!last?.describe) return;
    const b = canvas.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top;
    const x = last.toX(px), z = last.toZ(py);
    if (Math.abs(x) > last.xMax || Math.abs(z) > last.zMax) { tip.hidden = true; return; }
    tip.replaceChildren(...last.describe(x, z).map((t) => el('div', {}, t)));
    tip.hidden = false;
    tip.style.left = `${Math.max(0, Math.min(px + 14, b.width - tip.offsetWidth))}px`;
    tip.style.top = `${py > b.height / 2 ? py - tip.offsetHeight - 12 : py + 14}px`;
  });
  canvas.addEventListener('pointerleave', () => { tip.hidden = true; });

  /** o: {xMax,zMax,xUnit,zUnit,field(x,z),range,mirror,look,theta(x,z),thetaStep,outlines,arrows,marks,lines,hatch,describe,aria}
      mirror: -1 if field(-x) = -field(x), 1 if it is symmetric; halves the work. look: see PVSite.fade. */
  function draw(o) {
    if (!canvas.clientWidth) return;
    const T = theme(node), m = { l: 46, r: 18, t: 8, b: 40 };
    shell.fade(canvas, String(o.look || ''));
    const inner = canvas.clientWidth - m.l - m.r;
    const [c, w, h] = prepare(canvas, Math.round(m.t + m.b + (inner * o.zMax) / o.xMax * (o.aspect || 1)));
    const pw = w - m.l - m.r, ph = h - m.t - m.b;
    const X = (x) => m.l + ((x + o.xMax) / (2 * o.xMax)) * pw;
    const Z = (z) => m.t + ((o.zMax - z) / (2 * o.zMax)) * ph;
    last = { ...o, toX: (p) => ((p - m.l) / pw) * 2 * o.xMax - o.xMax, toZ: (p) => o.zMax - ((p - m.t) / ph) * 2 * o.zMax };
    const nx = Math.round(pw), nz = Math.round(ph);
    const img = new ImageData(nx, nz), px = new Uint32Array(img.data.buffer), ink = pack(T.inkRgb);
    const bands = Array.from({ length: 17 }, (_, i) => { // banded shading, so values can be read off
      const t = (i - 8) / 8, end = t < 0 ? T.neg : T.pos, a = Math.abs(t) ** 0.85;
      return pack(T.mid.map((c0, q) => c0 + (end[q] - c0) * a));
    });
    const band = (v) => Math.round(Math.max(-1, Math.min(1, v / o.range)) * 8) + 8;
    const half = o.mirror ? Math.ceil(nx / 2) : nx;
    for (let j = 0; j < nz; j++) for (let i = 0; i < half; i++) {
      const x = ((i + 0.5) / nx) * 2 * o.xMax - o.xMax, z = o.zMax - ((j + 0.5) / nz) * 2 * o.zMax;
      const k = band(o.field(x, z)), hatch = o.hatch?.(x, z);
      px[j * nx + i] = hatch && (i + j) % 9 < 1.5 ? ink : bands[k];
      if (o.mirror) { const q = nx - 1 - i; px[j * nx + q] = hatch && (q + j) % 9 < 1.5 ? ink : bands[o.mirror < 0 ? 16 - k : k]; }
    }
    const off = new OffscreenCanvas(nx, nz);
    off.getContext('2d').putImageData(img, 0, 0);
    c.imageSmoothingEnabled = false;
    c.drawImage(off, m.l, m.t, pw, ph);
    c.save();
    c.beginPath(); c.rect(m.l, m.t, pw, ph); c.clip();
    if (o.theta) contours(c, o, X, Z, T);
    for (const e of o.outlines || []) {
      c.beginPath(); c.ellipse(X(0), Z(e.z), (e.rx * pw) / (2 * o.xMax), (e.rz * ph) / (2 * o.zMax), 0, 0, 7);
      c.strokeStyle = T.ink; c.lineWidth = 2; c.setLineDash(e.dash || []); c.stroke(); c.setLineDash([]);
    }
    for (const l of o.lines || []) {
      c.beginPath();
      for (let k = 0; k <= 160; k++) { const x = -o.xMax + (k / 80) * o.xMax; c.lineTo(X(x), Z(l.z(x))); }
      c.strokeStyle = T.ink; c.lineWidth = l.width || 2; c.setLineDash(l.dash || []); c.stroke(); c.setLineDash([]);
      if (l.text) halo(c, l.text, X(-o.xMax) + 8, Z(l.z(-o.xMax)) - 8, T, 'left');
    }
    if (o.arrows) {
      const n = 13, nzz = Math.round((n * ph) / pw), gap = pw / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < nzz; j++) {
        const x = -o.xMax + ((i + 0.5) / n) * 2 * o.xMax, z = -o.zMax + ((j + 0.5) / nzz) * 2 * o.zMax;
        const [u, v] = o.arrows(x, z), mag = Math.hypot(u, v) / o.arrowScale;
        if (mag < 0.03) continue;
        const len = gap * 0.85 * Math.min(1, mag) ** 0.5, a = Math.atan2(-v, u);
        const x1 = X(x) + (len / 2) * Math.cos(a), y1 = Z(z) + (len / 2) * Math.sin(a);
        c.beginPath(); c.moveTo(x1 - len * Math.cos(a), y1 - len * Math.sin(a)); c.lineTo(x1, y1);
        for (const s of [-1, 1]) { c.moveTo(x1, y1); c.lineTo(x1 - 5 * Math.cos(a + s * 0.5), y1 - 5 * Math.sin(a + s * 0.5)); }
        c.strokeStyle = T.ink; c.lineWidth = 1.4; c.stroke();
      }
    }
    for (const k of o.marks || []) halo(c, k.text, X(k.x || 0), Z(k.z), T, 'center', k.size);
    c.restore();
    axes(c, { m, pw, ph, X, Z, xt: ticks(-o.xMax * o.xUnit, o.xMax * o.xUnit, 6), yt: ticks(-o.zMax * o.zUnit, o.zMax * o.zUnit, 6), fx: (v) => X(v / o.xUnit), fy: (v) => Z(v / o.zUnit), xl: 'Distance (km)', yl: 'Height from centre (km)', ...(o.yLabel ? { yl: o.yLabel } : {}) }, T);
    canvas.setAttribute('aria-label', o.aria || label);
  }
  return { node, draw };
}

function halo(c, text, x, y, T, align = 'center', size = 13) {
  c.font = `600 ${size}px ${T.font}`; c.textAlign = align; c.textBaseline = 'middle';
  c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = T.surface; c.strokeText(text, x, y);
  c.fillStyle = T.ink; c.fillText(text, x, y);
}

function axes(c, a, T, zero) {
  c.font = `12px ${T.font}`; c.fillStyle = T.muted; c.strokeStyle = T.grid; c.lineWidth = 1;
  c.textAlign = 'center'; c.textBaseline = 'top';
  for (const v of a.xt) { const p = a.fx(v); c.beginPath(); c.moveTo(p, a.m.t + a.ph); c.lineTo(p, a.m.t + a.ph + 4); c.stroke(); c.fillText(tickText(v), p, a.m.t + a.ph + 6); }
  c.textAlign = 'right'; c.textBaseline = 'middle';
  for (const v of a.yt) { const p = a.fy(v); c.beginPath(); c.moveTo(a.m.l - 4, p); c.lineTo(zero ? a.m.l + a.pw : a.m.l, p); c.stroke(); c.fillText(tickText(v), a.m.l - 6, p); }
  c.textAlign = 'center'; c.fillText(a.xl, a.m.l + a.pw / 2, a.m.t + a.ph + 31);
  c.save(); c.translate(9, a.m.t + a.ph / 2); c.rotate(-Math.PI / 2); c.fillText(a.yl, 0, 0); c.restore();
}

/** Marching squares, with segments skipped across a discontinuity (split at z = 0). */
function contours(c, o, X, Z, T) {
  const n = 120, mz = 2 * Math.round((n * o.zMax) / o.xMax * (o.aspect || 1) / 2);
  const g = [];
  const eps = 1e-6;
  const at = (i, zz) => o.theta(-o.xMax + (i / n) * 2 * o.xMax, zz);
  c.strokeStyle = T.ink; c.lineWidth = 1; c.globalAlpha = 0.62; c.beginPath();
  for (let j = 0; j < mz; j++) {
    const z0 = -o.zMax + (j / mz) * 2 * o.zMax, z1 = -o.zMax + ((j + 1) / mz) * 2 * o.zMax;
    const lo = [], hi = [];
    for (let i = 0; i <= n; i++) { lo.push(at(i, z0 + eps)); hi.push(at(i, z1 - eps)); }
    for (let i = 0; i < n; i++) {
      const x0 = -o.xMax + (i / n) * 2 * o.xMax, x1 = -o.xMax + ((i + 1) / n) * 2 * o.xMax;
      const p = [[x0, z0, lo[i]], [x1, z0, lo[i + 1]], [x1, z1, hi[i + 1]], [x0, z1, hi[i]]];
      const mn = Math.min(...p.map((q) => q[2])), mx = Math.max(...p.map((q) => q[2]));
      for (let k = Math.ceil(mn / o.thetaStep); k * o.thetaStep <= mx; k++) {
        const L = k * o.thetaStep, cut = [];
        for (let e = 0; e < 4; e++) {
          const a = p[e], b = p[(e + 1) % 4];
          if (a[2] < L !== b[2] < L) { const t = (L - a[2]) / (b[2] - a[2]); cut.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
        }
        for (let q = 0; q + 1 < cut.length; q += 2) { c.moveTo(X(cut[q][0]), Z(cut[q][1])); c.lineTo(X(cut[q + 1][0]), Z(cut[q + 1][1])); }
      }
    }
  }
  c.stroke(); c.globalAlpha = 1;
}

/** Colour key for a section. */
function colourKey() {
  const node = el('div', { class: 'es-key' });
  return { node, draw(range, title, digits = 0) {
    const f = (v) => signed(v, digits);
    node.replaceChildren(el('span', {}, title), el('span', { class: 'es-key-bar' }, el('i'), el('b', {}, f(-range)), el('b', {}, '0'), el('b', {}, f(range))));
  } };
}

/** Line chart of the two models against one x, with crosshair and direct labels. */
function profile({ label }) {
  const canvas = el('canvas', { role: 'img', 'aria-label': label });
  const tip = el('div', { class: 'tip', hidden: true });
  const node = el('div', { class: 'plot' }, canvas, tip);
  let last;
  function render(hover) {
    const o = last;
    if (!o || !canvas.clientWidth) return;
    const T = theme(node), m = { l: 52, r: 58, t: 12, b: 40 };
    const [c, w, h] = prepare(canvas, 230), pw = w - m.l - m.r, ph = h - m.t - m.b;
    let lo = 0, hi = 0;
    for (const s of o.series) for (let k = 0; k <= 200; k++) { const v = s.f((k / 200) * o.xMax); lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const pad = 0.08 * (hi - lo || 1); lo -= lo < 0 ? pad : 0; hi += hi > 0 ? pad : 0; if (hi === lo) hi = 1;
    if (o.y) [lo, hi] = o.y; // fixed axis: curves that leave it are cut off at the edge
    const X = (x) => m.l + (x / o.xMax) * pw, Y = (v) => m.t + ((hi - v) / (hi - lo)) * ph;
    axes(c, { m, pw, ph, xt: ticks(0, o.xMax * o.xUnit, 5), yt: ticks(lo, hi, 5), fx: (v) => X(v / o.xUnit), fy: Y, xl: o.xLabel, yl: o.yLabel }, T, true);
    c.strokeStyle = T.muted; c.beginPath(); c.moveTo(m.l, Y(0)); c.lineTo(m.l + pw, Y(0)); c.stroke();
    if (o.edge) { c.setLineDash([3, 3]); c.beginPath(); c.moveTo(X(o.edge), m.t); c.lineTo(X(o.edge), m.t + ph); c.stroke(); c.setLineDash([]); }
    const ends = o.series.map((s) => Y(s.f(o.xMax)));
    if (ends.length > 1 && Math.abs(ends[0] - ends[1]) < 16) { const mid = (ends[0] + ends[1]) / 2, up = ends[0] <= ends[1] ? -8 : 8; ends[0] = mid + up; ends[1] = mid - up; }
    o.series.forEach((s, q) => {
      c.save(); c.beginPath(); c.rect(m.l, m.t - 1, pw, ph + 2); c.clip(); c.beginPath();
      for (let k = 0; k <= 400; k++) c.lineTo(X((k / 400) * o.xMax), Y(s.f((k / 400) * o.xMax)));
      c.strokeStyle = T[s.key]; c.lineWidth = 2; c.stroke(); c.restore();
      const y = Math.max(m.t + 6, Math.min(m.t + ph - 6, ends[q]));
      c.beginPath(); c.arc(m.l + pw + 8, y, 4, 0, 7); c.fillStyle = T[s.key]; c.fill();
      c.fillStyle = T.ink; c.font = `600 13px ${T.font}`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(s.name, m.l + pw + 16, y);
    });
    if (hover !== undefined) {
      const x = Math.max(0, Math.min(o.xMax, ((hover - m.l) / pw) * o.xMax));
      c.strokeStyle = T.muted; c.lineWidth = 1; c.beginPath(); c.moveTo(X(x), m.t); c.lineTo(X(x), m.t + ph); c.stroke();
      for (const s of o.series) { c.beginPath(); c.arc(X(x), Math.max(m.t, Math.min(m.t + ph, Y(s.f(x)))), 4, 0, 7); c.fillStyle = T[s.key]; c.fill(); c.strokeStyle = T.surface; c.lineWidth = 2; c.stroke(); }
      tip.replaceChildren(el('div', {}, `${Math.round(x * o.xUnit)} km`), ...o.series.map((s) => el('div', {}, `${s.name}: ${o.format(s.f(x))}`)));
      tip.hidden = false; tip.style.top = '14px';
      tip.style.left = `${Math.min(X(x) + 12, w - tip.offsetWidth)}px`;
    }
    canvas.setAttribute('aria-label', o.aria || label);
  }
  canvas.addEventListener('pointermove', (e) => render(e.clientX - canvas.getBoundingClientRect().left));
  canvas.addEventListener('pointerleave', () => { tip.hidden = true; render(); });
  return { node, draw(o) { last = o; tip.hidden = true; render(); } };
}

/** Table of numbers for the two models: rows of [name, qg, ertel]. */
function compare() {
  const body = el('tbody');
  const node = el('table', { class: 'es-table' }, el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'At a glance'), el('th', { scope: 'col' }, 'QG'), el('th', { scope: 'col' }, 'Ertel'))), body);
  return { node, draw: (rows) => body.replaceChildren(...rows.map(([n, a, b]) => el('tr', {}, el('th', { scope: 'row' }, n), el('td', {}, a), el('td', {}, b)))) };
}

/** The QG / Ertel choice is shared by the three tabs, so a comparison carries across. */
const listeners = [];
const saved = shell.store.get('es.model');
const model = {
  value: ['qg', 'ertel', 'diff'].includes(saved) ? saved : 'ertel',
  set(v) { model.value = v; shell.store.set('es.model', v); listeners.forEach((f) => f(v)); },
  onChange(f) { listeners.push(f); },
};
function modelPicker(withDifference) {
  const options = [['qg', 'QG'], ['ertel', 'Ertel']];
  if (withDifference) options.push(['diff', 'Ertel − QG']);
  const seg = segmented({ legend: 'Potential vorticity used', options, value: model.value, onchange: model.set });
  const show = (v) => seg.set(v === 'diff' && !withDifference ? 'ertel' : v);
  show(model.value);
  model.onChange(show);
  return seg.node;
}

/** Page furniture: heading, controls beside the view, notes below. */
function layout(panel, { heading, intro, controls, view, notes }) {
  panel.append(el('h2', {}, heading), el('p', {}, intro),
    el('div', { class: 'tool' }, el('div', { class: 'controls' }, controls), el('div', { class: 'view' }, view)),
    el('div', { class: 'notes' }, notes));
}
const list = (tag, items) => el(tag, {}, items.map((t) => el('li', {}, t)));
const G = 9.81, THETA0 = 300;
/** Dimensional scales for an anomaly of radius b (km), latitude (deg) and N (s^-1). */
function scales(b, lat, N) {
  const f = 2 * 7.292e-5 * Math.sin((lat * Math.PI) / 180), L = b * 1e3;
  return { f, wind: f * L, heightKm: (f * b) / N, theta: (THETA0 * N * f * L) / G };
}
window.ESKit = { el, segmented, redraw, niceStep, signed, section, colourKey, profile, compare, model, modelPicker, layout, list, scales };
})();
