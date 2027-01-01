// Tab: the tropopause as a boundary between two dielectrics, by image charges.
(function () {
const K = window.ESKit, T = window.ESTheory;
PVSite.registerTab({
  id: 'pv-dielectric', title: 'Tropopause as dielectric',
  mount(panel, { ui }) {
    const { el, signed } = K;
    const st = { s: 1, distance: 1.3, above: 'below', ratio: 2, b: 500, show: 'full' };
    const Nt = 1e-2;
    const plot = K.section({ label: 'Section through a PV anomaly near the tropopause' });
    const key = K.colourKey(), table = K.compare(), caption = el('p'), verdict = el('p', { class: 'warn es-say', 'aria-live': 'polite' });
    function draw() {
      const mode = K.model.value, S = K.scales(st.b, 45, Nt), above = st.above === 'above';
      const at = (x, z, m, ratio = st.ratio) => T.tropopauseBall({ s: st.s, distance: st.distance, above, ratio, model: m, x, z });
      // Same anomaly with no change of stability: its own layer's N everywhere.
      const alone = (x, z) => {
        if (!above) return at(x, z, 'qg', 1);
        const r = T.tropopauseBall({ s: st.s, distance: st.distance, above, ratio: 1, model: 'qg', x, z: z * st.ratio });
        return { v: r.v, theta: r.theta * st.ratio };
      };
      const get = (k) => (x, z) => {
        const base = mode === 'diff' ? at(x, z, 'ertel')[k] - at(x, z, 'qg')[k] : at(x, z, mode)[k];
        return st.show === 'effect' && mode !== 'diff' ? base - alone(x, z)[k] : base;
      };
      const v = get('v'), th = get('theta');
      const peak = (f) => { let p = 0; for (let x = 0; x <= 3; x += 0.05) for (let z = -3; z <= 3; z += 0.05) p = Math.max(p, Math.abs(f(x, z + 1e-4))); return p; };
      const range = K.niceStep(Math.max(peak(v), 1e-3) * S.wind, 1), step = 5;
      const full = st.show === 'full' && mode !== 'diff';
      const anomalyStep = K.niceStep(Math.max(1e-3, peak(th)) * S.theta, 8);
      const zc = above ? st.distance / st.ratio : -st.distance;
      const img = { qg: T.imageCharges(above ? st.ratio : 1, above ? 1 : st.ratio, 'qg').image, ertel: T.imageCharges(above ? st.ratio : 1, above ? 1 : st.ratio, 'ertel').image };
      const lines = [{ z: () => 0, width: 2.5, text: mode === 'qg' && full ? '' : 'Tropopause' }];
      if (mode === 'qg' && full) lines[0] = { z: () => 0, width: 1.2, dash: [4, 4] }, lines.push({ z: (x) => -at(x, -1e-6, 'qg').theta, width: 2.5, text: 'Tropopause' });
      const marks = [{ z: zc, text: st.s < 0 ? '−' : '+', size: 26 }];
      if (mode !== 'diff' && Math.abs(img[mode]) > 0.005) marks.push({ z: -zc, text: `image ${signed(100 * img[mode], 0)}%` });
      plot.draw({
        xMax: 3, zMax: 3, aspect: 0.8, xUnit: st.b, zUnit: S.heightKm, yLabel: 'Height from tropopause (km)', field: v, mirror: -1, look: [mode, st.show, st.above, range, full ? step : anomalyStep], range: range / S.wind,
        theta: full ? (x, z) => ((z > 0 ? st.ratio ** 2 : 1) * z + th(x, z)) * S.theta : (x, z) => th(x, z) * S.theta,
        thetaStep: full ? step : anomalyStep,
        outlines: [{ z: zc, rx: 1, rz: 1 / (above ? st.ratio : 1) }], lines, marks,
        describe: (x, z) => [`${Math.round(x * st.b)} km, ${signed(z * S.heightKm)} km`, `wind ${signed(v(x, z) * S.wind)} m/s`, `θ′ ${signed(th(x, z) * S.theta)} K`],
        aria: `Anomaly ${st.above} the tropopause. Image charge ${signed(100 * img.qg, 0)}% in QG and ${signed(100 * img.ertel, 0)}% in Ertel.`,
      });
      key.draw(range, `Wind into the page (m/s)${mode === 'diff' ? ', Ertel minus QG' : st.show === 'effect' ? ', part due to the change in stability' : ''}`, range < 5 ? 1 : 0);
      caption.textContent = `Thin lines: potential temperature${full ? '' : ' anomaly'} every ${+(full ? step : anomalyStep).toPrecision(3)} K. Thick circle or ellipse: edge of the anomaly.${mode === 'qg' && full ? ' The solid tropopause has moved with the air; the dashed line is where it started.' : ''}`;
      verdict.textContent = st.ratio === 1 ? 'With equal stabilities there is no boundary, so no image charge.' : `Seen from the anomaly’s own layer, the other layer acts like an image charge: ${signed(100 * img.qg, 0)}% of the anomaly in QG, ${signed(100 * img.ertel, 0)}% in Ertel. One theory strengthens the wind and the other weakens it.`;
      const edge = (m) => { let p = 0; for (let x = 0; x <= 4; x += 0.02) p = Math.max(p, Math.abs(at(x, 0, m).v)); return `${(p * S.wind).toFixed(1)} m/s`; };
      const far = (m) => `${(1 + img[m]).toFixed(2)} ×`;
      table.draw([['Image charge', signed(100 * img.qg, 0) + '%', signed(100 * img.ertel, 0) + '%'], ['Peak wind at the tropopause', edge('qg'), edge('ertel')], ['Far-away wind, relative to no boundary', far('qg'), far('ertel')]]);
    }
    const R = K.redraw(panel, draw);
    const set = (k) => (v) => { st[k] = v; R.request(); };
    K.layout(panel, {
      heading: 'How does the jump in stability at the tropopause bend the response?',
      intro: 'Light and electric fields change where one material meets another. The stratosphere is much more stable than the troposphere, so the tropopause works the same way: an anomaly on one side feels the other side as if a second, “image” charge sat there.',
      controls: [
        K.segmented({ legend: 'Anomaly is in the', value: st.above, options: [['below', 'Troposphere'], ['above', 'Stratosphere']], onchange: set('above') }).node,
        K.segmented({ legend: 'Show', value: 'full', options: [['full', 'Whole flow'], ['effect', 'Tropopause effect']], onchange: set('show') }).node,
        ui.slider({ label: 'Stability jump, Nₛ / Nₜ', min: 1, max: 3, step: 0.1, value: st.ratio, format: (v) => v.toFixed(1), onInput: set('ratio') }).node,
        ui.slider({ label: 'Distance to tropopause (anomaly radii)', min: 1, max: 2.2, step: 0.05, value: st.distance, format: (v) => v.toFixed(2), onInput: set('distance') }).node,
        ui.slider({ label: 'PV anomaly (fraction of its layer)', min: -0.9, max: 1.5, step: 0.05, value: st.s, format: (v) => signed(v, 2), onInput: set('s') }).node,
        ui.slider({ label: 'Radius', min: 100, max: 1000, step: 25, value: st.b, format: (v) => `${v} km`, onInput: set('b') }).node,
      ],
      view: [K.modelPicker(true), verdict, plot.node, key.node, caption, table.node],
      notes: [
        el('div', {}, el('h3', {}, 'Try this'), K.list('ol', [
          'Set the stability jump to 1, then raise it. What happens to the image charge in each theory?',
          'Show the tropopause effect and switch between QG and Ertel. Why does the sign change?',
          'Move the anomaly into the stratosphere. What happens to the sign of the image?',
          'In QG, follow the tropopause across the section. Is it pulled towards a positive anomaly or pushed away?'])),
        el('div', {}, el('h3', {}, 'Why the two disagree'),
          el('p', {}, 'In electrostatic terms, bound charge collects at the tropopause. In QG the troposphere is the more easily polarised layer, so a positive anomaly there gathers positive bound charge at the tropopause. In linear Ertel theory the stratosphere is, and the bound charge is negative.'),
          el('p', {}, 'In terms of the flow, the two answer different questions. Zero QG PV anomaly at the tropopause means the tropopause has moved with the air, so its height changes. Zero Ertel PV anomaly at fixed height means the tropopause has stayed flat. A bend in the tropopause is itself an Ertel PV anomaly. Add that anomaly, and the two agree when the anomalies are weak. The QG temperature jump at the fixed tropopause disappears in the same way, as ', el('a', { href: 'https://doi.org/10.1002/qj.49712051710' }, 'Bishop and Thorpe (1994)'), ' note.')),
        el('div', {}, el('h3', {}, 'The matching conditions'),
          el('p', {}, 'The streamfunction ψ is continuous in both. The second condition differs:'),
          el('div', { class: 'es-eq' }, 'QG:  N⁻² ∂ψ/∂z continuous'), el('div', { class: 'es-eq' }, 'Ertel:  ∂ψ/∂z (that is, θ′) continuous'),
          el('p', {}, 'This tab keeps only the linear part of Ertel PV, which suits a weak anomaly some way from the tropopause. The stability jump is then the only difference on show. The nonlinear part is in the first two electrostatics tabs. See ',
            el('a', { href: 'https://doi.org/10.1002/qj.49712152612' }, 'Thorpe and Bishop (1995)'), ', section 4(b), and for QG Bishop and Thorpe (1994), section 3(a).')),
      ],
    });
    K.model.onChange(R.request);
    R.request();
    this.onShow = R.request;
  },
});
})();
