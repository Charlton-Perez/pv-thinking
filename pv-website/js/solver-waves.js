/* Linear wave models behind the Rossby wave and baroclinic growth tabs. SI units throughout.

   Rossby wave (quasi-geostrophic, one layer, uniform PV gradient beta, uniform westerly U):
     q' = -beta eta (eta = northward displacement of the PV contours), q' = (del^2 - 1/Ld^2) psi,
     c - U = -beta / (k^2 + l^2 + 1/Ld^2).

   Eady model as two edge waves (uniform N, f and shear, zero interior PV anomaly, no y-variation, rigid lid at H):
     psi_zz = m^2 psi, m = N k / f, mu = m H. The state is (B, P), complex amplitudes of the PV-like anomalies at the
     bottom and top: B = psi_z(0) (warm = positive) and P = -psi_z(H) (cold = positive). In the frame moving with
     the mid-level wind, with DU the wind difference from bottom to top and a = DU / mu:
       dB/dt = i k ( d B - a P / sinh mu),  dP/dt = i k ( a B / sinh mu - d P),  d = DU/2 - a coth mu,
     where d is the speed of the top wave on its own. The matrix squares to a multiple of the identity,
     so the solution in time is exact. */
(function () {
  'use strict';
  const OMEGA = 7.2921e-5, RE = 6.371e6;
  const beta = lat => 2 * OMEGA * Math.cos(lat * Math.PI / 180) / RE;
  const coriolis = lat => 2 * OMEGA * Math.sin(lat * Math.PI / 180);
  const circumference = lat => 2 * Math.PI * RE * Math.cos(lat * Math.PI / 180);      // wavenumber m has wavelength circumference / m

  function rossby({ k, l = 0, Ld = Infinity, U = 0, beta: b }) {
    const F = 1 / (Ld * Ld), K2 = k * k + l * l + F, ks2 = b / U - l * l - F;
    return { K2, cRel: -b / K2, stationaryU: b / K2, c: U - b / K2, cg: U + b * (k * k - l * l - F) / (K2 * K2),
      stationary: U > 0 && ks2 > 0 ? 2 * Math.PI / Math.sqrt(ks2) : null };
  }

  function eady({ k, DU, N = 0.01, f = 1e-4, H = 1e4 }) {
    const mu = N * H * k / f, a = DU / mu, S = 1 / Math.sinh(mu), d = DU / 2 - a / Math.tanh(mu), aS = a * S;
    const g2 = aS * aS - d * d, sigma = g2 > 0 ? k * Math.sqrt(g2) : 0;
    const locked = g2 > 0 ? Math.acos(Math.max(-1, Math.min(1, d / aS))) : null;    // phase of top wave west of bottom wave
    // state: b, p amplitudes; delta = phase of P minus phase of B
    function at(t, { b0 = 1, p0 = 1, delta0 = 0 }) {
      const Br = b0, Pr = p0 * Math.cos(delta0), Pi = p0 * Math.sin(delta0), g = Math.sqrt(Math.abs(g2)), q = k * g * t;
      const C = g2 > 0 ? Math.cosh(q) : Math.cos(q), s = g < 1e-9 ? k * t : (g2 > 0 ? Math.sinh(q) : Math.sin(q)) / g;
      const X = [d * Br - aS * Pr, -aS * Pi], Y = [aS * Br - d * Pr, -d * Pi];       // A times the initial state
      const B = [C * Br - s * X[1], s * X[0]], P = [C * Pr - s * Y[1], C * Pi + s * Y[0]];
      const b = Math.hypot(...B), p = Math.hypot(...P), eb = Math.atan2(B[1], B[0]), ep = Math.atan2(P[1], P[0]);
      const delta = Math.atan2(Math.sin(ep - eb), Math.cos(ep - eb));
      return { b, p, eb, ep, delta, rate: k * aS * 2 * b * p * Math.sin(delta) / (b * b + p * p) };
    }
    // The exact decaying mode, equal and opposite to the growing one. at() started from this phase would, through rounding, pick up
    // a trace of the growing mode, which takes over in the end.
    const decaying = t => { const b = Math.exp(-sigma * t); return { b, p: b, eb: 0, ep: -locked, delta: -locked, rate: -sigma }; };
    // vertical structure of psi for unit anomalies at the bottom and top
    const m = mu / H, den = m * Math.sinh(mu);
    const fromB = z => -Math.cosh(m * (H - z)) / den, fromP = z => -Math.cosh(m * z) / den;
    return { mu, sigma, locked, top: d, interaction: aS, at, decaying: locked === null ? null : decaying, fromB, fromP };
  }
  const API = { beta, coriolis, circumference, rossby, eady, CUTOFF: 2.39936, FASTEST: 1.60612 };
  if (typeof window !== 'undefined') window.PVWaves = API;
  if (typeof module !== 'undefined') module.exports = API;
})();
