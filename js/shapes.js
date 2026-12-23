/* KaiŹen — sculptures.
   Every form on the site is generated here as a point set: position, normal, colour, size, sprite.
   The whole function is stringified into a Worker, so it must not reference anything outside itself.

   Point encoding (three texels per particle, see engine.js):
     pos  x y z size           float
     nrm  nx ny nz aux         8 bit   aux drives the per-shape animation
     col  r g b code           8 bit   code = sprite + 16 * ink (ink 0..15 = how much the theme ink replaces the colour)
*/
function KZShapes() {
  'use strict';

  /* ---------- maths ---------- */
  const PI = Math.PI, TAU = PI * 2;
  let seed = 7;
  const reseed = s => { seed = s >>> 0 || 1; };
  const R = () => { // mulberry32
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rr = (a, b) => a + (b - a) * R();
  const gauss = () => (R() + R() + R() + R() - 2) * 0.866;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const mix = (a, b, t) => a + (b - a) * t;
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
  const norm = v => { const l = hyp(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const hyp = (a, b, c) => Math.sqrt(a * a + b * b + (c === undefined ? 0 : c * c)); // Math.hypot is an order of magnitude slower
  const PT = new Uint8Array(512), PV = new Float32Array(256);
  for (let i = 0; i < 256; i++) { PT[i] = i; PV[i] = R(); }
  for (let i = 255; i > 0; i--) { const j = (R() * (i + 1)) | 0, t = PT[i]; PT[i] = PT[j]; PT[j] = t; }
  for (let i = 0; i < 256; i++) PT[i + 256] = PT[i];
  const h3 = (x, y, z) => PV[PT[PT[PT[x & 255] + (y & 255)] + (z & 255)]];
  const noise = (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    let u = x - X, v = y - Y, w = z - Z;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    const A = PT[X & 255], B = PT[(X + 1) & 255], y0 = Y & 255, y1 = (Y + 1) & 255, z0 = Z & 255, z1 = (Z + 1) & 255;
    const AA = PT[A + y0], AB = PT[A + y1], BA = PT[B + y0], BB = PT[B + y1];
    const a = PV[PT[AA + z0]], b = PV[PT[BA + z0]], c = PV[PT[AB + z0]], d = PV[PT[BB + z0]];
    const e = PV[PT[AA + z1]], f = PV[PT[BA + z1]], g = PV[PT[AB + z1]], h = PV[PT[BB + z1]];
    const p = a + (b - a) * u, q = c + (d - c) * u, r = e + (f - e) * u, s = g + (h - g) * u, m = p + (q - p) * v, n = r + (s - r) * v;
    return (m + (n - m) * w) * 2 - 1;
  };
  const fbm = (x, y, z, o) => { let s = 0, a = 0.5; for (let i = 0; i < (o || 3); i++) { s += a * noise(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; } return s; };
  const catmull = (P, t) => { // P: list of points, t 0..1
    const n = P.length - 1, f = clamp(t, 0, 0.99999) * n, i = Math.floor(f), u = f - i;
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)], o = [];
    for (let k = 0; k < b.length; k++)
      o[k] = 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u);
    return o;
  };

  /* ---------- sprites ---------- */
  const DISC = 0, SQR = 1, DIA = 2, TRI = 3, RING = 4, PLUS = 5, DASH = 6, PETAL = 7, GLYPH = 15;

  /* ---------- palette ---------- */
  const SHU = hex(0xE8391D), GOLD = hex(0xE9AE3F), PAPER = hex(0xF3EEE4), SUMI = hex(0x1B1A1C), INDIGO = hex(0x1E3F7A), MIDI = hex(0x3E77B5), PALE = hex(0xA9CBE0);

  /* ---------- builder ---------- */
  function Builder(n) {
    const pos = new Float32Array(n * 4), nrm = new Uint8Array(n * 4), col = new Uint8Array(n * 4);
    const b = {
      n, c: 0, pos, nrm, col,
      p(x, y, z, nx, ny, nz, c, size, sprite, ink, aux) {
        if (b.c >= n) return;
        const i = b.c++ * 4;
        pos[i] = x; pos[i + 1] = y; pos[i + 2] = z; pos[i + 3] = size === undefined ? 1 : size;
        nrm[i] = nx * 127 + 128; nrm[i + 1] = ny * 127 + 128; nrm[i + 2] = nz * 127 + 128; nrm[i + 3] = clamp(Math.round(aux || 0), 0, 255);
        col[i] = clamp(c[0], 0, 1) * 255; col[i + 1] = clamp(c[1], 0, 1) * 255; col[i + 2] = clamp(c[2], 0, 1) * 255;
        col[i + 3] = (sprite || 0) + 16 * Math.round(clamp(ink || 0, 0, 1) * 15);
      },
      fill(share, fn) { // run fn until it has added share*n points
        const end = Math.min(n, b.c + Math.round(share * n)); let guard = (end - b.c) * 60;
        while (b.c < end && guard-- > 0) fn();
      },
      done() {
        const m = b.c;
        for (let i = m; i < n; i++) { // top up by repeating points, never leave stragglers at the origin
          const j = m ? (R() * m | 0) * 4 : 0, k = i * 4;
          for (let q = 0; q < 4; q++) { pos[k + q] = pos[j + q]; nrm[k + q] = nrm[j + q]; col[k + q] = col[j + q]; }
        }
        b.c = n;
        for (let i = n - 1; i > 0; i--) { // shuffle: any prefix of the buffer is a fair sample of the form
          const j = (R() * (i + 1)) | 0;
          for (let q = 0; q < 4; q++) {
            const a = i * 4 + q, d = j * 4 + q; let t = pos[a]; pos[a] = pos[d]; pos[d] = t;
            t = nrm[a]; nrm[a] = nrm[d]; nrm[d] = t; t = col[a]; col[a] = col[d]; col[d] = t;
          }
        }
        return { pos, nrm, col };
      }
    };
    return b;
  }

  /* ---------- helpers for solids ---------- */
  const tri = (b, A, B, C, fn) => { // random point on a triangle, both faces
    let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const p = [0, 1, 2].map(k => A[k] + (B[k] - A[k]) * u + (C[k] - A[k]) * v);
    let nn = norm(cross(sub(B, A), sub(C, A))); if (R() < 0.5) nn = [-nn[0], -nn[1], -nn[2]];
    fn(p, nn, u, v);
  };
  const box = (cx, cy, cz, hx, hy, hz) => { // random surface point of a box: [p, n, u, v]
    const ax = hy * hz, ay = hx * hz, az = hx * hy, t = R() * (ax + ay + az), s = R() < 0.5 ? -1 : 1, u = rr(-1, 1), v = rr(-1, 1);
    if (t < ax) return [[cx + s * hx, cy + u * hy, cz + v * hz], [s, 0, 0], u, v];
    if (t < ax + ay) return [[cx + u * hx, cy + s * hy, cz + v * hz], [0, s, 0], u, v];
    return [[cx + u * hx, cy + v * hy, cz + s * hz], [0, 0, s], u, v];
  };

  /* =====================================================================
     1 · Kintsugi bowl. aux: bits 0-6 shard id, bit 7 = gold seam
     ===================================================================== */
  function bowl(b) {
    reseed(11);
    const prof = v => [0.36 + 0.60 * Math.pow(Math.sin(v * PI / 2), 0.55), -0.46 + 0.96 * v];
    const seeds = [];
    for (let i = 0; i < 17; i++) { const v = Math.sqrt(rr(0.02, 1)), t = i * 2.399 + rr(-0.35, 0.35), q = prof(v); seeds.push([q[0] * Math.cos(t), q[1], q[0] * Math.sin(t)]); }
    const shard = (x, y, z) => {
      const jx = x + 0.055 * noise(x * 9, y * 9, z * 9) + 0.02 * noise(x * 31, y * 31, z * 31), jy = y + 0.055 * noise(x * 9 + 40, y * 9, z * 9) + 0.02 * noise(x * 29, y * 33 + 9, z * 31), jz = z + 0.055 * noise(x * 9, y * 9 + 70, z * 9);
      let d1 = 9, d2 = 9, id = 0;
      for (let i = 0; i < seeds.length; i++) { const s = seeds[i], d = hyp(jx - s[0], jy - s[1], jz - s[2]); if (d < d1) { d2 = d1; d1 = d; id = i; } else if (d < d2) d2 = d; }
      return [id, d2 - d1];
    };
    // crack map over (height, angle): looked up instead of recomputed for every candidate point
    const MV = 150, MT = 540, mid = new Uint8Array(MV * MT), mds = new Float32Array(MV * MT), seams = [];
    for (let i = 0; i < MV; i++) { const q = prof((i + 0.5) / MV); for (let j = 0; j < MT; j++) { const t = (j + 0.5) / MT * TAU, s = shard(q[0] * Math.cos(t), q[1], q[0] * Math.sin(t)), k = i * MT + j; mid[k] = s[0]; mds[k] = s[1]; if (s[1] < 0.030) seams.push(k); } }
    const look = (v, th) => { const k = Math.min(MV - 1, v * MV | 0) * MT + Math.min(MT - 1, th / TAU * MT | 0); return [mid[k], mds[k]]; };
    const GLAZE = hex(0x1d2226), GLAZE2 = hex(0x3a4a50), CLAY = hex(0x8a5a3c), CREAM = hex(0xe6ddc8);
    const surf = (gold) => {
      const inner = R() < 0.42; let v = R(), th = R() * TAU;
      if (gold) { const k = seams[(R() * seams.length) | 0]; v = ((k / MT | 0) + R()) / MV; th = (k % MT + R()) / MT * TAU; }
      let q = prof(v), r = q[0], y = q[1];
      if (R() > r / 0.96) return;
      const q2 = prof(Math.min(1, v + 0.01)), q0 = prof(Math.max(0, v - 0.01));
      let dr = q2[0] - q0[0], dy = q2[1] - q0[1], l = hyp(dr, dy), nr = dy / l, ny = -dr / l;
      const wob = 1 + 0.014 * Math.sin(th * 3 + 1) + 0.009 * Math.sin(th * 7) + 0.006 * Math.sin(v * 46); // throwing rings
      nr += 0; ny += -0.16 * Math.cos(v * 46);
      y += 0.018 * Math.sin(th * 2 + 0.6) * v;
      r *= wob;
      if (inner) { r -= 0.045; y += 0.02; nr = -nr; ny = -ny; }
      const c = Math.cos(th), s = Math.sin(th), x = r * c, z = r * s, sh = look(v, th);
      if (gold) {
        const w = 0.020 + 0.012 * noise(x * 6, y * 6, z * 6);
        if (sh[1] > w) return;
        const e = 0.010 * (1 - sh[1] / w), g = mixc(GOLD, hex(0xffe9a8), R() * R());
        b.p(x + nr * c * e, y + ny * e, z + nr * s * e, nr * c + gauss() * 0.25, ny + gauss() * 0.25, nr * s + gauss() * 0.25, g, 1.0 + R() * 0.35, DISC, 0, sh[0] | 128);
        return;
      }
      const drip = 0.20 + 0.13 * noise(c * 3 + 5, s * 3, 2) + 0.05 * noise(c * 14, s * 14, 1);
      let k;
      if (!inner && v < drip) k = mixc(CLAY, hex(0x5b3826), 0.5 + 0.5 * noise(x * 20, y * 30, z * 20));
      else {
        k = mixc(GLAZE, GLAZE2, ss(-0.25, 0.6, fbm(x * 3, y * 5, z * 3, 3)));
        const run = ss(0.80 + 0.12 * noise(c * 7, s * 7, 8) - 0.16 * Math.max(0, noise(c * 20, s * 20, 3)), 0.97, v); // cream glaze running from the lip
        k = mixc(k, CREAM, run * 0.92);
        if (noise(x * 60, y * 60, z * 60) > 0.72) k = mixc(k, CREAM, 0.5);
      }
      b.p(x, y, z, nr * c, ny, nr * s, k, 1, DISC, 0, sh[0]);
    };
    b.fill(0.72, () => surf(false));
    b.fill(0.165, () => surf(true));
    b.fill(0.045, () => { // lip
      const th = R() * TAU, a = R() * TAU, c = Math.cos(th), s = Math.sin(th), wob = 1 + 0.014 * Math.sin(th * 3 + 1) + 0.009 * Math.sin(th * 7) + 0.006 * Math.sin(46);
      const r = 0.96 * wob - 0.022 + 0.024 * Math.cos(a), y = 0.505 + 0.018 * Math.sin(th * 2 + 0.6) + 0.024 * Math.sin(a), x = r * c, z = r * s, sh = look(0.999, th);
      const g = sh[1] < 0.022;
      b.p(x, y, z, Math.cos(a) * c, Math.sin(a), Math.cos(a) * s, g ? GOLD : mixc(CREAM, GLAZE2, 0.25 * R()), 1, DISC, 0, sh[0] | (g ? 128 : 0));
    });
    b.fill(0.06, () => { // foot ring + floor
      const th = R() * TAU, c = Math.cos(th), s = Math.sin(th);
      if (R() < 0.6) { const y = rr(-0.58, -0.44); b.p(0.37 * c, y, 0.37 * s, c, -0.1, s, mixc(CLAY, hex(0x4a2d1f), R() * 0.7), 1, DISC, 0, look(0, th)[0]); }
      else { const r = 0.36 * Math.sqrt(R()); b.p(r * c, -0.43, r * s, 0, 1, 0, GLAZE, 1, DISC, 0, look(0, th)[0]); }
    });
    b.fill(0.008, () => { // floating flecks of gold leaf
      const th = R() * TAU, r = rr(1.0, 1.55), y = rr(-0.7, 0.9);
      b.p(r * Math.cos(th), y, r * Math.sin(th), 0, 0, 0, mixc(GOLD, hex(0xb57d1f), R()), rr(0.7, 1.7), R() < 0.5 ? DIA : SQR, 0, 127 | 128);
    });
  }

  /* =====================================================================
     2 · Ensō. aux = position along the stroke
     ===================================================================== */
  function enso(b) {
    reseed(23);
    const A0 = -2.15, SW = 5.75;
    const stroke = () => {
      const t = R(), u = rr(-1, 1);
      const w = mix(0.17, 0.10, t) * (0.82 + 0.25 * Math.sin(t * 5 + 0.4)) * ss(-0.02, 0.05, t) * mix(1, 0.62, ss(0.8, 1, t));
      const lane = Math.floor((u + 1) * 34);
      const dry = 0.62 * ss(0.30, 1.0, t) + 0.10;
      const n = h3(lane, 3, 1) * 0.65 + 0.35 * (0.5 + 0.5 * noise(lane * 1.7, t * 13, 4));
      if (n < dry) return;
      if (Math.abs(u) > 0.93 - 0.2 * h3(lane, Math.floor(t * 40), 9)) return;
      const a = A0 - SW * t, rad = 0.80 + u * w + 0.02 * Math.sin(a * 2 + 1) - 0.03 * t;
      const f = ((u + 1) * 34) % 1 - 0.5, z = 0.05 * (1 - u * u) + 0.02 * h3(lane, 7, 2) + 0.012 * (1 - 4 * f * f);
      const c = Math.cos(a), s = Math.sin(a), nr = f * 1.5 + u * 0.35, l = hyp(nr, 1);
      b.p(rad * c, rad * s, z, nr / l * c, nr / l * s, 1 / l, SUMI, rr(0.8, 1.15), DISC, 1, t * 250);
    };
    b.fill(0.90, stroke);
    b.fill(0.012, () => { // spatter thrown off the turn of the brush
      const t = Math.pow(R(), 0.6), a = A0 - SW * t, d = 0.80 + (R() < 0.7 ? 1 : -1) * (0.15 + Math.pow(R(), 3) * 0.34);
      b.p(d * Math.cos(a - 0.1), d * Math.sin(a - 0.1), rr(-0.1, 0.15), 0, 0, 1, SUMI, rr(0.6, 2.4) * R() + 0.4, DISC, 1, t * 250);
    });
    b.fill(0.055, () => { // hanko seal
      const x = rr(-1, 1), y = rr(-1, 1), e = Math.max(Math.abs(x), Math.abs(y));
      const cut = (Math.abs(x) < 0.09 && Math.abs(y) < 0.62) || (Math.abs(y - 0.3) < 0.08 && Math.abs(x) < 0.6) || (Math.abs(y + 0.22) < 0.08 && Math.abs(x) < 0.45) || (e > 0.72 && e < 0.82);
      if (cut || noise(x * 9, y * 9, 1) > 0.62) return;
      b.p(0.70 + x * 0.085, -0.74 + y * 0.085, 0.06, 0, 0, 1, SHU, 0.95, SQR, 0, 252);
    });
  }

  /* =====================================================================
     3 · Origami crane. aux = wing weight, 128 is the body, side in bit 7
     ===================================================================== */
  function crane(b) {
    reseed(31);
    const T = [], E = [];
    const add = (A, B, C, kind) => T.push([A, B, C, kind, hyp(...cross(sub(B, A), sub(C, A)))]);
    for (const s of [1, -1]) {
      const F = [0.27, -0.03, 0.05 * s], K = [-0.27, -0.03, 0.05 * s], bot = [0, -0.32, 0], top = [0, 0.17, 0];
      const head = [0.76, 0.62, 0], tail = [-1.0, 0.60, 0];
      add(F, bot, head, 0); add(K, bot, tail, 0); add(F, K, bot, 1); add(F, K, top, 1);
      add([0.76, 0.62, 0], [0.700, 0.530, 0.020 * s], [0.94, 0.475, 0], 2);
      const m = [0.02, 0.03, 0.06 * s], el = [-0.06, 0.27, 0.62 * s], tip = [-0.24, 0.30, 1.22 * s], lead = [0.20, 0.22, 0.55 * s], trail = [-0.40, 0.17, 0.58 * s];
      add(F, m, lead, 3); add(m, lead, el, 3); add(lead, el, tip, 3); add(m, K, trail, 4); add(m, trail, el, 4); add(trail, el, tip, 4);
      E.push([F, head], [bot, head], [K, tail], [bot, tail], [F, bot], [K, bot], [F, top], [K, top], [head, [0.94, 0.475, 0]], [[0.700, 0.530, 0.020 * s], [0.94, 0.475, 0]],
        [F, lead], [lead, tip], [m, el], [el, tip], [K, trail], [trail, tip], [m, trail], [m, lead], [F, K]);
    }
    const tot = T.reduce((a, t) => a + t[4], 0), wing = z => Math.min(127, Math.abs(z) * 104) | (z < 0 ? 128 : 0);
    b.fill(0.74, () => {
      let r = R() * tot, t = T[0]; for (const q of T) { t = q; r -= q[4]; if (r <= 0) break; }
      tri(b, t[0], t[1], t[2], (p, n) => {
        let k = mixc(PAPER, hex(0xd9d2c4), 0.4 * (0.5 + 0.5 * noise(p[0] * 40, p[1] * 40, p[2] * 40)));
        if (t[3] >= 3) { // washi print: seigaiha scales on the wings, dyed towards the tip
          const s = 0.105, u = p[2] / s, v = p[0] / (s * 0.5); let best = 9;
          for (let j = -1; j <= 2; j++) { const V = Math.floor(v) + j, off = (V & 1) * 0.5, U = Math.round(u - off) + off, d = hyp(u - U, (v - V) * 0.5); if (d < 0.5) { best = d; } }
          const band = best < 9 && (Math.abs(best - 0.46) < 0.045 || Math.abs(best - 0.31) < 0.035 || Math.abs(best - 0.16) < 0.03);
          const dye = ss(0.45, 1.1, Math.abs(p[2]));
          k = mixc(k, SHU, dye * 0.92); if (band) k = mixc(k, dye > 0.5 ? PAPER : SHU, 0.82);
        } else if (t[3] === 2) k = SHU;
        const off = 0.004; b.p(p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off, n[0], n[1], n[2], k, 1, DISC, 0, wing(p[2]));
      });
    });
    b.fill(0.22, () => { // creases
      const e = E[(R() * E.length) | 0], t = R(), j = 0.0035, L = hyp(...sub(e[0], e[1])); if (R() > L) return;
      const p = [0, 1, 2].map(k => mix(e[0][k], e[1][k], t) + gauss() * j);
      b.p(p[0], p[1], p[2], 0, 0, 0, hex(0xffffff), 0.85, DISC, 0, wing(p[2]));
    });
    b.fill(0.004, () => { const a = R() * TAU, r = rr(0.7, 1.4); b.p(r * Math.cos(a), rr(-0.7, 0.9), r * Math.sin(a), 0, 0, 0, R() < 0.3 ? SHU : PAPER, rr(0.6, 1.8), TRI, 0, 0); });
  }

  /* =====================================================================
     4 · Temari thread ball
     ===================================================================== */
  function temari(b) {
    reseed(41);
    const g = (1 + Math.sqrt(5)) / 2, V = [];
    for (const s of [1, -1]) for (const t of [1, -1]) V.push(norm([0, s, t * g]), norm([s, t * g, 0]), norm([t * g, 0, s]));
    const axes = V.map(v => { const u = norm(cross(v, Math.abs(v[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])); return [u, cross(v, u)]; });
    const C = [hex(0xE8391D), hex(0xF6E7C6), hex(0xE9AE3F), hex(0x1F8A83), hex(0xF6E7C6), hex(0xC2234A), hex(0xE9AE3F)];
    const BASE = hex(0x1b2a5c), rad = 0.92;
    b.fill(0.95, () => {
      const y = rr(-1, 1), th = R() * TAU, r = Math.sqrt(1 - y * y), n = [r * Math.cos(th), y, r * Math.sin(th)];
      let bi = 0, bd = -2, b2 = -2; V.forEach((v, i) => { const d = v[0] * n[0] + v[1] * n[1] + v[2] * n[2]; if (d > bd) { b2 = bd; bd = d; bi = i; } else if (d > b2) b2 = d; });
      const a = Math.acos(clamp(bd, -1, 1)), a2 = Math.acos(clamp(b2, -1, 1)), ax = axes[bi];
      const u = n[0] * ax[0][0] + n[1] * ax[0][1] + n[2] * ax[0][2], w = n[0] * ax[1][0] + n[1] * ax[1][1] + n[2] * ax[1][2], phi = Math.atan2(w, u);
      const k = 5, z = Math.abs((((phi / TAU * k) % 1) + 1) % 1 * 2 - 1), z2 = Math.abs((((phi / TAU * k + 0.5) % 1) + 1) % 1 * 2 - 1);
      const s1 = a * (1 + 0.62 * z), s2 = a * (1 + 0.62 * z2), s = Math.min(s1, s2), over = s1 < s2;
      let col = BASE, h = 0, thread = 0;
      if (s < 0.545) { const q = s / 0.078, ring = Math.floor(q); col = C[(ring + (over ? 0 : 3)) % C.length]; thread = Math.sin(q * TAU * 4); h = 0.018 + 0.006 * Math.abs(Math.sin((q % 1) * PI)); if (q % 1 < 0.09) col = mixc(col, SUMI, 0.75); }
      else if (Math.abs(a - a2) < 0.05) { const e = Math.abs(a - a2); col = e < 0.012 ? hex(0xF6E7C6) : e < 0.03 ? GOLD : SHU; h = 0.014; thread = Math.sin(e * 900); }
      else { thread = Math.sin((n[0] * 3 + n[1] * 7 + n[2] * 5) * 26); col = mixc(BASE, hex(0x34509a), 0.5 + 0.5 * thread); }
      col = mixc(col, mixc(col, [0, 0, 0], 0.45), 0.5 - 0.5 * thread);
      const R0 = rad * (1 + h); b.p(n[0] * R0, n[1] * R0, n[2] * R0, n[0], n[1], n[2], col, 1, DISC, 0, 0);
    });
    b.fill(0.05, () => { // loose thread unwinding around it
      const t = R(), a = t * TAU * 3 + 0.4, r = 1.02 + 0.42 * t, y = -0.55 + 1.25 * t + 0.12 * Math.sin(a * 1.7);
      b.p(r * Math.cos(a), y, r * Math.sin(a), 0, 0, 0, SHU, 0.95, DISC, 0, 0);
    });
  }

  /* =====================================================================
     5 · Koi pair, stored fish-local: x = nose..tail, y = lateral, z = up.
         aux: bit 7 = which fish, 255 = water ripple
     ===================================================================== */
  function koi(b) {
    reseed(53);
    const W = s => 0.355 * Math.pow(clamp(s, 0, 1), 0.46) * Math.pow(clamp(1 - s, 0, 1), 0.72) + 0.012;
    const H = s => W(s) * 1.08;
    const patch = (f, s, lat, up) => {
      const n = fbm(s * 4.2 + f * 9, lat * 5 + 3, f * 4, 3), white = hex(0xF7F2EA);
      if (up < -0.02) return white;
      if (f === 0) return n > 0.02 ? mixc(hex(0xF0481E), hex(0xD62B12), 0.5 + 0.5 * noise(s * 30, lat * 30, 1)) : white;
      return n > 0.10 ? hex(0x23232A) : n < -0.16 ? hex(0xE9A23B) : white;
    };
    const aux = (f, w) => (f ? 128 : 0) + clamp(w * 120, 0, 120);
    const fin = (f, s0, lat0, up0, dir, len, spread, bend, share, tilt) => b.fill(share, () => {
      const t = Math.pow(R(), 0.62), k = rr(-1, 1), ray = Math.abs(Math.sin(k * 21)), edge = 1 - 0.20 * k * k - 0.05 * Math.abs(Math.sin(k * 10.5));
      if (ray < 0.30 && R() < 0.72) return;
      const a = k * spread, L = len * t * edge, ds = Math.cos(a + bend) * L, dl = Math.sin(a + bend) * L;
      const col = mixc(patch(f, s0, lat0, 0.1), hex(0xffffff), 0.35 + 0.45 * t);
      const nn = norm([0.1 * k, tilt * dir * 0.5, R() < 0.5 ? 1 : -1]);
      b.p(s0 + ds, lat0 + dir * dl, up0 - tilt * t * len * 0.5 + 0.02 * Math.sin(k * 21), nn[0], nn[1], nn[2], col, 0.72, DISC, 0, aux(f, t * 0.9));
    });
    for (const f of [0, 1]) {
      b.fill(0.335, () => { // body with overlapping scales
        const s = R(), ph = R() * TAU; if (R() > W(s) / 0.165) return;
        const w = W(s), h = H(s), c = Math.cos(ph), q = Math.sin(ph), lat = w * c, up = h * q * (q < 0 ? 0.8 : 1);
        let col = patch(f, s, lat, up), nx = -(W(s + 0.01) - W(s - 0.01)) / 0.02 * 0.5;
        if (s > 0.2 && s < 0.95) {
          const u = s * 34, v = ph / TAU * 34, V = Math.floor(v), o = (V & 1) * 0.5, U = Math.floor(u + o), fu = u + o - U, fv = v - V - 0.5, d = hyp(fu - 0.05, fv * 1.25);
          if (d > 0.62 && d < 0.84) col = mixc(col, f ? hex(0x5b5b66) : hex(0x7a1a08), 0.55); else col = mixc(col, hex(0xffffff), 0.16 * (1 - d));
          nx += (fu - 0.5) * 0.35;
        }
        if (s < 0.2 && q > 0) { const ex = s - 0.095, ey = Math.abs(lat) - 0.088; const e = hyp(ex, ey); if (e < 0.021) col = e < 0.013 ? hex(0x0b0b0d) : hex(0xE9AE3F); }
        const n = norm([nx, c / w * 0.2, q / h * 0.2]);
        b.p(s, lat, up, n[0], n[1], n[2], col, 1, DISC, 0, aux(f, 0));
      });
      fin(f, 0.30, 0.150, -0.03, 1, 0.30, 0.55, 0.95, 0.018, 0.35); fin(f, 0.30, -0.150, -0.03, -1, 0.30, 0.55, 0.95, 0.018, 0.35);
      fin(f, 0.60, 0.115, -0.05, 1, 0.17, 0.45, 0.85, 0.008, 0.3); fin(f, 0.60, -0.115, -0.05, -1, 0.17, 0.45, 0.85, 0.008, 0.3);
      b.fill(0.050, () => { // tail
        const t = Math.pow(R(), 0.6), k = rr(-1, 1), fork = 1 - 0.42 * (1 - Math.abs(k)) - 0.05 * Math.abs(Math.sin(k * 13)), ray = Math.abs(Math.sin(k * 27));
        if (ray < 0.28 && R() < 0.75) return;
        const L = 0.42 * t * fork, a = k * 0.62;
        b.p(0.965 + Math.cos(a) * L, Math.sin(a) * L + 0.02 * k, 0.03 * Math.sin(k * 5 + t * 4), 0.1 * k, 0.1, R() < 0.5 ? 1 : -1, mixc(patch(f, 0.95, 0, 0.1), hex(0xffffff), 0.25 + 0.5 * t), 0.72, DISC, 0, aux(f, t));
      });
      b.fill(0.018, () => { // dorsal fin + barbels
        if (R() < 0.12) { const t = R(), s = R() < 0.5 ? 1 : -1; b.p(-0.01 - 0.07 * t, s * (0.05 + 0.05 * t), -0.02 * t, 0, 0, 0, hex(0xF7F2EA), 0.6, DISC, 0, aux(f, 0)); return; }
        const t = R(), s = rr(0.32, 0.68), hh = 0.13 * Math.sin((s - 0.30) / 0.42 * PI) * t; if (Math.abs(Math.sin(s * 95)) < 0.3 && R() < 0.7) return;
        b.p(s + 0.10 * t, 0.012 * Math.sin(s * 30), H(s) + hh, 0, R() < 0.5 ? 1 : -1, 0.3, mixc(patch(f, s, 0, 0.1), hex(0xffffff), 0.4), 0.72, DISC, 0, aux(f, 0));
      });
    }
    b.fill(1, () => { // water: ripples kept as absolute xy
      const c = R() < 0.55 ? 0 : R() < 0.5 ? 1 : 2, C = [[0, 0], [0.95, 0.62], [-0.98, -0.60]][c], k = Math.floor(rr(1, c ? 8 : 15)), r = k * 0.105 + gauss() * 0.004, a = R() * TAU;
      if (noise(Math.cos(a) * 2 + k, Math.sin(a) * 2, c * 5) < -0.05) return;
      b.p(C[0] + r * Math.cos(a), C[1] + r * Math.sin(a), -0.24, 0, 0, 0, hex(0x6f97c2), 0.8, DISC, 0.2, 255);
    });
  }

  /* =====================================================================
     6 · Bonsai pine. aux = sway weight
     ===================================================================== */
  function bonsai(b) {
    reseed(67);
    const trunk = [[0.05, -0.62, 0, 0.150], [-0.10, -0.42, 0.02, 0.112], [-0.24, -0.18, 0.04, 0.092], [-0.12, 0.06, 0.0, 0.076], [0.12, 0.24, -0.04, 0.060], [0.14, 0.46, -0.02, 0.044], [0.0, 0.66, 0.02, 0.026]];
    const limbs = [
      [[-0.20, -0.10, 0.04, 0.05], [-0.42, -0.06, 0.12, 0.036], [-0.64, 0.02, 0.10, 0.022], [-0.80, 0.04, 0.06, 0.012]],
      [[0.02, 0.16, -0.02, 0.05], [0.30, 0.10, 0.10, 0.038], [0.56, 0.06, 0.16, 0.024], [0.80, 0.10, 0.12, 0.012]],
      [[0.13, 0.32, -0.04, 0.04], [-0.10, 0.36, 0.06, 0.028], [-0.36, 0.40, 0.08, 0.018], [-0.52, 0.42, 0.04, 0.010]],
      [[0.14, 0.42, -0.02, 0.034], [0.32, 0.48, -0.10, 0.024], [0.50, 0.50, -0.12, 0.014]],
      [[-0.05, 0.10, 0.0, 0.04], [-0.10, 0.12, -0.26, 0.026], [-0.18, 0.16, -0.46, 0.014]]
    ];
    const tube = (P, share) => b.fill(share, () => {
      const t = R(), q = catmull(P, t), q2 = catmull(P, Math.min(1, t + 0.01)), q0 = catmull(P, Math.max(0, t - 0.01)), d = norm([q2[0] - q0[0], q2[1] - q0[1], q2[2] - q0[2]]);
      const u = norm(cross(d, [0.3, 0.1, 1])), w = cross(d, u), a = R() * TAU; let r = q[3];
      const bark = fbm(Math.cos(a) * 2.2 + 3, t * 9 * (P.length / 6), Math.sin(a) * 2.2, 3); r *= 1 + 0.42 * bark; if (P === trunk) r *= 1 + 0.55 * Math.pow(1 - t, 9) * (1 + 0.5 * Math.sin(a * 5));
      const n = [0, 1, 2].map(k => u[k] * Math.cos(a) + w[k] * Math.sin(a));
      b.p(q[0] + n[0] * r, q[1] + n[1] * r, q[2] + n[2] * r, n[0], n[1], n[2], mixc(hex(0x5a4233), hex(0xc9a684), ss(-0.35, 0.4, bark)), 1, DISC, 0, clamp((q[1] + 0.6) * 70, 0, 255));
    });
    tube(trunk, 0.13); limbs.forEach(l => tube(l, 0.018));
    const pads = [[-0.80, 0.09, 0.06, 0.27, 0.105], [-0.56, 0.11, 0.16, 0.22, 0.09], [0.82, 0.16, 0.12, 0.27, 0.105], [0.54, 0.14, 0.20, 0.23, 0.09], [-0.52, 0.48, 0.04, 0.25, 0.10], [-0.28, 0.50, 0.14, 0.19, 0.08], [0.52, 0.56, -0.12, 0.24, 0.10],
      [0.0, 0.74, 0.02, 0.31, 0.135], [0.17, 0.84, -0.02, 0.18, 0.09], [-0.18, 0.80, 0.03, 0.17, 0.08], [-0.20, 0.22, -0.48, 0.25, 0.10], [0.28, 0.32, 0.12, 0.17, 0.07]];
    const tw = pads.reduce((a, p) => a + p[3] * p[3], 0);
    b.fill(0.505, () => { // needle pads
      let r = R() * tw, p = pads[0]; for (const q of pads) { p = q; r -= q[3] * q[3]; if (r <= 0) break; }
      const y = Math.pow(R(), 0.6) * (R() < 0.82 ? 1 : -0.45), th = R() * TAU, s = Math.sqrt(Math.max(0, 1 - y * y)), n0 = [s * Math.cos(th), y, s * Math.sin(th)];
      const cl = 1 + 0.30 * noise(n0[0] * 4 + p[0] * 9, n0[1] * 4, n0[2] * 4 + p[2] * 9), tuft = 1 + 0.16 * Math.pow(R(), 2);
      const x = p[0] + n0[0] * p[3] * cl * tuft, Y = p[1] + n0[1] * p[4] * cl * tuft, z = p[2] + n0[2] * p[3] * cl * tuft;
      const g = ss(-0.2, 1, y) * 0.75 + (tuft - 1) * 1.6 + 0.2 * noise(x * 22, Y * 22, z * 22);
      const n = norm([n0[0] + gauss() * 0.35, n0[1] * 1.2 + gauss() * 0.35 + 0.15, n0[2] + gauss() * 0.35]);
      b.p(x, Y, z, n[0], n[1], n[2], mixc(hex(0x12382a), hex(0x8fbf5a), clamp(g, 0, 1)), 1.0, R() < 0.3 ? DASH : DISC, 0, clamp((Y + 0.6) * 90, 20, 255));
    });
    b.fill(0.075, () => { // moss
      const a = R() * TAU, r = Math.sqrt(R()), x = 0.60 * r * Math.cos(a), z = 0.33 * r * Math.sin(a), h = 0.10 * Math.pow(1 - r * r, 0.7) * (1 + 0.5 * noise(x * 8, 1, z * 8));
      b.p(x, -0.70 + h, z, x * 0.5, 0.9, z * 0.7, mixc(hex(0x23421d), hex(0x7d9a3f), 0.5 + 0.7 * noise(x * 26, 2, z * 26)), 1, DISC, 0, 0);
    });
    b.fill(0.13, () => { // glazed tray, superellipse plan
      const a = R() * TAU, c = Math.cos(a), s = Math.sin(a), e = Math.pow(Math.pow(Math.abs(c), 5) + Math.pow(Math.abs(s), 5), -1 / 5), t = R();
      let y, k; const rim = t > 0.82; if (rim) { y = rr(-0.725, -0.675); k = 1.05; } else { y = mix(-0.92, -0.725, t / 0.82); k = mix(0.86, 1, t / 0.82); }
      const nx = Math.sign(c) * Math.pow(Math.abs(c * e), 4), nz = Math.sign(s) * Math.pow(Math.abs(s * e), 4), n = norm([nx, rim ? 0.1 : -0.25, nz]);
      b.p(0.68 * k * c * e, y, 0.40 * k * s * e, n[0], n[1], n[2], mixc(hex(0x24508c), hex(0x6fb0d8), 0.35 + 0.5 * fbm(c * 5, y * 14, s * 5, 2) + (rim ? 0.3 : 0)), 1, DISC, 0, 0);
    });
    b.fill(0.035, () => { const x = rr(-1, 1), z = rr(-1, 1); if (Math.pow(Math.abs(x), 5) + Math.pow(Math.abs(z), 5) > 1) return; b.p(x * 0.68, -0.705, z * 0.40, 0, 1, 0, mixc(hex(0x3a2f27), hex(0x6b5846), R()), 1, DISC, 0, 0); }); // soil
    b.fill(0.035, () => { const s = R() < 0.5 ? 1 : -1, z = R() < 0.5 ? 1 : -1, q = box(0.48 * s, -0.955, 0.26 * z, 0.09, 0.035, 0.06); b.p(...q[0], ...q[1], hex(0x24508c), 1, DISC, 0, 0); });
  }

  /* =====================================================================
     7 · Torii over water. aux 255 = reflection
     ===================================================================== */
  function torii(b) {
    reseed(71);
    const RED = hex(0xE23A1C), DARK = hex(0x1c1a1e), WL = -0.78;
    const wood = (p, n, c, sz) => { const g = noise(p[0] * 8, p[1] * 60, p[2] * 30); b.p(p[0], p[1], p[2], n[0], n[1], n[2], mixc(c, [0, 0, 0], 0.18 + 0.16 * g), sz || 1, DISC, 0, 0); };
    const start = b.c;
    for (const s of [1, -1]) {
      b.fill(0.095, () => { // pillar, leaning in
        const t = R(), a = R() * TAU, y = mix(WL, 0.52, t), r = mix(0.088, 0.070, t), cx = s * mix(0.62, 0.55, t), c = Math.cos(a), q = Math.sin(a);
        wood([cx + r * c, y, r * q], [c, 0, q], y < WL + 0.17 ? DARK : RED);
      });
      b.fill(0.022, () => { // sleeve posts, front and back
        const z = R() < 0.5 ? 0.30 : -0.30, t = R();
        if (t < 0.72) { const a = R() * TAU, y = mix(WL, -0.28, R()); wood([s * 0.61 + 0.040 * Math.cos(a), y, z + 0.040 * Math.sin(a)], [Math.cos(a), 0, Math.sin(a)], y < WL + 0.12 ? DARK : RED); }
        else { const q = box(s * 0.61, R() < 0.5 ? -0.38 : -0.60, 0, 0.022, 0.032, 0.35); wood(q[0], q[1], RED); }
      });
      b.fill(0.010, () => { const q = box(s * 0.555, 0.205, 0, 0.115, 0.022, 0.095); wood(q[0], q[1], DARK); });
    }
    b.fill(0.060, () => { const q = box(0, 0.27, 0, 0.80, 0.046, 0.042); wood(q[0], q[1], RED); });                      // nuki
    b.fill(0.020, () => { const q = box(0, 0.415, 0.02, 0.085, 0.115, 0.032); const e = Math.max(Math.abs(q[2]), Math.abs(q[3])); wood(q[0], q[1], e > 0.84 ? GOLD : DARK); }); // gakuzuka
    b.fill(0.010, () => { // plaque strokes
      const x = rr(-1, 1), y = rr(-1, 1); if (!((Math.abs(x) < 0.12 && Math.abs(y) < 0.8) || (Math.abs(Math.abs(y) - 0.4) < 0.1 && Math.abs(x) < 0.6))) return;
      b.p(x * 0.05, 0.415 + y * 0.08, 0.058, 0, 0, 1, GOLD, 1, DISC, 0, 0);
    });
    const beam = (y0, hx, hy, hz, lift, c, share) => b.fill(share, () => { const q = box(0, 0, 0, hx, hy, hz), p = q[0], k = Math.pow(Math.abs(p[0]) / hx, 2.4); p[1] += y0 + lift * k; p[0] *= 1 + 0.03 * p[1]; wood(p, q[1], c); });
    beam(0.575, 0.90, 0.052, 0.062, 0.075, RED, 0.075); beam(0.672, 1.00, 0.040, 0.082, 0.10, RED, 0.065); beam(0.732, 1.05, 0.018, 0.105, 0.11, DARK, 0.055);
    b.fill(0.050, () => { // shimenawa: three twisted strands, sagging
      const t = rr(-1, 1), k = (R() * 3) | 0, a = t * 26 + k * TAU / 3, sag = 0.12 * (1 - t * t), r = 0.026 * (1 + 0.8 * (1 - t * t)), q = R() * TAU, r2 = r * 0.62;
      const cy = 0.13 - sag + r * Math.sin(a), cz = 0.085 + r * Math.cos(a);
      b.p(t * 0.54, cy + r2 * Math.sin(q), cz + r2 * Math.cos(q), 0.15, Math.sin(q), Math.cos(q), mixc(hex(0xd8bd83), hex(0x8f6f3c), R() * 0.7), 1, DASH, 0, 0);
    });
    b.fill(0.030, () => { // shide
      const j = (R() * 4) | 0, x0 = [-0.36, -0.12, 0.12, 0.36][j], k = (R() * 4) | 0, u = R(), v = R(), t = x0 / 0.54;
      b.p(x0 + (k & 1 ? 0.018 : -0.018) + (u - 0.5) * 0.052, 0.07 - 0.12 * (1 - t * t) - k * 0.045 - v * 0.052 - u * 0.02, 0.10 + 0.012 * k, 0, 0.1, R() < 0.5 ? 1 : -1, PAPER, 0.95, DISC, 0, 0);
    });
    const end = b.c;
    b.fill(0.19, () => { // reflection: mirrored, broken into horizontal strokes
      const i = (start + (R() * (end - start) | 0)) * 4, y = b.pos[i + 1], ny = 2 * WL - y, d = WL - ny; if (R() > 1.15 - d * 0.65) return;
      const yq = WL - Math.round(d * 58) / 58, c = [b.col[i] / 255, b.col[i + 1] / 255, b.col[i + 2] / 255];
      b.p(b.pos[i] + 0.035 * Math.sin(yq * 95) * (0.4 + d), yq + gauss() * 0.002, b.pos[i + 2] * 0.3, 0, 0, 0, mixc(c, hex(0x0a0d14), 0.30 + 0.35 * d), 0.8, DASH, 0, 255);
    });
    b.fill(1, () => { // water
      const z = rr(-1, 1.2), x = rr(-1.75, 1.75), e = hyp(x / 1.75, z / 1.3); if (e > 1 || R() < e * e * 0.8) return;
      const ring = Math.min(Math.abs(hyp(x - 0.62, z)), Math.abs(hyp(x + 0.62, z))), w = Math.sin(ring * 48) * Math.exp(-ring * 1.6) + 0.5 * Math.sin(z * 40 + Math.sin(x * 5) * 2);
      if (w < 0.25) return;
      b.p(x, WL - 0.002 + 0.006 * w, z, 0, 0, 0, mixc(hex(0x35557d), hex(0xbcd3e6), ss(0.4, 1.2, w) * 0.8), 0.7, DASH, 0, 255);
    });
  }

  /* =====================================================================
     8 · The great wave. aux = spray weight
     ===================================================================== */
  function wave(b) {
    reseed(83);
    const P = [[-1.95, -0.60], [-1.45, -0.50], [-1.00, -0.20], [-0.62, 0.24], [-0.26, 0.60], [0.12, 0.77], [0.48, 0.72], [0.70, 0.50], [0.72, 0.29], [0.58, 0.36], [0.36, 0.42], [0.12, 0.30], [-0.03, 0.02], [0.06, -0.28], [0.36, -0.50], [0.82, -0.56], [1.35, -0.48], [1.95, -0.56]];
    const env = v => Math.exp(-Math.pow((v + 0.10) * 1.05, 2)), f = (t, v) => {
      const A = env(v), q = catmull(P, t), flat = [mix(-1.95, 1.95, t), -0.56 + 0.07 * Math.sin(t * 15 + v * 3) + 0.03 * Math.sin(t * 33 - v * 5)];
      const k = ss(0, 1, A) * 0.98 + 0.02;
      return [mix(flat[0], q[0], k) + 0.16 * v * k, mix(flat[1], q[1], k) + 0.022 * Math.sin(v * 9 + t * 8), v * 0.85];
    };
    const skin = () => {
      const t = R(), v = rr(-1.25, 1.25); const p = f(t, v), e = 0.004, a = f(Math.min(1, t + e), v), a0 = f(Math.max(0, t - e), v), c = f(t, v + e), c0 = f(t, v - e);
      const T = sub(a, a0), V = sub(c, c0), len = hyp(...T); if (R() > len / (2 * e) / 9) return;
      let n = norm(cross(V, T)); const under = t > 0.45 && t < 0.80;
      const st = Math.sin((v * 1.0 + 0.10 * Math.sin(t * 9)) * 44 + 3 * noise(v * 5, t * 6, 2)), hh = p[1] + 0.56;
      let k = st > 0.45 ? PALE : st > -0.25 ? MIDI : INDIGO; if (!under && hh > 0.2) k = mixc(k, st > 0 ? MIDI : INDIGO, 0.55); if (under) k = st > 0.1 ? mixc(PALE, PAPER, 0.45) : st > -0.5 ? MIDI : INDIGO;
      const fo = ss(0.36, 0.46, t) * (1 - ss(0.50, 0.56, t)) * ss(0.25, 0.7, env(v)); if (fo * (0.75 + 0.5 * noise(p[0] * 14, p[1] * 14, v * 14)) > 0.42) k = PAPER;
      if (!under && noise(p[0] * 7, p[1] * 13, v * 10) > 0.60) k = mixc(k, PAPER, 0.75);
      b.p(p[0], p[1], p[2], n[0], n[1], n[2], k, 1, DISC, 0, 0);
    };
    b.fill(0.66, skin);
    // claws: foam fingers that fork off the lip
    const claws = []; for (let i = 0; i < 120; i++) { const v = rr(-1.05, 0.95), t = rr(0.385, 0.475), p = f(t, v), q = f(t + 0.012, v), d = norm(sub(q, p)), L = rr(0.10, 0.28) * env(v); const kids = []; for (let j = 0; j < 4; j++) kids.push([rr(0.35, 0.95), rr(-1.1, 1.1), rr(-0.8, 0.8), rr(0.3, 0.6)]); claws.push([p, d, L, kids]); }
    b.fill(0.20, () => {
      const c = claws[(R() * claws.length) | 0], main = R() < 0.42, t = R(); let p = c[0], L = c[2], u = c[1], base = [0, 0, 0], s = t;
      const bend = (o, d, l, q) => [o[0] + d[0] * l * q + 0.10 * l * q * q, o[1] + d[1] * l * q - 0.75 * l * q * q, o[2] + d[2] * l * q];
      let o, r; if (main) { o = bend(p, u, L, s); r = 0.024 * (1 - 0.72 * s); }
      else { const k = c[3][(R() * 4) | 0], st = bend(p, u, L, k[0]), a = k[1], d = norm([u[0] * Math.cos(a) - u[1] * Math.sin(a), u[0] * Math.sin(a) + u[1] * Math.cos(a), k[2]]); o = bend(st, d, L * k[3], s); r = 0.015 * (1 - 0.6 * s); }
      const y = rr(-1, 1), th = R() * TAU, q = Math.sqrt(1 - y * y), n = [q * Math.cos(th), y, q * Math.sin(th)];
      b.p(o[0] + n[0] * r, o[1] + n[1] * r, o[2] + n[2] * r, n[0], n[1], n[2], mixc(PAPER, PALE, 0.35 * R()), 0.95, DISC, 0, 40);
    });
    b.fill(0.05, () => { // spray
      const v = rr(-0.95, 0.85), p = f(rr(0.36, 0.48), v), e = Math.pow(R(), 1.8) * 0.75; if (R() > env(v)) return;
      b.p(p[0] + rr(-0.35, 1.0) * e, p[1] + rr(-0.35, 0.75) * e, p[2] + gauss() * 0.35 * e, 0, 0, 0, PAPER, rr(0.5, 2.1), DISC, 0, 90 + 160 * e);
    });
    b.fill(0.05, () => { // Fuji, small, under the curl
      const a = R() * TAU, r = Math.sqrt(R()), h = Math.pow(1 - r, 1.35) * 0.30, c = Math.cos(a), s = Math.sin(a), n = norm([c, 0.9, s]);
      b.p(1.12 + r * 0.42 * c, -0.54 + h, -0.95 + r * 0.25 * s, n[0], n[1], n[2], h > 0.165 + 0.03 * Math.sin(a * 9) ? PAPER : hex(0x3a4f78), 0.9, DISC, 0, 0);
    });
    b.fill(1, () => { // foreground swell
      const x = rr(-1.95, 1.95), z = rr(0.75, 1.35), y = -0.66 + 0.07 * Math.sin(x * 4.2 + z * 3) + 0.03 * Math.sin(x * 11 - z * 6), st = Math.sin(z * 58 + Math.sin(x * 5) * 2.5);
      b.p(x, y, z, -0.28 * Math.cos(x * 4.2 + z * 3), 0.9, 0.3, st > 0.62 ? PAPER : st > 0 ? MIDI : INDIGO, 0.95, DISC, 0, 0);
    });
  }

  /* =====================================================================
     9 · Fuji as contour lines. aux 255 = sun, 254 = mist
     ===================================================================== */
  function fuji(b) {
    reseed(97);
    const raw = (x, z) => {
      const r = hyp(x, z * 1.05), a = Math.atan2(z, x), cone = 0.98 * Math.exp(-Math.pow(Math.max(0, r - 0.075), 1.08) * 1.72), crater = 0.045 * Math.exp(-r * r * 420);
      const ridge = 0.055 * Math.exp(-Math.pow((r - 0.42) * 2.2, 2)) * Math.sin(a * 17 + 2.5 * noise(a * 2, r * 3, 1)) + 0.022 * Math.sin(a * 41 + r * 5) * Math.exp(-Math.pow((r - 0.5) * 2.2, 2));
      return cone - crater + ridge + 0.10 * fbm(x * 2.4 + 7, z * 2.4, 3, 4) * ss(0.35, 1.1, r) + 0.10 * Math.max(0, fbm(x * 1.6 + 20, z * 1.6, 9, 3)) * ss(0.7, 1.3, r);
    };
    const GX = 420, GZ = 250, grid = new Float32Array((GX + 1) * (GZ + 1));
    for (let j = 0; j <= GZ; j++) for (let i = 0; i <= GX; i++) grid[j * (GX + 1) + i] = raw(-2 + 4 * i / GX, -1.2 + 2.5 * j / GZ);
    const hgt = (x, z) => { const u = clamp((x + 2) / 4 * GX, 0, GX - 0.001), v = clamp((z + 1.2) / 2.5 * GZ, 0, GZ - 0.001), i = u | 0, j = v | 0, a = u - i, c = v - j, k = j * (GX + 1) + i, l = k + GX + 1; return mix(mix(grid[k], grid[k + 1], a), mix(grid[l], grid[l + 1], a), c); };
    const land = (lines) => {
      const x = rr(-1.9, 1.9), z = rr(-1.05, 1.15), e = Math.pow(Math.abs(x) / 1.9, 6) + Math.pow(Math.abs(z) / 1.15, 6); if (R() < e) return;
      let h = hgt(x, z); const d = 0.012, dx = (hgt(x + d, z) - hgt(x - d, z)) / (2 * d), dz = (hgt(x, z + d) - hgt(x, z - d)) / (2 * d), sl = hyp(dx, dz), n = norm([-dx, 1, -dz]);
      const a = Math.atan2(z, x), snow = ss(0.53, 0.61, h - 0.09 * Math.sin(a * 13 + 1.7 * noise(a * 3, 2, 2)) - 0.05 * Math.sin(a * 29));
      if (lines) { const s = 0.034, q = Math.round(h / s), dist = Math.abs(h - q * s) / (sl + 0.12); if (dist > 0.0028) return; }
      const low = mixc(hex(0x16294f), hex(0x3f6fa8), ss(0.02, 0.42, h));
      b.p(x, h - 0.62, z, n[0], n[1], n[2], lines ? mixc(mixc(low, PALE, 0.55), hex(0xffffff), snow) : mixc(low, PAPER, snow), lines ? 1.0 : 0.85, DISC, 0, 0);
    };
    b.fill(0.46, () => land(false)); b.fill(0.29, () => land(true));
    b.fill(0.15, () => { // sun: ruled with horizontal gaps towards the bottom
      const r = Math.sqrt(R()), a = R() * TAU, y = r * Math.sin(a), g = (y * 13) % 1; if (y < 0.15 && ((g + 1) % 1) < ss(0.15, -1, y) * 0.72) return;
      b.p(0.52 * r * Math.cos(a) + 0.34, 0.36 + 0.52 * y, -1.15, 0, 0, 0, mixc(hex(0xF2502A), hex(0xE12C14), 0.5 - 0.5 * y), 1.05, DISC, 0, 255);
    });
    b.fill(1, () => { // ukiyo-e mist bands
      const k = (R() * 6) | 0, Y = [-0.32, -0.18, -0.06, -0.40, 0.10, -0.25][k], X = [-0.85, 0.80, -1.15, 1.25, 1.1, -0.2][k], L = [0.62, 0.70, 0.40, 0.45, 0.32, 0.36][k], u = rr(-1, 1), q = Math.pow(1 - Math.pow(Math.abs(u), 5), 0.5) * 0.013, lay = (R() * 3) | 0;
      b.p(X + u * L * (1 - 0.2 * lay), Y + rr(-q, q) + lay * 0.040, 0.35 + 0.06 * k, 0, 0, 0, hex(0xdfe6ee), 0.62, DISC, 0, 254);
    });
  }

  /* =====================================================================
     10 · Daruma. aux 1..80 left eye order, 101..180 right eye order
     ===================================================================== */
  function daruma(b, m) {
    reseed(103);
    const prof = t => { const y = -Math.cos(t * PI); const k = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(y), 2.7)), 0.5); return [k * (0.86 - 0.085 * y - 0.03 * y * y), y * 0.90]; };
    const RED = hex(0xDB2A16), CREAM = hex(0xF7E3C3), BLK = hex(0x17151a);
    const inEll = (x, y, cx, cy, rx, ry) => hyp((x - cx) / rx, (y - cy) / ry);
    const paint = (x, y, z) => { // everything painted on the front, by projection
      if (z <= 0) { const s = Math.abs(((Math.atan2(x, -z) / 0.42) % 1 + 1) % 1 - 0.5); return s < 0.02 && Math.abs(y) < 0.7 ? [mixc(RED, GOLD, 0.6), 0] : [RED, 0]; }
      const ax = Math.abs(x), f = inEll(x, y, 0, 0.27, 0.475, 0.385), wob = 0.02 * noise(x * 14, y * 14, 1);
      if (f < 1 + wob) {
        const e = inEll(ax, y, 0.195, 0.30, 0.135, 0.135); if (e < 1) return [e > 0.86 ? BLK : hex(0xffffff), 0];
        // brows, drawn as bundled strokes
        const bx = (ax - 0.05) / 0.36, by = 0.50 + 0.105 * Math.sin(clamp(bx, 0, 1) * PI * 0.8) - 0.13 * Math.pow(clamp(bx, 0, 1), 3), bw = 0.048 * Math.sin(clamp(bx, 0.02, 1) * PI) + 0.006;
        if (bx > 0 && bx < 1 && Math.abs(y - by) < bw) return [Math.sin((y - by) * 240 + bx * 9) > 0.62 ? mixc(BLK, GOLD, 0.65) : BLK, 0];
        if (inEll(ax, y, 0.035, 0.16, 0.030, 0.022) < 1) return [mixc(CREAM, hex(0xb4553a), 0.6), 0];
        if (Math.abs(y - 0.055 - 0.02 * Math.cos(x * 30)) < 0.010 && ax < 0.085) return [hex(0xB01E12), 0];
        // moustache and beard: curling strokes
        const bq = inEll(ax, y, 0.02, 0.33, 0.44, 0.375), an = Math.atan2(y - 0.10, ax); if (bq > 0.74 && bq < 0.95 && an < 0.05 && Math.sin(an * 34 + bq * 10) > -0.55) return [BLK, 0];
        const mx = ax / 0.27, my = 0.115 - 0.095 * mx * mx + 0.05 * Math.pow(mx, 4); if (mx > 0.12 && mx < 1 && Math.abs(y - my) < 0.019 * (1 - 0.7 * mx) + 0.004) return [BLK, 0];
        const blush = ss(0.17, 0.02, hyp(ax - 0.33, y - 0.13)); return [mixc(CREAM, hex(0xF0967A), blush * 0.55), 0];
      }
      if (f < 1.075 + wob) return [GOLD, 1];
      if (f < 1.12 + wob) return [mixc(RED, BLK, 0.55), 0];
      // robe folds and belly
      const fold = inEll(ax, y, 0.62, 0.10, 0.36, 0.74), q = (fold * 5.2) % 1; if (ax > 0.30 && y < 0.30 && fold < 1.5 && q < 0.13) return [GOLD, 1];
      const hd = inEll(x, y, 0, 0.32, 0.66, 0.60), hq = Math.abs(hd - 1.0); if (hq < 0.02 && y > 0.32) return [GOLD, 1];
      if (m) { const u = (x + 0.215) / 0.43, v = (-0.17 - y) / 0.43; if (u > 0 && u < 1 && v > 0 && v < 1 && m.d[(v * m.h | 0) * m.w + (u * m.w | 0)] > 110) return [GOLD, 1]; }
      return [mixc(RED, hex(0x9c150a), 0.35 * (0.5 + 0.5 * noise(x * 5, y * 5, z * 5))), 0];
    };
    b.fill(0.93, () => {
      const t = R(), a = R() * TAU, q = prof(t); if (R() > q[0] / 0.9 + 0.03) return;
      const q2 = prof(Math.min(1, t + 0.005)), q0 = prof(Math.max(0, t - 0.005)), dr = q2[0] - q0[0], dy = q2[1] - q0[1], l = hyp(dr, dy) || 1;
      if (R() > l / 0.032) return;
      let r = q[0]; const c = Math.cos(a), s = Math.sin(a), x = r * c, y = q[1], z = r * s; let n = [dy / l * c, -dr / l, dy / l * s];
      const f = inEll(x, y, 0, 0.27, 0.475, 0.385), rec = z > 0 ? 0.035 * (1 - ss(0.90, 1.05, f)) : 0, k = paint(x, y, z);
      const up = k[1] * 0.008; b.p(x - n[0] * (rec - up), y - n[1] * (rec - up), z - n[2] * (rec - up), n[0], n[1], n[2], k[0], 1, DISC, 0, 0);
    });
    for (const s of [-1, 1]) b.fill(0.028, () => { // the pupils: the only thing that changes
      const r = Math.sqrt(R()), a = R() * TAU, x = s * 0.195 + 0.092 * r * Math.cos(a), y = 0.30 + 0.092 * r * Math.sin(a); let rad = 0.8; for (let i = 0; i < 1; i++) { const Y = y / 0.90, k = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(Y), 2.7)), 0.5); rad = k * (0.86 - 0.085 * Y - 0.03 * Y * Y); }
      const z = Math.sqrt(Math.max(0, rad * rad - x * x)) - 0.012; b.p(x, y, z, x * 0.8, 0.1, 0.9, hyp(x - s * 0.195 + 0.03, y - 0.335) < 0.018 ? hex(0xffffff) : BLK, 1.05, DISC, 0, (s < 0 ? 1 : 101) + r * 79);
    });
    b.fill(1, () => { // ground dust: a soft shadow
      const a = R() * TAU, r = Math.pow(R(), 0.8) * 1.15; b.p(r * Math.cos(a), -0.905, r * Math.sin(a) * 0.75, 0, 0, 0, hex(0x8a8580), 0.7 * (1.2 - r * 0.8), DISC, 0, 0);
    });
  }

  /* =====================================================================
     11 · Extruded lettering from a raster mask {w,h,d,box?}. aux 255 = accent mark
     ===================================================================== */
  function extrude(b, m, o) {
    reseed(o.seed || 5);
    const on = (x, y) => x >= 0 && y >= 0 && x < m.w && y < m.h && m.d[y * m.w + x] > 127, F = [], E = [];
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (on(x, y)) { F.push(x, y); const l = on(x - 1, y), r = on(x + 1, y), u = on(x, y - 1), d = on(x, y + 1); if (!(l && r && u && d)) E.push(x, y, (l ? 0 : -1) + (r ? 0 : 1), (u ? 0 : 1) + (d ? 0 : -1)); }
    const s = 2 / m.w, D = o.depth, acc = (x, y) => m.box && x > m.box[0] && x < m.box[2] && y < m.box[3];
    const put = (x, y, z, n, sz) => { const a = acc(x, y); b.p((x + rr(-0.5, 0.5) - m.w / 2) * s, (m.h / 2 - y + rr(-0.5, 0.5)) * s, z, n[0], n[1], n[2], a ? SHU : (o.color || SUMI), sz, DISC, a || o.color ? 0 : 1, a ? 255 : clamp(x / m.w * 250, 0, 250)); };
    b.fill(o.face || 0.62, () => { const i = (R() * F.length / 2 | 0) * 2; put(F[i], F[i + 1], D, [gauss() * 0.12, gauss() * 0.12, 1], 1); });
    b.fill(0.30, () => { const i = (R() * E.length / 4 | 0) * 4, l = hyp(E[i + 2], E[i + 3]) || 1; put(E[i], E[i + 1], rr(-D, D), [E[i + 2] / l, E[i + 3] / l, 0.15], 1); });
    b.fill(1, () => { const i = (R() * F.length / 2 | 0) * 2; put(F[i], F[i + 1], -D, [0, 0, -1], 1); });
  }

  /* =====================================================================
     12 · 365 days, each 1% taller than the last. 52 weeks × 7 days. aux = day
     ===================================================================== */
  function curve(b) {
    reseed(113);
    const MAXH = 1.02, top = Math.pow(1.01, 364), H = d => MAXH * Math.pow(1.01, d) / top, sx = 0.0605, sz = 0.082, X = d => (Math.floor(d / 7) - 26) * sx, Z = d => (3 - d % 7) * sz, hx = 0.021, hz = 0.029, Y0 = -0.52;
    const cum = []; let t = 0; for (let d = 0; d < 365; d++) { t += H(d) * 0.55 + 0.045; cum.push(t); }
    const pick = () => { const r = R() * t; let a = 0, c = 364; while (a < c) { const m = (a + c) >> 1; if (cum[m] < r) a = m + 1; else c = m; } return a; };
    b.fill(0.86, () => {
      const d = pick(), h = H(d), f = R(), au = d / 364 * 250; let p, n, k;
      if (f < 0.20) { p = [rr(-hx, hx), h, rr(-hz, hz)]; n = [0, 1, 0]; k = SHU; }
      else { const s = R(), y = h * R(); if (s < 0.5) { p = [rr(-hx, hx), y, s < 0.40 ? hz : -hz]; n = [0, 0, s < 0.40 ? 1 : -1]; } else { p = [s < 0.75 ? hx : -hx, y, rr(-hz, hz)]; n = [s < 0.75 ? 1 : -1, 0, 0]; } k = Math.abs(((y * 46) % 1) - 0.5) > 0.40 ? hex(0x6d6a66) : hex(0xE9E4DA); }
      b.p(X(d) + p[0], Y0 + p[1], Z(d) + p[2], n[0], n[1], n[2], k, 1, f < 0.20 ? SQR : DISC, 0, au);
    });
    b.fill(0.09, () => { // ruled floor
      const v = R() < 0.55; const x = v ? (Math.round(rr(-27, 26)) + 0.5) * sx : rr(-27 * sx, 26 * sx), z = v ? rr(-4.4 * sz, 4.4 * sz) : (Math.round(rr(-4, 4)) + 0.5) * sz;
      b.p(x, Y0 - 0.004, z, 0, 0, 0, hex(0x6b6864), 0.6, DISC, 0, 0);
    });
    b.fill(1, () => { // the other line: 1% worse each day
      const d = R() * 364, h = 0.16 * Math.pow(0.99, d); b.p((d / 7 - 26) * sx, Y0 + h + gauss() * 0.002, 4.9 * sz, 0, 0, 0, hex(0x8d8a86), 0.8, DISC, 0, d / 364 * 250);
    });
  }

  const recipes = {
    bowl: b => bowl(b), enso: b => enso(b), crane: b => crane(b), temari: b => temari(b), koi: b => koi(b), bonsai: b => bonsai(b), torii: b => torii(b), wave: b => wave(b), fuji: b => fuji(b), curve: b => curve(b),
    daruma: (b, m) => daruma(b, m.fuku), kanji: (b, m) => extrude(b, m.kanji, { depth: 0.10, seed: 5, color: SHU }), kaizen: (b, m) => extrude(b, m.kanji, { depth: 0.12, seed: 6, color: PAPER }), wordmark: (b, m) => extrude(b, m.word, { depth: 0.045, seed: 9, face: 0.68 })
  };
  return { build(name, n, masks) { const b = Builder(n); recipes[name](b, masks || {}); return b.done(); }, sprites: { DISC, SQR, DIA, TRI, RING, PLUS, DASH, PETAL, GLYPH } };
}
