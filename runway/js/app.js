/* KaiŹen — director. One long runway, and the whole site lies on it: every heading, block and line of text is a piece
   of the road with a place of its own. Scrolling rolls the road away under you, in page order. */
(function () {
  'use strict';
  const workerURL = () => URL.createObjectURL(new Blob([`const K=(${window.KZShapes})();onmessage=e=>{const{name,n,masks}=e.data;const r=K.build(name.split(':')[0],n,masks);postMessage({name,r},[r.pos.buffer,r.nrm.buffer,r.col.buffer])};postMessage(0)`], { type: 'text/javascript' }));
  const main = hero => {
  const CONFIG = {
    email: 'hello@kaizen.example', // ← replace with your real address
    particles: { desktop: 196608, mobile: 49152 }
  };

  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const root = document.documentElement, params = new URLSearchParams(location.search);
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
  const span = (x, a, b) => clamp((x - a) / (b - a), 0, 1), ease = t => t * t * (3 - 2 * t), io = t => t < .5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mobile = () => innerWidth <= 860;
  const rgb = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(v => v / 255);
  const INKD = [.105, .10, .11], INKL = [.945, .935, .91];
  const LAYERS = ['koi', 'tsuru', 'ogi', 'kumo', 'asahi', 'fuji', 'tobi', 'matsu', 'torii', 'nagare', 'pagoda', 'musubi', 'ume', 'sanmai', 'wordmark', 'sun', 'wall'];

  /* The runway, stretch by stretch, in the order you travel it. road, light: its colour, white lettering?
     mat: [pattern, gloss, inlay, depth] of the carving along its edges · fly: how the camera swings low at its beginning
     form: what stands on it, on which side, beside which row */
  const STOPS = [
    { id: 'top', name: 'KaiŹen', road: 0xD2D0CB, light: 0, mat: [7, .60, 0, .8], form: ['koi', 'R', -1] },
    { id: 'method', name: 'Method', road: 0xC9301A, light: 1, mat: [1, .74, 1, 1], fly: 'low', form: ['tsuru', 'R', 0] },
    { id: 'curve', name: 'The sum', road: 0x2A2A30, light: 1, mat: [2, .85, 1, 1], fly: 'crane', form: ['ogi', 'L', 0] },
    { id: 'services', name: 'Services', road: 0x51307C, light: 1, mat: [6, .74, .9, 1], fly: 'side' },
    { id: 'arrive', name: 'Arrive', road: 0x0F5B48, light: 1, mat: [4, .76, 1, 1], fly: 'low', form: ['torii', 'R', 0] },
    { id: 'momentum', name: 'Momentum', road: 0xE3D6B9, light: 0, mat: [5, .52, 0, 1.25], fly: 'fast', form: ['nagare', 'L', 0] },
    { id: 'longview', name: 'Long view', road: 0x1B4690, light: 1, mat: [3, .82, .9, 1.1], fly: 'side', form: ['pagoda', 'R', 0] },
    { id: 'promise', name: 'Promise', road: 0xE2A233, light: 0, mat: [9, .60, 0, 1.1], fly: 'crane', form: ['musubi', 'L', 0] },
    { id: 'steps', name: 'Steps', road: 0xE9E6DF, light: 0, mat: [7, .55, 0, .8], fly: 'low', form: ['ume', 'R', 1] },
    { id: 'questions', name: 'Questions', road: 0xA9ACB1, light: 0, mat: [8, .55, 0, 1.1], fly: 'side', form: ['sanmai', 'L', 0] },
    { id: 'start', name: 'Start', road: 0xE6E3DC, light: 0, mat: [2, .55, 0, .8] },
    { id: 'footer', name: 'The end', road: 0x1D1D22, light: 1, mat: [8, .85, .5, 1] }
  ];
  /* A year of light. fog: horizon · top: overhead · sun: colour of the disc and its glow · key, amb: how it falls on things
     disc: where it hangs (degrees from straight ahead, height) and how big · stars · air: what is drifting past */
  const hx = (h, k) => rgb(h).map(v => v * (k || 1));
  const MOODS = [
    { fog: hx(0xA8402C), top: hx(0x0D0F2C), sun: hx(0xFF4A28, 1.05), key: [1.16, .98, .84], amb: [.86, .84, 1.06], rim: [.75, .22, .10], disc: [44, 15, .235], stars: .7, air: 'ember' },
    { fog: hx(0xD98F88), top: hx(0x2B2E63), sun: hx(0xFFC2A0), key: [1.16, 1.02, .93], amb: [.98, .92, 1.04], rim: [.45, .22, .22], disc: [18, 9, .09], stars: .15, air: 'petal' },
    { fog: hx(0xC8955A), top: hx(0x23496B), sun: hx(0xFFD48A, .85), key: [1.18, 1.05, .86], amb: [.94, .96, 1.04], rim: [.42, .30, .14], disc: [-24, 16, .07], stars: 0, air: 'dust' },
    { fog: hx(0x863C6E), top: hx(0x120C33), sun: hx(0xFFB3D0), key: [1.12, .98, 1.0], amb: [.92, .86, 1.12], rim: [.40, .16, .42], disc: [22, 13, .10], stars: .55, air: 'firefly' },
    { fog: hx(0x3A8879), top: hx(0x05201F), sun: hx(0xD9FFE4), key: [1.08, 1.08, .96], amb: [.86, .98, 1.0], rim: [.16, .40, .32], disc: [-16, 17, .13], stars: .35, air: 'leaf' },
    { fog: hx(0xD2AE7C), top: hx(0x2F6E9C), sun: hx(0xFFE3A0, .92), key: [1.20, 1.10, .94], amb: [1.0, 1.0, 1.04], rim: [.30, .26, .18], disc: [-26, 17, 0], stars: 0, air: 'speed' },
    { fog: hx(0x2C4A78), top: hx(0x040715), sun: hx(0x9FBCE8, .8), key: [.98, 1.04, 1.16], amb: [.80, .90, 1.16], rim: [.24, .34, .60], disc: [0, 24, 0], stars: 0, air: 'rain' },
    { fog: hx(0xE08430), top: hx(0x3A1B28), sun: hx(0xFFC860), key: [1.22, 1.02, .78], amb: [.98, .88, .92], rim: [.60, .30, .08], disc: [20, 8, .15], stars: 0, air: 'maple' },
    { fog: hx(0x9DB0C6), top: hx(0x45597A), sun: hx(0xFFFFFF, .9), key: [.97, .97, .98], amb: [.92, .95, 1.04], rim: [.26, .30, .38], disc: [-20, 14, .08], stars: 0, air: 'snow' },
    { fog: hx(0x3B4E7C), top: hx(0x060A1E), sun: hx(0xFFF3D0), key: [1.02, .95, .89], amb: [.84, .88, 1.10], rim: [.28, .30, .50], disc: [14, 19, .11], stars: .9, air: 'snow' },
    { fog: hx(0xC9CCD6), top: hx(0x9FA6B4), sun: hx(0xFFFFFF, .3), key: [.90, .88, .86], amb: [1, 1, 1], rim: [0, 0, 0], disc: [0, 30, 0], stars: 0, air: '' },
    { fog: hx(0xD9602E), top: hx(0x1C1438), sun: hx(0xFF3C1E, 1.05), key: [1.55, 1.34, 1.18], amb: [1.12, 1.02, 1.12], rim: [.80, .28, .10], disc: [0, 9, .25], stars: .25, air: 'petal' }
  ];
  // [fall, wind, sway, size], [glow, amount, beads per drop, speed along the road], two colours, how many beads
  const AIR = {
    ember: [[-26, 14, 60, 5], [1, .5, 1, -20], [1, .42, .16], [1, .70, .32], 900], petal: [[70, 60, 90, 11], [0, .8, 1, -50], [1, .72, .76], [1, .90, .90], 1500],
    dust: [[-8, 24, 70, 4], [.7, .5, 1, -20], [1, .84, .52], [1, .93, .75], 1100], firefly: [[-4, 0, 150, 8], [1, .45, 1, 0], [.80, 1, .42], [1, .86, .40], 700],
    leaf: [[90, 40, 110, 11], [0, .4, 1, -40], [.32, .66, .38], [.62, .80, .36], 800], speed: [[0, 0, 6, 5], [.3, .5, 14, -2600], [1, 1, .97], [1, .93, .78], 5600],
    rain: [[2100, -260, 0, 3.6], [.12, .8, 12, 0], [.66, .78, .98], [.82, .90, 1], 26000], maple: [[110, 80, 130, 15], [0, .8, 1, -70], [.92, .22, .08], [1, .58, .12], 1400],
    snow: [[80, 26, 70, 8], [0, .9, 1, -20], [.96, .97, 1], [.86, .91, 1], 2400]
  };
  const CALLS = { koi: ['Koi', 'two, and one red sun'], tsuru: ['Orizuru', 'one sheet, many small folds'], ogi: ['Sensu', 'opens one percent more each day'], kumo: ['Kumo', 'drawn in one stroke'], asahi: ['Asahi', 'on time, every day'], fuji: ['Fuji', 'layer behind layer'], tobi: ['Tsuru', 'never quite still'], matsu: ['Matsu', 'shaped every season'], torii: ['Torii', 'you have arrived'], nagare: ['Nagare', 'moving all the time'], pagoda: ['Gojū-no-tō', 'five storeys that sway'], musubi: ['Musubi', 'one cord, made to hold'], ume: ['Ume', 'one blossom at a time'], sanmai: ['Sanmai', 'come in, ask'], wordmark: ['KaiŹen', 'the same beads'] };
  STOPS.forEach(s => { s.el = $('#' + s.id); s.c = rgb(s.road); });
  let at = 0; // the stop we are at, or heading for

  $$('[data-mail]').forEach(a => { a.href = 'mailto:' + CONFIG.email; if (a.hasAttribute('data-mail-text')) a.textContent = CONFIG.email; });

  /* ================= engine ================= */
  const N = +params.get('n') || (mobile() || (navigator.hardwareConcurrency || 8) <= 4 ? CONFIG.particles.mobile : CONFIG.particles.desktop);
  // the koi open the page, so it is built in the background while the graphics start up
  const early = hero && new Promise(ok => { hero.onmessage = e => { ok(e.data.r); hero.terminate(); }; hero.onerror = () => { ok(null); hero.terminate(); }; hero.postMessage({ name: 'koi', n: N, masks: {} }); });
  let E = null;
  try { E = params.has('nogl') ? null : window.KZEngine($('#field'), { count: N, layers: LAYERS, width: innerWidth, height: innerHeight, small: mobile() }); } catch (e) { console.error(e); }
  root.classList.add(E ? 'gl' : 'nogl');
  $$('[data-count]').forEach(e => e.textContent = N.toLocaleString('en'));

  /* tabs, accordion, menu, clock */
  const tabs = $$('[role=tab]'), pick = t => tabs.forEach(x => { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; $('#' + x.getAttribute('aria-controls')).hidden = !on; });
  tabs.forEach((t, i) => { t.onclick = () => pick(t); t.onkeydown = e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; pick(n); n.focus(); } }; });
  $$('details').forEach(d => d.addEventListener('toggle', () => { if (d.open) $$('details', d.parentNode).forEach(o => { if (o !== d) o.open = false; }); }));
  const sheet = $('#sheet'), burger = $('#burger'), menu = on => { sheet.hidden = !on; burger.setAttribute('aria-expanded', on); burger.textContent = on ? 'Close' : 'Menu'; root.classList.toggle('menu', on); };
  burger.onclick = () => menu(sheet.hidden); addEventListener('keydown', e => { if (e.key === 'Escape') menu(false); });
  const tick = () => { const d = new Date(); $('#clock').innerHTML = d.toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + '<br>' + d.toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' }); }; tick(); setInterval(tick, 1000);

  if (!E) { // plain page: ordinary anchors, everything visible
    $$('a[href="#principles"]').forEach(a => a.setAttribute('href', '#arrive')); $$('#sheet a').forEach(a => a.addEventListener('click', () => menu(false))); return;
  }

  /* smooth scroll, and travel to a stop */
  let lenis = null;
  if (!REDUCED && window.Lenis && !params.has('raw')) lenis = new window.Lenis({ autoRaf: false, lerp: .095, wheelMultiplier: .95 });
  const rideTo = y => { play(false); lenis ? lenis.scrollTo(y, { duration: clamp(Math.abs(y - scrollY) / 3400, 1.2, 4.2), easing: io }) : scrollTo(0, y); };
  const goTo = i => { menu(false); rideTo(STOPS[clamp(i, 0, STOPS.length - 1)].go); };
  // the runway can also roll by itself, at the pace of somebody reading; touching anything hands it back
  let playing = false, playY = 0; const playB = $$('[data-play]'), endY = () => document.documentElement.scrollHeight - innerHeight;
  const play = on => { playing = on && !REDUCED; playY = scrollY; playB.forEach(b => { b.setAttribute('aria-pressed', playing); $('span', b).textContent = playing ? 'Pause' : b.dataset.play; }); };
  if (REDUCED) $('.hint').lastChild.textContent = 'Scroll to begin'; playB.forEach(b => { if (REDUCED) b.hidden = true; b.onclick = () => { if (!playing && scrollY > endY() - 40) lenis ? lenis.scrollTo(0, { immediate: true }) : scrollTo(0, 0); const on = !playing; setTimeout(() => play(on), 60); }; });
  for (const ev of ['wheel', 'touchmove']) addEventListener(ev, () => { if (playing) play(false); }, { passive: true });
  addEventListener('keydown', e => { if (playing && /^(Arrow|Page|Home|End|Tab|Escape)|^ $/.test(e.key) && !(e.key === ' ' && e.target.closest('[data-play]'))) play(false); });
  const jumpTo = id => { const i = STOPS.findIndex(s => '#' + s.id === (id === '#principles' ? '#arrive' : id)); if (i >= 0) goTo(i); };
  document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (a && a.getAttribute('href').length > 1) { e.preventDefault(); jumpTo(a.getAttribute('href')); history.replaceState(null, '', a.getAttribute('href')); } });
  $('#prev').onclick = () => goTo(at - 1); $('#next').onclick = () => goTo(at + 1);
  // the keyboard drives too: focusing something on the road brings it in front of you
  $('#stage').addEventListener('focusin', e => { if (!e.target.matches(':focus-visible')) return; const q = ITEMS.find(p => p.el.contains(e.target)); if (!q || q.hero) return; const s = sOf(q.Y + q.h / 2); if (s < 180 * U || s > 760 * U) rideTo(clamp(scrollOf(q.Y + q.h / 2 + 440 * U - .86 * VH), 0, endY())); });
  const index = $('#index'); STOPS.slice(0, -1).forEach(s => { const a = document.createElement('a'); a.href = '#' + s.id; a.textContent = s.name; index.append(a); s.link = a; });

  /* ================= forms ================= */
  // ext: half extents to fit into the slot · ox, oy: where the middle of the form is · rot(t,P): resting pose · cap: where its label hangs
  const POSE = {
    koi: { ext: [1.08, 1.08], rot: t => [mix(-.10, 0, tilt), -.26 + Math.sin(t * .32) * .24, 0], tilt: .28, foot: 1.03, cap: [.62, .78] },
    tsuru: { ext: [1.12, .84], ox: .10, oy: -.13, rot: t => [.04, -.34 + Math.sin(t * .30) * .34, 0], tilt: .30, foot: 1.12, cap: [.72, .84] },
    ogi: { ext: [1.48, 1.36], oy: -.18, rot: (t, P) => [-.04, -.24 + P * .20 + Math.sin(t * .3) * .06, 0], tilt: .18, foot: 1.01, cap: [.62, .72] },
    kumo: { ext: [.76, 1.60], ox: -.10, oy: -.15, rot: t => [0, -.18 + Math.sin(t * .4) * .26, 0], tilt: .30, foot: 1.03, cap: [.62, .40] },
    asahi: { ext: [1.16, .74], rot: t => [.02, -.20 + Math.sin(t * .34) * .16, 0], tilt: .24, foot: 1.30, cap: [.60, .96] },
    fuji: { ext: [1.16, .74], rot: t => [.02, .20 + Math.sin(t * .30) * .16, 0], tilt: .24, foot: 1.30, cap: [.60, .96] },
    tobi: { ext: [1.16, 1.0], rot: t => [.03, -.12 + Math.sin(t * .28) * .20, 0], tilt: .28, foot: 1.06, cap: [.60, .82] },
    matsu: { ext: [1.16, .74], rot: t => [.02, -.20 + Math.sin(t * .32) * .16, 0], tilt: .24, foot: 1.30, cap: [.60, .96] },
    torii: { ext: [1.09, 1.09], rot: t => [.02, -.16 + Math.sin(t * .3) * .18, 0], tilt: .24, foot: 1.01, cap: [.66, .78] },
    nagare: { ext: [1.70, .84], rot: t => [.03, .14 + Math.sin(t * .34) * .14, 0], tilt: .20, foot: 1.35, cap: [.10, .82] },
    pagoda: { ext: [1.20, 1.12], oy: -.03, rot: t => [.07, .02 + Math.sin(t * .2) * .24, 0], tilt: .2, foot: .99, cap: [.40, .92] },
    musubi: { ext: [.96, 1.42], oy: .15, rot: t => [-.02, .12 + Math.sin(t * .4) * .28, 0], tilt: .3, foot: 1.02, cap: [.70, .84] },
    ume: { ext: [1.06, 1.14], rot: t => [.02, -.10 + Math.sin(t * .3) * .20, 0], tilt: .25, foot: 1.01, cap: [.66, .84] },
    sanmai: { ext: [.78, 1.18], oy: -.05, rot: t => [.02, .14 + Math.sin(t * .35) * .18, 0], tilt: .22, foot: 1.03, cap: [.80, .94] },
    sun: { ext: [1.02, 1.02], rot: () => [0, 0, 0], tilt: .14, foot: 1.0 },
    wordmark: { ext: [1.03, .36], rot: t => [-.05, Math.sin(t * .4) * .08, 0], tilt: .16 }
  };
  const PITCH = {}; // spacing of the beads in each form, in its own units
  E.wheels.set(window.KZShapes().BLOOM.flatMap(b => b.slice(0, 3))); // where the blossoms sit on their branch

  /* rasters the workers need: lettering */
  const mask = (text, font, w, accent) => {
    const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); x.font = font; if ('letterSpacing' in x) x.letterSpacing = accent ? '-0.045em' : '0px';
    let m = x.measureText(text); const fs = parseFloat(font.match(/(\d+)px/)[1]), k = w / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight), f = font.replace(/\d+px/, fs * k + 'px');
    x.font = f; if (accent && 'letterSpacing' in x) x.letterSpacing = '-0.045em'; m = x.measureText(text); c.width = w; c.height = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + 2;
    x.font = f; if (accent && 'letterSpacing' in x) x.letterSpacing = '-0.045em'; x.fillStyle = '#fff'; x.fillText(text, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent + 1);
    let box = null;
    if (accent) { const a = x.measureText('Kai').width, b = x.measureText('KaiŹ').width, cap = x.measureText('Z').actualBoundingBoxAscent; box = [a + m.actualBoundingBoxLeft + w * .0214, 0, b + m.actualBoundingBoxLeft, m.actualBoundingBoxAscent - cap - 1]; }
    const d = x.getImageData(0, 0, c.width, c.height).data, o = new Uint8Array(c.width * c.height); for (let i = 0; i < o.length; i++) o[i] = d[i * 4 + 3];
    return { w: c.width, h: c.height, d: o, box };
  };

  const buildForms = masks => { // a small pool of workers, hero first
    const side = { }, sz = { lamp: 17000, gate: 46000, fan: 26000, puff: 15000, bird: 13000 };
    for (const k in sz) for (let l = 0; l < 3; l++) side[k + ':' + l] = Math.round(sz[k] / [1, 3, 8][l] / (mobile() ? 2.4 : 1));
    const queue = [...LAYERS.slice(early ? 1 : 0, 2), ...Object.keys(side), ...LAYERS.slice(2, 16)], count = n => side[n] || N, hw = navigator.hardwareConcurrency || 4;
    return new Promise(done => {
      let left = queue.length + (early ? 1 : 0); const got = (name, r) => { if (side[name]) E.prop(name, r); else { PITCH[name] = r.d; E.upload(name, r); } if (name === 'koi') begin(); if (!--left) done(); };
      let url; try { url = workerURL(); } catch (e) { }
      const local = () => { const K = window.KZShapes(), step = () => { const n = queue.shift(); if (!n) return; got(n, K.build(n.split(':')[0], count(n), masks)); setTimeout(step, 30); }; step(); };
      const rest = () => {
      if (!url || !window.Worker) return local();
      for (let i = 0; i < clamp(hw - 2, 1, 4); i++) {
        const w = new Worker(url), next = () => { const name = queue.shift(); if (name) w.postMessage({ name, n: count(name), masks }); else w.terminate(); };
        w.onmessage = e => { if (!e.data) return; got(e.data.name, e.data.r); next(); }; w.onerror = e => { console.error('form worker', e.message); }; next();
      }
      };
      if (early) early.then(r => { got('koi', r || window.KZShapes().build('koi', N, masks)); rest(); }); else rest(); // the koi first, with nothing competing
    });
  };

  /* the wall of words: ordinary sentences, every letter laid in beads */
  const LINE = "So let's begin with one percent.";
  const TEXT = ["Nobody notices the first improvement. A label that finally makes sense. A page that opens before you have finished the thought. You fix it, you ship it, and nothing seems to happen.", "Then you do it again.", "The trouble with big plans is that they need a big day. The big day moves. People wait for it, and while they wait the thing that is already live goes on being a little bit wrong for everybody who uses it.", "Small changes do not need permission from the future. You can make one before lunch. If it helps, keep it. If it does not, you have lost a morning and learned something no meeting would have told you.", "A craftsman sweeps the workshop at the end of the day. It is not the work, and the work depends on it.", "Look at where people hesitate. Go and stand there. Most of what you need to know is in the pause before the click.", "One percent is almost nothing. That is the point. Almost nothing is something you can do today, and again tomorrow, when you are tired and it is raining and there are eleven other things to do.", "Finished is a feeling. It passes. What stays is the habit of looking at your own work and asking what would make it slightly kinder, slightly faster, slightly more true.", "Keep the parts that work. Mend the parts that broke and let the mend show. A repaired bowl holds the same tea."];
  const buildWall = () => {
    const M = mobile(), W = RW * 1.86, H = (M ? 760 : 940) * U, Q = 2, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = Math.ceil(W * Q); c.height = Math.ceil(H * Q);
    const fs = (M ? 24 : 27) * U, lh = fs * 1.5, big = RW * (M ? .20 : .112), rows = Math.floor(H / lh / 2), clear = Math.ceil((big * (M ? 1.25 : .72)) / lh + .15);
    x.setTransform(Q, 0, 0, Q, W / 2 * Q, H / 2 * Q); x.textBaseline = 'middle'; if ('letterSpacing' in x) x.letterSpacing = '-0.02em'; x.font = `600 ${fs}px Schibsted`; x.fillStyle = '#00ff00';
    const words = TEXT.join('   ').split(' '); let wi = 0;
    for (let r = -rows; r <= rows; r++) { if (Math.abs(r) < clear) continue; let ln = ''; while (x.measureText(ln).width < W + 220) ln += (words[wi++ % words.length] || '·') + ' '; x.fillText(ln, -W / 2 - ((r * 137) % 180 + 180) % 180, r * lh); }
    if ('letterSpacing' in x) x.letterSpacing = '-0.04em'; x.font = `800 ${big}px Schibsted`; x.fillStyle = '#ff0000'; x.textAlign = 'center'; const two = M ? ["So let's begin", 'with one percent.'] : [LINE]; two.forEach((l, i) => x.fillText(l, 0, (i - (two.length - 1) / 2) * big * 1.08));
    const im = x.getImageData(0, 0, c.width, c.height).data; let area = 0; for (let i = 0; i < im.length; i += 4) area += im[i + 3]; area /= 255 * Q * Q;
    const lay = p => { const o = [], ry = p * .88; for (let j = 0, yy = ry / 2; yy < H; yy += ry, j++) for (let xx = (j & 1) * p / 2; xx < W; xx += p) { const k = ((yy * Q | 0) * c.width + (xx * Q | 0)) * 4; if (im[k + 3] > 120) o.push(xx - W / 2, H / 2 - yy, im[k] > 128 ? 1 : 0); } return o; };
    let p = Math.sqrt(area / .88 / N) * 1.01, pts = lay(p); while (pts.length / 3 > N) { p *= 1.02; pts = lay(p); }
    const n = pts.length / 3, d = { pos: new Float32Array(N * 4), nrm: new Uint8Array(N * 4).fill(128), col: new Uint8Array(N * 4) }, id = new Uint32Array(N); for (let i = 0; i < N; i++) id[i] = i < n ? i : Math.random() * n; for (let i = N - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0, q = id[i]; id[i] = id[j]; id[j] = q; }
    for (let i = 0; i < N; i++) { const j = id[i] * 3, k = i * 4, hi = pts[j + 2], row = Math.round(-pts[j + 1] / lh), s = Math.sin(row * 91.7 + Math.floor(pts[j] / 90) * 13.1) * 43758.5; d.pos[k] = pts[j]; d.pos[k + 1] = pts[j + 1]; d.pos[k + 3] = p * 1.62; d.nrm[k + 3] = hi ? 255 : Math.min(250, Math.abs(row) / rows * 190 + (s - Math.floor(s)) * 60); d.col[k] = hi ? 232 : 60; d.col[k + 1] = hi ? 57 : 60; d.col[k + 2] = hi ? 29 : 60; }
    E.upload('wall', d);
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
  // the lettering nearest the viewport is set at once, the others one per idle moment
  let inkRun = 0;
  const setInk = el => {
    const keep = el.style.transform; let k = inks.find(q => q.el === el);
    if (!k) { k = { el, it: ITEMS.find(q => q.el === el), in: 0, out: 0, alpha: 1, tilt: 1, thick: 0, layers: 1, side: [0, 0, 0], M: null }; inks.push(k); }
    el.style.transform = 'none'; if (k.g) k.g.free(); Object.assign(k, buildInk(el)); el.style.transform = keep; // measured lying flat on the screen
    k.side = el.dataset.ink === 'hero' ? [.27, .26, .26] : k.it.sec.light ? [.56, .54, .53] : [.80, .18, .09];
  };
  const setInks = () => {
    const run = ++inkRun, list = $$('[data-ink]').map(el => [Math.abs(STOPS.findIndex(s => s.el.contains(el)) - at), el]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
    list.splice(0, 1).forEach(setInk);
    const next = () => { if (run !== inkRun || !list.length) return; setInk(list.shift()); setTimeout(next, 30); }; setTimeout(next, 60);
  };

  /* ================= laying out the runway =================
     Everything has a place on one long page, measured from its top. Y runs down that page, s runs along the road away
     from your feet: what you have not read yet comes in under you, what you have read travels up to the horizon. */
  const Z = {}, ITEMS = [], STATIONS = [], TIP = .8, SINK = .4; let VW = innerWidth, VH = innerHeight, U = 1, RW = 600, CW = 1000, PW = 1000, LEN = 9999, Yc = 0;
  STOPS.forEach((s, i) => { s.i = i; $$('.it', s.el).forEach(el => ITEMS.push({ el, sec: s, c: el.dataset.c || 'W', row: el.closest('.row'), plate: el.classList.contains('plate'), name: el.classList.contains('name'), hero: el.parentNode === s.el && s.id === 'top', shape: el.dataset.shape, t: +el.dataset.t || 26 })); });
  const pageOf = y => REDUCED ? y + VH * SINK : y < TIP * VH ? SINK * VH * Math.pow(y / (TIP * VH), 2) : y + (SINK - TIP) * VH, scrollOf = Y => Math.max(0, Math.round(REDUCED ? Y - VH * SINK : Y + (TIP - SINK) * VH)), sOf = Y => Yc + .86 * VH - Y;
  function measure() {
    VW = root.clientWidth; VH = innerHeight; U = clamp(VH / 900, .62, 1.6); const M = mobile(); RW = M ? VW * .56 : Math.min(VW * .45, VH * 1.02); CW = M ? VW * .93 : RW * 1.72; PW = M ? VW - 28 : Math.min(VW * .90, VH * 1.9);
    root.style.setProperty('--rw', RW + 'px'); const g = 44 * U, half = (CW - g) * .53, third = (CW - g * 2) / 3;
    const col = { W: [0, CW], L: [(half - CW) / 2, half], R: [(CW - half) / 2, half], A: [third / 2 - CW / 2, third], B: [0, third], C: [CW / 2 - third / 2, third] };
    const hide = q => (q.h * .29 + q.t * U) * Math.tan(M ? .72 : .86) + 14 * U; // how much road a raised block covers behind itself
    STATIONS.length = 0; let Y = VH; const put = (q, y, x, w) => { q.w = Math.round(w); q.x = x; q.el.style.width = q.w + 'px'; q.h = q.el.offsetHeight; q.Y = y; return q.h; };
    const fh = 440 * U, post = (n, side, y, sec, o) => STATIONS.push(Object.assign({ n, side, Y: y, sec, x: M || side === 'W' ? 0 : (side === 'L' ? -1 : 1) * (CW - (CW - half - g)) / 2, w: M ? CW * .86 : side === 'W' ? CW * .8 : CW - half - g, h: M ? VH * .36 : VH * .50 }, o));
    for (const s of STOPS) {
      const its = ITEMS.filter(q => q.sec === s), rows = $$('.row', s.el), F = s.form; s.y0 = s.i ? Y : 0;
      if (!s.i) { // the poster fills the first screen, then tips back with everything on it
        const [h1, copy] = its; put(h1, M ? 84 : VH * .17, 0, PW); h1.x = 0; h1.w = Math.ceil(h1.w); put(copy, 0, 0, M ? PW : Math.min(PW * .40, 520 * U)); copy.Y = M ? VH - copy.h - 72 : Math.max(VH * .60, h1.Y + h1.h + 30 * U); copy.x = (copy.w - PW) / 2;
        post('koi', 'R', M ? copy.Y - 6 : VH * .93, s, { x: M ? 0 : PW * .27, w: M ? PW * .74 : PW * .40, h: M ? copy.Y - h1.Y - h1.h - 40 : VH * .74, hero: 1 }); Y = VH + 40 * U;
      } else {
        Y += (s.id === 'footer' ? 320 : 300) * U; const nm = its.find(q => q.name), way = its.find(q => q.el.classList.contains('way'));
        if (nm) { nm.el.style.fontSize = ''; put(nm, Y, 0, CW); { const w = nm.el.scrollWidth; if (w > CW) nm.el.style.fontSize = parseFloat(getComputedStyle(nm.el).fontSize) * CW / w * .985 + 'px'; } Y += put(nm, Y, 0, CW) + 22 * U; s.nameY = nm.Y + nm.h; } if (way) { way.el.style.width = 'max-content'; const w = Math.min(CW, way.el.offsetWidth + 2); Y += put(way, Y, (w - CW) / 2, w) + 34 * U; }
      }
      rows.forEach((r, k) => {
        const ri = its.filter(q => q.row === r), sh = ri.find(q => q.shape), f = sh ? [sh.shape, sh.c === 'L' ? 'R' : 'L', k] : F && (M ? 0 : F[2]) === k ? F : null; if (r.classList.contains('tight')) Y -= 40 * U;
        if (M) { if (f) { Y += fh + (k ? 0 : 90 * U); post(f[0], 'W', Y - 10 * U, s); Y += 14 * U; } for (const q of ri) { put(q, Y, 0, CW); if (q.plate) q.Y = Y += hide(q); Y += q.h + 26 * U; } Y += 30 * U; return; }
        let h = 0; for (const q of ri) h = Math.max(h, put(q, Y, ...col[q.c])); if (f && !r.classList.contains('tight')) h = Math.max(h, fh); { let g = f && f[1] === 'L' && !k ? 270 * U : sh && k ? 105 * U : 0; for (const q of ri) if (q.plate) g = Math.max(g, hide(q) - (h - q.h) / 2); Y += g; for (const q of ri) q.Y = q.plate ? Y + (h - q.h) / 2 : Y; }
        if (f) post(f[0], f[1], Y + h * (f[1] === 'L' && !k ? .94 : .74), s, sh ? { h: VH * .44 } : 0); Y += h + 92 * U;
      });
      if (s.id === 'start') { // the year, written on the road; then the sun it gathers into, with the last question at its foot
        const wh = (M ? 760 : 940) * U; post('wall', 'W', Y + wh * .5, s, { key: Y + 260 * U, wh }); Y += wh + 330 * U; const q = its.find(p => p.plate); put(q, Y, 0, M ? CW : CW * .74); post('sun', 'W', Y + 30 * U, s, { h: VH * (M ? .42 : .56), key: Y + 40 * U }); Y += q.h + 40 * U;
      }
      if (s.id === 'footer') { const q = its.find(p => p.plate); Y += (M ? 170 : 330) * U; post('wordmark', 'W', 0, s, { w: CW * .96, h: VH * .4 }); put(q, Y, 0, M ? CW : CW * .9); const st = STATIONS[STATIONS.length - 1]; st.Y = Y - hide(q) - 6 * U; st.key = st.Y - 60 * U; Y += q.h + 70 * U; }
      if (s.id !== 'footer') Y += 170 * U; s.y1 = Y;
    }
    LEN = Y; const end = scrollOf(LEN - .86 * VH); $('#track').style.height = end + VH + 'px';
    STOPS.forEach((s, i) => { const f = ITEMS.find(q => q.sec === s && (q.plate || q.hero)), a = i ? scrollOf(s.y0 - .86 * VH) : 0, b = i ? scrollOf(s.y1 - .86 * VH) : Math.round(.9 * VH); s.go = i ? Math.min(end, scrollOf((s.id === 'footer' ? LEN : f.Y + f.h / 2 + 440 * U) - .86 * VH)) : 0; Z[s.id] = { top: a, h: Math.max(1, Math.min(end, b) - a) + VH }; });
    const R = E.road; R.u = U; R.wide = RW + 3600 * U; R.span = [-2700 * U, 9700 * U]; R.lamp = 700 * U; R.tick = LEN / 36.5; R.len = LEN; R.n = STOPS.length;
    [...STOPS].reverse().forEach((s, k) => { R.sec.set(s.c, k * 3); R.mat.set(s.mat, k * 4); R.secB.set([k ? LEN - s.y1 : -99999, s.i ? LEN - s.y0 : 99999, 0, s.light], k * 4); }); // the shader counts from the far end of the page
  }
  let rl = 0; if (window.ResizeObserver) { const ro = new ResizeObserver(es => es.forEach(e => { const q = ITEMS.find(p => p.el === e.target); if (q && q.w && Math.abs(q.h - q.el.offsetHeight) > 1) { q.h = q.el.offsetHeight; clearTimeout(rl); rl = setTimeout(measure, 700); } })); ITEMS.forEach(q => { if (q.plate) ro.observe(q.el); }); }

  /* ================= the side profile of the road =================
     Lying back a little where you read, then curling up towards the horizon. Where a new stretch begins it unrolls into a plain. */
  const PN = E.PN, prof = new Float32Array(PN * 4); let Y0 = 0, tilt = 0, cine = 0;
  let wave = 0, phase = 0; // the wave running along the road when you go fast
  const lean = s => (mix(mix(mobile() ? .72 : .86, .98, cine), mix(.10, .90, cine), ease(span(s, mix(700, 850, cine) * U, mix(5000, 5600, cine) * U))) + wave * Math.sin(s / (560 * U) - phase) * ease(span(s, 200 * U, 1900 * U))) * tilt; // angle away from the screen plane
  function shape() {
    const [s0, len] = E.road.span, ds = len / (PN - 1), i0 = Math.round(-s0 / ds); Y0 = -VH * mix(.36, mobile() ? .40 : .385, tilt);
    const set = (i, y, z, a) => { prof[i * 4] = y; prof[i * 4 + 1] = z; prof[i * 4 + 2] = Math.sin(a); prof[i * 4 + 3] = Math.cos(a); };
    const off = s0 + i0 * ds; let a = lean(0), y = Y0 + off * Math.cos(a), z = -off * Math.sin(a); set(i0, y, z, a);
    for (let i = i0 + 1; i < PN; i++) { a = lean(s0 + (i - .5) * ds); y += Math.cos(a) * ds; z -= Math.sin(a) * ds; set(i, y, z, lean(s0 + i * ds)); }
    y = prof[i0 * 4]; z = prof[i0 * 4 + 1]; for (let i = i0 - 1; i >= 0; i--) { a = lean(s0 + (i + .5) * ds); y -= Math.cos(a) * ds; z += Math.sin(a) * ds; set(i, y, z, lean(s0 + i * ds)); }
    E.profile(prof);
  }
  const road = s => { const [s0, len] = E.road.span, f = clamp((s - s0) / len, 0, 1) * (PN - 1), i = Math.min(PN - 2, f | 0), t = f - i, g = k => mix(prof[i * 4 + k], prof[i * 4 + 4 + k], t); return { y: g(0), z: g(1), ny: g(2), nz: g(3), a: Math.atan2(g(2), g(3)), x: bendAt(s) }; };
  const bendAt = s => { const q = Math.max(s - E.road.bend[1], 0) * .001; return E.road.bend[0] * q * q; };
  const toScreen = (X, Y, Z) => { const v = E.cam.V, x = v[0] * X + v[4] * Y + v[8] * Z + v[12], y = v[1] * X + v[5] * Y + v[9] * Z + v[13], z = v[2] * X + v[6] * Y + v[10] * Z + v[14], k = 1500 / Math.max(80, 1500 - z); return [VW / 2 + x * k, VH / 2 - y * k, k]; };

  /* ================= paint and roadside ================= */
  function paint() { // the day numbers beside the road
    const c = document.createElement('canvas'); c.width = c.height = 2048; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 2048, 2048); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.font = '600 46px Schibsted'; for (let n = 0; n < 40; n++) x.fillText(String(n * 10), (n % 10 + .5) * 200, 1700 + Math.floor(n / 10) * 60 + 47);
    E.decal(c);
  }
  const stand = () => { // what is beside the road right now, nearest things in most detail
    const L = E.stand; L.length = 0; if (tilt < .03) return; const s0 = -2300 * U, s1 = 6300 * U, eye = E.cam.eye, spin = REDUCED ? 0 : E.time, G = E.road.lamp;
    const put = (name, x, D, h, k, turn) => { const s = D - S; if (s < s0 || s > s1) return; const q = road(s), p = 1500 * E.cam.z / Math.max(120, Math.hypot(x + q.x - eye[0], q.y - eye[1], q.z - eye[2])); L.push({ name, at: [x, s, h, k], turn, lod: p > .80 ? 0 : p > .44 ? 1 : 2 }); };
    for (let k = Math.ceil((S + s0) / G); k <= (S + s1) / G; k++) for (const e of [-1, 1]) {
      const D = k * G, od = ((k % 3) + 3) % 3; put('lamp', e * (RW + 170 * U), D, 0, 96 * U, [0, 0, .3 * e, 0]);
      const t = spin * .8 + k * 1.7 + e;
      if (od === 0) put('fan', e * (RW + 350 * U), D + G * .5, (84 + 8 * Math.sin(t)) * U, 104 * U, [0, -.10, -.42 * e + .10 * Math.sin(t * .7), 0]);
      else if (od === 2) put('puff', e * (RW + 370 * U), D + G * .5, (168 + 16 * Math.sin(t)) * U, 132 * U, [0, 0, -.35 * e + .22 * Math.sin(t * .6), 0]);
      else for (let j = 0; j < 3; j++) put('bird', e * (RW + (250 + j * 125) * U), D + G * (.34 + j * .14), (150 + j * 62 + 15 * Math.sin(t * 1.4 + j * 2)) * U, 82 * U, [e * (1.25 + .22 * j) + .18 * Math.sin(t * .8 + j), .10 * Math.sin(t * 1.4 + j * 2 + 1), 0, 0]);
    }
    for (const s of STOPS) if (s.i) put('gate', 0, LEN - s.y0 - 20 * U, 0, RW * 1.13, [0, 0, 0, 1]); // a gate wherever a new stretch begins
  };

  /* ================= input ================= */
  const mouse = { x: -9999, y: -9999, px: 0, py: 0, vx: 0, vy: 0, down: 0, tx: 0, ty: 0, speed: 0, live: false };
  addEventListener('pointermove', e => { if (!mouse.live) { mouse.px = e.clientX; mouse.py = e.clientY; } mouse.live = true; mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
  addEventListener('pointerdown', e => { mouse.x = mouse.px = e.clientX; mouse.y = mouse.py = e.clientY; mouse.live = true; if (e.target.closest('a,button,summary,.near')) return; mouse.down = 1; E.shock = [e.clientX - VW / 2, VH / 2 - e.clientY, 0, 1]; sound.hit(.5); ripple(e.clientX - VW / 2, VH / 2 - e.clientY, 1); }, { passive: true });
  const ripple = (mx, my, a) => { if (tilt < .3) return; let best = 1e9, bs = 0, bk = 1; for (let s = E.road.span[0]; s < 4200 * U; s += 24) { const q = road(s), c = toScreen(q.x, q.y, q.z), k = c[2], d = Math.abs(VH / 2 - c[1] - my); if (d < best) { best = d; bs = s; bk = k; } } E.pulse(mx / bk, S + bs, a); };
  const up = () => { mouse.down = 0; }; addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('blur', up);
  document.addEventListener('pointerleave', () => { mouse.live = false; });
  document.addEventListener('pointerover', e => $('#cursor').classList.toggle('on', !!e.target.closest('a,button,summary')));

  /* ================= sound, synthesised, off until asked for ================= */
  const sound = (() => {
    let ac, master, wind, on = false; const scale = [146.83, 174.61, 196, 220, 261.63, 293.66, 349.23, 392];
    const start = () => { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination); const b = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * .985 + (Math.random() * 2 - 1) * .06; d[i] = l; } const s = ac.createBufferSource(); s.buffer = b; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = .6; wind = ac.createGain(); wind.gain.value = .12; s.connect(f).connect(wind).connect(master); s.start(); };
    const pluck = (f, v) => { if (!on) return; const t = ac.currentTime; [1, 2.01, 3.02].forEach((m, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f * m; o.type = i ? 'sine' : 'triangle'; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v / (1 + i * 2.4), t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + 1.9 / (1 + i * .8)); o.connect(g).connect(master); o.start(t); o.stop(t + 2); }); };
    return { toggle() { if (!ac) start(); ac.resume(); on = !on; master.gain.linearRampToValueAtTime(on ? .5 : 0, ac.currentTime + .4); return on; }, hit(v) { pluck(scale[0] / 2, v * .6); }, drum(v) { if (!on) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(128, t); o.frequency.exponentialRampToValueAtTime(54, t + .16); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + .7); o.connect(g).connect(master); o.start(t); o.stop(t + .75); }, form(i) { pluck(scale[i % 8], .26); setTimeout(() => pluck(scale[(i + 2) % 8] * 2, .10), 130); }, cut() { if (!on) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(82, t); o.frequency.exponentialRampToValueAtTime(38, t + .5); g.gain.setValueAtTime(.42, t); g.gain.exponentialRampToValueAtTime(.0001, t + 1.3); o.connect(g).connect(master); o.start(t); o.stop(t + 1.35); }, wind(v) { if (on) wind.gain.setTargetAtTime(.10 + v * .9, ac.currentTime, .2); } };
  })();
  $('#sound').onclick = e => { const on = sound.toggle(); e.currentTarget.setAttribute('aria-pressed', on); if (on) sound.form(2); };

  /* ================= the frame loop ================= */
  let introT = -1, last = 0, y = scrollY, vel = 0, forms = 0, lastForm = null, hud = '', S = 0, noteK = '', landed = '', stNow = null, stWas = null;
  const cur = $('#cursor'), call = $('#call'), dock = $('#dock'), linesEl = $('#lines'), paths = $$('path', linesEl), dots = $$('circle', linesEl), where = [$('#where b'), $('#where span')];
  const smooth = { part: 0, draw: 0, ken: 0, word: 0, sun: 0, wall: 0, vel: 0, bend: 0, quake: 0, air: 0, one: 0, mx: 0, my: 0, call: 0, line: 0 };
  const begin = () => { if (introT < 0) { introT = E.time; $('#load').classList.add('off'); setTimeout(E.learn, 60); } };

  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  // a page box whose top-left corner sits at (x, y) in a parent whose y points up
  const flip = (x, yy, z) => new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, x, yy, z, 1]);
  // the middle of a form, its size and the road under it. It faces you; where the road unrolls it stands up straight
  const formBox = st => {
    const c = POSE[st.n], kx = st.hero ? mix(1, CW / PW, tilt) : 1, q = road(sOf(st.Y)), s = Math.min(st.w * kx / 2 / c.ext[0], st.h / 2 / c.ext[1]), th = (Math.PI / 2 - q.a) * cine, h = c.ext[1] * s * (c.foot || .985), base = [st.x * kx + q.x, q.y, q.z];
    return { s, th, base, c: [base[0], base[1] + Math.cos(th) * h, base[2] + Math.sin(th) * h + 64 * U * (1 - tilt)], n: [0, q.ny, q.nz], eh: c.ext[1] * s, ew: c.ext[0] * s, x: st.x * kx, D: LEN - st.Y, r: Math.min(st.w, st.h * 1.3) * .46 };
  };
  const place = (st, b, P, k) => {
    const name = st.n, c = POSE[name], s = b.s * (k || 1), q = c.rot(REDUCED ? 1.2 : E.time, P), flat = st.hero ? mix(.16, 1, tilt) : 1, ct = Math.cos(b.th), sn = Math.sin(b.th), M = E.compose((c.ox || 0) * s, (c.oy || 0) * s, 0, s, (q[0] + smooth.my * c.tilt * .6) * flat, (q[1] + smooth.mx * c.tilt) * flat, q[2]);
    return { name, M: mul(new Float32Array([1, 0, 0, 0, 0, ct, sn, 0, 0, -sn, ct, 0, b.c[0], b.c[1], b.c[2], 1]), M), P, size: s * (PITCH[name] || .01) * 1.44, box: [...b.c, b.ew, b.eh, c.cap || [.42, .78]] };
  };
  const wallAt = (st, P) => { const q = road(sOf(st.Y)); return { name: 'wall', M: new Float32Array([1, 0, 0, 0, 0, q.nz, -q.ny, 0, 0, q.ny, q.nz, 0, q.x, q.y + q.ny * 7, q.z + q.nz * 7, 1]), P, size: 1 }; }; // lying on the road like everything else

  /* ================= the camera =================
     A rig is an eye, a direction (quaternion) and a lens. READ is the plain view in which the road lies square in front of you. */
  const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const READ = { e: [0, 0, 1500], q: [0, 0, 0, 1], z: 1 }, RAD = Math.PI / 180;
  const quat = (r, u, b) => { // from three axes
    const t = r[0] + u[1] + b[2]; let s;
    if (t > 0) { s = Math.sqrt(t + 1) * 2; return [(u[2] - b[1]) / s, (b[0] - r[2]) / s, (r[1] - u[0]) / s, s / 4]; }
    if (r[0] > u[1] && r[0] > b[2]) { s = Math.sqrt(1 + r[0] - u[1] - b[2]) * 2; return [s / 4, (u[0] + r[1]) / s, (b[0] + r[2]) / s, (u[2] - b[1]) / s]; }
    if (u[1] > b[2]) { s = Math.sqrt(1 + u[1] - r[0] - b[2]) * 2; return [(u[0] + r[1]) / s, s / 4, (b[1] + u[2]) / s, (b[0] - r[2]) / s]; }
    s = Math.sqrt(1 + b[2] - r[0] - u[1]) * 2; return [(b[0] + r[2]) / s, (b[1] + u[2]) / s, s / 4, (r[1] - u[0]) / s];
  };
  const axes = ([x, y, z, w]) => [[1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)], [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)], [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]];
  const look = (e, g, up, roll, z) => { const f = unit(add(g, e, -1)); let r = unit(crs(f, up)), u = crs(r, f); if (roll) { const c = Math.cos(roll), s = Math.sin(roll), r2 = add(r.map(v => v * c), u, s); u = add(u.map(v => v * c), r, -s); r = r2; } return { e, q: quat(r, u, f.map(v => -v)), z }; };
  const blend = (a, b, k) => { if (k <= 0) return a; if (k >= 1) return b; const s = a.q.reduce((o, v, i) => o + v * b.q[i], 0) < 0 ? -1 : 1, q = a.q.map((v, i) => mix(v, b.q[i] * s, k)), l = Math.hypot(...q); return { e: a.e.map((v, i) => mix(v, b.e[i], k)), q: q.map(v => v / l), z: a.z * Math.pow(b.z / a.z, k) }; };
  const on = (x, h, s) => { const q = road(s); return [x + q.x, q.y + q.ny * h, q.z + q.nz * h]; }; // a point h above the road
  // how the camera swings when a new stretch begins: eye x, height, distance · looking at x, height, distance · lens · roll. From → to
  const FLY = {
    low: [[.16, 230, -1060, 0, 130, 900, .84, 3], [-.14, 350, -1000, 0, 100, 800, .92, -2]], crane: [[0, 820, -1060, 0, 0, 640, .92, 0], [.14, 380, -980, 0, 110, 820, .90, 2]],
    side: [[-.42, 260, -1040, .02, 130, 900, .84, -4], [-.14, 360, -1000, 0, 100, 800, .92, 0]], fast: [[-.14, 170, -1000, 0, 140, 1000, .76, -5], [.12, 320, -980, 0, 110, 820, .88, 3]]
  };
  const flyRig = (k, t, sg) => { const [a, b] = FLY[k || 'low'], g = a.map((v, i) => mix(v, b[i], ease(t))), up = road(0); return look(on(g[0] * sg * RW, g[1] * U, g[2] * U), on(g[3] * sg * RW, g[4] * U, g[5] * U), [0, up.ny, up.nz], g[7] * sg * RAD * Math.sin(Math.min(1, t * 1.1) * Math.PI), g[6] * (mobile() ? .72 : 1)); };
  const setCam = c => { const [r, u, b] = axes(c.q), e = c.e, z = c.z; E.cam.V.set([r[0] * z, u[0] * z, b[0], 0, r[1] * z, u[1] * z, b[1], 0, r[2] * z, u[2] * z, b[2], 0, -dot3(r, e) * z, -dot3(u, e) * z, 1500 - dot3(b, e), 1]); E.cam.Ri.set([...r, ...u, ...b]); E.cam.eye = e; E.cam.z = z; };
  const trail = [], one = [0, 0, 0], dayOf = Y => clamp(Math.round(Y / (LEN - .86 * VH) * 365), 0, 365); let dayWas = -1, countWas = -1;
  const css = m => { const o = m.map(v => v.toFixed(5)); return `matrix3d(${o[0]},${(-m[1]).toFixed(5)},${o[2]},${(-m[2] / 1500).toFixed(8)},${o[4]},${(-m[5]).toFixed(5)},${o[6]},${(-m[6] / 1500).toFixed(8)},${o[8]},${(-m[9]).toFixed(5)},${o[10]},${(-m[10] / 1500).toFixed(8)},${m[12].toFixed(2)},${(-m[13]).toFixed(2)},${m[14].toFixed(2)},${(1 - m[14] / 1500).toFixed(6)})`; };

  function frame(ms) {
    requestAnimationFrame(frame);
    const now = ms / 1000, raw = now - last; last = now; if (raw <= 0) return; const dt = Math.min(raw, .06);
    if (lenis) lenis.raf(ms);
    const ny = scrollY; vel = mix(vel, (ny - y) / Math.max(dt, .008), .2); y = ny;
    const f = (k, v, r) => (smooth[k] += (v - smooth[k]) * (REDUCED ? 1 : 1 - Math.exp(-dt * (r || 9))));
    const it = introT < 0 ? 0 : E.time - introT, M = mobile(), go = REDUCED ? 0 : 1;
    if (playing && introT >= 0) { playY += dt * U * (y < VH ? 260 : mix(112, 230, cine)); if (playY >= endY()) { playY = endY(); play(false); } lenis ? lenis.scrollTo(playY, { immediate: true }) : scrollTo(0, playY); } // rides at the pace of somebody reading

    /* --- where on the runway are we? --- */
    Yc = pageOf(y); S = LEN - Yc - .86 * VH; tilt = REDUCED ? 1 : ease(span(y, .03 * VH, .95 * VH));
    let i = 0; while (i < STOPS.length - 1 && sOf(STOPS[i + 1].y0) > 330 * U) i++; at = i; const C = STOPS[i], R = E.road;
    /* --- cine: up to 1 while a new name comes in and the road unrolls, 0 while there is something to read --- */
    let fly = null, ft = 0; cine = 0; if (go) for (const s of STOPS) if (s.nameY) { const q = sOf(s.nameY) / U, c = ease(span(q, -300, 200)) * (1 - ease(span(q, 330, 760))); if (c > cine) { cine = c; fly = s; ft = span(q, -300, 760); } } cine *= .94;
    const pagoda = STATIONS.find(q => q.n === 'pagoda'), quakeOn = pagoda ? span(sOf(pagoda.Y), -200 * U, 40 * U) * (1 - span(sOf(pagoda.Y), 420 * U, 640 * U)) : 0;
    f('vel', clamp(Math.abs(vel) / 6500, 0, 1) * go, 5); f('quake', quakeOn * go, 6); wave = smooth.vel * .07 * cine + smooth.quake * .010; phase = E.time * 4.2 * go; f('bend', (13 * Math.sin(Yc / (2600 * U)) + 26 * cine * (i % 2 ? 1 : -1)) * U, 3);
    R.near = mix(1160, 60, ease(span(cine, 0, .5))); R.bend = [smooth.bend * tilt * go, 900 * U]; R.vel = smooth.vel; E.jolt = Math.max(smooth.vel * .6, smooth.quake * .75); E.still = REDUCED; R.S = S; R.tilt = tilt; R.rw = mix(VW * .5 + 90, RW, tilt); R.fade = 1;
    { const sw = Math.sin(Yc / (2400 * U)), a = [-.54 + .16 * sw, .60, .60], b = [-.52, .30, .80]; E.sun = a.map((v, k) => mix(b[k], v, tilt * (1 - cine * .5))); }
    shape(); f('mx', mouse.tx, 3.5); f('my', mouse.ty, 3.5);

    let rig = READ; if (go) {
      const a = smooth.mx * .020 * tilt, b = smooth.my * .012 * tilt; rig = look([Math.sin(a) * 1500, -b * 1500, Math.cos(a) * 1500], [0, 0, 0], [0, 1, 0], 0, 1); if (fly) rig = blend(rig, flyRig(fly.fly, ft, fly.i % 2 ? 1 : -1), cine);
      const q = smooth.quake, am = .0022 * cine + .0030 * q + .004 * smooth.vel * cine, w = E.time, sway = (a, b, c) => Math.sin(w * a) * .5 + Math.sin(w * b + 1.7) * .3 + Math.sin(w * c + 4.1) * .2; // a hand on the camera
      if (am > 1e-4) { const x2 = sway(1.1, 2.3, 9 + q * 24) * am / 2, y2 = sway(.9, 2.9, 11 + q * 27) * am / 2, z2 = sway(.7, 1.9, 8 + q * 21) * am * .35, [x1, y1, z1, w1] = rig.q, n = [w1 * x2 + x1 + y1 * z2 - z1 * y2, w1 * y2 - x1 * z2 + y1 + z1 * x2, w1 * z2 + x1 * y2 - y1 * x2 + z1, w1 - x1 * x2 - y1 * y2 - z1 * z2], l = Math.hypot(...n); rig = { e: rig.e, q: n.map(v => v / l), z: rig.z }; }
    }
    setCam(rig); const K = E.cam; K.film = cine * tilt * .7; K.dip = 0; K.first = 0; K.ap = 0; K.focus = 1500;

    /* --- the light and the air of the day --- */
    {
      let j = 0; while (j < STOPS.length - 1 && sOf(STOPS[j + 1].y0) > -260 * U) j++; const t = j ? span(sOf(STOPS[j].y0), -260 * U, 520 * U) : 1;
      const m = E.mood, a = MOODS[Math.max(0, j - 1)], b = MOODS[j], u = ease(t), l = k => a[k].map((v, q) => mix(v, b[k][q], u)); for (const k of ['fog', 'top', 'sun', 'key', 'amb', 'rim']) m[k] = l(k); m.stars = mix(a.stars, b.stars, u);
      if (tilt < .999) { m.key = m.key.map((v, q) => mix([1.10, 1.04, .95][q], v, tilt)); m.amb = m.amb.map(v => mix(1, v, tilt)); }
      const q = road(0), n = m.up = [0, q.ny, q.nz], T3 = [0, q.nz, -q.ny], d = l('disc'), az = d[0] * RAD, el = d[1] * RAD; m.disc = [Math.sin(az) * Math.cos(el), 0, 0].map((x, k) => x + T3[k] * Math.cos(az) * Math.cos(el) + n[k] * Math.sin(el)).concat(d[2]);
      const w = E.time * .37, bolt = w % 1; m.flash = smooth.quake * .7 * (Math.floor(w) % 3 === 1 ? 1 : .45) * (Math.exp(-bolt * 26) + .7 * Math.exp(-Math.abs(bolt - .09) * 60)); if (m.flash > .02) m.key = m.key.map(v => v + m.flash * .35);
      const nm = (t > .5 ? b : a).air, an = AIR[nm], G = E.air; G.fade = f('air', REDUCED || !an ? 0 : a.air === b.air ? 1 : clamp(Math.abs(t - .5) * 5, 0, 1), 9) * mix(.5, 1, cine) * tilt; G.box = 2600 * U;
      if (an && G.key !== nm) { G.key = nm; G.a.set(an[0].map(v => v * U)); G.b.set(an[1]); G.b[3] *= U; G.c = an[2]; G.d = an[3]; G.n = Math.round(an[4] * (M ? .45 : 1)); }
    }

    /* --- which form is standing, and where? The one whose place comes in under you calls the beads --- */
    let T = null, bx = null; const st0 = STATIONS.reduce((o, q) => sOf(q.key || q.Y + 170 * U) > 0 ? q : o, STATIONS[0]);
    if (st0 !== stNow && (!st0 || E.ready[st0.n])) { stWas = stNow; stNow = st0; }
    const state = q => { // how far along its own movement each form is
      const s = sOf(q.Y) / U, n = q.n, mine = E.A.name === n ? E.since : 0, seq = REDUCED ? 99 : mine, sm = (k, v, r) => q === stNow ? f(k, v, r) : v;
      if (n === 'ogi') return span(s, -40, 400); if (n === 'kumo') return clamp((seq - .4) / 2.2, 0, 1.04); if (n === 'torii') return sm('draw', ease(span(s, -90, 230)), 9); if (n === 'musubi') return clamp((seq - .3) / 2.8, 0, 1.02);
      if (n === 'wordmark') return sm('word', 1.02, 1.1); if (n === 'ume') return sm('ken', 2 * ease(span(s, -60, 520)), 6); if (n === 'koi') return sm('part', REDUCED ? 0 : .75 * tilt, 6); if (n === 'wall') return sm('wall', 1.15 * span(s, -560, 250), 7); if (n === 'sun') return sm('sun', REDUCED ? 1 : ease(span(s, -20, 260)), 4); return 1;
    };
    const build = q => { if (q.n === 'wall') return [wallAt(q, state(q)), null]; const b = formBox(q), P = state(q); return [place(q, b, P, q.n === 'koi' ? mix(1, .80, P) : 1), b]; };
    if (introT >= 0 && stNow && E.ready[stNow.n]) [T, bx] = build(stNow); if (!stNow || stNow.n !== 'wordmark') smooth.word = 0; if (!stNow || stNow.n !== 'sun') smooth.sun = 0; if (!stNow || stNow.n !== 'wall') smooth.wall = 0;
    E.stag = REDUCED ? 0 : .46; E.turb = REDUCED ? 0 : 1; E.k = REDUCED ? 400 : 46; E.ink = C.light ? INKL : INKD;
    E.target(T); if (stWas && E.B.name === stWas.n) { const [b] = build(stWas); E.moveB(b.M); }
    const name = T ? T.name : null; if (name !== lastForm) { if (name) { forms++; $('#visits').textContent = forms; sound.form(LAYERS.indexOf(name)); } lastForm = name; if (REDUCED) E.snap = 1; }
    R.pad.fill(0); STATIONS.forEach(q => { const s = sOf(q.Y); if (q.n === 'wall' || q.hero || s < -500 * U || s > 2600 * U) return; const k = q === stNow ? 0 : 4; if (k && R.pad[7] && Math.abs(R.pad[5] - (LEN - stNow.Y)) < Math.abs(LEN - q.Y - (LEN - stNow.Y))) return; R.pad.set([q.x, LEN - q.Y, Math.min(q.w, q.h * 1.3) * .46, tilt * (k ? .7 : 1)], k); }); // the plinths, the present one first
    { const s = bx ? sOf(stNow.Y) : 300 * U, o = road(s), m = road(mix(430, 520, cine) * U); E.pad = { o: [o.x, o.y, o.z], so: [m.x, m.y, m.z], n: [0, o.ny, o.nz], r: Math.max(RW * 1.35, 1000 * U), c: C.c }; }
    if (bx && !REDUCED && tilt > .9) { if (landed !== name && E.since > .95) { landed = name; E.pulse(bx.x, bx.D, .7); } } if (landed !== name) landed = '';

    /* --- everything that lies on the road --- */
    E.slabs.length = 0; let count = 0; const kx = mix(1, CW / PW, tilt), fb = T && T.box ? (() => { const b = T.box, a = toScreen(b[0] - b[3], b[1] - b[4], b[2]), c = toScreen(b[0] + b[3], b[1] + b[4], b[2]); return [a[0], c[1], c[0], a[1], sOf(stNow.Y)]; })() : null;
    for (const q of ITEMS) {
      const k = q.hero ? kx : 1, h = q.h * k, sb = sOf(q.Y + q.h), sm = sb + h / 2, see = sm + h / 2 > -330 * U && sb < 3000 * U && introT >= 0; q.see = see;
      if (!see) { if (q.on !== 0) { q.on = 0; q.near = false; q.el.style.opacity = 0; q.el.style.pointerEvents = ''; q.el.classList.remove('near'); } continue; } // out of sight, but still there for the Tab key, screen readers and find in page
      const p0 = road(sb), p1 = road(sb + h), a = Math.atan2(p0.z - p1.z, p1.y - p0.y), rise = tilt * (q.name ? mix(.34, Math.max(.34, a - .12), ease(cine)) : q.plate ? mix(.10, .27, ease(span(sm, -240 * U, 160 * U)) * (1 - ease(span(sm, 760 * U, 1500 * U))) * (1 - cine))  : 'ink' in q.el.dataset ? .34 : mix(.10, .30, cine)), t = q.plate ? q.t * U : 0, lift = q.plate ? t : q.name ? 5 * U : 4 * U * tilt;
      q.M = E.compose(q.x * k + p0.x, p0.y + p0.ny * lift, p0.z + p0.nz * lift, k, -(a - rise), 0, 0); const m = mul(E.cam.V, mul(q.M, flip(-q.w / 2, q.h, .6))); if (1500 - m[14] - Math.max(0, m[6] * q.h) < 160) { q.el.style.opacity = 0; q.on = -1; continue; }
      q.el.style.transform = css(m); let o = 1 - span(sm, 2100 * U, 2900 * U); if (q.hero) o *= 'ink' in q.el.dataset ? 1 : span(it, .5, 1.3);
      if (fb && !('ink' in q.el.dataset) && sm > fb[4] + 60 * U) { const c0 = toScreen(...pt(q.M, -q.w / 2, q.h)), c1 = toScreen(...pt(q.M, q.w / 2, 0)); if (c0[0] < fb[2] - 20 && c1[0] > fb[0] + 20 && c1[1] - (c1[1] - c0[1]) * (q.plate ? .28 : 0) > fb[1] + 10 && c0[1] < fb[3]) o = 0; } // never write across what is standing in front of it
      q.o = q.o === undefined || q.on === 0 ? o : q.o + (o - q.o) * (REDUCED ? 1 : 1 - Math.exp(-dt * 10)); const os = q.o > .995 ? 1 : q.o < .005 ? 0 : +q.o.toFixed(3); if (q.on !== os + 2) { q.on = os + 2; q.el.style.opacity = os; }
      const near = sm > -120 * U && sm < 1500 * U && os > .5; if (q.near !== near) { q.near = near; q.el.classList.toggle('near', near); }
      if (q.plate) { count++; const dk = q.el.classList.contains('inky'); E.slabs.push({ M: q.M, r: [-q.w / 2, 0, q.w, q.h], t: t * 1.02, wedge: Math.tan(rise), o: [p0.x, p0.y, p0.z], n: [0, p0.ny, p0.nz], top: dk ? [.070, .070, .076] : [.965, .957, .935], side: dk ? [.22, .22, .24] : [.80, .775, .73], line: dk ? [.62, .62, .60] : [.42, .41, .41] }); }
    }

    /* --- the sum --- */
    { const q = STATIONS.find(p => p.n === 'ogi'), day = Math.round((REDUCED ? 1 : q ? state(q) : 1) * 365); if (countWas !== day) { countWas = day; $('[data-times]').textContent = Math.pow(1.01, day).toFixed(2) + '×'; $('[data-day]').textContent = `Day ${day} of 365`; $('.bar').style.setProperty('--p', (day / 3.65).toFixed(1) + '%'); } }

    /* --- the red bead: asleep in the sun, then always somewhere ahead --- */
    {
      const w = E.time, q = E.one, atTop = i === 0 && y < VH * 1.1, hide = REDUCED || introT < 0 || i >= 10 || y < VH * .5; let g = [RW * .90 * Math.sin(S / (900 * U)), (40 + 120 * Math.abs(Math.sin(S / (300 * U)))) * U, 520 * U];
      if (bx && !stNow.hero) { const a = w * .62, s = sOf(stNow.Y), k = span(s, -60 * U, 80 * U) * (1 - span(s, 700 * U, 950 * U)), wr = Math.max(bx.ew * 1.1, 120 * U), o = [bx.x + Math.cos(a) * wr, bx.eh * (1.05 + .55 * Math.sin(w * .83)) + 20 * U, s + Math.sin(a) * wr * .6 - 20 * U]; if (stNow.side === 'R') o[0] = Math.max(o[0], 30 * U); else if (stNow.side === 'L') o[0] = Math.min(o[0], -30 * U); g = g.map((v, j) => mix(v, o[j], k)); }
      if (hide) { g.forEach((v, j) => { one[j] = v; }); if (atTop && bx) { one[0] = bx.x; one[1] = bx.eh; one[2] = sOf(stNow.Y); } trail.length = 0; } else { const e = 1 - Math.exp(-dt * 5.5); g.forEach((v, j) => { one[j] += (v - one[j]) * e; }); trail.unshift([one[0], one[1], S + one[2]]); if (trail.length > 48) trail.length = 48; }
      q.fade = f('one', hide ? 0 : 1, 7); q.n = trail.length; trail.forEach((v, j) => { const c = on(v[0], v[1], v[2] - S), near = Math.hypot(c[0] - rig.e[0], c[1] - rig.e[1], c[2] - rig.e[2]) / rig.z; q.data.set([...c, Math.min(34 * U, near * VH * .000028) * (j ? .44 * Math.pow(1 - j / 48, 1.3) : 1)], j * 4); }); q.at.set([one[0], S + one[2], one[1], q.fade]);
    }

    /* --- pointer --- */
    if (mouse.live) { const vx = (mouse.x - mouse.px) / dt, vy = (mouse.y - mouse.py) / dt; mouse.vx = mix(mouse.vx, clamp(vx, -3000, 3000), .3); mouse.vy = mix(mouse.vy, clamp(vy, -3000, 3000), .3); mouse.px = mouse.x; mouse.py = mouse.y; mouse.tx = mouse.x / VW * 2 - 1; mouse.ty = mouse.y / VH * 2 - 1; } else { mouse.vx *= .9; mouse.vy *= .9; }
    mouse.speed = mix(mouse.speed, clamp(Math.hypot(mouse.vx, mouse.vy) / 900, 0, 1), .10);
    E.ptr = mouse.live ? [mouse.x - VW / 2, VH / 2 - mouse.y, mouse.vx, -mouse.vy] : [9999, 9999, 0, 0];
    E.ptrF = REDUCED ? 0 : mouse.down ? 26000 : 1700 + mouse.speed * 6500; E.ptrR = mouse.down ? 150 : 58 + mouse.speed * 34; E.ptrS = REDUCED ? 0 : Math.max(mouse.speed * .8, mouse.down * .9);
    cur.style.transform = `translate(${mouse.x}px,${mouse.y}px)`; cur.classList.toggle('down', !!mouse.down); sound.wind(clamp(Math.abs(vel) / 6000 + smooth.quake * .5, 0, .8));

    /* --- frame: index, leader lines, label, dock --- */
    if (hud !== i) { if (hud !== '' && !REDUCED) sound.cut(); hud = i; STOPS.forEach(s => { if (s.link) s === C ? s.link.setAttribute('aria-current', 'true') : s.link.removeAttribute('aria-current'); }); where[0].textContent = C.name; }
    { const d = dayOf(Yc - pageOf(0)); if (d !== dayWas) { dayWas = d; where[1].textContent = `Day ${d} of 365`; } }
    const paperish = tilt < .45; root.style.setProperty('--nav', !paperish || !sheet.hidden ? '#fff' : '#1c1b1d'); root.style.setProperty('--bar', paperish ? 'transparent' : '#0b0b0c');
    index.classList.toggle('off', cine > .45 || tilt < .7); dock.classList.toggle('off', introT < 0);
    const desk = VW > 1180, calm = cine < .12 && tilt > .95, inkMode = C.light ? 'normal' : 'difference'; if (linesEl.style.mixBlendMode !== inkMode) linesEl.style.mixBlendMode = inkMode;
    const cA = f('call', calm && T && T.box && !M && !stNow.hero && CALLS[name] && name !== 'wordmark' && E.since > .7 && sOf(stNow.Y) < 760 * U ? 1 : 0, 8), lA = f('line', calm && desk && C.link ? 1 : 0, 8), dot = dots[0];
    if (T && T.box && CALLS[name] && cA > .01) { // the label and its line up to the form
      const b = T.box; if (noteK !== name) { noteK = name; $('b', call).textContent = CALLS[name][0]; $('span', call).textContent = CALLS[name][1]; call.w = call.offsetWidth; }
      const side = stNow.side === 'L' ? -1 : 1, tp = toScreen(b[0] + side * b[3] * b[5][0], b[1] + b[4] * (side < 0 ? -.72 : b[5][1]), b[2]), lx = clamp(tp[0] + side * 40 - (side < 0 ? call.w : 0), desk ? 150 : 14, VW - call.w - 14), ly = clamp(tp[1] + (side < 0 ? 8 : -74), 70, VH - 120), jx = side < 0 ? lx + call.w - 12 : lx + 12;
      call.style.transform = `translate(${lx.toFixed(1)}px,${ly.toFixed(1)}px)`; paths[3].setAttribute('d', `M${jx.toFixed(1)} ${(ly + (side < 0 ? 4 : 28)).toFixed(1)}L${tp[0].toFixed(1)} ${tp[1].toFixed(1)}`); dot.setAttribute('cx', tp[0].toFixed(1)); dot.setAttribute('cy', tp[1].toFixed(1));
    }
    dot.style.opacity = call.style.opacity = paths[3].style.opacity = cA.toFixed(3);
    const near = lA > .01 && C.link && i ? ITEMS.filter(q => q.sec === C && q.see && !q.name && !q.hero && q.c !== 'B' && q.c !== 'C' && q.o > .5 && q.M).map(q => [q, Math.abs(sOf(q.Y + q.h / 2) - 480 * U)]).sort((a, b) => a[1] - b[1]).slice(0, 3).map(q => q[0]) : [], r0 = near.length ? C.link.getBoundingClientRect() : null;
    for (let k = 0; k < 3; k++) { // from the index to whatever of this stretch is in front of you
      const q = near[k]; let a = 0; if (q) { const x0 = r0.right + 8, y0 = r0.top + r0.height / 2, p = toScreen(...pt(q.M, -q.w / 2 + (q.plate ? 0 : -10 * U), q.h + (q.plate ? 0 : 4 * U))), gx = Math.max(24, (p[0] - x0) * .5); a = p[0] > x0 + 20 && p[1] > 60 && p[1] < VH - 40 ? 1 : 0; paths[k].setAttribute('d', `M${x0.toFixed(1)} ${y0.toFixed(1)}C${(x0 + gx).toFixed(1)} ${y0.toFixed(1)} ${(p[0] - gx).toFixed(1)} ${p[1].toFixed(1)} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`); dots[k + 1].setAttribute('cx', p[0].toFixed(1)); dots[k + 1].setAttribute('cy', p[1].toFixed(1)); }
      paths[k].style.opacity = dots[k + 1].style.opacity = (lA * .75 * a).toFixed(3);
    }

    /* --- lettering: solid letters standing on the road --- */
    E.inks.length = 0;
    for (const k of inks) {
      const q = k.it; if (!k.g || !q.see || q.on === -1 || (REDUCED && q.on === 0)) { if (!q.hero) k.in = 0; continue; }
      const s = sOf(q.Y + q.h); if (q.hero ? it > .35 : s > -140 * U) k.in += dt / (q.hero ? 1.35 : .95); if (REDUCED) k.in = 1; k.in = Math.min(k.in, 1); if (k.in <= 0) continue;
      k.out = 0; k.alpha = q.o; k.tilt = tilt; k.thick = (q.hero ? 15 : 30) * U * tilt; k.layers = tilt < .05 ? 1 : s < 1500 * U ? 9 : 5; k.M = mul(q.M, flip(-q.w / 2, q.h, k.thick)); E.inks.push(k);
    }

    stand(); E.frame(dt); quality(raw);
  }
  const pt = (m, x, yy) => [m[0] * x + m[4] * yy + m[12], m[1] * x + m[5] * yy + m[13], m[2] * x + m[6] * yy + m[14]];

  /* ================= stay smooth: fewer particles before fewer frames ================= */
  let qa = 0, qn = 0, cooldown = 0; const DPR = () => Math.min(devicePixelRatio || 1, mobile() ? 1.6 : 1.75); let dprK = 1;
  function quality(raw) {
    if (document.hidden || raw > .3 || introT < 0 || E.time - introT < 3 || params.has('fixed')) return; qa += raw; qn++;
    if (qn < 50) return; const avg = qa / qn; qa = qn = 0; if (cooldown-- > 0) return;
    if (avg > .0235) { if (DPR() * dprK > 1.25) { dprK = Math.max(.6, dprK * .8); size(); } else if (E.mirrorOn) E.mirrorOn = false; else if (E.lensOn && avg > .030) E.lensOn = false; else if (DPR() * dprK > 1.05) { dprK = Math.max(.6, dprK * .8); size(); } else if (E.count > N * .34) E.count = Math.round(E.count * .78); cooldown = 1; }
  }
  const size = () => E.resize(root.clientWidth, innerHeight, Math.max(1, DPR() * dprK));

  /* ================= start ================= */
  let rz; const relayout = () => { size(); measure(); setInks(); }; let lw = innerWidth, lh = innerHeight, keep = null; // stay at the same place on the road when the window changes
  addEventListener('resize', () => { if (mobile() && innerWidth === lw && Math.abs(innerHeight - lh) < 130) return; clearTimeout(rz); if (!keep) keep = [scrollY < innerHeight * .9 ? -1 : Yc / LEN];
    rz = setTimeout(() => { lw = innerWidth; lh = innerHeight; relayout(); const y = keep[0] < 0 ? 0 : scrollOf(keep[0] * LEN); keep = null; if (lenis) { lenis.resize(); lenis.scrollTo(y, { immediate: true, force: true }); } else scrollTo(0, y); if (E.ready.wall) buildWall(); }, 160); });
  size(); measure();
  const FONTS = ['700 60px Schibsted', '800 60px Schibsted', '500 42px Schibsted', '700 60px Shippori'];
  Promise.all(FONTS.map(f => document.fonts.load(f, f.includes('Shippori') ? '改善福1' : 'KaiŹen a'))).catch(() => { }).then(() => {
    relayout(); paint(); requestAnimationFrame(t => { last = t / 1000; frame(t + 16); });
    const masks = { word: mask('KaiŹen', '800 200px Schibsted', 2400, true), fuku: mask('福', '700 200px Shippori', 420) };
    buildForms(masks).then(() => { const idle = window.requestIdleCallback || (f => setTimeout(f, 60)); idle(() => { buildWall(); window.KZ.done = true; }); });
    if (location.hash.length > 1) setTimeout(() => jumpTo(location.hash), 400);
  });
  window.KZ = { E, Z, STOPS, goTo, ITEMS, STATIONS, sOf, scrollOf, get U() { return U; }, get cine() { return cine; }, get at() { return at; }, get smooth() { return smooth; } };
  };

  /* one helper has to be awake before the graphics start up, because that keeps the page busy for a moment */
  let begun = false; const boot = w => { if (!begun) { begun = true; main(w); } };
  if (/[?&]nogl/.test(location.search) || !window.Worker) return boot(null);
  try { const w = new Worker(workerURL()); w.onmessage = () => boot(w); w.onerror = () => boot(null); setTimeout(() => { if (!begun) { w.terminate(); boot(null); } }, 1200); } catch (e) { boot(null); }
})();
