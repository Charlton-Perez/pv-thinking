// node tests/waves.test.js
const assert = require('assert'), W = require('../js/solver-waves.js');
const near = (a, b, tol, msg) => assert(Math.abs(a - b) <= tol, `${msg}: ${a} against ${b}`);
const N = 0.01, f = 1e-4, H = 1e4, DU = 30, LR = N * H / f, unit = f * (DU / H) / N;   // growth in units of f Lambda / N

// 1. Closed-form Eady dispersion relation, across the unstable range and past the cutoff
const exact = mu => { const g = (1 / Math.tanh(mu / 2) - mu / 2) * (mu / 2 - Math.tanh(mu / 2)); return g > 0 ? Math.sqrt(g) : 0; };
let worst = 0, best = [0, 0], last = 0;
for (let mu = 0.02; mu < 5; mu += 0.0005) {
  const s = W.eady({ k: mu / LR, DU, N, f, H }).sigma / unit;
  if (Math.abs(mu - W.CUTOFF) > 1e-3) worst = Math.max(worst, Math.abs(s - exact(mu)));
  if (s > best[1]) best = [mu, s]; if (s > 0) last = mu;
}
console.log('largest difference from analytic growth rate', worst.toExponential(1), 'x f*shear/N'); assert(worst < 1e-6);
console.log(`fastest growth ${best[1].toFixed(4)} at mu = ${best[0].toFixed(3)}; cutoff at mu = ${last.toFixed(3)}`);
near(best[1], 0.3098, 1e-4, 'maximum'); near(best[0], 1.6061, 2e-3, 'fastest wavenumber'); near(last, 2.3994, 1e-3, 'cutoff');

// 2. Independent check: solve psi_zz = m^2 psi by finite differences (none of the cosh/sinh formulas), then find the eigenvalues
function numeric(mu, n = 2000) {
  const h = H / n, m2 = (mu / H) ** 2, k = mu / LR, L = DU / H;
  const solve = (sb, st) => {                       // psi_z = sb at z = 0, st at z = H
    const a = new Float64Array(n + 1).fill(1), b = new Float64Array(n + 1).fill(-2 - h * h * m2), c = new Float64Array(n + 1).fill(1), r = new Float64Array(n + 1);
    c[0] = 2; r[0] = 2 * h * sb; a[n] = 2; r[n] = -2 * h * st;
    for (let i = 1; i <= n; i++) { const w = a[i] / b[i - 1]; b[i] -= w * c[i - 1]; r[i] -= w * r[i - 1]; }
    const x = new Float64Array(n + 1); x[n] = r[n] / b[n]; for (let i = n - 1; i >= 0; i--) x[i] = (r[i] - c[i] * x[i + 1]) / b[i];
    return [x[0], x[n]];
  };
  const e1 = solve(1, 0), e2 = solve(0, 1);         // (d/dt + ikU) psi_z = ik L psi at each boundary: c = eigenvalue of M
  const M = [[-L * e1[0], -L * e2[0]], [-L * e1[1], DU - L * e2[1]]];
  const tr = M[0][0] + M[1][1], det = M[0][0] * M[1][1] - M[0][1] * M[1][0], disc = tr * tr / 4 - det;
  if (disc < 0) near(tr / 2, DU / 2, 0.01, 'locked waves move at half the lid wind when the ground wind is zero');
  return disc < 0 ? k * Math.sqrt(-disc) / unit : 0;
}
for (const mu of [0.3, 0.8, 1.2, 1.6061, 2, 2.3, 2.38, 2.42, 3, 4.5]) {
  const s = W.eady({ k: mu / LR, DU, N, f, H }).sigma / unit, q = numeric(mu);
  console.log(`mu ${mu}: tool ${s.toFixed(4)}, finite differences ${q.toFixed(4)}`); near(s, q, 1e-3, 'finite differences');
}

// 3. The exact time solution against step-by-step integration of the amplitude and phase equations
for (const [mu, delta0, p0] of [[1.6061, 1, 1], [0.7, -2, 0.4], [3, 0.5, 2], [2.3, -1.2, 1]]) {
  const k = mu / LR, w = W.eady({ k, DU, N, f, H }), a = k * w.interaction, d = k * w.top;
  const F = ([b, p, D]) => [a * p * Math.sin(D), a * b * Math.sin(D), -2 * d + a * (b / p + p / b) * Math.cos(D)];
  let y = [1, p0, delta0]; const dt = 20, n = 5 * 86400 / dt, add = (u, v, s) => u.map((x, i) => x + s * v[i]);
  for (let i = 0; i < n; i++) { const q1 = F(y), q2 = F(add(y, q1, dt / 2)), q3 = F(add(y, q2, dt / 2)), q4 = F(add(y, q3, dt)); y = y.map((x, j) => x + dt * (q1[j] + 2 * q2[j] + 2 * q3[j] + q4[j]) / 6); }
  const e = w.at(n * dt, { b0: 1, p0, delta0 });
  near(e.b / y[0], 1, 1e-6, 'bottom amplitude'); near(e.p / y[1], 1, 1e-6, 'top amplitude'); near(Math.cos(e.delta - y[2]), 1, 1e-9, 'phase');
  if (w.locked && mu !== 2.3) near(w.at(40 * 86400, { b0: 1, p0, delta0 }).delta, w.locked, 1e-3, 'locks');
}
const fast = W.eady({ k: W.FASTEST / LR, DU, N, f, H });
console.log(`fastest wave: locks at ${(fast.locked * 180 / Math.PI).toFixed(1)} degrees, grows ${(fast.sigma * 86400).toFixed(2)} per day`);
// Hoskins, McIntyre and Robertson (1985, p. 923): phase shifts of 0.37 wavelength in PV and 0.25 in northward wind
near(fast.locked / (2 * Math.PI), 0.37, 0.005, 'published PV phase shift');
{ const e = fast.locked, c = [fast.fromB(H), fast.fromP(H)], g = [fast.fromB(0), fast.fromP(0)], ph = ([b, p]) => Math.atan2(p * Math.sin(e), b + p * Math.cos(e));
  const wind = (ph(c) - ph(g)) / (2 * Math.PI); console.log('wind phase shift', (((wind % 1) + 1) % 1).toFixed(3), 'wavelengths (0.25 published)'); near(((wind % 1) + 1) % 1, 0.25, 0.01, 'published wind phase shift'); }
