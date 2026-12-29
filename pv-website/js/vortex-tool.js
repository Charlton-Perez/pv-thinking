/* The tool behind the tropopause and surface tabs. cfg supplies what differs between them. */
(function () {
  'use strict';
  const BASE = { ampT: 0, ampS: 0, r0: 1667, shape: 'cosine', gT: 3, gS: 18, zt: 10, f: 1, density: false, surround: false };
  const VIEW = { fill: 'v', isentropes: true, isotachs: true, reference: true };
  const signed = (x, n = 0) => { const t = Math.abs(x).toFixed(n); return (+t === 0 ? '' : x < 0 ? '−' : '+') + t; };

  window.vortexTab = function (cfg) {
    let redraw = () => {};
    PVSite.registerTab({
      id: cfg.id, title: cfg.title, onShow: () => redraw(),
      mount(panel, { el, ui, store }) {
        const start = Object.assign({}, BASE, cfg.presets[0].set);
        const saved = store.get(cfg.id + '.2') || {};
        const pick = (def, from) => { const o = {}; for (const k in def) o[k] = from && typeof from[k] === typeof def[k] ? from[k] : def[k]; return o; };
        const P = pick(start, saved.P), V = pick(VIEW, saved.V);
        const ctl = {}; let S = null, G = null, probe = null, queued = false;
        const update = solveAgain => {
          if (solveAgain) S = null;
          if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; draw(); }); }
        };
        const param = k => v => { P[k] = v; update(true); };
        const slider = (k, label, min, max, step, format) => (ctl[k] = ui.slider({ label, min, max, step, value: P[k], format, onInput: param(k) })).node;
        const view = (k, label) => ui.toggle({ label, value: V[k], onInput: v => { V[k] = v; update(); } }).node;

        const presetButtons = cfg.presets.map(p => el('button', { type: 'button', on: { click: () => {
          Object.assign(P, BASE, p.set); for (const k in ctl) ctl[k].set(P[k]); update(true);
        } } }, p.label));

        const controls = el('div', { class: 'controls' },
          el('div', { class: 'presets' }, ...presetButtons),
          slider(cfg.amp, cfg.ampLabel, cfg.range[0], cfg.range[1], 1, v => signed(v) + ' K'),
          slider('r0', 'Radius of the anomaly', 500, 2500, 1, v => Math.round(v) + ' km'),
          (ctl.shape = ui.select({ label: 'Shape of the anomaly', value: P.shape, onInput: param('shape'), options: [['cosine', 'Cosine bell (as in the paper)'], ['gaussian', 'Gaussian'], ['tophat', 'Flat-topped']] })).node,
          el('fieldset', {}, el('legend', {}, 'Background stability, dθ/dz'),
            slider('gS', 'Stratosphere', 3, 30, 0.5, v => v.toFixed(1) + ' K/km'),
            slider('gT', 'Troposphere', 2, 8, 0.1, v => v.toFixed(1) + ' K/km')),
          el('fieldset', {}, el('legend', {}, 'Show'),
            ui.select({ label: 'Colour', value: V.fill, onInput: v => { V.fill = v; update(); }, options: [['v', 'Wind'], ['zeta', 'Relative vorticity'], ['none', 'None']] }).node,
            view('isentropes', 'Potential temperature contours'), view('isotachs', 'Wind contours, every 3 m/s'), view('reference', 'Undisturbed tropopause')),
          el('details', {}, el('summary', {}, 'More settings'),
            slider('zt', 'Undisturbed tropopause height', 7, 13, 0.5, v => v.toFixed(1) + ' km'),
            slider('f', 'Coriolis parameter f', 0.5, 1.45, 0.05, v => v.toFixed(2) + ' × 10⁻⁴ s⁻¹'),
            (ctl.density = ui.toggle({ label: 'Let air density decrease with height', value: P.density, onInput: param('density') })).node,
            (ctl.surround = ui.toggle({ label: 'Weak opposite PV surround (no net circulation at 5,000 km)', value: P.surround, onInput: param('surround') })).node));

        const stat = t => { const d = el('dd'); return { d, n: el('div', {}, el('dt', {}, t), d) }; };
        const st = { dps: stat('Surface pressure at centre'), vs: stat('Strongest surface wind'), vmax: stat('Strongest wind'), z: stat('Peak relative vorticity'), zt: stat('Tropopause at centre') };
        const canvas = el('canvas', { role: 'img' }), tip = el('div', { class: 'tip', hidden: true });
        const c1 = el('canvas', { role: 'img', 'aria-label': 'Surface pressure anomaly against radius' }), c2 = el('canvas', { role: 'img', 'aria-label': 'Surface wind against radius' });
        const warn = el('p', { class: 'warn', hidden: true, role: 'status' });
        const paper = el('div'), key = el('div', { class: 'key' });
        const swatch = (text, k, cls = '') => el('span', { class: cls, style: '--k:' + k }, text);
        const viewBox = el('div', { class: 'view' }, el('h2', {}, cfg.heading), el('p', {}, cfg.intro),
          el('dl', { class: 'stats' }, ...Object.values(st).map(s => s.n)), warn,
          el('div', { class: 'plot' }, canvas, tip), key, el('div', { class: 'pair' }, c1, c2));
        panel.append(el('div', { class: 'tool' }, controls, viewBox),
          el('div', { class: 'notes' }, el('div', {}, el('h3', {}, 'Things to try'), el('ol', {}, ...cfg.tasks.map(t => el('li', {}, t)))), paper,
            el('div', {}, el('h3', {}, 'What is being calculated'), ...cfg.method.map(t => el('p', {}, t)))));

        canvas.addEventListener('pointermove', e => {
          const b = canvas.getBoundingClientRect(), q = probe && probe(e.clientX - b.left, e.clientY - b.top);
          tip.hidden = !q; if (!q) return;
          tip.textContent = `${Math.round(q.r / 1e3)} km out, ${(q.z / 1e3).toFixed(1)} km up (${Math.round(q.p)} hPa)\nPotential temp. ${q.theta.toFixed(1)} K\nWind ${Math.abs(q.v).toFixed(1)} m/s ${Math.abs(q.v) < 0.05 ? '' : q.v > 0 ? 'cyclonic' : 'anticyclonic'}\nVorticity ${signed(q.zeta, 2)} f`;
          const px = e.clientX - b.left, py = e.clientY - b.top;
          tip.style.left = Math.max(0, Math.min(b.width - tip.offsetWidth, px > b.width / 2 ? px - tip.offsetWidth - 14 : px + 14)) + 'px'; tip.style.top = Math.max(0, py - tip.offsetHeight - 10) + 'px';
        });
        canvas.addEventListener('pointerleave', () => { tip.hidden = true; });

        function draw() {
          if (panel.hidden) return;
          if (!S) {
            S = PVSolver.solve({ ampT: P.ampT, ampS: P.ampS, r0: P.r0 * 1e3, shape: P.shape, dthT: P.gT, ratio: P.gS / P.gT, zt: P.zt * 1e3, f: P.f * 1e-4, density: P.density, surround: P.surround });
            G = PVSolver.sample(S, 2500e3, 125); store.set(cfg.id + '.2', { P, V });
          }
          const q = S.sum, z = Math.abs(q.zmin) > q.zmax ? q.zmin : q.zmax;
          st.dps.d.textContent = signed(q.dps) + ' hPa'; st.vs.d.textContent = Math.abs(q.vs).toFixed(0) + ' m/s'; st.vmax.d.textContent = Math.abs(q.vmax).toFixed(0) + ' m/s';
          st.z.d.textContent = signed(z, 1) + ' f'; st.zt.d.textContent = isFinite(q.ztrop) ? (q.ztrop / 1e3).toFixed(1) + ' km' : 'at ground';
          const cut = P.ampT < 0 && !isFinite(q.ztrop);
          warn.hidden = S.converged && !cut;
          warn.textContent = !S.converged ? 'No balanced state was found for these settings, so the plot is not reliable. Try a weaker or wider anomaly.' : 'Stratospheric air reaches the ground here, because the anomaly is larger than the potential temperature difference across the troposphere.';
          probe = PVPlot.section(canvas, G, { fill: V.fill, isentropes: V.isentropes, isotachs: V.isotachs, reference: V.reference, stipple: !!P.ampT, surfaceAmp: P.ampS, thStep: P.gS > 20 ? 10 : 5, zt: P.zt * 1e3, trop: S.trop, thTropRef: S.thTropRef }).probe;
          canvas.setAttribute('aria-label', `Cross-section through the vortex. Surface pressure ${signed(q.dps)} hPa, strongest wind ${Math.abs(q.vmax).toFixed(0)} m/s ${q.vmax > 0 ? 'cyclonic' : 'anticyclonic'}.`);
          key.replaceChildren(swatch('Tropopause', '3px solid var(--ink)'));
          if (V.reference) key.append(swatch('Undisturbed tropopause', '2px dotted var(--ink)'));
          if (V.isentropes) key.append(swatch('Potential temperature', '1px solid var(--mute)'));
          if (V.isotachs) key.append(swatch(q.vmax > 0 ? 'Cyclonic wind' : 'Anticyclonic wind', q.vmax > 0 ? '2px solid var(--ink)' : '2px dashed var(--ink)'));
          if (P.ampT) key.append(swatch('PV anomaly', 'radial-gradient(var(--ink) 1px,transparent 1.4px) 0 0/5px 5px', 'sw'));
          if (P.ampS) key.append(swatch(P.ampS > 0 ? 'Warm surface' : 'Cold surface', `var(${P.ampS > 0 ? '--cyc' : '--anti'})`, 'sw'));
          const near = S.surf.filter(s => s.r < 2700e3);
          PVPlot.line(c1, near.map(s => [s.r / 1e3, s.dp]), { title: 'Surface pressure anomaly', unit: 'hPa', minSpan: 10 });
          PVPlot.line(c2, near.map(s => [s.r / 1e3, s.v]), { title: 'Surface wind, cyclonic positive', unit: 'm/s', minSpan: 5 });

          let match = null;
          cfg.presets.forEach((p, i) => { const on = Object.entries(Object.assign({}, BASE, p.set)).every(([k, v]) => P[k] === v); presetButtons[i].setAttribute('aria-pressed', String(on)); if (on) match = p; });
          if (match) {
            const row = (n, a, b) => el('tr', {}, el('th', { scope: 'row' }, n), el('td', {}, a), el('td', {}, b));
            const pp = match.paper;
            paper.replaceChildren(el('h3', {}, 'Compared with ' + match.fig), el('table', {},
              el('thead', {}, el('tr', {}, el('th', {}, ''), el('th', {}, 'Paper'), el('th', {}, 'Here'))),
              el('tbody', {}, row('Surface pressure*', signed(pp[0]) + ' hPa', signed(q.dpsPaper) + ' hPa'), row('Peak vorticity', signed(pp[1], 1) + ' f', signed(z, 1) + ' f'), row('Surface wind', pp[2] + ' m/s', Math.abs(q.vs).toFixed(0) + ' m/s'))),
              el('p', {}, '* Both use an air density of 1 kg/m³. The figure at the top of the page uses a realistic surface density, so it is about 15% larger.'),
              el('p', {}, 'The published values were found by an iterative method in 1985. Stopping that method after about 1,500 steps gives the published winds, so the remaining differences probably come from it not having fully settled.'));
          } else paper.replaceChildren(el('h3', {}, 'Compared with the paper'), el('p', {}, 'Choose one of the figure buttons to compare these numbers with the published ones.'));
        }
        redraw = () => update();
        new ResizeObserver(() => update()).observe(viewBox);
        matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => update());
        new MutationObserver(() => update()).observe(document.documentElement, { attributeFilter: ['data-theme'] });
      }
    });
  };
})();
