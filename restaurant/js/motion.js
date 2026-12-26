/* KaiŹen — how the words arrive. Everything lies on the runway; this decides how each line of it comes in.
   rise: words come up from behind a line · lit: words light up as you travel · fly: words come in wide and close up
   code: letters run through symbols until they fit · flick: words switch on in no order · fold: opens out of a line */
window.KZMotion = function (items) {
  'use strict';
  const SIGNS = '#%&@*+=/?;:<>', clamp = (x, a, b) => x < a ? a : x > b ? b : x, span = (x, a, b) => clamp((x - a) / (b - a), 0, 1);
  const all = (s, r) => [...r.querySelectorAll(s)], SKIP = '.btn,.count,a,button,summary,#clock,#visits,[data-count]';
  const split = (el, inner) => { // every word gets a span of its own; the text itself does not change
    const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), list = [], out = []; let n; while ((n = tw.nextNode())) if (!n.parentElement.closest(SKIP) || !el.contains(n.parentElement.closest(SKIP))) list.push(n);
    for (const t of list) { const f = document.createDocumentFragment(); for (const part of t.data.split(/(\s+)/)) { if (!part) continue; if (/^\s+$/.test(part)) { f.append(part); continue; } const w = document.createElement('span'); w.className = 'w'; if (inner) { const i = document.createElement('span'); i.textContent = part; w.append(i); } else w.textContent = part; w.style.setProperty('--n', out.length); out.push(w); f.append(w); } t.replaceWith(f); }
    el.style.setProperty('--t', out.length); return out;
  };

  /* letters that run through symbols before they settle */
  const running = new Set();
  const code = (el, dur, late) => {
    for (const r of running) if (r.el === el) { if (!late) return; el.textContent = r.text; running.delete(r); }
    const text = el.textContent; if (!text.trim()) return; const n = text.length;
    running.add({ el, text, t: -(late || 0), dur, at: [...text].map((c, i) => (.12 + .55 * i / n + .33 * Math.random()) * dur), was: -1 }); if (late) el.style.opacity = 0;
  };
  const tick = dt => {
    for (const r of running) {
      r.t += dt; if (r.t < 0) continue; if (r.el.style.opacity === '0') r.el.style.opacity = '';
      if (r.t >= r.dur) { r.el.textContent = r.text; if (r.done) r.done(); running.delete(r); continue; }
      const step = Math.floor(r.t / .045); if (step === r.was) continue; r.was = step; let s = '';
      for (let i = 0; i < r.text.length; i++) { const c = r.text[i]; s += /\s/.test(c) || r.t >= r.at[i] ? c : r.t > r.at[i] - .22 ? SIGNS[(i * 7 + step * 5) % SIGNS.length] : '\u2007'; } r.el.textContent = s;
    }
  };
  // a label in the fixed frame: it keeps its width while its letters run
  const label = (el, dur, late, text) => {
    for (const r of running) if (r.el === el) { el.textContent = r.text; running.delete(r); if (r.done) r.done(); }
    if (text !== undefined) el.textContent = text; else { const w = el.getBoundingClientRect().width; if (w) { el.style.minWidth = w + 'px'; } }
    code(el, dur || .5, late); for (const r of running) if (r.el === el) r.done = () => { el.style.minWidth = ''; };
  };

  for (const q of items) {
    const el = q.el, m = q.m = { on: false, t: 0, g: 1, lit: [], fly: [], code: [] }; if ('ink' in el.dataset) continue;
    const kind = (p, k) => { p.classList.add(k); return split(p, k === 'rise'); };
    if (el.classList.contains('way')) { kind(el, 'code'); m.code.push(el); }
    else if (el.classList.contains('say')) { kind(el, 'fly'); m.fly.push({ el }); }
    else if (el.classList.contains('note')) kind(el, 'flick').forEach(w => w.style.setProperty('--r', Math.random().toFixed(2)));
    else if (q.hero) all('p:not(.hero-go)', el).forEach(p => kind(p, 'rise').forEach(w => w.style.setProperty('--gap', '16ms'))), all('.btn', el).forEach(p => { p.classList.add('fold'); p.style.setProperty('--n', 1); });
    else {
      all('h2,h3', el).forEach(p => { if (!p.closest('#foot') && !p.matches('[data-open]')) kind(p, 'rise'); });
      all('.serif', el).forEach(p => { kind(p, 'code'); m.code.push(p); });
      all('p', el).forEach(p => { if (p.closest('details,.serif,.count,#foot,[data-address],[data-sum]') || p.classList.contains('hero-go')) return; kind(p, 'lit'); m.lit.push({ el: p }); });
      all('.bill li,fieldset,.pair,.btn,#foot>div', el).forEach((p, i) => { p.classList.add('fold'); p.style.setProperty('--n', i % 6); });
      all('details', el).forEach(p => p.style.setProperty('--n', [...p.parentNode.children].indexOf(p)));
    }
  }

  // where the lines break is only known once everything has its width
  const layout = q => {
    const m = q.m; for (const p of m.lit) { p.y = p.el.offsetTop; p.h = p.el.offsetHeight; }
    for (const p of m.fly) { let top = -1e9, l = -1, n = 0; for (const w of all('.w', p.el)) { if (w.offsetTop > top + 6) { top = w.offsetTop; l++; n = 0; } w.style.setProperty('--n', n++); w.style.setProperty('--l', l); } p.lines = l + 1; }
    for (const p of m.code) { const ws = all('.w', p); ws.forEach(w => { w.style.width = ''; }); const wd = ws.map(w => w.offsetWidth); ws.forEach((w, i) => { w.style.width = wd[i] + 1 + 'px'; }); }
  };
  const set = (p, k) => { if (p.k === undefined || Math.abs(p.k - k) > .004 || (k !== p.k && (k === 0 || k === 1))) { p.k = k; p.el.style.setProperty('--k', k.toFixed(3)); } };
  /* near: how far its nearest edge is from your feet · h: its length on the road */
  const step = (q, near, h, U, dt, ready) => {
    const m = q.m, edge = near + h; if (!m) return;
    if (!m.on && ready && (q.hero || edge > 40 * U)) { m.on = true; m.t = near > 760 * U ? 9 : 0; q.el.classList.add('go'); if (!m.t) m.code.forEach(p => all('.w', p).forEach((w, i) => code(w, .62, .001 + (q.plate ? .30 : .05) + i * .035))); }
    else if (m.on && !q.hero && edge < -90 * U) { m.on = false; m.t = 0; q.el.classList.remove('go'); }
    m.t += dt; m.g = !q.plate ? 1 : m.on ? 1 - Math.pow(1 - clamp(m.t / .95, 0, 1), 4) : 0;
    for (const p of m.lit) set(p, m.on ? Math.min(span(m.t, .30, 1.0), span(edge - p.y - p.h / 2, -170 * U, 70 * U)) : 0);
    for (const p of m.fly) set(p, m.on ? span(near + h / 2, -110 * U, 90 * U) : 0);
  };
  return { layout, step, tick, label };
};
