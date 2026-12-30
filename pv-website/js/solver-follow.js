/* Models behind the "Stretch a column" and "PV advection" tabs. SI units, except pressures in hPa, potential temperatures in K and PV in PVU.

   1. Column. A material column of air with uniform vorticity and stability, vertical axis, no friction. Its mass and its
      circulation are fixed, so its absolute vorticity is proportional to its depth in pressure:
        f + zeta = (f0 + zeta0) dp / dp0,   P = g (f + zeta) dtheta / dp.
      Without heating dtheta is fixed and P cannot change. Heating that differs between top and base changes dtheta,
      which is DP/Dt = -g (f + zeta) d(heating)/dp integrated following the column (heating uniform across it).

   2. Patch. Steady, non-divergent wind on every theta surface, in the frame moving with a Rossby wave:
        psi = -S y^2/2 + A cos kx,  u = S y,  v = -k A sin kx.
      This shear plus wave is the leading-order flow in a Rossby wave critical layer (Stewartson 1978; Warn and Warn 1978).
      Parcels obey the pendulum equation. Closed "eyes" have half-width 2 sqrt(A/S).
      Theta surfaces are fixed in space, evenly spaced and slope up towards the pole:
        p = PM - G y - B (theta - TH).
      Even spacing with non-divergent wind conserves mass in each layer. PV is carried unchanged from its starting pattern
      P0(y, theta). The wind is prescribed: it is not obtained from the PV, and it is not in thermal wind balance. */
(function () {
  'use strict';
  const g = 9.81, OMEGA = 7.2921e-5, PVU = 1e-6;
  const coriolis = lat => 2 * OMEGA * Math.sin(lat * Math.PI / 180);
  const START = { dp: 100, dth: 10, lat: 45 };

  function column({ dp, lat, warm = 0, ro0 = 0 }) {   // warm: top warmed relative to base (K); ro0: starting zeta / f
    const f0 = coriolis(START.lat), f = coriolis(lat), abs0 = f0 * (1 + ro0), abs = abs0 * dp / START.dp, dth = START.dth + warm;
    const pv = (a, th, d) => g * a * th / (d * 100) / PVU;
    return { f, abs, abs0, zeta: abs - f, dth, stab: dth / dp * 100, stab0: START.dth / START.dp * 100, pv: pv(abs, dth, dp), pv0: pv(abs0, START.dth, START.dp) };
  }

  const F = { L: 6000e3, S: 2.5e-5, PM: 350, G: 60e-6, B: 10, TH: 320 };
  F.k = 2 * Math.PI / F.L;
  const amp = half => F.S * half * half / 4;                                 // A from the half-width of the eye (m)
  const wind = (x, y, A) => [F.S * y, -F.k * A * Math.sin(F.k * x)];
  // Advance positions X, Y (arrays) by time dt with fourth-order Runge-Kutta; negative dt traces air back
  function advance(X, Y, dt, A) {
    const n = Math.max(1, Math.ceil(Math.abs(dt) / 3600)), h = dt / n, { S, k } = F, a = -k * A;
    for (let s = 0; s < n; s++) for (let i = 0; i < X.length; i++) {
      const x = X[i], y = Y[i], u1 = S * y, v1 = a * Math.sin(k * x), u2 = S * (y + h / 2 * v1), v2 = a * Math.sin(k * (x + h / 2 * u1)),
        u3 = S * (y + h / 2 * v2), v3 = a * Math.sin(k * (x + h / 2 * u2)), u4 = S * (y + h * v3), v4 = a * Math.sin(k * (x + h * u3));
      X[i] = x + h / 6 * (u1 + 2 * u2 + 2 * u3 + u4); Y[i] = y + h / 6 * (v1 + 2 * v2 + 2 * v3 + v4);
    }
  }
  const pressure = (y, th = F.TH) => F.PM - F.G * y - F.B * (th - F.TH);
  const theta = (y, p) => F.TH + (F.PM - F.G * y - p) / F.B;
  // Starting PV: 0.5 PVU in the troposphere, about 5 PVU in the stratosphere at 320 K, more at higher theta
  const pv0 = (y, th = F.TH) => {
    const edge = 300e3 - 75e3 * (th - F.TH), strat = 5 * Math.exp((th - F.TH) / 30);
    return 0.5 + (strat - 0.5) * 0.5 * (1 + Math.tanh((y - edge) / 300e3));
  };
  const tropopause = th => 300e3 - 75e3 * (th - F.TH) + 300e3 * Math.atanh(3 / (5 * Math.exp((th - F.TH) / 30) - 0.5) - 1);   // where pv0 = 2
  const api = { column, coriolis, START, F, amp, wind, advance, pressure, theta, pv0, tropopause };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else window.PVFollow = api;
})();
