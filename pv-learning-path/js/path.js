/* The path itself: home page, step pages, progress, and the places where the tools are mounted. */
(function () {
  'use strict';
  const { el, ui, store, tools } = PVSite, STEPS = window.PATH_STEPS, root = document.getElementById('path');
  const done = store.get('path.done') || {}, said = store.get('path.said') || {};
  const has = t => !!tools[t.id];
  const button = (text, click, attrs = {}) => el('button', { type: 'button', ...attrs, on: { click } }, text);
  const go = hash => { if (location.hash === '#' + hash) route(); else location.hash = hash; };

  // ---- the drawn tropopause on the home page
  const bump = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
  const g = x => bump(x, 300, 95) - 0.75 * bump(x, 560, 100) + 0.7 * bump(x, 840, 85);
  const trop = x => 135 + 85 * g(x);
  const line = f => 'M' + Array.from({ length: 101 }, (_, i) => `${i * 10} ${f(i * 10).toFixed(1)}`).join('L');
  const theta = [20, 50, 80].map(b => line(x => b + 26 * g(x) * Math.exp(-(135 - b) / 110)))
    .concat([245, 275, 305, 330].map(b => line(x => b - 34 * g(x) * Math.exp(-(b - 220) / 80))));
  const SECTION = `<svg viewBox="0 0 1000 360" preserveAspectRatio="none" aria-hidden="true"><path class="strat" d="${line(trop)}L1000 0L0 0Z"/>${theta.map(d => `<path class="theta" d="${d}"/>`).join('')}<path class="trop" d="${line(trop)}"/><rect class="earth" y="350" width="1000" height="10"/></svg>`;
  const SHIFT = [[0, 0], [-42, 0], [34, 14], [44, 0], [-22, 6], [-42, 0], [30, 4]];

  // ---- sketches that hold the place of tools still to come
  const ring = (x, y, rx, ry) => `M${x - rx} ${y}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0z`;
  const SKETCH = {
    'stretch-column': `<path class="theta" d="M20 90C170 90 190 45 270 45H380M20 140C170 140 190 185 270 185H380"/><path class="ink" d="${ring(100, 90, 45, 10)}${ring(100, 140, 45, 10)}M55 90V140M145 90V140M170 115H240M230 109L240 115L230 121"/><path class="trop" d="${ring(290, 45, 22, 7)}${ring(290, 185, 22, 7)}M268 45V185M312 45V185"/>`,
    heating: `<path class="up" d="${ring(200, 160, 80, 26)}"/><path class="down" d="${ring(200, 55, 100, 26)}"/><path class="ink" d="M200 185V32M193 43L200 32L207 43"/><path class="theta" d="M40 20V200"/><path class="trop" d="M40 20C40 60 100 80 100 108S40 160 40 200"/>`,
    'tropopause-map': `<path class="strat" d="M0 0H400V70C340 60 320 90 280 90C240 90 250 170 205 175C160 175 175 80 130 70C90 60 50 95 0 85z"/><path class="trop" d="M0 85C50 95 90 60 130 70C175 80 160 175 205 175C250 170 240 90 280 90C320 90 340 60 400 70"/><path class="theta" d="M0 55C50 65 90 35 145 48C190 60 175 140 205 142C235 140 230 65 275 62C320 60 340 35 400 45M0 120C60 130 90 100 120 115C150 135 150 200 205 202C260 200 255 125 290 122C330 120 350 95 400 100"/>`
  };

  // ---- home
  const home = el('main', { class: 'home' });
  function drawHome() {
    const n = STEPS.filter(s => done[s.slug]).length, first = STEPS.findIndex(s => !done[s.slug]);
    const next = STEPS[Math.max(first, 0)], where = first < 0 ? 'Go back to step 1' : n ? `Continue with step ${first + 1}` : 'Start with step 1';
    const section = el('div', { class: 'section' });
    section.innerHTML = SECTION;
    section.append(el('span', { class: 'air top' }, 'Stratosphere, high PV'), el('span', { class: 'air low' }, 'Troposphere, low PV'),
      ...STEPS.map((s, i) => {
        const x = 75 + i * 141.6, d = done[s.slug];
        return el('a', { class: 'stop', href: '#' + s.slug, 'aria-label': `Step ${i + 1}, ${s.name}${d ? ', done' : ''}`, style: `left:${x / 10}%;top:${trop(x).toFixed(0)}px` },
          el('b', { class: d ? 'dot done' : 'dot' }, d ? '✓' : String(i + 1)), el('span', { style: `transform:translate(${SHIFT[i][0]}px,${SHIFT[i][1]}px)` }, s.name));
      }));
    home.replaceChildren(
      el('div', { class: 'band' }, el('div', { class: 'wrap' }, el('h1', { tabIndex: -1 }, 'PV thinking'),
        el('p', { class: 'lead' }, 'Seven steps from one conserved quantity to reading a real weather map. Follow the tropopause from left to right, or start anywhere.'),
        el('div', { class: 'row' }, button(where, () => go(next.slug), { class: 'main' }), el('span', {}, `${n} of ${STEPS.length} steps done`)))),
      section,
      el('div', { class: 'wrap list' }, el('h2', {}, 'What each step answers'),
        el('ol', {}, ...STEPS.map((s, i) => el('li', {}, el('a', { href: '#' + s.slug }, el('b', {}, String(i + 1)), el('strong', {}, s.name), el('span', {}, s.q),
          el('small', {}, done[s.slug] ? 'Done' : s.tools.some(has) ? (s.tools.length > 1 ? s.tools.length + ' tools' : '1 tool') : 'Tool to come')))))));
  }

  // ---- step pages, each built on first visit so that a tool keeps its state
  const pages = {};
  function build(s, i) {
    const p = pages[s.slug] = { node: el('main', { class: 'step' }), panels: [], at: 0 };
    const stops = STEPS.map((t, k) => el('a', { class: 'dot', href: '#' + t.slug }));
    p.progress = () => stops.forEach((a, k) => {
      const d = done[STEPS[k].slug]; a.textContent = d ? '✓' : String(k + 1); a.className = 'dot' + (d ? ' done' : '') + (k === i ? ' here' : '');
      a.setAttribute('aria-label', `Step ${k + 1}, ${STEPS[k].name}${d ? ', done' : ''}`); k === i ? a.setAttribute('aria-current', 'step') : 0;
      doneBtn.textContent = done[s.slug] ? 'Mark as not done' : 'Mark step as done'; doneBtn.setAttribute('aria-pressed', String(!!done[s.slug]));
    });
    const reply = el('div', { 'aria-live': 'polite' });
    const say = [true, false].map(v => button(v ? 'True' : 'False', () => { said[s.slug] = v; store.set('path.said', said); answer(); }));
    const answer = () => {
      const v = said[s.slug];
      say.forEach((b, k) => b.setAttribute('aria-pressed', String(v === (k === 0))));
      reply.replaceChildren(...(typeof v !== 'boolean' ? [] : [el('p', { class: 'warn' }, el('strong', {}, v === s.answer ? 'Yes. ' : `It is ${s.answer ? 'true' : 'false'}. `), s.why)]));
    };
    const doneBtn = button('', () => { done[s.slug] = !done[s.slug]; store.set('path.done', done); p.progress(); }, { class: 'plain' });
    const nextStep = STEPS[i + 1];

    const pick = s.tools.map((t, k) => button(t.title, () => { history.replaceState(null, '', '#' + t.id); p.open(k); }));
    const ground = el('p', { class: 'ground' }), holder = el('div', { class: 'holder' });
    p.open = k => {
      p.at = k;
      pick.forEach((b, j) => b.setAttribute('aria-pressed', String(j === k)));
      const t = s.tools[k];
      ground.hidden = !t.ground; ground.replaceChildren(el('strong', {}, 'At the ground: '), t.ground || '');
      p.panels.forEach((x, j) => { if (x && j !== k) x.hidden = true; });
      if (!p.panels[k]) {
        const panel = p.panels[k] = el('section', { 'aria-label': t.title });
        holder.append(panel);
        if (has(t)) {
          try { tools[t.id].mount(panel, { el, ui, store }); PVSite.dock(panel); }
          catch (e) { console.error(e); panel.replaceChildren(el('p', { class: 'warn' }, 'This tool did not load. Reload the page to try again.')); }
        } else {
          const pic = el('div', { class: 'place' });
          pic.innerHTML = `<svg viewBox="0 0 400 220" aria-hidden="true">${SKETCH[t.id] || ''}</svg>`;
          pic.append(el('p', {}, el('strong', {}, `${t.title} is being built.`)), el('p', {}, 'The working tool will appear here.'));
          panel.append(pic);
        }
      }
      p.panels[k].hidden = false;
      if (has(t) && tools[t.id].onShow) tools[t.id].onShow();
    };
    const toTool = k => { history.replaceState(null, '', '#' + s.tools[k].id); p.open(k); bar.scrollIntoView({ block: 'start' }); pick[k].focus({ preventScroll: true }); };
    const bar = el('div', { class: 'picker' }, ...pick);
    const ready = s.tools.some(has);

    p.node.append(
      el('div', { class: 'band' }, el('div', { class: 'wrap' },
        el('nav', { 'aria-label': 'Steps' }, el('a', { href: '#home' }, 'All steps'), ...stops),
        el('h1', { tabIndex: -1 }, s.name), el('p', { class: 'lead' }, s.q))),
      el('div', { class: 'wrap' },
        el('div', { class: 'brief' },
          el('div', {}, el('h2', {}, 'Before you start: true or false?'), el('p', { class: 'claim' }, s.claim), el('div', { class: 'row' }, ...say), reply,
            ...(s.checked ? [] : [el('p', { class: 'draft' }, 'Draft statement, not checked yet.')])),
          el('div', {}, el('h2', {}, ready ? 'In the tool' : 'What you will do'), el('ol', {}, ...s.do.map(([t, k]) => el('li', {}, t,
            ...(s.tools.length > 1 ? [' ', button(s.tools[k].title, () => toTool(k), { class: 'link', 'aria-label': 'Open ' + s.tools[k].title })] : [])))))),
        bar, ground, holder,
        el('div', { class: 'end' },
          el('div', {}, el('h2', {}, 'Read more'), el('ul', {}, ...s.refs.map(r => el('li', {}, r.href ? el('a', { href: r.href }, r.who) : r.who, '. ' + r.what + '.')))),
          el('div', { class: 'row' }, doneBtn, button(nextStep ? `Next: ${nextStep.name}` : 'Back to all steps', () => go(nextStep ? nextStep.slug : 'home'), { class: 'main' })))));
    answer();
    return p;
  }

  // ---- addresses: #home, #step-3, or a tool's own id such as #pv-superposition
  let shown = null;
  function route() {
    const h = location.hash.slice(1);
    let i = STEPS.findIndex(s => s.slug === h), k = -1;
    if (i < 0) STEPS.forEach((s, n) => s.tools.forEach((t, j) => { if (t.id === h) { i = n; k = j; } }));
    if (shown) shown.panels.forEach(x => { if (x) x.hidden = true; }); // hidden panels pause their animations
    const first = !root.firstChild;
    if (i < 0) { shown = null; drawHome(); root.replaceChildren(home); }
    else {
      const p = shown = pages[STEPS[i].slug] || build(STEPS[i], i);
      root.replaceChildren(p.node); p.progress(); p.open(k < 0 ? p.at : k);
    }
    if (!first) { scrollTo(0, 0); root.querySelector('h1').focus({ preventScroll: true }); }
  }
  addEventListener('hashchange', route);
  route();
})();
