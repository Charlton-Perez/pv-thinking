/* Reading and drawing real analyses: unpacking, interpolation, the polar stereographic projection and contours.
   The data come from js/data/real-maps.js, which tools/make_map_data.py writes. No page access here, so Node can test it. */
(function (root) {
  'use strict';
  const RAD = Math.PI / 180;

  // Reverse of pack() in tools/make_map_data.py: base64, gzip, byte shuffle, differences along longitude
  async function unpack(D, name, text) {
    const bytes = Uint8Array.from(atob(text), c => c.charCodeAt(0));
    const b = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const step = (D.grid[name] || 4) / 4, nx = 360 / step, ny = Math.floor((90 - D.south) / step) + 1, n = b.length / 2, a = new Float32Array(n);
    const as = D.asinh[name], q = as || D.step[name];
    for (let i = 0, run = 0; i < n; i++) {
      const v = b[i] | b[n + i] << 8; run = (i % nx ? run + v : v) << 16 >> 16;
      a[i] = run === -32768 ? NaN : as ? Math.sinh(run * q) : run * q;
    }
    return { a, nx, ny, step, layers: n / nx / ny };
  }
  // Bilinear value at a longitude and latitude (the last row is reused up to one step further south); NaN where any neighbour is missing or the point is off the grid
  function sample(f, lon, lat, k = 0) {
    const y0 = (90 - lat) / f.step, y = y0 > f.ny - 1 && y0 < f.ny ? f.ny - 1 : y0, x = ((lon % 360 + 360) % 360) / f.step; if (y < 0 || y > f.ny - 1) return NaN;
    const j = Math.min(f.ny - 2, Math.floor(y)), i = Math.floor(x) % f.nx, i1 = (i + 1) % f.nx, u = x - Math.floor(x), v = y - j, o = (k * f.ny + j) * f.nx, p = o + f.nx, a = f.a;
    return (a[o + i] * (1 - u) + a[o + i1] * u) * (1 - v) + (a[p + i] * (1 - u) + a[p + i1] * u) * v;
  }
  // Polar stereographic: distance from the pole is tan(colatitude / 2); `down` is the longitude at the bottom of the map
  const project = (lon, lat, down) => { const r = Math.tan((90 - lat) * RAD / 2), a = (lon - down) * RAD; return [r * Math.sin(a), r * Math.cos(a)]; };
  const unproject = (x, y, down) => [((Math.atan2(x, y) / RAD + down + 540) % 360 + 360) % 360 - 180, 90 - 2 * Math.atan(Math.hypot(x, y)) / RAD];
  // Straight pieces of the contour z = level on a regular nx by ny grid, as x0, y0, x1, y1 in grid units
  function contour(z, nx, ny, level) {
    const out = [];
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = z[j * nx + i] - level, b = z[j * nx + i + 1] - level, d = z[(j + 1) * nx + i] - level, c = z[(j + 1) * nx + i + 1] - level;
      if (!(a + b + c + d === a + b + c + d)) continue;
      const p = [];
      if (a < 0 !== b < 0) p.push(i + a / (a - b), j);
      if (b < 0 !== c < 0) p.push(i + 1, j + b / (b - c));
      if (d < 0 !== c < 0) p.push(i + d / (d - c), j + 1);
      if (a < 0 !== d < 0) p.push(i, j + a / (a - d));
      if (p.length === 4) out.push(p);
      else if (p.length === 8) { if ((a + b + c + d < 0) === (a < 0)) out.push([p[0], p[1], p[2], p[3]], [p[4], p[5], p[6], p[7]]); else out.push([p[0], p[1], p[6], p[7]], [p[2], p[3], p[4], p[5]]); }
    }
    return out;
  }
  const distance = (lon0, lat0, lon1, lat1) => 6371 * Math.acos(Math.max(-1, Math.min(1, Math.sin(lat0 * RAD) * Math.sin(lat1 * RAD) + Math.cos(lat0 * RAD) * Math.cos(lat1 * RAD) * Math.cos((lon0 - lon1) * RAD))));
  // Lows (sign 1) or highs (sign -1): grid points that beat everything within `km`
  function centres(f, sign, km) {
    const out = [], N = f.nx;
    for (let j = 1; j < f.ny - 3; j++) {
      const lat = 90 - j * f.step, dj = Math.ceil(km / 111 / f.step), di = Math.min(N / 2 - 1, Math.ceil(dj / Math.max(0.05, Math.cos(lat * RAD))));
      next: for (let i = 0; i < N; i++) {
        const v = f.a[j * N + i] * sign;
        for (const [r, s] of [[1, 2], [dj, di]]) for (let y = Math.max(0, j - r); y <= Math.min(f.ny - 1, j + r); y++) for (let q = -s; q <= s; q++) {
          if (!q && y === j) continue; const w = f.a[y * N + (i + q + N) % N] * sign;
          if ((w < v || (w === v && (y < j || (y === j && q < 0)))) && distance(i * f.step, lat, (i + q) * f.step, 90 - y * f.step) <= km) continue next;
        }
        out.push({ lon: (i * f.step + 180) % 360 - 180, lat, value: v * sign });
      }
    }
    return out;
  }
  // Fraction of the area north of `south` where test(value) holds, among points that are not missing
  function areaShare(f, k, test, south) {
    let on = 0, all = 0;
    for (let j = 0; j < f.ny && 90 - j * f.step >= south; j++) { const w = Math.cos((90 - j * f.step) * RAD); for (let i = 0; i < f.nx; i++) { const v = f.a[(k * f.ny + j) * f.nx + i]; if (v === v) { all += w; if (test(v)) on += w; } } }
    return { share: on / all, missing: 1 - all / (f.nx * Array.from({ length: f.ny }, (_, j) => 90 - j * f.step).filter(l => l >= south).reduce((s, l) => s + Math.cos(l * RAD), 0)) };
  }
  const api = { unpack, sample, project, unproject, contour, centres, distance, areaShare };
  if (typeof module !== 'undefined') module.exports = api; else root.RealMap = api;
})(typeof window === 'undefined' ? globalThis : window);
