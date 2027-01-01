// Tab: do inversions add up? Two stacked anomalies, inverted together and separately.
(function () {
const K = window.ESKit, T = window.ESTheory;
PVSite.registerTab({
  id: 'pv-superposition', title: 'Adding anomalies',
  mount(panel, { ui }) {
    const { el, signed } = K;
    const st = { s1: 3, a1: 1, s2: 3, a2: 1, gap: 0.2 };
    const S = K.scales(500, 45, 1e-2);
    const solver = new T.AxisymmetricSolver({ nr: 54, nz: 108, h: 1 / 12 });
    const titles = ['Inverted together', 'Inverted one at a time, then added', 'What adding misses'];
    const plots = titles.map((label) => K.section({ label }));
    const key = K.colourKey(), key2 = K.colourKey(), table = K.compare(), verdict = el('p', { class: 'warn es-say', 'aria-live': 'polite' });
    const sample = (F, odd) => (x, z) => {
      const { nr, nz, h, zMin } = solver;
      const i = Math.abs(x) / h - 0.5, j = Math.max(0, Math.min(nz - 1.001, (z - zMin) / h - 0.5));
      const i0 = Math.min(nr - 2, Math.floor(i)), j0 = Math.floor(j), u = i - i0, t = j - j0;
      const g = (p, q) => (p < 0 ? (odd ? -1 : 1) * F[q] : F[p * nz + q]);
      const v = (g(i0, j0) * (1 - u) + g(i0 + 1, j0) * u) * (1 - t) + (g(i0, j0 + 1) * (1 - u) + g(i0 + 1, j0 + 1) * u) * t;
      return odd && x < 0 ? -v : v;
    };
    let cacheKey = '', cache, pair = null;
    const alone = new Map();                       // single-ball answers, so that moving one slider does not redo the other ball
    const lastAlone = {};
    const single = (b, m, slot) => { const k = [m, b.s, b.a, b.z.toFixed(9)].join(); if (!alone.has(k)) { if (alone.size > 40) alone.clear(); const r = solver.solve([b], m, { near: m === 'ertel' ? lastAlone[slot] : null }); alone.set(k, r); if (m === 'ertel') lastAlone[slot] = r; } return alone.get(k); };
    function solveAll() {
      const k = JSON.stringify(st);
      if (k === cacheKey) return cache;
      const A = { s: st.s1, a: st.a1, z: st.gap / 2 + st.a1 }, B = { s: st.s2, a: st.a2, z: -st.gap / 2 - st.a2 };
      const shift = (A.z + A.a + B.z - B.a) / 2; // centre the pair in the domain
      A.z -= shift; B.z -= shift;
      cache = { A, B };
      for (const m of ['qg', 'ertel']) {
        const both = solver.solve([A, B], m, { near: m === 'ertel' ? pair : null }), one = single(A, m, 'A'), two = single(B, m, 'B');
        if (m === 'ertel') pair = both;
        const add = (n) => one[n].map((v, q) => v + two[n][q]), sub = (p, q) => p.map((v, n) => v - q[n]);
        const sv = add('pr'), st_ = add('pz'), max = (F) => F.reduce((t, v) => Math.max(t, Math.abs(v)), 0);
        cache[m] = { v: [both.pr, sv, sub(both.pr, sv)], th: [both.pz, st_, sub(both.pz, st_)], peak: max(both.pr), peakSum: max(sv), miss: max(sub(both.pr, sv)) };
      }
      cacheKey = k;
      return cache;
    }
    function draw() {
      const c = solveAll(), mode = K.model.value === 'qg' ? 'qg' : 'ertel', m = c[mode];
      const range = K.niceStep(Math.max(m.peak, m.peakSum, 0.02) * S.wind, 1);
      const missRange = K.niceStep(Math.max(c.ertel.miss, 0.01) * S.wind, 1), step = 5;
      plots.forEach((p, n) => {
        const v = sample(m.v[n], true), th = sample(m.th[n], false), diff = n === 2;
        p.draw({
          xMax: 2.2, zMax: 3, xUnit: 500, zUnit: S.heightKm, field: v, mirror: -1, look: [mode, diff ? missRange : range], range: (diff ? missRange : range) / S.wind,
          theta: diff ? null : (x, z) => (z + th(x, z)) * S.theta, thetaStep: step,
          outlines: [c.A, c.B].map((b) => ({ z: b.z, rx: b.a, rz: b.a })),
          describe: (x, z) => [`${Math.round(x * 500)} km, ${signed(z * S.heightKm)} km`, `wind ${signed(v(x, z) * S.wind)} m/s`, `θ′ ${signed(th(x, z) * S.theta)} K`],
          aria: `${titles[n]}, ${mode === 'qg' ? 'QG' : 'Ertel'}. Peak wind ${((diff ? m.miss : n ? m.peakSum : m.peak) * S.wind).toFixed(1)} m/s.`,
        });
      });
      key.draw(range, 'Wind into the page (m/s), first two panels'); key2.draw(missRange, 'Third panel (m/s)', missRange < 5 ? 1 : 0);
      const pct = (x) => (x.peak > 1e-6 ? (100 * x.miss) / x.peak : 0);
      verdict.textContent = mode === 'qg' ? 'QG: the two inversions add up exactly, whatever the strengths. Each anomaly’s share of the wind is clear.'
        : `Ertel: adding the separate inversions is wrong by up to ${(c.ertel.miss * S.wind).toFixed(1)} m/s, ${pct(c.ertel).toFixed(0)}% of the peak wind. That part belongs to the pair, not to either anomaly.`;
      const f = (v) => `${(v * S.wind).toFixed(1)} m/s`;
      table.draw([['Peak wind, together', f(c.qg.peak), f(c.ertel.peak)], ['Peak wind, added', f(c.qg.peakSum), f(c.ertel.peakSum)], ['Largest mismatch', f(c.qg.miss), f(c.ertel.miss)]]);
    }
    const R = K.redraw(panel, draw), ctl = {};
    const add = (k, label, min, max, step, format) => { ctl[k] = ui.slider({ label, min, max, step, value: st[k], format, onInput: (v) => { st[k] = v; R.request(); } }); return ctl[k].node; };
    const preset = (text, o) => el('button', { type: 'button', onclick: () => { Object.assign(st, o); for (const k in o) ctl[k].set(o[k]); R.request(); } }, text);
    const str = (v) => signed(v, 1), km = (v) => `${Math.round(v * 500)} km`;
    K.layout(panel, {
      heading: 'Can you add up the effects of two PV anomalies?',
      intro: 'In electrostatics, the field of two charges in empty space is the sum of their separate fields. Meteorologists use the same idea to say how much of a cyclone’s wind is “due to” one PV anomaly. It is exact for QG PV. For Ertel PV it is only approximate, because each anomaly changes the medium that the other sits in.',
      controls: [
        el('div', { class: 'presets' }, preset('PV tower', { s1: 3, s2: 3, a1: 1, a2: 1, gap: 0.2 }), preset('Equal and opposite', { s1: 0.8, s2: -0.8, a1: 1, a2: 1, gap: 0.1 }), preset('Far apart', { s1: 3, s2: 3, a1: 0.7, a2: 0.7, gap: 1.5 }), preset('Weak pair', { s1: 0.3, s2: 0.3, a1: 1, a2: 1, gap: 0.2 })),
        add('s1', 'Upper anomaly strength', -0.9, 4, 0.1, str), add('a1', 'Upper anomaly radius', 0.6, 1.2, 0.05, km),
        add('s2', 'Lower anomaly strength', -0.9, 4, 0.1, str), add('a2', 'Lower anomaly radius', 0.6, 1.2, 0.05, km),
        add('gap', 'Vertical gap', 0.1, 1.5, 0.05, (v) => `${(v * S.heightKm).toFixed(1)} km`),
      ],
      view: [K.modelPicker(false), verdict, el('div', { class: 'es-three' }, plots.map((p, n) => el('div', {}, el('h3', {}, titles[n]), p.node))), key.node, key2.node, table.node],
      notes: [
        el('div', {}, el('h3', {}, 'Try this'), K.list('ol', [
          'Start with the PV tower in Ertel, then switch to QG. What happens to the third panel?',
          'Widen the gap. How far apart must two strong anomalies be before you can treat them separately?',
          'Try the weak pair. Why does Ertel now behave like QG?',
          'Load the equal and opposite pair, as left by cooling between the two. What is the QG wind halfway between them? Is it the same in Ertel?'])),
        el('div', {}, el('h3', {}, 'Why it matters'),
          el('p', {}, 'Piecewise PV inversion splits a real weather system into upper-level, low-level and surface parts and asks what each contributes. With Ertel PV, how the nonlinear part is shared out is a choice, not a result.'),
          el('p', {}, el('a', { href: 'https://doi.org/10.1002/qj.49712152612' }, 'Thorpe and Bishop (1995)'), ' expected adding to be rather accurate unless the anomalies are extremely close, because the nonlinear part fades so quickly with distance. Use the gap slider to test that.')),
        el('div', {}, el('h3', {}, 'How it is computed'),
          el('p', {}, 'Both anomalies sit on one vertical axis, at 45°N with N₀ = 0.01 s⁻¹ and no ground. QG is one Poisson solve. Ertel repeats the solve, updating the bound charge until the PV is right. Against the exact single-ball solution, winds on this grid are within about 4% for strong cyclones and 9% for strong anticyclones, with the largest errors at the edge of the anomaly. The mismatch percentages do not change on a finer grid.')),
      ],
    });
    K.model.onChange(R.request);
    R.request();
    this.onShow = R.request;
  },
});
})();
