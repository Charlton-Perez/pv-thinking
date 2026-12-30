/* PV advection: a breaking wave carries PV and a marked patch of air, seen on a theta surface and on a pressure surface.
   The model and its equations are in js/solver-follow.js (section 2). */
(function () {
  'use strict';
  const M = PVFollow, F = M.F, FLOW = { patch: 'north', x0: 0, y0: 833, half: 1200 };
  const PATCH = { north: [0, 833], edge: [-700, 300], south: [0, -833] };
  const YW = 2500e3, DAYS = 8, NX = 200, NY = 160;     // the map runs from -YW to YW and is one wave long
  let redraw = () => {};
  PVSite.registerTab({
    id: 'pv-advection', title: 'PV advection', onShow: () => redraw(),
    mount(panel, { el, ui }) {
      const { colours, rgb, setup, heat, arrow, halo, chart, clock, stat, questions, DAY } = WaveKit;
      const minus = t => String(t).replace('-', '−'), sw = (t, k, c = '') => el('span', { class: c, style: '--k:' + k }, t);
      const canvasOf = label => el('canvas', { role: 'img', 'aria-label': label });

      const Q = { ...FLOW }, V = { wind: true }; let S = null;
      const flowClock = clock({ panel, daysPerSecond: 0.5, end: DAYS * DAY, draw: drawPatch });
      const again = () => { S = null; flowClock.restart(); };
      const m1 = canvasOf('Map of PV on the 320 K potential temperature surface with the marked air'), m2 = canvasOf('Map of PV on a pressure surface with the marked air'),
        sec = canvasOf('Section from south to north showing potential temperature surfaces and the marked air'), pvc = canvasOf('PV of the marked air, and PV on the pressure surface at the same place, against time');
      const fs = { pv: stat('PV of the marked air'), there: stat('PV on the pressure surface at the same place'), p: stat('Pressure of the marked air'), th: stat('Its potential temperature') };
      const cap2 = el('h3', {}, '');
      const pick = ui.select({ label: 'Air to follow', value: Q.patch, options: [['north', 'Stratospheric air from the north'], ['edge', 'Air near the tropopause'], ['south', 'Tropospheric air from the south'], ['own', 'A place I clicked on the map']], onInput: v => { Q.patch = v; if (PATCH[v]) [Q.x0, Q.y0] = PATCH[v]; again(); } });
      m1.style.cursor = 'crosshair';
      m1.addEventListener('click', e => {
        const b = m1.getBoundingClientRect(), u = (e.clientX - b.left - 1) / (b.width - 2), v = (e.clientY - b.top - 1) / (b.height - 2);
        Q.x0 = Math.round((u - 0.5) * F.L / 1e3); Q.y0 = Math.round(Math.max(-0.92, Math.min(0.92, 1 - 2 * v)) * YW / 1e3); Q.patch = 'own'; pick.set('own'); again();
      });
      const k2 = el('div', { class: 'key' }, sw('PV, from low to high', 'linear-gradient(90deg,var(--mid),var(--cyc))', 'sw'), sw('2 PVU, the tropopause', '3px solid var(--ink)'), sw('Marked air on the surface shown', 'radial-gradient(circle at 11px 6px,var(--ink) 4.4px,transparent 5px)', 'sw'), sw('Marked air above or below it', 'radial-gradient(circle at 11px 6px,var(--bg) 3px,var(--ink) 3.6px 4.6px,transparent 5.2px)', 'sw'));
      const patchControls = el('div', { class: 'controls' }, flowClock.node, pick.node,
        ui.slider({ label: 'North–south reach of the wave', min: 600, max: 1600, step: 100, value: Q.half, format: v => v.toLocaleString('en-GB') + ' km', onInput: v => { Q.half = v; again(); } }).node,
        el('fieldset', {}, el('legend', {}, 'Show'), ui.toggle({ label: 'Wind', value: V.wind, onInput: v => { V.wind = v; flowClock.kick(); } }).node),
        el('p', { style: 'margin:0;font-size:15px;color:var(--mute)' }, 'You can also click on the 320 K map to mark a different patch of air.'));
      const patchView = el('div', { class: 'view' }, el('h2', {}, 'On which surface does PV label the air?'),
        el('p', {}, 'A wave draws air north and south. There is no heating or friction. The same marked air is shown on a potential temperature surface and on the pressure surface where it starts.'),
        el('dl', { class: 'stats' }, ...Object.values(fs).map(s => s.n)),
        el('div', { class: 'pair' }, el('div', {}, el('h3', {}, 'On the 320 K surface'), m1), el('div', {}, cap2, m2)), k2, el('div', { class: 'pair' }, sec, el('div', {}, pvc, el('div', { class: 'key' }, sw('Marked air', '2px solid var(--accent)'), sw('Same place on the pressure surface', '2px dashed var(--ink)')))));

      function start() {
        const A = M.amp(Q.half * 1e3), n = NX * NY, X = new Float64Array(n), Y = new Float64Array(n), px = [Q.x0 * 1e3], py = [Q.y0 * 1e3];
        for (let j = 0, q = 0; j < NY; j++) for (let i = 0; i < NX; i++, q++) { X[q] = ((i + 0.5) / NX - 0.5) * F.L; Y[q] = (1 - 2 * (j + 0.5) / NY) * YW; }
        for (let r = 1; r <= 4; r++) for (let a = 0; a < 6 * r; a++) { const u = a / (6 * r) * 2 * Math.PI; px.push(px[0] + r * 45e3 * Math.cos(u)); py.push(py[0] + r * 45e3 * Math.sin(u)); }
        const p0 = Math.round(M.pressure(py[0])), own = M.pv0(py[0]), hist = [], hx = [px[0]], hy = [py[0]];
        for (let i = 0; i <= DAYS * 24; i++) { hist.push([i / 24, own, M.pv0(py[0], M.theta(hy[0], p0))]); M.advance(hx, hy, 3600, A); }
        return { A, X, Y, px0: px, py0: py, px: px.slice(), py: py.slice(), p0, own, hist, t: 0 };
      }
      // Trace every map point back to its latitude at the start. The wind is steady, so this only has to continue from the last frame
      function moveTo(t) {
        if (!S || t < S.t) S = start();
        if (t > S.t) { M.advance(S.X, S.Y, S.t - t, S.A); M.advance(S.px, S.py, t - S.t, S.A); S.t = t; }
      }
      const wrap = x => ((x / F.L + 0.5) % 1 + 1) % 1;
      function map(canvas, thetaAt, onSurface, t) {
        const { c, w, h } = setup(canvas, Math.max(220, Math.min(400, canvas.clientWidth * 0.8))), C = colours(), Yp = y => h * (0.5 - y / (2 * YW));
        const g = new Float64Array(NX * NY), d = new Float64Array(NX * NY);   // PV, and distance north of the tropopause at the start
        for (let j = 0, q = 0; j < NY; j++) { const th = thetaAt((1 - 2 * (j + 0.5) / NY) * YW), trop = M.tropopause(th); for (let i = 0; i < NX; i++, q++) { g[q] = M.pv0(S.Y[q], th); d[q] = S.Y[q] - trop; } }
        c.save(); c.beginPath(); c.rect(1, 1, w - 2, h - 2); c.clip();
        heat(c, 1, 1, w - 2, h - 2, NX, NY, (u, v) => Math.min(1, (g[Math.floor(v * NY) * NX + Math.floor(u * NX)] - 0.5) / 6), C.cyc, C.anti, 0.75);
        contour(c, d, 0, (i, j) => [1 + (w - 2) * (i + 0.5) / NX, 1 + (h - 2) * (j + 0.5) / NY], C);
        if (V.wind) {
          c.strokeStyle = rgb(C.ink, 0.45); c.lineWidth = 1.2; const sc = 0.42;
          for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) { const x = ((i + 0.5) / 9 - 0.5) * F.L, y = ((j + 0.5) / 7 - 0.5) * 2 * YW, [u, v] = M.wind(x, y, S.A), a = Math.hypot(u, v) * sc; if (a > 3) { const X = w * wrap(x), Y = Yp(y); arrow(c, X - u * sc / 2, Y + v * sc / 2, X + u * sc / 2, Y - v * sc / 2, 4); } }
        }
        S.px.forEach((x, i) => { const on = onSurface(S.py[i]); c.beginPath(); c.arc(w * wrap(x), Yp(S.py[i]), on ? 3 : 2.6, 0, 7); c.lineWidth = on ? 1 : 1.3; c.fillStyle = rgb(on ? C.ink : C.plot); c.fill(); c.strokeStyle = rgb(on ? C.plot : C.ink); c.stroke(); });
        halo(c, 'North', 10, 16, { align: 'left', bold: true }); halo(c, 'South', 10, h - 14, { align: 'left', bold: true }); halo(c, `Day ${(t / DAY).toFixed(1)}`, w - 10, 16, { align: 'right', bold: true });
        const bar = w * 1000e3 / F.L; c.strokeStyle = rgb(C.ink); c.lineWidth = 2; c.beginPath(); c.moveTo(w - bar - 10, h - 10); c.lineTo(w - 10, h - 10); c.stroke(); halo(c, '1,000 km', w - 10 - bar / 2, h - 22);
        c.restore(); c.strokeStyle = rgb(C.ink); c.lineWidth = 1; c.strokeRect(0.5, 0.5, w - 1, h - 1);
      }
      function contour(c, g, lev, at, C) {               // marching squares, leaving out specks where a filament is too thin for the grid
        const W = NX - 1, on = new Uint8Array(W * (NY - 1)), corner = q => { const a = q + (q / W | 0); return [a, a + 1, a + NX + 1, a + NX]; };
        for (let q = 0; q < on.length; q++) { const n = corner(q).reduce((t, a) => t + (g[a] > lev), 0); on[q] = n > 0 && n < 4 ? 1 : 0; }
        c.strokeStyle = rgb(C.ink); c.lineWidth = 2.4; c.lineCap = 'round'; c.beginPath();
        for (let q0 = 0; q0 < on.length; q0++) {
          if (!on[q0]) continue;
          const group = [q0]; on[q0] = 0;                // cells joined to this one along the contour
          for (let r = 0; r < group.length; r++) { const q = group[r], i = q % W; for (const n of [i ? q - 1 : -1, i < W - 1 ? q + 1 : -1, q - W, q + W]) if (on[n]) { on[n] = 0; group.push(n); } }
          if (group.length < 25) continue;
          for (const q of group) {
            const i = q % W, j = q / W | 0, v = corner(q).map(a => g[a] - lev), P4 = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], hit = [];
            for (let e = 0; e < 4; e++) { const f = (e + 1) % 4; if (v[e] > 0 !== v[f] > 0) { const s = v[e] / (v[e] - v[f]); hit.push(at(P4[e][0] + s * (P4[f][0] - P4[e][0]), P4[e][1] + s * (P4[f][1] - P4[e][1]))); } }
            for (let e = 0; e + 1 < hit.length; e += 2) { c.moveTo(...hit[e]); c.lineTo(...hit[e + 1]); }
          }
        }
        c.stroke(); c.lineCap = 'butt';
      }
      function section() {
        const { c, w, h } = setup(sec, 230), C = colours(), m = { l: 44, r: 44, t: 30, b: 42 }, pw = w - m.l - m.r, ph = h - m.t - m.b, X = y => m.l + pw * (y / YW + 1) / 2, Yq = p => m.t + ph * (p - 150) / 400;
        c.font = '600 14px "Helvetica Neue",Helvetica,Arial,sans-serif'; c.fillStyle = rgb(C.ink); c.textAlign = 'left'; c.textBaseline = 'top'; c.fillText('Section from south to north', 0, 0);
        c.font = '13px "Helvetica Neue",Helvetica,Arial,sans-serif'; c.fillStyle = rgb(C.mute); c.textAlign = 'center'; const nar = w < 420;
        for (const y of nar ? [-2000, 0, 2000] : [-2000, -1000, 0, 1000, 2000]) c.fillText(minus(y.toLocaleString('en-GB')), X(y * 1e3), h - m.b + 6);
        c.fillText('Distance north (km)', m.l + pw / 2, h - m.b + 23); c.textAlign = 'right'; c.textBaseline = 'middle'; for (const p of [200, 300, 400, 500]) c.fillText(p, m.l - 6, Yq(p)); c.textBaseline = 'top'; c.fillText('hPa', m.l - 6, m.t - 6);
        c.save(); c.beginPath(); c.rect(m.l, m.t, pw, ph); c.clip();
        for (let th = 290; th <= 360; th += 10) { c.strokeStyle = rgb(th === 320 ? C.accent : C.mute); c.lineWidth = th === 320 ? 3 : 1; c.beginPath(); c.moveTo(X(-YW), Yq(M.pressure(-YW, th))); c.lineTo(X(YW), Yq(M.pressure(YW, th))); c.stroke(); }
        c.strokeStyle = rgb(C.ink); c.lineWidth = 1.6; c.setLineDash([6, 4]); c.beginPath(); c.moveTo(m.l, Yq(S.p0)); c.lineTo(m.l + pw, Yq(S.p0)); c.stroke(); c.setLineDash([]);
        for (const y of S.py) { const p = M.pressure(y); c.beginPath(); c.arc(X(y), Yq(p), 4, 0, 7); c.fillStyle = rgb(C.ink); c.fill(); }
        c.restore(); c.strokeStyle = rgb(C.line); c.lineWidth = 1; c.strokeRect(m.l, m.t, pw, ph);
        halo(c, '320 K', m.l + pw + 4, Yq(M.pressure(YW)), { align: 'left', bold: true, col: C.accent }); halo(c, S.p0 + ' hPa', m.l + 6, Yq(S.p0) - 11, { align: 'left' });
      }
      function drawPatch(t) {
        moveTo(t); const y = S.py[0], p = M.pressure(y), there = M.pv0(S.py0[0], M.theta(y, S.p0)), C = colours();
        cap2.textContent = `On the ${S.p0} hPa surface`;
        map(m1, () => F.TH, () => true, t); map(m2, y => M.theta(y, S.p0), y1 => Math.abs(M.pressure(y1) - S.p0) <= 15, t); section();
        const top = Math.max(2, Math.ceil(Math.max(...S.hist.map(q => Math.max(q[1], q[2]))) + 0.5));
        chart(pvc, { title: 'PV against time (PVU)', x: [0, DAYS], y: [0, top], xt: [0, 2, 4, 6, 8], yt: [0, top / 2, top], xl: 'Days', marks: [[t / DAY, S.own], [t / DAY, there]],
          series: [{ pts: S.hist.map(q => [q[0], q[2]]), dash: [6, 4] }, { pts: S.hist.map(q => [q[0], q[1]]), col: C.accent }] });
        fs.pv.d.textContent = S.own.toFixed(1) + ' PVU'; fs.there.d.textContent = there.toFixed(1) + ' PVU'; fs.p.d.textContent = Math.round(p) + ' hPa'; fs.th.d.textContent = F.TH + ' K';
      }

      panel.append(el('div', { class: 'tool' }, patchControls, patchView),
        el('div', { class: 'notes' }, questions([
          ['Follow the stratospheric air for three days. On which map does the PV under the marked air stay the same, and why?', 'On the 320 K map. Without heating, air keeps its potential temperature, so it stays on that surface and carries its PV with it. As it moves south it sinks along the sloping surface and leaves the pressure surface where it started. The pressure map then shows the PV of different air, above the marked air.'],
          ['Let the wave run to day 8 and watch the 2 PVU contour. What would happen to the thin filaments in the real atmosphere?', 'The contour winds up into ever thinner filaments. In the atmosphere, small-scale turbulence mixes them and PV is no longer conserved for that air. Radiation also changes the PV over a week or so. PV works best as a label for a few days.']]),
        el('div', {}, el('h3', {}, 'What is being calculated'),
          el('p', {}, 'PV is conserved following the air when there is no heating or friction. One PV unit (PVU) is 10⁻⁶ m² s⁻¹ K kg⁻¹.'),
          el('p', {}, 'In the wave, the wind is a steady shear plus a wave, seen by an observer moving with the wave. This is the flow found where a Rossby wave breaks. The PV is carried by this wind, and the parcels follow it exactly.'),
          el('p', {}, 'The wind in the wave is prescribed. It is not worked out from the PV and it is the same at every height. The potential temperature surfaces stay fixed, with a constant slope and spacing. The starting PV pattern is an idealised tropopause, not an observed one.'),
          el('p', {}, 'The ground is not included. The wave is in the free atmosphere, so no surface condition is needed.'),
          el('p', {}, 'Based on section 6(d) of Hoskins, McIntyre and Robertson (1985), which describes the wrapping up of PV contours in breaking waves.'))));
      redraw = () => flowClock.kick();
      new ResizeObserver(() => redraw()).observe(panel);
    }
  });
})();
