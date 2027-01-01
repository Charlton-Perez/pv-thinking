// Run with: node tests/electrostatics.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { ball, ballSection, AxisymmetricSolver, tropopauseBall, imageCharges } = require('../js/electrostatics/theory.js');
const near = (a, b, t, m) => assert.ok(Math.abs(a - b) <= t, `${m || ''} ${a} vs ${b}`);

test('paper: s/f = -1 gives bound charge -2 and total -3', () => {
  const b = ball(-1, 0.5, 'ertel'); near(b.bound, -2, 1e-9); near(b.total, -3, 1e-9);
});
test('paper: vorticity anomaly inside is twice the stability anomaly', () => {
  for (const m of ['qg', 'ertel']) { const b = ball(4, 0.5, m); near((2 * b.eOverR) / b.err, 2, 1e-12); }
});
test('paper Fig 1: s/f = 4 is statically unstable in QG but not in Ertel', () => {
  let q = 9, e = 9;
  for (let r = 1.001; r < 3; r += 0.01) { q = Math.min(q, ballSection(4, 0, r, 'qg').stability); e = Math.min(e, ballSection(4, 0, r, 'ertel').stability); }
  assert.ok(q < 0 && e > 0, `${q} ${e}`);
});
test('Ertel solution satisfies det = 1 + s; bound charge integrates to zero', () => {
  for (const s of [-0.9, 0.5, 4]) for (const r of [0.4, 1.3, 2.5]) {
    const b = ball(s, r, 'ertel'); near((1 + b.err) * (1 + b.eOverR) ** 2, 1 + (r < 1 ? s : 0), 1e-9);
  }
  let t = 0; const h = 1e-3; for (let r = h / 2; r < 60; r += h) t += ball(3, r, 'ertel').bound * r * r * h;
  near(t, 0, 1e-3);
});
test('dielectric constant tends to 1 far away; far field matches QG', () => {
  near(ball(3, 12, 'ertel').epsilon, 1, 1e-3); near(ball(3, 12, 'ertel').e / ball(3, 12, 'qg').e, 1, 1e-3);
});
test('numerical solver reproduces the exact ball', () => {
  const S = new AxisymmetricSolver();
  for (const model of ['qg', 'ertel']) for (const s of [-0.8, 1, 4]) {
    const t0 = performance.now(), o = S.solve([{ s, z: 0, a: 1 }], model); const ms = performance.now() - t0;
    let worst = 0, scale = Math.abs(ball(s, 1, model).e);
    for (let i = 0; i < S.nr; i++) for (let j = 0; j < S.nz; j++) {
      const x = ballSection(s, S.r(i), S.z(j), model); worst = Math.max(worst, Math.abs(o.pr[i * S.nz + j] - x.v));
    }
    console.log(model, s, 'max wind error / peak', (worst / scale).toFixed(4), 'iter', o.iterations, 'res', o.residual.toFixed(4), ms.toFixed(0) + 'ms');
    assert.ok(worst / scale < 0.05);
  }
});
test('QG superposes, Ertel does not', () => {
  const S = new AxisymmetricSolver(); const A = { s: 3, z: 1.1, a: 1 }, B = { s: 3, z: -1.1, a: 1 };
  for (const m of ['qg', 'ertel']) {
    const ab = S.solve([A, B], m), a = S.solve([A], m), b = S.solve([B], m); let w = 0, p = 0;
    ab.pr.forEach((v, n) => { w = Math.max(w, Math.abs(v - a.pr[n] - b.pr[n])); p = Math.max(p, Math.abs(v)); });
    console.log(m, 'superposition error / peak', (w / p).toFixed(4), 'iter', ab.iterations, ab.residual.toFixed(4));
    if (m === 'qg') assert.ok(w / p < 1e-9); else assert.ok(w / p > 0.02);
  }
});
test('tropopause images: opposite signs, interface conditions hold, uniform limit', () => {
  const e = imageCharges(1, 2, 'ertel').image, q = imageCharges(1, 2, 'qg').image; near(e, -1 / 3, 1e-12); near(q, 1 / 3, 1e-12);
  near(imageCharges(1, 1, 'qg').image, 0, 1e-12);
  for (const model of ['qg', 'ertel']) for (const above of [false, true]) for (const x of [0.3, 1, 3]) {
    const a = { s: 2, distance: 1.4, above, x, ratio: 2, model };
    const u = tropopauseBall({ ...a, z: 1e-9 }), d = tropopauseBall({ ...a, z: -1e-9 });
    near(u.psi, d.psi, 1e-6, 'psi'); const f = model === 'qg' ? 4 : 1; near(u.theta / f, d.theta, 1e-6, 'flux');
    // charge: N^2 lap_h psi + psi_zz = N^2 s inside the ball, 0 outside, in either layer
    for (const z of [0.6, -0.6, 2, -2]) {
      const g = (xx, zz) => tropopauseBall({ ...a, x: xx, z: zz }).psi, h = 1e-3, N2 = z > 0 ? 4 : 1;
      const c = g(x, z), lap = (g(x + h, z) + g(x - h, z) - 2 * c) / h ** 2 + (g(x + h, z) - g(x - h, z)) / (2 * h * x) + (g(x, z + h) + g(x, z - h) - 2 * c) / h ** 2 / N2;
      const Na = above ? 2 : 1, inside = z > 0 === above && Math.hypot(x, Na * z - (above ? 1.4 : -1.4)) < 1;
      near(lap, inside ? 2 : 0, 1e-3, `charge x=${x} z=${z}`);
    }
  }
});

