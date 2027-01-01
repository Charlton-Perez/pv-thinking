// Tab: one ball of anomalous PV treated as an electric charge. Exact solutions.
(function () {
const K = window.ESKit, T = window.ESTheory;
PVSite.registerTab({
  id: 'pv-charge', title: 'PV as charge',
  mount(panel, { ui }) {
    const { el, signed } = K;
    const st = { s: 2, b: 500, z: 0, lat: 45, N: 1, show: 'v', arrows: false };
    const plot = K.section({ label: 'Vertical section through the PV anomaly' });
    const key = K.colourKey(), line = K.profile({ label: 'Radial profile, QG and Ertel' }), table = K.compare();
    const lineTitle = el('h3'), caption = el('p');
    const names = { v: 'Wind into the page (m/s)', free: 'Free charge, multiples of f', bound: 'Bound charge, multiples of f', total: 'Total charge, multiples of f' };

    // Everything is drawn on fixed axes and fixed scales, in km and m/s, so that the anomaly itself is what changes on screen.
    const X_MAX = 2000, Z_MAX = 15;                       // half-width and half-height of the section, km
    const WIND = { full: 40, diff: 20 }, CHARGE = { full: 4, diff: 4 }; // ends of the colour scales
    const AXIS = { v: [-40, 80], charge: [-3, 5] }, STEP = { full: 5, diff: 1 };
    function draw() {
      const mode = K.model.value, S = K.scales(st.b, st.lat, st.N * 1e-2), diff = mode === 'diff', size = diff ? 'diff' : 'full';
      const tab = { qg: T.ballTable(st.s, 'qg'), ertel: T.ballTable(st.s, 'ertel') }, o = {};
      // One quantity at x, z in km
      const at = (k, m) => (x, z) => {
        const X = x / st.b, Z = (z - st.z) / S.heightKm, r = Math.sqrt(X * X + Z * Z), free = r < 1 ? st.s : 0;
        if (k === 'free') return free;
        tab[m](r, o);
        if (k === 'v') return X * o.eOverR * S.wind;
        if (k === 'theta') return Z * o.eOverR * S.theta;
        if (k === 'stability') return 1 + o.eOverR + (r ? (o.err - o.eOverR) * (Z / r) ** 2 : 0);
        return o.err + 2 * o.eOverR - (k === 'bound' ? free : 0);
      };
      const pick = (k) => { if (!diff) return at(k, mode); const e = at(k, 'ertel'), q = at(k, 'qg'); return (x, z) => e(x, z) - q(x, z); };
      const isV = st.show === 'v', field = pick(st.show), v = pick('v'), th = pick('theta'), free = pick('free'), bound = pick('bound');
      const peak = (m) => Math.abs(T.ballField(st.s, 1, m)) * S.wind;
      const range = (isV ? WIND : CHARGE)[size], step = STEP[size], rise = diff ? 0 : S.theta / S.heightKm;
      const lowest = (m) => { let q = 9; for (let r = 0; r < 3; r += 0.01) q = Math.min(q, T.ballSection(st.s, 0, r, m).stability); return q; };
      const low = { qg: lowest('qg'), ertel: lowest('ertel') }, stability = diff ? null : at('stability', mode);
      plot.draw({
        xMax: X_MAX, zMax: Z_MAX, xUnit: 1, zUnit: 1, aspect: 0.75 * X_MAX / Z_MAX, yLabel: 'Height (km), 0 = middle of the section',
        range, field, mirror: isV ? -1 : 1, look: [mode, st.show],
        theta: (x, z) => rise * z + th(x, z), thetaStep: step,
        outlines: [{ z: st.z, rx: st.b, rz: S.heightKm }],
        hatch: !diff && low[mode] < 0 ? (x, z) => stability(x, z) < 0 : null,
        arrows: st.arrows ? (x, z) => [v(x, z), th(x, z) * S.wind / S.theta] : null, arrowScale: WIND[size],
        describe: (x, z) => [`${Math.round(x)} km, ${signed(z)} km`, `wind ${signed(v(x, z))} m/s`, `θ′ ${signed(th(x, z))} K`, `charge: free ${free(x, z).toFixed(2)}, bound ${signed(bound(x, z), 2)}`],
        aria: `Section through a PV anomaly of ${st.s} f, radius ${st.b} km, centred at ${signed(st.z)} km. Peak wind ${peak('qg').toFixed(0)} m/s in QG and ${peak('ertel').toFixed(0)} m/s in Ertel.`,
      });
      key.draw(range, names[st.show], 0);
      const top = diff ? Math.abs(peak('qg') - peak('ertel')) : peak(mode), y = isV ? AXIS.v : AXIS.charge;
      const over = isV && top > range ? ` Peak wind${diff ? ' difference' : ''} is ${top.toFixed(0)} m/s, beyond the end of the colour scale.` : '';
      caption.replaceChildren(`Thin lines: ${diff ? 'difference in ' : ''}potential temperature every ${step} K. Thick line: edge of the anomaly. The axes and colour scale stay fixed.${over}${!diff && low[mode] < 0 ? ' Hatched: statically unstable, so the solution cannot be real.' : ''}`);
      lineTitle.textContent = isV ? 'Wind speed at the height of the centre' : `${names[st.show].split(',')[0]} against distance from the centre`;
      line.draw({
        xMax: X_MAX, xUnit: 1, edge: st.b, y, xLabel: 'Distance from centre (km)', yLabel: isV ? 'Wind (m/s)' : 'Multiples of f',
        series: [['QG', 'qg'], ['Ertel', 'ertel']].map(([name, m]) => ({ name, key: m, f: (x) => (isV ? T.ballField(st.s, x / st.b, m) * S.wind : T.ball(st.s, x / st.b, m)[st.show]) })),
        format: (w) => (isV ? `${w.toFixed(1)} m/s` : w.toFixed(2)),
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
    const strength = ui.slider({ label: 'PV anomaly (fraction of background)', min: -0.95, max: 5, step: 0.01, value: st.s, format: (v) => signed(v, 2), onInput: set('s') });
    const show = K.segmented({ legend: 'Colour shows', value: 'v', options: [['v', 'Wind'], ['free', 'Free'], ['bound', 'Bound'], ['total', 'Total']], onchange: set('show') });
    const radius = ui.slider({ label: 'Radius', min: 100, max: 1000, step: 10, value: st.b, format: (v) => `${v} km`, onInput: set('b') });
    const height = ui.slider({ label: 'Height of the charge', min: -8, max: 8, step: 0.25, value: st.z, format: (v) => `${signed(v, 2)} km`, onInput: set('z') });
    const stability = ui.slider({ label: 'Background stability N₀', min: 0.5, max: 2, step: 0.05, value: st.N, format: (v) => `${v.toFixed(2)} × 10⁻² s⁻¹`, onInput: set('N') });
    const latitude = ui.slider({ label: 'Latitude', min: 20, max: 80, step: 1, value: st.lat, format: (v) => `${v}°N`, onInput: set('lat') });
    const sliders = { s: strength, b: radius, z: height, N: stability, lat: latitude };
    const jump = (text, o) => el('button', { type: 'button', onclick: () => { Object.assign(st, o); for (const k in o) sliders[k].set(o[k]); R.request(); } }, text);
    K.layout(panel, {
      heading: 'What if a PV anomaly were an electric charge?',
      intro: 'A charge sets up an electric field that reaches far beyond it. A PV anomaly sets up winds and temperature anomalies in the same way. Where the background stability is uniform, as here, quasi-geostrophic (QG) PV behaves like charge in empty space. Ertel PV behaves like charge in a dielectric, a material that responds to the charge and changes the field.',
      controls: [
        show.node, strength.node, radius.node, height.node,
        el('div', { class: 'presets' }, jump('1995 paper, Fig. 1', { s: 4, b: 200, lat: 43, N: 1 }), jump('1994 paper, Fig. 1', { s: 3, b: 250, lat: 43, N: 1 }), jump('Mirror pair: +0.9', { s: 0.9 }), jump('Mirror pair: −0.9', { s: -0.9 })),
        stability.node, latitude.node,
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
function dictionary(el) {
  return el('table', {}, el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Electrostatics'), el('th', { scope: 'col' }, 'Balanced flow'))),
    el('tbody', {}, [['Free charge', 'PV anomaly q′'], ['Potential', 'Streamfunction ψ'], ['Electric field', 'Wind (sideways part) and temperature anomaly (vertical part)'], ['Bound charge', 'Nonlinear terms in Ertel PV. In both theories, also changes in background stability'], ['Dielectric constant', 'How the flow screens the anomaly (above 1) or boosts it (below 1)']].map((r) => el('tr', {}, r.map((c) => el('td', {}, c))))));
}
})();
