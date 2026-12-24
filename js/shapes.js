/* KaiŹen — sculptures.
   Every form is modelled here as a precise solid, then covered with one kind of bead laid in an even
   lattice: rows start and end exactly on the edges, so outlines stay sharp. Nothing is scattered.
   Pictures are cut-outs: a row of beads follows each outline exactly, an even honeycomb fills the inside.
   The whole function is stringified into a Worker, so it must not reference anything outside itself.

   Encoding (three texels per bead, see engine.js):
     pos  x y z size           float
     nrm  nx ny nz aux         8 bit   aux drives the form's own animation
     col  r g b material       8 bit   0 matte · 1 lacquer · 2 metal · 3 glowing
*/
function KZShapes() {
  'use strict';

  /* ---------- maths ---------- */
  const PI = Math.PI, TAU = PI * 2, { sin, cos, abs, sqrt, pow, min, max, floor, round, exp, atan2 } = Math;
  let seed = 7;
  const reseed = s => { seed = s >>> 0 || 1; };
  const R = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rr = (a, b) => a + (b - a) * R();
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  const fract = x => x - floor(x);
  const hyp = (a, b, c) => sqrt(a * a + b * b + (c === undefined ? 0 : c * c));
  const norm = v => { const l = hyp(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const g2 = (x, y, sx, sy) => exp(-(x * x) / (2 * sx * sx) - (y * y) / (2 * sy * sy));
  const spline = (P, t) => { // Catmull-Rom through the points
    const n = P.length - 1, f = clamp(t, 0, 0.999999) * n, i = floor(f), u = f - i, a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(n, i + 2)];
    return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u));
  };
  // distance from a point to a brush stroke that swells and tapers; negative inside
  const stroke = (x, y, pts, w) => {
    let best = 9; const n = pts.length - 1;
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1), s = (i + t) / n, d = hyp(x - a[0] - dx * t, y - a[1] - dy * t) - w * sin(PI * clamp(0.12 + s * 0.86, 0, 1)); if (d < best) best = d; }
    return best;
  };

  /* ---------- palette ---------- */
  const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
  const SHU = hex(0xE8391D), DSHU = hex(0xB3240F), GOLD = hex(0xF0B53E), PGOLD = hex(0xFFDf8E), PAPER = hex(0xF7F2E8), SUMI = hex(0x17171B), IRON = hex(0x2A2E38), STEEL = hex(0xC3CBD6), INDIGO = hex(0x1D3F8F), WOOD = hex(0x8A5530), DWOOD = hex(0x3B2419), HINOKI = hex(0xF0D3A0), JADE = hex(0x0F6B5C), PINK = hex(0xE5418A);
  const MATTE = 0, LACQ = 1, METAL = 2, GLOW = 3;
  const lift = (c, k) => mixc(c, [1, 1, 1], k), dark = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

  /* ---------- transforms, 3 × 4 row major ---------- */
  const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  const mm = (a, b) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0); return o; };
  const T = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z], RX = a => [1, 0, 0, 0, 0, cos(a), -sin(a), 0, 0, sin(a), cos(a), 0], RY = a => [cos(a), 0, sin(a), 0, 0, 1, 0, 0, -sin(a), 0, cos(a), 0], RZ = a => [cos(a), -sin(a), 0, 0, sin(a), cos(a), 0, 0, 0, 0, 1, 0], MX = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

  /* ---------- questions about an outline ---------- */
  const within = (loops, x, y) => { let c = false; for (const l of loops) for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const a = l[i], b = l[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const kept = new Map(), field = loops => { // distance to the edge, inside, on a fine grid; kept, because a form may be laid twice
    const id = loops.map(l => [l.length, l[0], l[l.length >> 2], l[l.length >> 1]].join()).join('|'); if (kept.has(id)) return kept.get(id);
    let x0 = 9e9, x1 = -9e9, y0 = 9e9, y1 = -9e9; const s = []; for (const l of loops) l.forEach((a, i) => { const b = l[(i + 1) % l.length]; s.push(a[0], a[1], b[0] - a[0], b[1] - a[1]); x0 = min(x0, a[0]); x1 = max(x1, a[0]); y0 = min(y0, a[1]); y1 = max(y1, a[1]); });
    const h = max(x1 - x0, y1 - y0) / 84, w = Math.ceil((x1 - x0) / h) + 3, H = Math.ceil((y1 - y0) / h) + 3, G = new Float32Array(w * H); x0 -= h; y0 -= h;
    for (let j = 0; j < H; j++) { const y = y0 + j * h, xs = []; for (let k = 0; k < s.length; k += 4) if ((s[k + 1] <= y) !== (s[k + 1] + s[k + 3] <= y)) xs.push(s[k] + (y - s[k + 1]) / s[k + 3] * s[k + 2]); xs.sort((a, b) => a - b); let q0 = 0; for (let i = 0; i < w; i++) { const x = x0 + i * h; while (q0 < xs.length && xs[q0] < x) q0++; let m = 9; for (let k = 0; k < s.length; k += 4) { const dx = s[k + 2], dy = s[k + 3], q = dx * dx + dy * dy, t = q ? clamp(((x - s[k]) * dx + (y - s[k + 1]) * dy) / q, 0, 1) : 0, a = x - s[k] - dx * t, b = y - s[k + 1] - dy * t, d = a * a + b * b; if (d < m) m = d; } G[j * w + i] = q0 & 1 ? sqrt(m) : -sqrt(m); } }
    const F = (x, y) => { const u = clamp((x - x0) / h, 0, w - 1.001), v = clamp((y - y0) / h, 0, H - 1.001), i = floor(u), j = floor(v), a = u - i, b = v - j, k = j * w + i; return mix(mix(G[k], G[k + 1], a), mix(G[k + w], G[k + w + 1], a), b); }; kept.set(id, F); return F;
  };
  const raster = loops => { // is a point covered? answered from a bitmap
    const n = 900, k = n / 3.4, B = new Uint8Array(n * n); for (let j = 0; j < n; j++) { const y = (j + .5) / k - 1.7, xs = []; for (const l of loops) for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length]; if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); } xs.sort((a, b) => a - b); for (let q = 0; q + 1 < xs.length; q += 2) B.fill(1, j * n + clamp(round((xs[q] + 1.7) * k), 0, n), j * n + clamp(round((xs[q + 1] + 1.7) * k), 0, n)); }
    return (x, y) => { const i = floor((x + 1.7) * k), j = floor((y + 1.7) * k); return i >= 0 && j >= 0 && i < n && j < n && B[j * n + i] === 1; };
  };

  /* ---------- the bead layer ---------- */
  function Kit(cap, d) {
    const P = new Float32Array(cap * 3), Q = new Float32Array(cap * 3), C = new Float32Array(cap * 3), X = new Uint8Array(cap * 2), S = new Float32Array(cap); let n = 0, over = 0, M = ID;
    const val = (c, a, b, p, q) => typeof c === 'function' ? c(a, b, p, q) : c;
    const g = {
      d, aux: 0, mat: MATTE, W: null, sz: 1, P, Q, C, X, S, get n() { return n; }, get total() { return n + over; },
      put(p, q, c, aux, mat) {
        if (!c) return; if (n >= cap) { over++; return; } const i = n * 3;
        P[i] = M[0] * p[0] + M[1] * p[1] + M[2] * p[2] + M[3]; P[i + 1] = M[4] * p[0] + M[5] * p[1] + M[6] * p[2] + M[7]; P[i + 2] = M[8] * p[0] + M[9] * p[1] + M[10] * p[2] + M[11];
        Q[i] = M[0] * q[0] + M[1] * q[1] + M[2] * q[2]; Q[i + 1] = M[4] * q[0] + M[5] * q[1] + M[6] * q[2]; Q[i + 2] = M[8] * q[0] + M[9] * q[1] + M[10] * q[2];
        { const l = hyp(Q[i], Q[i + 1], Q[i + 2]) || 1; Q[i] /= l; Q[i + 1] /= l; Q[i + 2] /= l; } S[n] = g.sz; C[i] = c[0]; C[i + 1] = c[1]; C[i + 2] = c[2]; X[n * 2] = clamp(round(aux === undefined ? g.aux : aux), 0, 255); X[n * 2 + 1] = c.m !== undefined ? c.m : mat === undefined ? g.mat : mat; n++;
      },
      at(ms, fn) { const keep = M; for (const m of ms) M = mm(M, m); fn(); M = keep; },
      set(aux, mat, fn) { const a = g.aux, m = g.mat; g.aux = aux; if (mat !== undefined && mat !== null) g.mat = mat; fn(); g.aux = a; g.mat = m; },

      /* any surface f(u, v): rows an even distance apart, beads an even distance apart along each row */
      surf(f, o) {
        o = o || {}; const [u0, u1] = o.u || [0, 1], [v0, v1] = o.v || [0, 1], K = o.K || 32, KV = o.KV || 32, D = g.d, fl = o.flip ? -1 : 1;
        const lv = new Float32Array(KV + 1); for (const w of [.03, .36, .7]) { let a = f(mix(u0, u1, w), v0); for (let k = 1; k <= KV; k++) { const b = f(mix(u0, u1, w), mix(v0, v1, k / KV)); lv[k] += hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 3; a = b; } }
        for (let k = 1; k <= KV; k++) lv[k] += lv[k - 1];
        const LV = lv[KV], rows = max(1, round(LV / (D * .88)) + (o.wrapV ? 0 : 1)), lu = new Float32Array(K + 1), eu = (u1 - u0) * 1e-3, ev = (v1 - v0) * 1e-3; let kv = 0;
        for (let j = 0; j < rows; j++) {
          const tv = rows === 1 ? LV / 2 : o.wrapV ? j / rows * LV : j / (rows - 1) * LV; while (kv < KV - 1 && lv[kv + 1] < tv) kv++;
          const v = mix(v0, v1, (kv + (tv - lv[kv]) / ((lv[kv + 1] - lv[kv]) || 1)) / KV); let a = f(u0, v); lu[0] = 0;
          for (let k = 1; k <= K; k++) { const b = f(mix(u0, u1, k / K), v); lu[k] = lu[k - 1] + hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2]); a = b; }
          const LU = lu[K], m = max(1, round(LU / D) + (o.wrap ? 0 : 1)); let ku = 0;
          for (let i = 0; i < m; i++) {
            const tu = m === 1 ? LU / 2 : o.wrap ? (i + (j & 1) * .5) / m * LU : i / (m - 1) * LU; while (ku < K - 1 && lu[ku + 1] < tu) ku++;
            const u = mix(u0, u1, (ku + (tu - lu[ku]) / ((lu[ku + 1] - lu[ku]) || 1)) / K), p = f(u, v); let q;
            if (o.n) q = o.n(u, v, p); else { const a1 = f(u + eu, v), a2 = f(u - eu, v), b1 = f(u, v + ev), b2 = f(u, v - ev); q = norm(cross(sub(a1, a2), sub(b1, b2))); if (fl < 0) q = [-q[0], -q[1], -q[2]]; }
            const c = val(o.col, u, v, p, q), x = o.aux === undefined ? undefined : val(o.aux, u, v, p, q); g.put(p, q, c, x, o.mat);
            if (o.two) { const k2 = o.th || .008, c2 = o.back ? val(o.back, u, v, p, q) : c; g.put(add(p, q, -k2), [-q[0], -q[1], -q[2]], c2, x, o.mat); }
          }
        }
      },
      /* ---- flat art, laid like a mosaic: one row of beads exactly along every outline, then an even honeycomb inside ---- */
      em(x, y, z, q, c, aux, mat) { const W = g.W; if (!W) return g.put([x, y, z], q, c, aux, mat); const e = 2e-3, p = [x, y, z], a = W(p), t1 = norm(abs(q[2]) > .5 ? [q[2], 0, -q[0]] : [-q[1], q[0], 0]), t2 = cross(q, t1); g.put(a, norm(cross(sub(W(add(p, t1, e)), a), sub(W(add(p, t2, e)), a))), c, aux, mat); },
      /* loops: closed outlines (holes by even-odd) · z the face, h how thick, puff [height, width] rounds it like a cushion · returns the height of the face at x, y */
      cut(loops, o) {
        const D = g.d, z1 = o.z || 0, h = o.h || 0, F = o.puff ? field(loops) : null, ph = o.puff ? o.puff[0] : 0, pw = o.puff ? o.puff[1] : 1, hide = o.hide, ax = (x, y) => o.aux === undefined ? undefined : val(o.aux, x, y);
        const top = F ? (x, y) => { const t = clamp(F(x, y) / pw, 0, 1); return z1 + ph * t * (2 - t); } : () => z1, near = new Map(), key = (i, j) => i * 65536 + j;
        const close = (x, y, r) => { const i = floor(x / D), j = floor(y / D); for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) { const l = near.get(key(a, b)); if (l) for (const p of l) if ((p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y) < r * r) return true; } return false; };
        const s0 = g.sz, face = (x, y) => { if (hide && hide(x, y)) return; let q = [0, 0, 1]; if (F) { const e = .010, u = clamp((top(x + e, y) - top(x - e, y)) / (2 * e), -1.6, 1.6), v = clamp((top(x, y + e) - top(x, y - e)) / (2 * e), -1.6, 1.6); q = norm([-u, -v, 1]); g.sz = min(1.45, hyp(1, u, v)); } g.em(x, y, top(x, y), q, val(o.c, x, y), ax(x, y), o.mat); g.sz = s0; if (o.back) g.em(x, y, top(x, y) - h - D * .2, [-q[0], -q[1], -q[2]], o.back, ax(x, y), o.mat); };
        for (const l of loops) { let L = 0; const m = l.length, len = l.map((a, i) => { const b = l[(i + 1) % m], q = hyp(b[0] - a[0], b[1] - a[1]); L += q; return q; }), n = max(3, round(L / D)), st = L / n, rows = h ? max(1, round(h / D)) : 0; let i = 0, acc = 0;
          for (let k = 0; k < n; k++) { const s = k * st; while (i < m - 1 && acc + len[i] <= s) acc += len[i++]; const a = l[i], b = l[(i + 1) % m], t = len[i] ? (s - acc) / len[i] : 0, x = mix(a[0], b[0], t), y = mix(a[1], b[1], t); let u = (b[1] - a[1]) / (len[i] || 1), v = -(b[0] - a[0]) / (len[i] || 1); if (within(loops, x + u * .0025, y + v * .0025)) { u = -u; v = -v; }
            for (let r = 1; r <= rows; r++) g.em(x, y, z1 - h * r / rows, [u, v, 0], o.side || val(o.c, x, y), ax(x, y), o.mat);
            let X = x - u * D * .5, Y = y - v * D * .5; if (!within(loops, X, Y)) { X = x; Y = y; } if (close(X, Y, D * .62)) continue; const c = key(floor(X / D), floor(Y / D)); near.has(c) ? near.get(c).push([X, Y]) : near.set(c, [[X, Y]]); face(X, Y); } }
        let y0 = 9e9, y1 = -9e9; for (const l of loops) for (const p of l) { y0 = min(y0, p[1]); y1 = max(y1, p[1]); } const dy = D * .866;
        for (let j = Math.ceil(y0 / dy); j * dy < y1; j++) { const y = j * dy, xs = []; for (const l of loops) for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length]; if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); } xs.sort((a, b) => a - b); const sh = (j & 1) * .5;
          for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.ceil(xs[k] / D - sh); (i + sh) * D < xs[k + 1]; i++) { const x = (i + sh) * D; if (!close(x, y, D * .80)) face(x, y); } }
        return top;
      },
      /* a drawn line of changing width: rows of beads that follow it, both edges exact */
      pen(pts, w, c, o) {
        o = o || {}; const D = g.d, n = o.raw || pts.length < 3 ? pts.length - 1 : o.k || pts.length * 12, P = [], l = [0]; for (let i = 0; i <= n; i++) { P.push(n === pts.length - 1 ? pts[i] : spline(pts, i / n)); if (i) l.push(l[i - 1] + hyp(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); }
        const L = l[n], m = max(1, round(L / D)); let k = 0;
        for (let i = 0; i <= m; i++) { const s = L * i / m; while (k < n - 1 && l[k + 1] < s) k++; const a = P[k], b = P[k + 1], q = (l[k + 1] - l[k]) || 1, t = (s - l[k]) / q, x = mix(a[0], b[0], t), y = mix(a[1], b[1], t), nx = -(b[1] - a[1]) / q, ny = (b[0] - a[0]) / q, f = i / m, W = max(0, val(w, f) - D * .9), r = max(1, round(W / (D * .92)) + 1);
          for (let j = 0; j < r; j++) { const e = r === 1 ? 0 : (j / (r - 1) - .5) * W, X = x + nx * e, Y = y + ny * e; if (o.hide && o.hide(X, Y)) continue; g.em(X, Y, val(o.z || 0, X, Y), [0, 0, 1], c, o.aux === undefined ? undefined : val(o.aux, f), o.mat); } }
      },
      /* a picture in layers, back to front. What lies under a layer that rests on it is left out; free layers move, so nothing is left out below them */
      art(list) {
        const M = list.map(a => a.l && !a.free ? raster(a.l) : null);
        list.forEach((a, i) => { const up = []; for (let j = i + 1; j < list.length; j++) if (M[j] && (list[j].z || 0) - (list[j].h || 0) - (a.z || 0) < .03) up.push(M[j]); const m = .02, hide = up.length ? (x, y) => up.some(u => u(x, y) && u(x - m, y) && u(x + m, y) && u(x, y - m) && u(x, y + m)) : null;
          a.l ? g.cut(a.l, hide ? { ...a, hide } : a) : g.pen(a.p, a.w, a.c, hide ? { ...a, hide } : a); });
      },
      line(a, b, c, o) { const L = hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2]), m = max(2, round(L / g.d) + 1), q = (o && o.n) || [0, 0, 1]; for (let i = 0; i < m; i++) { const t = i / (m - 1); g.put([mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], q, val(c, t), o && o.aux, o && o.mat); } },
      quad(o, U, V, q, col, x) { // parallelogram with beads on all four edges
        const lu = hyp(U[0], U[1], U[2]), lv = hyp(V[0], V[1], V[2]), a = lu < g.d * .7 ? 1 : round(lu / g.d) + 1, b = lv < g.d * .7 ? 1 : round(lv / g.d) + 1;
        for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const s = a === 1 ? .5 : i / (a - 1), t = b === 1 ? .5 : j / (b - 1), p = [o[0] + U[0] * s + V[0] * t, o[1] + U[1] * s + V[1] * t, o[2] + U[2] * s + V[2] * t], e = (a > 4 && (i === 0 || i === a - 1)) || (b > 4 && (j === 0 || j === b - 1)); g.put(p, q, val(col, s, t, p, e), x); }
      },
      box(x, y, z, hx, hy, hz, col, o) {
        o = o || {}; const ed = o.edge, c = ed ? (s, t, p, e) => e ? ed : val(col, s, t, p) : col, X2 = [2 * hx, 0, 0], Y2 = [0, 2 * hy, 0], Z2 = [0, 0, 2 * hz], no = o.no || '';
        if (!no.includes('f')) g.quad([x - hx, y - hy, z + hz], X2, Y2, [0, 0, 1], c); if (!no.includes('b')) g.quad([x - hx, y - hy, z - hz], X2, Y2, [0, 0, -1], c);
        if (!no.includes('l')) g.quad([x - hx, y - hy, z - hz], Z2, Y2, [-1, 0, 0], c); if (!no.includes('r')) g.quad([x + hx, y - hy, z - hz], Z2, Y2, [1, 0, 0], c);
        if (!no.includes('d')) g.quad([x - hx, y - hy, z - hz], X2, Z2, [0, -1, 0], c); if (!no.includes('u')) g.quad([x - hx, y + hy, z - hz], X2, Z2, [0, 1, 0], c);
      },
      /* a bar with a square section from a to b, lying in the xy plane */
      bar(a, b, w, h, col, o) { const L = hyp(b[0] - a[0], b[1] - a[1]); g.at([T((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2] || 0), RZ(atan2(b[1] - a[1], b[0] - a[0]))], () => g.box(0, 0, 0, L / 2, w, h, col, o)); },
      /* cut-out plate: closed outlines in the xy plane (holes by even-odd), given thickness, optionally bent by warp */
      plate(loops, z0, z1, o) {
        const D = g.d, W = o.warp, em = (p, q, c) => { if (W) { const e = 1e-3, a = W(p), t1 = norm(abs(q[2]) > .5 ? [1, 0, 0] : [-q[1], q[0], 0]), t2 = cross(q, t1), A = sub(W(add(p, t1, e)), a), B = sub(W(add(p, t2, e)), a); g.put(a, norm(cross(A, B)), c, o.aux, o.mat); } else g.put(p, q, c, o.aux, o.mat); };
        let y0 = 9e9, y1 = -9e9; for (const l of loops) for (const p of l) { y0 = min(y0, p[1]); y1 = max(y1, p[1]); }
        const rows = max(1, round((y1 - y0) / (D * .9)));
        for (let j = 0; j < rows; j++) { const y = y0 + (j + .5) / rows * (y1 - y0), xs = []; for (const l of loops) for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length]; if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); } xs.sort((a, b) => a - b);
          for (let k = 0; k + 1 < xs.length; k += 2) { const m = max(1, round((xs[k + 1] - xs[k]) / D) + 1); for (let i = 0; i < m; i++) { const x = m === 1 ? (xs[k] + xs[k + 1]) / 2 : mix(xs[k], xs[k + 1], i / (m - 1)), c = val(o.col, x, y); em([x, y, z1], [0, 0, 1], c); if (!o.open) em([x, y, z0], [0, 0, -1], o.back ? val(o.back, x, y) : c); } } }
        const hz = max(1, round((z1 - z0) / D)) + 1;
        for (const l of loops) { let A = 0; for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length]; A += a[0] * b[1] - b[0] * a[1]; } const inside = loops.length > 1 && l !== loops[0], sg = (A > 0 ? 1 : -1) * (inside ? -1 : 1); let left = 0;
          for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length], L = hyp(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) continue; const q = [(b[1] - a[1]) / L * sg, -(b[0] - a[0]) / L * sg, 0]; let s = left; for (; s < L; s += D) { const t = s / L, x = mix(a[0], b[0], t), y = mix(a[1], b[1], t); for (let k = 0; k < hz; k++) { const c = (k === 0 || k === hz - 1) && o.edge ? o.edge : o.side || val(o.col, x, y); em([x, y, mix(z0, z1, k / (hz - 1))], q, c); } if (o.edge) em([x, y, z1 + D * .15], [0, 0, 1], o.edge); } left = s - L; } }
      },
      /* turned on a lathe: profile [r, y, colour?, material?] from the bottom of the axis to the top */
      lathe(prof, o) {
        o = o || {}; for (let i = 0; i + 1 < prof.length; i++) { const a = prof[i], b = prof[i + 1], dr = b[0] - a[0], dy = b[1] - a[1], l = hyp(dr, dy); if (l < 1e-6) continue; const c = a[2] || o.col, mt = a[3] === undefined ? o.mat : a[3];
          g.surf((u, v) => { const r = mix(a[0], b[0], v), t = u * TAU; return [r * cos(t), mix(a[1], b[1], v), r * sin(t)]; }, { wrap: true, KV: 2, K: o.K || 40, col: c, mat: mt, aux: o.aux, n: u => [cos(u * TAU) * dy / l, -dr / l, sin(u * TAU) * dy / l] }); }
      },
      turn(pts, o) { const k = o.k || 28, p = []; for (let i = 0; i <= k; i++) p.push(spline(pts, i / k)); g.lathe(p, o); }, // smooth profile
      ball(x, y, z, a, b, c, o) { g.surf((u, v) => { const t = u * TAU, e = (v - .5) * PI, k = cos(e); return [x + a * k * cos(t), y + b * sin(e), z + c * k * sin(t)]; }, { wrap: true, v: [.002, .998], col: o.col, mat: o.mat, aux: o.aux, n: (u, v) => { const t = u * TAU, e = (v - .5) * PI, k = cos(e); return norm([k * cos(t) / a, sin(e) / b, k * sin(t) / c]); } }); },
      /* tube along a path; r may vary, flat squashes the section */
      tube(path, r, o) {
        o = o || {}; const K = o.seg || 90, F = []; let up = o.up || [.13, .97, .21]; const rad = typeof r === 'function' ? r : () => r;
        for (let i = 0; i <= K; i++) { const t = i / K, a = path(max(0, t - 2e-3)), b = path(min(1, t + 2e-3)), tg = norm(sub(b, a)); let s = norm(cross(tg, up)); const w = cross(s, tg); if (!o.fix) up = w; F.push([path(t), s, w]); }
        const fr = v => { const f = clamp(v, 0, 1) * K, i = min(K - 1, floor(f)), t = f - i, A = F[i], B = F[i + 1]; return [path(clamp(v, 0, 1)), norm([mix(A[1][0], B[1][0], t), mix(A[1][1], B[1][1], t), mix(A[1][2], B[1][2], t)]), norm([mix(A[2][0], B[2][0], t), mix(A[2][1], B[2][1], t), mix(A[2][2], B[2][2], t)])]; };
        const fa = o.flat || 1; let lv = -1, lf; const at = v => v === lv ? lf : (lv = v, lf = fr(v));
        g.surf((u, v) => { const [p, s, w] = at(v), k = rad(v), c = cos(u * TAU) * k, q = sin(u * TAU) * k * fa; return [p[0] + s[0] * c + w[0] * q, p[1] + s[1] * c + w[1] * q, p[2] + s[2] * c + w[2] * q]; }, { wrap: true, K: 14, KV: o.KV || 60, col: o.col, mat: o.mat, aux: o.aux, n: (u, v) => { const [, s, w] = at(v), c = cos(u * TAU) * fa, q = sin(u * TAU); return norm([s[0] * c + w[0] * q, s[1] * c + w[1] * q, s[2] * c + w[2] * q]); } });
      },
      cone(a, b, r0, r1, o) { g.tube(t => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], t => mix(r0, r1, t), { seg: 2, KV: 4, ...o }); },
      ring(x, y, z, R0, r, o) { g.tube(t => [x + R0 * cos(t * TAU), y + R0 * sin(t * TAU), z], r, { up: [0, 0, 1], fix: true, ...o }); },
      facet(A, B, C, col, o) { // flat triangle, beads on its edges
        const q0 = norm(cross(sub(B, A), sub(C, A))), q = o && o.out && dot(q0, sub(A, o.out)) < 0 ? [-q0[0], -q0[1], -q0[2]] : q0, h = hyp(...sub(C, A)), rows = max(1, round(h / (g.d * .9)));
        for (let j = 0; j <= rows; j++) { const t = j / rows, a = add(A, sub(C, A), t), b = add(B, sub(C, B), t), L = hyp(...sub(b, a)), m = max(1, round(L / g.d) + 1); for (let i = 0; i < m; i++) { const s = m === 1 ? 0 : i / (m - 1), p = add(a, sub(b, a), s), e = i === 0 || i === m - 1 || j === 0; g.put(p, q, val(col, p, e, q), o && o.aux, o && o.mat); } }
      },
      /* a relief: z = f(x, y) inside an outline, beads evenly spaced along the slopes */
      relief(loop, f, o) {
        let y0 = 9e9, y1 = -9e9; for (const p of loop) { y0 = min(y0, p[1]); y1 = max(y1, p[1]); } const e = 2e-3; let y = y0 + g.d * .4;
        while (y < y1) { const xs = []; for (let i = 0; i < loop.length; i++) { const a = loop[i], b = loop[(i + 1) % loop.length]; if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); } xs.sort((a, b) => a - b); let st = 0, sn = 0;
          for (let k = 0; k + 1 < xs.length; k += 2) { const K = 60, l = [0]; let z = f(xs[k], y); for (let i = 1; i <= K; i++) { const w = f(mix(xs[k], xs[k + 1], i / K), y); l[i] = l[i - 1] + hyp((xs[k + 1] - xs[k]) / K, w - z); z = w; } const m = max(1, round(l[K] / g.d) + 1); let q = 0;
            for (let i = 0; i < m; i++) { const t = m === 1 ? 0 : i / (m - 1) * l[K]; while (q < K - 1 && l[q + 1] < t) q++; const x = mix(xs[k], xs[k + 1], (q + (t - l[q]) / ((l[q + 1] - l[q]) || 1)) / K), zx = (f(x + e, y) - f(x - e, y)) / (2 * e), zy = (f(x, y + e) - f(x, y - e)) / (2 * e), rim = i === 0 || i === m - 1; st += min(3, abs(zy)); sn++; const c = o.col(x, y, rim); g.put([x, y, f(x, y)], norm([-zx, -zy, 1]), c, o.aux ? o.aux(x, y) : undefined, o.mat); } }
          y += g.d * .88 / sqrt(1 + pow(sn ? st / sn : 0, 2)); }
      }
    };
    return g;
  }
  const loopOf = (pts, k) => { const o = []; for (let i = 0; i < k; i++) o.push(spline(pts, i / (k - 1))); return o; };
  const arc = (x, y, r, a, b, k) => { const o = []; for (let i = 0; i <= k; i++) { const t = mix(a, b, i / k); o.push([x + r * cos(t), y + r * sin(t)]); } return o; };
  const tag = (c, m) => { const o = c.slice(); o.m = m; return o; }; // a colour that carries its own material
  const mGOLD = tag(GOLD, METAL), mPG = tag(PGOLD, METAL), lSHU = tag(SHU, LACQ), lDSHU = tag(DSHU, LACQ), lSUMI = tag(SUMI, LACQ), lIRON = tag(IRON, LACQ), mSTEEL = tag(STEEL, METAL);

  /* ---------- outlines ---------- */
  const circ = (x, y, r, k) => arc(x, y, r, 0, TAU, k || 120).slice(0, -1), rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const INK = hex(0x131316), INK2 = hex(0x26262B), CRIM = hex(0xB01218), DCRIM = hex(0x7E0A10), ROSE = hex(0xD2455A), DROSE = hex(0xB02F45), WHITE = hex(0xFBF9F4), GREY = hex(0x9A9A9E), LGREY = hex(0xCFCFD0), BEIGE = hex(0xEBD9BA);
  const lINK = tag(INK, LACQ), lCRIM = tag(CRIM, LACQ), lROSE = tag(ROSE, LACQ), lWHITE = tag(WHITE, LACQ);
  // closed outline around a line whose width changes along the way
  const ribbon = (pts, w, k) => { const A = [], B = []; k = k || 60; for (let i = 0; i <= k; i++) { const t = i / k, p = spline(pts, t), a = spline(pts, max(0, t - .004)), b = spline(pts, min(1, t + .004)), dx = b[0] - a[0], dy = b[1] - a[1], l = hyp(dx, dy) || 1, h = w(t) / 2; A.push([p[0] + dy / l * h, p[1] - dx / l * h]); B.push([p[0] - dy / l * h, p[1] + dx / l * h]); } return [...A, ...B.reverse()]; };
  // the outline of several overlapping circles, seen from the middle: a cloud, or a pad of pine needles
  const lobes = (x, y, C, k) => { const o = []; k = k || 200; for (let i = 0; i < k; i++) { const a = i / k * TAU, u = cos(a), v = sin(a); let m = 0; for (const c of C) { const b = c[0] * u + c[1] * v, q = b * b - c[0] * c[0] - c[1] * c[1] + c[2] * c[2]; if (q >= 0) m = max(m, b + sqrt(q)); } o.push([x + u * m, y + v * m]); } return o; };
  const cloud = (x, y, r, e, turn) => { const C = [[0, 0, .60 * r + e]]; for (let i = 0; i < 5; i++) { const a = (turn || 0) + i / 5 * TAU; C.push([cos(a) * .54 * r, sin(a) * .54 * r, .47 * r + e]); } return lobes(x, y, C); };
  // the curl cut into a cloud. s: which way round
  const curl = (x, y, r, a0, s) => { const P = []; for (let i = 0; i <= 14; i++) { const t = i / 14, a = a0 + s * t * 5.1, q = r * (.10 + .64 * pow(t, .85)); P.push([x + cos(a) * q, y + sin(a) * q]); } return ribbon(P, t => r * (.045 + .125 * pow(sin(PI * clamp(.10 + t * .90, 0, 1)), .8)), 90); };

  /* =====================================================================
     1 · Koi and sun. aux 1–3 the sun, 10 and 20 the two fish; they are drawn straight and swim round in the engine
     ===================================================================== */
  function koi(g) {
    const S = .40; [[S, CRIM], [S * .74, hex(0xC21A1E)], [S * .46, hex(0xD42A28)]].forEach(([r, c], i) => g.set(i + 1, LACQ, () => {
      g.cut([circ(0, 0, r)], { z: .03 + i * .034, h: i ? .034 : .07, c, side: DCRIM, hide: i < 2 ? (x, y) => hyp(x, y) < [S * .74, S * .46][i] - .03 : null });
      for (const q of [.90, .80]) g.pen(arc(0, 0, r * q, q * 20, q * 20 + 4.6, 60), t => .012 * sin(PI * t) + .004, DCRIM, { raw: 1, z: .03 + i * .034 + g.d * .7 }); }));
    const half = x => { const P = [[.012], [.040], [.082], [.125], [.158], [.172], [.166], [.142], [.112], [.074]], t = clamp((x + .62) / 1.16, 0, 1); return x > .54 ? 0 : spline(P, t)[0]; };
    const body = []; { const up = []; for (let i = 0; i <= 80; i++) { const x = -.62 + 1.16 * i / 80; up.push([x, half(x)]); } const nose = arc(.54, 0, .074, PI / 2, -PI / 2, 16).slice(1, -1); body.push(...up, ...nose, ...up.slice().reverse().map(p => [p[0], -p[1]])); }
    for (let k = 0; k < 2; k++) g.set(10 + 10 * k, LACQ, () => {
      const list = [];
      // tail: two long lobes and the veil between them
      for (const s of [1, -1]) list.push({ l: [ribbon([[-.56, s * .004], [-.76, s * .075], [-.95, s * .165], [-1.16, s * .20]], t => .012 + .165 * pow(sin(PI * clamp(t * .92 + .04, 0, 1)), 1.1), 50)], z: -.005 - (s > 0 ? 0 : .012), h: .014, c: GREY, side: INK, back: GREY, free: 1 });
      for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const f = i / 5; list.push({ p: [[-.58, s * .004], [-.78, s * (.035 + .085 * f)], [-.98, s * (.105 + .125 * f)], [-1.10 - .04 * sin(f * PI), s * (.135 + .125 * f)]], w: t => .024 * (1 - t * .8), c: INK, z: .010, mat: MATTE }); }
      // fins at the shoulder and near the tail
      const fin = (x, s, L, W, n) => { const b = [x, s * half(x) * .80], e = [x - L * .72, s * (half(x) + L * .78)], m = [x - L * .20, s * (half(x) + L * .46)]; list.push({ l: [ribbon([b, m, e], t => .03 + W * pow(sin(PI * clamp(.10 + t * .86, 0, 1)), .9), 40)], z: .012, h: .012, c: LGREY, side: INK, back: LGREY, free: 1 });
        for (let i = 0; i < n; i++) { const f = i / (n - 1) - .5; list.push({ p: [[b[0] - f * .02, b[1]], [m[0] - f * W * .62, m[1] + s * -f * W * .30], [e[0] - f * W * .50 + .02, e[1] - s * (f * W * .34 + .03)]], w: t => .020 * (1 - .75 * t), c: INK, z: .012 + g.d * .8, mat: MATTE }); } };
      fin(.26, 1, .27, .17, 7); fin(.26, -1, .27, .17, 7); fin(-.24, 1, .15, .09, 4); fin(-.24, -1, .15, .09, 4);
      g.art(list);
      const top = g.cut([body], { z: .02, h: .045, c: INK, puff: [.085, .17], side: INK }); const Z = (x, y) => top(x, y) + g.d * .9;
      // white brush marks along the back, the gills, eyes and barbels
      for (let i = 0; i < 9; i++) { const x = .22 - i * .094, w = half(x); g.pen([[x + .030, .004], [x - .034, -.004]], .0145, lWHITE, { z: Z }); if (i < 7) for (const s of [1, -1]) g.pen([[x - .010, s * w * .52], [x - .058, s * w * .47]], .009, LGREY, { z: Z }); }
      for (const s of [1, -1]) { g.pen([[.345, s * .040], [.300, s * .090], [.315, s * .132]], .011, lWHITE, { z: Z }); g.pen(circ(.470, s * .078, .0125, 24).concat([[.4825, s * .078]]), .0065, lWHITE, { raw: 1, z: Z }); g.pen([[.585, s * .040], [.650, s * .085], [.665, s * .140]], t => .013 * (1 - .6 * t), INK, { z: .03 }); }
      g.pen([[.12, 0], [-.02, 0], [-.18, 0]], t => .030 * sin(PI * t) + .004, INK2, { z: (x, y) => top(x, y) + .03 });
    });
  }

  /* =====================================================================
     2 · Orizuru, a paper crane. aux 0 body · 1, 2 wings · 3 neck and head · 4 tail (+ base: which crane)
     ===================================================================== */
  function crane(g, base, plain) {
    const pale = plain === 2, edge = pale ? INK2 : WHITE, sh = [.075, .105, .135, .09, .12];
    const plane = (A, B, C) => { const X = norm(sub(B, A)), Z = norm(cross(sub(B, A), sub(C, A))), Y = cross(Z, X); return [X[0], Y[0], Z[0], A[0], X[1], Y[1], Z[1], A[1], X[2], Y[2], Z[2], A[2]]; };
    // one fold of paper: a cut triangle, white along the crease, both faces covered
    const fold = (A, B, C, i, deco) => { const v = sh[i % 5], c = pale ? dark(WHITE, 1.06 - v * 1.6) : [v, v, v * 1.08], L = hyp(...sub(B, A)), X = norm(sub(B, A)), q = sub(C, A), cx = dot(q, X), cy = sqrt(max(0, dot(q, q) - cx * cx)), w = plain ? .013 : .010, tri = [[0, 0], [L, 0], [cx, cy]];
      for (const back of [0, 1]) g.at(back ? [plane(A, B, C), T(0, 0, -.004), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0]] : [plane(A, B, C), T(0, 0, .004)], () => { g.cut([tri], { c, z: 0 }); if (!pale || g.d < .032) for (let k = 0; k < 3; k++) { const a = tri[k], b = tri[(k + 1) % 3]; g.pen([a, b], w, edge, { z: g.d * .7 }); } if (deco && !plain) deco(L, cx, cy); }); };
    // cloud scrolls, stencilled in white
    const scroll = (x, y, r) => { for (const [dx, dy, k, s] of [[0, 0, 1, 1], [-1.02, -.30, .74, -1], [.98, -.34, .80, 1], [.05, -.92, .66, -1]]) { const P = []; for (let i = 0; i <= 12; i++) { const t = i / 12, a = 1.2 + s * t * 7.4, q = r * k * (.10 + .56 * t); P.push([x + dx * r + cos(a) * q, y + dy * r + sin(a) * q]); } g.pen(P, r * .17, WHITE, { z: g.d * .8, k: 70 }); } };
    g.set(base, MATTE, () => { const F = [-.42, -.34, 0], B = [.42, -.34, 0], K = [0, -.56, 0], H = [0, .06, 0];
      for (const s of [1, -1]) { const S = [0, -.24, s * .20]; fold(F, K, S, 0); fold(K, B, S, 1); fold(F, S, H, 2); fold(S, B, H, 3); } });
    for (const s of [1, -1]) g.set(base + (s > 0 ? 1 : 2), MATTE, () => { const a = [-.33, -.16, s * .07], m = [.02, -.10, s * .17], b = [.33, -.16, s * .07], t = [.10, .66, s * .66];
      fold(a, m, t, s > 0 ? 1 : 3); fold(m, b, t, s > 0 ? 4 : 0, (L, cx, cy) => scroll(mix(L * .44, cx, .17), cy * .195, .066)); fold(a, [-.10, .20, s * .36], [-.40, .02, s * .30], 2, (L, cx, cy) => scroll(mix(L * .52, cx, .26), cy * .46, .044)); });
    g.set(base + 3, MATTE, () => { const a = [-.46, -.38, 0], n = [-.86, .50, 0], bk = [-1.13, .32, 0]; for (const s of [1, -1]) { fold(a, [-.17, -.13, s * .10], n, s > 0 ? 2 : 4); fold(n, [-.80, .335, s * .045], bk, 1); } });
    g.set(base + 4, MATTE, () => { const a = [.46, -.38, 0], n = [.92, .84, 0]; for (const s of [1, -1]) fold(a, [.17, -.13, s * .10], n, s > 0 ? 3 : 0); });
  }
  function tsuru(g) { crane(g, 0); }

  /* a cord's end: beads, cap and a skirt of threads */
  function tassel(g, x, y, k, aux, bead) {
    g.set(aux, LACQ, () => { g.ball(x, y - .06 * k, 0, .060 * k, .058 * k, .060 * k, { col: bead || CRIM }); g.ball(x, y - .165 * k, 0, .048 * k, .046 * k, .048 * k, { col: INK });
      g.at([T(x, y, 0)], () => { g.turn([[.012, -.205], [.055, -.225], [.074, -.275], [.062, -.335], [.052, -.35]].map(p => [p[0] * k, p[1] * k]).reverse(), { col: INK, k: 14 }); for (const q of [-.300, -.325]) g.lathe([[.071 * k, q * k - .009 * k], [.071 * k, q * k + .009 * k]], { col: bead || CRIM });
        for (const [r, m] of [[1, 30], [.62, 20]]) g.surf((u, v) => { const t = u * TAU, R = k * r * (.050 + .070 * pow(v, .7) + .006 * cos(t * m)); return [R * cos(t), k * (-.345 - .56 * v - .025 * sin(t * 5 + r * 9) * v), R * sin(t)]; }, { wrap: true, K: 160, KV: 10, flip: true, mat: MATTE, col: (u, v) => { const s = abs(fract(u * m) - .5); return s < .16 ? hex(0x4A4A50) : INK; } }); }); });
  }

  /* =====================================================================
     3 · Sensu, the folding fan, pivot at 0,0. aux 1 the leaf · 20–38 the ribs · 5 cord and tassel
     ===================================================================== */
  const FAN = 1.256;
  function sensu(g, small) {
    const R1 = 1.50, R0 = .74, n = 18, th = p => atan2(p[0], p[1]), sect = (r0, r1, a, k) => { const o = []; for (let i = 0; i <= k; i++) { const t = -a + 2 * a * i / k; o.push([r1 * sin(t), r1 * cos(t)]); } for (let i = k; i >= 0; i--) { const t = -a + 2 * a * i / k; o.push([r0 * sin(t), r0 * cos(t)]); } return o; };
    const fold = p => { const f = (th(p) + FAN) / (2 * FAN) * n, q = abs(fract(f / 2) * 2 - 1); return [p[0], p[1], p[2] + .034 * (q * 2 - 1) * hyp(p[0], p[1])]; };
    g.set(1, MATTE, () => { g.W = fold; const L = [{ l: [sect(R0, R1, FAN, 140)], z: 0, h: .012, c: WHITE, side: INK }, { l: [circ(-.20, 1.09, .285)], z: g.d * .9, c: CRIM }];
      for (let i = 0; i <= n; i++) { const t = -FAN + 2 * FAN * i / n; L.push({ p: [[sin(t) * R0, cos(t) * R0], [sin(t) * R1, cos(t) * R1]], w: i % 2 ? .010 : .015, c: i % 2 ? GREY : INK, z: g.d * 1.7 }); }
      for (const r of [R0 + .008, R1 - .010]) L.push({ p: arc(0, 0, r, PI / 2 - FAN, PI / 2 + FAN, 120), raw: 1, w: .022, c: INK, z: g.d * 1.9 });
      if (!small) { // smoke: three drawn lines that hook back on themselves
        // bands of mist across the leaf: level strokes that follow its curve
        for (const [a, r, k, c] of [[-.92, 1.38, .20, INK], [-.80, 1.32, .26, INK], [-.98, 1.26, .13, GREY], [-.62, .90, .22, INK], [-.78, .84, .15, GREY], [.52, 1.36, .30, INK], [.70, 1.30, .26, INK], [.46, 1.24, .14, GREY], [.66, .96, .26, INK], [.86, .90, .20, INK], [.60, .85, .12, GREY]]) L.push({ p: arc(0, 0, r, PI / 2 - a - k, PI / 2 - a + k, 24), raw: 1, w: t => .005 + .024 * pow(sin(PI * t), .7), c, z: g.d * 2.1 }); }
      g.sz = 1.14; g.art(L); g.sz = 1; g.W = null; });
    for (let i = 0; i <= n; i++) { const t = -FAN + 2 * FAN * i / n, ed = i === 0 || i === n, r1 = ed ? R1 + .02 : R0 + .03, w0 = ed ? .034 : .018, w1 = ed ? .062 : .046, c = cos(t), s = sin(t), at = (r, q) => [s * r + c * q, c * r - s * q];
      g.set(20 + i, LACQ, () => g.cut([[at(-.09, -w0), at(-.09, w0), at(r1, w1 / 2 + (ed ? .008 : 0)), at(r1, -w1 / 2)]], { z: ed ? .055 : -.030 + .0025 * i, h: ed ? .05 : .014, c: INK, side: INK2 })); }
    g.set(5, LACQ, () => { g.cut([circ(0, 0, .034, 40)], { z: .085, h: .05, c: lCRIM });
      if (!small) { g.tube(t => spline([[0, -.02, .05], [-.20, -.20, .08], [-.30, -.05, .08], [-.16, .02, .10], [-.06, -.22, .08], [0, -.40, .05]], t), .0125, { col: (u, v) => fract(v * 60 + u) < .2 ? GREY : INK, seg: 80, KV: 80 }); g.tube(t => spline([[0, -.02, .05], [.17, -.16, .08], [.24, -.32, .08], [.10, -.36, .10], [0, -.40, .05]], t), .0125, { col: (u, v) => fract(v * 50 + u) < .2 ? GREY : INK, seg: 60, KV: 60 }); } });
    if (!small) tassel(g, 0, -.40, .80, 5);
  }
  function ogi(g) { sensu(g); }

  /* =====================================================================
     4 · Kumo, a cloud drawn in one stroke. aux: how far along the stroke
     ===================================================================== */
  const puffy = (g, l, aux, e) => g.cut(l, { z: .06, h: .10, c: CRIM, puff: [.075, .15], side: DCRIM, aux });
  function kumo(g) {
    g.mat = LACQ; const R = .52, TP = []; for (let i = 0; i <= 8; i++) { const a = -1.9 + i / 8 * 2.35, r = R * (1.19 + .02 * i / 8); TP.push([cos(a) * r, sin(a) * r]); }
    TP.push([.44, .62], [.16, .80], [.10, 1.00], [.27, 1.22], [.25, 1.46], [.14, 1.70]);
    const w = t => t < .55 ? .010 + .145 * pow(sin(PI * t / 1.02), 1.3) : .150 * pow(1 - (t - .55) / .45, 1.15) * 1 + .008, x = e => ribbon(TP, t => w(t) + e, 150), up = (p, q) => 90 + clamp(q + .6, 0, 2.3) / 2.3 * 160, sm = [-.02, -.98, .215], E = .034;
    g.set(1, MATTE, () => { g.art([{ l: [cloud(0, 0, R, E, .3)], z: -.045, h: .03, c: WHITE, aux: 1 }, { l: [x(E * 2)], z: -.046, h: .03, c: WHITE, aux: up, free: 1 }, { l: [cloud(sm[0], sm[1], sm[2], E, .9)], z: -.045, h: .03, c: WHITE, aux: 60, free: 1 }, { l: [circ(.02, -1.34, .036 + E, 50)], z: -.045, h: .03, c: WHITE, aux: 80, free: 1 }]); });
    puffy(g, [cloud(0, 0, R, 0, .3), curl(0, .01, R, 2.6, 1)], 1); g.cut([x(0)], { z: .02, h: .06, c: CRIM, puff: [.045, .07], side: DCRIM, aux: up });
    g.cut([cloud(...sm, 0, .9), curl(sm[0], sm[1], sm[2], .6, -1)], { z: .02, h: .06, c: CRIM, puff: [.04, .08], side: DCRIM, aux: 60 }); g.cut([circ(.02, -1.34, .036, 50)], { z: .02, h: .06, c: CRIM, puff: [.02, .036], side: DCRIM, aux: 80 });
  }

  /* =====================================================================
     10 · Nagare, the same cloud running on the wind. aux 1 body · 2 small cloud · 3 dot · 10–250 along the tail
     ===================================================================== */
  function nagare(g) {
    g.mat = LACQ; const R = .56, C = [-.42, 0], TP = []; for (let i = 0; i <= 8; i++) { const a = 3.45 + i / 8 * 2.35, r = R * 1.19; TP.push([C[0] + cos(a) * r, C[1] + sin(a) * r]); }
    TP.push([.36, .06], [.60, .26], [.86, .20], [1.10, -.02], [1.36, .02], [1.66, .16]);
    const w = t => t < .55 ? .010 + .150 * pow(sin(PI * t / 1.02), 1.3) : .155 * pow(1 - (t - .55) / .45, 1.1) + .008, ax = p => 10 + clamp((p + 1) / 2.7, 0, 1) * 240;
    g.cut([ribbon(TP, w, 160)], { z: .02, h: .07, c: CRIM, puff: [.045, .07], side: DCRIM, aux: ax }); puffy(g, [cloud(C[0], C[1], R, 0, 0), curl(C[0], C[1], R, 1.2, 1)], 1);
    g.cut([cloud(-1.26, .10, .23, 0, .5), curl(-1.26, .10, .23, 3.6, -1)], { z: .02, h: .06, c: CRIM, puff: [.04, .08], side: DCRIM, aux: 2 }); g.cut([circ(-1.62, .08, .042, 50)], { z: .02, h: .06, c: CRIM, puff: [.02, .042], side: DCRIM, aux: 3 });
    for (const [y, a, b] of [[.62, .10, 1.25], [.46, .62, 1.60], [-.42, .30, 1.45], [-.60, -.10, .78]]) g.pen([[a, y], [(a + b) / 2, y + .02], [b, y]], t => .022 * pow(sin(PI * t), .7) + .004, INK, { z: 0, aux: t => 10 + t * 240 }); // speed lines, inked
  }

  /* =====================================================================
     Pictures in black frames, cut in layers one behind another. a(k): the part number, or a fixed one inside the triptych
     ===================================================================== */
  const PW = 1.14, PH = .68, IW = PW - .045, IH = PH - .045;
  const frame = (g, a) => { g.set(a(0), LACQ, () => g.cut([rect(-PW, -PH, PW, PH), rect(-IW, -IH, IW, IH)], { z: .17, h: .23, c: INK, side: INK2 })); };
  const paper = a => ({ l: [rect(-IW - .02, -IH - .02, IW + .02, IH + .02)], z: -.05, c: WHITE, aux: a(0) });
  // a drawn band of cloud: runs, hooks back and runs on
  const band = (x, y, L, s, c, aux, z) => [{ p: [[x - s * L, y + .045], [x - s * L * .30, y + .055], [x + s * L * .10, y + .045], [x + s * L * .02, y + .012], [x - s * L * .16, y - .004], [x + s * L * .10, y - .020], [x + s * L * .62, y - .024], [x + s * L, y - .018]], w: t => .010 + .020 * pow(sin(PI * t), .8), c, aux, z: z || .0, k: 90 }, { p: [[x - s * L * .62, y - .062], [x, y - .070], [x + s * L * .34, y - .064]], w: t => .007 + .014 * sin(PI * t), c, aux, z: z || .0 }];
  function dawn(g, a) {
    frame(g, a); g.art([paper(a), ...band(-.66, .02, .34, 1, ROSE, a(3), .0), ...band(.80, -.24, .22, -1, ROSE, a(4), .0), ...band(-.72, -.40, .30, 1, DROSE, a(5), .09), { l: [circ(.20, -.24, .43)], z: .05, h: .035, c: ROSE, side: DROSE, aux: a(1), free: 1 }, ...band(.26, -.36, .40, 1, WHITE, a(4), .10),
      ...[[-.48, .40, .11, 11], [-.27, .34, .085, 12], [-.10, .45, .065, 13]].flatMap(([x, y, s, k]) => [-1, 1].map(e => ({ p: [[x, y], [x + e * s * .42, y + s * .46], [x + e * s, y + s * .30]], w: t => .021 * (1 - t * .75), c: INK, aux: a(k), z: .06 })))]);
  }
  function peak(g, a) {
    const M = x => { const q = x + .28, s = q < 0 ? -q : q; return -.42 + .92 * pow(max(0, 1 - s / (q < 0 ? .80 : 1.02)), 1.42); }, ridge = []; for (let i = 0; i <= 90; i++) { const x = -1.08 + 1.82 * i / 90; ridge.push([x, min(.44, M(x)) + (abs(x + .28) < .07 ? .012 * cos((x + .28) * 90) : 0)]); }
    const hill = (y0, A, f, ph, c, z, k) => { const o = [[-IW, -IH]]; const up = []; for (let i = 0; i <= 100; i++) { const x = mix(-IW, IW, i / 100); up.push([x, y0 + A * sin(x * f + ph) + A * .45 * sin(x * f * 2.7 + ph * 2)]); } return { l: [[[IW, -IH], [-IW, -IH], ...up]], z, h: .025, c, side: INK2, aux: a(k), free: 1 }; };
    const snow = []; for (let i = 0; i <= 60; i++) { const x = -.66 + .84 * i / 60; snow.push([x, min(.44, M(x)) - .020 + (abs(x + .28) < .07 ? .012 * cos((x + .28) * 90) : 0)]); } const jag = [[.18, -.10], [.10, -.02], [.06, -.17], [-.03, -.03], [-.08, -.22], [-.17, -.05], [-.23, -.25], [-.31, -.05], [-.39, -.21], [-.44, -.06], [-.53, -.19], [-.58, -.09], [-.66, -.16]];
    frame(g, a); g.art([paper(a), ...band(.72, .30, .28, -1, GREY, a(8), -.02), { l: [circ(.50, .36, .115)], z: -.01, h: .02, c: CRIM, side: DCRIM, aux: a(1), free: 1 }, { l: [[...ridge, [.74, -.62], [-1.08, -.62]]], z: .02, h: .03, c: INK, side: INK2, aux: a(2), free: 1 }, { l: [[...snow, ...jag]], z: .034, c: WHITE, aux: a(2), free: 1 },
      ...[[-.30, .36, -.38, .10, .012], [-.24, .34, -.16, .10, .012], [-.34, .20, -.47, .00, .010], [-.19, .22, -.04, .04, .010], [-.28, .20, -.26, .02, .009]].map(([x, y, u, v, w]) => ({ p: [[x, y], [mix(x, u, .5) + .008, mix(y, v, .5)], [u, v]], w: t => w * (1.3 - t) + .003, c: INK, aux: a(2), z: .034 + .008 })),
      hill(-.33, .035, 3.1, .6, INK, .07, 3), hill(-.43, .030, 2.6, 2.4, WHITE, .095, 4), hill(-.50, .034, 3.4, 4.2, INK, .12, 5)]);
  }
  function pine(g, a) {
    const pad = (x, y, w, h, k, z) => { const C = []; for (let i = 0; i < 7; i++) { const t = i / 6 * 2 - 1; C.push([t * w * .74, h * (.30 - .55 * t * t) + .03 * h * sin(i * 2.4), h * (.62 - .22 * abs(t))]); } C.push([0, -h * .10, h * .55]); const e = lobes(x, y, C); return [{ l: [e], z, h: .035, c: INK, side: INK2, aux: a(k), free: 1 }, ...[-.42, .05, .46].map(q => ({ p: arc(x + q * w, y - h * .10, h * .42, .5, 2.64, 12), raw: 1, w: t => .012 * sin(PI * t) + .003, c: GREY, aux: a(k), z: z + g.d * .9 }))]; };
    const limb = (p, w0, w1, z) => ({ l: [ribbon(p, t => mix(w0, w1, pow(t, .8)), 50)], z, h: .04, c: INK, side: INK2, aux: a(2), free: 1 });
    frame(g, a); g.art([paper(a), ...band(-.66, .28, .36, 1, INK, a(8), -.02), ...band(-.62, -.40, .32, -1, GREY, a(9), -.02), { l: [circ(-.62, .02, .155)], z: -.01, h: .02, c: ROSE, side: DROSE, aux: a(1), free: 1 },
      limb([[1.09, -.60], [.86, -.44], [.70, -.22], [.66, .00], [.56, .20]], .19, .05, .05), limb([[.80, -.36], [.52, -.26], [.30, -.24], [.10, -.16]], .085, .026, .045), limb([[.66, -.02], [.80, .12], [.92, .22]], .065, .024, .045), limb([[.66, .02], [.44, .10], [.24, .20]], .055, .02, .045),
      ...pad(.56, .38, .36, .165, 10, .10), ...pad(.06, -.08, .25, .115, 11, .09), ...pad(.90, .27, .17, .110, 12, .12), ...pad(.20, .24, .19, .10, 13, .08)]);
  }
  const own = k => k;
  function asahi(g) { dawn(g, own); }
  function fuji(g) { peak(g, own); }
  function matsu(g) { pine(g, own); }
  function sanmai(g) { // all three, hung one below another. aux = panel
    const D = g.d, k = .50; [dawn, peak, pine].forEach((f, i) => { const y = .745 - .745 * i; g.at([T(0, y, 0), [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0]], () => { g.d = D / k; f(g, () => i + 1); g.d = D; });
      g.set(i + 1, LACQ, () => { for (const s of [-1, 1]) { g.tube(t => [s * .40, y + .335 + .075 * t, .06], .0075, { col: CRIM, seg: 3, KV: 3 }); if (i < 3) g.ball(s * .40, y + .3725, .06, .017, .017, .017, { col: INK }); } }); });
    g.set(0, LACQ, () => { g.at([T(0, 1.17, .06), RZ(PI / 2)], () => { g.lathe([[.026, -.68], [.026, .68]], { col: INK, K: 20 }); for (const s of [-1, 1]) g.lathe([[.036, s * .70 - .03], [.036, s * .70 + .03]], { col: CRIM, K: 20 }); }); });
  }

  /* =====================================================================
     7 · Tobi: three cranes round a red sun. aux 200 the sun · 1 + 8k + part each crane, in its own coordinates
     ===================================================================== */
  function tobi(g) {
    const D = g.d; g.set(200, LACQ, () => { g.cut([circ(0, 0, .86, 200)], { z: -.42, h: .05, c: ROSE, side: DROSE }); for (const [y, a, b] of [[-.30, -.96, -.18], [-.38, -.70, .30], [-.22, .34, 1.02], [.34, .46, .98]]) g.pen([[a, y], [(a + b) / 2, y + .012], [b, y]], t => .030 * pow(sin(PI * t), .6) + .004, WHITE, { z: -.40 }); });
    g.d = D / .40; for (let k = 0; k < 3; k++) crane(g, 1 + 8 * k, 1); g.d = D;
  }

  /* =====================================================================
     8 · Torii in a round seal. aux 1 sun · 2 gate · 3 hill and waves
     ===================================================================== */
  function gateArt(g, k, x, y, z, h, c, side) { // the gate itself, seen from the front, feet at y
    const P = (a, b) => [x + a * k, y + b * k], cut = l => g.cut([l.map(p => P(...p))], { z, h, c, side });
    for (const s of [-1, 1]) { cut([[s * .47, 0], [s * .585, 0], [s * .505, .98], [s * .405, .98]]); cut([[s * .445, 0], [s * .61, 0], [s * .605, .055], [s * .45, .055]]); }
    cut([[-.66, .66], [.66, .66], [.66, .755], [-.66, .755]]); cut([[-.045, .75], [.045, .75], [.045, .98], [-.045, .98]]);
    const top = (b, t, w, rise) => { const o = []; for (let i = 0; i <= 40; i++) { const u = i / 20 - 1; o.push([u * w * .96, b + rise * pow(abs(u), 2.4)]); } for (let i = 40; i >= 0; i--) { const u = i / 20 - 1; o.push([u * w, t + rise * pow(abs(u), 2.4) * 1.15]); } return o; }; cut(top(.955, 1.045, .80, .05)); cut(top(1.055, 1.150, .90, .075));
  }
  function torii(g) {
    const chord = (y0, f) => { const o = [], R = .955, a0 = Math.asin(y0 / R); for (let i = 0; i <= 80; i++) { const a = PI - a0 + (PI + 2 * a0) * i / 80; o.push([R * cos(a), R * sin(a)]); } const x0 = R * cos(a0); for (let i = 1; i < 60; i++) { const x = mix(x0, -x0, i / 60); o.push([x, y0 + f(x) - f(x0)]); } return o; };
    g.set(0, MATTE, () => { g.cut([circ(0, 0, 1.06, 220)], { z: -.04, h: .07, c: BEIGE, side: INK }); g.pen(arc(0, 0, 1.035, 0, TAU, 200), .042, INK, { raw: 1, z: -.04 + g.d * .9 }); g.pen(arc(0, 0, .985, 0, TAU, 200), .010, INK, { raw: 1, z: -.04 + g.d * .9 }); });
    g.set(1, LACQ, () => g.cut([circ(0, .16, .56, 160)], { z: .05, h: .04, c: CRIM, side: DCRIM }));
    g.set(3, MATTE, () => { g.cut([chord(-.44, x => .15 * exp(-x * x * 5))], { z: .12, h: .04, c: INK, side: INK2 });
      for (let r = 0; r < 5; r++) for (let i = -5; i <= 5; i++) { const w = .172, x = (i + (r & 1) * .5) * w, y = -.93 + r * .086; for (const q of [.94, .64, .34]) { const pts = arc(x, y, w * .5 * q, .16, PI - .16, 18).filter(p => hyp(p[0], p[1]) < .935 && p[1] < -.47 + .13 * exp(-p[0] * p[0] * 5)); if (pts.length > 14) g.pen(pts, q > .9 ? .0125 : .0085, WHITE, { raw: 1, z: .12 + g.d * (1 + r * .02) }); } } });
    g.set(2, LACQ, () => { gateArt(g, .80, 0, -.315, .27, .10, INK, INK2); });
    g.set(4, MATTE, () => { for (const L of [band(-.60, .56, .22, 1, INK, 4, .02), band(.62, .30, .20, -1, INK, 4, .02)]) g.art(L); });
  }

  /* =====================================================================
     5 · Five storeys in ink on a red sun. aux = 40 × storey for the floors, 0 for the ground they stand on
     ===================================================================== */
  function pagoda(g) {
    const Y = -1.0, tile = INK, tl = hex(0x5A5A60), G = INK;
    g.set(0, MATTE, () => { // the sun, brushed on in level strokes, and what stands before it
      g.cut([circ(0, .08, .98, 200)], { z: -.62, h: .04, c: ROSE, side: DROSE }); for (const [y, a, b] of [[.62, -1.02, -.30], [.52, .40, 1.12], [-.02, -1.18, -.62], [-.12, .56, 1.20], [-.30, -1.10, -.70]]) g.pen([[a, y], [(a + b) / 2, y + .01], [b, y]], t => .034 * pow(sin(PI * t), .6) + .004, WHITE, { z: -.60 });
      const m = []; for (let i = 0; i <= 80; i++) { const x = -.92 + 1.30 * i / 80; m.push([x, -.86 + .78 * pow(max(0, 1 - abs(x + .44) / .80), 1.35)]); } g.cut([[...m, [.38, -.98], [-.92, -.98]]], { z: -.48, h: .03, c: hex(0x3A3A40), side: INK }); const s = m.filter(p => p[1] > -.36); g.cut([[...s.map(p => [p[0], p[1] + .004]), [-.17, -.42], [-.25, -.31], [-.33, -.44], [-.42, -.30], [-.51, -.45], [-.60, -.32], [-.68, -.40]]], { z: -.47, c: WHITE });
      g.at([T(0, Y - .02, 0)], () => { g.lathe([[0, -.05], [1.02, -.05], [1.04, -.02], [1.0, .015], [0, .02]], { col: (u, v, p) => p[1] > .010 && abs(fract(hyp(p[0], p[2]) * 9) - .5) < .06 ? tl : INK, K: 60, mat: MATTE }); });
      g.at([T(-.70, Y + .02, .42), RY(.32)], () => gateArt(g, .46, 0, 0, .03, .06, INK, INK2));
      const L = [], pad = (x, y, w, h) => { const C = []; for (let i = 0; i < 5; i++) { const t = i / 4 * 2 - 1; C.push([t * w * .7, h * (.25 - .5 * t * t), h * (.62 - .2 * abs(t))]); } L.push({ l: [lobes(x, y, C, 120)], z: .06, h: .10, c: INK, side: INK2, free: 1 }); }; L.push({ l: [ribbon([[.02, 0], [-.05, .20], [.05, .40], [0, .62]], t => .075 - .05 * t, 40)], z: .02, h: .05, c: INK, side: INK2 }); pad(0, .72, .22, .15); pad(-.17, .46, .19, .12); pad(.20, .50, .18, .11); pad(.13, .27, .14, .09); g.at([T(.76, Y + .02, .30), RY(-.3)], () => g.art(L));
      g.box(0, Y + .03, 0, .60, .03, .60, INK2, { edge: LGREY }); g.box(0, Y + .085, 0, .52, .025, .52, INK2, { edge: LGREY, no: 'd' }); });
    for (let i = 0; i < 5; i++) { const w = .325 - .032 * i, e = .665 - .062 * i, y = Y + .11 + i * .285, h = .150, nx = i < 4 ? .325 - .032 * (i + 1) + .035 : .05, rise = i < 4 ? .125 : .20, yr = y + h;
      g.set(i * 40 + 20, MATTE, () => {
        for (let k = 0; k < 4; k++) g.at([RY(k * PI / 2)], () => {
          g.quad([-w, y, w], [2 * w, 0, 0], [0, h, 0], [0, 0, 1], (s, t) => { const u = abs(s * 2 - 1); if (u > .90 || abs(u - .34) < .045 || t > .84 || t < .12) return INK; return u < .295 ? (abs(s - .5) < .012 ? INK : lCRIM) : WHITE; });
          if (i) { g.quad([-w - .05, y - .003, w + .05], [2 * w + .1, 0, 0], [0, 0, -.05], [0, 1, 0], INK); for (const r of [.022, .045]) g.line([-w - .05, y + r, w + .05], [w + .05, y + r, w + .05], INK); for (let q = 0; q <= 6; q++) { const x = mix(-w - .05, w + .05, q / 6); g.line([x, y, w + .05], [x, y + .052, w + .05], INK); } }
          const f = (u, v) => { const W = mix(nx, e, v), k2 = pow(abs(u), 4.5) * v * v; return [u * W, yr + rise * pow(1 - v, 1.7) + .075 * k2 - .004, W + .012 * k2]; };
          g.surf(f, { u: [-1, 1], K: 30, KV: 14, flip: true, mat: LACQ, col: (u, v, p) => { if (v > .955) return WHITE; if (abs(u) > .972) return LGREY; const q = abs(fract(p[0] / .047 + .5) - .5); return q < .13 ? tl : tile; } });
          g.surf((u, v) => { const W = mix(w, e * .985, v), k2 = pow(abs(u), 4.5) * v * v; return [u * W, yr - .022 + .010 * (1 - v) + .075 * k2, W]; }, { u: [-1, 1], K: 24, KV: 6, col: (u, v, p) => fract(p[0] / .038) < .42 ? CRIM : DCRIM });
          g.surf((u, v) => { const k2 = pow(abs(u), 4.5); return [u * e, yr - .024 + .022 * v + .075 * k2, e + .012 * k2]; }, { u: [-1, 1], KV: 2, K: 24, n: () => [0, 0, 1], col: () => INK });
          g.at([RY(PI / 4)], () => g.tube(t => { const v = t, W = mix(nx, e, v) * sqrt(2); return [0, yr + rise * pow(1 - v, 1.7) + .075 * v * v + .008, W + .01]; }, t => .013 + .006 * t, { col: INK, mat: LACQ, seg: 20, KV: 20 }));
        });
      }); }
    const y = Y + .11 + 5 * .285 + .065;
    g.set(220, LACQ, () => { g.box(0, y, 0, .06, .03, .06, INK, { edge: LGREY }); g.cone([0, y, 0], [0, y + .50, 0], .013, .009, { col: INK }); for (let k = 0; k < 9; k++) g.at([T(0, y + .075 + k * .034, 0), RX(PI / 2)], () => g.ring(0, 0, 0, .062 - k * .0036, .0085, { col: INK, seg: 24, KV: 24 })); g.ball(0, y + .43, 0, .030, .030, .030, { col: CRIM }); g.cone([0, y + .45, 0], [0, y + .53, 0], .020, .002, { col: INK }); });
  }

  /* =====================================================================
     12 · Musubi: one cord ties itself into a flower. aux = where along the cord, 255 what hangs from it
     ===================================================================== */
  function musubi(g) {
    const Y = .30, c = t => { const f = t * TAU, r = .52 + .32 * cos(5 * f + PI); return [r * sin(2 * f), Y + r * cos(2 * f), .10 * sin(5 * f + PI)]; };
    [[-.062, INK, .036], [0, CRIM, .023], [.062, INK, .036]].forEach(([off, k, r], i) => g.tube(t => { const u = t % 1, p = c(u), a = c(u - .0015), b = c(u + .0015), dx = b[0] - a[0], dy = b[1] - a[1], l = hyp(dx, dy) || 1; return [p[0] - dy / l * off, p[1] + dx / l * off, p[2]]; }, r, { seg: 420, KV: 420, up: [0, 0, 1], fix: true, mat: LACQ, col: (u, v) => { const tw = abs(fract(v * (i === 1 ? 210 : 130) + u) - .5); return tw < .055 ? (i === 1 ? WHITE : GREY) : k; }, aux: (u, v) => 1 + v * 246 }));
    g.set(255, LACQ, () => { for (const s of [-1, 1]) g.tube(t => spline([[s * .03, Y - .82, 0], [s * .05, Y - .90, .02], [0, Y - 1.00, 0]], t), .020, { col: INK, seg: 12, KV: 12 }); g.cut([lobes(0, Y, Array.from({ length: 5 }, (_, i) => [cos(i / 5 * TAU + .314) * .055, sin(i / 5 * TAU + .314) * .055, .052]), 120)], { z: .19, h: .07, c: CRIM, puff: [.03, .06], side: DCRIM }); g.cut([circ(0, Y, .022, 30)], { z: .232, h: .02, c: WHITE }); }); tassel(g, 0, Y - .98, .92, 255);
  }

  /* =====================================================================
     13 · Ume: a plum branch across a red sun. aux 0 still · 10 + 12f + petal (0–4) or 6 for the threads inside
     ===================================================================== */
  const BLOOM = [[.10, .20, .30, .36], [-.44, .46, 1.1, .23], [.56, .52, .1, .25], [.50, -.20, 2.2, .24], [-.30, -.12, .7, .21], [.10, .82, 1.6, .17]]; // x, y, turn, size
  function ume(g) {
    const twig = (P, a, b, z) => ({ l: [ribbon(P, t => (mix(a, b, t) + .010 * sin(t * 23) * (1 - t)) , 70)], z: z || .0, h: .07, c: INK, side: INK2, free: 1 }), main = [[-1.02, .86], [-.62, .52], [-.20, .10], [.12, -.18], [.36, -.62], [.58, -1.08]];
    g.set(0, LACQ, () => g.cut([circ(0, 0, .96, 220)], { z: -.16, h: .05, c: ROSE, side: DROSE }));
    g.set(0, MATTE, () => { g.art([twig([[.12, -.16], [.30, .06], [.52, .30], [.62, .66], [.60, .98]], .062, .014), twig([[-.20, .12], [-.08, .46], [.08, .74], [.10, 1.02]], .046, .012, -.02), twig([[.34, -.54], [.52, -.34], [.80, -.18]], .044, .012), twig([[-.08, -.02], [-.36, -.14], [-.62, -.42]], .040, .012, -.02), twig(main, .040, .150, .03),
      ...[-.030, .012, .044].map((o, i) => ({ p: main.slice(1).map(([x, y]) => [x + o * (y < .3 ? 1.1 : .3), y + o * .6]), w: t => .0095 * sin(PI * t) + .002, c: i ? GREY : LGREY, z: .03 + g.d }))]);
      for (const [x, y, r, a] of [[-.80, .75, .070, 2.2], [.60, 1.02, .062, 1.5], [.86, -.15, .070, .3], [-.66, -.47, .068, 4.0], [.10, 1.06, .050, 1.6], [.30, .62, .052, 2.0], [-.98, .92, .048, 2.4]]) { const u = [cos(a), sin(a)], P = (f, s) => [x + u[0] * f * r - u[1] * s * r, y + u[1] * f * r + u[0] * s * r], egg = []; for (let i = 0; i < 40; i++) { const t = i / 40 * TAU; egg.push(P(.95 * cos(t) + .5, .78 * sin(t) * (1 - .12 * cos(t)))); }
        g.cut([egg], { z: .05, h: .06, c: WHITE, puff: [.04, r * .8], side: INK }); g.pen([...egg, egg[0]], .011, INK, { raw: 1, z: .056 }); for (const s of [-1, 1]) g.pen([P(-.4, s * .1), P(.4, s * .30), P(1.2, s * .10)], .008, GREY, { z: .098 }); g.cut([[P(-.75, 0), P(-.25, -.62), P(.12, -.40), P(.30, 0), P(.12, .40), P(-.25, .62)]], { z: .102, h: .03, c: CRIM }); } });
    BLOOM.forEach(([x, y, rot, r], f) => { for (let k = 0; k < 5; k++) { const a = rot + k / 5 * TAU, u = [cos(a), sin(a)], P = (q, s) => [x + u[0] * q * r - u[1] * s * r, y + u[1] * q * r + u[0] * s * r], pet = []; for (let i = 0; i < 64; i++) { const t = i / 64 * TAU, c = cos(t), wv = 1 + .022 * cos(t * 5 + k * 2 + f); pet.push(P(.535 + .455 * c * wv, .485 * sin(t) * (1 + .30 * c) * wv * .92)); }
        const z = .10 + (k % 2) * .014 + (k === 4 ? .007 : 0), lift = p => { const q = hyp(p[0] - x, p[1] - y) / r; return [p[0], p[1], p[2] + .16 * r * q * q]; }; g.set(10 + 12 * f + k, MATTE, () => { g.W = lift; g.cut([pet], { z, h: .010, c: WHITE, side: INK, back: hex(0xF3DCDD) }); g.pen([...pet, pet[0]], .0145, INK, { raw: 1, z: z + g.d * .5 }); for (const s of [-.20, 0, .22]) g.pen([P(.22, s * .35), P(.44, s), P(.64 - abs(s) * .4, s * 1.25)], t => .0075 * (1 - t) + .003, s ? LGREY : GREY, { z: z + g.d * .8 }); g.pen([P(.10, 0), P(.30, 0)], .035 * r / .3, hex(0xE9A3AE), { z: z + g.d * .7 }); g.W = null; }); }
      g.set(10 + 12 * f + 6, MATTE, () => { g.cut([circ(x, y, r * .10, 40)], { z: .15, h: .03, c: CRIM }); for (let i = 0; i < 17; i++) { const a = rot + i / 17 * TAU + .1 * sin(i * 5), L = r * (.40 + .16 * sin(i * 3.7)), e = [x + cos(a) * L, y + sin(a) * L], z = .165, zf = (p, q) => z + .22 * hyp(p - x, q - y); g.pen([[x + cos(a) * r * .08, y + sin(a) * r * .08], [x + cos(a + .08) * L * .55, y + sin(a + .08) * L * .55], e], .0075, INK, { z: zf }); g.cut([circ(e[0], e[1], r * .036 + .003, 18)], { z: zf(e[0], e[1]) + .010, h: .008, c: i % 3 ? INK : CRIM }); } }); });
  }

  /* =====================================================================
     15 · The name, cut from a high-resolution raster row by row. aux = place along the word, 255 the accent
     ===================================================================== */
  function wordmark(g, m) {
    const w = m.word, s = 2 / w.w, Dp = .052, acc = (x, y) => x > w.box[0] && x < w.box[2] && y < w.box[3], on = (x, y) => x >= 0 && y >= 0 && x < w.w && y < w.h && w.d[(y | 0) * w.w + (x | 0)] > 127, col = (x, y, e) => acc(x, y) ? tag([.86,.09,.10], LACQ) : tag(e ? [1, 1, 1] : PAPER, LACQ), ax = (x, y) => acc(x, y) ? 255 : clamp(x / w.w * 250, 0, 250);
    const rows = round(w.h * s / (g.d * .9));
    for (let j = 0; j < rows; j++) { const y = (j + .5) / rows * w.h; let x = 0; while (x < w.w) { while (x < w.w && !on(x, y)) x++; if (x >= w.w) break; const a = x; while (x < w.w && on(x, y)) x++; const b = x, k = max(1, round((b - a) * s / g.d)); for (let i = 0; i <= k; i++) { const X = mix(a, b, i / k), xm = (a + b) / 2, P = [(X - w.w / 2) * s, (w.h / 2 - y) * s], e = i === 0 || i === k; g.put([P[0], P[1], Dp], [0, 0, 1], col(xm, y, e), ax(xm, y)); g.put([P[0], P[1], -Dp], [0, 0, -1], col(xm, y), ax(xm, y)); if (e) for (let z = 1, q = round(2 * Dp / g.d); z < q; z++) g.put([P[0], P[1], -Dp + 2 * Dp * z / q], [i ? 1 : -1, 0, 0], col(xm, y), ax(xm, y)); } } }
    const cols = round(2 / g.d); for (let i = 0; i < cols; i++) { const x = (i + .5) / cols * w.w; let y = 0; while (y < w.h) { while (y < w.h && !on(x, y)) y++; if (y >= w.h) break; const a = y; while (y < w.h && on(x, y)) y++; for (const [Y, n] of [[a, 1], [y, -1]]) for (let z = 0, q = round(2 * Dp / g.d); z <= q; z++) { const ym = (a + y) / 2; g.put([(x - w.w / 2) * s, (w.h / 2 - Y) * s, -Dp + 2 * Dp * z / q], [0, n, 0], col(x, ym, z === 0 || z === q), ax(x, ym)); } } }
  }

  /* 16 · One percent, then all of it: a disc in golden-angle order. aux = radius */
  function dot1(g) { const n = round(PI / (g.d * g.d * .87)), ga = PI * (3 - sqrt(5)); for (let i = 0; i < n; i++) { const r = sqrt((i + .5) / n), t = i * ga; g.put([r * cos(t), r * sin(t), 0], [0, 0, 1], [.80, .09, .11], r * 250, MATTE); } }

  /* =====================================================================
     Beside the road, the same motifs. aux 1 = the part that turns
     ===================================================================== */
  function lamp(g) { // a standing lantern: black frame, lit paper, a red sun and its clouds
    g.box(0, .05, 0, .34, .05, .34, INK, {}); g.box(0, 1.74, 0, .36, .05, .36, INK, {});
    for (const x of [-1, 1]) for (const z of [-1, 1]) g.box(x * .28, .88, z * .28, .034, .82, .034, INK, { no: 'ud' });
    const glow = tag([1, .86, .64], GLOW), sun = tag([.86, .10, .09], GLOW);
    for (let k = 0; k < 4; k++) g.at([RY(k * PI / 2)], () => { g.at([T(0, 0, .262)], () => { g.mat = MATTE; g.cut([rect(-.25, .32, .25, 1.70)], { c: glow, hide: (x, y) => hyp(x, y - 1.12) < .15 }); g.cut([circ(0, 1.12, .165, 60)], { z: .006, c: sun }); for (const [y, a, b] of [[.80, -.18, .10], [.72, -.06, .19], [.52, -.20, .16]]) g.pen([[a, y], [b, y]], .030, INK, { z: .012 }); }); g.box(0, .32, .28, .25, .024, .024, INK, { no: 'lrb' }); });
  }
  function fan(g) { g.at([T(0, -.62, 0)], () => sensu(g, 1)); for (let i = 0; i < g.n; i++) g.X[i * 2] = 0; }
  function bird(g) { g.set(1, MATTE, () => crane(g, 1, 2)); for (let i = 0; i < g.n; i++) g.X[i * 2] = 1; }
  function puff(g) { g.mat = LACQ; const R = .62; g.cut([cloud(0, 0, R, .04, .3)], { z: -.03, h: .03, c: WHITE, back: WHITE }); g.cut([cloud(0, 0, R, 0, .3), curl(0, .01, R, 2.6, 1)], { z: .06, h: .09, c: CRIM, puff: [.075, .15], side: DCRIM }); g.at([RY(PI)], () => g.cut([cloud(0, 0, R, 0, -.3 + PI)], { z: .06, h: .03, c: CRIM, puff: [.075, .15] })); }
  function gate(g) { // the torii you pass under, half a road wide
    g.aux = 0; g.mat = LACQ; const c = CRIM, H = 1.62;
    for (const s of [-1, 1]) { g.cone([s * 1.0, 0, 0], [s * .93, H, 0], .066, .056, { col: c }); g.at([T(s, 0, 0)], () => { g.lathe([[.088, 0], [.088, .13], [.070, .145]], { col: INK, K: 30 }); }); g.at([T(s * .935, H - .07, 0)], () => g.lathe([[.066, 0], [.066, .035]], { col: INK, K: 30 })); }
    g.box(0, 1.24, 0, 1.13, .046, .034, c, {}); g.box(0, 1.42, 0, .055, .15, .030, INK, {});
    const beam = (y, h, w, r, z, col) => { for (const f of [1, -1]) g.surf((u, v) => [u * w, y + h * v + r * pow(abs(u), 2.4), f * z], { u: [-1, 1], K: 30, KV: 3, n: () => [0, 0, f], col }); for (const v of [0, 1]) g.surf((u, t) => [u * w, y + h * v + r * pow(abs(u), 2.4), mix(-z, z, t)], { u: [-1, 1], K: 30, KV: 2, n: () => [0, v ? 1 : -1, 0], col }); for (const s of [1, -1]) g.quad([s * w, y + r, -z], [0, 0, 2 * z], [0, h, 0], [s, 0, 0], col); };
    beam(1.575, .10, 1.24, .055, .055, c); beam(1.680, .095, 1.34, .085, .080, INK);
  }

  const recipes = { koi, tsuru, ogi, kumo, asahi, fuji, tobi, matsu, torii, nagare, pagoda, musubi, ume, sanmai, wordmark, sun: dot1 }, props = { lamp, fan, bird, puff, gate };
  // spacing found for the full field, so a form is laid once instead of searched for
  const KNOWN = { koi: .00445, tsuru: .00555, ogi: .00539, kumo: .00478, asahi: .00635, fuji: .00741, tobi: .00557, matsu: .00641, torii: .00687, nagare: .00381, pagoda: .01386, musubi: .00648, ume: .00674, sanmai: .00595, wordmark: .00428, sun: .00432, lamp: .00685, gate: .00548, fan: .00486, bird: .00583, puff: .0055 };

  /* find the lattice spacing that uses exactly the beads we have, then lay them */
  function build(name, n, masks) {
    const make = recipes[name] || props[name], K0 = KNOWN[name]; let d = K0 ? K0 * sqrt(196608 / n) : .010 * sqrt(131072 / n), g;
    for (let k = 0; k < 7; k++) { reseed(5); g = Kit(n, d); make(g, masks || {}); const f = g.total / n; if (f <= 1.0001 && f > (props[name] ? .80 : .955)) break; d *= sqrt(f / .982); }
    const m = g.n, pos = new Float32Array(n * 4), nrm = new Uint8Array(n * 4), col = new Uint8Array(n * 4), id = new Uint32Array(n); reseed(3);
    for (let i = 0; i < n; i++) id[i] = i < m ? i : R() * m | 0; for (let i = n - 1; i > 0; i--) { const j = R() * (i + 1) | 0, t = id[i]; id[i] = id[j]; id[j] = t; } // any prefix is a fair sample
    for (let i = 0; i < n; i++) { const j = id[i], a = j * 3, k = i * 4; pos[k] = g.P[a]; pos[k + 1] = g.P[a + 1]; pos[k + 2] = g.P[a + 2]; pos[k + 3] = g.S[j]; for (let q = 0; q < 3; q++) { nrm[k + q] = clamp(round(g.Q[a + q] * 127 + 128), 0, 255); col[k + q] = clamp(g.C[a + q], 0, 1) * 255; } nrm[k + 3] = g.X[j * 2]; col[k + 3] = g.X[j * 2 + 1]; }
    return { pos, nrm, col, d, m };
  }
  return { build, BLOOM, names: Object.keys(recipes), props: Object.keys(props) };
}
