(function () {
  'use strict';
  const { colours, rgb, setup, heat, arrow, halo, chart, clock, stat, signed, questions, DAY } = WaveKit;
  const around = lat => PVWaves.circumference(lat) / 1e3;   // km
  const BASE = { shape: 'wave', lam: around(45) / 6, U: 15, amp: 500, lat: 45, Ld: '0' };
  const XW = 12000e3, YW = 5000e3, LOOP = 48000e3;     // map width and height; length of the periodic channel used for the bump
  let redraw = () => {};
  PVSite.registerTab({
    id: 'rossby', title: 'Rossby waves', onShow: () => redraw(),
    mount(panel, { el, ui, store }) {
      const s0 = store.get('rossby') || {}, P = {}, V = { follow: false, wind: true, next: true };
      for (const k in BASE) P[k] = typeof s0[k] === typeof BASE[k] ? s0[k] : BASE[k];
      const ctl = {}; let M = null;
      const change = again => { M = null; store.set('rossby', P); again ? clk.restart() : clk.kick(); };
      // Keep the wavelength exactly on a whole wavenumber when it is within a slider step of one
      const LMIN = 2000, LMAX = 12000, snap = v => { const m = Math.round(around(P.lat) / v), w = m && around(P.lat) / m; return m && Math.abs(w - v) <= 5 ? w : v; };
      const whole = () => { const m = around(P.lat) / P.lam; return Math.abs(m - Math.round(m)) < 1e-6 ? Math.round(m) : 0; };
      const waves = () => [Math.ceil(around(P.lat) / LMAX), Math.floor(around(P.lat) / LMIN)];
      const setLam = v => { P.lam = Math.max(LMIN, Math.min(LMAX, v)); ctl.lam.set(P.lam); marks(); };
      const step = d => { const m = around(P.lat) / P.lam, w = whole(), [lo, hi] = waves(), n = w ? w + d : d > 0 ? Math.ceil(m) : Math.floor(m); setLam(around(P.lat) / Math.max(lo, Math.min(hi, n))); change(true); };
      const slider = (k, label, min, max, step, format, again) => (ctl[k] = ui.slider({ label, min, max, step, value: P[k], format, onInput: v => { P[k] = v; change(again); } })).node;
      const show = (k, label) => ui.toggle({ label, value: V[k], onInput: v => { V[k] = v; clk.kick(); } }).node;
      const km = v => v.toLocaleString('en-GB') + ' km';

      function model() {
        const beta = PVWaves.beta(P.lat), Ld = +P.Ld ? P.Ld * 1e3 : Infinity, A = P.amp * 1e3, modes = [];
        const add = (k, a) => { const r = PVWaves.rossby({ k, Ld, U: P.U, beta }); modes.push({ k, a, c: r.cRel, K2: r.K2 }); };
        if (P.shape === 'wave') add(2 * Math.PI / (P.lam * 1e3), A);
        else {                                          // Gaussian bump about half a wavelength wide, as a Fourier series (without its tiny mean)
          const s = P.lam * 1e3 / 6, dk = 2 * Math.PI / LOOP;
          for (let n = 1; n < 160; n++) { const k = n * dk, a = 2 * A * s * Math.sqrt(2 * Math.PI) / LOOP * Math.exp(-k * k * s * s / 2); if (a > A * 1e-5) add(k, a); }
        }
        const main = PVWaves.rossby({ k: 2 * Math.PI / (P.lam * 1e3), Ld, U: P.U, beta });
        return { beta, A, modes, main, vRef: beta * A / main.K2 * 2 * Math.PI / (P.lam * 1e3) };
      }
      // displacement and northward wind; x is measured in the air that moves with U
      const at = (x, t) => { let e = 0, v = 0; for (const m of M.modes) { const q = m.k * (x - m.c * t), c = m.a * Math.cos(q), b = M.beta / m.K2; e += c; v -= b * m.k * m.a * Math.sin(q); } return { e, v }; };

      const canvas = el('canvas', { role: 'img', 'aria-label': 'Map of PV contours, PV anomalies and the winds they induce' }), c1 = el('canvas', { role: 'img', 'aria-label': 'PV anomaly and northward wind along the centre of the channel' });
      const st = { rel: stat('Pattern speed relative to the air'), c: stat('Pattern speed over the ground'), cg: stat('Group speed over the ground'), s: stat('Stationary wavelength') };
      const clk = clock({ panel, daysPerSecond: 0.6, end: 12 * DAY, draw });
      const note = el('p', { class: 'warn', hidden: true });
      const sw = (t, k, c = '') => el('span', { class: c, style: '--k:' + k }, t);
      const view = el('div', { class: 'view' }, el('h2', {}, 'Why does a kink in the PV contours move west?'),
        el('p', {}, 'PV increases towards the pole. Push a PV contour north and low PV arrives there, which is an anticyclonic anomaly. Push it south and you get a cyclonic one. Each anomaly induces winds on its neighbours, and those winds push the contours next door.'),
        el('dl', { class: 'stats' }, ...Object.values(st).map(s => s.n)), note, el('div', { class: 'plot' }, canvas),
        el('div', { class: 'key' }, sw('Cyclonic PV anomaly', 'var(--cyc)', 'sw'), sw('Anticyclonic PV anomaly', 'var(--anti)', 'sw'), sw('PV contour', '2px solid var(--ink)'), sw('The middle contour 12 hours later', '2px dashed var(--accent)'), sw('Air parcels', 'var(--accent)', 'sw')), el('div', { class: 'plot' }, c1));
      // Marks under the wavelength slider, one for each whole number of waves round the latitude circle
      const ticks = el('div', { class: 'ticks', 'aria-hidden': 'true' }), wnOut = el('output', { 'aria-live': 'polite' }), latOut = el('p', { class: 'fine' });
      const button = (text, name, f) => el('button', { type: 'button', 'aria-label': name, on: { click: f } }, text);
      const less = button('−', 'One wave fewer round the latitude circle', () => step(-1)), more = button('+', 'One wave more round the latitude circle', () => step(1));
      const still = button('', 'Set the westerly wind that makes this wave stationary', () => { P.U = model().main.stationaryU; ctl.U.set(P.U); change(true); }); still.className = 'still'; still.removeAttribute('aria-label');
      function marks() {
        const [lo, hi] = waves(), w = whole(), out = []; let last = Infinity;
        for (let m = lo; m <= hi; m++) {
          const x = (around(P.lat) / m - LMIN) / (LMAX - LMIN), text = last - x > 0.06 || m === w; if (text) last = x;
          out.push(el('i', { class: m === w ? 'on' : '', style: `left:calc(8px + (100% - 16px) * ${x})` }, text ? String(m) : ''));
        }
        ticks.replaceChildren(...out); less.disabled = around(P.lat) / P.lam <= lo + 1e-6; more.disabled = around(P.lat) / P.lam >= hi - 1e-6;
        wnOut.textContent = 'Wavenumber ' + (w || (around(P.lat) / P.lam).toFixed(1));
        latOut.textContent = `f = ${(PVWaves.coriolis(P.lat) * 1e4).toFixed(2)} × 10⁻⁴ s⁻¹, β = ${(PVWaves.beta(P.lat) * 1e11).toFixed(2)} × 10⁻¹¹ m⁻¹ s⁻¹`;
      }
      const controls = el('div', { class: 'controls' }, clk.node,
        (ctl.shape = ui.select({ label: 'Starting shape', value: P.shape, options: [['wave', 'Endless wave'], ['bump', 'One northward bump']], onInput: v => { P.shape = v; P.lam = around(P.lat) / Math.max(waves()[0], Math.round(around(P.lat) / (v === 'bump' ? 4000 : 4700))); P.Ld = v === 'bump' ? '2000' : BASE.Ld; ctl.lam.set(P.lam); ctl.Ld.set(P.Ld); marks(); change(true); } })).node,
        el('div', { class: 'wn' }, (ctl.lam = ui.slider({ label: 'Wavelength', min: LMIN, max: LMAX, step: 10, value: P.lam, format: km, onInput: v => { P.lam = snap(v); marks(); change(true); } })).node, ticks,
          el('div', { class: 'wnstep' }, less, wnOut, more)),
        (ctl.lat = ui.slider({ label: 'Central latitude', min: 20, max: 75, step: 1, value: P.lat, format: v => v + '°', onInput: v => { const m = whole(); P.lat = v; if (m) { const [lo, hi] = waves(); setLam(around(v) / Math.max(lo, Math.min(hi, m))); } marks(); change(); } })).node, latOut,
        slider('U', 'Westerly wind', 0, 80, 0.1, v => v.toFixed(1) + ' m/s'), still, slider('amp', 'Displacement of the contours', 100, 800, 50, km),
        el('fieldset', {}, el('legend', {}, 'Show'), show('follow', 'Move with the westerly wind'), show('wind', 'Winds induced by the anomalies'), show('next', 'The middle contour 12 hours later')),
        el('details', {}, el('summary', {}, 'More settings'), (ctl.Ld = ui.select({ label: 'Rossby radius', value: P.Ld, options: [['0', 'Infinite (barotropic)'], ['2000', '2,000 km'], ['1000', '1,000 km'], ['700', '700 km']], onInput: v => { P.Ld = v; change(); } })).node,
          el('div', { class: 'presets' }, el('button', { type: 'button', on: { click: () => { Object.assign(P, BASE); for (const k in ctl) ctl[k].set(P[k]); marks(); change(true); } } }, 'Reset settings'))));
      panel.append(el('div', { class: 'tool' }, controls, view), el('div', { class: 'notes' },
        questions([
          ['Pause the wave. Find an anticyclonic (blue) anomaly and look at the wind just to its west. Which way does it push the contour there, and where will the crest be next?', 'The wind on the west side of an anticyclone in the northern hemisphere blows north. It lifts the contour there, so the crest is rebuilt further west. On the east side the wind blows south and pulls the contour back down. The pattern moves west relative to the air.'],
          ['Tick “Move with the westerly wind” and follow the marked parcels. Do they travel with the crests?', 'No. In this frame the parcels only move north and south, and come back to where they began. Only the pattern moves west. The wave passes from parcel to parcel through the wind each anomaly induces.'],
          ['Make the wave stand still over the ground. Then make it longer. Which way does it go, and why?', 'Press “Make this wave stationary”, which sets the westerly wind to β / (k² + 1/L²), or set the wavelength to the stationary value above the map. A longer wave has broader anomalies, which induce stronger winds for the same displacement, so it moves west faster than the westerlies carry it east.'],
          ['Choose “One northward bump” and let it run. What appears to the east of the bump, and what does that mean for weather downstream?', 'New troughs and ridges form to the east, one after another. The longer waves are left behind to the west, but the energy travels east at the group speed, faster than the crests. This is downstream development.']]),
        el('div', {}, el('h3', {}, 'What is being calculated'),
          el('p', {}, 'Quasi-geostrophic PV is conserved following the air. With a uniform gradient β, a contour displaced north by η leaves a PV anomaly q′ = −βη. Inverting q′ gives the wind, and the wind moves the contours.'),
          el('p', {}, 'The wave does not vary from south to north, so the induced winds blow only north or south. For zonal wavenumber k, westerly wind U and Rossby radius L, the pattern moves at c = U − β / (k² + 1/L²). With an infinite Rossby radius this is c = U − β / k². The group speed is how fast a packet of such waves, and its energy, travels.'),
          el('p', {}, 'The numbers under the wavelength slider are zonal wavenumbers: how many whole waves fit round the globe at the central latitude. Only whole numbers join up with themselves. The central latitude sets β, the Coriolis parameter f and the length of the latitude circle.'),
          el('p', {}, 'The theory is linear, so the contours never overturn. Displacements are drawn at the size you choose even where real waves would break. The bump starts with a Rossby radius of 2,000 km, so that its winds fade with distance.'),
          el('p', {}, 'The picture is an animated version of Fig. 17 in Hoskins, McIntyre and Robertson (1985). Their section 6(a) gives the argument in words.'))));

      marks();
      function draw(t) {
        if (!M) M = model();
        still.textContent = `Make this wave stationary (${M.main.stationaryU.toFixed(1)} m/s)`; still.setAttribute('aria-pressed', String(Math.abs(M.main.c) < 0.05));
        const C = colours(), { c, w, h } = setup(canvas, Math.max(250, Math.min(480, canvas.clientWidth * 0.5))), m = { l: 8, r: 8, t: 8, b: 40 }, pw = w - m.l - m.r, ph = h - m.t - m.b;
        const x0 = P.shape === 'bump' ? -4500e3 : 0, drift = x0 + (V.follow ? 0 : P.U * t), X = x => m.l + pw * (x / XW + 0.5), Y = y => m.t + ph * (0.5 - y / YW);
        const n = 200, line = Array.from({ length: n + 1 }, (_, i) => at((i / n - 0.5) * XW - drift, t));
        const pick = u => line[Math.min(n, Math.round(u * n))];
        heat(c, m.l, m.t, pw, ph, 160, 1, u => -pick(u).e / M.A, C.cyc, C.anti);
        c.save(); c.beginPath(); c.rect(m.l, m.t, pw, ph); c.clip();
        for (let y0 = -3000e3; y0 <= 3000e3; y0 += 500e3) {
          c.strokeStyle = rgb(C.ink, y0 ? 0.55 : 1); c.lineWidth = y0 ? 1 : 2.6; c.beginPath();
          line.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](m.l + pw * i / n, Y(y0 + q.e))); c.stroke();
        }
        if (V.next) {
          const t2 = t + DAY / 2, d2 = x0 + (V.follow ? 0 : P.U * t2); c.strokeStyle = rgb(C.accent); c.lineWidth = 2; c.setLineDash([7, 5]); c.beginPath();
          for (let i = 0; i <= n; i++) c[i ? 'lineTo' : 'moveTo'](m.l + pw * i / n, Y(at((i / n - 0.5) * XW - d2, t2).e)); c.stroke(); c.setLineDash([]);
        }
        if (V.wind) {
          c.strokeStyle = rgb(C.ink); c.lineWidth = 1.5; const nx = Math.max(10, Math.round(pw / 42)), sc = 30 / M.vRef;
          for (let i = 0; i < nx; i++) for (let y = -2000e3; y <= 2000e3; y += 800e3) {
            const u = (i + 0.5) / nx, q = pick(u), dy = -q.v * sc;
            if (Math.abs(dy) > 4) arrow(c, m.l + u * pw, Y(y) - dy / 2, m.l + u * pw, Y(y) + dy / 2);
          }
        }
        c.fillStyle = rgb(C.accent); c.strokeStyle = rgb(C.plot); c.lineWidth = 1.5;
        for (let i = 0; i < 8; i++) {                    // parcels that began on the middle contour
          const span = XW * 1.05, x = ((((i + 0.5) / 8 * span + drift) % span) + span) % span - span / 2; c.beginPath(); c.arc(X(x), Y(at(x - drift, t).e), 5, 0, 7); c.fill(); c.stroke();
        }
        halo(c, 'High PV (north)', m.l + 10, m.t + 14, { align: 'left', bold: true }); halo(c, 'Low PV (south)', m.l + 10, m.t + ph - 14, { align: 'left', bold: true });
        halo(c, `Day ${(t / DAY).toFixed(1)}`, m.l + pw - 10, m.t + 14, { align: 'right', bold: true });
        c.restore(); c.strokeStyle = rgb(C.ink); c.lineWidth = 1; c.strokeRect(m.l, m.t, pw, ph);
        const bar = pw * 2000e3 / XW; c.beginPath(); c.moveTo(m.l, h - 24); c.lineTo(m.l + bar, h - 24); c.lineWidth = 2; c.stroke(); halo(c, '2,000 km', m.l + bar + 8, h - 24, { align: 'left' });
        if (P.U && !V.follow && w > 420) { c.strokeStyle = rgb(C.ink); c.lineWidth = 2; arrow(c, w - 200, h - 24, w - 160, h - 24, 7); halo(c, `Westerly wind ${P.U.toFixed(P.U % 1 ? 1 : 0)} m/s`, w - 152, h - 24, { align: 'left' }); }

        const xk = i => (i / n - 0.5) * XW / 1e3, vm = Math.max(M.vRef, ...line.map(q => Math.abs(q.v))), narrow = w < 480;
        chart(c1, { title: `PV anomaly and northward wind (strongest wind ${Math.max(...line.map(q => Math.abs(q.v))).toFixed(1)} m/s)`.slice(0, narrow ? 30 : 99), x: [-6000, 6000], y: [-1.1, 1.1], xt: narrow ? [-4000, 0, 4000] : [-4000, -2000, 0, 2000, 4000], yt: [-1, 0, 1], yfmt: v => signed(v), xl: narrow ? 'Distance east (km), curves scaled' : 'Distance east (km), each curve scaled by its maximum',
          series: [{ pts: line.map((q, i) => [xk(i), -q.e / M.A]), col: C.accent }, { pts: line.map((q, i) => [xk(i), q.v / vm]), dash: [7, 4] }] });
        const r = M.main, spd = v => `${Math.abs(v).toFixed(1)} m/s ${Math.abs(v) < 0.05 ? '' : v < 0 ? 'west' : 'east'}`;
        st.rel.d.textContent = spd(r.cRel); st.c.d.textContent = Math.abs(r.c) < 0.15 ? 'Stationary' : spd(r.c); st.cg.d.textContent = spd(r.cg); st.s.d.textContent = r.stationary ? (Math.round(r.stationary / 1e4) * 10).toLocaleString('en-GB') + ' km' : 'None';
        note.hidden = P.shape === 'wave'; note.textContent = 'A bump is many waves added together. These speeds are for the wavelength on the slider.';
      }
      view.append(el('div', { class: 'key' }, sw('PV anomaly', '2px solid var(--accent)'), sw('Northward wind', '2px dashed var(--ink)')));
      redraw = () => clk.kick(); new ResizeObserver(() => clk.kick()).observe(view);
    }
  });
})();
