// node tests/follow.test.js
const assert = require('assert'), M = require('../js/solver-follow.js'), { F } = M;
const near = (a, b, tol, msg) => assert(Math.abs(a - b) <= tol, `${msg}: ${a} against ${b}`);

// 1. Size: 10 K per 100 hPa at 45 degrees is close to 1 PVU
const s = M.column({ dp: 100, lat: 45 }); console.log(`starting column ${s.pv.toFixed(3)} PVU`); near(s.pv, 1, 0.03, 'one PVU');

// 2. No heating: PV fixed for any depth, latitude and starting spin. Doubling the depth doubles absolute vorticity
for (const ro0 of [-0.5, 0, 1]) for (let dp = 50; dp <= 200; dp += 10) for (let lat = 20; lat <= 70; lat += 10) { const c = M.column({ dp, lat, ro0 }); near(c.pv, c.pv0, 1e-12, 'conserved'); }
const d = M.column({ dp: 200, lat: 45 }); near(d.zeta / d.f, 1, 1e-12, 'doubled column'); near(d.stab, 5, 1e-12, 'halved stability');

// 3. Independent: step the vorticity equation and Ertel's equation with heating through time along an arbitrary path
{
  const n = 200000, dt = 1 / n, dp = t => 100 + 70 * Math.sin(1.7 * t), warm = 4; let a = M.coriolis(45), P = 9.81 * a * 10 / 1e4;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) * dt, D = dp(t) * 100, dD = 7000 * 1.7 * Math.cos(1.7 * t), am = a * (1 + dt / 2 * dD / D);
    P += dt * 9.81 * am * warm / D;                   // DP/Dt = -g zeta_a d(heating)/dp, heating difference = warm per unit time
    a += dt * am * dD / D;                            // D zeta_a/Dt = -zeta_a divergence
  }
  const c = M.column({ dp: dp(1), lat: 60, warm });
  console.log(`heated column: tool ${c.pv.toFixed(5)} PVU, time-stepped ${(P * 1e6).toFixed(5)} PVU`); near(c.pv, P * 1e6, 1e-4, 'heated PV'); near(c.abs, a, 1e-9, 'vorticity');
}

// 4. Parcels against the exact pendulum period 4 K(m) / (k sqrt(A S)), K from the arithmetic-geometric mean
const A = M.amp(1200e3);
for (const x0 of [300e3, 1500e3, 2500e3]) {
  let a = 1, b = Math.cos(F.k * x0 / 2); for (let i = 0; i < 30; i++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
  const T = 4 * (Math.PI / 2 / a) / (F.k * Math.sqrt(A * F.S)), X = [x0], Y = [0]; M.advance(X, Y, T, A);
  console.log(`parcel from ${x0 / 1e3} km: exact period ${(T / 86400).toFixed(3)} days, back within ${(Math.hypot(X[0] - x0, Y[0]) / 1e3).toFixed(3)} km`);
  assert(Math.hypot(X[0] - x0, Y[0]) < 500);
}
{ const X = [0], Y = [1199e3]; let far = 0; for (let i = 0; i < 2000; i++) { M.advance(X, Y, 3600, A); far = Math.max(far, X[0]); } assert(far < 3000e3, 'inside the eye stays');
  const U = [0], V = [1201e3]; for (let i = 0; i < 2000; i++) M.advance(U, V, 3600, A); assert(U[0] > 3000e3, 'outside the eye escapes'); }

// 5. PV equation by finite differences. On theta: horizontal advection alone balances. On pressure: only with vertical motion
{
  const back = (x, y, t) => { const X = [x], Y = [y]; M.advance(X, Y, -t, A); return Y[0]; };
  const onTheta = (x, y, t, th) => M.pv0(back(x, y, t), th), onP = (x, y, t, p) => onTheta(x, y, t, M.theta(y, p));
  const h = 2e3, e = 60, t = 1.5 * 86400; let sTh = 0, sP = 0, sHoriz = 0, size = 0;
  for (let x = -2500e3; x < 3000e3; x += 370e3) for (let y = -1500e3; y <= 1500e3; y += 230e3) {
    const [u, v] = M.wind(x, y, A), res = (q, c) => (q(x, y, t + e, c) - q(x, y, t - e, c)) / (2 * e) + u * (q(x + h, y, t, c) - q(x - h, y, t, c)) / (2 * h) + v * (q(x, y + h, t, c) - q(x, y - h, t, c)) / (2 * h);
    const vert = -F.G * v * (onP(x, y, t, 300.1) - onP(x, y, t, 299.9)) / 0.2, r = res(onP, 300);
    sTh = Math.max(sTh, Math.abs(res(onTheta, 320))); sHoriz = Math.max(sHoriz, Math.abs(r)); sP = Math.max(sP, Math.abs(r + vert));
    size = Math.max(size, Math.abs(u * (onTheta(x + h, y, t, 320) - onTheta(x - h, y, t, 320)) / (2 * h)));
  }
  const day = 86400; console.log(`largest imbalance, PVU/day: theta surface ${(sTh * day).toFixed(3)}; 300 hPa ${(sHoriz * day).toFixed(2)} without vertical motion, ${(sP * day).toFixed(3)} with it (advection ${(size * day).toFixed(1)})`);
  assert(sTh < 0.01 * size && sP < 0.01 * size && sHoriz > 0.1 * size);
}
for (const th of [310, 320, 345]) near(M.pv0(M.tropopause(th), th), 2, 1e-9, '2 PVU contour');
console.log('all Follow the PV checks pass');
