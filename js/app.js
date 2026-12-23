/* KaiŹen — director. Reads the scroll position, drives along the runway, stands each slab up to be
   read when it arrives, and decides which form the particle field takes beside it. */
(function () {
  'use strict';
  const CONFIG = {
    email: 'hello@kaizen.example', // ← replace with your real address
    particles: { desktop: 131072, mobile: 49152 }
  };

  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const root = document.documentElement, params = new URLSearchParams(location.search);
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
  const span = (x, a, b) => clamp((x - a) / (b - a), 0, 1), ease = t => t * t * (3 - 2 * t), io = t => t < .5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mobile = () => innerWidth <= 860;
  const rgb = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(v => v / 255);
  const INKD = [.105, .10, .11], INKL = [.945, .935, .91];
  const LAYERS = ['bowl', 'curve', 'enso', 'crane', 'temari', 'koi', 'bonsai', 'torii', 'wave', 'fuji', 'daruma', 'kanji', 'kaizen', 'wordmark', 'wall', 'scene'];

  /* The runway, stop by stop. road: colour of the stretch · light: is it dark enough for white paint?
     hold: how many screens of scrolling the slab stays up to be read · side: where the slab stands */
  const STOPS = [
    { id: 'top', name: 'KaiŹen', word: 'KaiŹen', road: 0xCBCBCA, light: 0, form: 'bowl', hold: 2.5, side: 'poster' },
    { id: 'method', name: 'Method', word: 'Method', road: 0xE8391D, light: 1, form: 'kaizen', hold: .8, side: 'L' },
    { id: 'curve', name: 'The sum', word: 'The sum', road: 0x1D1D20, light: 1, form: 'curve', hold: 2, side: 'L' },
    { id: 'services', name: 'Services', word: 'Services', road: 0x46296B, light: 1, form: 'enso', hold: 2.6, side: 'R' },
    { id: 'torii', name: 'Arrive', word: 'Arrive', road: 0x0F4739, light: 1, form: 'torii', hold: .7, side: 'L' },
    { id: 'wave', name: 'Momentum', word: 'Momentum', road: 0xE9DEC4, light: 0, form: 'wave', hold: .7, side: 'R' },
    { id: 'fuji', name: 'Long view', word: 'Long view', road: 0x1B3E7C, light: 1, form: 'fuji', hold: .9, side: 'L' },
    { id: 'promise', name: 'Promise', word: 'Promise', road: 0xE9AE3F, light: 0, form: 'bowl', hold: .7, side: 'R' },
    { id: 'steps', name: 'Steps', word: 'Steps', road: 0xF6F5F1, light: 0, form: 'daruma', hold: 2.4, side: 'L' },
    { id: 'questions', name: 'Questions', word: 'Questions', road: 0xCBCBCA, light: 0, form: 'kanji', hold: .8, side: 'R' },
    { id: 'start', name: 'Start', word: '', road: 0xFCFCFB, light: 0, form: 'wall', hold: 4.6, side: 'screen' },
    { id: 'footer', name: 'The end', word: '', road: 0x141416, light: 1, form: 'wordmark', hold: .3, side: 'wide' }
  ];
  const CALLS = { bowl: ['Kintsugi', 'a bowl mended with gold'], kaizen: ['改善', 'change, for the better'], curve: ['365 days', 'each 1% taller'], enso: ['Ensō', 'one stroke'], crane: ['Orizuru', 'one folded sheet'], temari: ['Temari', 'many threads'], koi: ['Koi', 'never quite still'], bonsai: ['Bonsai', 'shaped weekly'], torii: ['Torii', 'the gate'], wave: ['Nami', 'the wave'], fuji: ['Fuji', 'the long view'], daruma: ['Daruma', 'a goal with two eyes'], kanji: ['改善', 'kaizen'], wordmark: ['KaiŹen', 'the same particles'] };
  STOPS.forEach(s => { s.el = $('#' + s.id); s.c = rgb(s.road); s.inky = s.el.classList.contains('inky'); });
  let at = 0; // the stop we are at, or heading for

  $$('[data-mail]').forEach(a => { a.href = 'mailto:' + CONFIG.email; if (a.hasAttribute('data-mail-text')) a.textContent = CONFIG.email; });

  /* ================= engine ================= */
  const N = +params.get('n') || (mobile() || (navigator.hardwareConcurrency || 8) <= 4 ? CONFIG.particles.mobile : CONFIG.particles.desktop);
  let E = null;
  try { E = params.has('nogl') ? null : window.KZEngine($('#field'), { count: N, layers: LAYERS, width: innerWidth, height: innerHeight }); } catch (e) { console.error(e); }
  root.classList.add(E ? 'gl' : 'nogl');
  $$('[data-count]').forEach(e => e.textContent = N.toLocaleString('en'));

  { const m = $('.marquee div'); m.append(...[...m.children].map(c => c.cloneNode(true))); }

  /* tabs, accordion, menu, clock */
  const tabs = $$('[role=tab]'), pick = t => tabs.forEach(x => { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; $('#' + x.getAttribute('aria-controls')).hidden = !on; });
  tabs.forEach((t, i) => { t.onclick = () => pick(t); t.onkeydown = e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; pick(n); n.focus(); } }; });
  $$('details').forEach(d => d.addEventListener('toggle', () => { if (d.open) $$('details', d.parentNode).forEach(o => { if (o !== d) o.open = false; }); }));
  const sheet = $('#sheet'), burger = $('#burger'), menu = on => { sheet.hidden = !on; burger.setAttribute('aria-expanded', on); burger.textContent = on ? 'Close' : 'Menu'; root.classList.toggle('menu', on); };
  burger.onclick = () => menu(sheet.hidden); addEventListener('keydown', e => { if (e.key === 'Escape') menu(false); });
  const tick = () => { const d = new Date(); $('#clock').innerHTML = d.toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + '<br>' + d.toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' }); }; tick(); setInterval(tick, 1000);

  if (!E) { // plain page: ordinary anchors, everything visible
    $$('a[href="#principles"]').forEach(a => a.setAttribute('href', '#torii')); $$('#stepRows li').forEach(l => l.classList.add('on')); $('#finalCta').classList.add('on'); $$('#sheet a').forEach(a => a.addEventListener('click', () => menu(false))); return;
  }

  /* smooth scroll, and travel to a stop */
  let lenis = null;
  if (!REDUCED && window.Lenis && !params.has('raw')) lenis = new window.Lenis({ autoRaf: false, lerp: .095, wheelMultiplier: .95 });
  const goTo = i => {
    i = clamp(i, 0, STOPS.length - 1); menu(false); const s = STOPS[i], k = { top: 0, start: .86, services: .08, steps: .06, curve: .5 }[s.id], y = Math.round(s.a + s.hold * VH * (k === undefined ? .35 : k));
    lenis ? lenis.scrollTo(y, { duration: clamp(Math.abs(y - scrollY) / 4200, 1.5, 4.2), easing: io }) : scrollTo(0, y);
  };
  const jumpTo = id => { const i = STOPS.findIndex(s => '#' + s.id === (id === '#principles' ? '#torii' : id)); if (i >= 0) goTo(i); };
  document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (a && a.getAttribute('href').length > 1) { e.preventDefault(); jumpTo(a.getAttribute('href')); history.replaceState(null, '', a.getAttribute('href')); } });
  $('#prev').onclick = () => goTo(at - 1); $('#next').onclick = () => goTo(at + 1);
  // the keyboard drives too: focusing something on a slab brings that slab up
  $('#stage').addEventListener('focusin', e => { if (!e.target.matches(':focus-visible')) return; const i = STOPS.findIndex(s => s.el.contains(e.target)); if (i >= 0 && i !== at) goTo(i); });
  const index = $('#index'); STOPS.slice(0, -1).forEach(s => { const a = document.createElement('a'); a.href = '#' + s.id; a.textContent = s.name; index.append(a); s.link = a; });

  /* ================= forms ================= */
  // ext: half extents to fit into the slot; rot(t,P): resting pose; size: point size factor
  const POSE = {
    bowl: { ext: [1.04, .80], rot: t => [.42, t * .22, 0], size: 1.62, tilt: .16, oy: .02 },
    curve: { ext: [2.0, .96], rot: (t, P) => [.34, -.62 + P * .34, 0], size: 1.42, tilt: .10, oy: -.02, foot: .60, cap: [.86, .40], m: { foot: .98, ext: [1.74, .96], rot: (t, P) => [.40, -1.16 + P * .30, 0] } },
    enso: { ext: [1.12, 1.08], rot: t => [.05, Math.sin(t * .35) * .28, 0], size: 1.10, tilt: .25 },
    crane: { ext: [1.22, 1.0], rot: t => [.46, -.92 + Math.sin(t * .28) * .30, 0], size: 1.42, tilt: .25, oy: -.12 },
    temari: { ext: [1.12, 1.04], rot: t => [.32, t * .28, .12], size: 1.62, tilt: .2 },
    koi: { ext: [1.02, .92], rot: () => [-.52, 0, 0], size: 1.32, tilt: .2, foot: .78 },
    bonsai: { ext: [1.16, 1.02], rot: t => [.14, t * .20, 0], size: 1.38, tilt: .15, oy: .02 },
    torii: { ext: [1.32, 1.20], rot: t => [.10, .30 + Math.sin(t * .22) * .20, 0], size: 1.62, tilt: .16, oy: .06 },
    wave: { ext: [1.62, .92], rot: t => [.17, -.10 + Math.sin(t * .2) * .10, 0], size: 1.55, tilt: .12, oy: -.10 },
    fuji: { ext: [1.62, 1.04], rot: t => [.24, Math.sin(t * .16) * .12, 0], size: 1.36, tilt: .10, oy: -.02 },
    daruma: { ext: [1.0, 1.0], rot: t => [.07, Math.sin(t * .4) * .20, Math.sin(t * .8) * .025], size: 1.62, tilt: .3 },
    kanji: { ext: [1.06, .60], rot: t => [.05, Math.sin(t * .5) * .42, 0], size: 1.55, tilt: .3 },
    kaizen: { ext: [1.06, .60], rot: t => [.05, Math.sin(t * .5) * .42, 0], size: 1.65, tilt: .3 },
    wordmark: { ext: [1.03, .34], rot: t => [0, Math.sin(t * .4) * .07, 0], size: 1.0, tilt: .16 }
  };

  /* rasters the workers need: lettering */
  const mask = (text, font, w, accent) => {
    const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); x.font = font; if ('letterSpacing' in x) x.letterSpacing = accent ? '-0.045em' : '0px';
    let m = x.measureText(text); const fs = parseFloat(font.match(/(\d+)px/)[1]), k = w / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight), f = font.replace(/\d+px/, fs * k + 'px');
    x.font = f; if (accent && 'letterSpacing' in x) x.letterSpacing = '-0.045em'; m = x.measureText(text); c.width = w; c.height = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + 2;
    x.font = f; if (accent && 'letterSpacing' in x) x.letterSpacing = '-0.045em'; x.fillStyle = '#fff'; x.fillText(text, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent + 1);
    let box = null;
    if (accent) { const a = x.measureText('Kai').width, b = x.measureText('KaiŹ').width, cap = x.measureText('Z').actualBoundingBoxAscent; box = [a + m.actualBoundingBoxLeft + 12, 0, b + m.actualBoundingBoxLeft, m.actualBoundingBoxAscent - cap - 1]; }
    const d = x.getImageData(0, 0, c.width, c.height).data, o = new Uint8Array(c.width * c.height); for (let i = 0; i < o.length; i++) o[i] = d[i * 4 + 3];
    return { w: c.width, h: c.height, d: o, box };
  };

  const buildForms = masks => { // a small pool of workers, hero first
    const queue = LAYERS.slice(0, 14), hw = navigator.hardwareConcurrency || 4, src = `const K=(${window.KZShapes})();onmessage=e=>{const{name,n,masks}=e.data;const r=K.build(name,n,masks);postMessage({name,r},[r.pos.buffer,r.nrm.buffer,r.col.buffer])}`;
    return new Promise(done => {
      let left = queue.length; const got = (name, r) => { E.upload(name, r); if (name === 'bowl') begin(); if (!--left) done(); };
      let url; try { url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })); } catch (e) { }
      const local = () => { const K = window.KZShapes(), step = () => { const n = queue.shift(); if (!n) return; got(n, K.build(n, N, masks)); setTimeout(step, 30); }; step(); };
      if (!url || !window.Worker) return local();
      for (let i = 0; i < clamp(hw - 2, 1, 4); i++) {
        const w = new Worker(url), next = () => { const name = queue.shift(); if (name) w.postMessage({ name, n: N, masks }); else w.terminate(); };
        w.onmessage = e => { got(e.data.name, e.data.r); next(); }; w.onerror = e => { console.error('form worker', e.message); }; next();
      }
    });
  };

  /* glyph atlas: 96 characters, 16 × 6 */
  const FS = 11, CELL = 64, GF = 42;
  const atlas = () => { const c = document.createElement('canvas'); c.width = 16 * CELL; c.height = 6 * CELL; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.font = `500 ${GF}px Schibsted`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; for (let i = 0; i < 96; i++) x.fillText(String.fromCharCode(i === 7 ? 0x2019 : i + 32), (i % 16 + .5) * CELL, (Math.floor(i / 16) + .5) * CELL + GF * .34); E.glyphs(c); };

  /* the text wall: one particle per character */
  const LINE = "So let's begin with one percent.";
  const TEXT = ["Nobody notices the first improvement. A label that finally makes sense. A page that opens before you have finished the thought. You fix it, you ship it, and nothing seems to happen.", "Then you do it again.", "The trouble with big plans is that they need a big day. The big day moves. People wait for it, and while they wait the thing that is already live goes on being a little bit wrong for everybody who uses it.", "Small changes do not need permission from the future. You can make one before lunch. If it helps, keep it. If it does not, you have lost a morning and learned something no meeting would have told you.", "A craftsman sweeps the workshop at the end of the day. It is not the work, and the work depends on it.", "Look at where people hesitate. Go and stand there. Most of what you need to know is in the pause before the click.", "One percent is almost nothing. That is the point. Almost nothing is something you can do today, and again tomorrow, when you are tired and it is raining and there are eleven other things to do.", "Finished is a feeling. It passes. What stays is the habit of looking at your own work and asking what would make it slightly kinder, slightly faster, slightly more true.", "Keep the parts that work. Mend the parts that broke and let the mend show. A repaired bowl holds the same tea."];
  const code = c => { const k = c === '’' ? 39 : c.charCodeAt(0); return k > 32 && k < 127 ? k : 0; };
  const pack = n => ({ pos: new Float32Array(n * 4), nrm: new Uint8Array(n * 4).fill(128), col: new Uint8Array(n * 4) });
  const buildWall = () => {
    const d = pack(N), x = document.createElement('canvas').getContext('2d'); x.font = `500 ${FS}px Schibsted`; const adv = {}, wd = c => adv[c] || (adv[c] = x.measureText(c).width);
    const W = Math.max(innerWidth, 900) + 260, H = innerHeight + 160, lh = 16, cw = 214, gap = 30, cols = Math.ceil(W / (cw + gap) / 2) * 2 + 1, pts = [], sz = FS * CELL / GF;
    const put = (s, px, py, hi) => { for (const c of s) { const w = wd(c), k = code(c); if (k) pts.push(px + w / 2, py, k, hi); px += w; } };
    const lineW = [...LINE].reduce((a, c) => a + wd(c), 0); put(LINE, -lineW / 2, 0, 1);
    for (let c = 0; c < cols; c++) {
      const cx = (c - (cols - 1) / 2) * (cw + gap) - cw / 2; let y = H / 2 + ((c * 37) % 5) * lh, p = (c * 4) % TEXT.length; y = Math.round(y / lh) * lh; const mid = c === (cols - 1) / 2;
      while (y > -H / 2) { let ln = '', lw = 0; const flush = () => { if (mid && Math.abs(y) < lh * 1.6) y = -2 * lh; put(ln.trim(), cx, y, 0); y -= lh; ln = ''; lw = 0; };
        for (const w of TEXT[p % TEXT.length].split(' ')) { const q = [...w + ' '].reduce((a, k) => a + wd(k), 0); if (lw + q > cw) flush(); ln += w + ' '; lw += q; } flush(); y -= lh; p++; }
    }
    const n = pts.length / 4;
    for (let i = 0; i < N; i++) { const j = (i % n) * 4, k = i * 4, hi = pts[j + 3]; d.pos[k] = pts[j]; d.pos[k + 1] = pts[j + 1]; d.pos[k + 3] = i < n ? sz : 0; d.nrm[k + 3] = pts[j + 2]; d.col[k] = hi ? 232 : 60; d.col[k + 1] = hi ? 57 : 60; d.col[k + 2] = hi ? 29 : 60; d.col[k + 3] = 15; }
    E.upload('wall', d);
  };

  /* the closing picture, painted in layers, then cut into one square per particle with real depth */
  const buildScene = () => {
    const VW = innerWidth * 1.10, VH = innerHeight * 1.10, cols = Math.floor(Math.sqrt(N * VW / VH)), rows = Math.floor(N / cols), cell = VW / cols, S = 2, W = cols * S, H = rows * S, CAM = 1500;
    const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c.getContext('2d', { willReadFrequently: true }); };
    const L = []; const layer = (z, fn, water) => { const x = mk(); fn(x); L.push({ z, water, d: x.getImageData(0, 0, W, H).data }); };
    const hz = H * .66, u = Math.min(W / 1.9, H), lin = (x, y0, y1, st) => { const g = x.createLinearGradient(0, y0, 0, y1); st.forEach(s => g.addColorStop(s[0], s[1])); return g; };
    const rnd = i => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }, sx = W * .60, sy = hz - u * .27, sr = u * .255;
    const ridge = (x, base, amp, f, sd, fill) => { x.fillStyle = fill; x.beginPath(); x.moveTo(0, hz + 2); for (let i = 0; i <= W; i += 2) { const t = i / W * f + sd; x.lineTo(i, base - amp * (.5 + .28 * Math.sin(t * 2.1) + .16 * Math.sin(t * 5.3 + 1) + .07 * Math.sin(t * 13.7) + .035 * Math.sin(t * 31))); } x.lineTo(W, hz + 2); x.fill(); };
    const sky = [[0, '#0d1836'], [.28, '#2a3465'], [.52, '#7a4a78'], [.74, '#d8675a'], [.92, '#f6a868'], [1, '#fbd3a0']];
    layer(-520, x => { x.fillStyle = lin(x, 0, hz, sky); x.fillRect(0, 0, W, H); for (let i = 0; i < 170; i++) { x.fillStyle = `rgba(255,240,220,${.2 + .7 * rnd(i + 3)})`; x.fillRect(rnd(i) * W, Math.pow(rnd(i + 900), 1.7) * hz * .5, S * .9, S * .9); }
      for (let i = 0; i < 9; i++) { const y = hz * (.36 + i * .062), a = rnd(i + 50) * W, w = W * (.16 + .26 * rnd(i + 70)); x.fillStyle = `rgba(255,${196 + i * 5},${170 + i * 3},.20)`; for (const q of [0, 1, 2]) { x.beginPath(); x.roundRect(a - w / 2 + q * w * .22, y + q * u * .010, w * (1 - q * .22), u * .007, u * .004); x.fill(); } } });
    layer(-430, x => { const g = x.createRadialGradient(sx, sy, sr * .8, sx, sy, sr * 2.1); g.addColorStop(0, 'rgba(255,150,90,.55)'); g.addColorStop(1, 'rgba(255,150,90,0)'); x.fillStyle = g; x.fillRect(0, 0, W, hz); x.fillStyle = lin(x, sy - sr, sy + sr, [[0, '#ff6a3c'], [.55, '#ee3a1f'], [1, '#d92a1c']]); x.beginPath(); x.arc(sx, sy, sr, 0, 7); x.fill(); x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 6; i++) x.fillRect(sx - sr, sy + sr * (.28 + i * .125), sr * 2, sr * (.012 + i * .010)); });
    layer(-300, x => { const fx = W * .30, fw = u * .78, fh = u * .43; x.fillStyle = lin(x, hz - fh, hz, [[0, '#3b3f74'], [.6, '#5b4b7e'], [1, '#a5647a']]); x.beginPath(); x.moveTo(fx - fw, hz + 2); x.quadraticCurveTo(fx - fw * .27, hz - fh * .32, fx - u * .055, hz - fh); x.lineTo(fx - u * .02, hz - fh * .982); x.lineTo(fx + u * .015, hz - fh * 1.006); x.lineTo(fx + u * .055, hz - fh * .995); x.quadraticCurveTo(fx + fw * .27, hz - fh * .32, fx + fw, hz + 2); x.fill();
      x.globalCompositeOperation = 'source-atop'; x.fillStyle = '#f6ece6'; x.beginPath(); x.moveTo(fx - u * .3, hz - fh * 1.1); for (let i = 0; i <= 22; i++) { const q = i / 22; x.lineTo(fx - u * .21 + q * u * .42, hz - fh * (i % 2 ? .80 - .16 * rnd(i) : .60 - .10 * rnd(i + 5))); } x.lineTo(fx + u * .3, hz - fh * 1.1); x.fill(); x.fillStyle = 'rgba(40,36,92,.32)'; x.beginPath(); x.moveTo(fx + u * .015, hz - fh * 1.01); x.lineTo(fx + u * .10, hz - fh * .5); x.lineTo(fx + fw, hz); x.lineTo(fx + fw, hz - fh * 1.2); x.fill(); });
    layer(-210, x => { ridge(x, hz, u * .15, 5, 2.2, '#6d4a74'); x.fillStyle = lin(x, hz - u * .07, hz, [[0, 'rgba(252,196,160,0)'], [1, 'rgba(252,196,160,.75)']]); x.globalCompositeOperation = 'source-atop'; x.fillRect(0, hz - u * .07, W, u * .07); });
    layer(-120, x => { ridge(x, hz, u * .085, 8, 7.1, '#3e2f58'); x.fillStyle = '#3e2f58'; for (let i = 0; i < 260; i++) { const q = rnd(i + 300); if (q > .36 && q < .84) continue; const px = q * W, h = u * (.012 + .026 * rnd(i + 600)); x.beginPath(); x.moveTo(px - h * .3, hz); x.lineTo(px, hz - u * .035 - h); x.lineTo(px + h * .3, hz); x.fill(); } });
    const torii = (x, cx, base, s, body, dark, flip) => { const f = flip ? -1 : 1, R = (a, y, w, h, c) => { x.fillStyle = c; x.fillRect(cx + a * s, base - (f > 0 ? (y + h) * s : -y * s), w * s, h * s); };
      for (const k of [-1, 1]) { x.fillStyle = body; x.beginPath(); const q = v => base - f * v * s; x.moveTo(cx + (k * .345 - .035) * s, q(0)); x.lineTo(cx + (k * .305 - .028) * s, q(.86)); x.lineTo(cx + (k * .305 + .028) * s, q(.86)); x.lineTo(cx + (k * .345 + .035) * s, q(0)); x.fill(); R(k * .345 - .045, 0, .09, .085, dark); }
      R(-.42, .62, .84, .052, body); R(-.028, .67, .056, .12, dark); const bar = (y, w, h, l, c) => { x.fillStyle = c; x.beginPath(); const q = v => base - f * v * s; x.moveTo(cx - w * s, q(y + l)); x.quadraticCurveTo(cx, q(y - l * .7), cx + w * s, q(y + l)); x.lineTo(cx + (w + .018) * s, q(y + h + l)); x.quadraticCurveTo(cx, q(y + h - l * .7), cx - (w + .018) * s, q(y + h + l)); x.fill(); }; bar(.80, .49, .048, .028, body); bar(.852, .54, .045, .034, body); bar(.90, .56, .022, .036, dark); };
    const tx = sx + u * .02, ty = hz + u * .055, ts = u * .50;
    layer(0, x => { x.fillStyle = lin(x, hz, H, [[0, '#f7b27a'], [.10, '#d9735f'], [.34, '#74466f'], [.7, '#22254d'], [1, '#0b1128']]); x.fillRect(0, hz, W, H - hz);
      for (let i = 0; i < 900; i++) { const q = Math.pow(rnd(i), 1.6), y = hz + q * (H - hz), spread = sr * (.75 + q * 1.1), cxr = sx + (rnd(i + 2000) - .5) * 2 * spread * rnd(i + 4000), w = u * (.02 + .10 * q) * (.4 + rnd(i + 1000)); x.fillStyle = `rgba(${255},${110 + 90 * rnd(i + 77)},${60 + 60 * rnd(i + 78)},${(.72 - .45 * q)})`; x.fillRect(cxr - w / 2, y, w, S * (.7 + q * 1.6)); }
      for (let i = 0; i < 700; i++) { const q = Math.pow(rnd(i + 5000), 1.3), y = hz + q * (H - hz), w = u * (.03 + .16 * q) * rnd(i + 6000); x.fillStyle = rnd(i + 7000) > .5 ? `rgba(255,200,170,${.20 - .12 * q})` : `rgba(10,14,40,${.12 + .22 * q})`; x.fillRect(rnd(i + 8000) * W, y, w, S * (.6 + 1.4 * q)); }
      x.globalAlpha = .55; torii(x, tx, ty, ts, '#a02a1f', '#1d1230', true); x.globalAlpha = 1; for (let i = 0; i < 120; i++) { x.fillStyle = i % 2 ? 'rgba(243,140,96,.55)' : 'rgba(52,34,74,.4)'; const q = rnd(i + 91); x.fillRect(tx - ts * .6 + rnd(i + 31) * ts * .9, ty + q * ts * .9, ts * .34 * rnd(i + 61), S); } }, 1);
    layer(60, x => torii(x, tx, ty, ts, '#e23a1e', '#1c1220', false));
    layer(110, x => { x.strokeStyle = '#1a1430'; x.lineCap = 'round'; for (let i = 0; i < 7; i++) { const bx = W * (.40 + .30 * rnd(i + 11)), by = hz - u * (.36 + .22 * rnd(i + 21)), s = u * (.012 + .016 * rnd(i + 41)); x.lineWidth = Math.max(S * .8, s * .16); x.beginPath(); x.moveTo(bx - s, by - s * .5); x.quadraticCurveTo(bx - s * .4, by - s * .55, bx, by); x.quadraticCurveTo(bx + s * .4, by - s * .65, bx + s, by - s * .35); x.stroke(); } });
    layer(220, x => { x.strokeStyle = '#080a18'; x.fillStyle = '#080a18'; x.lineCap = 'round'; for (let i = 0; i < 190; i++) { const r = rnd(i + 500), px = r < .62 ? r / .62 * W * .30 : W * (.86 + (r - .62) / .38 * .16), h = u * (.10 + .30 * rnd(i + 501)) * (r < .62 ? 1 - r * .9 : .75), l = (rnd(i + 502) - .35) * h * .45; x.lineWidth = Math.max(S * .7, u * .0028); x.beginPath(); x.moveTo(px, H); x.quadraticCurveTo(px, H - h * .6, px + l, H - h); x.stroke(); if (i % 3 === 0) { x.beginPath(); x.ellipse(px + l, H - h, u * .004, u * .020, l / h * .8, 0, 7); x.fill(); } } });
    const d = pack(N);
    for (let i = 0; i < N; i++) {
      const c = i < cols * rows ? i : (i * 7919) % (cols * rows), cxl = c % cols, r = (c / cols) | 0; let R = 0, Gc = 0, B = 0, z = -520, wat = 0;
      for (const l of L) { let a = 0, rr = 0, gg = 0, bb = 0; for (let yy = 0; yy < S; yy++) for (let xx = 0; xx < S; xx++) { const q = ((r * S + yy) * W + cxl * S + xx) * 4, al = l.d[q + 3] / 255; a += al; rr += l.d[q] * al; gg += l.d[q + 1] * al; bb += l.d[q + 2] * al; } const k = S * S, A = a / k; if (A > .01) { R = R * (1 - A) + rr / k; Gc = Gc * (1 - A) + gg / k; B = B * (1 - A) + bb / k; if (A > .45) { z = l.z; wat = l.water ? clamp((r / rows - .66) / .34, .04, 1) * 255 : 0; } } }
      const px = (cxl + .5) * cell - VW / 2, py = VH / 2 - (r + .5) * cell, f = (CAM - z) / CAM, k = i * 4;
      d.pos[k] = px * f; d.pos[k + 1] = py * f; d.pos[k + 2] = z; d.pos[k + 3] = cell * 1.12 * f; d.nrm[k + 3] = wat; d.col[k] = R; d.col[k + 1] = Gc; d.col[k + 2] = B; d.col[k + 3] = 1;
    }
    // shuffle so a reduced particle count still covers the whole picture
    for (let i = N - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; for (let q = 0; q < 4; q++) for (const A of [d.pos, d.nrm, d.col]) { const a = i * 4 + q, b = j * 4 + q, t = A[a]; A[a] = A[b]; A[b] = t; } }
    E.upload('scene', d);
  };

  /* ================= lettering in particles ================= */
  const inks = [], cv = document.createElement('canvas'), cx2 = cv.getContext('2d', { willReadFrequently: true });
  const buildInk = el => {
    // Letters are rasterised at device resolution. Solid areas become larger particles, outlines
    // become single-pixel particles whose opacity is their coverage, so edges stay sharp.
    const R = E.dpr, box = el.getBoundingClientRect(), xy = [], col = [], key = [], words = [], fs0 = parseFloat(getComputedStyle(el).fontSize), B = Math.max(1, Math.round(clamp(fs0 / 48, 1, 3) * R)), step = B / R;
    const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n;
    while ((n = tw.nextNode())) { const st = getComputedStyle(n.parentElement), re = /\S+/g; let m; while ((m = re.exec(n.data))) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const q = r.getClientRects()[0]; if (q) words.push([m[0], q, st]); } }
    words.forEach(([w, q, st], wi) => {
      const pad = 6, X = (q.left - box.left - pad) * R, Y = (q.top - box.top - pad) * R, X0 = Math.floor(X), Y0 = Math.floor(Y);
      const cw = Math.ceil((q.width + pad * 2) * R) + 1, ch = Math.ceil((q.height + pad * 2) * R) + 1; cv.width = cw; cv.height = ch;
      cx2.setTransform(R, 0, 0, R, X - X0, Y - Y0); cx2.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`; if ('letterSpacing' in cx2) cx2.letterSpacing = st.letterSpacing === 'normal' ? '0px' : st.letterSpacing;
      const m = cx2.measureText(w), a = m.fontBoundingBoxAscent, d = m.fontBoundingBoxDescent; cx2.fillStyle = '#000'; cx2.fillText(w, pad, pad + (q.height - a - d) / 2 + a);
      const c = (st.color.match(/[\d.]+/g) || [0, 0, 0]).map(Number), im = cx2.getImageData(0, 0, cw, ch).data, A = (i, j) => i >= cw || j >= ch ? 0 : im[(j * cw + i) * 4 + 3];
      const put = (x, y, sz, al) => { xy.push((X0 + x) / R, (Y0 + y) / R); col.push(c[0], c[1], c[2], al); key.push((wi + x / cw) / words.length, Math.random(), sz / R); };
      for (let y = 0; y < ch; y += B) for (let x = 0; x < cw; x += B) {
        let lo = 255, hi = 0; for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) { const v = A(x + i, y + j); if (v < lo) lo = v; if (v > hi) hi = v; }
        if (hi < 12) continue;
        if (B > 1 && lo > 246) put(x + B / 2, y + B / 2, B * 1.34, 255);
        else for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) { const v = A(x + i, y + j); if (v >= 12) put(x + i + .5, y + j + .5, 1, v); }
      }
    });
    return { g: E.makeInk(new Float32Array(xy), new Uint8Array(col), new Float32Array(key), xy.length / 2), step };
  };
  // the headline nearest the viewport is set at once, the others one per idle moment
  let inkRun = 0;
  const setInk = el => {
    const st = el.closest('.stop'), keep = st && st.style.transform; let k = inks.find(q => q.el === el);
    if (!k) { k = { el, stop: STOPS.find(s => s.el === st), in: 0, out: 0, alpha: 1, tilt: 0, thick: 0, layers: 1, side: [0, 0, 0], M: null, ox: 0, oy: 0 }; inks.push(k); }
    if (st) st.style.transform = 'none'; // measure the slab lying flat on the screen
    if (k.g) k.g.free(); Object.assign(k, buildInk(el));
    if (st) { const a = el.getBoundingClientRect(), b = st.getBoundingClientRect(); k.ox = a.left - b.left; k.oy = a.top - b.top; st.style.transform = keep; }
    k.side = el.dataset.ink === 'hero' ? [.91, .224, .114] : parseInt(getComputedStyle(el).color.match(/\d+/)[0]) > 128 ? [.62, .61, .59] : [.40, .39, .39];
  };
  const setInks = () => {
    const run = ++inkRun, far = el => Math.abs(STOPS.findIndex(s => s.el.contains(el)) - at);
    const list = $$('[data-ink]').map(el => [far(el), el]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
    list.splice(0, 1).forEach(setInk);
    const next = () => { if (run !== inkRun || !list.length) return; setInk(list.shift()); setTimeout(next, 30); }; setTimeout(next, 60);
  };

  /* ================= measuring ================= */
  const Z = {}; let VW = innerWidth, VH = innerHeight, U = 1, RW = 600, GAP = 2100, TRAVEL = 1.45;
  function measure() {
    VW = root.clientWidth; VH = innerHeight; U = clamp(VH / 900, .62, 1.6); const M = mobile(); RW = M ? VW * .56 : Math.min(VW * .44, VH * .98); GAP = 2150 * U; TRAVEL = REDUCED ? .5 : 1.45;
    let y = 0;
    STOPS.forEach((s, i) => {
      s.i = i; s.D = i * GAP; if (i) y += TRAVEL * VH; s.a = y; y += s.hold * VH; s.b = y; Z[s.id] = { top: s.a, h: s.hold * VH + VH };
      const use = RW * 1.9, st = M && s.side !== 'poster' && s.side !== 'screen' ? 'stack' : s.side; s.lay = st;
      if (st === 'poster') { s.w = VW; s.cx = 0; } else if (st === 'stack') { s.w = VW - 20; s.cx = 0; } else if (st === 'wide') { s.w = Math.min(use, 1240); s.cx = 0; }
      else if (st !== 'screen') { s.w = Math.round(use * (s.id === 'services' || s.id === 'questions' || s.id === 'steps' ? .54 : .50)); s.cx = (st === 'L' ? -1 : 1) * (use - s.w) / 2; s.fw = use * .46; s.fx = (st === 'L' ? 1 : -1) * (use - s.fw) / 2; }
      if (s.w) { s.el.style.width = s.w + 'px'; s.h = s.el.offsetHeight; }
    });
    $('#track').style.height = Math.round(y + VH) + 'px';
    const R = E.road; R.u = U; R.wide = RW + 3600 * U; R.span = [-1150 * U, 7600 * U]; R.tick = STOPS.length * GAP / 37.2; R.n = STOPS.length;
    STOPS.forEach((s, i) => { R.sec.set(s.c, i * 3); const a = i ? s.D - 1560 * U : -99999; R.secB.set([a, i ? a + 600 * U : 260 * U, 300 * U, s.light], i * 4); });
  }
  if (window.ResizeObserver) { const ro = new ResizeObserver(es => es.forEach(e => { const s = STOPS.find(q => q.el === e.target); if (s && s.w) s.h = s.el.offsetHeight; })); STOPS.forEach(s => ro.observe(s.el)); }

  /* ================= the side profile of the road =================
     steep near the viewer, curling up towards the horizon. s = 0 is where slabs stand to be read. */
  const PN = E.PN, prof = new Float32Array(PN * 4); let Y0 = 0, tilt = 0;
  const lean = s => mix(.98, .10, ease(span(s, 850 * U, 5600 * U))) * tilt; // angle away from the screen plane
  function shape() {
    const [s0, len] = E.road.span, ds = len / (PN - 1), i0 = Math.round(-s0 / ds); Y0 = -VH * mix(.36, mobile() ? .435 : .375, tilt);
    const set = (i, y, z, a) => { prof[i * 4] = y; prof[i * 4 + 1] = z; prof[i * 4 + 2] = Math.sin(a); prof[i * 4 + 3] = Math.cos(a); };
    const off = s0 + i0 * ds; let a = lean(0), y = Y0 + off * Math.cos(a), z = -off * Math.sin(a); set(i0, y, z, a);
    for (let i = i0 + 1; i < PN; i++) { a = lean(s0 + (i - .5) * ds); y += Math.cos(a) * ds; z -= Math.sin(a) * ds; set(i, y, z, lean(s0 + i * ds)); }
    y = prof[i0 * 4]; z = prof[i0 * 4 + 1]; for (let i = i0 - 1; i >= 0; i--) { a = lean(s0 + (i + .5) * ds); y -= Math.cos(a) * ds; z += Math.sin(a) * ds; set(i, y, z, lean(s0 + i * ds)); }
    E.profile(prof);
  }
  const road = s => { const [s0, len] = E.road.span, f = clamp((s - s0) / len, 0, 1) * (PN - 1), i = Math.min(PN - 2, f | 0), t = f - i, g = k => mix(prof[i * 4 + k], prof[i * 4 + 4 + k], t); return { y: g(0), z: g(1), ny: g(2), nz: g(3), a: Math.atan2(g(2), g(3)) }; };
  const toScreen = (x, y, z) => { const k = 1500 / Math.max(80, 1500 - z); return [VW / 2 + x * k, VH / 2 - y * k, k]; };

  /* ================= paint and roadside ================= */
  function paint() { // names of the stretches and the day numbers, one atlas
    const c = document.createElement('canvas'); c.width = c.height = 2048; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 2048, 2048); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    STOPS.forEach((s, i) => { if (!s.word) return; x.font = '800 172px Schibsted'; if ('letterSpacing' in x) x.letterSpacing = '-0.04em'; const w = x.measureText(s.word).width; x.save(); x.beginPath(); x.rect(0, i * 150, 2048, 150); x.clip(); x.translate(1024, i * 150 + 127); x.scale(Math.min(2.6, 1980 / w), 1); x.fillText(s.word, 0, 0); x.restore(); });
    if ('letterSpacing' in x) x.letterSpacing = '0px'; x.font = '600 46px Schibsted'; for (let n = 0; n < 40; n++) x.fillText(String(n * 10), (n % 10 + .5) * 200, 1700 + Math.floor(n / 10) * 60 + 47);
    E.decal(c);
  }
  function plant() { // what stands beside the road, as points: x, distance, height, flutter
    const P = [], C = [], L = STOPS.length * GAP, dens = mobile() ? .45 : 1; let sd = 7; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const put = (x, D, h, f, c, z) => { P.push(x, D, h, f); C.push(c[0], c[1], c[2], Math.min(255, z * 24)); };
    const lantern = (x, D, s) => { // stone lantern: foot, post, shelf, fire box, roof, jewel
      const ring = (r0, r1, h0, h1, n, col) => { for (let i = 0; i < n * dens; i++) { const t = R(), a = R() * 6.283, r = mix(r0, r1, t), sh = .55 + .45 * Math.cos(a - .8), c = col || [150 * sh, 150 * sh, 146 * sh]; put(x + Math.cos(a) * r * s, D + Math.sin(a) * r * s, mix(h0, h1, t) * s, 0, c, 2.1); } };
      ring(42, 34, 0, 14, 90); ring(13, 12, 14, 96, 130); ring(20, 36, 96, 110, 90); ring(24, 24, 112, 146, 60); ring(17, 17, 114, 144, 110, [255, 176, 84]); ring(58, 14, 146, 176, 190); ring(9, 1, 176, 196, 36);
    };
    const bamboo = (x, D, h) => {
      const lx = (R() - .5) * 60, g = 60 + R() * 50, m = h / 3.2 * dens;
      for (let i = 0; i < m; i++) { const t = i / m, node = (t * h) % 62 < 4; put(x + lx * t * t + (R() - .5) * 8, D, t * h, 0, node ? [170, 190, 120] : [40, g + 40, 62], node ? 2.6 : 2); }
      for (let i = 0; i < 64 * dens; i++) { const t = .45 + R() * .55, a = R() * 6.28, r = R() * 54, k = R() * 8; put(x + lx * t * t + Math.cos(a) * r, D + Math.sin(a) * r, t * h - r * .5 - k, 0, [70 + R() * 50, g + 80, 74], 2.4); }
    };
    const carp = (x, D, dir) => { // carp streamers on a pole
      const H = 640; for (let i = 0; i < 150 * dens; i++) put(x, D, H * R(), 0, [150, 150, 150], 1.8);
      [[232, 57, 29], [62, 119, 181], [233, 174, 63]].forEach((c, k) => {
        const len = 230 - k * 40, h0 = H - 60 - k * 92;
        for (let i = 0; i < 620 * dens; i++) { const t = R(), a = R() * 6.283, r = 25 * (1 - .45 * t) * Math.sqrt(Math.sin(Math.min(1, t * 6 + .2) * 1.57)), tail = t > .86 ? 1 + (t - .86) * 7 : 1, scale = Math.sin(t * 46) * Math.sin(a * 4) > .3, eye = t < .1 && Math.abs(Math.sin(a)) > .8, q = scale ? .45 : 1; put(x + dir * (8 + t * len), D + Math.cos(a) * r * .5, h0 + Math.sin(a) * r * tail, .35 + t, eye ? [245, 245, 240] : [c[0] * q, c[1] * q, c[2] * q], 2.5); }
      });
    };
    const hill = (x, D, r, h) => { for (let k = 0; k < 13; k++) { const q = k / 13, rr = r * Math.pow(1 - q, 1.5) + 14, n = Math.round(rr * .42 * dens); for (let i = 0; i < n; i++) { const a = i / n * 6.283, w = 1 + .07 * Math.sin(a * 3 + D) + .04 * Math.sin(a * 7); put(x + Math.cos(a) * rr * w, D + Math.sin(a) * rr * w, h * q, 0, q > .7 ? [225, 225, 220] : [104, 106, 116], 1.9); } } };
    for (let D = -500 * U; D < L; D += 780 * U) for (const k of [-1, 1]) lantern(k * (RW + 268), D, U * 1.05);
    for (let i = 0; i < L / (330 * U); i++) for (const k of [-1, 1]) { const D = (i + R()) * 330 * U, x = k * (RW + 430 + R() * 640); for (let j = 0; j < 4; j++) bamboo(x + (R() - .5) * 150, D + (R() - .5) * 150, 330 + R() * 330); }
    for (let i = 0; i < STOPS.length; i++) { const k = i % 2 ? 1 : -1; carp(k * (RW + 330), i * GAP - 640 * U, k); hill(-k * (RW + 1500), i * GAP - 200 * U, 620, 520 * U); hill(k * (RW + 2300), i * GAP - 1100 * U, 760, 700 * U); }
    for (let i = 0; i < L * .10 * dens; i++) put((R() < .5 ? -1 : 1) * (RW + 40 + R() * 1400), R() * L, 40 + R() * 700, -1, R() < .3 ? [232, 90, 50] : [236, 226, 206], 1 + R() * 1.6);
    E.sides(new Float32Array(P), new Uint8Array(C));
  }

  /* ================= input ================= */
  const mouse = { x: -9999, y: -9999, px: 0, py: 0, vx: 0, vy: 0, down: 0, tx: 0, ty: 0, speed: 0, live: false };
  addEventListener('pointermove', e => { if (!mouse.live) { mouse.px = e.clientX; mouse.py = e.clientY; } mouse.live = true; mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
  addEventListener('pointerdown', e => { mouse.x = mouse.px = e.clientX; mouse.y = mouse.py = e.clientY; mouse.live = true; if (e.target.closest('a,button,summary,.near:not(.poster)')) return; mouse.down = 1; E.shock = [e.clientX - VW / 2, VH / 2 - e.clientY, 0, 1]; sound.hit(.5); }, { passive: true });
  const up = () => { mouse.down = 0; }; addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('blur', up);
  document.addEventListener('pointerleave', () => { mouse.live = false; });
  document.addEventListener('pointerover', e => $('#cursor').classList.toggle('on', !!e.target.closest('a,button,summary')));
  let hover = -1, active = -1; const rows = $$('#rows li'), steps = $$('#stepRows li');
  rows.forEach((li, i) => { const b = $('button', li); li.onpointerenter = e => { if (e.pointerType === 'mouse') hover = i; }; b.onfocus = () => { if (b.matches(':focus-visible')) hover = i; }; b.onclick = () => { hover = i; }; }); $('#rows').onpointerleave = () => { hover = -1; };

  /* ================= sound, synthesised, off until asked for ================= */
  const sound = (() => {
    let ac, master, wind, on = false; const scale = [146.83, 174.61, 196, 220, 261.63, 293.66, 349.23, 392];
    const start = () => { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination); const b = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * .985 + (Math.random() * 2 - 1) * .06; d[i] = l; } const s = ac.createBufferSource(); s.buffer = b; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = .6; wind = ac.createGain(); wind.gain.value = .12; s.connect(f).connect(wind).connect(master); s.start(); };
    const pluck = (f, v) => { if (!on) return; const t = ac.currentTime; [1, 2.01, 3.02].forEach((m, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f * m; o.type = i ? 'sine' : 'triangle'; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v / (1 + i * 2.4), t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + 1.9 / (1 + i * .8)); o.connect(g).connect(master); o.start(t); o.stop(t + 2); }); };
    return { toggle() { if (!ac) start(); ac.resume(); on = !on; master.gain.linearRampToValueAtTime(on ? .5 : 0, ac.currentTime + .4); return on; }, hit(v) { pluck(scale[0] / 2, v * .6); }, form(i) { pluck(scale[i % 8], .26); setTimeout(() => pluck(scale[(i + 2) % 8] * 2, .10), 130); }, wind(v) { if (on) wind.gain.setTargetAtTime(.10 + v * .9, ac.currentTime, .2); } };
  })();
  $('#sound').onclick = e => { const on = sound.toggle(); e.currentTarget.setAttribute('aria-pressed', on); if (on) sound.form(2); };

  /* ================= the frame loop ================= */
  let introT = -1, last = 0, y = scrollY, vel = 0, forms = 0, lastForm = null, hud = '', S = 0, noteK = '';
  const cur = $('#cursor'), fcta = $('#finalCta'), call = $('#call'), dock = $('#dock'), linesEl = $('#lines'), paths = $$('path', linesEl), dot = $('circle', linesEl), where = [$('#where b'), $('#where span')];
  const smooth = { p: 0, bowl: 0, curve: 0, enso: 0, dar: 0, fuji: 0, fin: 0, word: 0, mx: 0, my: 0, call: 0, line: 0 };
  const begin = () => { if (introT < 0) { introT = E.time; $('#load').classList.add('off'); } };
  const stopD = id => STOPS.find(s => s.id === id).D;

  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  // a page box whose top-left corner sits at (x, y) in a parent whose y points up
  const flip = (x, yy, z) => new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, x, yy, z, 1]);
  const snap = m => { const u = E.dpr; m[12] = Math.round((m[12] + VW / 2) * u) / u - VW / 2; m[13] = VH / 2 - Math.round((VH / 2 - m[13]) * u) / u; return m; }; // sit exactly on the pixel grid
  const place = (name, cx, base, cz, w, h, P, k, up) => { // fit a form into a box and stand it on the road
    const c = mobile() && POSE[name].m ? { ...POSE[name], ...POSE[name].m } : POSE[name], s = Math.min(w / 2 / c.ext[0], h / 2 / c.ext[1]) * (k || 1), q = c.rot(REDUCED ? 1.2 : E.time, P), cy = base + c.ext[1] * s * (c.foot || .94) * up;
    return { name, M: E.compose(cx, cy + (c.oy || 0) * s, cz, s, q[0] + smooth.my * c.tilt * .6, q[1] + smooth.mx * c.tilt, q[2]), P, size: s * .0074 * c.size * Math.sqrt(131072 / N), box: [cx, cy, cz, c.ext[0] * s, c.ext[1] * s, c.cap || [.42, .78]] };
  };

  function frame(ms) {
    requestAnimationFrame(frame);
    const now = ms / 1000, raw = now - last; last = now; if (raw <= 0) return; const dt = Math.min(raw, .06);
    if (lenis) lenis.raf(ms);
    const ny = scrollY; vel = mix(vel, (ny - y) / Math.max(dt, .008), .2); y = ny;
    const f = (k, v, r) => (smooth[k] += (v - smooth[k]) * (REDUCED ? 1 : 1 - Math.exp(-dt * (r || 9))));
    const it = introT < 0 ? 0 : E.time - introT, M = mobile();

    /* --- where on the road are we? The road all but stops while a slab is being read --- */
    let i = 0; while (i < STOPS.length - 1 && y >= STOPS[i + 1].a) i++;
    const A = STOPS[i], B = STOPS[i + 1], p = clamp((y - A.a) / (A.b - A.a), 0, 1), t = B ? clamp((y - A.b) / (B.a - A.b), 0, 1) : 0, wob = 16 * U, w0 = i ? wob : 0;
    if (REDUCED) S = (B && t > .5 ? B : A).D; else S = A.D + mix(-w0, wob, p) + (B ? (B.D - A.D - 2 * wob) * mix(t, ease(t), .72) : 0);
    at = t > .5 ? i + 1 : i; const C = STOPS[at];

    /* --- posture: flat poster → runway → flat sheet → runway --- */
    const inFin = A.id === 'start', pre = B && B.id === 'start' ? t : 0, out = inFin ? t : 0, h = i ? (f('p', 1, 14), 1) : f('p', p, 14), fin = f('fin', inFin ? p : i > 10 ? 1 : 0, 12), pF = span(fin, .50, .66);
    if (REDUCED) tilt = C.id === 'start' ? 0 : at === 0 ? (p > .3 ? 1 : 0) : 1;
    else tilt = i === 0 ? ease(span(h, .04, .36)) : pre ? 1 - ease(span(pre, .52, 1)) : inFin ? (out > 0 ? 1 : 0) : 1;
    const R = E.road; R.S = S; R.tilt = tilt; R.rw = mix(VW * .5 + 90, RW, tilt);
    R.fade = REDUCED ? (C.id === 'start' && p > .5 ? 0 : 1) : inFin ? (out > 0 ? ease(span(out, .08, .5)) : 1 - pF) : 1;
    shape();

    /* --- slabs --- */
    f('mx', mouse.tx, 3.5); f('my', mouse.ty, 3.5);
    E.slabs.length = 0; R.footA.fill(0); let nf = 0;
    for (const s of STOPS) {
      if (s.lay === 'screen') continue; const d = S - s.D, el = s.el; s.d = d; s.live = d > -1080 * U && d < 4200 * U && R.fade > .02 && introT >= 0;
      if (!s.live) { if (s.on !== 0) { s.on = 0; s.near = false; el.style.opacity = 0; el.classList.remove('near'); } continue; }
      const flat = s.lay === 'poster', q = road(flat ? d - .14 * VH : d), T = flat ? 0 : 26 * U;
      // r: 0 lying on the road, 1 standing up to be read
      const r = s.r = flat ? 0 : REDUCED ? 1 : d < 0 ? ease(span(d, -620 * U, -40 * U)) : 1 - ease(span(d, 40 * U, 900 * U));
      const room = VH * (.5 + (M ? .435 : .375)) - (M ? 62 : 74), fit = flat ? mix(1, Math.min(1, RW * 1.86 / VW), tilt) : clamp(room / s.h, M ? .8 : .72, 1), over = flat ? 0 : Math.max(0, s.h * fit - room);
      const a = flat ? q.a : mix(q.a, .13 - smooth.my * .03, r), yaw = r * ((s.lay === 'L' ? .055 : s.lay === 'R' ? -.055 : 0) + smooth.mx * .035);
      const pan = over * r * (1 - (s === A ? span(p, .2, .8) : d < 0 ? 0 : 1)), lift = mix(T, T * .4, r); s.fit = fit;
      s.M = E.compose(s.cx, q.y + q.ny * lift - pan, q.z + q.nz * lift, fit, -a, yaw, 0);
      const m = mul(s.M, flip(-s.w / 2, s.h, .5)); // now in page coordinates, y down inside the box
      el.style.transform = `matrix3d(${m[0].toFixed(5)},${(-m[1]).toFixed(5)},${m[2].toFixed(5)},0,${m[4].toFixed(5)},${(-m[5]).toFixed(5)},${m[6].toFixed(5)},0,${m[8].toFixed(5)},${(-m[9]).toFixed(5)},${m[10].toFixed(5)},0,${m[12].toFixed(2)},${(-m[13]).toFixed(2)},${m[14].toFixed(2)},1)`;
      const o = +((1 - span(d, 1150 * U, 1900 * U)) * (s.i ? 1 : span(it, .5, 1.3))).toFixed(3); if (s.on !== o) { s.on = o; el.style.opacity = o; }
      const near = Math.abs(d) < 420 * U; if (s.near !== near) { s.near = near; el.classList.toggle('near', near); }
      if (!flat) {
        const dk = s.inky; E.slabs.push({ M: s.M, r: [-s.w / 2, 0, s.w, s.h], t: T * 1.5, top: dk ? [.078, .078, .080] : [.988, .988, .984], side: dk ? [.20, .20, .21] : [.80, .79, .77], line: dk ? [.62, .62, .60] : [.42, .41, .41] });
        if (nf < 3) { const fh = mix(s.h * .5, s.h * .20, r); R.foot.set([s.cx + 18 * U, s.D - fh * mix(1, .8, r), s.w / 2, fh], nf * 4); R.footA[nf++] = 1; }
      }
    }

    /* --- progress inside the slabs --- */
    const inn = (id, a, b) => A.id === id ? span(p, a, b) : S > stopD(id) ? 1 : 0;
    const cq = inn('curve', .06, .86), cP = f('curve', cq, 10), day = Math.round(cq * 365);
    if (C.id === 'curve' && C.day !== day) { C.day = day; $('[data-times]').textContent = Math.pow(1.01, day).toFixed(2) + '×'; $('[data-day]').textContent = `Day ${day} of 365`; $('.bar').style.setProperty('--p', (day / 3.65).toFixed(1) + '%'); }
    const si = hover >= 0 ? hover : Math.min(4, Math.floor(inn('services', 0, 1) * 5)); if (si !== active) { active = si; rows.forEach((q, k) => q.classList.toggle('on', k === si)); smooth.enso = 0; }
    const stp = inn('steps', 0, 1), sk = Math.min(2, Math.floor(stp * 3)); if (!steps[sk].classList.contains('on')) steps.forEach((q, k) => q.classList.toggle('on', k === sk));

    /* --- which form, and where does it stand? --- */
    let T = null, sweep = [.7, .35], stag = .55, turb = 1500, pad = null;
    if (C.id === 'start' || (inFin && out < .30)) {
      if (fin < .50 && !out) { const zoom = mix(M ? 1.5 : 2.35, 1, ease(span(fin, .10, .40))); T = { name: 'wall', M: E.compose(smooth.mx * -10, smooth.my * 10 - (pre ? 1 - ease(span(pre, .5, 1)) : 0) * VH * .5, 0, zoom, 0, 0, 0), P: span(fin, 0, .34) * 1.15, size: zoom }; }
      else { T = { name: 'scene', M: E.compose(0, 0, 0, 1, smooth.my * .035, smooth.mx * .05, 0), P: 1, size: 1 }; sweep = [0, 0]; stag = .9; turb = 700; }
      if (!E.ready[T.name]) T = null;
    } else if (introT >= 0) {
      const n = C.id === 'services' ? $('button', rows[active]).dataset.shape : C.form, d = S - C.D; let P = 1;
      if (n === 'curve') P = cP; else if (n === 'enso') P = f('enso', 1.05, 1.5); else if (n === 'fuji') P = f('fuji', inn('fuji', 0, .5), 6); else if (n === 'wordmark') P = f('word', 1.02, 1.1);
      else if (n === 'daruma') P = f('dar', span(stp, .12, .28) * .5 + span(stp, .74, .92) * .5, 6);
      else if (n === 'bowl') P = f('bowl', C.i ? 0 : ease(span(h, .42, .60)) * (1 - ease(span(h, .70, .92))), 8);
      if (E.ready[n]) {
        if (C.lay === 'poster') { // from the wall of the poster down onto the road
          const w = M ? VW * .84 : VW * .40, hh = M ? VH * .36 : VH * .60, px = M ? 0 : VW * .235, sp = d + VH * mix(M ? .36 : .42, .12, tilt), q = road(sp);
          pad = [px, S - sp, Math.min(w, hh) * .52]; T = place(n, px, q.y, q.z + 70 + hh * .10 * tilt, w, hh, P, 1, tilt);
        } else {
          const stack = C.lay !== 'L' && C.lay !== 'R', top = C.h * (C.fit || 1); let sp = 150 * U, w = C.fw, hh = Math.min(VH * .60, w * 1.15), px = C.fx;
          if (stack) { sp = Math.min(top / .62 + 40, 1500 * U); const q0 = road(sp), k = 1500 / (1500 - q0.z); px = 0; w = Math.min(VW * .90, RW * 1.7) / k; hh = clamp((VH / 2 - 64) / k - Math.max(q0.y, (Y0 + top) / k), 90, VH * .7); }
          const q = road(d + sp); pad = [px, S - (d + sp), Math.min(w, hh * 1.3) * .5];
          if (!stack && (n === 'wave' || n === 'fuji')) px += Math.sign(px) * w * .07; T = place(n, px, q.y, q.z + (stack ? 0 : 30), w, hh, P, n === 'curve' ? 1.18 : n === 'temari' || n === 'crane' ? .9 : 1, 1);
        }
      }
    }
    if (C.id !== 'footer') smooth.word = 0;
    R.pad.fill(0); if (pad) R.pad.set([pad[0], pad[1], pad[2], span(E.since, .2, 1.1)], 0);
    const pr = road(pad ? S - pad[1] : 0), lightRoad = !C.light && !(T && T.name === 'scene');
    E.shade = { o: [0, pr.y, pr.z], n: [0, pr.ny, pr.nz], c: C.c.map(v => v * (C.light ? .42 : .60) * R.fade), a: pad && R.fade > .5 ? span(E.since, .15, .9) * span(tilt, .05, .6) : 0 };
    E.sweep = sweep; E.stag = REDUCED ? 0 : stag; E.turb = REDUCED ? 0 : turb; E.k = REDUCED ? 400 : 40;
    E.target(T); const name = T ? T.name : null; if (name !== lastForm) { if (name) { forms++; $('#visits').textContent = forms; sound.form(LAYERS.indexOf(name)); } lastForm = name; if (REDUCED) E.snap = 1; }
    E.ink = lightRoad ? INKD : INKL; E.light = lightRoad ? 1 : 0; E.ambient = 0;
    E.dim = mix(E.dim, name === 'scene' ? mix(1, .36, ease(span(fin, .78, .90))) : 1, .2);

    /* --- pointer --- */
    if (mouse.live) { const vx = (mouse.x - mouse.px) / dt, vy = (mouse.y - mouse.py) / dt; mouse.vx = mix(mouse.vx, clamp(vx, -3000, 3000), .3); mouse.vy = mix(mouse.vy, clamp(vy, -3000, 3000), .3); mouse.px = mouse.x; mouse.py = mouse.y; mouse.tx = mouse.x / VW * 2 - 1; mouse.ty = mouse.y / VH * 2 - 1; } else { mouse.vx *= .9; mouse.vy *= .9; }
    mouse.speed = mix(mouse.speed, clamp(Math.hypot(mouse.vx, mouse.vy) / 900, 0, 1), .10);
    E.ptr = mouse.live ? [mouse.x - VW / 2, VH / 2 - mouse.y, mouse.vx, -mouse.vy] : [9999, 9999, 0, 0]; const wallish = name === 'wall' || name === 'scene';
    E.ptrF = REDUCED ? 0 : mouse.down ? 26000 : (wallish ? 1500 : 1900) + mouse.speed * 6500; E.ptrR = mouse.down ? 150 : 58 + mouse.speed * 34; E.ptrS = REDUCED ? 0 : Math.max(mouse.speed * .8, mouse.down * .9);
    cur.style.transform = `translate(${mouse.x}px,${mouse.y}px)`; cur.classList.toggle('down', !!mouse.down);
    sound.wind(clamp(Math.abs(vel) / 5000, 0, .6));

    /* --- frame: index, leader lines, label, dock --- */
    const showFinal = inFin && fin > .80 && out < .1; if (fcta.classList.contains('on') !== showFinal) fcta.classList.toggle('on', showFinal);
    if (hud !== at) { hud = at; STOPS.forEach(s => { if (s.link) s === C ? s.link.setAttribute('aria-current', 'true') : s.link.removeAttribute('aria-current'); }); where[0].textContent = C.name; where[1].textContent = `${at + 1} of ${STOPS.length}`; }
    const night = i === 0 ? tilt > .55 : inFin ? pF > .5 : pre ? tilt > .5 : true; root.style.setProperty('--nav', night || !sheet.hidden ? '#fff' : '#1c1b1d'); root.style.setProperty('--bar', night && (!inFin || out > .05) ? '#0b0b0c' : 'transparent');
    index.classList.toggle('off', tilt < .6 || R.fade < .5); dock.classList.toggle('off', introT < 0 || (inFin && fin > .02 && out < .1));
    const settled = Math.abs(S - C.D) < 260 * U && tilt > .9 && R.fade > .9, desk = VW > 1180, blend = C.light ? 'normal' : 'difference'; if (linesEl.style.mixBlendMode !== blend) linesEl.style.mixBlendMode = blend;
    const cA = f('call', settled && T && T.box && !M && C.lay !== 'wide' && E.since > .7 ? 1 : 0, 8), lA = f('line', settled && desk && C.link && C.r > .9 ? 1 : 0, 8);
    if (T && T.box && cA > .01) { // the label and its line up to the form
      const b = T.box; if (noteK !== name) { noteK = name; $('b', call).textContent = CALLS[name][0]; $('span', call).textContent = CALLS[name][1]; call.w = call.offsetWidth; }
      const side = C.lay === 'R' ? -1 : 1, tp = toScreen(b[0] + side * b[3] * b[5][0], b[1] + b[4] * b[5][1], b[2]), lx = clamp(tp[0] + side * 40 - (side < 0 ? call.w : 0), desk ? 150 : 14, VW - call.w - 14), ly = Math.max(70, tp[1] - 74), jx = side < 0 ? lx + call.w - 12 : lx + 12;
      call.style.transform = `translate(${lx.toFixed(1)}px,${ly.toFixed(1)}px)`; paths[3].setAttribute('d', `M${jx.toFixed(1)} ${(ly + 28).toFixed(1)}L${tp[0].toFixed(1)} ${tp[1].toFixed(1)}`); dot.setAttribute('cx', tp[0].toFixed(1)); dot.setAttribute('cy', tp[1].toFixed(1));     }
    dot.style.opacity = call.style.opacity = paths[3].style.opacity = cA.toFixed(3);
    if (lA > .01 && C.M && C.link) { // from the index to the top edge of the slab
      const r0 = C.link.getBoundingClientRect(), x0 = r0.right + 8, y0 = r0.top + r0.height / 2, m = C.M;
      const topY = toScreen(m[4] * C.h + m[12], m[5] * C.h + m[13], m[6] * C.h + m[14])[1], over = y0 < topY - 24; // from above, or in from the side
      [.10, .42, .86].forEach((u, k) => { const lx = over ? C.w * (u - .5) : -C.w / 2, ly = over ? C.h : C.h * (1 - u), q = toScreen(m[0] * lx + m[4] * ly + m[12], m[1] * lx + m[5] * ly + m[13], m[2] * lx + m[6] * ly + m[14]), gx = Math.max(24, (q[0] - x0) * .55); paths[k].setAttribute('d', `M${x0.toFixed(1)} ${y0.toFixed(1)}C${(x0 + gx).toFixed(1)} ${y0.toFixed(1)} ${(over ? q[0] : q[0] - gx).toFixed(1)} ${(over ? q[1] - Math.max(60, (q[1] - y0) * .7) : q[1]).toFixed(1)} ${q[0].toFixed(1)} ${q[1].toFixed(1)}`); });
    }
    for (let k = 0; k < 3; k++) paths[k].style.opacity = (lA * .7).toFixed(3);

    /* --- lettering --- */
    E.inks.length = 0;
    for (const k of inks) {
      if (!k.g) continue; const s = k.stop;
      if (!s) { k.in = REDUCED ? +showFinal : clamp(showFinal ? k.in + dt / 1.2 : k.in - dt * 1.6, 0, 1); if (k.in <= 0) continue; const r = k.el.getBoundingClientRect(); k.M = snap(flip(r.left - VW / 2, VH / 2 - r.top, 0)); E.inks.push(k); continue; }
      const d = s.d, hero = s.lay === 'poster', lying = hero ? tilt : 1 - s.r;
      if (!s.live || d < -900 * U || d > 2300 * U) { k.in = 0; if (k.set) { k.set = false; k.el.classList.remove('set'); } continue; }
      if (!hero) k.in += dt / 1.1; else if (it > .35) k.in += dt / 1.35; if (REDUCED) k.in = 1; k.in = Math.min(k.in, 1); k.out = REDUCED ? 0 : span(d, 1100 * U, 2100 * U);
      k.thick = hero ? 46 * U * tilt : mix(4, 20, lying) * U; k.alpha = mix(k.alpha, k.set ? 0 : 1, .12); if (k.alpha < .01) continue; k.layers = hero ? (tilt > .02 ? 9 : 1) : lying > .02 ? 5 : 3; if (E.count < N * .8) k.layers = Math.min(k.layers, 3);
      k.tilt = hero ? Math.min(1, tilt * 8) : 1; k.M = mul(s.M, flip(-s.w / 2 + k.ox, s.h - k.oy, k.thick)); E.inks.push(k);
      if (hero && !tilt) snap(k.M);
      const set = !hero && k.in >= 1 && s.r > .55; if (k.set !== set) { k.set = set; k.el.classList.toggle('set', set); }
    }

    E.frame(dt); quality(raw);
  }

  /* ================= stay smooth: fewer particles before fewer frames ================= */
  let qa = 0, qn = 0, cooldown = 0; const DPR = () => Math.min(devicePixelRatio || 1, mobile() ? 1.6 : 1.75); let dprK = 1;
  function quality(raw) {
    if (document.hidden || raw > .3 || introT < 0 || E.time - introT < 3 || params.has('fixed')) return; qa += raw; qn++;
    if (qn < 50) return; const avg = qa / qn; qa = qn = 0; if (cooldown-- > 0) return;
    if (avg > .0235) { if (DPR() * dprK > 1.05) { dprK = Math.max(.6, dprK * .8); size(); } else if (E.count > N * .34) E.count = Math.round(E.count * .78); cooldown = 1; }
  }
  const size = () => E.resize(root.clientWidth, innerHeight, Math.max(1, DPR() * dprK));

  /* ================= start ================= */
  let rz; const relayout = () => { size(); measure(); setInks(); plant(); }; let lw = innerWidth, lh = innerHeight;
  addEventListener('resize', () => { if (mobile() && innerWidth === lw && Math.abs(innerHeight - lh) < 130) return; clearTimeout(rz); rz = setTimeout(() => { lw = innerWidth; lh = innerHeight; relayout(); if (E.ready.wall) { buildWall(); buildScene(); } }, 160); });
  size(); measure();
  const FONTS = ['700 60px Schibsted', '800 60px Schibsted', '500 42px Schibsted', '700 60px Shippori'];
  Promise.all(FONTS.map(f => document.fonts.load(f, f.includes('Shippori') ? '改善福1' : 'KaiŹen a'))).catch(() => { }).then(() => {
    relayout(); atlas(); paint(); requestAnimationFrame(t => { last = t / 1000; frame(t + 16); });
    const masks = { word: mask('KaiŹen', '800 200px Schibsted', 560, true), kanji: mask('改善', '700 200px Shippori', 460), fuku: mask('福', '700 200px Shippori', 220) };
    buildForms(masks).then(() => { const idle = window.requestIdleCallback || (f => setTimeout(f, 60)); idle(() => { buildWall(); idle(() => { buildScene(); window.KZ.done = true; }); }); });
    if (location.hash.length > 1) setTimeout(() => jumpTo(location.hash), 400);
  });
  window.KZ = { E, Z, STOPS, goTo, get at() { return at; }, get smooth() { return smooth; } };
})();
