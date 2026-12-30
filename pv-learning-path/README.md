# PV learning path

A seven-step path through PV thinking, with the interactive tools placed inside the steps. Plain JavaScript, no server,
no dependencies. The tools are not copied here: `index.html` loads them from `../pv-website`, so a fix there reaches
both sites. Keep the two folders side by side, on disk and on GitHub Pages.

- `js/steps.js` all the wording: statements, answers, tasks, references, what each tool assumes at the ground
- `js/path.js` home page, step pages, progress (kept in the reader's own browser)
- `js/host.js` catches the tools as they register
- `css/path.css` the path's own styles

## When a tool is added to pv-website

1. Add its tab there as that README describes. Ids the path already expects: `stretch-column`, `pv-advection`, `heating`, `tropopause-map`.
2. Run `node build.js` here. It copies the script lines from `../pv-website/index.html`, writes the one-file copy in
   `dist/`, and lists any tab that has no step.
3. In `js/steps.js`, add the tool's `ground` line and make the tasks match its controls.

Addresses: `#home`, `#step-3`, or a tool's id, such as `#pv-superposition`.
A statement marked `checked: false` shows a draft note. All seven were checked on 29 December 2026.
