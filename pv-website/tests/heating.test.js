// Checks on the heated vortex. Run: node tests/heating.test.js
require('../js/solver-heating.js'); require('../js/solver-vortex.js');
const assert = require('assert'), H = PVHeating, near = (a, b, tol, what) => assert(Math.abs(a - b) <= tol, `${what}: ${a} against ${b}`);
const bell = R => r => r < R ? 0.5 * (1 + Math.cos(Math.PI * r / R)) : 0;
const zs = [0, 1500, 3000, 4500, 6000, 7500, 9000, 10000], mid = H.profile(zs, [0, 4, 8, 10, 8, 4, 1, 0]);
const run = (o, hours, dt, q) => { const s = H.create(o); for (let i = 0; i < Math.round(hours * 3600 / dt); i++) assert(s.step(dt, q), 'balanced state found'); return s; };
const heat = (r, z) => bell(500e3)(r) * mid(z);

// 1. Hoskins, McIntyre and Robertson (1985), section 7: worked tendencies from Eq. 74a
near(H.tendency(2, 2.5 / 1, 0, 10), -1, 1e-12, 'cutoff cyclone, -1 PV unit per day at 300 K');
near(H.tendency(1, -1 / 0.5, 0, 10), 0.2, 1e-12, 'blocking anticyclone, +1 unit per 5 days at 330 K');

// 2. The same equation, tested on the solver: first small step from uniform PV must give dP/dt = P d(thetadot)/dtheta
{ const s = run({}, 0.05, 180, heat), S = s.state(), k = 5, z = (k + 0.5) * S.dz, r = S.r[1][k] / Math.SQRT2;
  const want = 0.05 / 24 * (heat(r, z + 50) - heat(r, z - 50)) / 100 / 3e-3; console.log('early PV change', (S.pv[0][k] - 1).toFixed(5), 'theory', want.toFixed(5)); near(S.pv[0][k] - 1, want, 0.03 * want, 'early PV change'); }

// 3. Weak heating against the exact quasi-geostrophic answer (Fourier-Bessel series) for uniform stratification
{ const J0 = x => { let s = 0, n = 400; for (let i = 0; i < n; i++) s += Math.cos(x * Math.sin(Math.PI * (i + 0.5) / n)); return s / n; }, J1 = x => { let s = 0, n = 400; for (let i = 0; i < n; i++) { const a = Math.PI * (i + 0.5) / n; s += Math.cos(a - x * Math.sin(a)); } return s / n; };
  const D = 16670, f = 1e-4, N2 = 1e-4, Rm = 5000e3, R0 = 800e3, shape = bell(R0), q = (r, z) => 0.5 * shape(r) * Math.sin(Math.PI * z / D), days = 0.25;
  const S = run({ ratio: 1, dthT: 3 }, days * 24, 3600, q).state(), zero = j => { let x = (j - 0.25) * Math.PI; for (let i = 0; i < 8; i++) x += J0(x) / J1(x); return x; };
  const amp = 0.5 * days * H.GT / N2 * f * f * Math.PI / D, modes = [];
  for (let j = 1; j <= 60; j++) { const k = zero(j) / Rm; let c = 0; for (let i = 0; i < 400; i++) { const r = (i + 0.5) * R0 / 400; c += shape(r) * J0(k * r) * r * R0 / 400; } c *= 2 / (Rm * J1(zero(j))) ** 2; modes.push([k, -amp * c / (k * k + (f * Math.PI / D) ** 2 / N2)]); }
  const z0 = 0.5 * S.dz; let worst = 0, peak = 0;
  for (let i = 1; i < 40; i++) { const r = S.r[i][0], v = modes.reduce((s, [k, a]) => s - a * k * J1(k * r), 0) / f * Math.cos(Math.PI * z0 / D); worst = Math.max(worst, Math.abs(v - S.v[i][0])); peak = Math.max(peak, Math.abs(v)); }
  console.log(`weak heating: exact peak surface wind ${peak.toFixed(4)} m/s, largest difference ${worst.toFixed(4)}`); assert(worst < 0.03 * peak, 'QG limit'); }

// 4. No heating: same vortex as the tool used for Fig. 15a, whose solver is written separately
{ const a = H.create({ ampT: -24, rT: 1667e3 }).state(), b = PVSolver.solve({ ampT: -24, r0: 1667e3 }).sum;
  console.log(`Fig. 15a: ${a.dps.toFixed(1)} hPa and ${a.vs.toFixed(1)} m/s here, ${b.dps.toFixed(1)} and ${b.vs.toFixed(1)} on the tropopause tab`); near(a.dps, b.dps, 0.8, 'pressure'); near(a.vs, b.vs, 0.5, 'surface wind'); }

