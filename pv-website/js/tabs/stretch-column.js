/* Stretch, squash, move or heat a column of air: spin and stability trade off while PV stays the same.
   The model and its equations are in js/solver-follow.js (section 1). */
(function () {
  'use strict';
  const M = PVFollow, BASE = { dp: 100, lat: 45, warm: 0, ro0: 0 };
  let redraw = () => {};
  PVSite.registerTab({
    id: 'stretch-column', title: 'Stretch a column', onShow: () => redraw(),
    mount(panel, { el, ui, store }) {
      const { colours, rgb, setup, halo, clock, stat, signed, questions, DAY } = WaveKit;
      const minus = t => String(t).replace('-', '−'), sw = (t, k, c = '') => el('span', { class: c, style: '--k:' + k }, t);
      const canvasOf = label => el('canvas', { role: 'img', 'aria-label': label });

      const P = { ...BASE }, ctl = {}, saved = store.get('stretch-column') || {};
      for (const k in P) if (typeof saved[k] === 'number') P[k] = saved[k];
      let angle = 0, seen = 0;
      const colClock = clock({ panel, daysPerSecond: 0.25, end: 1e5 * DAY, draw: drawColumn });
      const slider = (k, label, min, max, step, format) => (ctl[k] = ui.slider({ label, min, max, step, value: P[k], format, onInput: v => { P[k] = v; store.set('stretch-column', P); colClock.kick(); } })).node;
      const cv = canvasOf('A column of air between two potential temperature surfaces, at the start and now'), cb = canvasOf('Absolute vorticity, static stability and PV, each compared with its starting value');
      const cs = { pv: stat('Potential vorticity'), abs: stat('Absolute vorticity'), rel: stat('Relative vorticity'), stab: stat('Static stability') };
      const preset = (t, v) => el('button', { type: 'button', on: { click: () => { Object.assign(P, v); for (const k in v) ctl[k].set(P[k]); store.set('stretch-column', P); colClock.kick(); } } }, t);
      const colControls = el('div', { class: 'controls' },
        slider('dp', 'Depth of the column', 50, 200, 5, v => v + ' hPa'), slider('lat', 'Latitude it has moved to', 20, 70, 1, v => v + '°'),
        slider('warm', 'Heating: top warmed relative to base', -6, 6, 0.5, v => signed(v, 1) + ' K'),
        el('div', { class: 'presets' }, preset('Stretch to double', { dp: 200 }), preset('Squash to half', { dp: 50 }), preset('Heating off', { warm: 0 }), preset('Reset column', BASE)),
        el('details', {}, el('summary', {}, 'More settings'), slider('ro0', 'Relative vorticity at the start', -0.5, 1, 0.1, v => signed(v, 1) + ' f')),
        el('fieldset', {}, el('legend', {}, 'Spin of the column'), colClock.node));
      const colView = el('div', { class: 'view' }, el('h2', {}, 'What changes when a column of air is stretched?'),
        el('p', {}, 'The column holds the same air throughout. It starts 100 hPa deep at 45°, with its top 10 K warmer in potential temperature than its base.'),
        el('dl', { class: 'stats' }, ...Object.values(cs).map(s => s.n)), el('div', { class: 'plot' }, cv),
        el('div', { class: 'key' }, sw('Potential temperature surfaces', '2px solid var(--mute)'), sw('Column at the start', '2px dashed var(--ink)'), sw('Column now, spinning relative to the ground', '3px solid var(--accent)')),
        el('div', { class: 'plot' }, cb));

      function drawColumn(t) {
        const r = M.column(P), C = colours(), { c, w, h } = setup(cv, 330), dA = t < seen ? 0 : t - seen; if (t < seen) angle = 0; seen = t; angle += r.zeta / 2 * dA;
        const mid = h / 2, s = 1.25, cx = w * 0.56, x1 = Math.max(76, w * 0.2), R0 = Math.min(72, w * 0.12), R = R0 * Math.sqrt(M.START.dp / P.dp), H = P.dp * s, H0 = M.START.dp * s;
        const ease = x => { const q = Math.max(0, Math.min(1, (x - x1 - R0) / (cx - x1 - R0 - Math.min(80, w * 0.1)))); return q * q * (3 - 2 * q); };
        // theta surfaces run from the starting column to the column now. Heating changes which value the column's ends have
        c.font = '13px "Helvetica Neue",Helvetica,Arial,sans-serif'; c.lineWidth = 2; c.strokeStyle = rgb(C.mute);
        for (const e of [-1, 1]) { c.beginPath(); for (let x = 0; x <= w; x += 4) c[x ? 'lineTo' : 'moveTo'](x, mid + e * (H0 + (H - H0) * ease(x)) / 2); if (P.warm) c.globalAlpha = 0.4; c.stroke(); c.globalAlpha = 1; }
        const cyl = (x, rad, height, dash, col, lw) => {
          const ry = rad * 0.28, top = mid - height / 2, bot = mid + height / 2; c.strokeStyle = rgb(col); c.lineWidth = lw; c.setLineDash(dash);
          c.beginPath(); c.ellipse(x, top, rad, ry, 0, 0, 7); c.stroke(); c.beginPath(); c.ellipse(x, bot, rad, ry, 0, 0, dash.length ? 7 : Math.PI); c.stroke();
          c.beginPath(); c.moveTo(x - rad, top); c.lineTo(x - rad, bot); c.moveTo(x + rad, top); c.lineTo(x + rad, bot); c.stroke(); c.setLineDash([]); return { ry, top, bot };
        };
        cyl(x1, R0, H0, [5, 4], C.ink, 1.5);
        c.fillStyle = rgb(C.accent, 0.14); c.fillRect(cx - R, mid - H / 2, 2 * R, H);
        const q = cyl(cx, R, H, [], C.accent, 3);
        for (let i = 0; i < 4; i++) {                    // spokes on the lid and stripes down the near side
          const a = -angle + i * Math.PI / 2, X = cx + R * Math.cos(a), dy = q.ry * Math.sin(a); c.strokeStyle = rgb(C.accent); c.lineWidth = i ? 1.2 : 3.5;
          c.beginPath(); c.moveTo(cx, q.top); c.lineTo(X, q.top + dy); c.stroke();
          if (dy > 0) { c.beginPath(); c.moveTo(X, q.top + dy); c.lineTo(X, q.bot + dy); c.stroke(); }
        }
        const lx = Math.min(w - 8, cx + R + 14), th = v => v.toFixed(v % 1 ? 2 : 0) + ' K';
        halo(c, 'Start', x1, mid, { bold: true }); halo(c, th(320 + M.START.dth / 2), x1, mid - H0 / 2 - 32); halo(c, th(320 - M.START.dth / 2), x1, mid + H0 / 2 + 32);
        halo(c, th(320 + r.dth / 2), lx, mid - H / 2 - 13, { align: 'left', bold: true }); halo(c, th(320 - r.dth / 2), lx, mid + H / 2 + 15, { align: 'left', bold: true });
        const z = r.zeta / r.f, spin = Math.abs(z) < 0.02 ? 'No spin relative to the ground' : z > 0 ? 'Cyclonic spin' : 'Anticyclonic spin';
        (w > 520 ? [spin] : spin.length > 20 ? ['No spin', 'over ground'] : spin.split(' ')).forEach((l, i, a) => halo(c, l, lx + 6, mid + (i - (a.length - 1) / 2) * 17, { align: 'left', col: z > 0.02 ? C.cyc : z < -0.02 ? C.anti : C.ink, bold: true }));
        bars([['Absolute vorticity', r.abs / r.abs0], ['Static stability', r.stab / r.stab0], ['Potential vorticity', r.pv / r.pv0]]);
        cs.pv.d.textContent = r.pv.toFixed(2) + ' PVU'; cs.abs.d.textContent = minus((r.abs * 1e4).toFixed(2)) + ' × 10⁻⁴ s⁻¹'; cs.rel.d.textContent = (Math.abs(z) < 0.005 ? '0' : signed(z, 2)) + ' f'; cs.stab.d.textContent = r.stab.toFixed(1) + ' K / 100 hPa';
      }
      function bars(rows) {                              // logarithmic, so that doubling and halving have equal lengths
        const { c, w } = setup(cb, 190), C = colours(), l = w < 480 ? 100 : 150, pw = w - l - 64, X = v => l + pw * (Math.log2(v) + 2) / 4;
        c.font = '600 14px "Helvetica Neue",Helvetica,Arial,sans-serif'; c.fillStyle = rgb(C.ink); c.textAlign = 'left'; c.textBaseline = 'top'; c.fillText('Compared with the start', 0, 0);
        c.font = '13px "Helvetica Neue",Helvetica,Arial,sans-serif'; c.textAlign = 'center';
        for (const [v, t] of [[0.25, '¼'], [0.5, '½'], [1, '1'], [2, '2'], [4, '4']]) { c.strokeStyle = rgb(v === 1 ? C.ink : C.line); c.lineWidth = v === 1 ? 1.5 : 1; c.beginPath(); c.moveTo(X(v), 28); c.lineTo(X(v), 158); c.stroke(); c.fillStyle = rgb(C.mute); c.fillText('× ' + t, X(v), 166); }
        rows.forEach(([name, v], i) => {
          const y = 36 + i * 42, u = Math.max(0.25, Math.min(4, v)), col = i === 2 ? C.accent : C.mute; c.fillStyle = rgb(col); c.fillRect(Math.min(X(1), X(u)), y, Math.max(3, Math.abs(X(u) - X(1))), 28);
          c.fillStyle = rgb(C.ink); c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = `${i === 2 ? 600 : 400} 14px "Helvetica Neue",Helvetica,Arial,sans-serif`;
          if (w < 480) { const p = name.split(' '); c.fillText(p[0], 0, y + 6); c.fillText(p[1], 0, y + 22); } else c.fillText(name, 0, y + 14);
          halo(c, '× ' + v.toFixed(2), Math.max(X(u), X(1)) + 8, y + 14, { align: 'left', bold: true });
        });
      }

      panel.append(el('div', { class: 'tool' }, colControls, colView),
        el('div', { class: 'notes' }, questions([
          ['Double the depth of the column. What happens to its spin, its stability and its PV?', 'The absolute vorticity doubles, because the column narrows and keeps its circulation. The same 10 K is now spread over twice the depth, so the stability halves. PV is the product of the two, and it does not change. The gain in spin is paid for with stability.'],
          ['Reset the column and move it to 25° without changing its depth. Why does it start to spin cyclonically?', 'Its PV and its depth are unchanged, so its absolute vorticity is unchanged too. The planetary part, f, is smaller near the equator, so the relative part has to grow. Air moved towards the pole gains anticyclonic spin instead.'],
          ['Reset again, then warm the top of the column relative to the base. Now stretch it. Does stretching change the PV this time?', 'No. The heating changed the PV, by changing the potential temperature difference across the column. Stretching still trades spin for stability at the new value. Heating that increases with height raises PV, and heating that decreases with height lowers it.']]),
        el('div', {}, el('h3', {}, 'What is being calculated'),
          el('p', {}, 'PV is P = g (f + ζ) Δθ / Δp for a column of depth Δp whose potential temperature differs by Δθ from base to top. Here ζ is relative vorticity on a potential temperature surface. One PV unit (PVU) is 10⁻⁶ m² s⁻¹ K kg⁻¹.'),
          el('p', {}, 'In the column, mass and circulation are conserved, so f + ζ grows in proportion to Δp. The column has no friction and stays upright, and heating is the same right across it. If the top is warmed by more than the base, PV rises in proportion to Δθ.'),
          el('p', {}, 'The ground is not included. The column is in the free atmosphere, so no surface condition is needed.'),
          el('p', {}, 'Based on section 1 of Hoskins, McIntyre and Robertson (1985), which sets out how PV conservation links spin and stability.'))));
      redraw = () => colClock.kick();
      new ResizeObserver(() => redraw()).observe(panel);
    }
  });
})();
