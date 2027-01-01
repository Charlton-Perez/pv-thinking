// node tests/vortex.test.js
const assert = require('assert'); require('../js/solver-vortex.js');
const { solve, GT } = PVSolver;
let s = solve({}); assert(Math.abs(s.sum.vmax) < 1e-3, 'no anomaly, no wind');

// Small-amplitude limit against the analytic quasi-geostrophic solution for uniform N:
// phi = -b0 J0(kr) cosh(K(H-z)) / (K sinh KH), K = kN/f, phi = 0 at r = Rmax
const J0 = x => { let t = 0; for (let i = 0; i < 400; i++) t += Math.cos(x * Math.sin(Math.PI * (i + 0.5) / 400)); return t / 400; };
const J1 = x => { let t = 0; for (let i = 0; i < 400; i++) { const a = Math.PI * (i + 0.5) / 400; t += Math.cos(a - x * Math.sin(a)); } return t / 400; };
const Rm = 5000e3, k = 2.404825557695773 / Rm, A = 0.01;
s = solve({ surround: false, ratio: 1, ampS: A, r0: 1, shape: R => J0(k * R) });
const K = k * Math.sqrt(GT * 3e-3) / 1e-4, H = s.H; let err = 0, big = 0;
for (let i = 1; i <= s.nr; i++) for (let q = 0; q < s.nz; q++) {
  const z = (q + 0.5) * s.dz, v = GT * A * k * J1(k * s.rF[i][q]) * Math.cosh(K * (H - z)) / (K * Math.sinh(K * H)) / 1e-4;
  err = Math.max(err, Math.abs(v - s.vF[i][q])); big = Math.max(big, Math.abs(v));
}
console.log('analytic wind error', (100 * err / big).toFixed(2) + '%'); assert(err / big < 0.01);

// Thorpe (1985) section 4b with a raised tropopause: published 12 m/s and tropopause at 0.7 H
const lor = x => 1 / (1 + (x / 0.5) ** 2);
s = solve({ ampT: 12, ampS: 12, ratio: 3, shape: lor, H: 16667 });
console.log('Thorpe TS1+ wind', s.sum.vs.toFixed(1), '(12) tropopause', (s.sum.ztrop / s.H).toFixed(2), '(0.7)');
assert(Math.abs(s.sum.vs - 12) < 0.5 && Math.abs(s.sum.ztrop / s.H - 0.7) < 0.02);

// Hoskins et al. cases. 'ref' = a separate re-implementation of Thorpe's scheme on his grid, run to
// convergence: [surface wind, pressure at density 1 kg/m3]. Published values are shown for comparison.
for (const [n, o, z, pub, ref] of [['15a', { ampT: -24 }, 1.7, '15, -41', [16.9, -47.3]], ['15b', { ampT: 24 }, -0.6, '6, +13', [-8.1, 25.7]],
  ['16a', { ampS: 10 }, 0.8, '16, -31', [16.8, -34.5]], ['16b', { ampS: -10 }, -0.5, '17, +18', [-17.9, 28.0]]]) {
  s = solve(o); const q = s.sum, zz = z > 0 ? q.zmax : q.zmin;
  console.log(n, 'vorticity', zz.toFixed(2), `(${z}) wind`, q.vs.toFixed(1), 'pressure', q.dpsPaper.toFixed(1), `(published ${pub}; converged ${ref})`);
  assert(s.converged && Math.abs(zz - z) < 0.1 && Math.abs(q.vs - ref[0]) < 0.3 && Math.abs(q.dpsPaper - ref[1]) < 0.8);
  s = solve({ ...o, surround: true }); assert(Math.abs(s.vF[s.nr][0]) < 0.3, 'surround removes the edge circulation');
}
// Sliding: starting from the last solution gives the same answer, and the tropopause moves smoothly, without sticking to grid levels
{ let near = null, last = [], rough = 0, steps = 0, bend = 0;
  for (let a = -26; a <= -18; a += 0.25) { near = solve({ ampT: a, near }); steps = Math.max(steps, near.iter); last.push(near.sum.ztrop); }
  for (let i = 1; i < last.length - 1; i++) rough = Math.max(rough, Math.abs(last[i + 1] - 2 * last[i] + last[i - 1]));
  for (const ampT of [24, -24]) { const z = solve({ ampT }).trop.map(t => t.z); for (let i = 1; i < 24; i++) bend = Math.max(bend, Math.abs(z[i + 1] - 2 * z[i] + z[i - 1])); }
  const cold = solve({ ampT: -18 }); let gap = 0; for (let i = 1; i <= cold.nr; i++) for (let k = 0; k < cold.nz; k++) gap = Math.max(gap, Math.abs(cold.vF[i][k] - near.vF[i][k]));
  console.log('sliding: at most', steps, 'steps, same wind to', gap.toExponential(1), 'm/s, unevenness in tropopause height', rough.toFixed(0), 'm, and along the section', bend.toFixed(0), 'm');
  assert(gap < 1e-4 && rough < 40 && bend < 100); }

// Corners of the slider ranges. SHARD=i/n runs one part, so parts can run side by side.
const [part, parts] = (process.env.SHARD || '0/1').split('/').map(Number); let c = 0;
let bad = 0, n = 0, slow = 0;
for (const ampT of [-30, 30, 0]) for (const ampS of ampT ? [0] : [-15, 15]) for (const r0 of [500e3, 2500e3]) for (const dthT of [2, 8]) for (const gS of [3, 30]) for (const f of [0.5e-4, 1.45e-4]) for (const zt of [7000, 13000]) for (const shape of ['cosine', 'tophat', 'gaussian']) for (const density of [false, true]) {
  if (c++ % parts !== part) continue;
  const t = Date.now(); s = solve({ ampT, ampS, r0, dthT, ratio: gS / dthT, f, zt, shape, density }); slow = Math.max(slow, Date.now() - t); n++;
  if (!s.converged) { bad++; if (bad < 8) console.log('not converged', { ampT, ampS, r0, dthT, gS, f, zt, shape, density }, s.res); }
}
console.log(`${n - bad} of ${n} slider corners converge; slowest ${slow} ms`);
