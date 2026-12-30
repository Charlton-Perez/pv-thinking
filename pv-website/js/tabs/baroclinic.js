(function () {
  'use strict';
  const { colours, rgb, setup, heat, arrow, halo, chart, clock, stat, signed, questions, DAY } = WaveKit;
  const BASE = { lam: 3950, DU: 30, delta: 60, ratio: 1, N: 1, H: 10, lat: 43, pure: false };
  const XW = 8000e3, LONGEST = 20, RAD = Math.PI / 180;
  const PRE = [['Fastest growth', { lam: 3950, delta: 133 }], ['Phase as in Fig. 18', { lam: 2900, delta: 70 }], ['Too short to lock', { lam: 2200, delta: 60 }], ['Leaning the wrong way', { lam: 3950, delta: -130 }], ['Pure decay', { lam: 3950, pure: true }], ['Very long wave', { lam: 9000, delta: 60 }]];
  let redraw = () => {};
  PVSite.registerTab({
    id: 'baroclinic', title: 'Baroclinic growth', onShow: () => redraw(),
    mount(panel, { el, ui, store }) {
      const s0 = store.get('baroclinic') || {}, P = {}; let from = 'both', follow = false, E = null; const ctl = {};
      for (const k in BASE) P[k] = typeof s0[k] === typeof BASE[k] ? s0[k] : BASE[k];
      const change = () => { E = null; store.set('baroclinic', P); clk.restart(); };
      const slider = (k, label, min, max, step, format) => (ctl[k] = ui.slider({ label, min, max, step, value: P[k], format, onInput: v => { P[k] = v; if (k === 'delta' || k === 'ratio') P.pure = false; change(); } })).node;
      const km = v => Math.round(v).toLocaleString('en-GB') + ' km';
      const canvas = el('canvas', { role: 'img', 'aria-label': 'West to east cross-section of two boundary waves and the wind they induce' });
      const cs = ['Growth rate against wavelength', 'Phase difference against time', 'Amplitude of each wave against time'].map(t => el('canvas', { role: 'img', 'aria-label': t }));
      const st = { d: stat('Upper wave sits'), r: stat('Growth rate now'), l: stat('Locks at'), s: stat('Growth rate once locked'), c: stat('Speed once locked') };
      const clk = clock({ panel, daysPerSecond: () => Math.max(0.35, Math.min(1.5, model().end / 8)), end: () => model().end * DAY, draw });
      const say = el('p', { class: 'warn', style: 'min-height:6em' }), sw = (t, k) => el('span', { class: 'sw', style: '--k:' + k }, t);
      const buttons = PRE.map(([t, set]) => el('button', { type: 'button', on: { click: () => { Object.assign(P, BASE, set); for (const k in ctl) ctl[k].set(P[k]); change(); } } }, t));
      const view = el('div', { class: 'view' }, el('h2', {}, 'How do two waves that cannot grow alone make a storm together?'),
        el('p', {}, 'This is the Eady model: a warm-air wave on the ground and a PV wave at the tropopause, in westerlies that are zero at the ground and strengthen steadily with height. Relative to the air around it, the upper wave travels west and the lower wave travels east. If they hold each other in step, each one’s wind feeds the other. In the words of Hoskins, McIntyre and Robertson (1985), “the induced velocity field of each Rossby wave keeps the other in step, and makes the other grow”.'),
        el('dl', { class: 'stats' }, ...Object.values(st).map(s => s.n)), say, el('div', { class: 'plot' }, canvas),
        el('div', { class: 'key' }, sw('Cyclonic: warm ground, or cold air at the lid (lowered tropopause)', 'var(--cyc)'), sw('Anticyclonic: the opposite', 'var(--anti)'), sw('Wind towards the pole', 'var(--north)'), sw('Wind towards the equator', 'var(--south)'), el('span', { style: '--k:2px solid var(--ink)' }, 'Height of the tropopause (top) and temperature at the ground (bottom)')),
        el('div', { class: 'trio' }, ...cs));
      const controls = el('div', { class: 'controls' }, clk.node, el('div', { class: 'presets' }, ...buttons),
        slider('lam', 'Wavelength', 1500, 12000, 50, km), slider('DU', 'Wind shear, bottom to top', 5, 60, 1, v => v + ' m/s'),
        slider('delta', 'Starting phase: upper wave to the west', -180, 180, 1, v => signed(v) + '°'), slider('ratio', 'Starting size, upper ÷ lower', 0.2, 5, 0.1, v => v.toFixed(1)),
        ui.select({ label: 'Show the wind induced by', value: from, options: [['both', 'Both waves'], ['upper', 'The upper wave only'], ['lower', 'The lower wave only']], onInput: v => { from = v; clk.kick(); } }).node,
        ui.toggle({ label: 'Move with the wind halfway up', value: follow, onInput: v => { follow = v; clk.kick(); } }).node,
        el('details', {}, el('summary', {}, 'More settings'), slider('N', 'Static stability, N', 0.5, 2, 0.05, v => v.toFixed(2) + ' × 10⁻² s⁻¹'), slider('H', 'Height of the lid', 6, 14, 0.5, v => v.toFixed(1) + ' km'), slider('lat', 'Latitude', 25, 75, 1, v => v + '°')));
      panel.append(el('div', { class: 'tool' }, controls, view), el('div', { class: 'notes' },
        questions([
          ['Choose “Fastest growth” and show the wind from the upper wave only. Where on the ground does it blow towards the pole, compared with the warm (red) air there?', 'The poleward wind from the upper wave reaches the ground partly on top of the warm air. It brings more warm air north, so the warm anomaly gets warmer. The lower wave does the same for the upper one. That is mutual growth, and it needs the upper wave to sit to the west.'],
          ['Choose “Leaning the wrong way”. Why do the waves shrink first, and what rescues them? Then choose “Pure decay”. What is different?', 'With the upper wave to the east, each wave’s wind weakens the other. But the pair is not quite locked at that angle, so the phase drifts until the upper wave is to the west. After that the waves grow. A westward tilt with height is where almost every start ends up, as long as the wave is long enough to lock. “Pure decay” starts at the one phase, exactly opposite to the growing one, where the pair does lock while leaning east, so nothing turns it round. Any small nudge would let the growing pattern in, so in the real atmosphere pure decay would not last.'],
          ['Shorten the wavelength until growth stops. What goes wrong? Then change the shear. Does the cutoff wavelength move?', 'Short waves travel slowly through the air, and their winds fade before reaching the other level. The shear carries them past each other. The cutoff does not move with shear, because every speed in the problem scales with the shear. It depends on the depth and on N/f. Changing the shear only changes how fast things happen.']]),
        el('div', {}, el('h3', {}, 'What is being calculated'),
          el('p', {}, 'Shear, stability N and Coriolis parameter f are uniform and there is no PV anomaly in the interior. All the PV sits in the temperature at the ground and at a rigid lid, which stands in for the tropopause. The waves do not vary from south to north.'),
          el('p', {}, 'The mean wind is zero at the ground and increases steadily to its full value at the lid. The picture is fixed to the ground, so the locked waves drift east at the wind speed halfway up. Adding the same wind at every level would change that drift, but not the growth, the tilt or the cutoff.'),
          el('p', {}, 'With µ = 2πNH / (f × wavelength), the locked growth rate is (f/N)(shear) × √[(coth µ/2 − µ/2)(µ/2 − tanh µ/2)]. It peaks at 0.31 (f/N)(shear) when µ = 1.61, and is zero for µ above 2.40.'),
          el('p', {}, 'Colours and curves are drawn on one scale through each run, so you see the waves grow or fade. A growing run stops when the larger wave reaches 10 times its starting size. Real waves would then break, which this linear model leaves out. If the waves shrink to less than half first, the run stops when they are back to their starting size. Pure decay stops at a tenth. The heights of the curves are not to scale.'),
          el('p', {}, 'Hoskins, McIntyre and Robertson quote a phase shift of 0.37 of a wavelength for the fastest-growing Eady wave. This tool gives the same. Their Fig. 18 draws the case with a shift below a quarter of a wavelength, where the waves help each other to propagate. Above a quarter, they hinder each other.')),
        el('div', {}, el('h3', {}, 'Further reading'),
          el('p', {}, el('a', { href: 'https://doi.org/10.1002/qj.200413059610' }, 'Heifetz, Bishop, Hoskins and Methven (2004)'), ', The counter-propagating Rossby-wave perspective on baroclinic instability. I: Mathematical basis.'),
          el('p', {}, el('a', { href: 'https://doi.org/10.1002/qj.49711147002' }, 'Hoskins, McIntyre and Robertson (1985)'), ', On the use and significance of isentropic potential vorticity maps. Section 6(b) and Fig. 18.'))));

      function model() {
        if (E) return E;
        const f = 2 * 7.2921e-5 * Math.sin(P.lat * RAD), N = P.N * 0.01, H = P.H * 1e3, k = 2 * Math.PI / (P.lam * 1e3), base = { DU: P.DU, N, f, H }, w = PVWaves.eady({ k, ...base });
        // Pure decay: hold the exact decaying phase whatever the other settings, as long as the wave is long enough to have one
        if (P.pure && !w.decaying) P.pure = false;
        if (P.pure) { P.delta = -w.locked / RAD; ctl.delta.set(P.delta); }
        const init = { b0: 1, p0: P.ratio, delta0: P.delta * RAD }, size = q => Math.max(q.b, q.p), s0 = Math.max(1, P.ratio), at = P.pure ? w.decaying : t => w.at(t, init);
        // One fixed picture scale per run, set by the largest size in it. A growing run ends at 10 times the starting size. A run that first
        // shrinks to less than half ends when the waves are back to their starting size, so that the shrinking is plain to see; one that
        // shrinks less ends at 3 times. Pure decay ends at a tenth.
        let end = w.sigma ? LONGEST : 10, low = s0, goal = 10 * s0, kind = 'grow';
        if (P.pure) { kind = 'decay'; end = Math.min(LONGEST, Math.LN10 / w.sigma / DAY); }
        else if (w.sigma) {
          const shrinks = at(0).rate < 0; if (shrinks) goal = 3 * s0;
          for (let d = 0; d <= LONGEST; d += 0.01) { const z = size(at(d * DAY)); low = Math.min(low, z); if (shrinks && low < s0 / 2) { goal = s0; kind = 'return'; } if (z >= goal) { end = d; break; } }
        }
        const path = Array.from({ length: 401 }, (_, i) => ({ d: end * i / 400, ...at(end * DAY * i / 400) })), full = Math.max(...path.map(size));
        const curve = []; for (let l = 1000; l <= 12000; l += 50) curve.push([l, PVWaves.eady({ k: 2 * Math.PI / (l * 1e3), ...base }).sigma * DAY]);
        const cut = 2 * Math.PI * N * H / (f * PVWaves.CUTOFF) / 1e3, phase = []; let prev = null;
        for (const q of path) { const v = q.delta / RAD; if (prev !== null && Math.abs(v - prev) > 180) phase.push(null); phase.push([q.d, v]); prev = v; }
        return (E = { w, k, H, at, kind, path, curve, cut, phase, end, full, s0, reached: kind === 'decay' || size(path[400]) >= goal * 0.99 });
      }
      function draw(t) {
        model();
        // E.at works in the frame of the mid-level wind; seen from the ground the pattern also drifts east at DU / 2
        const C = colours(), { w: W, k, H } = E, q = E.at(t), turn = a => Math.atan2(Math.sin(a), Math.cos(a)), drift = follow ? 0 : k * P.DU / 2 * t;
        q.eb = turn(q.eb - drift); q.ep = turn(q.ep - drift);
        const b = q.b / E.full, p = q.p / E.full;
        const { c, w, h } = setup(canvas, Math.max(300, Math.min(460, canvas.clientWidth * 0.46))), side = w < 480 ? 56 : 88, m = { l: 44 + side, r: 8, t: 52, b: 92 }, pw = w - m.l - m.r, ph = h - m.t - m.b, band = 44;
        const x = u => (u - 0.5) * XW, uB = from === 'upper' ? 0 : b, uP = from === 'lower' ? 0 : p;
        // v = d(psi)/dx, scaled by the largest value either wave makes alone at its own level
        const ref = Math.abs(W.fromB(0)), gB = z => W.fromB(z) / ref, gP = z => W.fromP(z) / ref, v = (X, z) => -(uB * gB(z) * Math.sin(k * X + q.eb) + uP * gP(z) * Math.sin(k * X + q.ep));
        heat(c, m.l, m.t, pw, ph, 160, 48, (a, s) => { const r = v(x(a), H * (1 - s)); return Math.sign(r) * Math.min(1, Math.round(Math.abs(r) * 12) / 12); }, C.north, C.south, 0.7);
        for (const [y, amp, e] of [[m.t - band, p, q.ep], [m.t + ph, b, q.eb]]) heat(c, m.l, y, pw, band, 200, 1, a => amp * Math.cos(k * x(a) + e), C.cyc, C.anti, 1);
        c.strokeStyle = rgb(C.ink); c.lineWidth = 1; c.strokeRect(m.l, m.t - band, pw, ph + 2 * band); c.lineWidth = 2; c.beginPath(); for (const y of [m.t, m.t + ph]) { c.moveTo(m.l, y); c.lineTo(m.l + pw, y); } c.stroke();
        c.save(); c.beginPath(); c.rect(m.l, m.t - band, pw, ph + 2 * band); c.clip();
        const L = 2 * Math.PI / k, xs = e => { const o = []; for (let n = -8; n <= 8; n++) { const X = -e / k + n * L; if (Math.abs(X) < XW / 2 + L) o.push(X); } return o; }, px = X => m.l + pw * (X / XW + 0.5);
        c.setLineDash([6, 5]); c.lineWidth = 2;           // join each lower cyclonic centre to the upper one within half a wavelength
        for (const X of xs(q.eb)) { c.beginPath(); c.moveTo(px(X), m.t + ph); c.lineTo(px(X - q.delta / k), m.t); c.stroke(); } c.setLineDash([]);
        for (const [e, y, amp, way] of [[q.ep, m.t - band / 2, p, 1], [q.eb, m.t + ph + band / 2, b, -1]]) {
          // the tropopause dips where the upper anomaly is cyclonic; the ground temperature rises where the lower one is
          c.strokeStyle = rgb(C.ink); c.lineWidth = 2; c.beginPath(); for (let i = 0; i <= 200; i++) c[i ? 'lineTo' : 'moveTo'](m.l + pw * i / 200, y + way * amp * 17 * Math.cos(k * x(i / 200) + e)); c.stroke();
          for (const X of xs(e)) { halo(c, '+', px(X), y - way * 12, { bold: true, size: 17 }); halo(c, '−', px(X + L / 2), y + way * 12, { bold: true, size: 17 }); }
        }
        c.restore();
        c.font = '13px "Helvetica Neue",Helvetica,Arial,sans-serif'; c.fillStyle = rgb(C.mute); c.textAlign = 'right'; c.textBaseline = 'middle';
        for (let z = 0; z <= P.H; z += 4) c.fillText(z + ' km', m.l - 6 - side, m.t + ph * (1 - z / P.H));
        const x0 = m.l - side + 4, len = side - 16;        // mean wind: zero at the ground, DU at the lid
        c.strokeStyle = rgb(C.mute); c.lineWidth = 1; c.beginPath(); c.moveTo(x0, m.t); c.lineTo(x0, m.t + ph); c.stroke(); c.lineWidth = 1.5;
        for (let i = 0; i < 6; i++) arrow(c, x0, m.t + ph * i / 6, x0 + len * (1 - i / 6), m.t + ph * i / 6);
        c.beginPath(); c.arc(x0, m.t + ph, 2.5, 0, 7); c.fillStyle = rgb(C.mute); c.fill();
        halo(c, `${P.DU} m/s`, x0, m.t - 14, { align: 'left' }); halo(c, '0 m/s', x0, m.t + ph + 14, { align: 'left' });
        if (side > 60) halo(c, 'Mean wind', x0, m.t + ph + 32, { align: 'left' });
        const y0 = m.t + ph + band; halo(c, 'West', m.l, y0 + 14, { align: 'left' }); halo(c, 'East', m.l + pw, y0 + 14, { align: 'right' });
        const bar = pw * 2000e3 / XW; c.strokeStyle = rgb(C.ink); c.lineWidth = 2; if (w >= 480) { c.beginPath(); c.moveTo(m.l, y0 + 34); c.lineTo(m.l + bar, y0 + 34); c.stroke(); halo(c, '2,000 km', m.l + bar + 8, y0 + 34, { align: 'left' }); }
        halo(c, `Day ${(t / DAY).toFixed(1)}: ${(Math.max(q.b, q.p) / E.s0).toFixed(1)} × starting size`, m.l + pw, y0 + 34, { align: 'right', bold: true });

        const now = q.rate * DAY, s = W.sigma * DAY, top = Math.max(0.4, Math.ceil(Math.max(...E.curve.map(a => a[1])) * 1.15 / 0.4) * 0.4), tick = [0.5, 1, 2, 5].find(a => E.end / a <= 5) || 5, xt = Array.from({ length: Math.floor(E.end / tick + 1e-6) + 1 }, (_, i) => i * tick), day = t / DAY, deg = q.delta / RAD;
        chart(cs[0], { title: 'Locked growth rate (per day)', x: [1000, 12000], y: [0, top], xt: [2000, 6000, 10000], yt: [0, top / 2, top], yfmt: a => a.toFixed(1), xl: 'Wavelength (km)', band: { x: [1000, Math.min(12000, E.cut)], label: 'No growth' }, series: [{ pts: E.curve }], marks: P.pure ? [] : [[P.lam, s]] });
        chart(cs[1], { title: 'Phase: upper wave west (°)', x: [0, E.end], y: [-180, 180], xt, yt: [-180, -90, 0, 90, 180], yfmt: signed, xl: 'Days', hline: W.locked === null || P.pure ? null : W.locked / RAD, series: [{ pts: E.phase }], marks: [[day, deg]] });
        const hi = [1, 2, 3, 4, 5, 10, 15, 20, 30, 40, 50].find(a => a >= E.full * 0.98) || 60;
        chart(cs[2], { title: 'Size of each wave', x: [0, E.end], y: [0, hi], xt, yt: [0, hi / 2, hi], xl: 'Days (solid: upper, dashed: lower)', series: [{ pts: E.path.map(a => [a.d, a.p]) }, { pts: E.path.map(a => [a.d, a.b]), dash: [6, 4] }], marks: [[day, q.p], [day, q.b]] });
        const side1 = Math.abs(deg) < 0.5 || Math.abs(deg) > 179.5 ? '' : deg > 0 ? ' west' : ' east';
        st.d.d.textContent = Math.abs(deg).toFixed(0) + '°' + side1; st.r.d.textContent = signed(now, 2) + ' /day'; st.l.d.textContent = W.locked === null ? 'Never' : (W.locked / RAD).toFixed(0) + (P.pure ? '° east' : '° west');
        st.s.d.textContent = (P.pure ? signed(-s, 2) : s.toFixed(2)) + ' /day'; st.c.d.textContent = W.locked === null ? 'None' : (P.DU / 2).toFixed(1) + ' m/s east';
        const near = W.locked !== null && Math.abs(q.delta - W.locked) < 3 * RAD;
        say.textContent = W.locked === null ? 'No locking: at this wavelength the shear carries the two waves past each other, so they grow and shrink in turn.' : near ? `Phase locked with the upper wave ${(W.locked / RAD / 360).toFixed(2)} of a wavelength to the west, and both waves double in size every ${(Math.LN2 / s).toFixed(1)} days. ${W.top > 0 ? 'Alone, the waves would travel too slowly through the air to stop the shear pulling them apart, so each speeds the other up.' : 'Alone, the waves would travel too fast through the air to stay together, so each slows the other down.'}` : now < 0 ? 'Decaying: the upper wave is on the east side, so each wave’s wind weakens the other.' : 'Growing, but not yet locked: the phase is still drifting towards the dashed line.';
        if (P.pure) say.textContent = `Pure decay: locked with the upper wave ${(W.locked / RAD / 360).toFixed(2)} of a wavelength to the east. Each wave’s wind weakens the other, and both halve in size every ${(Math.LN2 / s).toFixed(1)} days.`;
        if (day >= E.end && E.reached) say.textContent = { grow: 'Full strength. Real waves would soon break, and this linear model no longer applies, so the run stops here.', return: 'The waves shrank, turned round and are now back to their starting size, still growing. The run stops here.', decay: 'The waves are down to a tenth of their starting size and still shrinking. The run stops here.' }[E.kind] + ' Press Play to see it again.';
        PRE.forEach(([, set], i) => buttons[i].setAttribute('aria-pressed', String(set.pure ? P.pure : Object.entries({ ...BASE, ...set }).every(([a, z]) => P[a] === z))));
      }
      redraw = () => clk.kick(); new ResizeObserver(() => clk.kick()).observe(view);
    }
  });
})();
