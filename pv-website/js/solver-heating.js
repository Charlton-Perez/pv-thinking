/*
 * A circular balanced vortex that is being heated.
 *
 * Coordinates and balance are those of solver-vortex.js: m = r v + f r^2/2 (angular momentum), b = g (theta - th0)/th0,
 * z is pseudo-height with constant pseudo-density, and P = d(m,b)/d(r^2/2, z).
 *
 * PV and heating. The mass between b and b + db in the ring dm is dm db / P. Without friction each ring keeps its m, so
 * for heating B = Db/Dt, conservation of mass on a ring is
 *              d(1/P)/dt + d(B/P)/db = 0       at fixed m,
 * which is Hoskins, McIntyre & Robertson (1985), Eq. 74b. Let M(m,b) be the mass on ring m that lies below b.
 * Then P = db/dM, and air keeps both m and M. So the equation is solved exactly by carrying labels M and warming them:
 *              Db/Dt = B   at fixed (m,M),     P = db/dM.
 * Heating that falls off with height lowers P above it and can take P to zero, where balance fails and real air would
 * overturn. The tool then mixes the air on that ring (conserving its heat) so that P never drops below FLOOR times the
 * undisturbed tropospheric value: a dry convective adjustment. state().mixed says that this has happened.
 *
 * Inversion at each time: with dX/dz = b, dX/dm = m/r^2,   d/dz [ M(m, dX/dz) ] = d/dm [ m / (2 dX/dm) ].
 * Boundaries: theta fixed at the ground and at the top, undisturbed atmosphere at the outer edge (5,000 km).
 */
