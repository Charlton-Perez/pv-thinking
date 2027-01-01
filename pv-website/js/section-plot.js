/* Canvas plots: a radius-height section mirrored about the axis, and small line charts. */
(function () {
  'use strict';
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  // resolve any CSS colour, light-dark() included, to [r,g,b]
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  let known = {};
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { known = {}; });
  new MutationObserver(() => { known = {}; }).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  const colour = name => known[name] || (known[name] = read(name));
  function read(name) {
    const s = document.createElement('span'); s.style.color = `var(${name})`; document.body.append(s);
    probe.fillStyle = getComputedStyle(s).color; s.remove();
    probe.clearRect(0, 0, 1, 1); probe.fillRect(0, 0, 1, 1);
    return [...probe.getImageData(0, 0, 1, 1).data.slice(0, 3)];
  }
  const rgb = c => `rgb(${c.join(',')})`;
  const FONT = '"Helvetica Neue",Helvetica,Arial,sans-serif';

  function setup(canvas, h) {
    const w = canvas.clientWidth, d = window.devicePixelRatio || 1;
    const W = Math.round(w * d), H = Math.round(h * d);
    if (canvas.width !== W || canvas.height !== H) { canvas.style.height = h + 'px'; canvas.width = W; canvas.height = H; }   // resizing is slow
    const c = canvas.getContext('2d'); PVSite.wipe(c); c.setTransform(d, 0, 0, d, 0, 0);
    return { c, w, h, d };
  }

  // Marching squares over a (nx+1) x (nz+1) grid; returns segments in grid units
  function contour(F, nx, nz, lev) {
    const W = nx + 1, out = [];
    for (let k = 0; k < nz; k++) for (let j = 0; j < nx; j++) {
      const a = F[k * W + j] - lev, b = F[k * W + j + 1] - lev, c = F[(k + 1) * W + j + 1] - lev, d = F[(k + 1) * W + j] - lev;
      const p = [];
      if (a < 0 !== b < 0) p.push([j + a / (a - b), k]);
      if (b < 0 !== c < 0) p.push([j + 1, k + b / (b - c)]);
      if (c < 0 !== d < 0) p.push([j + d / (d - c), k + 1]);
      if (d < 0 !== a < 0) p.push([j, k + a / (a - d)]);
      for (let q = 0; q + 1 < p.length; q += 2) out.push([p[q], p[q + 1]]);
    }
    return out;
  }

  // Join segments into polylines, so that dash patterns run along the whole contour
  function chain(seg) {
    const key = p => p[0] + ',' + p[1], ends = new Map(), used = new Set(), out = [];
    seg.forEach((s, i) => s.forEach(p => { const k = key(p); ends.has(k) ? ends.get(k).push(i) : ends.set(k, [i]); }));
    const walk = (i, from) => {
      const line = [from]; let p = from;
      while (i !== undefined) {
        used.add(i); const [a, b] = seg[i]; p = key(a) === key(p) ? b : a; line.push(p);
        i = ends.get(key(p)).find(j => !used.has(j));
      }
      out.push(line);
    };
    seg.forEach((s, i) => { for (const p of s) if (!used.has(i) && ends.get(key(p)).length === 1) walk(i, p); });
    seg.forEach((s, i) => { if (!used.has(i)) walk(i, s[0]); });
    return out;
  }

  const FILLS = {
    v: { field: 'v', step: 3, max: 27, label: 'Wind (m/s)', fmt: x => x },
    zeta: { field: 'zeta', step: 0.2, max: 1.8, label: 'Relative vorticity (multiples of f)', fmt: x => x.toFixed(1) }
  };

  /* g: sampled grid; opt: {fill, isentropes, isotachs, reference, thStep, zt, surfaceAmp, r0, trop, thTropRef} */
  function section(canvas, g, opt) {
    PVSite.fade(canvas, [opt.fill, opt.isentropes, opt.isotachs, opt.reference, opt.thStep].join());
    const { c, w, h, d } = setup(canvas, Math.max(330, Math.min(520, canvas.clientWidth * 0.58)));
    const m = { l: 46, r: 50, t: 12, b: 66 }, pw = w - m.l - m.r, ph = h - m.t - m.b;
    const rM = g.rMax, zM = 16000;
    const x = r => m.l + pw * (0.5 + r / rM / 2), y = z => m.t + ph * (1 - z / zM);
    const ink = rgb(colour('--ink')), mute = rgb(colour('--mute')), plot = rgb(colour('--plot'));
    const W = g.nx + 1, dr = rM / g.nx, dz = g.H / g.nz;
    const bil = (F, r, z) => {
      const a = Math.min(g.nx - 1e-6, Math.abs(r) / dr), b = Math.max(0, Math.min(g.nz - 1e-6, z / dz));
      const j = a | 0, k = b | 0, u = a - j, t = b - k, q = k * W + j;
      return (F[q] * (1 - u) + F[q + 1] * u) * (1 - t) + (F[q + W] * (1 - u) + F[q + W + 1] * u) * t;
    };
    c.fillStyle = plot; c.fillRect(m.l, m.t, pw, ph);

    const cyc = colour('--cyc'), anti = colour('--anti'), mid = colour('--mid');
    const shade = (val, f) => {           // banded, diverging about zero
      const n = Math.min(1, (Math.floor(Math.abs(val) / f.step)) * f.step / f.max), t = 0.85 * Math.pow(n, 0.8);
      const to = val > 0 ? cyc : anti; return mid.map((q, i) => Math.round(q + (to[i] - q) * t));
    };
    const f = FILLS[opt.fill];
    if (f) {
      const iw = Math.round(pw * d), ih = Math.round(ph * d), im = c.createImageData(iw, ih), out = new Uint32Array(im.data.buffer), half = (iw >> 1) + 1;
      const F = g[f.field], n = Math.round(f.max / f.step), pack = q => (255 << 24 | q[2] << 16 | q[1] << 8 | q[0]) >>> 0;
      const look = Array.from({ length: 2 * n + 1 }, (_, i) => pack(shade((i - n) * f.step * 1.0001, f)));        // one colour for each band
      const J = new Int32Array(half), U = new Float64Array(half);
      for (let px = 0; px < half; px++) { const a = Math.min(g.nx - 1e-6, Math.abs(1 - 2 * (px + 0.5) / iw) * g.nx); J[px] = a | 0; U[px] = a - J[px]; }
      for (let py = 0; py < ih; py++) {
        const b = Math.max(0, Math.min(g.nz - 1e-6, zM * (1 - (py + 0.5) / ih) / dz)), k = b | 0, t = b - k, o = k * W, row = py * iw;
        for (let px = 0; px < half; px++) {
          const q = o + J[px], u = U[px], v = (F[q] * (1 - u) + F[q + 1] * u) * (1 - t) + (F[q + W] * (1 - u) + F[q + W + 1] * u) * t;
          const i = Math.min(n, Math.floor(Math.abs(v) / f.step)); out[row + px] = out[row + iw - 1 - px] = look[v > 0 ? n + i : n - i];
        }
      }
      c.putImageData(im, Math.round(m.l * d), Math.round(m.t * d));
    }

    c.save(); c.beginPath(); c.rect(m.l, m.t, pw, ph); c.clip();
    // stipple where the PV on an isentrope differs from the reference state
    if (opt.stipple) {
      c.fillStyle = ink; c.globalAlpha = 0.65; c.beginPath();
      for (let a = 0, yy = m.t + 4; yy < m.t + ph; yy += 6, a++) for (let xx = (a % 2) * 4; xx < pw / 2; xx += 8) {
        const r = rM * 2 * xx / pw, z = zM * (1 - (yy - m.t) / ph), th = bil(g.theta, r, z), tp = bil(g.tp, r, z);
        if ((th > tp) !== (th > opt.thTropRef)) for (const s of xx ? [-1, 1] : [1]) { c.moveTo(x(0) + s * xx + 0.9, yy); c.arc(x(0) + s * xx, yy, 0.9, 0, 7); }
      }
      c.fill(); c.globalAlpha = 1;
    }
    const lines = (F, lev, style) => {
      Object.assign(c, style); c.setLineDash(style.dash || []); c.beginPath();
      const seg = contour(F, g.nx, g.nz, lev);
      for (const l of chain(seg)) for (const s of [-1, 1]) l.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](x(s * p[0] * dr), y(p[1] * dz)));
      c.stroke(); c.setLineDash([]); return seg;
    };
    const boxes = [];
    const label = (t, px, py, bold) => {
      c.font = `${bold ? 600 : 400} 12px ${FONT}`; const tw = c.measureText(t).width, b = [px - tw / 2 - 3, py - 8, px + tw / 2 + 3, py + 8];
      if (b[0] < m.l || b[2] > m.l + pw || b[1] < m.t || b[3] > m.t + ph) return;
      if (boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) return;
      boxes.push(b); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 4; c.lineJoin = 'round';
      c.strokeStyle = plot; c.strokeText(t, px, py); c.fillStyle = ink; c.fillText(t, px, py);
    };
    const later = [];
    if (opt.isentropes) {
      let lo = Infinity, hi = -Infinity; for (const t of g.theta) { lo = Math.min(lo, t); hi = Math.max(hi, t); }
      for (let t = Math.ceil(lo / opt.thStep) * opt.thStep; t < hi; t += opt.thStep) {
        lines(g.theta, t, { strokeStyle: mute, lineWidth: 0.9 });
        if (t % (opt.thStep * 2) === 0) { const j = Math.round(g.nx * 0.88); for (let k = 0; k < g.nz; k++) { const a = g.theta[k * W + j] - t, b = g.theta[(k + 1) * W + j] - t; if (a <= 0 && b > 0) { later.push([t + ' K', x(-j * dr), y((k + a / (a - b)) * dz)]); break; } } }
      }
    }
    if (opt.isotachs) for (let v = -60; v <= 60; v += 3) if (v) {
      const seg = lines(g.v, v, { strokeStyle: ink, lineWidth: 1.3, dash: v < 0 ? [6, 3] : [] });
      let best = null; for (const s of seg) if (!best || s[0][0] > best[0]) best = s[0];
      if (best) later.unshift([String(Math.abs(v)), x(best[0] * dr), y(best[1] * dz), true]);
    }
    if (opt.reference) { c.strokeStyle = ink; c.lineWidth = 1.5; c.setLineDash([3, 5]); c.beginPath(); c.moveTo(m.l, y(opt.zt)); c.lineTo(m.l + pw, y(opt.zt)); c.stroke(); c.setLineDash([]); }
    c.strokeStyle = ink; c.lineWidth = 3.2; c.lineJoin = 'round'; c.beginPath();
    const tr = opt.trop.map(p => [p.r, p.z]);
    let pen = false;
    for (const [r, z] of [...tr.map(p => [-p[0], p[1]]).reverse(), ...tr]) { if (!isFinite(z)) { pen = false; continue; } pen ? c.lineTo(x(r), y(z)) : c.moveTo(x(r), y(z)); pen = true; }
    c.stroke();
    later.forEach(a => label(...a));
    if (opt.surfaceAmp) {                 // surface theta anomaly as a bar along the ground
      const to = opt.surfaceAmp > 0 ? cyc : anti, n = 160;
      for (let i = 0; i < n; i++) { const r = rM * (2 * (i + 0.5) / n - 1), s = Math.min(1, Math.abs(bil(g.theta, r, 0) - 300) / 10); c.fillStyle = `rgba(${to.join(',')},${s})`; c.fillRect(m.l + pw * i / n, m.t + ph - 9, pw / n + 0.6, 9); }
    }
    c.restore();

    // axes
    c.strokeStyle = ink; c.lineWidth = 1; c.strokeRect(m.l, m.t, pw, ph); c.fillStyle = mute; c.font = `13px ${FONT}`;
    c.textBaseline = 'middle';
    for (let z = 0; z <= 16; z += 4) {
      c.textAlign = 'right'; c.fillText(z, m.l - 7, y(z * 1000)); c.textAlign = 'left'; c.fillText(Math.round(PVSolver.pressure(z * 1000)), m.l + pw + 7, y(z * 1000));
      c.beginPath(); c.moveTo(m.l - 4, y(z * 1000)); c.lineTo(m.l, y(z * 1000)); c.moveTo(m.l + pw, y(z * 1000)); c.lineTo(m.l + pw + 4, y(z * 1000)); c.stroke();
    }
    c.textBaseline = 'top'; c.textAlign = 'center';
    for (let r = -2000; r <= 2000; r += 1000) { c.beginPath(); c.moveTo(x(r * 1e3), m.t + ph); c.lineTo(x(r * 1e3), m.t + ph + 5); c.stroke(); c.fillText(Math.abs(r), x(r * 1e3), m.t + ph + 8); }
    c.fillText('Distance from centre (km)', m.l + pw / 2, m.t + ph + 26);
    const side = (t, px, a) => { c.save(); c.translate(px, m.t + ph / 2); c.rotate(a); c.textBaseline = 'middle'; c.fillText(t, 0, 0); c.restore(); };
    side('Height (km)', 10, -Math.PI / 2); side('Pressure (hPa)', w - 8, Math.PI / 2);
    if (f) {                              // colour scale
      const n = Math.round(f.max / f.step), cw = Math.min(14, pw / (2 * n + 2) * 0.55), x0 = m.l + pw / 2 - n * cw, yb = h - 16;
      for (let i = -n; i < n; i++) { c.fillStyle = rgb(shade((i + (i < 0 ? 0.5 : 0.5)) * f.step, f)); c.fillRect(x0 + (i + n) * cw, yb, cw, 11); }
      c.strokeStyle = mute; c.lineWidth = 0.8; c.strokeRect(x0, yb, 2 * n * cw, 11);
      c.fillStyle = mute; c.textBaseline = 'middle'; c.textAlign = 'right'; c.fillText('Anticyclonic ' + f.fmt(f.max), x0 - 7, yb + 6); c.textAlign = 'left'; c.fillText(f.fmt(f.max) + ' Cyclonic', x0 + 2 * n * cw + 7, yb + 6);
    }
    return {
      probe(px, py) {
        const r = rM * (2 * (px - m.l) / pw - 1), z = zM * (1 - (py - m.t) / ph);
        if (Math.abs(r) > rM || z < 0 || z > zM) return null;
        return { r: Math.abs(r), z, p: PVSolver.pressure(z), theta: bil(g.theta, r, z), v: bil(g.v, r, z), zeta: bil(g.zeta, r, z) };
      }
    };
  }

  // One line, one axis: y against radius
  function line(canvas, pts, { title, unit, minSpan }) {
    const ink = rgb(colour('--ink')), mute = rgb(colour('--mute')), grid = rgb(colour('--line'));
    let lo = Math.min(0, ...pts.map(p => p[1])), hi = Math.max(0, ...pts.map(p => p[1]));
    if (hi - lo < minSpan) { if (-lo > hi) lo = -minSpan; else hi = minSpan; }
    const st = [1, 2, 5, 10, 20, 50, 100].find(s => (hi - lo) / s <= 4) || 200; lo = Math.floor(lo / st) * st; hi = Math.ceil(hi / st) * st;
    PVSite.fade(canvas, [lo, hi, st].join());
    const { c, w, h } = setup(canvas, 170), m = { l: 44, r: 10, t: 28, b: 40 }, pw = w - m.l - m.r, ph = h - m.t - m.b;
    const x = r => m.l + pw * r / 2500, y = v => m.t + ph * (hi - v) / (hi - lo);
    c.font = `600 14px ${FONT}`; c.fillStyle = ink; c.textBaseline = 'top'; c.fillText(`${title} (${unit})`, 0, 0);
    c.font = `13px ${FONT}`; c.textBaseline = 'middle'; c.textAlign = 'right';
    for (let v = lo; v <= hi + 1e-9; v += st) { c.strokeStyle = v === 0 ? mute : grid; c.lineWidth = 1; c.beginPath(); c.moveTo(m.l, y(v)); c.lineTo(m.l + pw, y(v)); c.stroke(); c.fillStyle = mute; c.fillText(v, m.l - 7, y(v)); }
    c.textAlign = 'center'; c.textBaseline = 'top'; for (let r = 0; r <= 2000; r += 1000) c.fillText(r, x(r), m.t + ph + 6);
    c.fillText('Distance from centre (km)', m.l + pw / 2, m.t + ph + 22);
    c.save(); c.beginPath(); c.rect(m.l, m.t - 3, pw, ph + 6); c.clip(); c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(x(p[0]), y(p[1])) : c.moveTo(x(p[0]), y(p[1]))); c.stroke(); c.restore();
  }
  window.PVPlot = { section, line };
})();
