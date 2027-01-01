/*
 * Axisymmetric PV inversion under gradient-wind and hydrostatic balance.
 * Set-up follows Hoskins, McIntyre & Robertson (1985, QJRMS 111, 877-946), Figs 15 and 16.
 *
 * Coordinates: z    pseudo-height, z = (cp th0/g) [1 - (p/p0)^kappa]
 *              R    potential radius, f R^2/2 = m = r v + f r^2/2  (angular momentum)
 * Unknown:     X(m,z) with  dX/dz = b = g (theta-th0)/th0   and  dX/dm = m / r^2
 *              (X = phi + m^2/(2 r^2) + f^2 r^2/8, phi = geopotential)
 * PV:          P = (1/rho) (1/r) d(m,b)/d(r,z)   given as a function P(m,b)
 *
 * Writing G(m,b) = integral db/P and Y = r^2/2 = m/(2 dX/dm), inversion becomes
 *              d/dz [ G(m, dX/dz) ] = rho(z) d/dm [ Y ]
 * which is the Euler-Lagrange equation of a convex functional. Newton's method
 * therefore converges, and the PV jump at the tropopause (a kink in G) needs no
 * smoothing or front tracking.
 *
 * Boundaries: theta given at z=0 and z=H; undisturbed state (hence theta) at the outer edge,
 * as in Thorpe (1985, JAS 42, 397-406), Eq. 22. His Eq. 12 is the same equation.
 */
