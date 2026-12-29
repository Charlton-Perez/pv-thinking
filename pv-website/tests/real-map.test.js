// node tests/real-map.test.js   Checks the unpacking and geometry of the tropopause map against the data's own consistency.
const assert = require('assert'); global.window = {}; require('../js/data/real-maps.js');
const K = require('../js/real-map-kit.js'), D = window.PVRealMaps, near = (a, b, t, m) => assert(Math.abs(a - b) <= t, `${m}: ${a} against ${b}`);
(async () => {
  for (const [lon, lat] of [[0, 50], [-170, 21], [123, 88]]) { const p = K.project(lon, lat, -25), q = K.unproject(...p, -25); near(q[0], lon, 1e-9, 'lon'); near(q[1], lat, 1e-9, 'lat'); }
  near(K.distance(0, 0, 90, 0), 6371 * Math.PI / 2, 1e-6, 'quarter circle');
  const n = 41, z = Float32Array.from({ length: n * n }, (_, i) => Math.hypot(i % n - 20, (i / n | 0) - 20));
  for (const s of K.contour(z, n, n, 10)) near(Math.hypot(s[0] - 20, s[1] - 20), 10, 0.05, 'circle contour');
  for (const [name, fs] of Object.entries(D.cases)) for (const F of fs) {
    const g = Object.fromEntries(await Promise.all(Object.entries(F.f).map(async ([k, v]) => [k, await K.unpack(D, k, v)])));
    assert(g.ipv.layers === D.isentropes.length && g.xpv.layers === D.isobars.length);
    // PV on potential temperature surfaces and the tropopause map are made separately: below the tropopause PV must be under 2, above it over 2
    let ok = 0, all = 0;
    for (let lat = 35; lat <= 85; lat += 2) for (let lon = 0; lon < 360; lon += 5) { const t = K.sample(g.tp, lon, lat); D.isentropes.forEach((T, k) => { const v = K.sample(g.ipv, lon, lat, k); if (T < 310 || !(v === v) || Math.abs(T - t) < 8) return; all++; if (v > 2 === T > t) ok++; }); }
    assert(ok / all > 0.97, `${name} ${F.time}: only ${(100 * ok / all).toFixed(1)}% consistent`);
    // Potential temperature increases upwards in the section data
    let bad = 0, cnt = 0; const m = g.xth.nx * g.xth.ny; for (let k = 1; k < g.xth.layers - 4; k++) for (let i = 0; i < m; i++) { const d = g.xth.a[(k - 1) * m + i] - g.xth.a[k * m + i]; if (d === d) { cnt++; if (d < -1) bad++; } } assert(bad / cnt < 0.002, 'stability');
    const low = K.centres(g.msl, 1, 900).sort((a, b) => a.value - b.value)[0];
    console.log(F.time, `tropopause and level explorer agree at ${(100 * ok / all).toFixed(1)}% of points; deepest low ${low.value.toFixed(0)} hPa at ${low.lat}N ${low.lon}E`);
  }
  const l = K.centres(await K.unpack(D, 'msl', D.cases.oct1987[3].f.msl), 1, 900).find(q => K.distance(q.lon, q.lat, -4, 50) < 400); assert(l && l.value < 962, 'October 1987 low in the English Channel');
  console.log('All checks passed');
})().catch(e => { console.error(e.message); process.exit(1); });
