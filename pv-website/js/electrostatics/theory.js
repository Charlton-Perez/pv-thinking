(function () {
'use strict';
// Balanced inversions behind the electrostatics tabs.
//
// Units: lengths in anomaly radii b (vertical stretched by N0/f), the anomaly's
// potential vorticity s in units of f (s = "free charge density", the fractional
// change in PV), and the streamfunction in units of f b^2.
//
// QG      :  laplacian(psi) = s                       (Bishop & Thorpe 1994)
// Ertel   :  det(I + Hessian(psi)) = 1 + s            (semi-geostrophic Ertel PV,
//                                                      Thorpe & Bishop 1995)
// Writing the determinant out gives laplacian(psi) + (quadratic + cubic) = s,
// so the nonlinear terms act as a "bound charge":  s_total = s_free + s_bound.

/** Field strength E = d(psi)/dr of a uniform ball of radius 1, at radius r. */
function ballField(s, r, model) {
  if (r === 0) return 0;
  const enclosed = r < 1 ? s : s / r ** 3;
  return model === 'qg' ? (r * enclosed) / 3 : r * (Math.cbrt(1 + enclosed) - 1);
}

/** Everything needed at one radius of the ball. */
function ball(s, r, model) {
  const inside = r < 1;
  const e = ballField(s, r, model); // psi_r
  const eOverR = r > 0 ? e / r : ballField(s, 1e-6, model) / 1e-6;
  const free = inside ? s : 0;
  let err; // psi_rr
  if (inside) err = eOverR;
  else if (model === 'qg') err = -2 * eOverR;
  else err = (1 + eOverR) ** -2 - 1;
  const total = err + 2 * eOverR;
  // Dielectric constant: D = epsilon E, with D the QG field of the same free charge.
  const d = (inside ? s : s / r ** 3) / 3;
  const epsilon = Math.abs(eOverR) > 1e-9 ? d / eOverR : 1;
  return { e, eOverR, err, free, total, bound: total - free, epsilon };
}

/**
 * The same ball, tabulated in 1/r so that a whole section can be shaded quickly.
 * Returns f(r, out), which fills out.eOverR and out.err.
 */
function ballTable(s, model, n = 1500) {
  const E = new Float64Array(n + 2), R = new Float64Array(n + 2), inside = ball(s, 0.5, model);
  for (let i = 1; i <= n; i++) { const b = ball(s, Math.max(1, n / i), model); E[i] = b.eOverR; R[i] = b.err; }
  return (r, out) => {
    if (r < 1) { out.eOverR = inside.eOverR; out.err = inside.err; return out; }
    const u = n / r, i = u | 0, t = u - i;
    out.eOverR = E[i] + t * (E[i + 1] - E[i]); out.err = R[i] + t * (R[i + 1] - R[i]); return out;
  };
}

/** Flow and temperature at (x, z) in a vertical section through a ball at height zc. */
function ballSection(s, x, z, model, zc = 0) {
  const dz = z - zc;
  const r = Math.hypot(x, dz);
  const b = ball(s, r, model);
  const c2 = r > 0 ? (dz / r) ** 2 : 0;
  return {
    v: x * b.eOverR, // into the page for x > 0 when cyclonic
    theta: dz * b.eOverR, // d(psi)/dz
    stability: 1 + b.eOverR + (b.err - b.eOverR) * c2, // N^2 / N0^2
    free: b.free, bound: b.bound, total: b.total,
  };
}

// ---------------------------------------------------------------------------
// Several anomalies: axisymmetric numerical inversion.
// ---------------------------------------------------------------------------

/** Far-field streamfunction of one ball, to second order in the enclosed charge. */
function farPsi(q, r, model) {
  const c = q / (3 * r);
  return model === 'qg' ? -c : -c + (q * q) / (36 * r ** 4);
}

/**
 * Invert stacked balls on an axis.
 * balls: [{ s, z, a }] with strength s, centre z and radius a.
 * Returns fields on cell centres r_i = (i+1/2)h, z_j = -Z + (j+1/2)h.
 */
class AxisymmetricSolver {
  constructor({ nr = 72, nz = 144, h = 1 / 16 } = {}) {
    Object.assign(this, { nr, nz, h, zMin: (-nz * h) / 2 });
    // Sine transform for Dirichlet conditions half a cell beyond the end cells.
    this.sine = new Float64Array(nz * nz);
    this.lambda = new Float64Array(nz);
    for (let k = 0; k < nz; k++) {
      const norm = Math.sqrt((k === nz - 1 ? 1 : 2) / nz);
      this.lambda[k] = (-4 / h ** 2) * Math.sin((Math.PI * (k + 1)) / (2 * nz)) ** 2;
      for (let j = 0; j < nz; j++)
        this.sine[k * nz + j] = norm * Math.sin((Math.PI * (k + 1) * (j + 0.5)) / nz);
    }
  }
  r(i) { return (i + 0.5) * this.h; }
  z(j) { return this.zMin + (j + 0.5) * this.h; }

  /** Fraction of each cell's volume inside the balls, times strength. */
  charge(balls) {
    const { nr, nz, h } = this;
    const s = new Float64Array(nr * nz);
    const n = 6;
    for (const b of balls)
      for (let i = 0; i < nr; i++)
        for (let j = 0; j < nz; j++) {
          const d = Math.hypot(this.r(i), this.z(j) - b.z);
          if (d > b.a + h) continue;
          if (d < b.a - h) { s[i * nz + j] += b.s; continue; }
          let inside = 0, all = 0;
          for (let p = 0; p < n; p++) for (let q = 0; q < n; q++) {
            const rr = (i + (p + 0.5) / n) * h;
            const zz = this.zMin + (j + (q + 0.5) / n) * h;
            all += rr;
            if (Math.hypot(rr, zz - b.z) < b.a) inside += rr;
          }
          s[i * nz + j] += (b.s * inside) / all;
        }
    return s;
  }

  boundary(balls, model) {
    const { nr, nz, h } = this;
    const at = (r, z) => balls.reduce((t, b) => t + farPsi(b.s * b.a ** 3, Math.hypot(r, z - b.z), model), 0);
    const R = nr * h;
    return {
      bottom: Float64Array.from({ length: nr }, (_, i) => at(this.r(i), this.zMin)),
      top: Float64Array.from({ length: nr }, (_, i) => at(this.r(i), -this.zMin)),
      side: Float64Array.from({ length: nz }, (_, j) => at(R, this.z(j))),
    };
  }

  /** Solve laplacian(psi) = rhs with Dirichlet values on the outer faces. */
  poisson(rhs, bc) {
    const { nr, nz, h, sine, lambda } = this;
    const f = Float64Array.from(rhs);
    const h2 = h * h;
    for (let i = 0; i < nr; i++) {
      f[i * nz] -= (2 * bc.bottom[i]) / h2;
      f[i * nz + nz - 1] -= (2 * bc.top[i]) / h2;
    }
    const edge = (2 * nr * h) / (this.r(nr - 1) * h2); // face at R, half-cell gradient
    for (let j = 0; j < nz; j++) f[(nr - 1) * nz + j] -= edge * bc.side[j];
    const g = this.transform(f, false);
    const cp = new Float64Array(nr);
    const out = new Float64Array(nr * nz);
    for (let k = 0; k < nz; k++) {
      for (let i = 0; i < nr; i++) {
        const lo = i / ((i + 0.5) * h2);
        const hi = i === nr - 1 ? edge : (i + 1) / ((i + 0.5) * h2);
        const diag = -lo - hi + lambda[k];
        const m = diag - (i ? lo * cp[i - 1] : 0);
        cp[i] = i === nr - 1 ? 0 : hi / m;
        out[i * nz + k] = (g[i * nz + k] - (i ? lo * out[(i - 1) * nz + k] : 0)) / m;
      }
      for (let i = nr - 2; i >= 0; i--) out[i * nz + k] -= cp[i] * out[(i + 1) * nz + k];
    }
    return this.transform(out, true);
  }

  transform(a, inverse) {
    const { nr, nz, sine } = this;
    const out = new Float64Array(nr * nz);
    for (let i = 0; i < nr; i++)
      for (let k = 0; k < nz; k++) {
        const v = inverse ? a[i * nz + k] : 0;
        if (inverse) {
          if (v !== 0) for (let j = 0; j < nz; j++) out[i * nz + j] += v * sine[k * nz + j];
        } else {
          let t = 0;
          for (let j = 0; j < nz; j++) t += a[i * nz + j] * sine[k * nz + j];
          out[i * nz + k] = t;
        }
      }
    return out;
  }

  /** First and second derivatives of psi on cell centres. */
  derivatives(psi, bc) {
    const { nr, nz, h } = this;
    const get = (i, j) => {
      if (i < 0) i = -1 - i; // symmetry on the axis
      if (j < 0) return 2 * bc.bottom[Math.min(i, nr - 1)] - psi[Math.min(i, nr - 1) * nz];
      if (j >= nz) return 2 * bc.top[Math.min(i, nr - 1)] - psi[Math.min(i, nr - 1) * nz + nz - 1];
      if (i >= nr) return 2 * bc.side[j] - psi[(nr - 1) * nz + j];
      return psi[i * nz + j];
    };
    const mk = () => new Float64Array(nr * nz);
    const d = { pr: mk(), pz: mk(), prr: mk(), pzz: mk(), prz: mk(), por: mk() };
    for (let i = 0; i < nr; i++)
      for (let j = 0; j < nz; j++) {
        const n = i * nz + j, c = psi[n];
        const e = get(i + 1, j), w = get(i - 1, j), t = get(i, j + 1), b = get(i, j - 1);
        d.pr[n] = (e - w) / (2 * h);
        d.pz[n] = (t - b) / (2 * h);
        d.por[n] = d.pr[n] / this.r(i);
        d.prr[n] = (e - 2 * c + w) / h ** 2;
        d.pzz[n] = (t - 2 * c + b) / h ** 2;
        d.prz[n] = (get(i + 1, j + 1) - get(i + 1, j - 1) - get(i - 1, j + 1) + get(i - 1, j - 1)) / (4 * h * h);
      }
    return d;
  }

  /** Total charge if each ball sat alone, from the exact solution: a close start for the Ertel iteration. */
  firstGuess(balls) {
    const { nr, nz } = this, out = new Float64Array(nr * nz);
    for (const b of balls) {
      const part = this.charge([{ ...b, s: 1 }]), inside = ball(b.s, 0.5, 'ertel').total;
      for (let i = 0; i < nr; i++) for (let j = 0; j < nz; j++) {
        const n = i * nz + j, r = Math.max(1, Math.hypot(this.r(i), this.z(j) - b.z) / b.a);
        out[n] += part[n] * inside + (1 - part[n]) * ball(b.s, r, 'ertel').total;
      }
    }
    return out;
  }

  /**
   * QG: one Poisson solve. Ertel: repeat it, updating the bound charge until the
   * determinant matches 1 + s. T = 3 + laplacian; for an isotropic Hessian
   * T^3 = 27 det exactly, which makes this update converge quickly.
   */
  solve(balls, model, { tol = 1e-3, maxIter = 200, near } = {}) {
    const s = this.charge(balls);
    const bc = this.boundary(balls, model);
    const guess = model === 'qg' ? null : this.firstGuess(balls);
    // near: an answer for similar balls. What its first guess had missed is a good correction to this one.
    let total = guess ? guess.map((v, n) => v + (near ? near.total[n] - near.guess[n] : 0)) : Float64Array.from(s);
    let psi = this.poisson(total, bc);
    let d = this.derivatives(psi, bc);
    let iterations = 1, residual = 0;
    if (model !== 'qg') {
      for (; iterations < maxIter; iterations++) {
        residual = 0;
        for (let n = 0; n < s.length; n++) {
          const det = (1 + d.por[n]) * ((1 + d.prr[n]) * (1 + d.pzz[n]) - d.prz[n] ** 2);
          const miss = 1 + s[n] - det;
          residual = Math.max(residual, Math.abs(miss));
          const T = 3 + d.prr[n] + d.por[n] + d.pzz[n];
          total[n] = Math.cbrt(Math.max(0, T ** 3 + 27 * miss)) - 3;
        }
        if (residual < tol) break;
        psi = this.poisson(total, bc);
        d = this.derivatives(psi, bc);
      }
    }
    return { s, psi, ...d, total, guess, iterations, residual };
  }
}

// ---------------------------------------------------------------------------
// A ball of anomalous PV beside the tropopause: linear theory, method of images.
// ---------------------------------------------------------------------------

/**
 * Charge in layer A (stability Na) near a flat interface with layer B (stability Nb).
 * Returns the image strength seen from A and the transmitted strength seen from B,
 * both relative to the real charge.
 *   QG    : psi and psi_z / N^2 continuous (the tropopause moves with the air).
 *   Ertel : psi and psi_z, that is theta', continuous.
 */
function imageCharges(Na, Nb, model) {
  const ratio = model === 'qg' ? Na / Nb : Nb / Na;
  const image = (1 - ratio) / (1 + ratio);
  return { image, transmitted: 1 + image };
}

/**
 * Tropopause at z = 0; ratio = Ns / Nt. Heights are in units of f b / Nt.
 * The ball has unit radius in its own layer's stretched coordinate and its centre is
 * `distance` >= 1 radii from the tropopause. Outside itself a uniform ball acts as a
 * point charge, so the images are exact for the linear problem.
 */
function tropopauseBall({ s, distance, above, ratio, model, x, z }) {
  const Na = above ? ratio : 1;
  const Nb = above ? 1 : ratio;
  const side = above ? 1 : -1;
  const { image, transmitted } = imageCharges(Na, Nb, model);
  const one = (amp, Z, dZdz) => {
    const r2 = x * x + Z * Z;
    const r = Math.sqrt(r2);
    const k = (amp * s) / 3;
    if (r < 1) return { psi: k * (r2 - 3) / 2, eOverR: k, pz: k * Z * dZdz };
    return { psi: -k / r, eOverR: k / (r2 * r), pz: (k * Z * dZdz) / (r2 * r) };
  };
  if (z > 0 === above) {
    const a = one(1, Na * z - side * distance, Na);
    const b = one(image, Na * Math.abs(z) + distance, side * Na);
    return { psi: a.psi + b.psi, v: x * (a.eOverR + b.eOverR), theta: a.pz + b.pz };
  }
  const t = one(transmitted, distance + Nb * Math.abs(z), (z > 0 ? 1 : -1) * Nb);
  return { psi: t.psi, v: x * t.eOverR, theta: t.pz };
}

const api = { ballField, ball, ballTable, ballSection, AxisymmetricSolver, imageCharges, tropopauseBall };
if (typeof module !== 'undefined') module.exports = api; else window.ESTheory = api;
})();
