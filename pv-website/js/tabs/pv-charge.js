// Tab: one ball of anomalous PV treated as an electric charge. Exact solutions.
(function () {
const K = window.ESKit, T = window.ESTheory;
PVSite.registerTab({
  id: 'pv-charge', title: 'PV as charge',
  mount(panel, { ui }) {
    const { el, signed } = K;
    const st = { s: 2, b: 500, lat: 45, N: 1, show: 'v', arrows: false };
    const plot = K.section({ label: 'Vertical section through the PV anomaly' });
    const key = K.colourKey(), line = K.profile({ label: 'Radial profile, QG and Ertel' }), table = K.compare();
    const lineTitle = el('h3'), caption = el('p');
    const names = { v: 'Wind into the page (m/s)', free: 'Free charge, multiples of f', bound: 'Bound charge, multiples of f', total: 'Total charge, multiples of f' };

    function draw() {
      const mode = K.model.value, S = K.scales(st.b, st.lat, st.N * 1e-2);
      const at = (x, z, m) => T.ballSection(st.s, x, z, m);
      const pick = (k) => (x, z) => mode === 'diff' ? at(x, z, 'ertel')[k] - at(x, z, 'qg')[k] : at(x, z, mode)[k];
      const isV = st.show === 'v', scale = isV ? S.wind : 1, field = pick(st.show), th = pick('theta');
      const peak = (m) => Math.abs(T.ballField(st.s, 1, m)) * S.wind;
      const range = isV ? nice(mode === 'diff' ? Math.abs(peak('qg') - peak('ertel')) : Math.max(peak('qg'), peak('ertel')))
        : nice(Math.max(Math.abs(st.s), Math.abs(T.ball(st.s, 0.5, 'ertel').total), 0.1));
      const zMax = 2.2, xMax = 2.8, base = mode === 'diff' ? 0 : 1;
      const step = K.niceStep((mode === 'diff' ? 0.9 * Math.abs(T.ballField(st.s, 1, 'qg') - T.ballField(st.s, 1, 'ertel')) * 2 : 2 * zMax) * S.theta || 1, mode === 'diff' ? 8 : 16);
      const lowest = (m) => { let q = 9; for (let r = 0; r < 3; r += 0.01) q = Math.min(q, at(0, r, m).stability); return q; };
      const low = { qg: lowest('qg'), ertel: lowest('ertel') };
      plot.draw({
        xMax, zMax, xUnit: st.b, zUnit: S.heightKm, range: range / scale, field,
        theta: (x, z) => (base * z + th(x, z)) * S.theta, thetaStep: step, thetaLabel: true,
        outlines: [{ z: 0, rx: 1, rz: 1 }],
        hatch: mode === 'diff' ? null : (x, z) => at(x, z, mode).stability < 0,
        arrows: st.arrows ? (x, z) => [pick('v')(x, z), th(x, z)] : null,
        arrowScale: Math.max(1e-6, mode === 'diff' ? Math.abs(T.ballField(st.s, 1, 'qg') - T.ballField(st.s, 1, 'ertel')) : Math.abs(T.ballField(st.s, 1, 'qg'))),
        describe: (x, z) => [`${Math.round(x * st.b)} km, ${signed(z * S.heightKm)} km`, `wind ${signed(pick('v')(x, z) * S.wind)} m/s`, `θ′ ${signed(th(x, z) * S.theta)} K`, `charge: free ${pick('free')(x, z).toFixed(2)}, bound ${signed(pick('bound')(x, z), 2)}`],
        aria: `Section through a PV anomaly of ${st.s} f. Peak wind ${peak('qg').toFixed(0)} m/s in QG and ${peak('ertel').toFixed(0)} m/s in Ertel.`,
      });
      key.draw(range, names[st.show], isV ? (range < 5 ? 1 : 0) : 1);
      caption.replaceChildren(`Thin lines: ${mode === 'diff' ? 'difference in ' : ''}potential temperature every ${+step.toPrecision(3)} K. Thick line: edge of the anomaly.${mode !== 'diff' && low[mode] < 0 ? ' Hatched: statically unstable, so the solution cannot be real.' : ''}`);
      lineTitle.textContent = isV ? 'Wind speed at the height of the centre' : `${names[st.show].split(',')[0]} against distance from the centre`;
      line.draw({
        xMax: 3, xUnit: st.b, edge: 1, xLabel: 'Distance from centre (km)', yLabel: isV ? 'Wind (m/s)' : 'Multiples of f',
        series: [['QG', 'qg'], ['Ertel', 'ertel']].map(([name, m]) => ({ name, key: m, f: (r) => (isV ? T.ballField(st.s, r, m) * S.wind : T.ball(st.s, r, m)[st.show]) })),
        format: (v) => (isV ? `${v.toFixed(1)} m/s` : v.toFixed(2)),
      });
      const q = T.ball(st.s, 0.5, 'qg'), e = T.ball(st.s, 0.5, 'ertel');
      table.draw([
        ['Peak wind', `${peak('qg').toFixed(0)} m/s`, `${peak('ertel').toFixed(0)} m/s`],
        ['Free charge inside', signed(q.free, 2), signed(e.free, 2)],
        ['Bound charge inside', signed(q.bound, 2), signed(e.bound, 2)],
        ['Total charge inside', signed(q.total, 2), signed(e.total, 2)],
        ['Dielectric constant inside', '1.00', e.epsilon.toFixed(2)],
        ['Lowest stability, N²/N₀²', signed(low.qg, 2), signed(low.ertel, 2)],
      ]);
    }
    const R = K.redraw(panel, draw);
    const set = (k) => (v) => { st[k] = v; R.request(); };
    const strength = ui.slider({ label: 'PV anomaly (fraction of background)', min: -0.95, max: 5, step: 0.05, value: st.s, format: (v) => signed(v, 2), onInput: set('s') });
    const show = K.segmented({ legend: 'Colour shows', value: 'v', options: [['v', 'Wind'], ['free', 'Free'], ['bound', 'Bound'], ['total', 'Total']], onchange: set('show') });
    const radius = ui.slider({ label: 'Radius', min: 100, max: 1000, step: 25, value: st.b, format: (v) => `${v} km`, onInput: set('b') });
    const stability = ui.slider({ label: 'Background stability N₀', min: 0.5, max: 2.5, step: 0.1, value: st.N, format: (v) => `${v.toFixed(1)} × 10⁻² s⁻¹`, onInput: set('N') });
    const latitude = ui.slider({ label: 'Latitude', min: 20, max: 80, step: 1, value: st.lat, format: (v) => `${v}°N`, onInput: set('lat') });
    const sliders = { s: strength, b: radius, N: stability, lat: latitude };
    const jump = (text, o) => el('button', { type: 'button', onclick: () => { Object.assign(st, o); for (const k in o) sliders[k].set(o[k]); R.request(); } }, text);
    K.layout(panel, {
      heading: 'What if a PV anomaly were an electric charge?',
      intro: 'A charge sets up an electric field that reaches far beyond it. A PV anomaly sets up winds and temperature anomalies in the same way. Where the background stability is uniform, as here, quasi-geostrophic (QG) PV behaves like charge in empty space. Ertel PV behaves like charge in a dielectric, a material that responds to the charge and changes the field.',
      controls: [
        show.node, strength.node,
        el('div', { class: 'presets' }, jump('1995 paper, Fig. 1', { s: 4, b: 200, lat: 43, N: 1 }), jump('1994 paper, Fig. 1', { s: 3, b: 250, lat: 43, N: 1 }), jump('Mirror pair: +0.9', { s: 0.9 }), jump('Mirror pair: −0.9', { s: -0.9 })),
        radius.node, stability.node, latitude.node,
        ui.toggle({ label: 'Show electric field arrows', value: false, onInput: set('arrows') }).node,
      ],
      view: [K.modelPicker(true), plot.node, key.node, caption, el('div', { class: 'es-row' }, el('div', {}, lineTitle, line.node), table.node)],
      notes: [
        el('div', {}, el('h3', {}, 'The dictionary'), dictionary(el)),
        el('div', {}, el('h3', {}, 'Try this'), K.list('ol', [
          'Compare +0.9 with −0.9. Which theory gives equal and opposite winds? Which anomaly does Ertel weaken, and which does it strengthen?',
          'Load Fig. 1 of the 1995 paper and choose QG. Where is the air statically unstable? Now choose Ertel.',
          'Colour by bound charge in Ertel. It is negative inside and positive outside, whichever sign the anomaly has. Why does the wind far away not notice it?',
          'Find the strength at which QG and Ertel winds differ by about 10%.'])),
        el('div', {}, el('h3', {}, 'The inversion'),
          el('p', {}, 'QG solves Poisson’s equation. The charge you put in is all there is:'),
          el('div', { class: 'es-eq' }, '∇²ψ = q′'),
          el('p', {}, 'Ertel PV also contains products of vorticity and stability. Moved to the right, they act as an extra, bound charge that depends on the answer:'),
          el('div', { class: 'es-eq' }, '∇²ψ = q′ + q', el('sub', {}, 'bound'), '(ψ)'),
          el('p', {}, 'Heights are stretched by N₀/f. The Ertel case uses geostrophic balance and semi-geostrophic Ertel PV, for which a uniform ball has an exact solution: ',
            el('a', { href: 'https://doi.org/10.1002/qj.49712152612' }, 'Thorpe and Bishop (1995)'), '. The QG analogy is from ',
            el('a', { href: 'https://doi.org/10.1002/qj.49712051710' }, 'Bishop and Thorpe (1994)'), '.')),
      ],
    });
    K.model.onChange(R.request);
    R.request();
    this.onShow = R.request;
  },
});
function nice(v) { return K.niceStep(Math.max(v, 1e-3), 1); }
function dictionary(el) {
  return el('table', {}, el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Electrostatics'), el('th', { scope: 'col' }, 'Balanced flow'))),
    el('tbody', {}, [['Free charge', 'PV anomaly q′'], ['Potential', 'Streamfunction ψ'], ['Electric field', 'Wind (sideways part) and temperature anomaly (vertical part)'], ['Bound charge', 'Nonlinear terms in Ertel PV. In both theories, also changes in background stability'], ['Dielectric constant', 'How the flow screens the anomaly (above 1) or boosts it (below 1)']].map((r) => el('tr', {}, r.map((c) => el('td', {}, c))))));
}
})();