(function (root) {
  'use strict';
  const GT = 1 / 30, TH0 = 300, HS = 1004 * TH0 / 10, KAP = 287 / 1004, DAY = 86400, FLOOR = 0.05;
  const DEFAULTS = { f: 1e-4, H: 16670, zt: 10000, dthT: 3, ratio: 6, ampT: 0, rT: 1200e3, Rmax: 5000e3, nr: 56, nz: 50, dr0: 25e3, nT: 110, nS: 30 };

  function create(opts) {
    const o = Object.assign({}, DEFAULTS, opts), { f, H, zt, nr, nz, Rmax } = o;
    const N2T = GT * o.dthT / 1000, N2S = N2T * o.ratio, PT = f * N2T, PS = f * N2S, dz = H / nz;
    const bTrop = N2T * zt, bTop = bTrop + N2S * (H - zt);
    const Mref = b => b < bTrop ? b / PT : bTrop / PT + (b - bTrop) / PS;

    // Rings: spacing dr0 at the centre, growing geometrically outwards
    let q = 1.0001, hi = 1.5; for (let i = 0; i < 80; i++) { const s = 0.5 * (q + hi); if (o.dr0 * (s ** nr - 1) / (s - 1) < Rmax) q = s; else hi = s; }
    const mf = new Float64Array(nr + 1), mc = new Float64Array(nr), dm = new Float64Array(nr), Rc = new Float64Array(nr);
    for (let i = 1; i <= nr; i++) mf[i] = 0.5 * f * (Rmax * (q ** i - 1) / (q ** nr - 1)) ** 2;
    for (let i = 0; i < nr; i++) { mc[i] = 0.5 * (mf[i] + mf[i + 1]); dm[i] = mf[i + 1] - mf[i]; Rc[i] = Math.sqrt(2 * mc[i] / f); }
    const wm = i => i === nr ? mf[nr] - mc[nr - 1] : mc[i] - mc[i - 1];

    // Labels on each ring: mass M (fixed) and buoyancy b (warms)
    const nT = o.nT, nl = nT + o.nS, lab = [], buoy = [];
    for (let i = 0; i < nr; i++) {
      const x = Rc[i] / o.rT, bt = bTrop + GT * o.ampT * (x < 1 ? 0.5 * (Math.cos(Math.PI * x) + 1) : 0);
      const M = new Float64Array(nl + 1), b = new Float64Array(nl + 1);
      for (let j = 0; j <= nl; j++) {
        b[j] = j <= nT ? bt * j / nT : bt + (bTop - bt) * (j - nT) / o.nS;
        M[j] = j <= nT ? b[j] / PT : bt / PT + (b[j] - bt) / PS;
      }
      lab.push(M); buoy.push(b);
    }
    let slope = 0;                                  // set by mass(): dM/db at the point just looked up
    function mass(i, b) {
      const B = buoy[i], M = lab[i]; let lo = 0, up = nl;
      while (up - lo > 1) { const c = (lo + up) >> 1; if (B[c] <= b) lo = c; else up = c; }
      slope = (M[up] - M[lo]) / (B[up] - B[lo]); return M[lo] + slope * (b - B[lo]);
    }

    // Undisturbed column, solved on the same grid so that rest is an exact solution
    const colB = new Float64Array(nz + 1), colX = new Float64Array(nz), Mtop = Mref(bTop);
    for (let k = 0; k <= nz; k++) { const M = Mtop * k / nz; colB[k] = M < bTrop / PT ? M * PT : bTrop + (M - bTrop / PT) * PS; }
    colX[0] = 0.25 * dz * (colB[0] + colB[1]); for (let k = 1; k < nz; k++) colX[k] = colX[k - 1] + dz * colB[k];
    const n = nr * nz, W = nz + 1, X = new Float64Array(n), F = new Float64Array(n), Ft = new Float64Array(n), Xt = new Float64Array(n), A = new Float64Array(n * W);
    for (let i = 0; i < nr; i++) for (let k = 0; k < nz; k++) X[i * nz + k] = 0.5 * f * mc[i] + colX[k];
    const right = (X, i, k) => i === nr - 1 ? 0.5 * f * mf[nr] + colX[k] : X[(i + 1) * nz + k];

    function residual(X, F) {
      let s = 0;
      for (let i = 0; i < nr; i++) {
        let lo = mass(i, 0);
        for (let k = 0; k < nz; k++) {
          const j = i * nz + k, up = mass(i, k === nz - 1 ? bTop : (X[j + 1] - X[j]) / dz), sR = (right(X, i, k) - X[j]) / wm(i + 1), sL = i ? (X[j] - X[j - nz]) / wm(i) : 1;
          if (!(sR > 0) || !(sL > 0)) return Infinity;
          F[j] = -(up - lo) * dm[i] / dz + mf[i + 1] / (2 * sR) - (i ? mf[i] / (2 * sL) : 0); lo = up;
          const c = F[j] / dm[i]; s += c * c;
        }
      }
      return Math.sqrt(s / n) * f;
    }
    let res = 0;
    function invert() {
      res = residual(X, F);
      for (let it = 0; it < 50 && res > 1e-8; it++) {
        A.fill(0);
        for (let i = 0; i < nr; i++) for (let k = 0; k < nz; k++) {
          const j = i * nz + k;
          if (k < nz - 1) { mass(i, (X[j + 1] - X[j]) / dz); const c = slope * dm[i] / (dz * dz); A[j * W] += c; A[(j + 1) * W] += c; A[(j + 1) * W + 1] -= c; }
          const s = (right(X, i, k) - X[j]) / wm(i + 1), c = mf[i + 1] / (2 * s * s) / wm(i + 1);
          A[j * W] += c; if (i < nr - 1) { A[(j + nz) * W] += c; A[(j + nz) * W + nz] -= c; }
        }
        for (let j = 0; j < n; j++) {               // banded Cholesky
          const j0 = Math.max(0, j - nz);
          for (let c = j0; c <= j; c++) {
            let s = A[j * W + j - c]; for (let p = j0; p < c; p++) s -= A[j * W + j - p] * A[c * W + c - p];
            A[j * W + j - c] = c === j ? Math.sqrt(s) : s / A[c * W];
          }
        }
        const d = new Float64Array(n);
        for (let j = 0; j < n; j++) { let s = -F[j]; for (let p = Math.max(0, j - nz); p < j; p++) s -= A[j * W + j - p] * d[p]; d[j] = s / A[j * W]; }
        for (let j = n - 1; j >= 0; j--) { let s = d[j]; for (let p = Math.min(n - 1, j + nz); p > j; p--) s -= A[p * W + p - j] * d[p]; d[j] = s / A[j * W]; }
        let ok = false;
        for (let a = 1, t = 0; t < 30; t++, a /= 2) {
          for (let j = 0; j < n; j++) Xt[j] = X[j] + a * d[j];
          const r = residual(Xt, Ft); if (r < res * (1 - 1e-4 * a)) { X.set(Xt); F.set(Ft); res = r; ok = true; break; }
        }
        if (!ok) break;
      }
      return res < 1e-6;
    }

    // Where each ring crosses each level: Y = r^2/2 on ring faces (cell centres in z), M and b on z-faces
    function geometry() {
      const Y = [], Mz = [], b = [];
      for (let i = 0; i <= nr; i++) { const y = new Float64Array(nz); if (i) for (let k = 0; k < nz; k++) y[k] = mf[i] / (2 * (right(X, i - 1, k) - X[(i - 1) * nz + k]) / wm(i)); Y.push(y); }
      for (let i = 0; i < nr; i++) {
        const u = new Float64Array(nz + 1), v = new Float64Array(nz + 1);
        for (let k = 0; k <= nz; k++) { v[k] = k === 0 ? 0 : k === nz ? bTop : (X[i * nz + k] - X[i * nz + k - 1]) / dz; u[k] = mass(i, v[k]); }
        Mz.push(u); b.push(v);
      }
      return { Y, Mz, b };
    }
    function placeLabels(g) {                       // height of every label; M is smooth in z, even at the tropopause
      return lab.map((M, i) => { const z = new Float64Array(nl + 1), u = g.Mz[i]; let k = 0;
        for (let j = 0; j <= nl; j++) { while (k < nz - 1 && u[k + 1] < M[j]) k++; z[j] = Math.max(0, Math.min(H, (k + (M[j] - u[k]) / (u[k + 1] - u[k])) * dz)); } return z; });
    }

    let t = 0, prev = null, geo = null, heights = null, ok = invert();
    const settle = () => { geo = geometry(); heights = placeLabels(geo); }; settle();

    // Dry convective adjustment by pooling neighbours: the nearest profile, in mass-weighted least squares, with P >= FLOOR
    let mixed = false;
    function adjust(i) {
      const M = lab[i], b = buoy[i], e = FLOOR * PT; let bad = false;
      for (let j = 1; j <= nl; j++) if (b[j] - b[j - 1] < e * (M[j] - M[j - 1])) { bad = true; break; }
      if (!bad) return false;
      const pool = [];
      for (let j = 1; j < nl; j++) {
        let p = { w: 0.5 * (M[j + 1] - M[j - 1]), c: b[j] - e * M[j], n: 1 };
        while (pool.length && pool[pool.length - 1].c >= p.c) { const a = pool.pop(), w = a.w + p.w; p = { w, c: (a.c * a.w + p.c * p.w) / w, n: a.n + p.n }; }
        pool.push(p);
      }
      let j = 1; for (const p of pool) for (let q = 0; q < p.n; q++, j++) b[j] = Math.max(0, p.c) + e * M[j];
      return true;
    }

    /* Advance by dt seconds. heating(r, z) is d(theta)/dt in K per day, fixed in space: air moves through it. */
    function step(dt, heating) {
      const rate = heights.map((z, i) => { const B = new Float64Array(nl + 1);
        for (let j = 1; j < nl; j++) { const k = Math.min(nz - 1, z[j] / dz | 0); B[j] = GT / DAY * heating(Math.sqrt(geo.Y[i][k] + geo.Y[i + 1][k]), z[j]); } return B; });
      for (let i = 0; i < nr; i++) for (let j = 1; j < nl; j++) buoy[i][j] += dt * (prev ? 1.5 * rate[i][j] - 0.5 * prev[i][j] : rate[i][j]);   // second-order Adams-Bashforth
      for (let i = 0; i < nr; i++) if (adjust(i)) mixed = true;
      prev = rate; t += dt; ok = invert(); settle(); return ok;
    }

    // Snapshot for plotting. Fields are stored per ring: r and v on ring faces, theta and PV on ring centres.
    function state() {
      const r = geo.Y.map(y => Float64Array.from(y, v => Math.sqrt(2 * v))), v = r.map((a, i) => Float64Array.from(a, x => x ? mf[i] / x - 0.5 * f * x : 0));
      const pv = geo.b.map((b, i) => Float64Array.from({ length: nz }, (_, k) => (b[k + 1] - b[k]) / (geo.Mz[i][k + 1] - geo.Mz[i][k]) / PT));             // in units of the undisturbed tropospheric value
      const anom = geo.b.map((b, i) => Float64Array.from({ length: nz }, (_, k) => (Mref(b[k + 1]) - Mref(b[k])) / (geo.Mz[i][k + 1] - geo.Mz[i][k])));     // relative to the undisturbed PV at the same theta
      const theta = geo.b.map(b => Float64Array.from(b, x => TH0 + x / GT));
      const phi = i => { const Y = 0.5 * (geo.Y[i][0] + geo.Y[i + 1][0]); return X[i * nz] - mc[i] ** 2 / (4 * Y) - f * f * Y / 4 - colX[0] - 0.25 * dz * (geo.b[i][1] - colB[1]); };
      const out = phi(nr - 1), surf = []; let vs = 0, vmin = 0, vmax = 0;
      for (let i = 0; i < nr; i++) surf.push({ r: Math.sqrt(geo.Y[i][0] + geo.Y[i + 1][0]), dp: 1000 * ((1 + (phi(i) - out) / (1004 * TH0)) ** (1 / KAP) - 1) });
      for (let i = 1; i <= nr; i++) { const s = 1.5 * v[i][0] - 0.5 * v[i][1]; if (Math.abs(s) > Math.abs(vs)) vs = s; for (const x of v[i]) { if (x < vmin) vmin = x; if (x > vmax) vmax = x; } }
      return { t, ok, mixed, nr, nz, dz, r, v, pv, anom, theta, surf, dps: surf[0].dp, vs, vmin, vmax, trop: heights.map((z, i) => { const k = Math.min(nz - 1, z[nT] / dz | 0); return [Math.sqrt(geo.Y[i][k] + geo.Y[i + 1][k]), z[nT]]; }),
        // centre column by label, for following one parcel
        parcel: { z: heights[0].slice(), pv: Float64Array.from({ length: nl + 1 }, (_, j) => { const a = Math.max(0, j - 1), c = Math.min(nl, j + 1); return (buoy[0][c] - buoy[0][a]) / (lab[0][c] - lab[0][a]) / PT; }), theta: Float64Array.from(buoy[0], x => TH0 + x / GT) } };
    }
    return { step, state, o, get t() { return t; }, get ok() { return ok; }, _: { lab, buoy, mf, mc, geometry, X } };
  }

  // Hoskins, McIntyre & Robertson (1985), Eq. 74a in centred differences: dP/dt = P^2 d(thetadot/P)/dtheta
  const tendency = (P, below, above, dTheta) => P * P * (above - below) / dTheta;

  // Smooth curve through heating values at fixed levels (monotone cubic, so it does not overshoot)
  function profile(zs, qs) {
    const n = zs.length, d = [], s = [0]; for (let i = 0; i < n - 1; i++) d.push((qs[i + 1] - qs[i]) / (zs[i + 1] - zs[i]));
    for (let i = 1; i < n - 1; i++) s.push(d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])); s.push(0);
    return z => { if (z <= zs[0] || z >= zs[n - 1]) return 0; let i = 0; while (z > zs[i + 1]) i++;
      const h = zs[i + 1] - zs[i], u = (z - zs[i]) / h, w = 1 - u; return w * w * (1 + 2 * u) * qs[i] + u * u * (3 - 2 * u) * qs[i + 1] + h * u * w * (w * s[i] - u * s[i + 1]); };
  }
  // Rain (mm per day) that releases the heat in a column: (cp / L g) * integral of dT/dt dp
  function rain(q) { let s = 0, dz = 100; for (let z = dz / 2; z < 16000; z += dz) { const e = 1 - z / HS, p = z => 1e5 * (1 - z / HS) ** (1 / KAP); s += q(z) * e * (p(z - dz / 2) - p(z + dz / 2)); } return 1004 * s / (2.5e6 * 9.81); }

  root.PVHeating = { create, tendency, profile, rain, DAY, GT, TH0 };
})(typeof window !== 'undefined' ? window : globalThis);
