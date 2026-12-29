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

  let current = null;
  function show(id, focus) {
    const t = tabs.find(x => x.id === id) || tabs[0];
    if (!t) return;
    for (const x of tabs) {
      const on = x === t;
      x.btn.setAttribute('aria-selected', String(on)); x.btn.tabIndex = on ? 0 : -1; x.panel.hidden = !on;
    }
    if (!t.mounted) { t.mounted = true; t.mount(t.panel, { el, ui, store }); }
    if (t.onShow) t.onShow();
    if (focus) t.btn.focus();
    current = t;
  }

  window.PVSite = {
    el, ui, store,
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