test('published figures and formulas', () => {
  // Thorpe & Bishop (1995) Eq. 29 and Fig. 3a (s/f = 3)
  for (const s of [-0.5, 1, 3]) { const L = Math.cbrt(1 + s); near(ball(s, 0.5, 'ertel').epsilon, 1 + ((L - 1) * (L + 2)) / 3, 1e-9); }
  near(ball(3, 0.5, 'ertel').bound / 3, -0.41, 0.01); near(ball(3, 1.001, 'ertel').bound / 3, 0.18, 0.02);
  // Fig. 1: contours every 4 m/s; six in QG and three in SG, with f b = 20 m/s
  near(Math.floor((20 * ball(4, 1, 'qg').e) / 4), 6, 0); near(Math.floor((20 * ball(4, 1, 'ertel').e) / 4), 3, 0);
  // Eq. 18, and Bishop & Thorpe (1994) Eq. 12: n = -l/m and +l/m
  for (const r of [1.5, 2, 3]) { const n = (1 - 1 / r) / (1 + 1 / r); near(imageCharges(1, r, 'ertel').image, -n, 1e-12); near(imageCharges(1, r, 'qg').image, n, 1e-12); }
});
test('a tropopause that moves with the air turns the Ertel condition into the QG one', () => {
  const a = { s: 1, distance: 1.3, above: false, ratio: 2, model: 'qg' };
  for (const x of [0, 0.5, 2]) {
    const up = tropopauseBall({ ...a, x, z: 1e-9 }).theta, dn = tropopauseBall({ ...a, x, z: -1e-9 }).theta;
    const eta = -dn; // displacement of the isentrope, with background gradient 1 below and 4 above
    near(up + 4 * eta, dn + eta, 1e-6); // total theta is continuous at the displaced tropopause
  }
});

test('starting from a nearby answer gives the same answer, in fewer steps', () => {
  const S = new AxisymmetricSolver({ nr: 54, nz: 108, h: 1 / 12 }), pair = (s) => [{ s, a: 1, z: 1.1 }, { s: 3, a: 1, z: -1.1 }];
  let near; for (let s = 2; s <= 3.001; s += 0.1) near = S.solve(pair(+s.toFixed(1)), 'ertel', { near });
  const cold = S.solve(pair(3), 'ertel'); let gap = 0, top = 0;
  for (let n = 0; n < cold.pr.length; n++) { gap = Math.max(gap, Math.abs(cold.pr[n] - near.pr[n])); top = Math.max(top, Math.abs(cold.pr[n])); }
  console.log('ertel near start: steps', near.iterations, 'not', cold.iterations, 'wind differs by', (gap / top).toExponential(1));
  assert.ok(near.iterations < cold.iterations && gap / top < 2e-3);
});
