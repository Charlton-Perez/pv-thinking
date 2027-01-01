/* Site shell. A tool is one script that calls PVSite.registerTab({...}); see README.md. */
(function () {
  'use strict';
  const tabs = [];
  const el = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'on') for (const [n, f] of Object.entries(v)) e.addEventListener(n, f);
      else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v);
    }
    e.append(...kids); return e;
  };
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem('pvsite.' + k)); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem('pvsite.' + k, JSON.stringify(v)); } catch (_) { /* storage unavailable */ } }
  };

  // Shared control builders, so that every tab looks and behaves the same
  let uid = 0;
  const ui = {
    slider({ label, min, max, step, value, format = String, onInput }) {
      const id = 'c' + (++uid), out = el('output', { for: id });
      const input = el('input', { type: 'range', id, min: String(min), max: String(max), step: String(step) });
      const show = () => { const t = format(+input.value); out.textContent = t; input.setAttribute('aria-valuetext', t); };
      input.value = value; show();
      input.addEventListener('input', () => { show(); onInput(+input.value); });
      return { node: el('div', { class: 'ctl' }, el('label', { for: id }, label), out, input), set(v) { input.value = v; show(); } };
    },
    toggle({ label, value, onInput }) {
      const input = el('input', { type: 'checkbox' }); input.checked = value;
      input.addEventListener('change', () => onInput(input.checked));
      return { node: el('label', { class: 'check' }, input, el('span', {}, label)), set(v) { input.checked = v; } };
    },
    select({ label, options, value, onInput }) {
      const id = 'c' + (++uid), s = el('select', { id }, ...options.map(([v, t]) => el('option', { value: v }, t)));
      s.value = value; s.addEventListener('change', () => onInput(s.value));
      return { node: el('div', { class: 'ctl' }, el('label', { for: id }, label), s), set(v) { s.value = v; } };
    }
  };

  /* On a phone the controls sit below the figure, so they are docked to the bottom of the screen while the figure is in
     view (styles: "Phones" in site.css). Call once a tool is mounted. The dock's top row, always showing, has the play or
     preset buttons and a button to fold the rest away. Anything in the view marked data-dock moves into the dock on a phone. */
  const DOCKED = matchMedia('(max-width:599px),(max-width:820px) and (min-height:501px)');
  function dock(panel) {
    for (const tool of panel.querySelectorAll('.tool')) {
      const controls = tool.querySelector('.controls'), figure = tool.querySelector('.view canvas');
      if (!controls || !figure || controls.querySelector('.dockbar')) continue;
      const first = controls.firstElementChild, play = first && first.classList.contains('play') ? first : null;
      const fold = el('button', { type: 'button', class: 'fold', 'aria-expanded': 'true', on: { click: () => {
        const open = !controls.classList.toggle('folded'); fold.setAttribute('aria-expanded', String(open)); fold.textContent = open ? 'Hide' : 'Show';
      } } }, 'Hide');
      fold.setAttribute('aria-label', 'Tool controls');
      const bar = el('div', { class: 'dockbar' }, ...(play ? [play] : []), fold);
      controls.prepend(bar);
      const moved = [...tool.querySelectorAll('.view [data-dock]')].map(node => ({ node, home: document.createComment('') }));
      for (const m of moved) m.node.before(m.home);
      // With no play buttons, the top row holds the preset buttons, or else a heading
      const presets = play ? null : controls.querySelector(':scope>.presets'), title = el('strong', {}, 'Controls');
      const top = presets && { node: presets, home: document.createComment('') };
      if (top) presets.before(top.home); else if (!play) bar.prepend(title);
      const place = () => {
        if (DOCKED.matches) { bar.after(...moved.map(m => m.node)); if (top) bar.prepend(presets); }
        else for (const m of top ? [top, ...moved] : moved) m.home.after(m.node);
      };
      if (moved.length || top) { place(); DOCKED.addEventListener('change', place); }
      // Wait until the top of the figure is above the dock, so that the introduction can be read first
      controls.classList.add('waiting');
      new IntersectionObserver(es => controls.classList.toggle('waiting', !es[es.length - 1].isIntersecting), { root: document, rootMargin: '100000px 0px -40% 0px' }).observe(figure);
    }
  }

  /* Call before redrawing a canvas. `look` names whatever changes in steps (a colour scale, a contour interval, an axis). When it
     differs from last time, a copy of the old picture fades out over the new one, so that the step is not a jolt. */
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  function fade(canvas, look) {
    const was = canvas.dataset.look; canvas.dataset.look = look;
    if (was === undefined || was === look || still.matches || !canvas.width || !canvas.clientWidth) return;
    const next = canvas.nextElementSibling; if (next && next.matches('.ghost')) next.remove();
    const g = el('canvas', { class: 'ghost', 'aria-hidden': 'true' }); g.width = canvas.width; g.height = canvas.height; g.getContext('2d').drawImage(canvas, 0, 0);
    g.style.cssText = `position:absolute;pointer-events:none;left:${canvas.offsetLeft}px;top:${canvas.offsetTop}px;width:${canvas.clientWidth}px;height:${canvas.clientHeight}px`;
    canvas.after(g); g.animate([{ opacity: 1 }, { opacity: 0 }], 260).onfinish = () => g.remove();
  }

  // Clear a canvas and its drawing settings. Setting its width does the same but is much slower
  const wipe = c => { if (c.reset) c.reset(); else c.canvas.width = c.canvas.width; };

  let current = null;
  function show(id, focus) {
    const t = tabs.find(x => x.id === id) || tabs[0];
    if (!t) return;
    for (const x of tabs) {
      const on = x === t;
      x.btn.setAttribute('aria-selected', String(on)); x.btn.tabIndex = on ? 0 : -1; x.panel.hidden = !on;
    }
    if (!t.mounted) { t.mounted = true; t.mount(t.panel, { el, ui, store }); dock(t.panel); }
    if (t.onShow) t.onShow();
    if (focus) t.btn.focus();
    current = t;
  }

  window.PVSite = {
    el, ui, store, dock, fade, wipe,
    registerTab(t) { tabs.push(t); },
    start() {
      const bar = document.getElementById('tabs'), main = document.getElementById('panels');
      for (const t of tabs) {
        t.panel = el('section', { id: 'panel-' + t.id, role: 'tabpanel', 'aria-labelledby': 'tab-' + t.id, hidden: true });
        t.btn = el('button', { id: 'tab-' + t.id, type: 'button', role: 'tab', 'aria-controls': 'panel-' + t.id,
          on: { click: () => { history.replaceState(null, '', '#' + t.id); show(t.id); } } }, t.title);
        bar.append(t.btn); main.append(t.panel);
      }
      bar.addEventListener('keydown', e => {
        const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return;
        const n = tabs[(tabs.indexOf(current) + d + tabs.length) % tabs.length];
        history.replaceState(null, '', '#' + n.id); show(n.id, true); e.preventDefault();
      });
      addEventListener('hashchange', () => show(location.hash.slice(1)));
      show(location.hash.slice(1));
    }
  };
})();