// 5. Heating moves PV about but adds none (Haynes and McIntyre 1987; Eq. 70b): the mass-weighted PV change sums to zero,
//    where the mass between z levels on a ring is M and the PV on it is db/dM. Also finer steps and grid agree.
{ const s = run({}, 24, 3600, heat), S = s.state(), g = s._.geometry(); let up = 0, down = 0;
  for (let i = 0; i < S.nr; i++) { const L = s._.lab[i], b = s._.buoy[i], first = H.create({})._.buoy[i]; for (let j = 1; j < L.length; j++) { const d = ((b[j] - b[j - 1]) - (first[j] - first[j - 1])) * (s._.mf[i + 1] - s._.mf[i]); d > 0 ? up += d : down += d; } }
  console.log(`mass-weighted PV: gained ${up.toExponential(3)}, lost ${down.toExponential(3)}`); near(up + down, 0, 1e-9 * up, 'PV sum'); assert(!S.mixed, 'no mixing in the default day');
  const F = run({ nr: 84, nz: 75, dr0: 17e3, nT: 220, nS: 60 }, 24, 1800, heat).state();
  console.log(`after a day: ${S.dps.toFixed(2)} hPa, ${S.vs.toFixed(2)} m/s; finer grid ${F.dps.toFixed(2)}, ${F.vs.toFixed(2)}`); near(S.dps, F.dps, 0.05 * Math.abs(F.dps), 'pressure converged'); near(S.vs, F.vs, 0.05 * F.vs, 'wind converged');
  const low = S.pv[0].slice(0, 12), hiP = S.pv[0].slice(18, 27); assert(Math.max(...low) > 1.5 && Math.min(...hiP) < 0.7 && S.dps < 0 && S.vs > 0 && S.vmin < 0, 'positive below, negative above, surface cyclone, upper anticyclone'); }

// 6. Rain equivalent: 10 K/day (in temperature) through 100 hPa is cp dT dp / (L g) = 4.1 mm/day
near(H.rain(z => { const p = 1000 * (1 - z / 30120) ** (1004 / 287); return p > 600 && p < 700 ? 10 / (1 - z / 30120) : 0; }), 4.09, 0.15, 'rain');
console.log('all heating checks pass');

// 7. The wind belongs to the PV: rebuild PV from the plotted wind and temperature, and check thermal wind balance
for (const [name, qs, o] of [['deep cloud', [4, 8, 10, 8, 4, 1], {}], ['cooling below', [-4, -2, 4, 8, 6, 2], {}], ['cutoff cyclone', [5, 9, 10, 7, 3, 0], { ampT: -24 }]]) {
  const q = H.profile(zs, [0, ...qs, 0]), S = run(o, 12, 3600, (r, z) => bell(500e3)(r) * q(z)).state(), f = 1e-4, { dz } = S, d = 30e3, r = 250e3;
  const itp = (xs, ys, x) => { let i = 0; while (i < xs.length - 2 && xs[i + 1] < x) i++; return ys[i] + (x - xs[i]) / (xs[i + 1] - xs[i]) * (ys[i + 1] - ys[i]); };
  const rc = k => S.r.slice(1).map((x, i) => Math.sqrt((x[k] ** 2 + S.r[i][k] ** 2) / 2)), V = (x, k) => itp(S.r.map(a => a[k]), S.v.map(a => a[k]), x), B = (x, k) => H.GT * itp(rc(k), S.theta.map(t => (t[k] + t[k + 1]) / 2), x), M = (x, k) => x * V(x, k) + f * x * x / 2;
  let worst = 0, tw = 0;
  for (let k = 2; k < 12; k++) {
    const vz = (V(r, k + 1) - V(r, k - 1)) / (2 * dz), br = (B(r + d, k) - B(r - d, k)) / (2 * d), za = (M(r + d, k) - M(r - d, k)) / (2 * d) / r, bz = (B(r, k + 1) - B(r, k - 1)) / (2 * dz);
    worst = Math.max(worst, Math.abs((za * bz - vz * br) / (f * 3e-3 * H.GT) - itp(rc(k), S.pv.map(a => a[k]), r))); tw = Math.max(tw, Math.abs((f + 2 * V(r, k) / r) * vz - br));
  }
  console.log(`${name}: PV rebuilt from wind and temperature differs by at most ${worst.toFixed(3)}, thermal wind by ${tw.toExponential(1)} s^-2`); assert(worst < 0.1 && tw < 2e-8, 'wind belongs to the PV');
}
console.log('wind and PV agree');