(function (root) {
  'use strict';
  const GT = 1 / 30;             // g/theta0 (m s^-2 K^-1), as in the paper
  const TH0 = 300, G0 = 10;      // K, m s^-2
  const CP = 1004, RD = 287, KAP = RD / CP;
  const HS = CP * TH0 / G0;      // m, pseudo-height scale
  const P0 = 1000;               // hPa

  const DEFAULTS = {
    f: 1e-4, H: 16670, zt: 10000,
    dthT: 3, ratio: 6,           // tropospheric dtheta/dz (K/km); stratosphere/troposphere ratio
    ampT: 0, ampS: 0, r0: 1667e3, shape: 'cosine',
    density: false,              // constant pseudo-density: uniform P and N in each layer, as in the paper, Eq. (34)
    surround: false,             // optional weak uniform PV surround giving zero net circulation at the edge
    rEnv: 5000e3,                // surface pressure is reported relative to this radius
    Rmax: 5000e3, nr: 72, nz: 50,
    tol: 1e-8                    // stop when the residual is this small
  };

  const SHAPES = {
    cosine: x => x < 1 ? 0.5 * (Math.cos(Math.PI * x) + 1) : 0,
    gaussian: x => Math.exp(-4 * x * x),
    tophat: x => 0.5 * (1 - Math.tanh((x - 0.6) / 0.1)) / (0.5 * (1 + Math.tanh(6)))
  };

  const pressure = z => P0 * Math.pow(1 - z / HS, 1 / KAP);
  // pseudo-density, relative to its value at p0
  const rhoRel = z => Math.pow(1 - z / HS, 1 / KAP - 1);

  let work = null;               // the matrix, kept between calls

  /* opts as in DEFAULTS. near: an earlier result to start from, which is quicker when the settings have changed only a little. */
  function solve(opts) {
    const o = Object.assign({}, DEFAULTS, opts);
    const { f, H, zt, nr, nz, Rmax, r0 } = o;
    const N2T = GT * o.dthT / 1000, N2S = N2T * o.ratio;
    const dz = H / nz, dR = Rmax / nr;
    const shape = typeof o.shape === 'function' ? o.shape : SHAPES[o.shape];
    const rho = o.density ? rhoRel : () => 1;

    // Reference buoyancy (b = 0 at the undisturbed surface)
    const bTrop = N2T * zt;
    const bRef = z => z < zt ? N2T * z : bTrop + N2S * (z - zt);
    const bTop = bRef(H);

    // G(m,b): 1/P integrated from b=0. P is f N^2/rho(z_ref(b)) for each air
    // mass. Air displaced past the undisturbed tropopause keeps the PV its own
    // air mass has at the tropopause, so the PV step there stays at the full ratio.
    const zOfT = b => Math.max(0, Math.min(zt, b / N2T));
    const zOfS = b => Math.max(zt, Math.min(H, zt + (b - bTrop) / N2S));
    const invPT = b => rho(zOfT(b)) / (f * N2T);
    const invPS = b => rho(zOfS(b)) / (f * N2S);
    // tabulated integrals
    const nTab = 4000, bLo = -1.2, bHi = Math.max(bTop + 0.5, 4), db = (bHi - bLo) / nTab;
    const IT = new Float64Array(nTab + 1), IS = new Float64Array(nTab + 1);
    for (let i = 1; i <= nTab; i++) {
      const b = bLo + (i - 0.5) * db;
      IT[i] = IT[i - 1] + invPT(b) * db;
      IS[i] = IS[i - 1] + invPS(b) * db;
    }
    const look = (T, inv, b) => {
      if (b <= bLo) return T[0] + inv(bLo) * (b - bLo);
      if (b >= bHi) return T[nTab] + inv(bHi) * (b - bHi);
      const x = (b - bLo) / db, i = Math.min(nTab - 1, Math.floor(x));
      return T[i] + (T[i + 1] - T[i]) * (x - i);
    };
    let sur = 1;                 // 1/(1 + PV surround), set below
    const Gf = (bt, b) => sur * (b < bt ? look(IT, invPT, b)
      : look(IT, invPT, bt) + look(IS, invPS, b) - look(IS, invPS, bt));

    // Grid: cell centres in m (uniform in R) and z
    const mf = new Float64Array(nr + 1), Rc = new Float64Array(nr), Rf = new Float64Array(nr + 1);
    for (let i = 0; i <= nr; i++) { Rf[i] = i * dR; mf[i] = 0.5 * f * Rf[i] * Rf[i]; }
    const mc = new Float64Array(nr), dm = new Float64Array(nr);
    for (let i = 0; i < nr; i++) {
      mc[i] = 0.5 * (mf[i] + mf[i + 1]); Rc[i] = Math.sqrt(2 * mc[i] / f); dm[i] = mf[i + 1] - mf[i];
    }
    const zc = k => (k + 0.5) * dz;
    const rk = new Float64Array(nz);
    for (let k = 0; k < nz; k++) {        // cell-mean density
      let s = 0; for (let q = 0; q < 4; q++) s += rho((k + (q + 0.5) / 4) * dz); rk[k] = s / 4;
    }
    const btp = new Float64Array(nr), bs = new Float64Array(nr);
    for (let i = 0; i < nr; i++) {
      const s = shape(Rc[i] / r0);
      bs[i] = GT * o.ampS * s;
      btp[i] = bTrop + GT * o.ampT * s;
    }

    // Weak uniform PV surround (HMR section 3, Eq. 17b): integrating the equation over
    // the domain ties the mean circulation at the edge to the total PV, so choose the
    // surround that makes that mean circulation zero.
    let surround = 0;
    if (o.surround) {
      let have = 0, want = 0;
      for (let i = 0; i < nr; i++) {
        have += (Gf(btp[i], bTop) - Gf(btp[i], bs[i])) * dm[i];
        want += (Gf(bTrop, bTop) - Gf(bTrop, 0)) * dm[i];
      }
      surround = have / want - 1;
    }

    // Reference column solution of the discrete equation: G at face k
    const colB = new Float64Array(nz + 1);
    {
      const g0 = Gf(bTrop, 0), g1 = Gf(bTrop, bTop);
      let tot = 0; for (let k = 0; k < nz; k++) tot += rk[k];
      let acc = 0;
      for (let k = 0; k <= nz; k++) {
        const target = g0 + (g1 - g0) * acc / tot;
        let a = -0.5, c = bTop + 0.5;
        for (let it = 0; it < 50; it++) { const h = 0.5 * (a + c); if (Gf(bTrop, h) < target) a = h; else c = h; }
        colB[k] = 0.5 * (a + c); if (k < nz) acc += rk[k];
      }
    }
    sur = 1 / (1 + surround);
    const colX = new Float64Array(nz);
    colX[0] = 0.5 * dz * 0.5 * (colB[0] + colB[1]) ;
    for (let k = 1; k < nz; k++) colX[k] = colX[k - 1] + dz * colB[k];

    const id = (i, k) => i * nz + k, n = nr * nz;
    const X = new Float64Array(n);
    // reference: dX/dm = m/r^2 = f/2
    for (let i = 0; i < nr; i++) for (let k = 0; k < nz; k++) X[id(i, k)] = 0.5 * f * mc[i] + colX[k];
    // Start from a nearby solution if one is given: its departure from rest, added to the new state of rest.
    // The answer does not depend on the start, because the problem is convex.
    const XRef = Float64Array.from(X);
    const Xout = k => 0.5 * f * mf[nr] + colX[k];
    const wm = i => i === nr ? mf[nr] - mc[nr - 1] : mc[i] - mc[i - 1];

    // Residual in flux form; its Jacobian is symmetric positive definite
    function residual(X, F) {
      for (let i = 0; i < nr; i++) {
        let gLo = Gf(btp[i], bs[i]);
        for (let k = 0; k < nz; k++) {
          const gHi = k === nz - 1 ? Gf(btp[i], bTop) : Gf(btp[i], (X[id(i, k + 1)] - X[id(i, k)]) / dz);
          const sR = ((i === nr - 1 ? Xout(k) : X[id(i + 1, k)]) - X[id(i, k)]) / wm(i + 1);
          if (!(sR > 0)) return Infinity;
          const YR = mf[i + 1] / (2 * sR);
          let YL = 0;
          if (i > 0) { const sL = (X[id(i, k)] - X[id(i - 1, k)]) / wm(i); if (!(sL > 0)) return Infinity; YL = mf[i] / (2 * sL); }
          F[id(i, k)] = -(gHi - gLo) * dm[i] / dz + rk[k] * (YR - YL);
          gLo = gHi;
        }
      }
      let s = 0; for (let j = 0; j < n; j++) { const c = F[j] / (dm[(j / nz) | 0]); s += c * c; }
      return Math.sqrt(s / n) * f;         // relative to dY/dm = 1/f
    }

    const F = new Float64Array(n), Ft = new Float64Array(n), Xt = new Float64Array(n);
    const bw = nz; if (!work || work.length !== n * (bw + 1)) work = new Float64Array(n * (bw + 1)); const A = work; // A[j*(bw+1)+d] = L(j, j-d)
    let res = Infinity, iter = 0;
    const near = o.near && o.near.nr === nr && o.near.nz === nz ? o.near : null;
    if (near) { for (let j = 0; j < n; j++) X[j] = XRef[j] + near.X[j] - near.XRef[j]; res = residual(X, F); }
    if (!(res < Infinity)) { X.set(XRef); res = residual(X, F); }
    const hist = [res];
    for (; iter < 60 && res > o.tol; iter++) {
      A.fill(0);
      const W = bw + 1;
      for (let i = 0; i < nr; i++) for (let k = 0; k < nz; k++) {
        const j = id(i, k);
        if (k < nz - 1) {
          const b = (X[j + 1] - X[j]) / dz, h = 1e-6;
          const c = (Gf(btp[i], b + h) - Gf(btp[i], b - h)) / (2 * h) * dm[i] / (dz * dz);
          A[j * W] += c; A[(j + 1) * W] += c; A[(j + 1) * W + 1] -= c;
        }
        const s = ((i === nr - 1 ? Xout(k) : X[j + nz]) - X[j]) / wm(i + 1);
        const c = rk[k] * mf[i + 1] / (2 * s * s) / wm(i + 1);
        A[j * W] += c;
        if (i < nr - 1) { A[(j + nz) * W] += c; A[(j + nz) * W + bw] -= c; }
      }
      // banded Cholesky
      for (let j = 0; j < n; j++) {
        const j0 = Math.max(0, j - bw);
        for (let c = j0; c <= j; c++) {
          const a = j * W + j, e = c * W + c; let s = A[a - c];
          for (let q = j0; q < c; q++) s -= A[a - q] * A[e - q];
          A[j * W + (j - c)] = c === j ? Math.sqrt(s) : s / A[c * W];
        }
      }
      const d = new Float64Array(n);
      for (let j = 0; j < n; j++) { let s = -F[j]; for (let q = Math.max(0, j - bw); q < j; q++) s -= A[j * W + (j - q)] * d[q]; d[j] = s / A[j * W]; }
      for (let j = n - 1; j >= 0; j--) { let s = d[j]; for (let q = Math.min(n - 1, j + bw); q > j; q--) s -= A[q * W + (q - j)] * d[q]; d[j] = s / A[j * W]; }
      let a = 1, ok = false;
      for (let t = 0; t < 30; t++, a *= 0.5) {
        for (let j = 0; j < n; j++) Xt[j] = X[j] + a * d[j];
        const r = residual(Xt, Ft);
        if (r < res * (1 - 1e-4 * a)) { X.set(Xt); F.set(Ft); res = r; ok = true; break; }
      }
      hist.push(res);
      if (!ok) break;
    }

    if (near && !(res < 1e-6)) return solve(Object.assign({}, opts, { near: null }));

    // Diagnostics. r and v on R-faces x z-centres; theta on R-centres x z-faces.
    const rF = [], vF = [], zeta = [], theta = [], phi = [];
    for (let i = 0; i <= nr; i++) {
      const r = new Float64Array(nz), v = new Float64Array(nz);
      for (let k = 0; k < nz && i > 0; k++) {
        const s = ((i === nr ? Xout(k) : X[id(i, k)]) - X[id(i - 1, k)]) / wm(i);
        r[k] = Math.sqrt(mf[i] / s); v[k] = mf[i] / r[k] - 0.5 * f * r[k];
      }
      rF.push(r); vF.push(v);
    }
    for (let i = 0; i < nr; i++) {
      const th = new Float64Array(nz + 1), ze = new Float64Array(nz), ph = new Float64Array(nz);
      th[0] = TH0 + bs[i] / GT; th[nz] = TH0 + bTop / GT;
      for (let k = 1; k < nz; k++) th[k] = TH0 + (X[id(i, k)] - X[id(i, k - 1)]) / dz / GT;
      for (let k = 0; k < nz; k++) {
        const Y0 = rF[i][k] ** 2 / 2, Y1 = rF[i + 1][k] ** 2 / 2, Y = 0.5 * (Y0 + Y1);
        ze[k] = dm[i] / (Y1 - Y0) / f - 1;       // relative vorticity / f
        ph[k] = X[id(i, k)] - mc[i] * mc[i] / (4 * Y) - f * f * Y / 4 - colX[k];
      }
      theta.push(th); zeta.push(ze); phi.push(ph);
    }

    // Summary numbers
    let zmax = -Infinity, zmin = Infinity, vmax = 0, vs = 0, vsr = 0;
    const loSlope = i => (vF[i][0] * 1.5 - vF[i][1] * 0.5); // extrapolate to z=0
    for (let i = 0; i < nr; i++) for (let k = 0; k < nz; k++) { zmax = Math.max(zmax, zeta[i][k]); zmin = Math.min(zmin, zeta[i][k]); }
    for (let i = 1; i <= nr; i++) {
      for (let k = 0; k < nz; k++) if (Math.abs(vF[i][k]) > Math.abs(vmax)) vmax = vF[i][k];
      const v = loSlope(i); if (Math.abs(v) > Math.abs(vs)) { vs = v; vsr = rF[i][0]; }
    }
    if (Math.abs(vs) > Math.abs(vmax)) vmax = vs;
    // Surface pressure from phi at z=0, relative to its value at r = rEnv
    const surf = [];
    for (let i = 0; i < nr; i++) {
      const p0 = phi[i][0] - 0.5 * dz * (GT * (0.5 * (theta[i][0] + theta[i][1]) - TH0) - 0.5 * (colB[0] + colB[1]));
      surf.push({ r: Math.sqrt((rF[i][0] ** 2 + rF[i + 1][0] ** 2) / 2), phi: p0, th: theta[i][0], v: 0.5 * (loSlope(i || 0) + loSlope(i + 1)) });
    }
    let e = surf.findIndex(q => q.r >= o.rEnv); if (e < 1) e = nr - 1;
    const w = Math.min(1, (o.rEnv - surf[e - 1].r) / (surf[e].r - surf[e - 1].r));
    const phiEnv = surf[e - 1].phi + w * (surf[e].phi - surf[e - 1].phi);
    for (const q of surf) q.dp = P0 * (Math.pow(1 + (q.phi - phiEnv) / (CP * TH0), 1 / KAP) - 1);
    const dps = surf[0].dp;
    const dpsPaper = (surf[0].phi - phiEnv) / 100;   // hPa with density 1 kg/m3, as Thorpe (1985) converts

    // Tropopause height: where theta crosses its prescribed tropopause value. Placed with G, which is smooth in height
    // through the tropopause, whereas theta has a kink there; so the height does not stick to the grid levels.
    const trop = [];
    for (let i = 0; i < nr; i++) {
      const g = Gf(btp[i], btp[i]), L = Float64Array.from(theta[i], t => Gf(btp[i], GT * (t - TH0))); let z = NaN;
      for (let k = 0; k < nz; k++) if (L[k] <= g && g <= L[k + 1]) {
        const s = L[k + 1] > L[k] ? (g - L[k]) / (L[k + 1] - L[k]) : 0; z = (k + s) * dz;
        // theta at the level nearest the kink is an average across it, so use a smooth curve through
        // the levels on either side of it instead
        const near = Math.round(k + s), pts = [near - 2, near - 1, near + 1, near + 2].filter(q => q >= 0 && q <= nz);
        if (near > 0 && near < nz && pts.length > 2) {
          const G = x => { let t = 0; for (const p of pts) { let w = L[p]; for (const q of pts) if (q !== p) w *= (x - q) / (p - q); t += w; } return t; };
          let lo = near - 1, hi = near + 1;
          if (G(lo) <= g && g <= G(hi)) { for (let t = 0; t < 40; t++) { const x = 0.5 * (lo + hi); if (G(x) < g) lo = x; else hi = x; } z = lo * dz; }
        }
        break;
      }
      const c = Math.max(0, Math.min(nz - 1.001, (z || 0) / dz - 0.5)), k = c | 0, at = a => a[k] + (c - k) * (a[k + 1] - a[k]);
      trop.push({ r: Math.sqrt((at(rF[i]) ** 2 + at(rF[i + 1]) ** 2) / 2), z, th: TH0 + btp[i] / GT });
    }
    return {
      o, nr, nz, dz, H, Rc, Rf, rF, vF, zeta, theta, phi, trop, surf, surround, X, XRef, thTrop: Array.from(btp, b => TH0 + b / GT), thTropRef: TH0 + bTrop / GT, iter, res, hist, converged: res < 1e-6,
      sum: { dps, dpsPaper, zmax, zmin, vmax, vs, vsr, ztrop: trop[0].z }
    };
  }

  // Sample the solution on a regular (r,z) grid for plotting, with two levels to each layer of the solution.
  function sample(S, rMax, nx) {
    const { nr } = S, nz = 2 * S.nz, W = nx + 1, L = nz + 1;
    const mk = () => new Float64Array(W * L), out = { nx, nz, rMax, H: S.H, theta: mk(), v: mk(), zeta: mk(), tp: mk() };
    // theta at the level nearest the tropopause is an average across the kink; replace it by the value on its own side
    const theta = S.theta.map((a, i) => {
      const s = S.trop[i].z / S.dz, n = Math.round(s), up = n >= s ? n + 1 : n - 1, t0 = S.trop[i].th; if (!(n > 0 && n < S.nz)) return a;
      const o = a.slice(); o[n] = t0 + (n - s) / (up - s) * (a[up] - t0); return o;
    });
    for (let k = 0; k <= nz; k++) {
      const c = k / 2 - 0.5, c0 = Math.max(0, Math.min(S.nz - 2, Math.floor(c))), at = a => a[c0] + (c - c0) * (a[c0 + 1] - a[c0]);
      const rf = S.rF.map(at), vf = S.vF.map(at), ze = S.zeta.map(at), rc = [], e = Math.min(S.nz - 1, k >> 1), t = k / 2 - e;
      // theta is straight between levels, except for the kink where the tropopause crosses a layer
      const th = theta.map((a, i) => {
        const s = S.trop[i].z / S.dz - e;
        if (!(s > 1e-6 && s < 1 - 1e-6)) return a[e] + t * (a[e + 1] - a[e]);
        return t < s ? a[e] + t / s * (S.trop[i].th - a[e]) : S.trop[i].th + (t - s) / (1 - s) * (a[e + 1] - S.trop[i].th);
      });
      for (let i = 0; i < nr; i++) rc.push(Math.sqrt((rf[i] ** 2 + rf[i + 1] ** 2) / 2));
      let a = 0, b = 0;
      for (let j = 0; j <= nx; j++) {
        const r = rMax * j / nx, q = k * W + j;
        while (a < nr - 1 && rf[a + 1] < r) a++;
        const u = (r - rf[a]) / (rf[a + 1] - rf[a]); out.v[q] = vf[a] + u * (vf[a + 1] - vf[a]);
        while (b < nr - 2 && rc[b + 1] < r) b++;
        const t = Math.max(0, Math.min(1, (r - rc[b]) / (rc[b + 1] - rc[b]))), mix = c => c[b] + t * (c[b + 1] - c[b]);
        out.theta[q] = mix(th); out.zeta[q] = mix(ze); out.tp[q] = mix(S.thTrop);
      }
    }
    return out;
  }

  root.PVSolver = { sample, solve, DEFAULTS, SHAPES, pressure, GT, TH0 };
})(typeof window !== 'undefined' ? window : globalThis);
