/* KaiŹen — director. The page is a film you scroll through: one small red bead comes loose from a finished
   thing and travels a road for 365 days. Scrolling moves the film; every scene is shot from its own
   angles, then the camera settles and a slab rises out of the road to be read. */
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
  const LAYERS = ['kabuto', 'kumiko', 'ogi', 'kitsune', 'taiko', 'karakuri', 'ryu', 'garden', 'katana', 'shinkansen', 'pagoda', 'mizuhiki', 'kendama', 'maneki', 'wordmark', 'sun', 'wall'];

  /* The film, scene by scene.
     film, read: how many screens of scrolling go to the pictures and to the words · fly: how the camera travels there
     shots: [from, to, cut?, camera]. The camera circles the form: az, el in degrees (0,0 is straight in front, at its height),
     r: how tall the picture is, in heights of the form (1 fills it), z: lens (small is wide), aim: look higher or lower,
     tx, ty: push it off centre, roll. Two numbers are a move from one to the other. Shot n carries line n of the tale in index.html.
     road, light, mat: colour of the stretch, white paint?, and [pattern, gloss, inlay, depth] of its carving */
  const STOPS = [
    { id: 'top', name: 'KaiŹen', word: 'KaiŹen', road: 0xCBCBCA, light: 0, mat: [0, .55, 0, .8], form: 'kabuto', side: 'poster', film: 4.2, read: 0, shots: [
      [0, .22, 0, { az: [-30, -25], el: [3, 5], r: [1.50, 1.38], z: .62, tx: -.215, ap: 5 }],
      [.22, .47, 1, { az: [16, -10], el: [1, 4], r: [.56, .44], z: .9, aim: -.02 }],
      [.47, .74, 1, { az: [-64, 34], el: [10, 20], r: [1.75, 1.95], z: .75, roll: [-4, 3] }],
      [.74, 1, 1, { az: [-24, 8], el: [58, 34], r: [1.55, 1.9], z: .7 }]] },
    { id: 'method', name: 'Method', word: 'Method', road: 0xD8331A, light: 1, mat: [1, .72, 1, 1], form: 'kumiko', side: 'L', film: 1.8, read: .8, fly: 'low', shots: [
      [0, .46, 0, { az: [-52, -30], el: [5, 9], r: [.70, .62], z: .8 }],
      [.46, 1, 0, { az: [-30, 18], el: [9, 12], r: [.62, 1.3], z: .8 }]] },
    { id: 'curve', name: 'The sum', word: 'The sum', road: 0x26262B, light: 1, mat: [2, .85, 1, 1], form: 'ogi', side: 'L', film: 1.9, read: 1.3, fly: 'crane', shots: [
      [0, .48, 1, { az: [58, 26], el: [6, 12], r: [.50, .66], z: .8, roll: [6, 0] }],
      [.48, 1, 0, { az: [26, -8], el: [12, 24], r: [.66, 1.35], z: .8 }]] },
    { id: 'services', name: 'Services', word: 'Services', road: 0x4E2C78, light: 1, mat: [6, .70, .9, 1], form: 'kitsune', side: 'R', film: 4.4, read: 1.8, settle: .91, fly: 'side', shots: [
      [0, .18, 1, { az: [-14, 6], el: [0, 3], r: [.74, .58], z: .9, aim: .06 }],
      [.18, .36, 1, { az: [-58, -34], el: [6, 12], r: [1.05, .92], z: .7, roll: [-5, -2] }],
      [.36, .54, 1, { az: [34, 14], el: [3, 5], r: [.50, .62], z: .8 }],
      [.54, .72, 1, { az: [-26, 30], el: [2, 10], r: [1.42, 1.30], z: .55, aim: -.16, roll: [5, -4] }],
      [.72, 1, 1, { az: [-34, 0], el: [74, 46], r: [1.05, 1.25], z: .9 }]] },
    { id: 'arrive', name: 'Arrive', word: 'Arrive', road: 0x0F5141, light: 1, mat: [4, .75, 1, 1], form: 'katana', side: 'L', film: 1.9, read: .8, fly: 'low', shots: [
      [0, .42, 1, { az: [-46, -36], el: [4, 6], r: [.66, .60], z: .9, roll: [-6, -3] }],
      [.42, 1, 1, { az: [14, 0], el: [5, 9], r: [1.05, 1.10], z: [.40, 1.3] }]] },
    { id: 'momentum', name: 'Momentum', word: 'Momentum', road: 0xE9DEC4, light: 0, mat: [5, .45, 0, 1.25], form: 'shinkansen', side: 'R', film: 1.8, read: .8, fly: 'fast', shots: [
      [0, .5, 1, { az: [-6, -16], el: [2, 4], r: [.80, .95], z: .45, roll: [-7, -3] }],
      [.5, 1, 1, { az: [-62, -40], el: [7, 14], r: [1.05, 1.3], z: .8 }]] },
    { id: 'longview', name: 'Long view', word: 'Long view', road: 0x1B4288, light: 1, mat: [3, .82, .9, 1.1], form: 'pagoda', side: 'L', film: 2.2, read: .8, fly: 'side', shots: [
      [0, .46, 1, { az: [26, 16], el: [2, 3], r: [1.12, 1.02], z: .42, roll: [5, 2] }],
      [.46, 1, 1, { az: [58, -6], el: [38, 20], r: [1.35, 1.3], z: .8 }]] },
    { id: 'promise', name: 'Promise', word: 'Promise', road: 0xE9AE3F, light: 0, mat: [9, .55, 0, 1.1], form: 'mizuhiki', side: 'R', film: 1.8, read: .8, fly: 'crane', shots: [
      [0, .5, 0, { az: [-50, -22], el: [9, 5], r: [.62, .56], z: .8, roll: [4, 0] }],
      [.5, 1, 0, { az: [-22, 16], el: [5, 14], r: [.56, 1.3], z: .8 }]] },
    { id: 'steps', name: 'Steps', word: 'Steps', road: 0xF1EFE9, light: 0, mat: [7, .50, 0, .8], form: 'kendama', side: 'L', film: 1.9, read: 1.7, fly: 'low', shots: [
      [0, .5, 1, { az: [-30, 26], el: [66, 48], r: [.90, 1.0], z: .8 }],
      [.5, 1, 1, { az: [34, 4], el: [3, 8], r: [.85, 1.25], z: .6 }]] },
    { id: 'questions', name: 'Questions', word: 'Questions', road: 0xB9BBBE, light: 0, mat: [8, .45, 0, 1.1], form: 'maneki', side: 'R', film: 1.8, read: .8, fly: 'side', shots: [
      [0, .5, 0, { az: [-8, -4], el: [4, 4], r: [2.5, 1.35], z: .8 }],
      [.5, 1, 1, { az: [30, 12], el: [6, 9], r: [.52, .72], z: .9, aim: .26 }]] },
    { id: 'start', name: 'Start', word: '', road: 0xFCFCFB, light: 0, mat: [0, .3, 0, .3], form: 'wall', side: 'screen', film: 0, read: 4.6, fly: 'crane' },
    { id: 'footer', name: 'The end', word: '', road: 0x1B1B1F, light: 1, mat: [8, .85, .5, 1], form: 'wordmark', side: 'wide', film: 1.5, read: .3, fly: 'low', shots: [
      [0, 1, 0, { az: [-44, 0], el: [3, 9], r: [.72, 1.15], z: .7 }]] }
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
  const CALLS = { kabuto: ['Kabuto', 'every part removable'], kumiko: ['Kumiko', 'joined without nails'], ogi: ['Ōgi', '365 ribs, each 1% longer'], kitsune: ['Kitsune', 'painted stroke by stroke'], taiko: ['Taiko', 'struck, it answers'], karakuri: ['Karakuri', 'nine wheels, one movement'], ryu: ['Ryū', 'never quite still'], garden: ['Karesansui', 'raked again every day'], katana: ['Iai', 'decided in the draw'], shinkansen: ['Shinkansen', 'on time, every time'], pagoda: ['Gojū-no-tō', 'five storeys that sway'], mizuhiki: ['Mizuhiki', 'a knot made to hold'], kendama: ['Kendama', 'big cup, small cup, spike'], maneki: ['Maneki-neko', 'come in, ask'], wordmark: ['KaiŹen', 'the same beads'] };
  STOPS.forEach(s => { s.el = $('#' + s.id); s.c = rgb(s.road); s.inky = s.el.classList.contains('inky'); s.lines = $$('.tale span', s.el).map(e => e.textContent); s.way = s.el.querySelector('.tale [data-way]') ? s.lines.shift() : ''; });
  let at = 0; // the stop we are at, or heading for

  $$('[data-mail]').forEach(a => { a.href = 'mailto:' + CONFIG.email; if (a.hasAttribute('data-mail-text')) a.textContent = CONFIG.email; });

  /* ================= engine ================= */
  const N = +params.get('n') || (mobile() || (navigator.hardwareConcurrency || 8) <= 4 ? CONFIG.particles.mobile : CONFIG.particles.desktop);
  // the helmet opens the page, so it is built in the background while the graphics start up
  const early = hero && new Promise(ok => { hero.onmessage = e => { ok(e.data.r); hero.terminate(); }; hero.onerror = () => { ok(null); hero.terminate(); }; hero.postMessage({ name: 'kabuto', n: N, masks: {} }); });
  let E = null;
  try { E = params.has('nogl') ? null : window.KZEngine($('#field'), { count: N, layers: LAYERS, width: innerWidth, height: innerHeight, small: mobile() }); } catch (e) { console.error(e); }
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
    $$('a[href="#principles"]').forEach(a => a.setAttribute('href', '#arrive')); $$('#stepRows li').forEach(l => l.classList.add('on')); $('#finalCta').classList.add('on'); $$('#sheet a').forEach(a => a.addEventListener('click', () => menu(false))); return;
  }

  /* smooth scroll, and travel to a stop */
  let lenis = null;
  if (!REDUCED && window.Lenis && !params.has('raw')) lenis = new window.Lenis({ autoRaf: false, lerp: .095, wheelMultiplier: .95 });
  const goTo = i => {
    i = clamp(i, 0, STOPS.length - 1); menu(false); const s = STOPS[i], k = { top: 0, start: .86, services: .10, steps: .08 }[s.id], y = Math.round(s.a + (s.F * (i ? 1 : 0) + (s.hold - s.F) * (k === undefined ? .4 : k)) * VH); play(false);
    lenis ? lenis.scrollTo(y, { duration: clamp(Math.abs(y - scrollY) / 4200, 1.8, 4.6), easing: io }) : scrollTo(0, y);
  };
  // the film can also play by itself, at the pace of the pictures and of somebody reading; touching anything hands it back
  let playing = false, playY = 0; const playB = $$('[data-play]'), endY = () => document.documentElement.scrollHeight - innerHeight;
  const play = on => { playing = on && !REDUCED; playY = scrollY; playB.forEach(b => { b.setAttribute('aria-pressed', playing); $('span', b).textContent = playing ? 'Pause' : b.dataset.play; }); };
  if (REDUCED) $('.hint').lastChild.textContent = 'Scroll to begin'; playB.forEach(b => { if (REDUCED) b.hidden = true; b.onclick = () => { if (!playing && scrollY > endY() - 40) lenis ? lenis.scrollTo(0, { immediate: true }) : scrollTo(0, 0); const on = !playing; setTimeout(() => play(on), 60); }; });
  for (const ev of ['wheel', 'touchmove']) addEventListener(ev, () => { if (playing) play(false); }, { passive: true });
  addEventListener('keydown', e => { if (playing && /^(Arrow|Page|Home|End|Tab|Escape)|^ $/.test(e.key) && !(e.key === ' ' && e.target.closest('[data-play]'))) play(false); });
  const jumpTo = id => { const i = STOPS.findIndex(s => '#' + s.id === (id === '#principles' ? '#arrive' : id)); if (i >= 0) goTo(i); };
  document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (a && a.getAttribute('href').length > 1) { e.preventDefault(); jumpTo(a.getAttribute('href')); history.replaceState(null, '', a.getAttribute('href')); } });
  $('#prev').onclick = () => goTo(at - 1); $('#next').onclick = () => goTo(at + 1);
  // the keyboard drives too: focusing something on a slab brings that slab up
  $('#stage').addEventListener('focusin', e => { if (!e.target.matches(':focus-visible')) return; const i = STOPS.findIndex(s => s.el.contains(e.target)); if (i > 0 && (i !== at || cine > .3)) goTo(i); });
  const index = $('#index'); STOPS.slice(0, -1).forEach(s => { const a = document.createElement('a'); a.href = '#' + s.id; a.textContent = s.name; index.append(a); s.link = a; });

  /* ================= forms ================= */
  // ext: half extents to fit into the slot · ox, oy: where the middle of the form is · rot(t,P): resting pose · cap: where its label hangs
  const POSE = {
    kabuto: { ext: [1.02, 1.27], oy: -.185, rot: t => [mix(-.10, .06, tilt), -.42 + Math.sin(t * .32) * .30, 0], tilt: .30, cap: [.50, .66] },
    kumiko: { ext: [1.12, 1.02], oy: .035, rot: t => [.05, -.42 + Math.sin(t * .30) * .26, 0], tilt: .30, cap: [.55, .84] },
    ogi: { ext: [.92, .92], rot: (t, P) => [-.06, -.30 + P * .22 + Math.sin(t * .3) * .05, 0], tilt: .16, foot: 1.03, cap: [.72, .60] },
    kitsune: { ext: [.84, 1.05], oy: -.03, rot: t => [.03, -.24 + Math.sin(t * .42) * .36, Math.sin(t * .5) * .03], tilt: .35, foot: 1.06, cap: [.45, .92] },
    taiko: { ext: [1.0, .94], oy: .17, rot: t => [.10, -.50 + Math.sin(t * .24) * .10, 0], tilt: .16, cap: [.55, .80] },
    karakuri: { ext: [1.24, 1.12], rot: t => [.05, -.38 + Math.sin(t * .3) * .24, 0], tilt: .26, cap: [.80, .88] },
    ryu: { ext: [1.10, 1.04], oy: 0, rot: t => [-.06, .16 + Math.sin(t * .3) * .16, 0], tilt: .25, foot: 1.02, cap: [.60, .80] },
    garden: { ext: [1.28, 1.0], rot: () => [.62, 0, 0], tilt: .05, foot: .30, cap: [.55, .50] },
    katana: { ext: [1.42, 1.02], ox: -.30, oy: -.22, rot: t => [.06, -.10 + Math.sin(t * .3) * .10, -1.0], tilt: .14, foot: 1.05, cap: [.70, .72] },
    shinkansen: { ext: [.90, .62], ox: .30, oy: -.29, rot: t => [.13, -.36 + Math.sin(t * .2) * .03, 0], tilt: .08, foot: 1, cap: [.20, .60] },
    pagoda: { ext: [.90, 1.08], oy: -.065, rot: t => [.10, .46 + Math.sin(t * .2) * .30, 0], tilt: .2, cap: [.12, .96] },
    mizuhiki: { ext: [1.08, 1.04], oy: -.06, rot: t => [-.04, .22 + Math.sin(t * .4) * .30, 0], tilt: .3, foot: 1.05, cap: [.62, .78] },
    kendama: { ext: [1.18, 1.12], oy: -.13, rot: t => [.10, -.16 + Math.sin(t * .3) * .16, 0], tilt: .25, foot: 1.02, cap: [.30, .82] },
    maneki: { ext: [.80, 1.05], oy: .075, rot: t => [.05, .18 + Math.sin(t * .35) * .22, 0], tilt: .25, cap: [.55, .92] },
    wordmark: { ext: [1.03, .36], rot: t => [-.05, Math.sin(t * .4) * .08, 0], tilt: .16 }
  };
  const PITCH = {}; // spacing of the beads in each form, in its own units
  E.wheels.set(window.KZShapes().WHEELS.flatMap(w => [w.x, w.y, w.w]));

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
    const side = { }, sz = { lamp: 15000, gate: 52000, wagasa: 32000, wheel: 9000 };
    for (const k in sz) for (let l = 0; l < 3; l++) side[k + ':' + l] = Math.round(sz[k] / [1, 3, 8][l] / (mobile() ? 2.4 : 1));
    const queue = [...LAYERS.slice(early ? 1 : 0, 2), ...Object.keys(side), ...LAYERS.slice(2, 16)], count = n => side[n] || N, hw = navigator.hardwareConcurrency || 4;
    return new Promise(done => {
      let left = queue.length + (early ? 1 : 0); const got = (name, r) => { if (side[name]) E.prop(name, r); else { PITCH[name] = r.d; E.upload(name, r); } if (name === 'kabuto') begin(); if (!--left) done(); };
      let url; try { url = workerURL(); } catch (e) { }
      const local = () => { const K = window.KZShapes(), step = () => { const n = queue.shift(); if (!n) return; got(n, K.build(n.split(':')[0], count(n), masks)); setTimeout(step, 30); }; step(); };
      const rest = () => {
      if (!url || !window.Worker) return local();
      for (let i = 0; i < clamp(hw - 2, 1, 4); i++) {
        const w = new Worker(url), next = () => { const name = queue.shift(); if (name) w.postMessage({ name, n: count(name), masks }); else w.terminate(); };
        w.onmessage = e => { if (!e.data) return; got(e.data.name, e.data.r); next(); }; w.onerror = e => { console.error('form worker', e.message); }; next();
      }
      };
      if (early) early.then(r => { got('kabuto', r || window.KZShapes().build('kabuto', N, masks)); rest(); }); else rest(); // the helmet first, with nothing competing
    });
  };

  /* the wall of words: ordinary sentences, every letter laid in beads */
  const LINE = "So let's begin with one percent.";
  const TEXT = ["Nobody notices the first improvement. A label that finally makes sense. A page that opens before you have finished the thought. You fix it, you ship it, and nothing seems to happen.", "Then you do it again.", "The trouble with big plans is that they need a big day. The big day moves. People wait for it, and while they wait the thing that is already live goes on being a little bit wrong for everybody who uses it.", "Small changes do not need permission from the future. You can make one before lunch. If it helps, keep it. If it does not, you have lost a morning and learned something no meeting would have told you.", "A craftsman sweeps the workshop at the end of the day. It is not the work, and the work depends on it.", "Look at where people hesitate. Go and stand there. Most of what you need to know is in the pause before the click.", "One percent is almost nothing. That is the point. Almost nothing is something you can do today, and again tomorrow, when you are tired and it is raining and there are eleven other things to do.", "Finished is a feeling. It passes. What stays is the habit of looking at your own work and asking what would make it slightly kinder, slightly faster, slightly more true.", "Keep the parts that work. Mend the parts that broke and let the mend show. A repaired bowl holds the same tea."];
  const buildWall = () => {
    const M = mobile(), W = Math.max(innerWidth, 900) * 1.06, H = innerHeight * 1.10, Q = 2, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = Math.ceil(W * Q); c.height = Math.ceil(H * Q);
    const fs = 25, lh = 38, big = M ? Math.min(innerWidth * .88 / 15.2, 62) : Math.min(innerWidth * .80 / 15.2, 84), rows = Math.floor(H / lh / 2), clear = Math.ceil((big * .72) / lh + .15);
    x.setTransform(Q, 0, 0, Q, W / 2 * Q, H / 2 * Q); x.textBaseline = 'middle'; if ('letterSpacing' in x) x.letterSpacing = '-0.02em'; x.font = `600 ${fs}px Schibsted`; x.fillStyle = '#00ff00';
    const words = TEXT.join('   ').split(' '); let wi = 0;
    for (let r = -rows; r <= rows; r++) { if (Math.abs(r) < clear) continue; let ln = ''; while (x.measureText(ln).width < W + 220) ln += (words[wi++ % words.length] || '·') + ' '; x.fillText(ln, -W / 2 - ((r * 137) % 180 + 180) % 180, r * lh); }
    if ('letterSpacing' in x) x.letterSpacing = '-0.04em'; x.font = `800 ${big}px Schibsted`; x.fillStyle = '#ff0000'; x.textAlign = 'center'; const two = M ? ["So let's begin", 'with one percent.'] : [LINE]; if (M) x.font = `800 ${innerWidth * .098}px Schibsted`; two.forEach((l, i) => x.fillText(l, 0, (i - (two.length - 1) / 2) * innerWidth * .105));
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
    VW = root.clientWidth; VH = innerHeight; U = clamp(VH / 900, .62, 1.6); const M = mobile(); RW = M ? VW * .56 : Math.min(VW * .44, VH * .98); GAP = 2150 * U; TRAVEL = REDUCED ? .5 : 1.4;
    let y = 0;
    STOPS.forEach((s, i) => {
      s.i = i; s.D = i * GAP; s.F = REDUCED ? (i ? 0 : 1) : s.film; s.hold = s.F + s.read; if (i) y += TRAVEL * VH; s.a = y; y += s.hold * VH; s.b = y; Z[s.id] = { top: s.a, h: s.hold * VH + VH };
      const use = RW * 1.9, st = M && s.side !== 'poster' && s.side !== 'screen' ? 'stack' : s.side; s.lay = st;
      if (st === 'poster') { s.w = VW; s.cx = 0; } else if (st === 'stack') { s.w = VW - 20; s.cx = 0; } else if (st === 'wide') { s.w = Math.min(use, 1240); s.cx = 0; }
      else if (st !== 'screen') { s.w = Math.round(use * (s.id === 'services' || s.id === 'questions' || s.id === 'steps' ? .54 : .50)); s.cx = (st === 'L' ? -1 : 1) * (use - s.w) / 2; s.fw = use * .46; s.fx = (st === 'L' ? 1 : -1) * (use - s.fw) / 2; }
      if (s.w) { s.el.style.width = s.w + 'px'; s.h = s.el.offsetHeight; }
    });
    $('#track').style.height = Math.round(y + VH) + 'px';
    const R = E.road; R.u = U; R.wide = RW + 3600 * U; R.span = [-2700 * U, 9700 * U]; R.lamp = GAP / 3; R.tick = (STOPS.length - 1) * GAP / 36.5; R.n = STOPS.length;
    STOPS.forEach((s, i) => { R.sec.set(s.c, i * 3); R.mat.set(s.mat, i * 4); const a = i ? s.D - 590 * U : -99999; R.secB.set([a, s.D + 700 * U, 300 * U, s.light], i * 4); });
  }
  if (window.ResizeObserver) { const ro = new ResizeObserver(es => es.forEach(e => { const s = STOPS.find(q => q.el === e.target); if (s && s.w) s.h = s.el.offsetHeight; })); STOPS.forEach(s => ro.observe(s.el)); }

  /* ================= the side profile of the road =================
     To be read, it is steep near the viewer and curls up towards the horizon. For the pictures it unrolls into a plain. */
  const PN = E.PN, prof = new Float32Array(PN * 4); let Y0 = 0, tilt = 0, cine = 0;
  let ride = 0, wave = 0, phase = 0; // the lift of the ride right now, and the wave running along the road
  const lean = s => (mix(.98, mix(.10, .90, cine), ease(span(s, 850 * U, 5600 * U))) + ride * .16 * Math.sin(clamp((s + 300 * U) / (2600 * U), -.3, 2) * Math.PI) + wave * Math.sin(s / (560 * U) - phase) * ease(span(s, 200 * U, 1900 * U))) * tilt; // angle away from the screen plane
  function shape() {
    const [s0, len] = E.road.span, ds = len / (PN - 1), i0 = Math.round(-s0 / ds); Y0 = -VH * (mix(.36, mobile() ? .435 : .375, tilt) + ride * .02);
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
  function paint() { // names of the stretches and the day numbers, one atlas
    const c = document.createElement('canvas'); c.width = c.height = 2048; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 2048, 2048); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    STOPS.forEach((s, i) => { if (!s.word) return; x.font = '800 172px Schibsted'; if ('letterSpacing' in x) x.letterSpacing = '-0.04em'; const w = x.measureText(s.word).width; x.save(); x.beginPath(); x.rect(0, i * 150, 2048, 150); x.clip(); x.translate(1024, i * 150 + 127); x.scale(Math.min(2.6, 1980 / w), 1); x.fillText(s.word, 0, 0); x.restore(); });
    if ('letterSpacing' in x) x.letterSpacing = '0px'; x.font = '600 46px Schibsted'; for (let n = 0; n < 40; n++) x.fillText(String(n * 10), (n % 10 + .5) * 200, 1700 + Math.floor(n / 10) * 60 + 47);
    E.decal(c);
  }
  const stand = () => { // what is beside the road right now, nearest things in most detail
    const L = E.stand; L.length = 0; if (tilt < .03 || E.road.fade < .02) return; const s0 = -2300 * U, s1 = 6300 * U, eye = E.cam.eye, spin = REDUCED ? 0 : E.time, G = E.road.lamp;
    const put = (name, x, D, h, k, turn) => { const s = D - S; if (s < s0 || s > s1) return; const q = road(s), p = 1500 * E.cam.z / Math.max(120, Math.hypot(x + q.x - eye[0], q.y - eye[1], q.z - eye[2])); L.push({ name, at: [x, s, h, k], turn, lod: p > .80 ? 0 : p > .44 ? 1 : 2 }); };
    for (let k = Math.ceil((S + s0) / G); k <= (S + s1) / G; k++) for (const e of [-1, 1]) {
      const D = k * G, od = ((k % 3) + 3) % 3; put('lamp', e * (RW + 170 * U), D, 0, 96 * U, [0, 0, .3 * e, 0]);
      if (od !== 1) put('wagasa', e * (RW + (od ? 330 : 400) * U), D + G * .5, 118 * U, 150 * U, [spin * .25 * e + S * .0016 * e, 1.12, -.35 * e, 0]);
      else for (let j = 0; j < 3; j++) put('wheel', e * (RW + (250 + j * 105) * U), D + G * (.36 + j * .13), (150 + j * 34) * U, 62 * U, [-(spin * 1.1 + S * .011) - j, 0, -.22 * e, 1]);
    }
    for (let i = 0; i < STOPS.length - 1; i++) if (i !== 9 && i !== 10) put('gate', 0, (i + .5) * GAP, RW * .74, RW * 1.27, [(i % 2 ? 1 : -1) * (spin * .12 + S * .0009), 0, 0, 1]);
  };

  /* ================= input ================= */
  const mouse = { x: -9999, y: -9999, px: 0, py: 0, vx: 0, vy: 0, down: 0, tx: 0, ty: 0, speed: 0, live: false };
  addEventListener('pointermove', e => { if (!mouse.live) { mouse.px = e.clientX; mouse.py = e.clientY; } mouse.live = true; mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
  addEventListener('pointerdown', e => { mouse.x = mouse.px = e.clientX; mouse.y = mouse.py = e.clientY; mouse.live = true; if (e.target.closest('a,button,summary,.near:not(.poster)')) return; mouse.down = 1; E.shock = [e.clientX - VW / 2, VH / 2 - e.clientY, 0, 1]; sound.hit(.5); ripple(e.clientX - VW / 2, VH / 2 - e.clientY, 1); }, { passive: true });
  const ripple = (mx, my, a) => { if (tilt < .3) return; let best = 1e9, bs = 0, bk = 1; for (let s = E.road.span[0]; s < 4200 * U; s += 24) { const q = road(s), c = toScreen(q.x, q.y, q.z), k = c[2], d = Math.abs(VH / 2 - c[1] - my); if (d < best) { best = d; bs = s; bk = k; } } E.pulse(mx / bk, S + bs, a); };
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
    return { toggle() { if (!ac) start(); ac.resume(); on = !on; master.gain.linearRampToValueAtTime(on ? .5 : 0, ac.currentTime + .4); return on; }, hit(v) { pluck(scale[0] / 2, v * .6); }, drum(v) { if (!on) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(128, t); o.frequency.exponentialRampToValueAtTime(54, t + .16); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + .7); o.connect(g).connect(master); o.start(t); o.stop(t + .75); }, form(i) { pluck(scale[i % 8], .26); setTimeout(() => pluck(scale[(i + 2) % 8] * 2, .10), 130); }, cut() { if (!on) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(82, t); o.frequency.exponentialRampToValueAtTime(38, t + .5); g.gain.setValueAtTime(.42, t); g.gain.exponentialRampToValueAtTime(.0001, t + 1.3); o.connect(g).connect(master); o.start(t); o.stop(t + 1.35); }, wind(v) { if (on) wind.gain.setTargetAtTime(.10 + v * .9, ac.currentTime, .2); } };
  })();
  $('#sound').onclick = e => { const on = sound.toggle(); e.currentTarget.setAttribute('aria-pressed', on); if (on) sound.form(2); };

  /* ================= the frame loop ================= */
  let introT = -1, last = 0, y = scrollY, vel = 0, forms = 0, lastForm = null, hud = '', S = 0, noteK = '', landed = '', beat = -1;
  const cur = $('#cursor'), fcta = $('#finalCta'), call = $('#call'), dock = $('#dock'), linesEl = $('#lines'), paths = $$('path', linesEl), dot = $('circle', linesEl), where = [$('#where b'), $('#where span')];
  const smooth = { p: 0, part: 0, curve: 0, draw: 0, ken: 0, fin: 0, word: 0, ride: 0, vel: 0, bend: 0, dip: 0, quake: 0, film: 0, air: 0, one: 0, sun: 0, mx: 0, my: 0, call: 0, line: 0 };
  const begin = () => { if (introT < 0) { introT = E.time; $('#load').classList.add('off'); setTimeout(E.learn, 60); } };
  const stopD = id => STOPS.find(s => s.id === id).D;

  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  // a page box whose top-left corner sits at (x, y) in a parent whose y points up
  const flip = (x, yy, z) => new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, x, yy, z, 1]);
  const snap = m => { const u = E.dpr; m[12] = Math.round((m[12] + VW / 2) * u) / u - VW / 2; m[13] = VH / 2 - Math.round((VH / 2 - m[13]) * u) / u; return m; }; // sit exactly on the pixel grid
  /* where a scene's form stands: s along the road, x across it, and the box it has to fit */
  const spot = C => {
    const M = mobile(); if (C.lay === 'poster') return { x: 0, sp: 240 * U, w: M ? VW * .96 : RW * 1.6, h: VH * (M ? .50 : .64) };
    if (C.lay === 'L' || C.lay === 'R') return { x: C.fx, sp: 150 * U, w: C.fw, h: Math.min(VH * .66, C.fw * 1.22) };
    const top = C.h * (C.fit || 1), sp = Math.min(top / .62 + 40, 1500 * U), q0 = road(sp), k = 1500 / Math.max(300, 1500 - q0.z); return { x: 0, sp, w: Math.min(VW * .90, RW * 1.7) / k, h: clamp((VH / 2 - 64) / k - Math.max(q0.y, (Y0 + top) / k), 90 + cine * VH * .25, VH * .7) };
  };
  // its middle, its size and the road under it. Facing the reader it leans back a little; for the pictures it stands up straight
  const formBox = (C, name) => {
    const c = POSE[name], o = spot(C), q = road(C.D - S + o.sp), s = Math.min(o.w / 2 / c.ext[0], o.h / 2 / c.ext[1]), th = (Math.PI / 2 - q.a) * cine, h = c.ext[1] * s * (c.foot || .985), base = [o.x + q.x, q.y, q.z];
    return { s, th, base, c: [base[0], base[1] + Math.cos(th) * h, base[2] + Math.sin(th) * h], n: [0, q.ny, q.nz], T: [0, q.nz, -q.ny], eh: c.ext[1] * s, ew: c.ext[0] * s, x: o.x, D: C.D + o.sp, r: Math.min(o.w, o.h * 1.3) * .5 };
  };
  const place = (name, b, P, k) => {
    const c = POSE[name], s = b.s * (k || 1), q = c.rot(REDUCED ? 1.2 : E.time, P), ct = Math.cos(b.th), st = Math.sin(b.th), M = E.compose((c.ox || 0) * s, (c.oy || 0) * s, 0, s, q[0] + smooth.my * c.tilt * .6, q[1] + smooth.mx * c.tilt, q[2]);
    return { name, M: mul(new Float32Array([1, 0, 0, 0, 0, ct, st, 0, 0, -st, ct, 0, b.c[0], b.c[1], b.c[2], 1]), M), P, size: s * (PITCH[name] || .01) * 1.80, box: [...b.c, b.ew, b.eh, c.cap || [.42, .78]] };
  };

  /* ================= the camera =================
     A rig is an eye, a direction (quaternion) and a lens. READ is the plain view in which text sits square on the screen. */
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
  const qdot = (a, b) => a.q[0] * b.q[0] + a.q[1] * b.q[1] + a.q[2] * b.q[2] + a.q[3] * b.q[3];
  const blend = (a, b, k) => { if (k <= 0) return a; if (k >= 1) return b; const s = qdot(a, b) < 0 ? -1 : 1, q = a.q.map((v, i) => mix(v, b.q[i] * s, k)), l = Math.hypot(...q); return { e: a.e.map((v, i) => mix(v, b.e[i], k)), q: q.map(v => v / l), z: a.z * Math.pow(b.z / a.z, k) }; };
  const val = (v, u, d) => v === undefined ? d : typeof v === 'number' ? v : mix(v[0], v[1], u);
  const orbit = (b, o, u) => { // round a form
    const M = mobile(), as = VW / VH, az = val(o.az, u, 0) * (M ? .5 : 1) * RAD, el = val(o.el, u, 8) * RAD, z = val(o.z, u, 1), H = Math.max(b.eh, b.ew / as * 1.04) * 2, r = val(o.r, u, 1) * (M ? 1.12 : 1), hi = r * H, d = hi * 1500 * z / VH, ca = Math.cos(az), sa = Math.sin(az);
    let g = add(b.c, b.n, val(o.aim, u, 0) * b.eh + val(o.ty, u, 0) * hi); g = add(g, add([ca, 0, 0], b.T, sa), (M ? 0 : val(o.tx, u, 0)) * hi * as);
    let e = add(add(add(g, [1, 0, 0], sa * Math.cos(el) * d), b.T, -ca * Math.cos(el) * d), b.n, Math.sin(el) * d); const h = dot3(add(e, b.base, -1), b.n); if (h < 34 * U) e = add(e, b.n, 34 * U - h); // never under the road
    return look(e, g, b.n, val(o.roll, u, 0) * RAD, z);
  };
  const on = (x, h, s) => { const q = road(s); return [x + q.x, q.y + q.ny * h, q.z + q.nz * h]; }; // a point h above the road
  // ways of travelling: eye x, height, distance · looking at x, height, distance · lens · roll. From → to
  const FLY = {
    low: [[.55, 170, -760, -.1, 250, 1500, .56, 7], [-.15, 260, -720, .05, 240, 900, .62, -3]], crane: [[0, 980, -900, 0, 40, 700, .72, 0], [.15, 330, -760, 0, 220, 800, .66, 4]],
    side: [[-.98, 140, -620, .25, 300, 1300, .52, -9], [-.25, 300, -780, 0, 260, 800, .64, 0]], fast: [[-.3, 74, -520, 0, 190, 1600, .40, -10], [.1, 130, -640, 0, 220, 800, .48, 5]]
  };
  const flyRig = (k, t, sg) => { const [a, b] = FLY[k || 'low'], u = ease(t), g = a.map((v, i) => mix(v, b[i], u)), h = g[1] + Math.sin(t * Math.PI) * 60, up = road(0); return look(on(g[0] * sg * RW, h * U, g[2] * U), on(g[3] * sg * RW, g[4] * U, g[5] * U), [0, up.ny, up.nz], g[7] * sg * RAD * (.4 + .6 * Math.sin(Math.min(1, t * 1.1) * Math.PI)), g[6]); };
  const shotAt = (s, fp) => { let k = 0; while (k < s.shots.length - 1 && fp >= s.shots[k + 1][0]) k++; const [a, b, , o] = s.shots[k], u = span(fp, a, b), n = s.id === 'services' ? $('button', rows[k]).dataset.shape : s.form; return { rig: orbit(formBox(s, n), o, mix(u, ease(u), .5)), k, u, o, form: n }; };
  const setCam = c => { const [r, u, b] = axes(c.q), e = c.e, z = c.z; E.cam.V.set([r[0] * z, u[0] * z, b[0], 0, r[1] * z, u[1] * z, b[1], 0, r[2] * z, u[2] * z, b[2], 0, -dot3(r, e) * z, -dot3(u, e) * z, 1500 - dot3(b, e), 1]); E.cam.Ri.set([...r, ...u, ...b]); E.cam.eye = e; E.cam.z = z; };
  // is there a cut between these two pictures? A key is [stop, shot]; shot -1 is the flight that leads to that stop
  const isCut = (a, b) => { if (!a || !b) return 0; if (b[0] < a[0] || (b[0] === a[0] && b[1] < a[1])) [a, b] = [b, a]; const s = STOPS[b[0]]; return a[0] === b[0] && b[1] === a[1] + 1 && s.shots ? s.shots[b[1]][2] : 0; };
  let live = null, camKey = null; const trail = [], one = [0, 0, 0];
  const subEl = $('#sub'), sub = { say: '', tag: '' }, dayOf = D => Math.round(D / ((STOPS.length - 1) * GAP) * 365); let dayWas = -1;

  function frame(ms) {
    requestAnimationFrame(frame);
    const now = ms / 1000, raw = now - last; last = now; if (raw <= 0) return; const dt = Math.min(raw, .06);
    if (lenis) lenis.raf(ms);
    const ny = scrollY; vel = mix(vel, (ny - y) / Math.max(dt, .008), .2); y = ny;
    const f = (k, v, r) => (smooth[k] += (v - smooth[k]) * (REDUCED ? 1 : 1 - Math.exp(-dt * (r || 9))));
    const it = introT < 0 ? 0 : E.time - introT, M = mobile();

    if (playing && introT >= 0) { // plays at the pace of the pictures, and of somebody reading
      const s = STOPS[at], words = s.read ? s.words || (s.words = s.el.innerText.split(/\s+/).length) : 0, inRead = s.F && s.read && y > s.a + s.F * VH && y < s.b; playY += dt * VH * (inRead ? s.read / clamp(words / 3.6, 4.5, 13) : s.id === 'start' ? .42 : y < STOPS[0].b ? .34 : .40);
      if (playY >= endY()) { playY = endY(); play(false); } lenis ? lenis.scrollTo(playY, { immediate: true }) : scrollTo(0, playY);
    }

    /* --- where in the film are we? In a scene the road stands still; between scenes we fly --- */
    let i = 0; while (i < STOPS.length - 1 && y >= STOPS[i + 1].a) i++;
    const A = STOPS[i], B = STOPS[i + 1], p = clamp((y - A.a) / (A.b - A.a), 0, 1), t = B ? clamp((y - A.b) / (B.a - A.b), 0, 1) : 0, wob = 16 * U, w0 = i ? wob : 0;
    if (REDUCED) S = (B && t > .5 ? B : A).D; else S = A.D + mix(-w0, wob, p) + (B ? (B.D - A.D - 2 * wob) * mix(t, ease(t), .72) : 0);
    at = t > (REDUCED ? .5 : A.id === 'start' ? .30 : .10) ? i + 1 : i; const C = STOPS[at], F = A.F / A.hold, fp = F ? clamp(p / F, 0, 1) : 1, rp = F < 1 ? clamp((p - F) / (1 - F), 0, 1) : 0;

    /* --- cine: 1 while pictures tell the story, 0 while there is something to read --- */
    const inFin = A.id === 'start', pre = B && B.id === 'start' ? t : 0, out = inFin ? t : 0, set0 = A.settle || .80, fin = f('fin', inFin ? p : i > 10 ? 1 : 0, 12), pF = span(fin, .50, .66), go = REDUCED ? 0 : 1;
    cine = REDUCED ? (at ? 0 : 1) : inFin ? (out > .30 ? 1 : 0) : t > 0 ? (A.read ? ease(span(t, 0, .26)) : 1) * (pre ? 1 - ease(span(pre, .30, .55)) : 1) : A.read ? 1 - ease(span(fp, set0, 1)) : 1;
    tilt = REDUCED ? (C.id === 'start' ? 0 : 1) : pre ? 1 - ease(span(pre, .55, 1)) : inFin ? (out > 0 ? 1 : 0) : 1;
    const hop = (B && !inFin && !pre ? Math.sin(Math.PI * t) : 0) * go, dir = k => k % 2 ? -1 : 1, quakeOn = A.id === 'longview' && t === 0 && fp < .62 ? 1 - span(fp, .46, .62) : 0;
    f('vel', clamp(Math.abs(vel) / 5200, 0, 1) * go, 5); f('ride', hop * (.35 + .65 * smooth.vel), 7); f('quake', quakeOn * go, 6); ride = smooth.ride; wave = smooth.vel * .10 * (B ? 1 : .4) + smooth.quake * .030; phase = E.time * 4.2 * go; f('bend', mix(dir(i), dir(i + 1), ease(t)) * (13 + 26 * hop) * U, 6);
    const R = E.road; R.near = mix(700, 40, cine); R.bend = [smooth.bend * tilt * go, 700 * U]; R.vel = Math.max(smooth.vel, C.id === 'momentum' ? cine * .5 : 0); E.jolt = Math.max(smooth.vel, smooth.quake * .75); E.still = REDUCED; R.S = S; R.tilt = tilt; R.rw = mix(VW * .5 + 90, RW, tilt);
    { const sw = Math.sin(S / GAP * .9), a = [-.50 + .26 * sw, .66, .58], b = [-.50, .22, .84]; E.sun = a.map((v, k) => mix(v, b[k], cine * tilt)); }
    R.fade = REDUCED ? (C.id === 'start' && p > .5 ? 0 : 1) : inFin ? (out > 0 ? ease(span(out, .32, .62)) : 1 - pF) : 1;
    shape(); f('mx', mouse.tx, 3.5); f('my', mouse.ty, 3.5);

    /* --- which shot, and where is the camera? --- */
    let rig = READ, shot = null, key = [i, 0], focus = null; const fly = inFin && out <= .30;
    if (REDUCED) { if (!at) rig = shotAt(STOPS[0], .5 * STOPS[0].shots[0][1]).rig; }
    else {
      const arc = () => { const a = (rp - .5) * .075 * (A.lay === 'L' ? 1 : -1); return look([Math.sin(a) * 1500, 0, Math.cos(a) * 1500], [0, 0, 0], [0, 1, 0], 0, 1); }; // even while you read it never quite stops
      if (t > 0 && !fly) {
        const way = flyRig(B.fly, t, dir(i)); key = [i + 1, -1]; rig = blend(!A.shots ? way : A.read ? arc() : shotAt(A, 1).rig, way, ease(span(t, 0, .32)));
        if (B.shots && !B.shots[0][2]) rig = blend(rig, shotAt(B, 0).rig, ease(span(t, .62, 1))); if (pre) rig = blend(rig, READ, ease(span(pre, .30, .55)));
        if (!pre) focus = t > .10 ? formBox(B, B.form) : A.shots ? formBox(A, shotAt(A, 1).form) : null;
      } else if (A.shots) { shot = shotAt(A, fp); key = [i, shot.k]; rig = cine < 1 ? blend(arc(), shot.rig, cine) : shot.rig; focus = formBox(A, shot.form); }
      // a hand on the camera, and the ground it stands on
      const q = smooth.quake, am = (.0016 + .0060 * smooth.vel) * cine + .010 * q, w = E.time, sway = (a, b, c) => Math.sin(w * a) * .5 + Math.sin(w * b + 1.7) * .3 + Math.sin(w * c + 4.1) * .2;
      if (am > 0) { const x2 = sway(1.1, 2.3, 9 + q * 24) * am / 2, y2 = sway(.9, 2.9, 11 + q * 27) * am / 2, z2 = sway(.7, 1.9, 8 + q * 21) * am * .35, [x1, y1, z1, w1] = rig.q, n = [w1 * x2 + x1 + y1 * z2 - z1 * y2, w1 * y2 - x1 * z2 + y1 + z1 * x2, w1 * z2 + x1 * y2 - y1 * x2 + z1, w1 - x1 * x2 - y1 * y2 - z1 * z2], l = Math.hypot(...n); rig = { e: rig.e, q: n.map(v => v / l), z: rig.z }; }
    }
    // a cut is a cut: no gliding across it, just the blink of a shutter
    if (!camKey || key[0] !== camKey[0] || key[1] !== camKey[1]) { if (live && !REDUCED && (isCut(camKey, key) || (inFin && !fly))) { live = null; smooth.dip = 1; sound.cut(); } camKey = key; }
    live = !live || REDUCED || cine < .02 ? rig : blend(live, rig, 1 - Math.exp(-dt * 16)); setCam(live); f('dip', 0, 13);
    const K = E.cam; K.film = f('film', cine * tilt, 8); K.dip = REDUCED ? 0 : smooth.dip * .92; K.ap = REDUCED ? 0 : cine * tilt * (shot ? shot.o.ap || (val(shot.o.r, shot.u) < .8 ? 7.5 : 7) : 5); K.focus = focus ? clamp(-dot3(add(focus.c, live.e, -1), axes(live.q)[2]) - Math.min(focus.ew, focus.eh) * .35, 90, 5200) : 1500;

    /* --- the light and the air of the day --- */
    {
      const m = E.mood, a = MOODS[i], b = MOODS[i + 1] || a, u = ease(span(t, .12, .88)), l = k => a[k].map((v, q) => mix(v, b[k][q], u)); for (const k of ['fog', 'top', 'sun', 'key', 'amb', 'rim']) m[k] = l(k); m.stars = mix(a.stars, b.stars, u);
      if (tilt < .999) { m.key = m.key.map((v, q) => mix([1.10, 1.04, .95][q], v, tilt)); m.amb = m.amb.map(v => mix(1, v, tilt)); }
      m.key = m.key.map(v => v * mix(1, .84, cine)); // a camera is set for the highlights
      const q = road(0), n = m.up = [0, q.ny, q.nz], T3 = [0, q.nz, -q.ny], d = l('disc'), az = d[0] * RAD, el = d[1] * RAD; m.disc = [Math.sin(az) * Math.cos(el), 0, 0].map((x, k) => x + T3[k] * Math.cos(az) * Math.cos(el) + n[k] * Math.sin(el)).concat(d[2]);
      const storm = (i === 6 ? 1 - span(t, .2, .6) : i === 5 ? span(t, .5, .9) : 0) * go, w = E.time * .37, bolt = w % 1; m.flash = storm * (Math.floor(w) % 3 === 1 ? 1 : .45) * (Math.exp(-bolt * 26) + .7 * Math.exp(-Math.abs(bolt - .09) * 60)); if (m.flash > .02) m.key = m.key.map(v => v + m.flash * .5);
      const nm = (t > .5 ? b : a).air, an = AIR[nm], G = E.air; G.fade = f('air', REDUCED || !an ? 0 : a.air === b.air ? 1 : clamp(Math.abs(t - .5) * 5, 0, 1), 9) * mix(.55, 1, cine); G.box = 2600 * U;
      if (an && G.key !== nm) { G.key = nm; G.a.set(an[0].map(v => v * U)); G.b.set(an[1]); G.b[3] *= U; G.c = an[2]; G.d = an[3]; G.n = Math.round(an[4] * (M ? .45 : 1)); }
    }

    /* --- slabs: they rise out of the road when it is time to read, and sink again when you go --- */
    E.slabs.length = 0;
    for (const s of STOPS) {
      if (s.lay === 'screen') continue; const el = s.el, d = s.D - S;
      if (s.lay === 'poster') { const o = REDUCED ? +(at === 0) : +((A === s ? 1 - span(p * s.hold, .22, .62) : 0) * span(it, .5, 1.3)).toFixed(3); if (s.on !== o) { s.on = o; s.near = o > .4; el.style.opacity = o; el.classList.toggle('near', s.near); el.style.transform = `translate(${-VW / 2}px,${-VH / 2}px)`; } continue; }
      const up = s.up = introT < 0 ? 0 : REDUCED ? +(s === C) : s !== A ? 0 : t > 0 ? 1 - ease(span(t, .02, .22)) : ease(span(fp, set0 + (1 - set0) * .12, 1)); s.live = up > .004 && R.fade > .02;
      // sunk out of sight, but still there for the Tab key, screen readers and find in page
      if (!s.live) { if (s.on !== 0) { s.on = 0; s.near = false; el.style.opacity = 0; el.style.clipPath = ''; el.classList.remove('near'); } continue; }
      const q = road(d), T = 26 * U, room = VH * (.5 + (M ? .435 : .375)) - (M ? 62 : 74), fit = clamp(room / s.h, M ? .8 : .72, 1), over = Math.max(0, s.h * fit - room), pan = over * (1 - (t > 0 ? 1 : span(rp, .15, .8))), lift = T * .4, yaw = (s.lay === 'L' ? .055 : s.lay === 'R' ? -.055 : 0) + smooth.mx * .035, under = (s.h + 30) * (1 - up); s.fit = fit;
      s.M = mul(E.compose(s.cx + q.x, q.y + q.ny * lift - pan, q.z + q.nz * lift, fit, -(.13 - smooth.my * .03), yaw, 0), new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -under, 0, 1]));
      const m = mul(E.cam.V, mul(s.M, flip(-s.w / 2, s.h, .5))); // now in page coordinates, y down inside the box
      el.style.transform = `matrix3d(${m[0].toFixed(5)},${(-m[1]).toFixed(5)},${m[2].toFixed(5)},0,${m[4].toFixed(5)},${(-m[5]).toFixed(5)},${m[6].toFixed(5)},0,${m[8].toFixed(5)},${(-m[9]).toFixed(5)},${m[10].toFixed(5)},0,${m[12].toFixed(2)},${(-m[13]).toFixed(2)},${m[14].toFixed(2)},1)`;
      el.style.clipPath = up > .999 ? '' : `inset(0 0 ${Math.max(0, under - 4).toFixed(1)}px 0)`; if (s.on !== 1) { s.on = 1; el.style.opacity = 1; if (!REDUCED) E.pulse(s.cx, S, .7); }
      const near = up > .9; if (s.near !== near) { s.near = near; el.classList.toggle('near', near); }
      const dk = s.inky; E.slabs.push({ M: s.M, r: [-s.w / 2, 0, s.w, s.h], t: T * 1.5, top: dk ? [.078, .078, .080] : [.988, .988, .984], side: dk ? [.20, .20, .21] : [.80, .79, .77], line: dk ? [.62, .62, .60] : [.42, .41, .41] });
    }

    /* --- progress inside the scenes --- */
    const inn = (id, a, b, v) => A.id === id ? span(v === undefined ? p : v, a, b) : S > stopD(id) ? 1 : 0;
    const cq = REDUCED ? 1 : inn('curve', .04, .80), cP = f('curve', cq, 10), day = Math.round(cq * 365);
    if (C.id === 'curve' && C.day !== day) { C.day = day; $('[data-times]').textContent = Math.pow(1.01, day).toFixed(2) + '×'; $('[data-day]').textContent = `Day ${day} of 365`; $('.bar').style.setProperty('--p', (day / 3.65).toFixed(1) + '%'); }
    const si = hover >= 0 && cine < .5 ? hover : A.id === 'services' && shot && cine > .5 ? shot.k : Math.min(4, Math.floor(inn('services', 0, 1, rp) * 5)); if (si !== active) { active = si; rows.forEach((q, k) => q.classList.toggle('on', k === si)); }
    const stp = inn('steps', 0, 1, rp), sk = Math.min(2, Math.floor(stp * 3)); if (!steps[sk].classList.contains('on')) steps.forEach((q, k) => q.classList.toggle('on', k === sk));

    /* --- which form, and where does it stand? --- */
    let T = null, stag = .62, turb = 1, pad = null, bx = null;
    if (C.id === 'start' || (inFin && out < .30)) {
      if (fin < .50 && !out) { const zoom = mix(M ? 1.5 : 2.35, 1, ease(span(fin, .10, .40))); T = { name: 'wall', M: E.compose(smooth.mx * -10, smooth.my * 10 - (pre ? 1 - ease(span(pre, .5, 1)) : 0) * VH * .5, 0, zoom, 0, 0, 0), P: span(fin, 0, .34) * 1.15, size: zoom }; }
      else { const r = Math.min(VW * (M ? .62 : .44), VH * .62); T = { name: 'sun', M: E.compose(0, 0, 0, r, -smooth.my * .10, smooth.mx * .12, 0), P: f('sun', ease(span(fin, .56, .80)), 5), size: r * (PITCH.sun || .0043) * 1.85 }; stag = .5; }
      if (!E.ready[T.name]) T = null;
    } else if (introT >= 0) {
      const n = C.id === 'services' ? $('button', rows[active]).dataset.shape : C.form; let P = 1;
      const seq = REDUCED ? 99 : E.A.name === n ? E.since : 0; // seconds this form has been up
      if (n === 'ogi') P = cP; else if (n === 'kitsune') P = clamp((seq - .5) / 2.2, 0, 1.02); else if (n === 'katana') P = f('draw', ease(inn('arrive', .32, .56)), 9); else if (n === 'mizuhiki') P = clamp((seq - .3) / 2.8, 0, 1.02); else if (n === 'wordmark') P = f('word', 1.02, 1.1);
      else if (n === 'kendama') P = f('ken', span(stp, .24, .42) + span(stp, .58, .76), 8);
      else if (n === 'kabuto') P = f('part', C.i || REDUCED ? 0 : ease(span(p, .50, .82)), 8);
      if (E.ready[n]) { bx = formBox(C, n); pad = [bx.x, bx.D, bx.r]; T = place(n, bx, P, n === 'kabuto' ? mix(1, .84, ease(span(P, 0, .8))) : 1); }
    }
    if (C.id !== 'footer') smooth.word = 0;
    R.pad.fill(0); if (pad) R.pad.set([pad[0], pad[1], pad[2], span(E.since, .2, 1.1) * tilt], 0);
    const pr = road(pad ? pad[1] - S : 0), lightRoad = C.id === 'start' && !(T && T.name === 'sun');
    E.pad = { o: [pad ? pad[0] * mix(.35, 1, cine) + pr.x : 0, pr.y, pr.z], n: [0, pr.ny, pr.nz], r: Math.max(RW * 1.15, VH * .72), c: C.c };
    E.stag = REDUCED ? 0 : stag * (C.id === 'services' && cine > .5 ? .55 : 1); E.turb = REDUCED ? 0 : turb; E.k = REDUCED ? 400 : 40;
    E.target(T); const name = T ? T.name : null; if (name !== lastForm) { if (name) { forms++; $('#visits').textContent = forms; sound.form(LAYERS.indexOf(name)); } lastForm = name; if (REDUCED) E.snap = 1; }
    E.ink = lightRoad ? INKD : INKL;
    if (pad && !REDUCED) { if (landed !== name && E.since > .95) { landed = name; E.pulse(pad[0], pad[1], .8); } if (name === 'taiko' && E.since > 1) { const q = E.time * .62, b = (q % 1) * 8, k = Math.floor(q) * 5 + [0, 2, 4, 5, 6].filter(v => v <= b).length; if (k !== beat) { if (beat >= 0) { E.pulse(pad[0], pad[1], .6); sound.drum(.7); } beat = k; } } else beat = -1; } if (landed !== name) landed = '';
    E.dim = mix(E.dim, name === 'sun' ? mix(1.12, .92, ease(span(fin, .78, .90))) : 1, .2);

    /* --- the red bead: asleep in the helmet, then always a little ahead --- */
    {
      const w = E.time, q = E.one, atTop = A.id === 'top' && !t, hide = REDUCED || introT < 0 || at >= 10 || (atTop && p < .70); let g = [RW * .30 * Math.sin(S / (430 * U)), (46 + 150 * Math.abs(Math.sin(S / (300 * U)))) * U, 420 * U];
      if (bx) { // round the form when there is one, ahead on the road when there is not
        const a = w * .62, k = t > 0 ? t > .10 ? ease(span(t, .72, 1)) : 1 - ease(span(t, 0, .10)) : 1, wr = Math.max(bx.ew * 1.22, 120 * U), o = [bx.x + Math.cos(a) * wr, bx.eh * (1.05 + .55 * Math.sin(w * .83)) + 20 * U, bx.D - S + Math.sin(a) * wr * .8 - 20 * U]; if (C.lay === 'L') o[0] = Math.max(o[0], mix(C.cx + C.w / 2 + 34 * U, -9999, cine)); else if (C.lay === 'R') o[0] = Math.min(o[0], mix(C.cx - C.w / 2 - 34 * U, 9999, cine)); g = g.map((v, j) => mix(v, o[j], k)); // never in front of the words
        if (atTop) { const o2 = [bx.x, bx.eh * 1.9, bx.D - S], u = ease(span(p, .74, .92)); g = g.map((v, j) => mix(o2[j], v, u)); }
      }
      if (hide) { g.forEach((v, j) => { one[j] = v; }); trail.length = 0; } else { const e = 1 - Math.exp(-dt * 5.5); g.forEach((v, j) => { one[j] += (v - one[j]) * e; }); trail.unshift([one[0], one[1], S + one[2]]); if (trail.length > 48) trail.length = 48; }
      q.fade = f('one', hide ? 0 : 1, 7); q.n = trail.length; trail.forEach((v, j) => { const c = on(v[0], v[1], v[2] - S), near = Math.hypot(c[0] - live.e[0], c[1] - live.e[1], c[2] - live.e[2]) / live.z; q.data.set([...c, Math.min(34 * U, near * VH * .000028) * (j ? .44 * Math.pow(1 - j / 48, 1.3) : 1)], j * 4); }); q.at.set([one[0], S + one[2], one[1], q.fade]);
    }

    /* --- letterbox and subtitles --- */
    root.style.setProperty('--cine', (REDUCED ? 0 : K.film).toFixed(3)); K.first = (A.id === 'top' ? REDUCED ? 1 - at : 1 - span(p * A.hold, .22, .62) : 0) * (M ? -1 : 1); let say = '', tag = '', sv = 0;
    if (!REDUCED && introT >= 0) {
      if (t > 0 && B && !fly) { say = B.way; sv = Math.min(span(t, .20, .32), 1 - span(t, .80, .92)); }
      else if (shot) { const k = i ? shot.k : shot.k - 1, late = shot.k === A.shots.length - 1 && A.read; say = A.lines[k] || ''; if (i && !k) tag = 'Day ' + dayOf(A.D); sv = Math.min(span(shot.u, .02, .14), 1 - span(shot.u, late ? .50 : .88, late ? .66 : 1)); }
    }
    if (say !== sub.say || tag !== sub.tag) { sub.say = say; sub.tag = tag; $('span', subEl).textContent = say; $('small', subEl).textContent = tag; } subEl.style.opacity = say ? sv.toFixed(3) : 0; root.style.setProperty('--say', say ? sv.toFixed(3) : 0);

    /* --- pointer --- */
    if (mouse.live) { const vx = (mouse.x - mouse.px) / dt, vy = (mouse.y - mouse.py) / dt; mouse.vx = mix(mouse.vx, clamp(vx, -3000, 3000), .3); mouse.vy = mix(mouse.vy, clamp(vy, -3000, 3000), .3); mouse.px = mouse.x; mouse.py = mouse.y; mouse.tx = mouse.x / VW * 2 - 1; mouse.ty = mouse.y / VH * 2 - 1; } else { mouse.vx *= .9; mouse.vy *= .9; }
    mouse.speed = mix(mouse.speed, clamp(Math.hypot(mouse.vx, mouse.vy) / 900, 0, 1), .10);
    E.ptr = mouse.live ? [mouse.x - VW / 2, VH / 2 - mouse.y, mouse.vx, -mouse.vy] : [9999, 9999, 0, 0]; const wallish = name === 'wall' || name === 'sun';
    E.ptrF = REDUCED ? 0 : mouse.down ? 26000 : (wallish ? 1500 : 1900) + mouse.speed * 6500; E.ptrR = mouse.down ? 150 : 58 + mouse.speed * 34; E.ptrS = REDUCED ? 0 : Math.max(mouse.speed * .8, mouse.down * .9);
    cur.style.transform = `translate(${mouse.x}px,${mouse.y}px)`; cur.classList.toggle('down', !!mouse.down);
    sound.wind(clamp(Math.abs(vel) / 5000 + smooth.quake * .5 + (C.id === 'longview' ? .15 * cine : 0), 0, .8));

    /* --- frame: index, leader lines, label, dock --- */
    const showFinal = inFin && fin > .80 && out < .1; if (fcta.classList.contains('on') !== showFinal) fcta.classList.toggle('on', showFinal);
    if (hud !== at) { hud = at; STOPS.forEach(s => { if (s.link) s === C ? s.link.setAttribute('aria-current', 'true') : s.link.removeAttribute('aria-current'); }); where[0].textContent = C.name; }
    { const d = clamp(dayOf(t ? S : A.D), 0, 365); if (d !== dayWas) { dayWas = d; where[1].textContent = `Day ${d} of 365`; } }
    const paperish = (inFin && pF < .5 && !out) || pre > .86; root.style.setProperty('--nav', !paperish || !sheet.hidden ? '#fff' : '#1c1b1d'); root.style.setProperty('--bar', paperish ? '#f7f6f6' : inFin || cine > .5 ? 'transparent' : '#0b0b0c');
    index.classList.toggle('off', cine > .35 || pre > 0 || tilt < .6 || R.fade < .5); dock.classList.toggle('off', introT < 0 || (inFin && fin > .02 && out < .1));
    const settled = cine < .04 && t === 0 && tilt > .9 && R.fade > .9, desk = VW > 1180, inkMode = C.light ? 'normal' : 'difference'; if (linesEl.style.mixBlendMode !== inkMode) linesEl.style.mixBlendMode = inkMode;
    const cA = f('call', settled && T && T.box && !M && C.lay !== 'wide' && E.since > .7 ? 1 : 0, 8), lA = f('line', settled && desk && C.link && C.up > .98 ? 1 : 0, 8);
    if (T && T.box && cA > .01) { // the label and its line up to the form
      const b = T.box; if (noteK !== name) { noteK = name; $('b', call).textContent = CALLS[name][0]; $('span', call).textContent = CALLS[name][1]; call.w = call.offsetWidth; }
      const side = C.lay === 'R' ? -1 : 1, tp = toScreen(b[0] + side * b[3] * b[5][0], b[1] + b[4] * b[5][1], b[2]), lx = clamp(tp[0] + side * 40 - (side < 0 ? call.w : 0), desk ? 150 : 14, VW - call.w - 14), ly = Math.max(70, tp[1] - 74), jx = side < 0 ? lx + call.w - 12 : lx + 12;
      call.style.transform = `translate(${lx.toFixed(1)}px,${ly.toFixed(1)}px)`; paths[3].setAttribute('d', `M${jx.toFixed(1)} ${(ly + 28).toFixed(1)}L${tp[0].toFixed(1)} ${tp[1].toFixed(1)}`); dot.setAttribute('cx', tp[0].toFixed(1)); dot.setAttribute('cy', tp[1].toFixed(1));     }
    let lineOK = 1; dot.style.opacity = call.style.opacity = paths[3].style.opacity = cA.toFixed(3);
    if (lA > .01 && C.M && C.link) { // from the index to the top edge of the slab
      const r0 = C.link.getBoundingClientRect(), x0 = r0.right + 8, y0 = r0.top + r0.height / 2, m = C.M;
      const topY = toScreen(m[4] * C.h + m[12], m[5] * C.h + m[13], m[6] * C.h + m[14])[1], over = y0 < topY - 24; if (!over && C.lay === 'R') lineOK = 0; // from above, or in from the side, but never through the form
      [.10, .42, .86].forEach((u, k) => { const lx = over ? C.w * (u - .5) : -C.w / 2, ly = over ? C.h : C.h * (1 - u), q = toScreen(m[0] * lx + m[4] * ly + m[12], m[1] * lx + m[5] * ly + m[13], m[2] * lx + m[6] * ly + m[14]), gx = Math.max(24, (q[0] - x0) * .55); paths[k].setAttribute('d', `M${x0.toFixed(1)} ${y0.toFixed(1)}C${(x0 + gx).toFixed(1)} ${y0.toFixed(1)} ${(over ? q[0] : q[0] - gx).toFixed(1)} ${(over ? q[1] - Math.max(60, (q[1] - y0) * .7) : q[1]).toFixed(1)} ${q[0].toFixed(1)} ${q[1].toFixed(1)}`); });
    }
    for (let k = 0; k < 3; k++) paths[k].style.opacity = (lA * .7 * lineOK).toFixed(3);

    /* --- lettering --- */
    E.inks.length = 0;
    for (const k of inks) {
      if (!k.g) continue; const s = k.stop;
      if (!s) { k.flat = true; k.in = REDUCED ? +showFinal : clamp(showFinal ? k.in + dt / 1.2 : k.in - dt * 1.6, 0, 1); if (k.in <= 0) continue; const r = k.el.getBoundingClientRect(); k.M = snap(flip(r.left - VW / 2, VH / 2 - r.top, 0)); E.inks.push(k); continue; }
      if (s.lay === 'poster') { // the title is on the lens, not on the road, and blows away when the film starts
        k.flat = true; k.out = A === s ? REDUCED ? 0 : span(p * s.hold, .20, .95) : 1; if (it > .35) k.in += dt / 1.35; if (REDUCED) k.in = 1; k.in = Math.min(k.in, 1); if (k.out >= 1 || (REDUCED && at)) continue;
        k.thick = 0; k.layers = 1; k.tilt = 0; k.alpha = 1; k.M = snap(flip(-VW / 2 + k.ox, VH / 2 - k.oy, 0)); E.inks.push(k); continue;
      }
      if (!s.live || s.up < .5) { k.in = 0; k.alpha = 1; if (k.set && !s.live) { k.set = false; k.el.classList.remove('set'); } continue; }
      if (!k.set && s.up > .86) k.in += dt / 1.0; if (REDUCED) k.in = 1; k.in = Math.min(k.in, 1); k.out = 0;
      k.thick = 4 * U; k.alpha = mix(k.alpha, k.set ? 0 : 1, .12); if (k.alpha < .01 || k.in <= 0) continue; k.layers = 3;
      k.tilt = 1; k.M = mul(s.M, flip(-s.w / 2 + k.ox, s.h - k.oy, k.thick)); E.inks.push(k);
      if (!k.set && k.in >= 1) { k.set = true; k.el.classList.add('set'); }
    }

    stand(); E.frame(dt); quality(raw);
  }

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
  addEventListener('resize', () => { if (mobile() && innerWidth === lw && Math.abs(innerHeight - lh) < 130) return; clearTimeout(rz); if (!keep) { const y = scrollY, i = Math.max(0, STOPS.findLastIndex(s => s.a <= y)), s = STOPS[i]; keep = [i, (y - s.a) / Math.max(1, (STOPS[i + 1] ? STOPS[i + 1].a : s.b) - s.a)]; }
    rz = setTimeout(() => { lw = innerWidth; lh = innerHeight; relayout(); const [i, f] = keep, s = STOPS[i], y = Math.round(s.a + ((STOPS[i + 1] ? STOPS[i + 1].a : s.b) - s.a) * f); keep = null; if (lenis) { lenis.resize(); lenis.scrollTo(y, { immediate: true, force: true }); } else scrollTo(0, y); if (E.ready.wall) buildWall(); }, 160); });
  size(); measure();
  const FONTS = ['700 60px Schibsted', '800 60px Schibsted', '500 42px Schibsted', '700 60px Shippori'];
  Promise.all(FONTS.map(f => document.fonts.load(f, f.includes('Shippori') ? '改善福1' : 'KaiŹen a'))).catch(() => { }).then(() => {
    relayout(); paint(); requestAnimationFrame(t => { last = t / 1000; frame(t + 16); });
    const masks = { word: mask('KaiŹen', '800 200px Schibsted', 2400, true), fuku: mask('福', '700 200px Shippori', 420) };
    buildForms(masks).then(() => { const idle = window.requestIdleCallback || (f => setTimeout(f, 60)); idle(() => { buildWall(); window.KZ.done = true; }); });
    if (location.hash.length > 1) setTimeout(() => jumpTo(location.hash), 400);
  });
  window.KZ = { E, Z, STOPS, goTo, get at() { return at; }, get smooth() { return smooth; } };
  };

  /* one helper has to be awake before the graphics start up, because that keeps the page busy for a moment */
  let begun = false; const boot = w => { if (!begun) { begun = true; main(w); } };
  if (/[?&]nogl/.test(location.search) || !window.Worker) return boot(null);
  try { const w = new Worker(workerURL()); w.onmessage = () => boot(w); w.onerror = () => boot(null); setTimeout(() => { if (!begun) { w.terminate(); boot(null); } }, 1200); } catch (e) { boot(null); }
})();
