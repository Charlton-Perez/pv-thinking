/* Heating profile tab: heat a circular vortex, watch PV change, and see the balanced flow that comes with it. */
(function () {
  'use strict';
  const { colours, rgb, setup, heat, halo, chart, stat, signed, questions } = WaveKit;
  const LEVELS = [1.5, 3, 4.5, 6, 7.5, 9], END = 36, RMAX = 1500e3, ZMAX = 13000, QLIM = [-8, 16];
  const PRESETS = [
    { label: 'Deep cloud', q: [4, 8, 10, 8, 4, 1], start: 'calm' }, { label: 'Low heating', q: [8, 10, 6, 3, 1, 0], start: 'calm' },
    { label: 'High heating', q: [1, 3, 6, 9, 10, 5], start: 'calm' }, { label: 'Cooling below cloud', q: [-4, -2, 4, 8, 6, 2], start: 'calm' },
    { label: 'Clouds in a cutoff cyclone', q: [5, 9, 10, 7, 3, 0], start: 'cutoff' }];
  const BASE = { q: PRESETS[0].q, start: 'calm', R: 500, z0: 2, gT: 3 };
  let redraw = () => {};

  // Line segments of the contour F = lev, for F(a, b) on an (na+1) x (nb+1) grid stored by rows of a
  function contour(F, na, nb, lev, draw) {
    for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) {
      const v = [F[j * (na + 1) + i], F[j * (na + 1) + i + 1], F[(j + 1) * (na + 1) + i + 1], F[(j + 1) * (na + 1) + i]].map(x => x - lev), p = [], c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      for (let e = 0; e < 4; e++) { const f = (e + 1) % 4, a = v[e], b = v[f]; if (a < 0 !== b < 0) { const t = a / (a - b); p.push([c[e][0] + t * (c[f][0] - c[e][0]), c[e][1] + t * (c[f][1] - c[e][1])]); } }
      for (let k = 0; k + 1 < p.length; k += 2) draw(p[k], p[k + 1]);
    }
  }
  // Put one saved state on a regular radius-height grid
  const NX = 60, NZ = 52;
  function regrid(S) {
    if (S.grid) return S.grid;
    const W = NX + 1, g = { v: new Float64Array(W * (NZ + 1)), anom: new Float64Array(W * (NZ + 1)), pv: new Float64Array(W * (NZ + 1)), theta: new Float64Array(W * (NZ + 1)) };
    for (let j = 0; j <= NZ; j++) {
      const z = ZMAX * j / NZ, a = Math.max(0, Math.min(S.nz - 1.001, z / S.dz - 0.5)), k = a | 0, u = a - k, w = z / S.dz - 0.5 < 0 ? z / S.dz - 0.5 : u, e = Math.min(S.nz - 1, z / S.dz | 0), y = z / S.dz - e;
      const at = (A, t) => A[k] + t * (A[k + 1] - A[k]), rf = S.r.map(A => at(A, w)), vf = S.v.map(A => at(A, w)), rc = [], an = [], pv = [], th = [];
      for (let i = 0; i < S.nr; i++) { rc.push(Math.sqrt((rf[i] ** 2 + rf[i + 1] ** 2) / 2)); an.push(at(S.anom[i], u)); pv.push(at(S.pv[i], u)); th.push(S.theta[i][e] + y * (S.theta[i][e + 1] - S.theta[i][e])); }
      let p = 0, q = 0;
      for (let i = 0; i <= NX; i++) {
        const r = RMAX * i / NX, o = j * W + i; while (p < S.nr - 1 && rf[p + 1] < r) p++; while (q < S.nr - 2 && rc[q + 1] < r) q++;
        g.v[o] = vf[p] + (r - rf[p]) / (rf[p + 1] - rf[p]) * (vf[p + 1] - vf[p]);
        const t = Math.max(0, (r - rc[q]) / (rc[q + 1] - rc[q])); g.anom[o] = Math.log2(an[q] + t * (an[q + 1] - an[q])); g.pv[o] = Math.log2(pv[q] + t * (pv[q + 1] - pv[q])); g.theta[o] = th[q] + t * (th[q + 1] - th[q]);
      }
    }
    return (S.grid = g);
  }

  // What has changed at each point since the heating began: PV as a ratio, wind as a difference
  function change(S, S0) {
    if (S.diff) return S.diff;
    const a = regrid(S), b = regrid(S0), sub = k => a[k].map((x, i) => x - b[k][i]);
    return (S.diff = { v: sub('v'), anom: sub('pv'), theta: a.theta });
  }

  PVSite.registerTab({
    id: 'heating', title: 'Heating profile', onShow: () => redraw(),
    mount(panel, { el, ui, store }) {
      const s0 = store.get('heating') || {}, P = {}, V = { fill: 'anom', wind: true, theta: true, heat: true, diff: false };
      for (const k in BASE) P[k] = typeof s0[k] === typeof BASE[k] ? s0[k] : BASE[k];
      if (!Array.isArray(P.q) || P.q.length !== 6 || !P.q.every(isFinite)) P.q = BASE.q; P.q = [...P.q];
      const ctl = {}; let states = [], sim = null, heating = null, next = null, stale = false, q = null, hour = 0, on = false, last = 0, raf = 0, hover = null;
      const bellOf = R => r => r < R ? 0.5 * (1 + Math.cos(Math.PI * r / R)) : 0;

      // A new run, with its own copy of the settings
      function begin() {
        const b = bellOf(P.R * 1e3), qq = q, s = PVHeating.create({ dthT: P.gT, ratio: 18 / P.gT, ampT: P.start === 'cutoff' ? -24 : 0 });
        stale = false; return { sim: s, heating: (r, z) => b(r) * qq(z), states: [s.state()] };
      }
      const advance = R => { if (!R.sim.step(3600, R.heating)) R.sim = null; else R.states.push(R.sim.state()); };
      const adopt = R => { ({ sim, heating, states } = R); };
      // Settings changed: heat again from the start, out of sight. The old picture stays until the new run reaches the hour on show.
      // While a slider moves, each run is finished before the next begins, so the picture keeps up instead of starting over.
      function rebuild(soon) {
        q = PVHeating.profile([0, ...LEVELS, 10].map(z => z * 1e3), [0, ...P.q, 0]); store.set('heating', P); drawProfile(); rainStat();
        if (soon || !states.length) { next = null; adopt(begin()); } else stale = true; kick();
        presetButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(PRESETS[i].start === P.start && PRESETS[i].q.every((x, j) => x === P.q[j]))));
      }
      const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
      function frame(now) {
        raf = 0; if (panel.hidden || !states.length) { last = 0; return; }
        const t0 = performance.now();
        if (stale && !next) next = begin();
        while (next && performance.now() - t0 < 14) {
          if (next.sim && next.states.length <= Math.round(hour)) advance(next); else { adopt(next); next = stale ? begin() : null; break; }
        }
        if (!next && sim && states.length <= END) { const run = { sim, heating, states }; while (run.sim && states.length <= END && performance.now() - t0 < 14) advance(run); sim = run.sim; }
        if (on) { hour += last ? Math.min(0.1, (now - last) / 1000) * 5 : 0; last = now; const lim = sim ? END : states.length - 1; if (hour >= lim) { hour = lim; on = false; label(); } ctl.hour.set(Math.round(hour)); }
        draw(); if (on || next || (sim && states.length <= END)) kick();
      }

      // Controls
      const play = el('button', { type: 'button', on: { click: () => { if (hour >= END) hour = 0; on = !on; last = 0; label(); kick(); } } });
      const label = () => { play.textContent = on ? 'Pause' : 'Heat the air'; };
      const reset = el('button', { type: 'button', on: { click: () => { on = false; hour = 0; ctl.hour.set(0); label(); kick(); } } }, 'Back to start'); label();
      const slider = (k, text, min, max, step, format, build = true) => (ctl[k] = ui.slider({ label: text, min, max, step, value: P[k], format, onInput: v => { P[k] = v; if (build) rebuild(); else { store.set('heating', P); kick(); } } })).node;
      const show = (k, text) => ui.toggle({ label: text, value: V[k], onInput: v => { V[k] = v; kick(); } }).node;
      ctl.hour = ui.slider({ label: 'Hours of heating', min: 0, max: END, step: 1, value: 0, format: v => v + ' h', onInput: v => { hour = v; on = false; label(); kick(); } });
      const presetButtons = PRESETS.map(p => el('button', { type: 'button', on: { click: () => { P.q = [...p.q]; P.start = p.start; ctl.start.set(P.start); levels.forEach((c, i) => c.set(P.q[i])); hour = 0; on = false; ctl.hour.set(0); label(); rebuild(true); } } }, p.label));
      const levels = LEVELS.map((z, i) => ui.slider({ label: z + ' km', min: QLIM[0], max: QLIM[1], step: 0.5, value: P.q[i], format: v => signed(v, 1) + ' K/day', onInput: v => { P.q[i] = v; rebuild(); } }));
      const editor = el('canvas', { role: 'img', style: 'display:block;width:100%;touch-action:pan-y;cursor:ew-resize' });
      const controls = el('div', { class: 'controls' }, el('div', { class: 'play' }, play, reset), ctl.hour.node, el('div', { class: 'presets' }, ...presetButtons),
        el('div', {}, editor), el('details', {}, el('summary', {}, 'Set each level with a slider'), ...levels.map(l => l.node)),
        slider('R', 'Radius of the heated area', 300, 1000, 50, v => v + ' km'), slider('z0', 'Follow air that starts at', 0.5, 9, 0.5, v => v.toFixed(1) + ' km', false),
        el('fieldset', {}, el('legend', {}, 'Show'), ui.select({ label: 'Colour', value: V.fill, options: [['anom', 'PV anomaly'], ['v', 'Wind'], ['none', 'None']], onInput: v => { V.fill = v; kick(); } }).node,
          show('heat', 'Heating'), show('diff', 'Only what the heating has changed'), show('wind', 'Wind contours'), show('theta', 'Potential temperature contours')),
        el('details', {}, el('summary', {}, 'More settings'), (ctl.start = ui.select({ label: 'Start from', value: P.start, options: [['calm', 'Air at rest'], ['cutoff', 'A cutoff cyclone (lowered tropopause)']], onInput: v => { P.start = v; rebuild(true); } })).node,
          slider('gT', 'Tropospheric stability, dθ/dz', 2, 6, 0.5, v => v.toFixed(1) + ' K/km')));

      // View
      const st = { dp: stat('Surface pressure at centre'), vs: stat('Strongest surface wind'), pv: stat('Highest PV anomaly at centre'), rain: stat('Rain that would release this heat') };
      const canvas = el('canvas', { role: 'img' }), tip = el('div', { class: 'tip', hidden: true }), c1 = el('canvas', { role: 'img', 'aria-label': 'PV at the centre against height, now and at the start' }), c2 = el('canvas', { role: 'img', 'aria-label': 'PV of the followed air against time' }), c3 = el('canvas', { role: 'img', 'aria-label': 'Surface pressure at the centre against time' });
      const note = el('p', { class: 'warn', hidden: true, role: 'status' }), sw = (t, k, c = '') => el('span', { class: c, style: '--k:' + k }, t), key = el('div', { class: 'key' });
      const view = el('div', { class: 'view' }, el('h2', {}, 'What does heating do to PV?'),
        el('p', {}, 'Air keeps its PV only while nothing heats it or rubs against it. Here a cloud heats the air. Look at the heating profile, predict where PV will rise and where it will fall, then press “Heat the air”. You can drag the points on the profile to draw your own.'),
        el('dl', { class: 'stats' }, ...Object.values(st).map(s => s.n)), note, el('div', { class: 'plot' }, canvas, tip), key, el('div', { class: 'trio' }, c1, c2, c3));
      panel.append(el('div', { class: 'tool' }, controls, view), el('div', { class: 'notes' }, questions([
        ['Where does PV rise, and where does it fall? Compare with the height of the strongest heating.', 'PV rises where heating increases with height, which is below the maximum, and falls where heating decreases with height, above it. Heating pushes potential temperature surfaces together below the maximum and pulls them apart above it. The boundary between the two drifts upwards with time, because the air itself is rising.'],
        ['Has the heating created any PV overall?', 'No. Multiply PV by mass, add it up over the whole region, and the total has not changed. Heating inside a region only moves PV about. The total can change only through heating or friction at the edges, such as at the ground (Hoskins, McIntyre and Robertson 1985, Eq. 70b; Haynes and McIntyre 1987).'],
        ['Compare “Low heating” with “High heating” after 24 hours. Which gives the deeper surface low, and why?', 'Low heating, by more than a factor of two, though the rain is similar. Its positive PV anomaly is stronger and sits close to the ground, so more of its circulation reaches the surface. With high heating the positive anomaly is weaker and further up.'],
        ['Choose “Low heating” and follow air that starts at 2 km. What happens to its PV?', 'It rises at first and then falls. The air gains PV while it is below the heating maximum and loses it again once it has risen past. A strong PV anomaly in a cloud therefore marks where air is now, and does not mean that air keeps high PV after it leaves.'],
        ['Now cool the air beneath the cloud, as evaporating rain does. Where is the PV anomaly, and what happens at the ground?', 'The positive anomaly moves up to the middle troposphere, between the cooling and the heating. PV falls near the ground, and the surface wind there turns weakly anticyclonic. This pattern is typical of the rain behind a line of thunderstorms.'],
        ['Choose “Clouds in a cutoff cyclone”. Does the heating destroy the cyclone?', 'It weakens the upper part: the lowered tropopause rises and the PV anomaly there shrinks. But the PV reappears lower down, so the surface low deepens. Hoskins, McIntyre and Robertson (1985, section 7) make this point and conclude that friction at the ground is needed to finish the cyclone off.']]),
        el('div', {}, el('h3', {}, 'What is being calculated'),
          el('p', {}, 'The heating rate is the rate of change of potential temperature. It is strongest at the centre, falls smoothly to zero at the chosen radius, and stays fixed in space while air moves through it. Every hour the tool updates the PV using Eq. 74b of Hoskins, McIntyre and Robertson (1985), then finds the circular vortex in gradient-wind and hydrostatic balance that has that PV.'),
          el('p', {}, 'The colours compare the PV with its undisturbed value at the same potential temperature. “2×” means twice that value.'),
          el('p', {}, 'The wind contours show the balanced wind blowing around the centre, so it is zero on the axis and strongest near the edge of each PV anomaly. High PV goes with cyclonic wind and low PV with anticyclonic wind. In the cutoff cyclone most of the wind was there before the heating: tick “Only what the heating has changed” to see the PV and wind at each point compared with the start.'),
          el('p', {}, 'At the ground, potential temperature is held fixed: the heating is zero there and there is no surface friction. The atmosphere is undisturbed 5,000 km out, and pressure is relative to that edge. Air density is taken as constant in the PV calculation.'),
          el('p', {}, 'The heating is something you choose. In a real storm the circulation would also change the cloud, and so the heating. If PV falls almost to zero anywhere, the air there is close to overturning. The tool then mixes it, as convection would, so that a balanced state still exists.'))));

      function drawProfile() {
        if (!editor.clientWidth) return;
        const { c, w, h } = setup(editor, 236), C = colours(), m = { l: 34, r: 8, t: 26, b: 38 }, pw = w - m.l - m.r, ph = h - m.t - m.b, X = v => m.l + pw * (v - QLIM[0]) / (QLIM[1] - QLIM[0]), Y = z => m.t + ph * (1 - z / 10);
        editor.map = { X, Y, inv: x => QLIM[0] + (x - m.l) / pw * (QLIM[1] - QLIM[0]) };
        const text = (t, x, y, a, b, col = C.mute, font = '13px') => { c.font = `${font} "Helvetica Neue",Helvetica,Arial,sans-serif`; c.fillStyle = rgb(col); c.textAlign = a; c.textBaseline = b; c.fillText(t, x, y); };
        text('Heating at the centre: drag the points', 0, 0, 'left', 'top', C.ink, '600 14px');
        c.lineWidth = 1; for (let z = 0; z <= 10; z += 2) { c.strokeStyle = rgb(C.line); c.beginPath(); c.moveTo(m.l, Y(z)); c.lineTo(m.l + pw, Y(z)); c.stroke(); text(z, m.l - 7, Y(z), 'right', 'middle'); }
        for (const v of [-5, 0, 5, 10, 15]) text(String(v).replace('-', '−'), X(v), m.t + ph + 5, 'center', 'top'); text('K/day (height in km)', m.l + pw / 2, m.t + ph + 21, 'center', 'top');
        c.strokeStyle = rgb(C.mute); c.beginPath(); c.moveTo(X(0), m.t); c.lineTo(X(0), m.t + ph); c.stroke();
        c.beginPath(); c.moveTo(X(0), Y(0)); for (let z = 0; z <= 10; z += 0.1) c.lineTo(X(q(z * 1e3)), Y(z)); c.lineTo(X(0), Y(10)); c.fillStyle = rgb(C.accent, 0.14); c.fill(); c.strokeStyle = rgb(C.accent); c.lineWidth = 2; c.stroke();
        LEVELS.forEach((z, i) => { c.beginPath(); c.arc(X(P.q[i]), Y(z), 6.5, 0, 7); c.fillStyle = rgb(C.accent); c.fill(); c.lineWidth = 2; c.strokeStyle = rgb(C.plot); c.stroke(); });
        editor.setAttribute('aria-label', 'Heating profile: ' + LEVELS.map((z, i) => `${P.q[i]} K per day at ${z} km`).join(', ') + '. Sliders below set the same values.');
      }
      let grab = -1;
      const drag = e => { const b = editor.getBoundingClientRect(), v = Math.max(QLIM[0], Math.min(QLIM[1], Math.round(editor.map.inv(e.clientX - b.left) * 2) / 2)); if (P.q[grab] !== v) { P.q[grab] = v; levels[grab].set(v); rebuild(); } };
      editor.addEventListener('pointerdown', e => { const b = editor.getBoundingClientRect(), y = e.clientY - b.top; let best = 24; grab = -1; LEVELS.forEach((z, i) => { const d = Math.abs(editor.map.Y(z) - y); if (d < best) { best = d; grab = i; } }); if (grab >= 0) { editor.setPointerCapture(e.pointerId); drag(e); } });
      editor.addEventListener('pointermove', e => { if (grab >= 0) drag(e); });
      for (const n of ['pointerup', 'pointercancel']) editor.addEventListener(n, () => { grab = -1; });
      const rainStat = () => { const r = PVHeating.rain(q); st.rain.d.textContent = r > 0.5 ? r.toFixed(0) + ' mm/day' : 'None'; };

      function draw() {
        const n = Math.min(Math.round(hour), states.length - 1), S = states[n], S0 = states[0], g = V.diff ? change(S, S0) : regrid(S), C = colours(), W = NX + 1;
        st.dp.d.textContent = signed(S.dps, 1) + ' hPa'; st.vs.d.textContent = Math.abs(S.vs).toFixed(1) + ' m/s';
        let hi = 0, at = 0; const top = Math.floor(10000 / S.dz); for (let k = 0; k < top; k++) if (S.anom[0][k] > hi) { hi = S.anom[0][k]; at = (k + 0.5) * S.dz; }
        st.pv.d.textContent = hi < 1.02 ? 'None' : `${hi.toFixed(1)}× at ${(at / 1e3).toFixed(1)} km`;
        const lagging = hour > states.length - 1;
        note.hidden = !(S.mixed || lagging || !sim && states.length <= END);
        note.textContent = lagging && sim ? 'Calculating…' : S.mixed ? 'In places PV has fallen almost to zero, so the air there is close to overturning. The tool is now mixing it, as convection would.' : `No balanced state was found after ${states.length - 1} hours. Try weaker heating.`;

        const { c, w, h } = setup(canvas, Math.max(330, Math.min(500, canvas.clientWidth * 0.56))), bell = bellOf(P.R * 1e3), m = { l: 44, r: 10, t: 10, b: 72 }, pw = w - m.l - m.r, ph = h - m.t - m.b, X = r => m.l + pw * (0.5 + r / RMAX / 2), Y = z => m.t + ph * (1 - z / ZMAX);
        const bil = (F, r, z) => { const a = Math.min(NX - 1e-6, Math.abs(r) / RMAX * NX), b = Math.max(0, Math.min(NZ - 1e-6, z / ZMAX * NZ)), i = a | 0, j = b | 0, u = a - i, t = b - j, o = j * W + i; return (F[o] * (1 - u) + F[o + 1] * u) * (1 - t) + (F[o + W] * (1 - u) + F[o + W + 1] * u) * t; };
        c.fillStyle = rgb(C.plot); c.fillRect(m.l, m.t, pw, ph);
        const F = V.fill === 'v' ? (r, z) => bil(g.v, r, z) / 20 : (r, z) => bil(g.anom, r, z) / 2;
        if (V.fill !== 'none') heat(c, m.l, m.t, pw, ph, 180, 104, (u, v) => F(RMAX * (2 * u - 1), ZMAX * (1 - v)), C.cyc, C.anti, 0.85);
        c.save(); c.beginPath(); c.rect(m.l, m.t, pw, ph); c.clip(); const labels = [];
        const lines = (A, lev, col, lw, dash = []) => { let best = null; c.strokeStyle = rgb(col); c.lineWidth = lw; c.setLineDash(dash); c.beginPath(); contour(A, NX, NZ, lev, (a, b) => { for (const s of [-1, 1]) { c.moveTo(X(s * a[0] / NX * RMAX), Y(a[1] / NZ * ZMAX)); c.lineTo(X(s * b[0] / NX * RMAX), Y(b[1] / NZ * ZMAX)); } if (!best || a[0] > best[0]) best = a; }); c.stroke(); c.setLineDash([]); return best; };
        if (V.theta) for (let t = 285; t < 400; t += 5) { const b = lines(g.theta, t, C.mute, 0.9); if (b && t % 10 === 0) labels.push([t + ' K', X(-RMAX * 0.9), Y(b[1] / NZ * ZMAX)]); }
        if (V.wind) { const big = g.v.reduce((a, x) => Math.max(a, Math.abs(x)), 0), d = big > 16 ? 4 : big > 5 ? 2 : 1; for (let v = -60; v <= 60; v += d) if (v) { const b = lines(g.v, v, C.ink, 1.3, v < 0 ? [6, 4] : []); if (b && b[0] < NX * 0.8) labels.push([String(Math.abs(v)), X(b[0] / NX * RMAX), Y(b[1] / NZ * ZMAX), true]); } }
        if (V.heat) {
          const A = new Float64Array(W * (NZ + 1)); let pk = 0; for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const x = A[j * W + i] = bell(RMAX * i / NX) * q(ZMAX * j / NZ); pk = Math.max(pk, Math.abs(x)); }
          for (const s of [0.3, 0.7]) if (pk > 0.2) { lines(A, s * pk, C.accent, 2); lines(A, -s * pk, C.accent, 2, [2, 4]); }
        }
        c.strokeStyle = rgb(C.ink); c.lineWidth = 3; c.beginPath(); const tr = S.trop.filter(p => p[0] < RMAX * 1.3); [...tr.map(p => [-p[0], p[1]]).reverse(), ...tr].forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1]))); c.stroke();
        if (V.wind) for (const sg of [1, -1]) {        // direction of the strongest cyclonic and anticyclonic wind: cross into the page, dot out of it
          let m0 = 0, im = 0; g.v.forEach((x, i) => { if (sg * x > m0) { m0 = sg * x; im = i; } }); if (m0 < 1) continue;
          for (const side of [1, -1]) {
            const x = X(side * (im % W) / NX * RMAX), y = Math.min(m.t + ph - 12, Y(Math.floor(im / W) / NZ * ZMAX)), e = 7 * Math.SQRT1_2;
            c.beginPath(); c.arc(x, y, 7, 0, 7); c.fillStyle = rgb(C.plot); c.fill(); c.strokeStyle = rgb(C.ink); c.lineWidth = 1.6; c.stroke(); c.beginPath();
            if (side * sg > 0) { c.moveTo(x - e, y - e); c.lineTo(x + e, y + e); c.moveTo(x + e, y - e); c.lineTo(x - e, y + e); c.stroke(); } else { c.arc(x, y, 2.4, 0, 7); c.fillStyle = rgb(C.ink); c.fill(); }
          }
        }
        const boxes = []; for (const [t, x, y, bold] of labels) if (y > m.t + 8 && y < m.t + ph - 8 && !boxes.some(b => Math.abs(b[0] - x) < 34 && Math.abs(b[1] - y) < 15)) { boxes.push([x, y]); halo(c, t, x, y, { bold, size: 12 }); }
        // The followed air: where it started, its track and where it is now
        let pj = 0; S0.parcel.z.forEach((z, j) => { if (Math.abs(z - P.z0 * 1e3) < Math.abs(S0.parcel.z[pj] - P.z0 * 1e3)) pj = j; });
        c.strokeStyle = rgb(C.ink); c.lineWidth = 2; c.beginPath(); c.moveTo(X(0), Y(S0.parcel.z[pj])); c.lineTo(X(0), Y(S.parcel.z[pj])); c.stroke();
        c.beginPath(); c.arc(X(0), Y(S0.parcel.z[pj]), 4, 0, 7); c.fillStyle = rgb(C.plot); c.fill(); c.stroke(); c.beginPath(); c.arc(X(0), Y(S.parcel.z[pj]), 6, 0, 7); c.fillStyle = rgb(C.ink); c.fill(); c.strokeStyle = rgb(C.plot); c.stroke(); c.restore();

        c.strokeStyle = rgb(C.ink); c.lineWidth = 1; c.strokeRect(m.l, m.t, pw, ph); c.fillStyle = rgb(C.mute); c.font = '13px "Helvetica Neue",Helvetica,Arial,sans-serif'; c.textBaseline = 'middle'; c.textAlign = 'right';
        for (let z = 0; z <= 12; z += 2) c.fillText(z, m.l - 7, Y(z * 1e3)); c.save(); c.translate(10, m.t + ph / 2); c.rotate(-Math.PI / 2); c.textAlign = 'center'; c.fillText('Height (km)', 0, 0); c.restore();
        c.textAlign = 'center'; c.textBaseline = 'top'; for (let r = -1000; r <= 1000; r += 500) c.fillText(Math.abs(r).toLocaleString('en-GB'), X(r * 1e3), m.t + ph + 6); c.fillText('Distance from centre (km)', X(0), m.t + ph + 23);
        if (V.fill !== 'none') { const bw = Math.min(200, pw * 0.45), y = h - 27; heat(c, X(0) - bw / 2, y, bw, 10, 64, 1, u => 2 * u - 1, C.cyc, C.anti, 0.85); c.strokeStyle = rgb(C.mute); c.strokeRect(X(0) - bw / 2, y, bw, 10); c.fillStyle = rgb(C.mute);
          (V.fill === 'v' ? ['20', '10', '0', '10', '20'] : ['¼×', '½×', '1×', '2×', '4×']).forEach((t, i) => c.fillText(t, X(0) - bw / 2 + bw * i / 4, y + 13)); c.textBaseline = 'middle'; c.textAlign = 'right'; c.fillText(V.fill === 'v' ? 'Anticyclonic' : V.diff ? 'PV lower' : 'Low PV', X(0) - bw / 2 - 14, y + 5); c.textAlign = 'left'; c.fillText(V.fill === 'v' ? 'Cyclonic (m/s)' : V.diff ? 'PV higher' : 'High PV', X(0) + bw / 2 + 14, y + 5); }
        canvas.setAttribute('aria-label', `Cross-section after ${n} hours of heating. Surface pressure ${signed(S.dps, 1)} hPa, highest PV anomaly ${st.pv.d.textContent}.`);
        hover = (x, y) => { const r = RMAX * (2 * (x - m.l) / pw - 1), z = ZMAX * (1 - (y - m.t) / ph); return Math.abs(r) > RMAX || z < 0 || z > ZMAX ? null : { r: Math.abs(r), z, a: 2 ** bil(g.anom, r, z), v: bil(g.v, r, z), t: bil(g.theta, r, z), q: bell(Math.abs(r)) * q(z) }; };
        key.replaceChildren(sw('Tropopause', '3px solid var(--ink)')); if (V.heat) { key.append(sw('Heating', '2px solid var(--accent)')); if (Math.min(...P.q) < 0) key.append(sw('Cooling', '2px dotted var(--accent)')); }
        if (V.wind) key.append(sw(V.diff ? 'Cyclonic wind change (m/s)' : 'Cyclonic wind (m/s)', '2px solid var(--ink)'), sw(V.diff ? 'Anticyclonic wind change' : 'Anticyclonic wind', '2px dashed var(--ink)'), el('span', { class: 'plain' }, '⊗ into the page, ⊙ out of it')); if (V.theta) key.append(sw('Potential temperature', '1px solid var(--mute)')); key.append(sw('Followed air', 'radial-gradient(circle at 50% 50%,var(--ink) 5px,transparent 5.5px)', 'sw'));

        const col = s => { const o = []; for (let k = 0; k < top; k++) o.push([s.pv[0][k], (k + 0.5) * s.dz / 1e3]); return o; }, a = col(S0), b = col(S), nice = v => [2, 4, 8, 12, 16, 24, 32, 48].find(x => x >= v) || 80;
        const xm = nice(Math.max(...a.map(p => p[0]), ...b.map(p => p[0]))), pts = states.slice(0, n + 1).map((s, i) => [i, s.parcel.pv[pj]]), ym = nice(Math.max(...pts.map(p => p[1]))), ticks = x => [0, x / 4, x / 2, 3 * x / 4, x], fmt = v => String(+v.toFixed(1));
        chart(c1, { title: 'PV at the centre by height (km)', x: [0, xm], y: [0, 10], xt: ticks(xm), yt: [0, 2, 4, 6, 8, 10], xl: 'PV (1 = undisturbed troposphere)', series: [{ pts: a, col: C.mute, dash: [5, 4] }, { pts: b, col: C.ink }] });
        chart(c2, { title: `PV of air from ${P.z0} km`, x: [0, END], y: [0, ym], xt: [0, 12, 24, 36], yt: ticks(ym), yfmt: fmt, xl: 'Hours of heating', hline: 1, series: [{ pts }], marks: [pts[n]] });
        const dp = states.slice(0, n + 1).map((s, i) => [i, s.dps]), lo = Math.min(-4, ...dp.map(p => p[1])), hiP = Math.max(0, ...dp.map(p => p[1])), sp = [2, 5, 10, 20, 50].find(s => -lo / s <= 5) || 100, y0 = Math.floor(lo / sp) * sp, y1 = Math.ceil(hiP / sp - 1e-9) * sp, yt = []; for (let y = y0; y <= y1; y += sp) yt.push(y);
        chart(c3, { title: 'Surface pressure (hPa)', x: [0, END], y: [y0, y1], xt: [0, 12, 24, 36], yt, yfmt: v => String(v).replace('-', '−'), xl: 'Hours of heating', series: [{ pts: dp }], marks: [dp[n]] });
      }
      canvas.addEventListener('pointermove', e => {
        const b = canvas.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, p = hover && hover(x, y); tip.hidden = !p; if (!p) return;
        tip.textContent = `${Math.round(p.r / 1e3)} km out, ${(p.z / 1e3).toFixed(1)} km up\nPV ${p.a.toFixed(2)}× ${V.diff ? 'its starting value here' : 'undisturbed'}\n${V.diff ? 'Wind change' : 'Wind'} ${Math.abs(p.v).toFixed(1)} m/s ${Math.abs(p.v) < 0.05 ? '' : p.v > 0 ? 'cyclonic' : 'anticyclonic'}\nPotential temp. ${p.t.toFixed(1)} K\nHeating ${signed(p.q, 1)} K/day`;
        tip.style.left = Math.max(0, x > b.width / 2 ? x - tip.offsetWidth - 14 : x + 14) + 'px'; tip.style.top = Math.max(0, y - tip.offsetHeight - 10) + 'px';
      });
      canvas.addEventListener('pointerleave', () => { tip.hidden = true; });
      const refresh = () => { drawProfile(); kick(); }; redraw = refresh; rebuild(true);
      new ResizeObserver(refresh).observe(view);
      matchMedia('(prefers-color-scheme: dark)').addEventListener('change', refresh);
      new MutationObserver(refresh).observe(document.documentElement, { attributeFilter: ['data-theme'] });
    }
  });
})();
