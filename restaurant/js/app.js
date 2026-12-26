/* KaiŹen — director. One long counter, and the whole restaurant is on it: every dish, heading and line of text has
   a place of its own. Scrolling rolls the road away under you, in page order. */
(function () {
  'use strict';
  const workerURL = () => URL.createObjectURL(new Blob([`const K=(${window.KZShapes})();onmessage=e=>{const{name,d,masks}=e.data;const r=K.build(name.split(':')[0],d,masks);postMessage({name,r},[r.pos.buffer,r.nrm.buffer,r.col.buffer])};postMessage(0)`], { type: 'text/javascript' }));
  const main = hero => {
  const CONFIG = {
    // ↓ replace all of this with your own details
    email: 'hello@kaizen.example', phone: '', // for example '+81 3 1234 5678'
    address: 'Your street and number, your city',
    //         Sunday            Monday  Tuesday           Wednesday         Thursday          Friday            Saturday
    hours: [['12:00', '20:00'], null, ['17:30', '22:00'], ['17:30', '22:00'], ['17:30', '22:00'], ['17:30', '23:00'], ['17:30', '23:00']],
    currency: '', // put in front of every price, for example '€' or '£'
    seating: 90, mostGuests: 8, // the last table is given this many minutes before closing
    spacing: { desktop: 2.3, mobile: 1.7 } // from one bead to the next, in px. The same for everything on the site
  };

  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const root = document.documentElement, params = new URLSearchParams(location.search);
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
  const span = (x, a, b) => clamp((x - a) / (b - a), 0, 1), ease = t => t * t * (3 - 2 * t), io = t => t < .5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mobile = () => innerWidth <= 860;
  const rgb = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(v => v / 255);
  const INKD = [.105, .10, .11], INKL = [.945, .935, .91];
  const LAYERS = ['ramen', 'noren', 'nabe', 'nigiri', 'maki', 'tempura', 'yakitori', 'sake', 'knife', 'jubako', 'matcha', 'chochin', 'wordmark', 'sun', 'wall'];

  /* The runway, stretch by stretch, in the order you travel it. road, light: its colour, white lettering?
     mat: [pattern, gloss, inlay, depth] of the carving along its edges · fly: how the camera swings low at its beginning
     form: what stands on it, on which side, beside which row */
  const STOPS = [
    { id: 'top', name: 'KaiŹen', road: 0xD6C795, light: 0, surf: 2, cloth: 0x2A1712, mat: [7, .30, 1, .8], form: ['ramen', 'R', -1] },
    { id: 'welcome', name: 'Welcome', road: 0x80492F, light: 1, surf: 2, cloth: 0x5A120E, mat: [3, .30, 1, 1], fly: 'low', form: ['noren', 'R', 0] },
    { id: 'broth', name: 'Broth', road: 0x453C34, light: 1, surf: 2, cloth: 0x15120F, mat: [2, .30, 1, 1], fly: 'crane', form: ['nabe', 'L', 0] },
    { id: 'menu', name: 'Menu', road: 0xD8C78C, light: 0, surf: 2, cloth: 0x5C1A14, mat: [1, .30, 1, 1], fly: 'side' },
    { id: 'sake', name: 'Sake', road: 0x37506B, light: 1, surf: 2, cloth: 0x0E1E3C, mat: [3, .30, 1, 1.1], fly: 'low', form: ['sake', 'R', 0] },
    { id: 'knife', name: 'The knife', road: 0x59605F, light: 1, surf: 2, cloth: 0x1B2226, mat: [5, .30, 1, 1.1], fly: 'fast', form: ['knife', 'L', 0] },
    { id: 'omakase', name: 'Omakase', road: 0xD2A654, light: 0, surf: 2, cloth: 0x1E1512, mat: [4, .30, 1, 1.1], fly: 'crane', form: ['jubako', 'R', 0] },
    { id: 'sweet', name: 'Sweet', road: 0x5F7038, light: 1, surf: 2, cloth: 0x17301C, mat: [1, .30, 1, 1], fly: 'side', form: ['matcha', 'L', 0] },
    { id: 'visit', name: 'Visit', road: 0x474050, light: 1, surf: 2, cloth: 0x1B1330, mat: [6, .30, 1, 1], fly: 'low', form: ['chochin', 'R', 0] },
    { id: 'start', name: 'Your seat', road: 0xCDC78E, light: 0, surf: 2, cloth: 0x123022, mat: [7, .30, 1, .8] },
    { id: 'footer', name: 'Last orders', road: 0x37302C, light: 1, surf: 2, cloth: 0x120F10, mat: [8, .30, 1, 1] }
  ];
  /* One evening of light, from the last sun to the moon. fog: horizon · top: overhead · sun: colour of the disc and its glow · key, amb: how it falls on things
     disc: where it hangs (degrees from straight ahead, height) and how big */
  const hx = (h, k) => rgb(h).map(v => v * (k || 1));
  const MOODS = [
    { fog: hx(0xE0925A), top: hx(0x3A3A6A), sun: hx(0xFF6A38, 1.05), key: [1.18, 1.05, .90], amb: [.98, .95, 1.02], rim: [.42, .22, .10], disc: [40, 13, .20] },
    { fog: hx(0xC25F4E), top: hx(0x251B4A), sun: hx(0xFF9A6A), key: [1.18, 1.02, .90], amb: [.98, .92, 1.04], rim: [.45, .20, .16], disc: [20, 7, .12] },
    { fog: hx(0x8A4A3A), top: hx(0x120F2C), sun: hx(0xFFB46A, .8), key: [1.16, 1.02, .88], amb: [.92, .92, 1.06], rim: [.44, .24, .10], disc: [-22, 12, 0] },
    { fog: hx(0xC98E52), top: hx(0x2A2C58), sun: hx(0xFFD39A, .85), key: [1.18, 1.07, .92], amb: [1.0, .98, 1.02], rim: [.34, .24, .12], disc: [-24, 16, 0] },
    { fog: hx(0x2F5686), top: hx(0x050A1E), sun: hx(0xE8F0FF, .9), key: [1.06, 1.06, 1.06], amb: [.88, .95, 1.12], rim: [.22, .32, .52], disc: [-18, 18, .11] },
    { fog: hx(0x65737F), top: hx(0x10151F), sun: hx(0xDCE8F2, .8), key: [1.10, 1.08, 1.04], amb: [.94, .98, 1.06], rim: [.26, .32, .40], disc: [0, 24, 0] },
    { fog: hx(0xD98A34), top: hx(0x3A1B28), sun: hx(0xFFC860), key: [1.20, 1.05, .84], amb: [1.0, .92, .94], rim: [.50, .28, .08], disc: [20, 8, 0] },
    { fog: hx(0x4F7F58), top: hx(0x07201A), sun: hx(0xF2FFDC), key: [1.10, 1.08, .96], amb: [.90, 1.0, .98], rim: [.18, .36, .22], disc: [-16, 17, .10] },
    { fog: hx(0x5A3F86), top: hx(0x0A0720), sun: hx(0xFFF0D0), key: [1.08, 1.0, .98], amb: [.90, .88, 1.10], rim: [.36, .22, .46], disc: [-15, 18, .12] },
    { fog: hx(0xB9A578), top: hx(0x3E3A52), sun: hx(0xFFF2D8, .5), key: [1.04, .99, .92], amb: [1, 1, 1], rim: [.06, .05, .03], disc: [0, 30, 0] },
    { fog: hx(0x8E2F22), top: hx(0x0B0A20), sun: hx(0xFFE9C4, 1.0), key: [1.45, 1.30, 1.18], amb: [1.10, 1.02, 1.12], rim: [.62, .24, .12], disc: [0, 10, .22] }
  ];
  const CALLS = { noren: ['Noren', 'duck, and you are in'], nabe: ['Donabe', 'eighteen hours, low flame'], nigiri: ['Nigiri', 'eat it straight away'], maki: ['Maki', 'a quick dip, not a bath'], tempura: ['Tempura', 'still crackling'], yakitori: ['Yakitori', 'half a turn at a time'], sake: ['Masu', 'filled right to the brim'], knife: ['Yanagiba', 'one long pull'], jubako: ['Jūbako', 'three boxes, one lid'], matcha: ['Matcha', 'whisked in an M'], chochin: ['Chōchin', 'lit means open'] };
  STOPS.forEach(s => { s.el = $('#' + s.id); s.c = rgb(s.road); });
  let at = 0; // the stop we are at, or heading for

  $$('[data-mail]').forEach(a => { a.href = 'mailto:' + CONFIG.email; if (a.hasAttribute('data-mail-text')) a.textContent = CONFIG.email; });
  $$('[data-phone]').forEach(a => { a.hidden = !CONFIG.phone; a.textContent = CONFIG.phone; a.href = 'tel:' + CONFIG.phone.replace(/[^+\d]/g, ''); }); $$('[data-address]').forEach(p => { p.textContent = CONFIG.address; });
  $$('.bill i').forEach(i => { i.textContent = CONFIG.currency + i.textContent; });

  /* ================= opening hours and the booking ================= */
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; }, hhmm = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'), H = CONFIG.hours;
  const openNow = () => { const d = new Date(), m = d.getHours() * 60 + d.getMinutes(), h = H[d.getDay()]; if (h && m >= mins(h[0]) && m < mins(h[1])) return `The lantern is lit. We’re open until ${h[1]}.`; for (let k = 0; k < 8; k++) { const n = (d.getDay() + k) % 7, q = H[n]; if (q && (k || m < mins(q[0]))) return `Closed just now. Open ${k === 0 ? 'today' : k === 1 ? 'tomorrow' : DAYS[n]} at ${q[0]}.`; } return 'Closed just now.'; };
  $('[data-week]').innerHTML = [1, 2, 3, 4, 5, 6, 0].map(n => `<li${n === new Date().getDay() ? ' class="now"' : ''}><b>${DAYS[n]}</b><i>${H[n] ? H[n].join(' – ') : 'Closed'}</i></li>`).join(''); $('[data-open]').textContent = openNow();
  {
    const form = $('#cta'), days = $('[data-days]'), times = $('[data-times]'), out = $('[data-guests]'), sum = $('[data-sum]'), nm = form.elements.name, B = { day: null, time: '', n: 2 };
    const chip = (group, value, text, on) => { const l = document.createElement('label'), i = document.createElement('input'), t = document.createElement('span'); i.type = 'radio'; i.name = group; i.value = value; i.checked = on; t.textContent = text; l.append(i, t); return l; };
    const list = [], now = new Date(), slots = d => { const h = H[d.getDay()], o = []; if (h) for (let m = mins(h[0]); m <= mins(h[1]) - CONFIG.seating; m += 30) if (d.toDateString() !== now.toDateString() || m > now.getHours() * 60 + now.getMinutes() + 30) o.push(hhmm(m)); return o; };
    for (let k = 0; k < 14 && list.length < 6; k++) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k); if (slots(d).length) list.push(d); }
    const say = () => { sum.textContent = B.day && B.time ? `A table for ${B.n} on ${B.day.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} at ${B.time}.` : 'Pick a day and a time.'; };
    const fill = () => { const o = B.day ? slots(B.day) : []; if (!o.includes(B.time)) B.time = o.includes('19:30') ? '19:30' : o[0] || ''; times.replaceChildren(...o.map(t => chip('time', t, t, t === B.time))); say(); };
    B.day = list[0] || null; days.replaceChildren(...list.map((d, i) => chip('day', i, d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }), !i))); fill();
    days.onchange = e => { B.day = list[+e.target.value]; fill(); }; times.onchange = e => { B.time = e.target.value; say(); };
    const guests = k => { B.n = clamp(B.n + k, 1, CONFIG.mostGuests); out.textContent = B.n; say(); }; $('[data-less]').onclick = () => guests(-1); $('[data-more]').onclick = () => guests(1);
    form.onsubmit = e => { e.preventDefault(); const what = sum.textContent.replace(/\.$/, ''), who = nm.value.trim(); location.href = `mailto:${CONFIG.email}?subject=${encodeURIComponent(what)}&body=${encodeURIComponent(`Hello KaiŹen,\n\n${what}, please.\n\nAnything we don’t eat: \n\n${who || 'Name: '}\n`)}`; }; // opens the guest's own mail program, already written
  }

  /* ================= engine ================= */
  const spacing = () => +params.get('p') || (mobile() ? CONFIG.spacing.mobile : Math.max(1.9, CONFIG.spacing.desktop * clamp(innerHeight / 900, .62, 1.6)));
  // the ramen opens the page, so it is laid in the background while the graphics start up
  const first0 = spacing() / (mobile() ? Math.min((innerWidth - 28) * .98 / 3.0, innerHeight * .34 / 2.2) : Math.min(Math.min(innerWidth * .90, innerHeight * 1.9) * .52 / 3.0, innerHeight * .78 / 2.2));
  const early = hero && new Promise(ok => { hero.onmessage = e => { ok(e.data.r); hero.terminate(); }; hero.onerror = () => { ok(null); hero.terminate(); }; hero.postMessage({ name: 'ramen', d: first0, masks: {} }); });
  let E = null;
  try { E = params.has('nogl') ? null : window.KZEngine($('#field'), { layers: LAYERS, width: innerWidth, height: innerHeight, small: mobile() }); } catch (e) { console.error(e); }
  root.classList.add(E ? 'gl' : 'nogl');

  /* tabs, accordion, menu, clock */
  const tabs = $$('[role=tab]'), pick = t => ($('#ask').classList.add('quick'), tabs).forEach(x => { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; $('#' + x.getAttribute('aria-controls')).hidden = !on; });
  tabs.forEach((t, i) => { t.onclick = () => pick(t); t.onkeydown = e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; pick(n); n.focus(); } }; });
  $$('details').forEach(d => d.addEventListener('toggle', () => { if (d.open) $$('details', d.parentNode).forEach(o => { if (o !== d) o.open = false; }); }));
  const sheet = $('#sheet'), burger = $('#burger'), menu = on => { sheet.hidden = !on; burger.setAttribute('aria-expanded', on); burger.textContent = on ? 'Close' : 'Menu'; root.classList.toggle('menu', on); };
  burger.onclick = () => menu(sheet.hidden); addEventListener('keydown', e => { if (e.key === 'Escape') menu(false); });
  const tick = () => { const d = new Date(); $('#clock').innerHTML = d.toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + '<br>' + d.toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' }); }; tick(); setInterval(tick, 1000);

  $$('.btn').forEach(b => { const d = $('span', b).cloneNode(true); d.className = 'dup'; d.setAttribute('aria-hidden', 'true'); b.append(d);
    const go = (y, on) => { d.style.transition = 'none'; if (on) { d.style.setProperty('--y', y); d.offsetWidth; } d.style.transition = ''; if (!on) d.style.setProperty('--y', '50%'); b.classList.toggle('hot', on); };
    b.addEventListener('pointerenter', e => { const r = b.getBoundingClientRect(); go(e.clientY < r.top + r.height / 2 ? '0%' : '100%', true); }); b.addEventListener('pointerleave', () => go('50%', false)); });

  if (!E) { // plain page: ordinary anchors, everything visible
    $$('#sheet a').forEach(a => a.addEventListener('click', () => menu(false))); return;
  }

  /* smooth scroll, and travel to a stop */
  let lenis = null;
  if (!REDUCED && window.Lenis && !params.has('raw')) lenis = new window.Lenis({ autoRaf: false, lerp: .095, wheelMultiplier: .95 });
  const rideTo = y => { play(false); lenis ? lenis.scrollTo(y, { duration: clamp(Math.abs(y - scrollY) / 3400, 1.2, 4.2), easing: io }) : scrollTo(0, y); };
  const goTo = i => { menu(false); rideTo(STOPS[clamp(i, 0, STOPS.length - 1)].go); };
  // the runway can also roll by itself, at the pace of somebody reading; touching anything hands it back
  let playing = false, playY = 0; const playB = $$('[data-play]'), endY = () => document.documentElement.scrollHeight - innerHeight;
  const play = on => { playing = on && !REDUCED; playY = scrollY; playB.forEach(b => { b.setAttribute('aria-pressed', playing); $$('span', b).forEach(s => { s.textContent = playing ? 'Pause' : b.dataset.play; }); }); };
  if (REDUCED) $('.hint').lastChild.textContent = 'Scroll to begin'; playB.forEach(b => { if (REDUCED) b.hidden = true; b.onclick = () => { if (!playing && scrollY > endY() - 40) lenis ? lenis.scrollTo(0, { immediate: true }) : scrollTo(0, 0); const on = !playing; setTimeout(() => play(on), 60); }; });
  for (const ev of ['wheel', 'touchmove']) addEventListener(ev, () => { if (playing) play(false); }, { passive: true });
  addEventListener('keydown', e => { if (playing && /^(Arrow|Page|Home|End|Tab|Escape)|^ $/.test(e.key) && !(e.key === ' ' && e.target.closest('[data-play]'))) play(false); });
  const jumpTo = id => { const i = STOPS.findIndex(s => '#' + s.id === id); if (i >= 0) goTo(i); };
  document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (a && a.getAttribute('href').length > 1) { e.preventDefault(); jumpTo(a.getAttribute('href')); history.replaceState(null, '', a.getAttribute('href')); } });
  $('#prev').onclick = () => goTo(at - 1); $('#next').onclick = () => goTo(at + 1);
  // the keyboard drives too: focusing something on the road brings it in front of you
  $('#stage').addEventListener('focusin', e => { if (!e.target.matches(':focus-visible')) return; const q = ITEMS.find(p => p.el.contains(e.target)); if (!q || q.hero) return; const s = sOf(q.Y + q.h / 2); if (s < 180 * U || s > 760 * U) rideTo(clamp(scrollOf(q.Y + q.h / 2 + 440 * U - .86 * VH), 0, endY())); });
  const index = $('#index'); STOPS.slice(0, -1).forEach(s => { const a = document.createElement('a'); a.href = '#' + s.id; a.textContent = s.name; index.append(a); s.link = a; });

  /* ================= forms ================= */
  // ext: half extents to fit into the slot · ox, oy: where the middle of the form is · rot(t,P): resting pose · cap: where its label hangs
  const POSE = {
    // sit: it stands on the counter itself, seen from where you are · mid: how high its middle is · ring: how far its place on the road reaches
ramen: { sit: 1, lean: .84, ox: .14, ext: [1.53, 1.10], mid: .4, ring: 1.16, rot: t => [0, Math.sin(t * .22) * .07, 0], tilt: .16 },
    noren: { ext: [1.32, 1.12], rot: t => [.02, -.16 + Math.sin(t * .3) * .12, 0], tilt: .2, foot: 1.01, cap: [.80, .84] },
    nabe: { sit: 1, ext: [1.30, 1.40], mid: .7, ring: 1.12, rot: t => [0, .18 + Math.sin(t * .24) * .16, 0], tilt: .16, cap: [.78, .30] },
    nigiri: { sit: 1, ext: [1.22, .80], mid: .25, ring: 1.24, rot: t => [0, -.24 + Math.sin(t * .3) * .10, 0], tilt: .16, cap: [.55, .62] },
    maki: { sit: 1, ext: [1.24, .86], mid: .25, ring: 1.26, rot: t => [0, .20 + Math.sin(t * .28) * .08, 0], tilt: .16, cap: [.55, .62] },
    tempura: { sit: 1, ext: [1.18, .98], mid: .25, ring: 1.18, rot: t => [0, -.14 + Math.sin(t * .26) * .14, 0], tilt: .16, cap: [.58, .66] },
    yakitori: { sit: 1, ext: [1.24, .92], mid: .3, ring: 1.26, rot: t => [0, .26 + Math.sin(t * .24) * .08, 0], tilt: .16, cap: [.60, .56] },
    sake: { sit: .82, ext: [1.02, 1.06], mid: .6, ring: 1.06, rot: t => [0, -.10 + Math.sin(t * .26) * .12, 0], tilt: .18, cap: [.62, .60] },
    knife: { sit: 1, ext: [1.36, 1.02], mid: .2, ring: 1.36, rot: t => [0, .52 + Math.sin(t * .22) * .08, 0], tilt: .12, cap: [.50, .62] },
    jubako: { sit: .86, ext: [.98, 1.18], mid: 1.0, ring: 1.02, rot: t => [0, -.46 + Math.sin(t * .24) * .14, 0], tilt: .16, cap: [.62, .74] },
    matcha: { sit: 1, ext: [1.26, .96], mid: .35, ring: 1.24, rot: t => [0, .06 + Math.sin(t * .26) * .12, 0], tilt: .16, cap: [.55, .62] },
chochin: { ext: [.98, 1.32], rot: t => [.02, -.10 + Math.sin(t * .3) * .12, 0], tilt: .22, foot: .99, cap: [.50, .80] },
    sun: { ext: [1.02, 1.02], rot: () => [0, 0, 0], tilt: .14, foot: 1.0 },
    wordmark: { ext: [1.03, .36], rot: t => [-.05, Math.sin(t * .4) * .08, 0], tilt: .16 }
  };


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

  /* Every element is laid once, with beads of its own, at a spacing that comes out the same on the road for all of them.
     Things far away use a coarser copy, so their beads do not melt together. */
  const FAR = [1, 1.7, 3.2], had = {}; let masks = null, pool = 0, queue = [], first = null;
  const scaleOf = q => { const e = POSE[q.n].ext; return Math.min(q.w / 2 / e[0], q.h / 2 / e[1]); };
  const wanted = () => {
    const P = spacing(), list = STATIONS.filter(q => q.n !== 'wall').map(q => [q.n + ':0', P / scaleOf(q)]), side = { plate1: 56 * U, plate2: 56 * U, plate3: 56 * U, plate4: 56 * U, lamp: 104 * U, gate: RW * 1.10, barrel: 150 * U, cat: 170 * U, wagasa: 170 * U }, near = list.splice(0, 2);
    for (const k in side) { const w = k === 'gate' ? 1.62 : 1; near.push([k + ':1', P * w * FAR[1] / side[k]], [k + ':2', P * w * FAR[2] / side[k]], [k + ':0', P * w / side[k]]); } // a gate is as wide as the road and only ever passed under
    return [...near, ...list, ['wall:0', P], ...STATIONS.filter(q => q.n !== 'wall').map(q => [q.n + ':1', P * FAR[1] / scaleOf(q)])];
  };
  const settled = () => { if (pool || queue.length) return; $$('[data-count]').forEach(e => e.textContent = E.N.toLocaleString('en')); window.KZ.done = true; };
  const got = (name, r) => { E.upload(name, r); if (name === 'ramen:0') begin(); };
  const job = ([name, d]) => ({ name, d, masks: name === 'wall:0' ? { wall: wallMask() } : name.startsWith('wordmark') ? { word: masks.word } : {} });
  const stock = () => { // lay whatever is missing, or no longer fits the window
    const same = (k, d) => had[k] && Math.abs(had[k][0] / d - 1) < .08 && (k !== 'wall:0' || Math.abs(had[k][1] / RW - 1) < .01); queue = queue.filter(q => q[0] === 'none');
    for (const [k, d] of wanted()) if (!same(k, d)) { had[k] = [d, RW]; queue.push([k, d]); } if (queue.length) window.KZ.done = false;
    let url; try { url = workerURL(); } catch (e) { }
    if (!url || !window.Worker) { if (pool) return; pool = 1; const K = window.KZShapes(), step = () => { const q = queue.shift(); if (!q) { pool = 0; return settled(); } const j = job(q); got(q[0], K.build(q[0].split(':')[0], j.d, j.masks)); setTimeout(step, 30); }; return step(); }
    for (const most = clamp((navigator.hardwareConcurrency || 4) - 2, 1, 4); pool < most && queue.length;) {
      pool++; const w = new Worker(url), next = () => { const q = queue.shift(); if (q) w.postMessage(job(q)); else { w.terminate(); pool--; settled(); } };
      w.onmessage = e => { if (!e.data) return; got(e.data.name, e.data.r); next(); }; w.onerror = e => { console.error('form worker', e.message); w.terminate(); pool--; settled(); }; next();
    }
    settled();
  };
  const buildForms = () => { if (!early) return stock(); early.then(r => { if (r) { got('ramen:0', r); had['ramen:0'] = [first0, RW]; } stock(); }); }; // the ramen first, with nothing competing

  /* the wall of words: ordinary sentences, every letter laid in beads */
  const LINE = "Let's save you a seat.";
  const TEXT = ["Rice first. Wash it until the water runs clear, then wash it once more. Nobody will ever compliment you on this, and everybody will notice if you stop.", "The best seat is the one nearest the stove.", "A sharp knife is a kind one. Sharpen it before you need it, wipe it, put it back in the same place, and tomorrow it will be there.", "Do not count the hours the pot has been on. Lift the lid, smell it, put the lid back. It will tell you.", "Salt is a small word and a long argument.", "When the skewer catches, turn it. When it smokes, wait. When you think it is done, give it a little longer, and then stop thinking and take it off.", "There is a moment, just after a bowl is put down, when a table goes quiet. That is the whole job.", "Pour for the person next to you. They will pour for you. It is a good way to meet people and a very good way to run out of sake.", "We cook the same soup as last night. It is not the same soup. Something was cut finer, something went in later, somebody stood by the pot a while longer.", "Sweep the floor. Fold the cloth. Turn the lantern off last."];
  const wallMask = () => { // the text as a picture; the beads are laid from it in the background
    const M = mobile(), W = RW * 1.86, H = (M ? 760 : 940) * U, Q = 2, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = Math.ceil(W * Q); c.height = Math.ceil(H * Q);
    const fs = (M ? 27 : 36) * U, lh = fs * 1.42, big = RW * (M ? .165 : .155), rows = Math.floor((H / lh - 1) / 2), clear = Math.ceil((big * (M ? .80 : .72)) / lh + .15);
    x.setTransform(Q, 0, 0, Q, W / 2 * Q, H / 2 * Q); x.textBaseline = 'middle'; if ('letterSpacing' in x) x.letterSpacing = '.012em'; x.font = `600 ${fs}px Schibsted`; x.fillStyle = '#00ff00';
    const words = TEXT.join('   ').split(' '), edge = RW * .80, cells = []; let wi = 0;
    for (let r = -rows; r <= rows; r++) { if (Math.abs(r) < clear) continue; const ln = []; let w = 0; const gap = x.measureText(' ').width; for (;;) { const t = words[wi % words.length]; if (!t) { wi++; continue; } const q = x.measureText(t).width; if (w + q + gap * ln.length > edge * 2) break; ln.push([t, q]); w += q; wi++; } const sp = (edge * 2 - w) / Math.max(1, ln.length - 1); let X = -edge; for (const [t, q] of ln) { x.fillText(t, X, r * lh); let a = X; for (let j = 1; j <= t.length; j++) { const b = X + x.measureText(t.slice(0, j)).width; cells.push([a, b, r]); a = b; } X += q + sp; } } // whole words, both margins straight
    if ('letterSpacing' in x) x.letterSpacing = '-0.04em'; x.font = `800 ${big}px Schibsted`; x.fillStyle = '#ff0000'; x.textAlign = 'center'; const two = [LINE]; two.forEach((l, i) => x.fillText(l, 0, (i - (two.length - 1) / 2) * big * 1.08));
    const im = x.getImageData(0, 0, c.width, c.height).data, rank = new Uint8Array(im.length / 4); for (const [a, b, r] of cells) { const x0 = Math.max(0, Math.round((a + W / 2) * Q)), x1 = Math.min(c.width, Math.round((b + W / 2) * Q)), y0 = Math.max(0, Math.round((r * lh - lh / 2 + H / 2) * Q)), y1 = Math.min(c.height, Math.round((r * lh + lh / 2 + H / 2) * Q)), v = Math.random() * 250 | 0; for (let y = y0; y < y1; y++) rank.fill(v, y * c.width + x0, y * c.width + x1); }
    const d = new Uint8Array(im.length / 4), hi = new Uint8Array(d.length); for (let i = 0; i < d.length; i++) { d[i] = im[i * 4 + 3]; hi[i] = im[i * 4] > im[i * 4 + 1] ? 1 : 0; }
    return { w: c.width, h: c.height, Q, d, hi, rank };
  };

  /* ================= lettering in particles ================= */
  const inks = [], cv = document.createElement('canvas'), cx2 = cv.getContext('2d', { willReadFrequently: true });
  const shapes = window.KZShapes();
  const buildInk = el => { // each word is drawn large, then laid in beads: one row along every edge, an even honeycomb inside
    const Q = 2, p = spacing(), box = el.getBoundingClientRect(), E1 = [[], [], []], F1 = [[], [], []], words = [], out = (o, x, y, c, k, b, h) => { o[0].push(x, y); o[1].push(c[0], c[1], c[2], 255); o[2].push(k, b, h); };
    const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n;
    while ((n = tw.nextNode())) { const st = getComputedStyle(n.parentElement), re = /\S+/g; let m; while ((m = re.exec(n.data))) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const q = r.getClientRects()[0]; if (q) words.push([m[0], q, st]); } }
    words.forEach(([w, q, st], wi) => {
      const pad = 8, X0 = q.left - box.left - pad, Y0 = q.top - box.top - pad, cw = Math.ceil((q.width + pad * 2) * Q), ch = Math.ceil((q.height + pad * 2) * Q); cv.width = cw; cv.height = ch;
      cx2.setTransform(Q, 0, 0, Q, 0, 0); cx2.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`; if ('letterSpacing' in cx2) cx2.letterSpacing = st.letterSpacing === 'normal' ? '0px' : st.letterSpacing;
      const m = cx2.measureText(w), a = m.fontBoundingBoxAscent, d = m.fontBoundingBoxDescent; cx2.fillStyle = '#000'; cx2.fillText(w, pad, pad + (q.height - a - d) / 2 + a);
      const c = (st.color.match(/[\d.]+/g) || [0, 0, 0]).map(Number), im = cx2.getImageData(0, 0, cw, ch).data, A = new Uint8Array(cw * ch); for (let i = 0; i < A.length; i++) A[i] = im[i * 4 + 3];
      const g = shapes.mosaic(A, cw, ch, p * Q); for (let i = 0; i < g.n; i++) { const x = g.xy[i * 2], y = g.xy[i * 2 + 1]; out(i < g.e ? E1 : F1, X0 + (x + .5) / Q, Y0 + (y + .5) / Q, c, wi / words.length, q.bottom - box.top + 2, q.height); }
    });
    const [xy, col, ord] = E1.map((v, i) => v.concat(F1[i])); return { g: E.makeInk(new Float32Array(xy), new Uint8Array(col), new Float32Array(ord), E1[2].length / 3), step: p };
  };
  // the lettering nearest the viewport is set at once, the others one per idle moment
  let inkRun = 0;
  const setInk = el => {
    const keep = el.style.transform; let k = inks.find(q => q.el === el);
    if (!k) { k = { el, it: ITEMS.find(q => q.el === el), in: 0, alpha: 1, thick: 0, layers: 1, side: [0, 0, 0], M: null }; inks.push(k); }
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
  const MO = REDUCED ? null : window.KZMotion(ITEMS); if (MO) root.classList.add('moves');
  const pageOf = y => REDUCED ? y + VH * SINK : y < TIP * VH ? SINK * VH * Math.pow(y / (TIP * VH), 2) : y + (SINK - TIP) * VH, scrollOf = Y => Math.max(0, Math.round(REDUCED ? Y - VH * SINK : Y + (TIP - SINK) * VH)), sOf = Y => Yc + .86 * VH - Y;
  function measure() {
    VW = root.clientWidth; VH = innerHeight; U = clamp(VH / 900, .62, 1.6); const M = mobile(); RW = M ? VW * .56 : Math.min(VW * .45, VH * 1.02); CW = M ? VW * .93 : RW * 1.72; PW = M ? VW - 28 : Math.min(VW * .90, VH * 1.9);
    root.style.setProperty('--rw', RW + 'px'); const g = 44 * U, half = (CW - g) * .53, third = (CW - g * 2) / 3;
    const col = { W: [0, CW], L: [(half - CW) / 2, half], R: [(CW - half) / 2, half], A: [third / 2 - CW / 2, third], B: [0, third], C: [CW / 2 - third / 2, third] };
    const hide = q => (q.h * .29 + q.t * U) * Math.tan(M ? .72 : .86) + 14 * U; // how much road a raised block covers behind itself
    STATIONS.length = 0; let Y = VH; const put = (q, y, x, w) => { q.w = Math.round(w); q.x = x; q.el.style.width = q.w + 'px'; q.h = q.el.offsetHeight; q.Y = y; return q.h; };
    const fh = 440 * U, back = (n, h) => POSE[n] && POSE[n].sit ? h : 0, post = (n, side, y, sec, o) => STATIONS.push(Object.assign({ n, side, Y: y, sec, x: M || side === 'W' ? 0 : (side === 'L' ? -1 : 1) * (CW - (CW - half - g)) / 2, w: M ? CW * .86 : side === 'W' ? CW * .8 : CW - half - g, h: M ? VH * .36 : VH * .50 }, o));
    for (const s of STOPS) {
      const its = ITEMS.filter(q => q.sec === s), rows = $$('.row', s.el), F = s.form; s.y0 = s.i ? Y : 0;
      if (!s.i) { // the poster fills the first screen, then tips back with everything on it
        const [h1, copy] = its; put(h1, M ? 84 : VH * .17, 0, PW); h1.x = 0; h1.w = Math.ceil(h1.w); put(copy, 0, 0, M ? PW : Math.min(PW * .40, 520 * U)); if (!M) h1.Y = Math.max(74, Math.min(h1.Y, VH - 74 - copy.h - 26 * U - h1.h)); copy.Y = M ? VH - copy.h - 72 : Math.max(Math.min(VH * .60, VH - 74 - copy.h), h1.Y + h1.h + 24 * U); copy.x = (copy.w - PW) / 2;
        post('ramen', 'R', M ? (h1.Y + h1.h + copy.Y) / 2 : VH * .52, s, { x: M ? 0 : PW * .222, w: M ? PW * .98 : PW * .52, h: M ? copy.Y - h1.Y - h1.h - 24 : VH * .78, hero: 1 }); Y = VH + 40 * U;
      } else {
        Y += (s.id === 'footer' ? 320 : 300) * U; const nm = its.find(q => q.name), way = its.find(q => q.el.classList.contains('way'));
        if (nm) { nm.el.style.fontSize = ''; put(nm, Y, 0, CW); { const w = nm.el.scrollWidth; if (w > CW) nm.el.style.fontSize = parseFloat(getComputedStyle(nm.el).fontSize) * CW / w * .985 + 'px'; } Y += put(nm, Y, 0, CW) + 22 * U; s.nameY = nm.Y + nm.h; } if (way) { way.el.style.width = 'max-content'; const w = Math.min(CW, way.el.offsetWidth + 2); Y += put(way, Y, (w - CW) / 2, w) + 34 * U; }
      }
      rows.forEach((r, k) => {
        const ri = its.filter(q => q.row === r), sh = ri.find(q => q.shape), f = sh ? [sh.shape, sh.c === 'L' ? 'R' : 'L', k] : F && s.i && (M ? 0 : F[2]) === k ? F : null; if (r.classList.contains('tight')) Y -= 40 * U;
        if (M) { if (f) { Y += fh + (k ? 0 : 90 * U); post(f[0], 'W', Y - 10 * U - back(f[0], fh * .42), s); Y += 14 * U; } for (const q of ri) { put(q, Y, 0, CW); if (q.plate) q.Y = Y += hide(q); Y += q.h + 26 * U; } Y += 30 * U; return; }
        let h = 0; for (const q of ri) h = Math.max(h, put(q, Y, ...col[q.c])); if (f && !r.classList.contains('tight')) h = Math.max(h, fh); { let g = f && f[1] === 'L' && !k ? 270 * U : sh && k ? 105 * U : 0; for (const q of ri) if (q.plate) g = Math.max(g, hide(q) - (h - q.h) / 2); Y += g; for (const q of ri) q.Y = q.plate ? Y + (h - q.h) / 2 : Y; }
        if (f) post(f[0], f[1], Y + h * (f[0] === 'noren' ? .92 : f[0] === 'jubako' ? .72 : f[0] === 'nabe' ? .66 : back(f[0], 1) ? .52 : f[1] === 'L' && !k ? .94 : .74), s, sh ? { h: VH * .50 } : f[0] === 'nabe' ? { h: VH * .58 } : f[0] === 'jubako' ? { h: VH * .54 } : f[0] === 'noren' ? { h: VH * .46 } : 0); Y += h + 92 * U;
      });
      if (s.id === 'start') { // the year, written on the road; then the sun it gathers into, with the last question at its foot
        const wh = (M ? 760 : 940) * U; post('wall', 'W', Y + wh * .5, s, { key: Y + 260 * U, wh }); Y += wh + 330 * U; const q = its.find(p => p.plate); put(q, Y, 0, M ? CW : CW * .70); post('sun', 'W', Y + 30 * U, s, { h: VH * (M ? .42 : .56), key: Y + 40 * U }); Y += q.h + 40 * U;
      }
      if (s.id === 'footer') { const q = its.find(p => p.plate); Y += (M ? 170 : 330) * U; post('wordmark', 'W', 0, s, { w: CW * .96, h: VH * .4 }); put(q, Y, 0, M ? CW : CW * .9); const st = STATIONS[STATIONS.length - 1]; st.Y = Y - hide(q) - 6 * U; st.key = st.Y - 60 * U; Y += q.h + 70 * U; }
      if (s.id !== 'footer') Y += 170 * U; s.y1 = Y;
    }
    if (MO) ITEMS.forEach(MO.layout); ITEMS.forEach(q => { q.back = q.plate ? hide(q) : 0; });
    LEN = Y; const end = scrollOf(LEN - .86 * VH); $('#track').style.height = end + VH + 'px';
    STOPS.forEach((s, i) => { const f = ITEMS.find(q => q.sec === s && (q.plate || q.hero)), a = i ? scrollOf(s.y0 - .86 * VH) : 0, b = i ? scrollOf(s.y1 - .86 * VH) : Math.round(.9 * VH); s.go = i ? Math.min(end, scrollOf((s.id === 'footer' ? LEN : f.Y + f.h / 2 + 440 * U) - .86 * VH)) : 0; Z[s.id] = { top: a, h: Math.max(1, Math.min(end, b) - a) + VH }; });
    const R = E.road; R.u = U; R.wide = RW + 3600 * U; R.span = [-2700 * U, 9700 * U]; R.lamp = 700 * U; R.tick = LEN; R.belt = 46 * U; R.len = LEN; R.n = STOPS.length; { const [a, b] = ITEMS, mw = RW * .885; R.seam = (LEN - (a.Y + a.h + b.Y) / 2) % mw; } // the first seam falls between the headline and the text
    [...STOPS].reverse().forEach((s, k) => { R.sec.set(s.c, k * 3); R.cloth.set(hx(s.cloth), k * 3); R.mat.set(s.mat, k * 4); R.secB.set([k ? LEN - s.y1 : -99999, s.i ? LEN - s.y0 : 99999, s.surf || 0, s.light], k * 4); }); // the shader counts from the far end of the page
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

  /* ================= the belt, and what stands beside the road ================= */
  const stand = () => { // what is beside the road right now, nearest things in most detail
    const L = E.stand; L.length = 0; if (tilt < .03) return; const s0 = -2300 * U, s1 = 6300 * U, eye = E.cam.eye, spin = REDUCED ? 0 : E.time, G = E.road.lamp;
    const put = (name, x, D, h, k, turn) => { const s = D - S; if (s < s0 || s > s1) return; const q = road(s), p = 1500 * E.cam.z / Math.max(120, Math.hypot(x + q.x - eye[0], q.y - eye[1], q.z - eye[2])); L.push({ name, at: [x, s, h, k], turn, lod: name === 'gate' ? (p > .80 ? 0 : p > .42 ? 1 : 2) : name.startsWith('plate') ? (p > .92 ? 0 : p > .46 ? 1 : 2) : p > .62 ? 0 : p > .34 ? 1 : 2 }); };
    const run = (REDUCED ? 0 : E.time) * E.road.belt, B = 262 * U; // plates riding on the belt, every one keeping its place
    for (let k = Math.ceil((S + s0 - run) / B); k <= (S + s1 - run) / B; k++) for (const e of [-1, 1]) put('plate' + (((k + (e > 0 ? 2 : 0)) % 4 + 4) % 4 + 1), e * (RW + 124 * U), k * B + run, -14 * U, 56 * U, [0, 0, (k * 1.9 + e) % 6.283, 0]);
    for (let k = Math.ceil((S + s0) / G); k <= (S + s1) / G; k++) for (const e of [-1, 1]) {
      const D = k * G, od = ((k % 3) + 3) % 3; put('lamp', e * (RW + 270 * U), D, -14 * U, 104 * U, [0, 0, -.35 * e, 0]);
      if (od === 0) put('barrel', e * (RW + 500 * U), D + G * .5, -14 * U, 150 * U, [0, 0, -.45 * e, 0]);
      else if (od === 1) put('cat', e * (RW + 450 * U), D + G * .5, -14 * U, 170 * U, [0, 0, -.55 * e, 0]);
      else put('wagasa', e * (RW + 500 * U), D + G * .5, 118 * U, 170 * U, [spin * .35 + k, .62, -.30 * e, 0]);
    }
    for (const s of STOPS) if (s.i) put('gate', 0, LEN - s.y0 - 20 * U, 0, RW * 1.10, [0, spin * 1.3 + s.i, 0, 1]); // a gate wherever a new stretch begins
  };

  /* ================= input ================= */
  const mouse = { x: -9999, y: -9999, px: 0, py: 0, vx: 0, vy: 0, down: 0, tx: 0, ty: 0, speed: 0, live: false };
  addEventListener('pointermove', e => { if (!mouse.live) { mouse.px = e.clientX; mouse.py = e.clientY; } mouse.live = true; mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
  addEventListener('pointerdown', e => { mouse.x = mouse.px = e.clientX; mouse.y = mouse.py = e.clientY; mouse.live = true; if (e.target.closest('a,button,summary,input,.near')) return; mouse.down = 1; E.shock = [e.clientX - VW / 2, VH / 2 - e.clientY, 0, 1]; sound.hit(.5); ripple(e.clientX - VW / 2, VH / 2 - e.clientY, 1); }, { passive: true });
  const ripple = (mx, my, a) => { if (tilt < .3) return; let best = 1e9, bs = 0, bk = 1; for (let s = E.road.span[0]; s < 4200 * U; s += 24) { const q = road(s), c = toScreen(q.x, q.y, q.z), k = c[2], d = Math.abs(VH / 2 - c[1] - my); if (d < best) { best = d; bs = s; bk = k; } } E.pulse(mx / bk, S + bs, a); };
  const up = () => { mouse.down = 0; }; addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('blur', up);
  document.addEventListener('pointerleave', () => { mouse.live = false; });
  document.addEventListener('pointerover', e => $('#cursor').classList.toggle('on', !!e.target.closest('a,button,summary,.pick label'))); document.addEventListener('pointerover', e => $('#cursor').classList.toggle('go', !!e.target.closest('.btn,[data-mail]')));
  const wrap = a => { const s = document.createElement('span'); s.textContent = a.firstChild.data; a.firstChild.replaceWith(s); return s; };
  document.addEventListener('pointerover', e => { const a = MO && e.target.closest('#nav nav a,#index a,#sheet a,#foot a:not([data-mail])'); if (a && a !== hovered) MO.label(a.firstElementChild && a.firstElementChild.matches('span') ? a.firstElementChild : a, .45); hovered = a; }); let hovered = null;

  /* ================= sound, synthesised, off until asked for ================= */
  const sound = (() => {
    let ac, master, wind, on = false; const scale = [146.83, 174.61, 196, 220, 261.63, 293.66, 349.23, 392];
    const start = () => { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination); const b = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * .985 + (Math.random() * 2 - 1) * .06; d[i] = l; } const s = ac.createBufferSource(); s.buffer = b; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = .6; wind = ac.createGain(); wind.gain.value = .12; s.connect(f).connect(wind).connect(master); s.start(); };
    const pluck = (f, v) => { if (!on) return; const t = ac.currentTime; [1, 2.01, 3.02].forEach((m, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f * m; o.type = i ? 'sine' : 'triangle'; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v / (1 + i * 2.4), t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + 1.9 / (1 + i * .8)); o.connect(g).connect(master); o.start(t); o.stop(t + 2); }); };
    return { toggle() { if (!ac) start(); ac.resume(); on = !on; master.gain.linearRampToValueAtTime(on ? .5 : 0, ac.currentTime + .4); return on; }, hit(v) { pluck(scale[0] / 2, v * .6); }, drum(v) { if (!on) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(128, t); o.frequency.exponentialRampToValueAtTime(54, t + .16); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + .7); o.connect(g).connect(master); o.start(t); o.stop(t + .75); }, form(i) { pluck(scale[i % 8], .26); setTimeout(() => pluck(scale[(i + 2) % 8] * 2, .10), 130); }, cut() { if (!on) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(82, t); o.frequency.exponentialRampToValueAtTime(38, t + .5); g.gain.setValueAtTime(.42, t); g.gain.exponentialRampToValueAtTime(.0001, t + 1.3); o.connect(g).connect(master); o.start(t); o.stop(t + 1.35); }, wind(v) { if (on) wind.gain.setTargetAtTime(.10 + v * .9, ac.currentTime, .2); } };
  })();
  $('#sound').onclick = e => { const on = sound.toggle(); e.currentTarget.setAttribute('aria-pressed', on); if (on) sound.form(2); };

  /* ================= the frame loop ================= */
  let cross = null, introT = -1, last = 0, y = scrollY, vel = 0, forms = 0, hud = '', S = 0, noteK = '', stNow = null;
  const cur = $('#cursor'), call = $('#call'), dock = $('#dock'), linesEl = $('#lines'), paths = $$('path', linesEl), dots = $$('circle', linesEl), where = [$('#where b'), $('#where span')];
  const smooth = { vel: 0, bend: 0, quake: 0, mx: 0, my: 0, call: 0, line: 0 };
  const LIFE = {}, lifeOf = n => LIFE[n] || (LIFE[n] = { on: false, met: false, hit: false, e: 0, in: 0, v: 0 }); // on: set up · e: for how long · in: how much of it has been laid · v: its eased movement
  const begin = () => { if (introT < 0) { introT = E.time; if (MO) { $$('#nav nav a').forEach((a, k) => MO.label(a.firstChild.nodeType === 3 && a.children.length ? wrap(a) : a, .7, .55 + k * .09)); } $('#load').classList.add('off'); setTimeout(E.learn, 60); } };

  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  // a page box whose top-left corner sits at (x, y) in a parent whose y points up
  const flip = (x, yy, z) => new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, x, yy, z, 1]);
  // the middle of a form, its size and the road under it. It faces you; where the road unrolls it stands up straight
  const formBox = st => {
    const c = POSE[st.n], kx = st.hero ? mix(1, CW / PW, tilt) : 1, q = road(sOf(st.Y)), s = Math.min(st.w * kx / 2 / c.ext[0], st.h / 2 / c.ext[1]), th = (Math.PI / 2 - q.a) * mix(c.sit || 0, 1, cine), h = c.sit ? 2 * U * tilt : c.ext[1] * s * (c.foot || .985), base = [st.x * kx + q.x, q.y, q.z];
    return { s, th, base, c: [base[0], base[1] + Math.cos(th) * h, base[2] + Math.sin(th) * h + 64 * U * (1 - tilt)], n: [0, q.ny, q.nz], eh: c.ext[1] * s, ew: c.ext[0] * s, x: st.x * kx, D: LEN - st.Y, r: c.ring ? c.ring * s : Math.min(st.w, st.h * 1.3) * .46, up: (c.mid || 0) * s };
  };
  const place = (st, b, P, k) => {
    const name = st.n, c = POSE[name], s = b.s * (k || 1), q = c.rot(REDUCED ? 1.2 : E.time, P), flat = st.hero ? mix(.16, 1, tilt) : 1, ct = Math.cos(b.th), sn = Math.sin(b.th), ln = (c.lean || 0) * (1 - tilt), M = E.compose((c.ox || 0) * s, ((c.oy || 0) + Math.sin(ln) * .80) * s, 0, s, c.sit ? -ln : (q[0] + smooth.my * c.tilt * .6) * flat, (q[1] + smooth.mx * c.tilt) * flat, q[2]);
    return { name, scale: s, M: mul(new Float32Array([1, 0, 0, 0, 0, ct, sn, 0, 0, -sn, ct, 0, b.c[0], b.c[1], b.c[2], 1]), M), P, box: [b.c[0], b.c[1] + ct * b.up, b.c[2] + sn * b.up, b.ew, b.eh, c.cap || [.42, .78]] };
  };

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
  const dayOf = Y => 1050 + clamp(Math.round(Y / (LEN - .86 * VH) * 360), 0, 360); let dayWas = -1, countWas = -1, steerP = ''; const steer = $('.steer');
  const css = m => { const o = m.map(v => v.toFixed(5)); return `matrix3d(${o[0]},${(-m[1]).toFixed(5)},${o[2]},${(-m[2] / 1500).toFixed(8)},${o[4]},${(-m[5]).toFixed(5)},${o[6]},${(-m[6] / 1500).toFixed(8)},${o[8]},${(-m[9]).toFixed(5)},${o[10]},${(-m[10] / 1500).toFixed(8)},${m[12].toFixed(2)},${(-m[13]).toFixed(2)},${m[14].toFixed(2)},${(1 - m[14] / 1500).toFixed(6)})`; };

  function frame(ms) {
    requestAnimationFrame(frame);
    const now = ms / 1000, raw = now - last; last = now; if (raw <= 0) return; const dt = Math.min(raw, .06);
    if (lenis) lenis.raf(ms);
    const ny = scrollY; vel = mix(vel, (ny - y) / Math.max(dt, .008), .2); y = ny; if (MO) MO.tick(dt);
    const f = (k, v, r) => (smooth[k] += (v - smooth[k]) * (REDUCED ? 1 : 1 - Math.exp(-dt * (r || 9))));
    const it = introT < 0 ? 0 : E.time - introT, M = mobile(), go = REDUCED ? 0 : 1;
    if (playing && introT >= 0) { playY += dt * U * (y < VH ? 260 : mix(112, 230, cine)); if (playY >= endY()) { playY = endY(); play(false); } lenis ? lenis.scrollTo(playY, { immediate: true }) : scrollTo(0, playY); } // rides at the pace of somebody reading

    /* --- where on the runway are we? --- */
    Yc = pageOf(y); S = LEN - Yc - .86 * VH; tilt = REDUCED ? 1 : ease(span(y, .03 * VH, .95 * VH));
    let i = 0; while (i < STOPS.length - 1 && sOf(STOPS[i + 1].y0) > 330 * U) i++; at = i; const C = STOPS[i], R = E.road;
    /* --- cine: up to 1 while a new name comes in and the road unrolls, 0 while there is something to read --- */
    let fly = null, ft = 0; cine = 0; if (go) for (const s of STOPS) if (s.nameY) { const q = sOf(s.nameY) / U, c = ease(span(q, -300, 200)) * (1 - ease(span(q, 330, 760))); if (c > cine) { cine = c; fly = s; ft = span(q, -300, 760); } } cine *= .94;
        f('vel', clamp(Math.abs(vel) / 6500, 0, 1) * go, 5); wave = smooth.vel * .07 * cine + smooth.quake * .010; phase = E.time * 4.2 * go; f('bend', (13 * Math.sin(Yc / (2600 * U)) + 26 * cine * (i % 2 ? 1 : -1)) * U, 3);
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
      const m = E.mood, a = MOODS[Math.max(0, j - 1)], b = MOODS[j], u = ease(t), l = k => a[k].map((v, q) => mix(v, b[k][q], u)); for (const k of ['fog', 'top', 'sun', 'key', 'amb', 'rim']) m[k] = l(k);
      if (tilt < .999) { m.key = m.key.map((v, q) => mix([1.10, 1.04, .95][q], v, tilt)); m.amb = m.amb.map(v => mix(1, v, tilt)); m.rim = m.rim.map(v => v * tilt); }
      const q = road(0), n = m.up = [0, q.ny, q.nz], T3 = [0, q.nz, -q.ny], d = l('disc'), az = d[0] * RAD, el = d[1] * RAD; m.disc = [Math.sin(az) * Math.cos(el), 0, 0].map((x, k) => x + T3[k] * Math.cos(az) * Math.cos(el) + n[k] * Math.sin(el)).concat(d[2]);
      const w = E.time * .37, bolt = w % 1; m.flash = smooth.quake * .7 * (Math.floor(w) % 3 === 1 ? 1 : .45) * (Math.exp(-bolt * 26) + .7 * Math.exp(-Math.abs(bolt - .09) * 60)); if (m.flash > .02) m.key = m.key.map(v => v + m.flash * .35);
    }

    /* --- the forms: each stands in its own place, with its own beads, from the moment it comes in until the horizon takes it --- */
    const state = (q, a) => { // how far along its own movement each form is
      const s = sOf(q.Y) / U, n = q.n, e = REDUCED ? 99 : a.e, sm = (v, r) => (a.v += (v - a.v) * (REDUCED ? 1 : 1 - Math.exp(-dt * r)));
      if (n === 'nabe') return span(s, -60, 330); if (n === 'sake') return sm(span(s, -10, 470), 9); if (n === 'knife') return sm(span(s, -20, 520), 10); if (n === 'jubako') return sm(ease(span(s, -10, 300)), 7);
      if (n === 'wordmark') return sm(1.02, 1.1); if (n === 'ramen') return sm(REDUCED ? 1 : tilt, 9); if (n === 'wall') return sm(1.15 * span(s, -560, 250), 7); if (n === 'sun') return sm(REDUCED ? 1 : ease(span(s, -20, 260)), 4); return 1;
    };
    const L = E.sets, L0 = L, fbs = []; L.length = 0; stNow = null; let T = null, bx = null;
    for (const q of STATIONS) {
      const n = q.n, s = sOf(q.Y), a = lifeOf(n), here = q.hero ? 1 : sOf(q.key || q.Y - 140 * U), was = a.on; if (introT < 0 || !E.ready[n]) continue;
      a.on = REDUCED ? here > -400 * U : was ? here > -110 * U : here > 0; if (a.on && !was) { a.e = a.v = 0; a.hit = false; if (!a.met) { a.met = true; if (CALLS[n] || n === 'ramen') $('#visits').textContent = ++forms; } if (introT >= 0 && s < 900 * U) sound.form(LAYERS.indexOf(n)); }
      if (a.on) a.e += dt; a.in = REDUCED ? +a.on : clamp(a.in + (a.on ? dt / 1.1 : -dt / .3), 0, 1); if (a.in <= 0) continue;
      const P = state(q, a), end = q.n === 'wall' ? s - q.wh / 2 : s; if (end > 3500 * U) { if (a.on) stNow = q; continue; }
      const f = { name: n, P, e: REDUCED ? 99 : a.e, in: a.in, s, lod: 0, scale: 1, fade: 1 - span(end, 2900 * U, 3500 * U), haze: tilt * ease(span(end, 1500 * U, 4200 * U)) }, r0 = road(s); f.o = [r0.x, r0.y, r0.z]; f.n = [0, r0.ny, r0.nz]; let b = null;
      if (n !== 'wall') { b = formBox(q); const k = place(q, b, P, 1); f.M = k.M; f.scale = k.scale; f.box = k.box; f.lod = 1500 * E.cam.z / Math.max(120, Math.hypot(...k.box.slice(0, 3).map((v, i) => v - E.cam.eye[i]))) > .60 ? 0 : 1;
        const [X, Y1, Z1, w, h] = k.box, c0 = toScreen(X - w, Y1 - h, Z1), c1 = toScreen(X + w, Y1 + h, Z1); if (a.in > .15 && c1[0] > 0 && c0[0] < VW && c0[1] > 0) fbs.push([c0[0], c1[1], c1[0], c0[1], s]);
        if (!a.hit && a.in >= 1 && tilt > .9 && !REDUCED) { a.hit = true; if (s < 900 * U) E.pulse(b.x, b.D, .7); } }
      L.push(f); if (a.on) { stNow = q; T = f; bx = b; }
    }
    L.sort((p, q) => q.s - p.s); E.ink = C.light ? INKL : INKD; const name = stNow && T && T.name === stNow.n ? stNow.n : null; if (!name) T = bx = null; E.A = { name }; const since = name ? lifeOf(name).e : 0;
    R.pad.fill(0); STATIONS.filter(q => q.n !== 'wall' && !q.hero && sOf(q.Y) > -500 * U && sOf(q.Y) < 2900 * U).sort((p, q) => Math.abs(sOf(p.Y) - 300 * U) - Math.abs(sOf(q.Y) - 300 * U)).slice(0, 4).forEach((q, k) => R.pad.set([q.x, LEN - q.Y, POSE[q.n].ring ? POSE[q.n].ring * scaleOf(q) : Math.min(q.w, q.h * 1.3) * .46, tilt], k * 4)); // the plinths they stand on
    { const m = road(mix(430, 520, cine) * U), o = road(300 * U); E.pad = { o: [o.x, o.y, o.z], so: [m.x, m.y, m.z], n: [0, o.ny, o.nz], r: Math.max(RW * 1.35, 1000 * U), c: C.c }; }

    /* --- everything that lies on the road --- */
    E.slabs.length = 0; let count = 0; const kx = mix(1, CW / PW, tilt), away = q => q.plate ? .28 : 0;
    for (const q of ITEMS) {
      const k = q.hero ? kx : 1, h = q.h * k, sb = sOf(q.Y + q.h), sm = sb + h / 2, see = sm + h / 2 > -330 * U && sb < 3000 * U && introT >= 0; q.see = see;
      if (!see) { if (MO && q.on !== 0) MO.step(q, sb, h, U, dt, false); if (MO && sm + h / 2 < -300 * U && q.m.on) MO.step(q, -1e6, h, U, dt, false); if (q.on !== 0) { q.on = 0; q.near = false; q.el.style.opacity = 0; q.el.style.pointerEvents = ''; q.el.classList.remove('near'); } continue; } // out of sight, but still there for the Tab key, screen readers and find in page
      if (MO) MO.step(q, sb, h, U, dt, q.hero ? it > .45 : true); const G = MO && q.plate ? q.m.g : 1;
      const p0 = road(sb), p1 = road(sb + h), a = Math.atan2(p0.z - p1.z, p1.y - p0.y), rise = tilt * (q.name ? mix(.34, Math.max(.34, a - .12), ease(cine)) : q.plate ? mix(.10, .27, ease(span(sm, -240 * U, 160 * U)) * (1 - ease(span(sm, 760 * U, 1500 * U))) * (1 - cine))  : 'ink' in q.el.dataset ? .34 : mix(.10, .30, cine)), t = q.plate ? q.t * U : 0, lift = q.plate ? t : q.name ? 5 * U : 4 * U * tilt;
      q.M = E.compose(q.x * k + p0.x, p0.y + p0.ny * lift, p0.z + p0.nz * lift, k, -(a - rise), 0, 0); const m = mul(E.cam.V, mul(q.M, flip(-q.w / 2, q.h, .6))); if (1500 - m[14] - Math.max(0, m[6] * q.h) < 160) { q.el.style.opacity = 0; q.on = -1; continue; }
      q.el.style.transform = css(m); let o = 1 - span(sm, 2100 * U, 2900 * U); if (q.plate && MO && q.G !== G) { q.G = G; const c = ((1 - G) * 100).toFixed(2); q.el.style.clipPath = G >= 1 ? '' : `inset(0 ${c}% ${c}% 0)`; }
      if (fbs.length && !('ink' in q.el.dataset)) { const c0 = toScreen(...pt(q.M, -q.w / 2, q.h)), c1 = toScreen(...pt(q.M, q.w / 2, 0)); for (const b of fbs) if (sm > b[4] + 60 * U && c0[0] < b[2] - 20 && c1[0] > b[0] + 20 && c1[1] - (c1[1] - c0[1]) * away(q) > b[1] + 10 && c0[1] < b[3]) { o = 0; break; } } // never write across what is standing in front of it
      q.o = q.o === undefined || q.on === 0 ? o : q.o + (o - q.o) * (REDUCED ? 1 : 1 - Math.exp(-dt * 10)); const os = q.o > .995 ? 1 : q.o < .005 ? 0 : +q.o.toFixed(3); if (q.on !== os + 2) { q.on = os + 2; q.el.style.opacity = os; }
      const near = sm > -120 * U && sm < 1500 * U && os > .5; if (q.near !== near) { q.near = near; q.el.classList.toggle('near', near); }
      if (q.plate && G > .01) { count++; const dk = q.el.classList.contains('inky'); E.slabs.push({ M: q.M, r: [-q.w / 2, q.h * (1 - G), q.w * G, q.h * G], t: t * 1.02 + q.h * (1 - G) * Math.tan(rise), wedge: Math.tan(rise), o: [p0.x, p0.y, p0.z], n: [0, p0.ny, p0.nz], top: dk ? [.070, .070, .076] : [.965, .957, .935], side: dk ? [.22, .22, .24] : [.80, .775, .73], line: dk ? [.62, .62, .60] : [.42, .41, .41] }); }
    }

    /* --- the crosshair: two lines that slide from block to block and frame whatever is being read. The new stretch widens like a sheet --- */
    {
      let g; const h0 = ITEMS[0], nm = fly && cine > .30 ? ITEMS.find(q => q.sec === fly && q.name) : null;
      if (tilt < .5 && i === 0) g = [M ? PW / 2 + 5 : PW * .052, LEN - (h0.Y + h0.h + (M ? 8 : 12) * U), 9000, 9000, 9000];
      else if (nm) g = [-nm.w / 2 - 14 * U, LEN - nm.Y - nm.h - 9 * U, 60 * U, nm.h + 40 * U, 9000];
      else { let b = null, d = 1e9; for (const q of ITEMS) if (q.plate && q.see) { const e = Math.abs(sOf(q.Y + q.h / 2) - 400 * U); if (e < d) { d = e; b = q; } } if (b) g = [b.c === 'L' && !M ? b.x + b.w / 2 + 20 * U : b.x - b.w / 2 - 20 * U, LEN - b.Y + b.back + 10 * U, b.h + b.back + 30 * U, 70 * U, 9000]; }
      const X = R.cross; if (!cross) { cross = [VW * .5 - 30, LEN - VH + 40, 9000, 9000, 9000]; } if (g && introT >= 0) { const e = REDUCED ? 1 : 1 - Math.exp(-dt * (tilt < .5 ? 3.6 : 5.2)); g.forEach((v, k) => { cross[k] += (v - cross[k]) * e; }); }
      X[0] = cross[0] * (tilt < .999 ? mix(1, CW / PW, tilt) : 1); X[1] = cross[1]; X[2] = span(it, 0, .35) * (g ? 1 : 0); X[3] = 1; R.arm = cross.slice(2);
      let n = 0; for (const s of STOPS) if (s.i && sOf(s.y0) > -400 * U) n = s.i; const b = n ? sOf(STOPS[n].y0) / U : 999; R.grow = [REDUCED || !n ? -1 : STOPS.length - 1 - n, mix(.34, 1, ease(span(b, -150, 400)))];
    }

    /* --- how long the pot has been on --- */
    { const q = STATIONS.find(p => p.n === 'nabe'), m = Math.round((REDUCED ? 1 : q ? span(sOf(q.Y) / U, -60, 330) : 1) * 216) * 5; if (countWas !== m) { countWas = m; $('[data-hours]').textContent = Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); $('.bar').style.setProperty('--p', (m / 10.8).toFixed(1) + '%'); } }

    /* --- pointer --- */
    if (mouse.live) { const vx = (mouse.x - mouse.px) / dt, vy = (mouse.y - mouse.py) / dt; mouse.vx = mix(mouse.vx, clamp(vx, -3000, 3000), .3); mouse.vy = mix(mouse.vy, clamp(vy, -3000, 3000), .3); mouse.px = mouse.x; mouse.py = mouse.y; mouse.tx = mouse.x / VW * 2 - 1; mouse.ty = mouse.y / VH * 2 - 1; } else { mouse.vx *= .9; mouse.vy *= .9; }
    mouse.speed = mix(mouse.speed, clamp(Math.hypot(mouse.vx, mouse.vy) / 900, 0, 1), .10);
    E.ptr = mouse.live ? [mouse.x - VW / 2, VH / 2 - mouse.y, mouse.vx, -mouse.vy] : [9999, 9999, 0, 0];
    E.ptrA = REDUCED || !mouse.live ? 0 : mouse.down ? .34 : .10 + mouse.speed * .14;
    cur.style.transform = `translate(${mouse.x}px,${mouse.y}px)`; cur.classList.toggle('down', !!mouse.down); sound.wind(clamp(Math.abs(vel) / 6000 + smooth.quake * .5, 0, .8));

    /* --- frame: index, leader lines, label, dock --- */
    if (hud !== i) { if (hud !== '' && !REDUCED) sound.cut(); hud = i; STOPS.forEach(s => { if (s.link) s === C ? s.link.setAttribute('aria-current', 'true') : s.link.removeAttribute('aria-current'); }); if (MO && introT >= 0) MO.label(where[0], .5, 0, C.name); else where[0].textContent = C.name; }
    { const d = dayOf(Yc - pageOf(0)); if (d !== dayWas) { dayWas = d; where[1].textContent = hhmm(d); } const p = span(Yc, i ? C.y0 - .86 * VH : pageOf(0), C.y1 - .86 * VH).toFixed(3); if (p !== steerP) { steerP = p; steer.style.setProperty('--p', p); } }
    const paperish = tilt < .45; root.style.setProperty('--nav', !paperish || !sheet.hidden ? '#fff' : '#1c1b1d'); root.style.setProperty('--bar', paperish ? 'transparent' : '#0b0b0c');
    index.classList.toggle('off', cine > .45 || tilt < .7); dock.classList.toggle('off', introT < 0);
    const desk = VW > 1180, calm = cine < .12 && tilt > .95, inkMode = C.light ? 'normal' : 'difference'; if (linesEl.style.mixBlendMode !== inkMode) linesEl.style.mixBlendMode = inkMode;
    const cA = f('call', calm && T && T.box && !M && !stNow.hero && CALLS[name] && name !== 'wordmark' && since > .7 && sOf(stNow.Y) < 760 * U ? 1 : 0, 8), lA = f('line', calm && desk && C.link ? 1 : 0, 8), dot = dots[0];
    if (T && T.box && CALLS[name] && cA > .01) { // the label and its line up to the form
      const b = T.box; if (noteK !== name) { noteK = name; $('b', call).textContent = CALLS[name][0]; $('span', call).textContent = CALLS[name][1]; call.w = call.offsetWidth; }
      const side = stNow.side === 'L' ? -1 : 1, tp = toScreen(b[0] + side * b[3] * b[5][0], b[1] + b[4] * (side < 0 ? -.72 : b[5][1]), b[2]), lx = clamp(tp[0] + side * 40 - (side < 0 ? call.w : 0), desk ? 150 : 14, VW - call.w - 14), ly = clamp(tp[1] + (side < 0 ? 8 : -74), 70, VH - 120), jx = side < 0 ? lx + call.w - 12 : lx + 12;
      call.style.transform = `translate(${lx.toFixed(1)}px,${ly.toFixed(1)}px)`; paths[3].setAttribute('d', `M${jx.toFixed(1)} ${(ly + (side < 0 ? 4 : 28)).toFixed(1)}L${tp[0].toFixed(1)} ${tp[1].toFixed(1)}`); dot.setAttribute('cx', tp[0].toFixed(1)); dot.setAttribute('cy', tp[1].toFixed(1));
    }
    dot.style.opacity = call.style.opacity = paths[3].style.opacity = cA.toFixed(3);
    const near = lA > .01 && C.link && i ? ITEMS.filter(q => q.sec === C && q.see && !q.name && !q.hero && q.c !== 'B' && q.c !== 'C' && q.o > .5 && q.M).map(q => [q, Math.abs(sOf(q.Y + q.h / 2) - 480 * U)]).sort((a, b) => a[1] - b[1]).map(q => q[0]).filter((q, j, l) => !q.plate || q === l.find(p => p.plate)).slice(0, 2) : [], r0 = near.length ? C.link.getBoundingClientRect() : null;
    for (let k = 0; k < 3; k++) { // from the index to whatever of this stretch is in front of you
      const q = near[k]; let a = 0; if (q) { const x0 = r0.right + 8, y0 = r0.top + r0.height / 2, p = toScreen(...pt(q.M, -q.w / 2 + (q.plate ? 0 : -10 * U), q.h + (q.plate ? 0 : 4 * U))), gx = Math.max(24, (p[0] - x0) * .5); a = p[0] > x0 + 20 && p[1] > 60 && p[1] < VH - 40 ? 1 : 0; paths[k].setAttribute('d', `M${x0.toFixed(1)} ${y0.toFixed(1)}C${(x0 + gx).toFixed(1)} ${y0.toFixed(1)} ${(p[0] - gx).toFixed(1)} ${p[1].toFixed(1)} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`); dots[k + 1].setAttribute('cx', p[0].toFixed(1)); dots[k + 1].setAttribute('cy', p[1].toFixed(1)); }
      paths[k].style.opacity = dots[k + 1].style.opacity = (lA * .75 * a).toFixed(3);
    }

    /* --- lettering: solid letters standing on the road --- */
    E.inks.length = 0;
    for (const k of inks) {
      const q = k.it; if (!k.g || !q.see || q.on === -1 || (REDUCED && q.on === 0)) { if (!q.hero) k.in = 0; continue; }
      const s = sOf(q.Y + q.h); if (q.hero ? it > .35 : s > -140 * U) k.in += dt / (q.hero ? 1.55 : 1.05); if (REDUCED) k.in = 1; k.in = Math.min(k.in, 1); if (k.in <= 0) continue;
      k.alpha = q.o; k.thick = (q.hero ? 15 : 30) * U * tilt; k.layers = tilt < .05 ? 1 : 1 + Math.ceil(k.thick / (k.step * 1.25)); k.far = s > 1500 * U ? 1 : 0; k.M = mul(q.M, flip(-q.w / 2, q.h, k.thick + 4 * U)); E.inks.push(k);
    }

    stand(); { // what is lit: its light on the mats, and the air around it
      const G = E.glow; G.length = 0; let one = null, best = 0; if (tilt > .03) { for (const q of E.stand) if (q.name === 'lamp' && q.lod < 2 || q.name === 'gate' && q.lod < 2) { const r = road(q.at[1]), k = q.at[3], fade = tilt * (1 - span(q.at[1], 1600 * U, 3000 * U)) * span(1500 - 0, 0, 1); for (const e of q.name === 'gate' ? [-1, 1] : [0]) { const h = q.at[2] + k * (e ? 1.05 : 1.42), x = q.at[0] + r.x + e * 1.2 * k, y = r.y + r.ny * h, z = r.z + r.nz * h; G.push({ at: [x, y, z, k * (e ? .62 : 1.25)], c: [.42 * fade, .27 * fade, .13 * fade] }); } } }
      for (const f of L0) { if (!f.box || !(f.name === 'chochin' || f.name === 'nabe' || f.name === 'yakitori')) continue; const q = STATIONS.find(p => p.n === f.name), on = REDUCED ? 1 : ease(span(f.e, .4, 1.6)) * f.in * (1 - span(Math.abs(f.s - 300 * U), 500 * U, 1500 * U)), w = on * (f.name === 'chochin' ? 1 : .42) * (1 + .03 * Math.sin(E.time * 9) * Math.sin(E.time * 5.3)); if (f.name === 'chochin') G.push({ at: [f.box[0], f.box[1], f.box[2], f.scale * 1.75], c: [.50 * w * f.fade, .34 * w * f.fade, .17 * w * f.fade] }); if (w > best) { best = w; one = [q.x, LEN - q.Y, (f.name === 'chochin' ? 230 : 90) * U, w * tilt]; } }
      E.one.set ? E.one.set(one || [0, 0, 0, 0]) : (E.one = one || [0, 0, 0, 0]); }
    E.frame(dt); quality(raw);
  }
  const pt = (m, x, yy) => [m[0] * x + m[4] * yy + m[12], m[1] * x + m[5] * yy + m[13], m[2] * x + m[6] * yy + m[14]];

  /* ================= stay smooth: a softer picture before fewer frames. The beads always stay complete ================= */
  let qa = 0, qn = 0, cooldown = 0; const DPR = () => Math.min(devicePixelRatio || 1, mobile() ? 1.6 : 1.75); let dprK = 1;
  function quality(raw) {
    if (document.hidden || raw > .3 || introT < 0 || E.time - introT < 3 || params.has('fixed')) return; qa += raw; qn++;
    if (qn < 50) return; const avg = qa / qn; qa = qn = 0; if (cooldown-- > 0) return;
    if (avg > .0235) { if (DPR() * dprK > 1.25) { dprK = Math.max(.6, dprK * .8); size(); } else if (E.mirrorOn) E.mirrorOn = false; else if (E.lensOn && avg > .030) E.lensOn = false; else if (DPR() * dprK > 1.05) { dprK = Math.max(.6, dprK * .8); size(); }; cooldown = 1; }
  }
  const size = () => E.resize(root.clientWidth, innerHeight, Math.max(1, DPR() * dprK));

  /* ================= start ================= */
  let rz; const relayout = () => { size(); measure(); setInks(); }; let lw = innerWidth, lh = innerHeight, keep = null; // stay at the same place on the road when the window changes
  addEventListener('resize', () => { if (mobile() && innerWidth === lw && Math.abs(innerHeight - lh) < 130) return; clearTimeout(rz); if (!keep) keep = [scrollY < innerHeight * .9 ? -1 : Yc / LEN];
    rz = setTimeout(() => { lw = innerWidth; lh = innerHeight; relayout(); const y = keep[0] < 0 ? 0 : scrollOf(keep[0] * LEN); keep = null; if (lenis) { lenis.resize(); lenis.scrollTo(y, { immediate: true, force: true }); } else scrollTo(0, y); stock(); }, 160); });
  size(); measure();
  const FONTS = ['700 60px Schibsted', '800 60px Schibsted', '500 42px Schibsted', '700 60px Shippori'];
  Promise.all(FONTS.map(f => document.fonts.load(f, f.includes('Shippori') ? '改善1' : 'KaiŹen a'))).catch(() => { }).then(() => {
    relayout(); requestAnimationFrame(t => { last = t / 1000; frame(t + 16); });
    masks = { word: mask('KaiŹen', '800 200px Schibsted', 2400, true) };
    buildForms();
    if (location.hash.length > 1) setTimeout(() => jumpTo(location.hash), 400);
  });
  window.KZ = { E, Z, STOPS, goTo, ITEMS, STATIONS, sOf, scrollOf, get U() { return U; }, get cine() { return cine; }, get at() { return at; }, get smooth() { return smooth; } };
  };

  /* one helper has to be awake before the graphics start up, because that keeps the page busy for a moment */
  let begun = false; const boot = w => { if (!begun) { begun = true; main(w); } };
  if (/[?&]nogl/.test(location.search) || !window.Worker) return boot(null);
  try { const w = new Worker(workerURL()); w.onmessage = () => boot(w); w.onerror = () => boot(null); setTimeout(() => { if (!begun) { w.terminate(); boot(null); } }, 1200); } catch (e) { boot(null); }
})();
