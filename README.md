# PV thinking

Interactive teaching tools for potential vorticity (PV) in the atmosphere, for final-year undergraduate and MSc
students. Plain JavaScript with no build step, server or dependencies.

- `index.html` opens the learning path
- `pv-learning-path/` seven steps through PV thinking, with the tools placed inside the steps ([README](pv-learning-path/README.md))
- `pv-website/` the same tools on their own, one tab each ([README](pv-website/README.md))

The learning path loads the tools from `../pv-website`, so keep the two folders side by side.

## Try it on your computer

Open `index.html` in a browser, or run `python3 -m http.server` here and go to http://localhost:8000.

## Check it

`for t in pv-website/tests/*.test.js; do node "$t" || break; done` (Node.js, nothing to install)

## Data

The tropopause maps contain modified Copernicus Climate Change Service information from ERA5, read from ARCO-ERA5
(CC BY 4.0). See `pv-website/tools/make_map_data.py`.
