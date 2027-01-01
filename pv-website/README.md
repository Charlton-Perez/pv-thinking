# PV thinking

Static site of teaching tools for potential vorticity. Plain JavaScript: no build step, no server, no
dependencies. Open `index.html` directly, or host the folder on GitHub Pages as it is.

## Adding a tab

1. Create `js/tabs/<name>.js`:

   ```js
   PVSite.registerTab({
     id: 'my-tool',              // used in the URL hash: letters, digits, hyphens
     title: 'My tool',           // text on the tab
     mount(panel, { el, ui, store }) { /* build your DOM inside panel; called once, on first view */ },
     onShow() { /* optional: called each time the tab opens, e.g. to redraw at the right size */ }
   });
   ```

2. Add one `<script src="js/tabs/<name>.js"></script>` line to `index.html`, where the comment says.
   Load any extra solver file on the line before it.

Helpers: `el(tag, attrs, ...children)`; `ui.slider`, `ui.toggle` and `ui.select` each return
`{ node, set(value) }`; `store.get/set(key)` remembers settings in the browser.
On a phone the shell docks `.controls` to the bottom of the screen while the first canvas in `.view` is showing, so put the
main sliders first. A `.play` block that comes first, or else the `.presets`, stays visible when the dock is folded, and an element in `.view` marked
`data-dock` moves into the dock on a phone.
Keep sliders smooth: call `PVSite.fade(canvas, look)` before redrawing, where `look` names anything that changes in steps (a colour range, a
contour interval), and the old picture fades out instead of snapping. Do not resize a canvas whose size has not changed, and keep
messages of varying length below the figure or give them a minimum height.
Layout classes: `.tool` (controls beside view), `.controls`, `.view`, `.stats`, `.plot`, `.key`, `.notes`.
Use the colour variables in `css/site.css` (`--cyc` cyclonic, `--anti` anticyclonic), which cover dark mode.
Wrap each file in `(function () { ... })();` because all scripts share one global scope.

`node tests/vortex.test.js` checks the inversion. `node bundle.js` writes `dist/pv-thinking.html`, one file with everything inlined.

## Files

- `js/shell.js` tabs and shared controls
- `img/` the University of Reading logo, white version (not covered by the CC BY licence), and the CC BY badge
- `js/solver-vortex.js` axisymmetric gradient-wind PV inversion (method described at the top)
- `js/section-plot.js` cross-section and line plots
- `js/vortex-tool.js` the tool shared by the tropopause and surface tabs

Electrostatics tabs (Bishop and Thorpe 1994; Thorpe and Bishop 1995):

- `js/electrostatics/theory.js` QG and semi-geostrophic Ertel inversions (equations at the top)
- `js/electrostatics/kit.js` plots, table and the shared QG / Ertel selector
- `js/tabs/pv-charge.js`, `pv-superposition.js`, `pv-dielectric.js` the three tabs
- `css/electrostatics.css` their extra styles; `node tests/electrostatics.test.js` their checks

Rossby wave and baroclinic growth tabs (Hoskins, McIntyre and Robertson 1985, section 6):

- `js/solver-waves.js` Rossby wave dispersion and the Eady model as two edge waves (equations at the top)
- `js/wave-kit.js` plots, play/pause clock and guided questions
- `js/tabs/rossby.js`, `baroclinic.js` the two tabs; `node tests/waves.test.js` their checks

Stretch a column and PV advection tabs (Hoskins, McIntyre and Robertson 1985, sections 1 and 6(d)):

- `js/solver-follow.js` stretched or heated column, and air carried by a breaking wave (equations at the top)
- `js/tabs/stretch-column.js`, `pv-advection.js` the two tabs (they use `wave-kit.js` when they open); `node tests/follow.test.js` their checks

Heating profile tab (Hoskins, McIntyre and Robertson 1985, sections 6(e) and 7):

- `js/solver-heating.js` circular vortex whose PV is changed by heating, re-inverted every hour (equations at the top)
- `js/tabs/heating.js` the tab (uses `wave-kit.js`); `node tests/heating.test.js` its checks

Tropopause map tab (real ERA5 analyses, with the level explorer):

- `js/tabs/tropopause-map.js` the tab; `js/real-map-kit.js` unpacking, projection and contours
- `js/data/real-maps.js` the analyses (5 MB, loaded last in `index.html` so that other tabs do not wait); `js/data/coastline.js`
- `tools/make_map_data.py` rebuilds the analyses with the newest hour in ARCO-ERA5 (Python with numpy and numcodecs, no account needed).
  On GitHub, `.github/workflows/site.yml` runs it daily and deploys the result without committing it
- `node tests/real-map.test.js` their checks