near(fast.at(0, { delta0: fast.locked }).rate, fast.sigma, 1e-12, 'growth when locked');
near(fast.at(0, { delta0: -fast.locked }).rate, -fast.sigma, 1e-12, 'decay when reversed');

// The pure decaying mode: matches the time solution while rounding is still negligible, for several wavelengths
for (const mu of [0.5, 1, 1.6061, 2.2]) {
  const w = W.eady({ k: mu / LR, DU, N, f, H }), day = 86400;
  for (const d of [0, 1, 3]) { const a = w.decaying(d * day), e = w.at(d * day, { delta0: -w.locked }); near(a.b / e.b, 1, 1e-6, 'decaying size'); near(a.delta, e.delta, 1e-6, 'decaying phase'); near(a.rate, e.rate, 1e-9, 'decay rate'); near(a.eb, e.eb, 1e-6, 'decaying wave moves with the mid-level wind'); }
}
assert(W.eady({ k: 3 / LR, DU, N, f, H }).decaying === null, 'short waves have no decaying mode');

// 4. Rossby wave: step q'_t = -U q'_x - beta v' on a grid, inverting q' numerically, and measure the phase speed
{
  const b = W.beta(45), U = 15, lam = 6e6, k = 2 * Math.PI / lam, l = 0, Ld = 2e6, n = 256, dx = lam / n, F = l * l + 1 / Ld ** 2;
  const invert = q => {                             // cyclic (d2/dx2 - F) psi = q by its Green's function
    const r = 1 + F * dx * dx / 2, s = r - Math.sqrt(r * r - 1), A = -dx * dx / (1 / s - s);
    return q.map((_, i) => { let t = 0; for (let j = 0; j < n; j++) t += (s ** j + s ** (n - j)) * q[(i + j) % n]; return A * t / (1 - s ** n); });
  };
  const ddx = v => v.map((_, i) => (v[(i + 1) % n] - v[(i + n - 1) % n]) / (2 * dx));
  const rhs = q => { const v = ddx(invert(q)), g = ddx(q); return q.map((_, i) => -U * g[i] - b * v[i]); };
  let q = Array.from({ length: n }, (_, i) => Math.cos(k * i * dx)); const dt = 900, T = 86400;
  for (let t = 0; t < T; t += dt) { const a = rhs(q), c = rhs(q.map((x, i) => x + dt / 2 * a[i])), d = rhs(q.map((x, i) => x + dt / 2 * c[i])), e = rhs(q.map((x, i) => x + dt * d[i])); q = q.map((x, i) => x + dt * (a[i] + 2 * c[i] + 2 * d[i] + e[i]) / 6); }
  let C = 0, S = 0; q.forEach((x, i) => { C += x * Math.cos(k * i * dx); S += x * Math.sin(k * i * dx); });
  const measured = Math.atan2(S, C) / k / T, r = W.rossby({ k, l, Ld, U, beta: b });
  console.log(`Rossby phase speed: tool ${r.c.toFixed(3)} m/s, simulated ${measured.toFixed(3)} m/s`); near(measured, r.c, 0.02, 'phase speed');
  const e = 1e-10, w = kk => kk * W.rossby({ k: kk, l, Ld, U, beta: b }).c; near((w(k + e) - w(k - e)) / (2 * e), r.cg, 1e-3, 'group speed');
  near(W.rossby({ k: 2 * Math.PI / W.rossby({ k, l, Ld: Infinity, U, beta: b }).stationary, l, U, beta: b }).c, 0, 1e-9, 'stationary wave');
}
// 5. The stationary button and the wavenumber marks
for (const lat of [20, 45, 60, 75]) for (const m of [3, 6, 9]) for (const Ld of [Infinity, 1e6]) {
  const k = 2 * Math.PI * m / W.circumference(lat), b = W.beta(lat), U = W.rossby({ k, Ld, beta: b }).stationaryU;
  near(W.rossby({ k, Ld, U, beta: b }).c, 0, 1e-9, 'stationary wind'); if (Ld === Infinity) near(W.rossby({ k, U, beta: b }).stationary * m, W.circumference(lat), 1, 'whole waves fit the circle');
  if (Ld === Infinity) near(U, 2 * 7.2921e-5 * 6.371e6 * Math.cos(lat * Math.PI / 180) ** 3 / m ** 2, 1e-6, '2 Omega a cos^3(lat) / m^2');
}
console.log('all wave checks pass');
