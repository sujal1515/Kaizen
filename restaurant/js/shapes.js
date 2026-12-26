/* KaiŹen — the kitchen: every dish, tool and lantern on the site.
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

  /* ---------- letters ----------
     Traces the edge of a raster, sets one even row of beads just inside it, then fills the rest with a honeycomb.
     p: spacing in raster pixels. The first e beads are the edge, nr their outward direction */
  function mosaic(A, w, h, p) {
    for (let i = 0; i < w; i++) A[i] = A[(h - 1) * w + i] = 0; for (let j = 0; j < h; j++) A[j * w] = A[j * w + w - 1] = 0;
    const next = new Int32Array(2 * w * h).fill(-1), SEG = []; for (let c = 0; c < 16; c++) { const q = []; for (let i = 0; i < 4; i++) if ((c >> i & 1) && !(c >> ((i + 1) & 3) & 1)) { let k = i; while (c >> k & 1) k = (k + 3) & 3; q.push([i, k]); } SEG.push(q); }
    for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const o = j * w + i, c = (A[o] > 127 ? 1 : 0) | (A[o + 1] > 127 ? 2 : 0) | (A[o + w + 1] > 127 ? 4 : 0) | (A[o + w] > 127 ? 8 : 0); if (!c || c === 15) continue; const id = [2 * o, 2 * (o + 1) + 1, 2 * (o + w), 2 * o + 1]; for (const [a, b] of SEG[c]) next[id[a]] = id[b]; }
    const at = id => { const o = id >> 1, k = id & 1, q = o + (k ? w : 1), t = (127.5 - A[o]) / (A[q] - A[o]), x = o % w, y = (o / w) | 0; return k ? [x, y + t] : [x + t, y]; };
    const xy = [], nr = [], gw = Math.ceil(w / p) + 3, gh = Math.ceil(h / p) + 3, head = new Int32Array(gw * gh).fill(-1), link = [];
    const close = (x, y, r) => { const a = (x / p | 0) + 1, b = (y / p | 0) + 1; for (let v = b - 1; v <= b + 1; v++) for (let u = a - 1; u <= a + 1; u++) for (let k = head[v * gw + u]; k >= 0; k = link[k]) { const dx = xy[k * 2] - x, dy = xy[k * 2 + 1] - y; if (dx * dx + dy * dy < r * r) return true; } return false; };
    for (let id = 0; id < next.length; id++) { if (next[id] < 0) continue;
      const l = []; let c = id; while (next[c] >= 0) { l.push(at(c)); const d = next[c]; next[c] = -1; c = d; } if (l.length < 4) continue;
      const m = l.length, len = [0]; for (let i = 0; i < m; i++) { const a = l[i], b = l[(i + 1) % m]; len.push(len[i] + hyp(b[0] - a[0], b[1] - a[1])); } const L = len[m]; if (L < p * 1.5) continue;
      const n = max(3, round(L / p)), pts = []; let i = 0; for (let k = 0; k < n; k++) { const q = k * L / n; while (i < m - 1 && len[i + 1] <= q) i++; const a = l[i], b = l[(i + 1) % m], t = (q - len[i]) / ((len[i + 1] - len[i]) || 1); pts.push([mix(a[0], b[0], t), mix(a[1], b[1], t)]); }
      for (let k = 0; k < n; k++) { const a = pts[(k + n - 1) % n], b = pts[(k + 1) % n], q = hyp(b[0] - a[0], b[1] - a[1]) || 1, u = -(b[1] - a[1]) / q, v = (b[0] - a[0]) / q; const x = pts[k][0] + u * p * .66, y = pts[k][1] + v * p * .66; if (x < 0 || y < 0 || x > w - 1 || y > h - 1 || close(x, y, p * .66)) continue; const g = ((y / p | 0) + 1) * gw + (x / p | 0) + 1; link.push(head[g]); head[g] = xy.length / 2; xy.push(x, y); nr.push(-u, -v); } }
    const e = xy.length / 2, dy = p * .866; for (let j = 0; j * dy < h - 1; j++) for (let x = (j & 1) * p * .5, y = j * dy; x < w - 1; x += p) if (A[(y + .5 | 0) * w + (x + .5 | 0)] > 127 && !close(x, y, p * .80)) xy.push(x, y);
    // where the honeycomb meets the edge row a bead can be missing: fill exactly those places
    for (let i = e; i < xy.length / 2; i++) { const x = xy[i * 2], y = xy[i * 2 + 1], g = ((y / p | 0) + 1) * gw + (x / p | 0) + 1; link[i] = head[g]; head[g] = i; }
    const q = max(1, p / 5), k = p * .42, on = (x, y) => A[(y + .5 | 0) * w + (x + .5 | 0)] > 127; for (let y = q; y < h - 1; y += q) for (let x = q; x < w - 1; x += q) if (on(x, y) && on(x - k, y) && on(x + k, y) && on(x, y - k) && on(x, y + k) && !close(x, y, p * .84)) { const g = ((y / p | 0) + 1) * gw + (x / p | 0) + 1; link[xy.length / 2] = head[g]; head[g] = xy.length / 2; xy.push(x, y); }
    return { xy, nr, e, n: xy.length / 2 };
  }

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
        const s0 = g.sz, face = (x, y) => { if (hide && hide(x, y)) return; let q = [0, 0, 1]; if (F) { const e = .010, u = clamp((top(x + e, y) - top(x - e, y)) / (2 * e), -1.6, 1.6), v = clamp((top(x, y + e) - top(x, y - e)) / (2 * e), -1.6, 1.6); q = norm([-u, -v, 1]); g.sz = min(1.45, hyp(1, u, v)); } g.em(x, y, top(x, y), q, val(o.c, x, y), ax(x, y), o.mat); g.sz = s0; if (o.back) g.em(x, y, top(x, y) - h - D * .2, [-q[0], -q[1], -q[2]], val(o.back, x, y), ax(x, y), o.mat); };
        for (const l of loops) { let L = 0; const m = l.length, len = l.map((a, i) => { const b = l[(i + 1) % m], q = hyp(b[0] - a[0], b[1] - a[1]); L += q; return q; }), n = max(3, round(L / D)), st = L / n, rows = h ? max(1, round(h / D)) : 0; let i = 0, acc = 0;
          for (let k = 0; k < n; k++) { const s = k * st; while (i < m - 1 && acc + len[i] <= s) acc += len[i++]; const a = l[i], b = l[(i + 1) % m], t = len[i] ? (s - acc) / len[i] : 0, x = mix(a[0], b[0], t), y = mix(a[1], b[1], t); let u = (b[1] - a[1]) / (len[i] || 1), v = -(b[0] - a[0]) / (len[i] || 1); if (within(loops, x + u * .0025, y + v * .0025)) { u = -u; v = -v; }
            for (let r = 1; r <= rows; r++) g.em(x, y, z1 - h * r / rows, [u, v, 0], typeof o.side === 'function' ? o.side(x, y, z1 - h * r / rows) : o.side || val(o.c, x, y), ax(x, y), o.mat);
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
        o = o || {}; const ed = o.edge, c = ed ? (s, t, p, e) => e ? ed : val(col, s, t, p) : col, X2 = [2 * hx, 0, 0], Y2 = [0, 2 * hy, 0], Z2 = [0, 0, 2 * hz], no = o.no || '', q = g.d * .36, face = (a, U, V, n, f) => { const s = (W => { const l = hyp(W[0], W[1], W[2]); return l > g.d * 1.6 ? q / l : 0; }), i = s(U), j = s(V); g.quad(a.map((v, k) => v + U[k] * i + V[k] * j), U.map(v => v * (1 - 2 * i)), V.map(v => v * (1 - 2 * j)), n, f); }; // neighbouring faces keep a little back from the edge they share
        if (!no.includes('f')) face([x - hx, y - hy, z + hz], X2, Y2, [0, 0, 1], c); if (!no.includes('b')) face([x - hx, y - hy, z - hz], X2, Y2, [0, 0, -1], c);
        if (!no.includes('l')) face([x - hx, y - hy, z - hz], Z2, Y2, [-1, 0, 0], c); if (!no.includes('r')) face([x + hx, y - hy, z - hz], Z2, Y2, [1, 0, 0], c);
        if (!no.includes('d')) face([x - hx, y - hy, z - hz], X2, Z2, [0, -1, 0], c); if (!no.includes('u')) face([x - hx, y + hy, z - hz], X2, Z2, [0, 1, 0], c);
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
          g.surf((u, v) => { const r = mix(a[0], b[0], v), t = u * TAU; return [r * cos(t), mix(a[1], b[1], v), r * sin(t)]; }, { wrap: true, v: l > g.d * 1.6 ? [g.d * .36 / l, 1 - g.d * .36 / l] : [0, 1], KV: 2, K: o.K || 40, col: c, mat: mt, aux: o.aux, n: u => [cos(u * TAU) * dy / l, -dr / l, sin(u * TAU) * dy / l] }); }
      },
      turn(pts, o) { const k = o.k || 28, p = []; for (let i = 0; i <= k; i++) p.push(spline(pts, i / k)); g.lathe(p, o); }, // smooth profile
      ball(x, y, z, a, b, c, o) { g.surf((u, v) => { const t = u * TAU, e = (v - .5) * PI, k = cos(e); return [x + a * k * cos(t), y + b * sin(e), z + c * k * sin(t)]; }, { wrap: true, v: [.002, .998], col: o.col, mat: o.mat, aux: o.aux, n: (u, v) => { const t = u * TAU, e = (v - .5) * PI, k = cos(e); return norm([k * cos(t) / a, sin(e) / b, k * sin(t) / c]); } }); },
      /* tube along a path; r may vary, flat squashes the section */
      tube(path, r, o) {
        o = o || {}; const K = o.seg || 90, F = []; let up = o.up || [.13, .97, .21]; const rad = typeof r === 'function' ? r : () => r;
        for (let i = 0; i <= K; i++) { const t = i / K, a = path(max(0, t - 2e-3)), b = path(min(1, t + 2e-3)), tg = norm(sub(b, a)); let s = norm(cross(tg, up)); const w = cross(s, tg); if (!o.fix) up = w; F.push([path(t), s, w]); }
        const fr = v => { const f = clamp(v, 0, 1) * K, i = min(K - 1, floor(f)), t = f - i, A = F[i], B = F[i + 1]; return [path(clamp(v, 0, 1)), norm([mix(A[1][0], B[1][0], t), mix(A[1][1], B[1][1], t), mix(A[1][2], B[1][2], t)]), norm([mix(A[2][0], B[2][0], t), mix(A[2][1], B[2][1], t), mix(A[2][2], B[2][2], t)])]; };
        const fa = o.flat || 1; let lv = -1, lf; const at = v => v === lv ? lf : (lv = v, lf = fr(v));
        g.surf((u, v) => { const [p, s, w] = at(v), k = rad(v, u), c = cos(u * TAU) * k, q = sin(u * TAU) * k * fa; return [p[0] + s[0] * c + w[0] * q, p[1] + s[1] * c + w[1] * q, p[2] + s[2] * c + w[2] * q]; }, { wrap: !o.u, u: o.u, K: 14, KV: o.KV || 60, col: o.col, mat: o.mat, aux: o.aux, n: (u, v) => { const [, s, w] = at(v), c = cos(u * TAU) * fa, q = sin(u * TAU); return norm([s[0] * c + w[0] * q, s[1] * c + w[1] * q, s[2] * c + w[2] * q]); } });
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

  /* ---------- the kitchen: colours, small shapes everything is put together from ---------- */
  const NORI = hex(0x16261C), RICE = hex(0xFBF8F0), SALMON = hex(0xF5793B), TUNA = hex(0xB5202E), EGG = hex(0xF4C33A), YOLK = hex(0xF08A1D), LEEK = hex(0x6FA83C), DLEEK = hex(0x2F6B2C), CRISP = hex(0xE5A33F), SOY = hex(0x2A1410), BROTH = hex(0xC9802B), NOODLE = hex(0xF5D889), MEAT = hex(0xB9764F), FAT = hex(0xF3DCC4), CLAY = hex(0xC58E60), IND = hex(0x27479A), DIND = hex(0x18306E), HINO = hex(0xE6BE86), HINO2 = hex(0xD2A268), BAMB = hex(0xD9B36A), CREAM = hex(0xF6EBD6), GINGER = hex(0xF4A7A4), WASABI = hex(0x9CC25A), MATCHA = hex(0x86B533), CARROT = hex(0xF0782A), FIRE = hex(0xFF7A1E);
  const flat = RX(-PI / 2), G_ = c => tag(c, GLOW), L_ = c => tag(c, LACQ), SC = k => [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0];
  const h2 = (i, j, k) => fract(sin(i * 127.1 + j * 311.7 + (k || 0) * 74.7) * 43758.5453);
  const sized = (g, k, ms, fn) => { const D = g.d; g.d = D / k; g.at([...ms, SC(k)], fn); g.d = D; }; // the same thing, smaller, in beads of the same size
  const lay = (g, ms, fn) => g.at([...ms, flat], fn); // drawn flat in x, y; it lies on the table, y pointing away from you, z up
  const rrect = (a, b, r, k) => { const o = []; k = k || 10; for (const [x, y, t] of [[a - r, b - r, 0], [r - a, b - r, 1], [r - a, r - b, 2], [a - r, r - b, 3]]) for (let i = 0; i <= k; i++) { const q = (t + i / k) * PI / 2; o.push([x + r * cos(q), y + r * sin(q)]); } return o; };
  const moved = (l, x, y, a, k) => { const c = cos(a || 0), s = sin(a || 0); k = k || 1; return l.map(p => [x + k * (p[0] * c - p[1] * s), y + k * (p[0] * s + p[1] * c)]); };
  // grains of rice, lying every which way
  const rice = (x, y) => { const w = .040, a = floor(x / w), b = floor(y / w); let m = 9; for (let j = b - 1; j <= b + 1; j++) for (let i = a - 1; i <= a + 1; i++) { const cx = (i + .2 + .6 * h2(i, j, 1)) * w, cy = (j + .2 + .6 * h2(i, j, 2)) * w, t = h2(i, j, 3) * PI, u = (x - cx) * cos(t) + (y - cy) * sin(t), v = (y - cy) * cos(t) - (x - cx) * sin(t); m = min(m, hyp(u / .026, v / .013)); } return m < .95 ? RICE : m < 1.35 ? dark(RICE, .93) : dark(hex(0xEBDDC4), .90); };
  const grain = (c, s) => (x, y) => { const t = fract(y * (s || 9) + .35 * sin(x * 2.3 + y * 7) + .10 * sin(x * 7.1)); return t < .16 ? dark(c, .86) : t < .26 ? dark(c, .94) : c; }; // planed wood
  const discs = (g, y, R, c, o) => lay(g, [], () => g.cut([circ(0, 0, R, 160)], { z: y, c, ...o }));
  // half a tube, for things that lie in something and are only seen from above
  const strand = (g, path, r, o) => g.tube(path, r, { up: [0, 1, 0], fix: true, u: [-.06, .56], ...o });
  // the house mark, and two friends of it. Outlines around 0,0, about .3 across
  const mark = k => {
    if (k === 1) { const b = ribbon([[-.15, .005], [-.06, .075], [.06, .070], [.135, 0]], () => .001, 30).slice(0, 31), t = ribbon([[-.15, .005], [-.06, -.07], [.06, -.065], [.135, 0]], () => .001, 30).slice(0, 31).reverse(); return [[...b, ...t], [[.115, .008], [.205, .082], [.180, 0], [.205, -.082], [.115, -.008]], circ(-.095, .018, .012, 16), ribbon([[-.045, .052], [-.028, 0], [-.045, -.048]], () => .011, 14)]; }
    if (k === 2) return [[[-.030, .155], [.030, .155], [.024, .085], [.050, .045], [.078, -.02], [.082, -.09], [.062, -.135], [-.062, -.135], [-.082, -.09], [-.078, -.02], [-.050, .045], [-.024, .085]], ribbon([[-.074, -.03], [0, -.045], [.074, -.03]], () => .014, 20)];
    const bowl = []; for (let i = 0; i <= 24; i++) { const a = PI + PI * i / 24; bowl.push([.150 * cos(a), -.012 + .125 * sin(a) * (1 - .10 * abs(sin(a)))]); }
    return [bowl, rect(-.165, .000, .165, .026), rect(-.060, -.150, .060, -.128), ...[-.065, .005, .075].map((x, i) => ribbon([[x, .050], [x + .024, .085], [x - .014, .120], [x + .012, .160]], t => .020 * pow(sin(PI * clamp(.10 + t * .84, 0, 1)), .7), 20))];
  };
  // clean curls of steam: long brush strokes that stand behind the food. aux 200–250, bottom to top
  const steam = (g, list) => { for (const [x, y, z, h, w] of list) g.at([T(x, y, z)], () => g.cut([ribbon([[0, 0], [.055, h * .20], [-.055, h * .48], [.050, h * .76], [-.010, h]], t => (w || .052) * pow(sin(PI * clamp(.06 + t * .90, 0, 1)), .7) + .006, 70)], { z: 0, h: .012, c: WHITE, back: WHITE, aux: (p, q) => 200 + clamp(q / h, 0, 1) * 50 })); };
  // five dots of the pattern on a bowl's lip: one square key after another
  const KEY = ['1111111', '1000001', '1011101', '1010101', '1010001', '1011111', '1000000'];
  const key = (u, v) => { const x = floor(fract(u) * 8), y = clamp(floor((1 - v) * 7), 0, 6); return x < 7 && KEY[y][x] === '1'; };

  /* ---------- things to eat, each about .6 long, lying along x, standing on 0 ---------- */
  const drape = p => [p[0], p[1], p[2] - .50 * p[0] * p[0] - 1.1 * p[1] * p[1]];
  function shari(g, a, b, h) { lay(g, [], () => { g.W = p => { const k = 1 + .10 * sin(PI * clamp(p[2] / h, 0, 1)); return [p[0] * k, p[1] * k, p[2]]; }; g.mat = MATTE; g.cut([rrect(a, b, b * .75)], { z: h - .03, h: h - .03, puff: [.03, .07], c: rice, side: (x, y, z) => rice(x * 1.3 + y + 3, z) }); g.W = null; }); }
  function nigiri1(g, kind) {
    shari(g, .295, .130, .165); lay(g, [], () => {
      g.W = drape; const top = (c, side, o) => g.cut([rrect(.37, .160, .115)], { z: .222, h: .052, puff: [.020, .06], c, side, mat: LACQ, ...o });
      if (kind === 0) top((x, y) => { const t = fract((x + 1.05 * abs(y + .03)) / .112); return t < .17 ? hex(0xFFDCC0) : t < .24 ? hex(0xF99E66) : SALMON; }, hex(0xE2652B));
      else if (kind === 1) top((x, y) => { const t = fract((x * .55 + y + .02 * sin(x * 14)) / .068); return t < .14 ? hex(0xD04A50) : TUNA; }, hex(0x8E1522));
      else if (kind === 2) top((x, y) => abs(fract((y + .003 * sin(x * 20)) / .064) - .5) < .07 ? hex(0xE0A028) : EGG, (x, y, z) => fract((z + 1) / .020) < .28 ? hex(0xDB9A25) : hex(0xFBD866));
      else { top((x, y) => { const t = fract((x + .55 * y * y / .026 * .16) / .125); return t < .42 ? hex(0xE9552B) : t < .52 ? hex(0xF59A74) : hex(0xFFE9DA); }, hex(0xF0B49A)); g.pen([[-.33, 0], [0, 0], [.32, 0]], .014, hex(0xE9552B), { z: .222 + .020 + g.d * .6, mat: LACQ }); for (const s of [1, -1]) g.cut([moved([[0, -.024], [.10, -.055], [.175, -.030], [.165, .022], [.09, .036], [0, .022]], .355, s * .016, s * .42)], { z: .235, h: .022, c: (x, y) => abs(fract(y * 26) - .5) < .13 ? hex(0xB93413) : hex(0xE4481F), mat: LACQ }); }
      g.W = null;
    });
    if (kind === 2) belt(g, .055, .152, .012, .262);
  }
  // a strip of nori once round
  function belt(g, w, b, y0, y1) { const P = [[0, y1], [-b * .75, y1 - .012], [-b * 1.10, y1 - .07], [-b * 1.10, y0 + .04], [-b, y0], [b, y0], [b * 1.10, y0 + .04], [b * 1.10, y1 - .07], [b * .75, y1 - .012], [0, y1]]; g.surf((u, v) => { const p = spline(P, u); return [(v - .5) * w * 2, p[1], p[0]]; }, { K: 60, KV: 2, mat: LACQ, flip: false, n: (u) => { const a = spline(P, max(0, u - .01)), c = spline(P, min(1, u + .01)); return norm([0, (c[0] - a[0]) * -1, (c[1] - a[1])]); }, col: (u, v, p) => h2(floor(p[0] * 60), floor((p[1] + p[2]) * 60)) < .25 ? hex(0x24402D) : NORI }); }
  // one piece of a roll, cut side up. r .17, h .24
  function roll1(g, k) {
    const r = .170, h = .24; lay(g, [], () => { g.mat = MATTE; const f = [];
      if (k % 3 === 0) f.push({ l: [moved(rrect(.052, .040, .012), -.022, .026, .2)], c: (x, y) => fract((x + y) / .030) < .24 ? hex(0xFFC9A2) : SALMON }, { l: [moved(rrect(.034, .026, .010), .040, -.034, -.3)], c: (x, y) => y < -.050 ? DLEEK : hex(0xBFE08A) });
      else if (k % 3 === 1) f.push({ l: [circ(0, .004, .058, 40)], c: (x, y) => { const q = hyp(x, y - .004); return q > .047 ? DLEEK : q < .020 ? hex(0xE9F5C8) : hex(0xA9D468); } });
      else f.push({ l: [circ(-.022, .010, .046, 40)], c: TUNA }, { l: [moved(rrect(.036, .024, .010), .036, -.028, .5)], c: EGG });
      g.art([{ l: [circ(0, 0, r, 90)], z: h, h, c: NORI, side: (x, y, z) => h2(floor(atan2(y, x) * 11), floor(z * 60)) < .22 ? hex(0x274534) : NORI, mat: LACQ }, { l: [circ(0, 0, r - .017, 90)], z: h + .003, c: rice }, ...f.map(a => ({ ...a, z: h + .006, mat: LACQ }))]); });
  }
  // a prawn in batter, tail up, about 1 long
  function prawn(g, seed) {
    const P = [[-.46, .10, 0], [-.22, .13, .03], [.04, .125, .04], [.28, .13, .01], [.44, .20, -.05]], c = t => spline(P, t), bump = (u, v) => 1 + .10 * sin(v * 43 + sin(u * TAU * 2 + seed) * 2) + .075 * sin(u * TAU * 5 + v * 27 + seed);
    g.tube(c, (v, u) => .098 * pow(sin(PI * clamp(.10 + v * .86, 0, 1)), .55) * bump(u, v) + .006, { KV: 70, seg: 60, mat: MATTE, col: (u, v) => { const k = sin(v * 43 + sin(u * TAU * 2 + seed) * 2) * .5 + sin(u * TAU * 5 + v * 27 + seed) * .5; return k > .35 ? hex(0xF9D58A) : k > -.25 ? hex(0xEDB04E) : hex(0xC9782A); } });
    for (let i = 0; i < 46; i++) { const v = .05 + .86 * h2(i, seed, 1), a = h2(i, seed, 2) * TAU, p = c(v), r = .098 * pow(sin(PI * clamp(.10 + v * .86, 0, 1)), .55) + .004, q = .012 + .016 * h2(i, seed, 3); g.ball(p[0], p[1] + r * cos(a), p[2] + r * sin(a), q * 1.3, q, q, { col: h2(i, seed, 4) < .5 ? hex(0xF7CB78) : hex(0xE09A3A) }); }
    g.at([T(.44, .20, -.05), RZ(.55)], () => { for (const s of [1, -1]) g.at([RX(s * .5)], () => g.cut([[[-.02, -.022], [.07, -.030], [.16, -.075], [.215, -.055], [.205, .010], [.10, .030], [-.02, .022]].map(p => [p[0], p[1] * s])], { z: .008, h: .016, c: (x, y) => abs(fract(y * 34) - .5) < .12 ? hex(0xB02F10) : hex(0xEA4A20), back: hex(0xD43F18), mat: LACQ })); });
  }
  // lotus root, cut across
  function lotus(g, r, c) { const L = [[...Array(90)].map((_, i) => { const a = i / 90 * TAU; return [r * (1 + .018 * cos(a * 9)) * cos(a), r * (1 + .018 * cos(a * 9)) * sin(a)]; }), circ(0, 0, r * .105, 22)]; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .2, u = cos(a), v = sin(a), e = []; for (let k = 0; k < 26; k++) { const t = k / 26 * TAU, q = r * (.58 + .19 * cos(t)), w = r * .115 * sin(t) * (1 + .3 * cos(t)); e.push([u * q - v * w, v * q + u * w]); } L.push(e); } g.cut(L, { z: .030, h: .060, c: c || ((x, y) => hyp(x, y) > r * .93 ? hex(0xC98B3A) : h2(floor(x * 40), floor(y * 40)) < .3 ? hex(0xF6DFA6) : hex(0xFBECC4)), side: hex(0xC98B3A), back: hex(0xF3D79A), mat: MATTE }); }
  const roe = (g, x, y, z, r) => g.ball(x, y, z, r, r, r, { col: (u, v, p, q) => q[1] > .72 ? hex(0xFFC38A) : hex(0xF2561D), mat: LACQ });
  // two sticks, from their tips at 0,0,0 along +x
  function sticks(g, L, gap, spread, c, c2) { for (const s of [-1, 1]) g.cone([0, 0, s * gap], [L, 0, s * (gap + spread)], .014, .027, { col: (u, v) => v > .93 ? GOLD : v > .62 && v < .66 ? GOLD : v < .30 ? c2 || c : c, mat: LACQ, KV: 24 }); }

  /* a cord's end: beads, cap and a skirt of threads */
  function tassel(g, x, y, k, aux, bead) {
    g.set(aux, LACQ, () => { g.ball(x, y - .06 * k, 0, .060 * k, .058 * k, .060 * k, { col: bead || CRIM }); g.ball(x, y - .165 * k, 0, .048 * k, .046 * k, .048 * k, { col: INK });
      g.at([T(x, y, 0)], () => { g.turn([[.012, -.205], [.055, -.225], [.074, -.275], [.062, -.335], [.052, -.35]].map(p => [p[0] * k, p[1] * k]).reverse(), { col: INK, k: 14 }); for (const q of [-.300, -.325]) g.lathe([[.071 * k, q * k - .009 * k], [.071 * k, q * k + .009 * k]], { col: bead || CRIM });
        for (const [r, m] of [[1, 30], [.62, 20]]) g.surf((u, v) => { const t = u * TAU, R = k * r * (.050 + .070 * pow(v, .7) + .006 * cos(t * m)); return [R * cos(t), k * (-.345 - .56 * v - .025 * sin(t * 5 + r * 9) * v), R * sin(t)]; }, { wrap: true, K: 160, KV: 10, flip: true, mat: MATTE, col: (u, v) => { const s = abs(fract(u * m) - .5); return s < .16 ? hex(0x4A4A50) : INK; } }); }); });
  }

  /* =====================================================================
     1 · Ramen, from a photograph: black lacquer with plum blossom, a tangle of noodles, soy egg, naruto, roast pork, scallion.
     aux 1 bowl · 2 broth · 3 noodles · 4 pork · 5 egg · 7 naruto · 20 sticks across the rim · 30–89 scallions, scattered one by one · 200+ steam
     ===================================================================== */
  const bowlOf = (g, P, o) => g.turn(P, { k: 30, ...o });
  // the light that gets lost between things: a map of what lies on top, and every bead darkened by what rises around it
  function settle(g, from, R, floorY) {
    const N = 220, k = N / (2 * R), H = new Float32Array(N * N).fill(floorY), wide = y => mix(.875, .955, clamp((y - floorY) / .30, 0, 1)), at = (x, z) => clamp(floor((z + R) * k), 0, N - 1) * N + clamp(floor((x + R) * k), 0, N - 1);
    for (let i = from; i < g.n; i++) { const a = g.X[i * 2], l = hyp(g.P[i * 3], g.P[i * 3 + 2]), w = wide(g.P[i * 3 + 1]); if (a === 20 || a > 199) continue; if (l > w) { g.P[i * 3] *= w / l; g.P[i * 3 + 2] *= w / l; } const c = at(g.P[i * 3], g.P[i * 3 + 2]); if (g.P[i * 3 + 1] > H[c]) H[c] = g.P[i * 3 + 1]; }
    const dirs = []; for (let i = 0; i < 12; i++) for (const r of [.030, .062, .115]) dirs.push([r * cos(i / 12 * TAU + r * 9), r * sin(i / 12 * TAU + r * 9), r]);
    for (let i = from; i < g.n; i++) { const a = g.X[i * 2]; if (a === 20 || a > 199) continue; const x = g.P[i * 3], y = g.P[i * 3 + 1], z = g.P[i * 3 + 2]; let s = 0; for (const [u, v, r] of dirs) s += clamp((H[at(x + u, z + v)] - y) / r, 0, 1.6);
      const o = s / dirs.length, wall = ss(.0, .24, .985 - hyp(x, z)), f = (1 - .80 * clamp(o * 1.05, 0, 1)) * (.50 + .50 * wall); g.C[i * 3] *= f; g.C[i * 3 + 1] *= f * (1 - .05 * o); g.C[i * 3 + 2] *= f * (1 - .10 * o); }
  }
  const PLUM = [[-.02, .47, .165], [.17, .295, .130], [-.60, .50, .150], [-.44, .60, .080], [-.78, .36, .070], [.72, .55, .120], [.92, .38, .090], [1.35, .50, .150], [-1.35, .48, .150], [-1.62, .34, .09]];
  const TWIG = [[-.70, .40, -.22, .24], [-.22, .24, .10, .20], [.12, .50, .46, .60], [.34, .30, .62, .42], [.62, .42, .95, .62], [-1.4, .36, -.9, .52], [1.0, .40, 1.5, .34]];
  const lacquer = (u, v, p) => { // what is painted on the bowl: x along the wall, from its front
    const x = (PI / 2 - atan2(p[2], p[0])) * .95, y = p[1]; if (y > .770) return hex(0x8FA0BC);
    for (const [a, b, r] of PLUM) { const p0 = x - a, q = (y - b) * 1.12, l = hyp(p0, q), t = atan2(q, p0) + a * 7, m = r * (.70 + .30 * pow(abs(cos(t * 2.5)), .6)); if (l < m) { if (l < r * .13) return hex(0xE0A23C); const vein = abs(sin(t * 12.5)) < .22 && l < r * .56 && l > r * .16; return vein ? hex(0x4A120C) : l > m - .012 ? hex(0xB04524) : mixc(hex(0x6E1C12), hex(0x94301C), l / r); } }
    for (const [a, b, c, d] of TWIG) { const X = c - a, Y = d - b, t = clamp(((x - a) * X + (y - b) * Y) / (X * X + Y * Y), 0, 1); if (hyp(x - a - X * t, y - b - Y * t - .010 * sin(t * 9)) < .0095 * (1.35 - t * .7)) return hex(0x74301C); }
    return hex(0x0C0D13);
  };
  function scallion(g, i, x, y, z, yaw, lean, len, r) {
    const k = h2(i, 21), pale = k > .90, base = pale ? hex(0xD3E3A6) : k > .60 ? hex(0x86B43C) : k > .30 ? hex(0x4A8C2C) : hex(0x205C26), oval = .72 + .26 * h2(i, 22), col = (u, v, p) => { const s = abs(fract(u * 9 + h2(i, 23)) - .5), c = s < .10 ? lift(base, .26) : s > .42 ? dark(base, .80) : base; return pale ? c : mixc(c, hex(0xCDE58E), .55 * ss(.62, 1, v) * h2(i, 24)); };
    g.at([T(x, y, z), RY(yaw), RZ(lean), [1, 0, 0, 0, 0, oval, 0, 0, 0, 0, 1, 0]], () => { const c = t => [mix(-len, len, t), .010 * sin(t * PI), 0]; g.tube(c, r, { up: [0, 1, 0], fix: true, seg: 8, KV: 8, col, mat: LACQ }); g.tube(c, r * .74, { up: [0, 1, 0], fix: true, seg: 8, KV: 8, col: (u, v) => v < .16 || v > .84 ? hex(0xD6EC9C) : dark(base, .42), mat: MATTE });
      for (const s of [-1, 1]) g.at([T(s * len, 0, 0), RY(s * PI / 2)], () => g.cut([circ(0, 0, r, 22), circ(0, 0, r * .70, 16)], { z: 0, h: 0, c: pale ? hex(0xF6F8E2) : hex(0xC4E07C), mat: LACQ })); });
  }
  function ramen(g) {
    const Y = .50, dome = (x, z) => Y + .045 + .115 * max(0, 1 - (x * x + z * z) / .80);
    g.set(1, LACQ, () => {
      g.lathe([[0, 0], [.42, 0], [.44, .055]], { col: hex(0x0A0B10), K: 60 });
      bowlOf(g, [[.44, .055], [.66, .115], [.86, .285], [.965, .53], [1.0, .795]], { K: 110, col: lacquer });
      g.at([T(0, .800, 0), RX(PI / 2)], () => g.ring(0, 0, 0, .990, .0105, { col: tag(hex(0x8E99AE), METAL), seg: 150, KV: 150 }));
      g.lathe([[.978, .795], [.945, .62], [.885, Y - .03]], { K: 110, col: (u, v, p) => { const n = h2(floor(u * 90), floor(p[1] * 40)); return mixc(hex(0x34100C), hex(0x521A12), .5 * n + .5 * ss(.5, .8, p[1])); } });
    });
    const from = g.n; discs(g, Y, .90, (x, y) => mixc(hex(0x5B3315), hex(0x7A4A1E), h2(floor(x * 30), floor(y * 30)) * .5), { });
    // what lies on top, so that the noodles keep out of its way
    const things = [[-.43, .20, .235], [.06, -.36, .20]];
    // noodles: each wanders on its own, turning back on itself, now over and now under the next
    g.set(3, LACQ, () => { for (let i = 0; i < 142; i++) {
      const a0 = i * 2.39996, r0 = .84 * sqrt((i + .5) / 142); let x = r0 * cos(a0), z = r0 * sin(a0), t = h2(i, 1) * TAU; const w1 = 5 + 6 * h2(i, 2), w2 = 13 + 8 * h2(i, 3), f1 = h2(i, 4) * TAU, f2 = h2(i, 5) * TAU, lay0 = .058 * h2(i, 6), P = [], n = 26 + floor(22 * h2(i, 7)), q = .034;
      for (let k = 0; k < n; k++) { const s = k * q; let turn = 5.4 * sin(w1 * s + f1) + 4.2 * sin(w2 * s + f2); const r = hyp(x, z); if (r > .74) { const d = atan2(-z, -x) - t, e = atan2(sin(d), cos(d)); turn += e * (r - .74) * 90; } t += turn * q; x += cos(t) * q; z += sin(t) * q; const l = hyp(x, z); if (l > .905) { x *= .905 / l; z *= .905 / l; }
        let y = dome(x, z) + lay0 + .034 * sin(s * 11 + f1) + .016 * sin(s * 23 + f2); for (const [a, b, c] of things) if (hyp(x - a, z - b) < c) y = min(y, dome(a, b) - .01); if (x > -.20 && z > .24 && l > .30) y = min(y, dome(x, z) + .005); P.push([x, y, z]); }
      for (let k = 0; k < 3; k++) { P[k][1] -= .03 * (3 - k); P[n - 1 - k][1] -= .03 * (3 - k); }
      const tone = h2(i, 8), c0 = mixc(hex(0xB98545), hex(0xDDB573), tone); strand(g, v => spline(P, v), .0185, { seg: 44, KV: 44, col: (u, v, p, s) => { const m = h2(floor(v * 60), i, 3); return s[1] > .90 ? lift(c0, .24) : m < .16 ? dark(c0, .90) : s[1] < .35 ? dark(c0, .74) : c0; } });
    } });
    // roast pork: wide slices at the front, with the grain of the meat and lines of fat
    [[.34, .60, .30, .23, -.14, .015, 1], [.55, .38, .26, .24, .5, .030, 2], [.10, .74, .24, .135, .06, .050, 3], [.44, .33, .26, .13, .22, .010, 4]].forEach(([x, z, a, b, rot, up, id]) => g.set(4, LACQ, () => g.at([T(x, dome(x, z) + up, z), RY(-rot), RZ(-.10 * (x > .5 ? 1 : 0)), RX(.13), flat], () => {
      const L = [...Array(110)].map((_, k) => { const t = k / 110 * TAU, r = 1 + .055 * sin(t * 3 + id) + .035 * sin(t * 7 + id * 2) + .014 * sin(t * 17); return [a * r * cos(t), b * r * sin(t)]; }), ex = a * (id === 1 ? -.28 : .2), ey = b * -.10;
      g.W = p => [p[0], p[1], p[2] + .016 * sin(p[0] * 11 + id) * cos(p[1] * 9)]; g.cut([L], { z: .034, h: .046, puff: [.014, .035], side: (u, v, w) => h2(floor(u * 60), floor(w * 90)) < .4 ? hex(0x5A3220) : hex(0x74462E), c: (u, v) => {
        const l = hyp(u - ex, (v - ey) * 1.18), t = atan2(v - ey, u - ex), fib = sin((u * cos(.5) + v * sin(.5)) * 95 + 3 * sin(v * 16 + id)), n = h2(floor(u * 70), floor(v * 70), id), e = hyp(u / a, v / b);
        const ring = abs(l - .105 - .010 * sin(t * 3)), swirl = abs(l - .062 - .006 * sin(t * 2 + 1)); if (e > .955) return hex(0x5E3524); if (ring < .0065) return hex(0x74503E); if (swirl < .004) return hex(0x86604C);
        const seam = abs(v - .30 * b - .035 * sin(u * 12 + id)); if (seam < .0075 && l > .11) return hex(0xD9B898); if (abs(u - .42 * a - .03 * sin(v * 15)) < .006 && l > .11) return hex(0xCFA98A);
        const c = mixc(hex(0x86604A), hex(0xA98468), .5 + .30 * fib + .5 * (n - .5)); return n > .93 ? lift(c, .20) : l < .105 ? mixc(c, hex(0x9A6A58), .45) : c; } }); g.W = null; })));
    // half a soy egg, its yolk still soft, a little off centre
    g.set(5, LACQ, () => g.at([T(-.43, dome(-.43, .20) - .012, .20), RY(-.18), RZ(-.10), RX(.20)], () => {
      g.surf((u, v) => { const t = u * TAU, e = -v * PI / 2, k = pow(cos(e), .82); return [.236 * k * cos(t), .150 * sin(e) + .135, .205 * k * sin(t)]; }, { wrap: true, v: [0, .72], flip: true, K: 60, KV: 30, col: (u, v, p) => mixc(hex(0xA35B2C), hex(0x5E2C12), ss(0, .5, v) * .8 + .2 * h2(floor(u * 60), floor(v * 20))) });
      g.at([T(0, .135, 0), flat], () => { const e = (r, x, y, w) => [...Array(100)].map((_, i) => { const t = i / 100 * TAU, q = r * (1 + (w || 0) * sin(t * 3 + 1)); return [q * .236 * cos(t) + x, q * .205 * sin(t) + y]; });
        g.art([{ l: [e(1, 0, 0)], z: 0, puff: [.010, .03], c: (x, y) => { const q = hyp(x / .236, y / .205); return q > .965 ? hex(0x8A4A22) : q > .915 ? hex(0xD8B08A) : mixc(hex(0xF4EBDA), hex(0xE6D3B8), ss(.55, .95, q) + .25 * (h2(floor(x * 60), floor(y * 60)) - .5)); } },
          { l: [e(.66, -.040, .030, .018)], z: .012, h: .004, puff: [.006, .05], c: (x, y) => { const q = hyp((x + .04) / .156, (y - .03) / .135), n = h2(floor(x * 46), floor(y * 46)), s = sin(x * 34 + 2 * sin(y * 27)) + sin(y * 31 - x * 12); return q > .93 ? hex(0xE58A1C) : s > 1.1 ? hex(0xFFC85A) : n < .20 ? hex(0xEE9A26) : mixc(hex(0xFFAE38), hex(0xEE8F20), clamp(q, 0, 1)); } }]); }); }));
    // naruto: a thick slice with a pressed edge, leaning back against the noodles
    g.set(7, LACQ, () => g.at([T(.07, dome(.07, -.33) + .070, -.33), RY(.10), RX(.50), flat], () => { const o = [...Array(150)].map((_, k) => { const a = k / 150 * TAU, r = .212 * (1 + .030 * cos(a * 17) + .022 * sin(a * 2 + 1)); return [r * cos(a), r * .97 * sin(a)]; }), P = [];
      for (let k = 0; k <= 40; k++) { const t = k / 40, a = -.7 + t * 8.6, r = .020 + .074 * pow(t, .85); P.push([.004 + r * cos(a) * 1.05, -.014 + r * sin(a) * .86]); }
      g.art([{ l: [o], z: .075, h: .135, puff: [.012, .035], c: (x, y) => { const q = hyp(x, y) / .212, n = h2(floor(x * 60), floor(y * 60)); return mixc(hex(0xE9E0CC), hex(0xCDBD9C), ss(.45, 1, q) * .8 + .22 * n); }, side: (x, y) => abs(fract(atan2(y, x) / TAU * 17) - .5) < .16 ? hex(0xBCA788) : hex(0xDFD0B4) }]);
      g.pen(P, t => .021 * (.45 + .75 * sin(PI * clamp(.12 + t * .8, 0, 1))), hex(0xD84F7E), { z: .075 + .012 + g.d * .5, k: 200 }); }));
    // scallions, heaped across the middle and scattered to the edge
    for (let i = 0; i < 92; i++) { let x, z; if (i < 50) { const t = i / 50, s = (h2(i, 31) + h2(i, 32) - 1) * .30; x = mix(-.12, .52, t) + s * .4; z = mix(.16, .30, t) + s + .10 * sin(t * 7); } else if (i < 66) { x = mix(-.62, -.12, h2(i, 33)); z = mix(-.36, -.02, h2(i, 34)) - .1 * x; } else { const a = h2(i, 35) * TAU, r = .34 + .46 * h2(i, 36); x = r * cos(a); z = r * sin(a); }
      if (hyp(x, z) > .82 || hyp((x + .43) / .27, (z - .19) / .24) < 1 || hyp(x - .07, z + .30) < .20) continue; const high = i < 50 ? .050 + .045 * h2(i, 37) : .070; g.set(30 + i % 60, LACQ, () => scallion(g, i, x, dome(x, z) + high, z, h2(i, 38) * TAU, (h2(i, 39) - .5) * 1.2, .034 + .030 * h2(i, 40), .027 + .012 * h2(i, 41))); }
    settle(g, from, 1, Y);
    // two sticks laid across the rim: plum lacquer and a gold crane, a band of waves, then bare bamboo, grooved at the tip
    [[0, 0], [.018, .098]].forEach(([dx, dz], j) => g.set(20, LACQ, () => g.cone([-1.56 + dx, .872, -.085 + dz], [.86 + dx, .838, -1.150 + dz * .82], .052, .021, { KV: 60, seg: 60, col: (u, v, p, q) => {
      const a = u * TAU, wv = v * 2.64; if (v < .012) return hex(0x5A2A5E);
      if (v < .225) { const s = (wv - .31 - j * .05) / .21, h = q[1] * .9 + .28 * q[2] - .10 * s, edge = .92 * pow(max(0, 1 - s * s), .55), slit = s > -.55 && s < .75 && abs(fract(s * 3.1 + h * .55) - .5) < .13 && h < edge * .30; return abs(s) < 1 && h > -.35 && h < edge && !slit ? tag(h > edge * .62 ? hex(0xF6D06A) : hex(0xCF9628), METAL) : hex(0x341539); }
      if (v < .330) { const x = wv * 6.4, y = a * 1.9, r = floor(y / .5); let m = 9; for (let k = 1; k >= 0; k--) { const o = (((r - k) % 2) + 2) % 2 ? .5 : 0, cx = floor(x - o) + .5 + o, l = hyp(x - cx, y - (r - k) * .5); if (l < .56) { m = l; break; } } return m > .40 || m < .16 ? hex(0x4A1C48) : hex(0xD9794C); }
      const gr = sin(a * 5 + wv * 2.2 + 2 * sin(wv * 3)) + .6 * sin(a * 11 - wv * 5), groove = v > .80 && v < .955 && fract((v - .80) / .0195) < .30; return groove ? hex(0x9A6A34) : gr > 1.0 ? hex(0xBF8A4C) : gr < -1.05 ? hex(0xE9C48C) : hex(0xD6A567); } })));
    for (const [dx, dz] of [[0, 0], [.018, .098]]) for (const [e, rad, c] of [[-1, .052, hex(0x4A2150)], [1, .021, hex(0xC08F52)]]) { // their ends are closed
      const A = [-1.56 + dx, .872, -.085 + dz], B = [.86 + dx, .838, -1.150 + dz * .82], d = norm([(B[0] - A[0]) * e, (B[1] - A[1]) * e, (B[2] - A[2]) * e]), u = norm([-d[2], 0, d[0]]), v = [u[1] * d[2] - u[2] * d[1], u[2] * d[0] - u[0] * d[2], u[0] * d[1] - u[1] * d[0]], q = e < 0 ? A : B;
      for (let y = -rad; y <= rad; y += g.d * .86) for (let x = -rad; x <= rad; x += g.d * .95) if (hyp(x, y) < rad) g.put([0, 1, 2].map(k => q[k] + u[k] * x + v[k] * y), d, c, 20, LACQ); }
    g.set(200, GLOW, () => steam(g, [[-.42, .98, -.50, .66, .036], [.02, 1.04, -.72, .82, .040], [.48, .98, -.55, .68, .036]]));
  }

  /* =====================================================================
     2 · Noren, the curtain at the door. aux 0 frame · 1–3 the panels
     ===================================================================== */
  function noren(g) {
    const Y = .74; g.set(0, MATTE, () => { const wd = (s, t) => fract(t * 3 + .3 * sin(s * 5)) < .16 ? hex(0x3A2416) : hex(0x563622);
      for (const s of [-1, 1]) g.box(s * 1.07, -.02, 0, .062, 1.10, .062, (a, b) => wd(b * 4, a), {}); g.box(0, 1.02, 0, 1.30, .070, .085, (a, b) => wd(a * 5, b), {}); g.box(0, .90, 0, 1.0, .025, .045, hex(0x3A2416), { no: 'lr' });
      for (const s of [-1, 1]) g.box(s * 1.07, -1.09, 0, .10, .04, .10, hex(0x8D8A86), {});
      g.tube(t => [mix(-1.02, 1.02, t), Y + .03, .09], v => .026 + .006 * exp(-pow((fract(v * 7) - .5) * 14, 2)), { col: (u, v) => abs(fract(v * 7) - .5) < .025 ? hex(0x9A7434) : BAMB, KV: 80, seg: 40, mat: LACQ }); });
    for (let k = 0; k < 3; k++) { const x = -.655 + .655 * k; g.set(1 + k, MATTE, () => { g.W = p => { const f = clamp((Y - p[1]) / 1.4, 0, 1); return [p[0], p[1], p[2] + (.018 + .036 * f) * sin((p[0] - x) * 13 + k * 1.9)]; };
      const R = .215, cy = .12, L = [{ l: [[[x - .315, Y - .03], [x + .315, Y - .03], [x + .315, -.80], [x - .315, -.80]]], z: .09, h: .012, c: (u, v) => v < -.70 && v > -.735 ? WHITE : abs(u - x) > .302 ? DIND : IND, side: DIND, back: DIND }];
      for (const s of [-1, 0, 1]) L.push({ l: [rect(x + s * .235 - .045, Y - .07, x + s * .235 + .045, Y + .062)], z: .128, h: .012, c: IND, side: DIND });
      L.push({ l: [circ(x, cy, R, 120), ...mark(k === 0 ? 1 : k === 1 ? 0 : 2).map(l => moved(l, x, cy, 0, k === 1 ? 1.05 : .98))], z: .098, c: WHITE }); g.art(L); g.W = null; }); }
  }

  /* =====================================================================
     3 · Nabe: the stock pot on its fire. aux 0 stove · 2 broth · 3–9 what simmers · 40–53 flames · 60–79 bubbles · 90 lid · 200+ steam
     ===================================================================== */
  function nabe(g) {
    const Y = .90; g.set(0, MATTE, () => {
      g.turn([[.60, 0], [.70, .05], [.74, .20], [.72, .36], [.76, .42]], { k: 16, K: 80, col: (u, v, p) => { const a = fract(atan2(p[2], p[0]) / TAU * 7 + .25), y = p[1], w = abs(a - .5); if (y > .11 && y < .29 && w < .20) { const e = min(.20 - w, min(y - .11, .29 - y) * 2.4); return e < .035 ? INK2 : G_(mixc(hex(0xFFC45A), hex(0xE8380F), ss(.12, .28, y))); } return y < .035 || y > .395 ? hex(0x6E4A33) : abs(y - .335) < .008 ? hex(0x8A5C3E) : CLAY; } });
      g.lathe([[.76, .42], [.66, .42], [.60, .34]], { col: hex(0x5A3A28), K: 70 }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .52; g.box(cos(a) * .69, .455, sin(a) * .69, .05, .04, .05, INK2, { no: 'd' }); } });
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; g.set(40 + i, GLOW, () => g.at([T(cos(a) * .60, .40, sin(a) * .60)], () => g.turn([[.010, 0], [.052, .045], [.048, .105], [.022, .17], [.002, .235]], { k: 10, K: 16, col: (u, v, p) => G_(p[1] < .06 ? hex(0x5AA0FF) : p[1] < .12 ? hex(0xFFD05A) : hex(0xFF6A1E)) }))); }
    g.set(1, LACQ, () => { bowlOf(g, [[.42, .50], [.66, .52], [.88, .64], [.99, .82], [1.02, .97]], { K: 90, col: (u, v, p) => { const y = p[1], a = atan2(p[2], p[0]); if (y > .945) return hex(0x5B3524); if (y > .74) { const q = abs(y - .845 - .030 * sin(a * 16)); return q < .011 || abs(y - .905) < .006 || abs(y - .775) < .006 ? IND : CREAM; } return y > .725 ? hex(0x7A4A30) : hex(0x5B3524); } });
      g.at([T(0, .975, 0), RX(PI / 2)], () => g.ring(0, 0, 0, 1.0, .026, { col: hex(0x5B3524), seg: 110, KV: 110 })); g.lathe([[.975, .97], [.90, Y - .02]], { col: CREAM, K: 90 });
      for (const s of [-1, 1]) g.tube(t => { const a = (t - .5) * 1.0; return [s * (1.0 + .16 * cos((t - .5) * PI)), .855, sin(a) * .42]; }, .042, { col: hex(0x5B3524), seg: 24, KV: 24 }); });
    lay(g, [], () => g.set(2, LACQ, () => g.cut([circ(0, 0, .925, 200)], { z: Y, c: (x, y) => { const s = sin(x * 9 + 2 * sin(y * 5)) + sin(y * 11 - x * 4); return s > 1.1 ? hex(0xFFF0C8) : WHITE; } }))); // tinted by the hours it has been on
    g.set(3, LACQ, () => { for (const [x, z, r] of [[-.42, .18, .4], [-.30, .40, .7]]) g.at([T(x, Y + .02, z), RY(r), flat], () => { g.W = p => [p[0], p[1], p[2] + .035 * sin(p[0] * 13)]; g.cut([rrect(.27, .075, .02)], { z: .02, h: .03, c: (u, v) => abs(v) > .058 ? hex(0x27401F) : hex(0x3C5C2C), side: hex(0x27401F) }); g.W = null; }); });
    [[.02, .50], [.30, .30], [.10, .12]].forEach(([x, z], i) => g.set(4 + i, MATTE, () => g.at([T(x, Y + .045, z), RY(i * .5 + .2)], () => g.box(0, 0, 0, .092, .058, .092, WHITE, { edge: hex(0xEBE0C8), no: 'd' }))));
    [[-.22, -.34, .19], [.24, -.40, .17]].forEach(([x, z, r], i) => g.set(7 + i, MATTE, () => { g.surf((u, v) => { const t = u * TAU, e = v * PI / 2, k = cos(e); return [x + r * k * cos(t), Y + .012 + .115 * sin(e), z + r * k * sin(t)]; }, { wrap: true, flip: true, v: [0, .995], KV: 24, col: (u, v, p) => { const a = p[0] - x, b = p[2] - z, q = hyp(a, b); for (let j = 0; j < 3; j++) { const t = j / 3 * PI + i * .4, l = abs(a * sin(t) - b * cos(t)); if (l < .015 && q < r * .74) return hex(0xF5E3C4); } return mixc(hex(0x7B4A2A), hex(0x5A331C), ss(.4, 1, q / r)); } }); }));
    g.set(9, LACQ, () => { for (const [x, z, s] of [[.56, .06, .115], [.44, -.12, .10], [-.60, -.14, .11]]) lay(g, [T(x, Y + .02, z)], () => g.cut([[...Array(60)].map((_, k) => { const a = k / 60 * TAU, r = s * (.80 + .22 * abs(cos(a * 2.5))); return [r * cos(a), r * sin(a)]; }), circ(0, 0, .018, 14)], { z: .025, h: .035, c: CARROT, side: hex(0xC9551A) })); for (let i = 0; i < 9; i++) { const a = i * .55 + 1.2, r = .70; lay(g, [T(r * cos(a) * .9, Y + .02, r * sin(a))], () => g.cut([circ(0, 0, .056, 34), circ(0, 0, .030, 22)], { z: .02, h: .04, c: i & 1 ? hex(0xCFE8A0) : LEEK, side: DLEEK })); } });
    for (let i = 0; i < 20; i++) { const a = i * 2.39996, r = .82 * sqrt((i + .5) / 20), q = .030 + .024 * h2(i, 3); g.set(60 + i, LACQ, () => g.surf((u, v) => { const t = u * TAU, e = v * PI / 2, k = cos(e); return [r * cos(a) + q * k * cos(t), Y + .004 + q * .9 * sin(e), r * sin(a) + q * k * sin(t)]; }, { wrap: true, flip: true, v: [0, .99], KV: 12, col: (u, v) => v > .7 ? WHITE : hex(0xFFE3A6) })); }
    g.set(90, LACQ, () => { g.turn([[.965, .985], [.90, 1.045], [.66, 1.15], [.34, 1.215], [.14, 1.225]], { k: 22, K: 90, col: (u, v, p) => { const r = hyp(p[0], p[2]), a = atan2(p[2], p[0]); if (r > .925) return hex(0x5B3524); const q = abs(r - .72 - .035 * sin(a * 14)); return q < .012 || abs(r - .82) < .007 || abs(r - .60) < .007 ? IND : CREAM; } }); g.lathe([[.14, 1.225], [.13, 1.275], [.175, 1.305], [.175, 1.325], [0, 1.335]], { col: hex(0x5B3524), K: 40 }); });
    g.set(200, GLOW, () => steam(g, [[-.42, 1.12, -.35, .85, .06], [0, 1.18, -.45, 1.0, .06], [.44, 1.12, -.35, .85, .06]]));
  }

  /* =====================================================================
     4 · Nigiri on a geta board. aux 0 board · 1–4 the pieces · 5 ginger and wasabi
     ===================================================================== */
  function plank(g, a, b, h, z) { lay(g, [], () => g.cut([rrect(a, b, .03, 4)], { z, h, c: grain(HINO, 8), side: HINO2, mat: MATTE })); }
  function nigiri(g) {
    g.set(0, MATTE, () => { plank(g, 1.16, .46, .07, .26); for (const s of [-1, 1]) g.box(s * .74, .095, 0, .055, .095, .44, (a, b) => fract(b * 3) < .18 ? dark(HINO2, .86) : HINO2, { no: 'd' }); });
    [-.80, -.33, .14, .61].forEach((x, i) => g.set(1 + i, LACQ, () => sized(g, 1.0, [T(x, .262, .02), RY(1.02)], () => nigiri1(g, i))));
    g.set(5, LACQ, () => { lay(g, [T(.98, .262, .16)], () => { for (let i = 0; i < 4; i++) { const a = i * 1.7, r = .125 - i * .022; g.at([T(0, 0, i * .022)], () => { g.W = p => [p[0], p[1], p[2] + .022 * sin(atan2(p[1], p[0]) * 5 + i)]; g.cut([[...Array(60)].map((_, k) => { const t = k / 60 * TAU, q = r * (1 + .10 * sin(t * 3 + a)); return [q * cos(t), q * sin(t)]; })], { z: .03, h: .014, c: (u, v) => abs(fract(hyp(u, v) * 24) - .5) < .12 ? hex(0xE98B8A) : GINGER, side: hex(0xE07F80) }); g.W = null; }); } });
      g.at([T(.98, 0, -.20)], () => g.turn([[.085, .262], [.080, .30], [.055, .345], [.012, .375]], { k: 10, K: 30, col: WASABI })); });
  }

  /* =====================================================================
     5 · Maki on slate. aux 0 slate and dish · 1–5 the pieces that wait · 10 the sticks and the piece they carry to the soy
     ===================================================================== */
  const SLATE = hex(0x3B4148);
  function maki(g) {
    g.set(0, MATTE, () => lay(g, [], () => g.cut([rrect(1.16, .56, .05).map((p, i) => [p[0] + .012 * sin(i * 5), p[1] + .010 * sin(i * 7)])], { z: .06, h: .06, side: hex(0x24282D), c: (x, y) => { const q = sin(x * 5 + 3 * sin(y * 3)) + sin(y * 13 + x * 2); return q > 1.25 ? hex(0x4C535B) : SLATE; } })));
    [[-.86, -.20], [-.46, -.20], [-.06, -.20], [-.86, .21], [-.46, .21]].forEach(([x, z], i) => g.set(1 + i, MATTE, () => g.at([T(x, .062, z), RY(i * .7)], () => roll1(g, i))));
    g.set(0, LACQ, () => { g.at([T(.66, .06, .02)], () => { g.turn([[.20, 0], [.25, .03], [.335, .105], [.350, .125]], { k: 14, K: 60, col: (u, v, p) => p[1] > .112 ? GOLD : hex(0x8E1B14) }); g.lathe([[.350, .125], [.310, .085]], { col: hex(0xB4271B), K: 60 }); lay(g, [], () => g.cut([circ(0, 0, .315, 100)], { z: .085, c: (x, y) => { const q = hyp(x + .10, y - .11); return q < .045 ? hex(0x7A3A22) : SOY; } })); }); });
    g.set(10, LACQ, () => { g.at([T(-.06, .062, .21)], () => { g.set(10, MATTE, () => roll1(g, 2)); g.at([T(0, .155, 0), RY(-.55), RZ(.52)], () => { g.at([T(-.05, .0, 0)], () => sticks(g, 1.15, .186, -.085, INK, CRIM)); }); }); });
  }

  /* =====================================================================
     6 · Tempura on a woven tray. aux 0 tray and paper · 1–3 prawns · 4 lotus · 5 leaf · 6 pumpkin · 7 the dip
     ===================================================================== */
  function tempura(g) {
    g.set(0, MATTE, () => { const R = 1.0;
      lay(g, [], () => g.cut([circ(0, 0, R, 200)], { z: .06, h: .05, side: hex(0x9C7434), c: (x, y) => { const u = (x + y) * 8.6, v = (x - y) * 8.6, k = (floor(u) + floor(v)) & 1, f = k ? abs(fract(u) - .5) : abs(fract(v) - .5); return f > .40 ? hex(0x9C7434) : k ? BAMB : hex(0xE9CC8C); } }));
      g.at([T(0, .075, 0), RX(PI / 2)], () => g.ring(0, 0, 0, R, .050, { col: (u, v) => fract(v * 60 + u) < .22 ? hex(0x8A6228) : BAMB, seg: 120, KV: 120 }));
      lay(g, [], () => { g.W = p => [p[0], p[1], p[2] + .012 * sin(p[0] * 7) * sin(p[1] * 6)]; g.cut([moved(rrect(.66, .56, .01, 2), -.04, .0, .22)], { z: .098, h: .012, c: WHITE, side: hex(0xD8D5CC) }); g.W = null; }); });
    [[-.22, .22, .08, .42, .05], [-.05, .30, .30, .20, .10], [.10, .16, -.12, .62, .02]].forEach(([x, y, z, a, b], i) => g.set(1 + i, MATTE, () => sized(g, 1.02, [T(x, y - .02, z), RY(a), RZ(.10 + b)], () => prawn(g, 3 + i * 4))));
    g.set(4, MATTE, () => { g.at([T(-.40, .34, -.36), RY(.25), RX(-.42)], () => lotus(g, .25)); g.at([T(-.02, .30, -.46), RY(-.15), RX(-.55)], () => lotus(g, .21)); });
    g.set(5, LACQ, () => g.at([T(.46, .13, -.34), RY(-.5), flat], () => { const o = []; for (let i = 0; i < 90; i++) { const a = i / 90 * TAU, r = (.17 + .10 * pow(max(0, cos(a)), 3)) * (1 + .07 * abs(sin(a * 13))); o.push([r * cos(a) * 1.15, r * sin(a) * 1.1]); } g.W = p => [p[0], p[1], p[2] + .22 * abs(p[1]) + .10 * p[0] * p[0]]; g.cut([o], { z: .02, h: .010, side: DLEEK, back: DLEEK, c: (x, y) => { const v = abs(fract((x + abs(y) * -.9) * 13) - .5); return abs(y) < .008 || v < .07 ? hex(0x9CCB6A) : hex(0x3E8A36); } }); g.W = null; }));
    g.set(6, MATTE, () => g.at([T(.42, .24, .16), RY(.9), RX(-.75)], () => { const a = arc(0, 0, .27, .15, PI - .15, 40), b = arc(0, .03, .155, PI - .2, .2, 30); g.cut([[...a, ...b]], { z: .035, h: .07, c: (x, y) => hyp(x, y) > .252 ? hex(0x3C6A33) : h2(floor(x * 34), floor(y * 34)) < .3 ? hex(0xF7BE58) : hex(0xEE9A2C), side: hex(0xD9882A), back: hex(0xEE9A2C) }); }));
    g.set(7, LACQ, () => g.at([T(.72, .04, .60)], () => { g.turn([[.15, 0], [.21, .05], [.27, .17], [.285, .23]], { k: 14, K: 60, col: (u, v, p) => p[1] > .205 ? IND : abs(p[1] - .13) < .012 || abs(p[1] - .165) < .006 ? IND : WHITE }); g.lathe([[.285, .23], [.255, .165]], { col: WHITE, K: 60 }); lay(g, [], () => g.cut([circ(0, 0, .262, 90)], { z: .165, c: hex(0x9A5A22) })); g.turn([[.12, .165], [.10, .205], [.05, .235], [.004, .245]], { k: 8, K: 24, mat: MATTE, col: (u, v, p) => h2(floor(u * 20), floor(v * 5)) < .3 ? hex(0xE6E6DE) : WHITE }); }));
  }

  /* =====================================================================
     7 · Yakitori over charcoal. aux 0 grill · 1 coals · 10–13 the skewers, each turned in its time · 200+ smoke
     ===================================================================== */
  function lump(g, x, y, z, a, b, c, o) { g.surf((u, v) => { const t = u * TAU, e = (v - .5) * PI, m = 3.4, q = pow(pow(abs(cos(t)), m) + pow(abs(sin(t)), m), -1 / m), w = pow(pow(abs(cos(e)), m) + pow(abs(sin(e)), m), -1 / m), k = cos(e) * w; return [x + a * k * q * cos(t), y + b * w * sin(e), z + c * k * q * sin(t)]; }, { wrap: true, flip: true, v: [.004, .996], K: 48, KV: 40, ...o }); }
  function yakitori(g) {
    const H = .46; g.set(0, MATTE, () => {
      for (const s of [-1, 1]) { g.box(0, .24, s * .42, 1.10, .24, .055, (a, b) => b > .93 || b < .07 ? INK : hex(0xD9B98C), { no: 'd' }); g.box(s * 1.045, .24, 0, .055, .24, .37, (a, b) => b > .93 || b < .07 ? INK : hex(0xD9B98C), { no: 'd' }); }
      for (const s of [-1, 1]) for (const q of [-1, 1]) g.box(s * 1.075, .24, q * .45, .045, .245, .045, INK2, { no: 'd', edge: hex(0x4A4C52) });
      g.box(0, .26, .478, .16, .055, .008, INK, { no: 'bd' }); g.box(0, .485, .40, 1.0, .012, .014, tag(STEEL, METAL), {}); g.box(0, .485, -.40, 1.0, .012, .014, tag(STEEL, METAL), {}); });
    g.set(1, GLOW, () => { for (let i = 0; i < 40; i++) { const c = i % 10, r = floor(i / 10), x = -.88 + c * .196 + .06 * (r & 1) + .03 * h2(i, 1), z = -.27 + r * .18, a = .085 + .02 * h2(i, 2); g.at([T(x, .25 + .03 * h2(i, 3), z), RY(h2(i, 4) * 3)], () => lump(g, 0, 0, 0, a, .062, .070, { col: (u, v, p) => { const k = sin(p[0] * 60 + i) + sin(p[1] * 70) + sin(p[2] * 55 + i * 2); return k > .9 ? tag(hex(0x3A2A28), MATTE) : k > .35 ? G_(hex(0xB3260A)) : G_(mixc(hex(0xE83A0C), hex(0xFF8A2A), h2(i, 6))); } })); } });
    for (let i = 0; i < 4; i++) { const x = -.72 + i * .48; g.set(10 + i, LACQ, () => g.at([T(x, H + .10, 0)], () => {
      g.cone([0, 0, -.52], [0, 0, .86], .013, .016, { col: hex(0xE2BE7E), mat: MATTE }); g.box(0, 0, .82, .026, .011, .06, hex(0xE2BE7E), {});
      const glaze = s => (u, v, p) => { const k = sin(p[2] * 38 + s) + sin(p[0] * 44 + s * 2) + sin(p[1] * 41 - s); return k > 1.5 ? hex(0x3B1A0E) : k > .7 ? hex(0x7E3C18) : k < -1.5 ? hex(0xE79A48) : hex(0xB4622A); };
      if (i === 1) for (let k = 0; k < 3; k++) g.ball(0, 0, -.27 + k * .27, .118, .112, .125, { col: glaze(k * 3) }); // meatballs
      else if (i === 3) for (let k = 0; k < 3; k++) { g.at([T(0, 0, -.28 + k * .28), RX(PI / 2)], () => { g.lathe([[.0, -.05], [.125, -.05], [.125, .045], [.0, .05]], { K: 40, col: (u, v, p) => { const r = hyp(p[0], p[2]); return r < .115 && abs(abs(p[0]) - abs(p[2])) < .014 ? hex(0x9A6A3A) : h2(floor(u * 26), floor(p[1] * 40)) < .3 ? hex(0xD9A566) : hex(0xF0D2A0); } }); }); } // king oyster
      else for (let k = 0; k < 5; k++) { const z = -.34 + k * .17; if (k & 1) g.at([T(0, 0, z), RZ(PI / 2)], () => g.lathe([[.0, -.115], [.058, -.115], [.058, .115], [.0, .115]], { K: 30, col: (u, v, p) => p[1] > .03 ? LEEK : hyp(p[0], p[2]) < .03 ? hex(0xCFE3A8) : hex(0xF2F4DE) })); else lump(g, 0, 0, z, .125, .088, .095, { col: glaze(i * 5 + k) }); }
    })); }
    g.set(200, GLOW, () => steam(g, [[-.60, .74, -.46, .70], [-.08, .78, -.50, .86], [.46, .74, -.46, .70]]));
  }

  /* =====================================================================
     8 · Sake. aux 0 the box and a cup · 1 the bottle, stored upright at .62 · 3 what fills the box · 100–150 the stream
     ===================================================================== */
  function sake(g) {
    const X = -.42, a = .36, w = .045, H = .46;
    g.set(0, MATTE, () => { const wd = (s, t) => fract(t * 4 + .25 * sin(s * 4)) < .16 ? dark(HINO, .87) : HINO; g.at([T(X, 0, 0)], () => {
      for (let k = 0; k < 4; k++) g.at([RY(k * PI / 2)], () => { g.quad([-a, 0, a], [2 * a, 0, 0], [0, H, 0], [0, 0, 1], (s, t) => { if (k === 0 || k === 3) { } const q = min(s, 1 - s); return q < .075 && (floor(t * 5) & 1) ? HINO2 : wd(s, t); }); g.quad([-a + w, H, a - w], [2 * (a - w), 0, 0], [0, 0, w], [0, 1, 0], HINO); g.quad([-a + w, .06, a - w], [2 * (a - w), 0, 0], [0, H - .06, 0], [0, 0, -1], (s, t) => wd(s, t)); g.quad([a - w, H, a - w], [w, 0, 0], [0, 0, w], [0, 1, 0], HINO2); });
      g.at([T(0, H * .47, a + .004)], () => { g.mat = MATTE; g.cut(mark(0).map(l => moved(l, 0, 0, 0, .88)), { z: g.d * .3, c: hex(0x9A2417) }); }); });
      });
    lay(g, [T(X, 0, 0)], () => g.set(3, LACQ, () => { g.cut([rect(-a + w + .004, -a + w + .004, a - w - .004, a - w - .004)], { z: .42, c: (x, y) => { const q = min(a - w - abs(x), a - w - abs(y)); return q < .020 ? hex(0xFFFFFF) : sin(x * 14 + 4 * y) + sin(y * 17) > 1.3 ? hex(0xF2FBFF) : hex(0xBFE0EA); } }); for (let i = 0; i < 9; i++) { const t = i * 2.4, r = .055 + .02 * i; g.cut([moved(rrect(.017, .011, .002, 2), r * cos(t), r * sin(t), t)], { z: .425, c: mGOLD }); } }));
    g.set(0, LACQ, () => { for (const [x, z] of [[.10, .52], [.48, .62]]) g.at([T(x, 0, z)], () => { g.turn([[.075, 0], [.085, .03], [.130, .10], [.150, .19]], { k: 12, K: 50, col: (u, v, p) => p[1] > .175 ? IND : WHITE }); g.lathe([[.150, .19], [.095, .07]], { col: WHITE, K: 50 }); lay(g, [], () => g.cut([circ(0, 0, .128, 60)], { z: .135, c: (u, v) => { const r = hyp(u, v); return (r > .040 && r < .066) || (r > .088 && r < .104) ? IND : hex(0xEAF4F6); } })); }); });
    // the bottle
    g.set(1, LACQ, () => g.at([T(.62, 0, 0)], () => { g.lathe([[0, 0], [.20, 0], [.215, .02]], { col: hex(0xB7A58C), K: 60 });
      g.turn([[.215, .02], [.285, .18], [.290, .42], [.215, .66], [.095, .84], [.078, .95], [.120, 1.035]], { k: 40, K: 70, col: (u, v, p) => { const y = p[1], t = atan2(p[2], p[0]); if (y > 1.0) return IND; if (y < .055) return IND; if (y > .13 && y < .30) { const c = fract(t / TAU * 15), r = floor((y - .13) / .057), q = hyp((fract(t / TAU * 15 + (r & 1) * .5) - .5) * .122, (y - .13) - r * .057); return q > .049 || (q > .028 && q < .037) || q < .014 ? IND : WHITE; } if (abs(y - .325) < .008 || abs(y - .108) < .008 || abs(y - .80) < .010) return IND; return WHITE; } });
      g.lathe([[.120, 1.035], [.080, 1.0]], { col: WHITE, K: 40 }); for (const s of [1]) g.set(1, LACQ, () => { const w0 = (p) => { const y = p[1], r = .2935 - max(0, y - .40) * .30 + p[2], t = PI / 2 - p[0] / .29; return [r * cos(t), y, r * sin(t)]; }; g.W = w0; g.cut(mark(1).map(l => moved(l, 0, .485, 0, 1.0)), { z: .006, c: IND }); g.W = null; }); }));
    g.set(100, LACQ, () => g.tube(t => spline([[-.31, 1.00, 0], [-.385, .93, 0], [-.415, .76, 0], [-.42, .50, 0], [-.42, .10, 0]], t), v => .034 - .010 * v, { col: (u, v, p, q) => q[2] > .55 ? WHITE : hex(0xCDE9F2), seg: 40, KV: 60, aux: (u, v) => 100 + v * 50 }));
  }

  /* =====================================================================
     9 · The knife. aux 0 board · 1 garnish · 5 knife · 10–18 the slices, first one first
     ===================================================================== */
  function knife(g) {
    g.set(0, MATTE, () => { lay(g, [T(.08, 0, 0)], () => g.cut([rrect(1.26, .56, .02, 3)], { z: .10, h: .10, c: grain(HINO, 6.5), side: (x, y, z) => fract(z * 28) < .2 ? dark(HINO2, .86) : HINO2 })); });
    for (let i = 0; i < 9; i++) { const x1 = .15 - .11 * i, xc = x1 - .055; g.set(10 + i, LACQ, () => { const S = [[-.235, .10], [.225, .10], [.245, .20], [.235, .33], [.16, .405], [.02, .425], [-.14, .395], [-.235, .30]], L = []; for (let k = 0; k < 80; k++) { const f = k / 80 * S.length, a = floor(f), u = f - a, P = j => S[(a + j + S.length) % S.length], b = P(0), c = P(1), p0 = P(-1), d = P(2); L.push([0, 1].map(j => { const cr = .5 * (2 * b[j] + (c[j] - p0[j]) * u + (2 * p0[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - p0[j] - 3 * c[j] + d[j]) * u * u * u); return mix(mix(b[j], c[j], u), cr, .75); })); }
      const flesh = (z, y) => { const q = hyp(z * .9, (y - .02) * 1.0), t = fract(q / .082 + .10 * sin(z * 9)); return t < .22 ? hex(0xFFEBDA) : t < .30 ? hex(0xFFB68A) : hex(0xFF7A3A); };
      g.at([T(xc, 0, 0), RY(PI / 2)], () => g.cut([L], { z: .052, h: .104, c: flesh, side: (z, y, w) => y > .30 ? hex(0xFFA876) : hex(0xF56F30), back: flesh })); }); }
    // blade in y, z: the point far away, the handle towards you
    g.set(5, METAL, () => g.at([T(0, 0, 0), RY(PI / 2)], () => { const top = [], low = []; for (let k = 0; k <= 40; k++) { const t = k / 40; top.push([mix(-.42, 1.06, t), .255 - .02 * t]); low.push([mix(-.42, 1.10, t), .235 * pow(t, 5.0)]); }
      g.cut([[...low, ...top.slice().reverse()]], { z: .008, h: .016, mat: METAL, side: hex(0xEDF1F6), back: STEEL, c: (x, y) => { const e = y - .235 * pow(clamp((x + .42) / 1.5, 0, 1), 5), w = .060 + .012 * sin(x * 17) + .006 * sin(x * 41); return e < w - .008 ? hex(0xF4F7FA) : e < w ? hex(0x8B95A3) : y > .215 ? hex(0x9AA3AF) : hex(0xBCC5D0); } });
      g.at([T(-.50, .165, 0)], () => { g.at([RZ(PI / 2)], () => { g.lathe([[.052, -.08], [.056, .06]], { col: INK, mat: LACQ, K: 24 }); g.lathe([[0, .60], [.050, .60], [.058, .56], [.053, .06]].reverse(), { col: (u, v, p) => fract(u * 8 + p[1] * .7) < .16 ? hex(0x8C6236) : hex(0xC2925A), mat: MATTE, K: 24 }); }); }); }));
    g.set(1, LACQ, () => { for (let i = 0; i < 3; i++) lay(g, [T(-.92, .102, -.28 + i * .22), RY(i)], () => g.cut([[...Array(60)].map((_, k) => { const a = k / 60 * TAU, r = .080 * (.80 + .22 * abs(cos(a * 2.5))); return [r * cos(a), r * sin(a)]; }), circ(0, 0, .014, 12)], { z: .018, h: .018, c: i === 1 ? hex(0xF6B8C8) : CARROT })); });
  }

  /* =====================================================================
     10 · Jubako: three lacquer boxes and a lid. aux 1–3 a tier and what is in it, 4 the lid
     ===================================================================== */
  function jubako(g) {
    const a = .64, h = .29, w = .040, bl = (x, y) => { let c = null; for (const [u, v, r] of [[-.30, .16, .085], [.18, .10, .10], [.42, .20, .060], [-.06, .19, .055]]) { const p = x - u, q = y - v, l = hyp(p, q), t = atan2(q, p); if (l < r * (.62 + .38 * abs(cos(t * 2.5)))) c = l < r * .20 ? CRIM : GOLD; } return c; };
    for (let k = 0; k < 3; k++) g.set(1 + k, LACQ, () => g.at([T(0, k * .30, 0)], () => {
      for (let s = 0; s < 4; s++) g.at([RY(s * PI / 2)], () => { g.quad([-a, 0, a], [2 * a, 0, 0], [0, h, 0], [0, 0, 1], (u, v) => { if (v > .93 || v < .07) return GOLD; const f = bl((u - .5) * 2 * a * (k & 1 ? -1 : 1), v * h); return f || INK; }); g.quad([-a + w, h, a - w], [2 * (a - w), 0, 0], [0, 0, w], [0, 1, 0], INK2); g.quad([a - w, h, a - w], [w, 0, 0], [0, 0, w], [0, 1, 0], INK2); g.quad([-a + w, .05, a - w], [2 * (a - w), 0, 0], [0, h - .05, 0], [0, 0, -1], CRIM); });
      lay(g, [], () => g.cut([rect(-a + w, -a + w, a - w, a - w)], { z: .05, c: CRIM })); for (const o of [-.19, .19]) { g.box(o, .16, 0, .010, .11, a - w, INK2, { no: 'd' }); g.box(0, .16, o, a - w, .11, .010, INK2, { no: 'd' }); }
      const Q = [-.395, 0, .395], food = [ // from the first box to the third
        ['roll', 'bean', 'egg', 'root', 'plum', 'bean', 'egg', 'cake', 'roll'], ['salmon', 'roe', 'tuna', 'plum', 'prawn', 'roe', 'tuna', 'plum', 'salmon'], ['meat', 'root', 'ball', 'plum', 'meat', 'cake', 'ball', 'bean', 'meat']][k];
      food.forEach((f, i) => g.at([T(Q[i % 3], .055, Q[floor(i / 3)])], () => {
        const bed = c => lay(g, [], () => g.cut([rrect(.165, .165, .02, 3)], { z: .10, h: 0, c, mat: MATTE }));
        if (f === 'plum') { bed(rice); g.ball(0, .125, 0, .052, .042, .052, { col: hex(0xC8202B) }); }
        else if (f === 'roe') { bed(rice); for (let j = 0; j < 22; j++) { const t = j * 2.39996, r = .135 * sqrt((j + .5) / 22); roe(g, r * cos(t), .150 - .9 * r * r, r * sin(t), .031); } }
        else if (f === 'salmon' || f === 'tuna') for (const s of [-1, 1]) sized(g, .46, [T(s * .078, .05, 0), RY(1.45)], () => nigiri1(g, f === 'tuna' ? 1 : 0));
        else if (f === 'egg') for (const s of [-1, 0, 1]) g.box(0, .11, s * .105, .145, .075, .044, (u, v) => fract(v * 4) < .20 ? hex(0xDB9A25) : EGG, { no: 'd', edge: hex(0xE8AE34) });
        else if (f === 'roll') for (const [x, z] of [[-.078, -.078], [.078, -.078], [-.078, .078], [.078, .078]]) sized(g, .44, [T(x, .06, z)], () => roll1(g, i + (x > 0 ? 1 : 0)));
        else if (f === 'bean') for (let j = 0; j < 5; j++) g.at([T(-.11 + j * .055, .10 + (j & 1) * .03, 0), RY(1.35 + .1 * sin(j * 3))], () => g.tube(t => [mix(-.15, .15, t), .018 * sin(t * PI), 0], v => .030 * pow(sin(PI * clamp(.06 + v * .88, 0, 1)), .5) * (1 + .22 * cos(v * TAU * 3)), { col: j & 1 ? hex(0x7DB944) : hex(0x5C9A34), seg: 20, KV: 24 }));
        else if (f === 'root') { g.at([T(-.03, .10, -.02), RX(-1.0)], () => lotus(g, .125)); g.at([T(.05, .13, .05), RX(-1.1), RY(.3)], () => lotus(g, .115)); }
        else if (f === 'cake') for (const s of [-1, 0, 1]) g.at([T(0, .07, s * .095), RX(-.30)], () => g.cut([[...arc(0, 0, .135, 0, PI, 30)]], { z: .02, h: .04, side: hex(0xE86A92), c: (x, y) => hyp(x, y) > .112 ? hex(0xE86A92) : WHITE, back: WHITE, mat: MATTE }));
        else if (f === 'prawn') { bed(hex(0x4E8E3A)); sized(g, .30, [T(-.03, .10, .05), RY(.5)], () => prawn(g, 3)); sized(g, .30, [T(.0, .10, -.07), RY(.4)], () => prawn(g, 9)); }
        else if (f === 'ball') for (const [x, z] of [[-.075, -.07], [.08, -.06], [0, .08]]) g.ball(x, .115, z, .072, .068, .072, { col: (u, v, p) => sin(p[0] * 60) + sin(p[2] * 57) > 1.1 ? hex(0x6E3416) : hex(0xAD5C28) });
        else for (let j = 0; j < 3; j++) g.at([T(0, .10 + j * .018, -.09 + j * .09), RX(-.35)], () => lump(g, 0, 0, 0, .135, .034, .062, { col: (u, v, p) => sin(p[0] * 70 + j) > .55 ? hex(0x4A2010) : hex(0xB4622A) }));
      }));
    }));
    g.set(4, LACQ, () => g.at([T(0, .90, 0)], () => { const L = .66; lay(g, [], () => g.cut([rrect(L, L, .04, 5)], { z: .075, h: .075, puff: [.025, .08], side: (x, y, z) => z < .018 ? GOLD : INK, c: (x, y) => { for (const [u, v, r, o] of [[-.22, .20, .20, .3], [.26, -.02, .25, 1.1], [-.16, -.34, .16, 2.0], [.40, .42, .11, .6], [-.50, -.08, .09, 1.7]]) { const p = x - u, q = y - v, l = hyp(p, q), t = atan2(q, p) + o, m = r * (.64 + .36 * abs(cos(t * 2.5))); if (l < m) return l < r * .16 ? CRIM : l > m - .018 ? GOLD : abs(fract(t * 5 / TAU * 1 + .25) - .5) < .045 && l < r * .62 ? PGOLD : hex(0xD69B2C); } return min(L - abs(x), L - abs(y)) < .045 && min(L - abs(x), L - abs(y)) > .028 ? GOLD : INK; } })); }));
  }

  /* =====================================================================
     11 · Matcha and dango. aux 0 bowl and plate · 2 the tea · 5 the whisk · 10–11 the dango
     ===================================================================== */
  function matcha(g) {
    const X = -.36; g.set(0, LACQ, () => { g.at([T(X, 0, 0)], () => { g.lathe([[0, 0], [.27, 0], [.29, .07]], { col: hex(0x7A5A42), K: 60 });
      bowlOf(g, [[.29, .07], [.50, .10], [.655, .24], [.70, .42], [.715, .60]], { K: 90, col: (u, v, p) => { const t = atan2(p[2], p[0]), y = p[1], e = .235 + .05 * sin(t * 3 + 1) + .035 * sin(t * 7); return y > e ? (y < e + .016 ? hex(0x9AC2C0) : y > .565 ? hex(0x6B8F92) : hex(0x23424C)) : hex(0xA98A68); } });
      g.at([T(0, .60, 0), RX(PI / 2)], () => g.ring(0, 0, 0, .700, .020, { col: hex(0x7FA6A6), seg: 90, KV: 90 })); g.lathe([[.690, .60], [.605, .36]], { col: (u, v, p) => p[1] < .50 + .02 * sin(u * 40) ? hex(0x2D525C) : hex(0x5E8A90), K: 90 }); }); });
    lay(g, [T(X, 0, 0)], () => g.set(2, MATTE, () => g.cut([circ(0, 0, .625, 160)], { z: .38, c: (x, y) => { const r = hyp(x, y), t = atan2(y, x), w = sin(r * 30 - t * 2); if (r > .585) return hex(0x5E8A22); for (let i = 0; i < 40; i++) { const a = i * 2.39996, q = .55 * sqrt((i + .5) / 40), s = .012 + .022 * h2(i, 8), l = hyp(x - q * cos(a), y - q * sin(a)); if (l < s) return l > s - .010 ? hex(0xD9EC9A) : hex(0xB4D664); } return w > .55 ? hex(0xA3CC55) : MATCHA; } })));
    // the whisk: one piece of bamboo, split into a hundred tines
    g.set(5, MATTE, () => g.at([T(X, .39, 0)], () => { g.turn([[.062, .36], [.058, .52], [.062, .78]], { k: 10, K: 30, col: (u, v, p) => abs(p[1] - .60) < .010 ? hex(0xA57C3C) : fract(u * 9) < .10 ? hex(0xD9B674) : hex(0xEBD09A) }); g.lathe([[.062, .78], [0, .785]], { col: hex(0xF3E2BC), K: 24 }); g.lathe([[.068, .325], [.068, .375]], { col: INK, K: 30, mat: LACQ });
      for (let i = 0; i < 44; i++) { const a = i / 44 * TAU, c = cos(a), s = sin(a); g.line([.066 * c, .34, .066 * s], [.105 * c, .22, .105 * s], hex(0xEBD09A), { n: [c, .1, s] }); g.line([.105 * c, .22, .105 * s], [.135 * c, .11, .135 * s], hex(0xEBD09A), { n: [c, .1, s] }); g.line([.135 * c, .11, .135 * s], [.128 * c, .005, .128 * s], hex(0xD9B674), { n: [c, 0, s] }); } for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, c = cos(a), s = sin(a); g.line([.045 * c, .34, .045 * s], [.050 * c, .0, .050 * s], hex(0xC9A45E), { n: [c, .1, s] }); } }));
    g.set(0, LACQ, () => { g.at([T(.74, 0, .20)], () => { g.turn([[.26, 0], [.30, .03], [.44, .060], [.47, .085]], { k: 12, K: 80, col: (u, v, p) => p[1] > .072 ? GOLD : INK }); lay(g, [], () => g.cut([circ(0, 0, .455, 120)], { z: .070, c: (x, y) => { const r = hyp(x, y); return r > .40 && r < .415 ? GOLD : r > .44 ? GOLD : INK2; } })); }); });
    [[-.11, .1], [.13, .1]].forEach(([dx, dz], i) => g.set(10 + i, LACQ, () => g.at([T(.74 + dx, .175, .16 + dz), RY(1.05 + i * .06)], () => { g.cone([-.38, 0, 0], [.52, 0, 0], .013, .015, { col: hex(0xE2BE7E), mat: MATTE }); [hex(0xF4A9BC), hex(0xFDFAF2), hex(0x9CC46A)].forEach((c, k) => g.ball(-.26 + k * .205, 0, 0, .106, .100, .106, { col: c })); })));
  }

  /* =====================================================================
     12 · Chochin, from a photograph: a tall lantern of white paper on fine hoops, lit from inside, lettered with a brush.
     aux 0 its post · 1 the lantern
     ===================================================================== */
  // strokes in a 10 × 10 square, y down: points, then how hard the brush is pressed at the start, the middle and the end
  const KAI = [ // 改, "to renew", the kai of kaizen
    [[[.3, 1.5], [2.2, 1.35], [4.3, .95], [4.55, 1.7], [4.1, 4.3]], .80, .40, .62], [[[.9, 4.55], [2.6, 4.35], [4.4, 4.05]], .50, .30, .44], [[[1.15, 4.3], [.75, 6.6], [1.0, 8.7], [2.3, 8.75], [4.9, 6.7]], .78, .64, .10],
    [[[6.9, -.1], [6.2, 1.9], [4.75, 4.2]], 1.05, .66, .10], [[[5.9, 2.5], [7.8, 2.3], [10.0, 1.75]], .46, .38, .74], [[[8.75, 2.3], [7.8, 5.2], [6.0, 7.9], [3.6, 10.0]], .62, .70, .08], [[[5.6, 3.9], [6.7, 6.3], [8.3, 8.4], [10.7, 9.6]], .26, .62, 1.10]];
  const SMALL = [ // 居酒屋, "a place to sit and drink"
    [[[2, 1], [8.6, 1], [8.6, 3.2]], [[2, 3.2], [8.6, 3.2]], [[2, 1], [2, 4.5], [1.6, 7], [.6, 9.6]], [[2.9, 5], [9.5, 5]], [[6.1, 3.8], [6.1, 6.8]], [[3.9, 6.8], [3.9, 9.7]], [[3.9, 6.8], [8.5, 6.8], [8.5, 9.7]], [[3.9, 9.3], [8.5, 9.3]]],
    [[[.9, .9], [2, 2]], [[.4, 3.7], [1.5, 4.6]], [[.5, 9.4], [2.2, 6.2]], [[2.9, 1.2], [9.8, 1.2]], [[3.5, 3.4], [3.5, 9.7]], [[3.5, 3.4], [9.3, 3.4], [9.3, 9.7]], [[5.4, 1.2], [5.4, 3.4], [5.1, 5.0], [4.4, 6]], [[7.4, 1.2], [7.4, 5.2], [8.6, 5.7]], [[3.5, 7.2], [9.3, 7.2]], [[3.5, 9.2], [9.3, 9.2]]],
    [[[2, .9], [8.7, .9], [8.7, 2.9]], [[2, 2.9], [8.7, 2.9]], [[2, .9], [2, 4.5], [1.6, 7], [.6, 9.7]], [[3.2, 4.5], [9.1, 4.5]], [[5.6, 4.5], [4.3, 6.1], [8.1, 5.9]], [[7.2, 5.1], [8.7, 6.6]], [[3.6, 7.8], [8.8, 7.8]], [[6.1, 6.3], [6.1, 9.6]], [[2.5, 9.6], [9.7, 9.6]]]];
  const ZEN = [[[3.3, .4], [4.2, 1.6]], [[6.8, .3], [5.9, 1.6]], [[1.2, 2], [8.9, 2]], [[2, 3.4], [8, 3.4]], [[.6, 5], [9.5, 5]], [[5, 2], [5, 5]], [[2.4, 6.6], [2.4, 9.6]], [[2.4, 6.6], [7.6, 6.6], [7.6, 9.6]], [[2.4, 9.3], [7.6, 9.3]]]; // 善, "good", for the seal
  const ROMAN = { K: [[[0, 0], [0, 10]], [[6, 0], [0, 6]], [[2.2, 4.2], [6.4, 10]]], A: [[[3.4, 0], [0, 10]], [[3.4, 0], [6.8, 10]], [[1.2, 6.8], [5.6, 6.8]]], I: [[[0, 0], [0, 10]]], Z: [[[0, 0], [6, 0], [0, 10], [6.2, 10]], [[3, -1.6], [4.2, -3]]], E: [[[5, 0], [0, 0], [0, 10], [5.2, 10]], [[0, 4.8], [4.2, 4.8]]], N: [[[0, 10], [0, 0], [6.2, 10], [6.2, 0]]] };
  const brush = (P, a, b, c, k, seed) => { // one stroke: pressed down, drawn, lifted; the edge is never quite even
    const w = t => max(.012, (t < .5 ? mix(a, b, ss(0, .42, t)) : mix(b, c, ss(.50, .90, t))) * (.45 + .55 * ss(0, .06, t)) * (.35 + .65 * ss(0, .07, 1 - t)) * 1.9 * (1 + .055 * sin(t * 31 + seed) + .035 * sin(t * 71 + seed * 2))) * k; return ribbon(P, w, 90); };
  const sq = (P, x, y, k) => P.map(p => [x + (p[0] - 5) * k, y - (p[1] - 5) * k]);
  // R: its radius, H: half its height. how: 2 every word of it · 1 only the great letter
  function lantern(g, R, H, how, hoops) {
    const r = y => R * (.42 + .58 * pow(max(0, 1 - pow(abs(y / H), 3.7)), .46)), n = hoops || 40, seams = 8, C0 = hex(0xFFFAF0), C1 = hex(0xF8E9CC), C2 = hex(0xD9BA8C);
    g.surf((u, v) => { const y = H * sin((v - .5) * PI * .985) / sin(PI * .4925), q = r(y) * (1 - .011 * pow(abs(sin(y / H * PI * n / 2)), 8)), t = u * TAU; return [q * cos(t), y, q * sin(t)]; }, { wrap: true, flip: true, KV: 180, K: 90, n: (u, v) => { const y = H * sin((v - .5) * PI * .985) / sin(PI * .4925), e = H * .004, s = (r(min(H, y + e)) - r(max(-H, y - e))) / (min(H, y + e) - max(-H, y - e)), t = u * TAU; return norm([cos(t), clamp(-s, -4, 4), sin(t)]); }, col: (u, v, p) => {
      const y = p[1] / H, hoop = abs(fract(y * n / 2 + .5) - .5) > .405, sm = abs(fract(u * seams + .25) - .5) > .462, fib = h2(floor(u * 260), floor(y * 26)), warm = pow(max(0, 1 - pow(abs(y + .06) / 1.06, 2.2)), .8); let c = mixc(mixc(C2, C1, ss(0, .45, warm)), C0, ss(.35, .95, warm)); c = dark(c, .965 + .05 * fib); if (sm) c = mixc(c, C2, .22); if (hoop) c = mixc(c, hex(0x9A7448), .46); return tag(c, 4); } });
    const cap = (y0, y1, a) => { const s = y1 > y0 ? 1 : -1, b = R * .435; g.lathe([[b, min(y0, y1)], [b, max(y0, y1)]], { col: (u, v, p) => abs(p[1] - y1) < .022 * R ? hex(0x3A3C44) : INK, K: 60, mat: LACQ }); g.lathe(s > 0 ? [[b, y1], [R * .30, y1]] : [[R * .30, y1], [b, y1]], { col: hex(0x15161B), K: 50, mat: LACQ }); }; cap(H * .985, H * 1.17); cap(-H * .985, -H * 1.15);
    const k = R * .0122; g.W = p => { const y = p[1], q = r(y) * 1.004 + p[2] + .004 * R, t = PI / 2 - p[0] / R; return [q * cos(t), y, q * sin(t)]; }; const ink = tag(hex(0x0E0D0E), MATTE);
    const Kk = R * (how === 2 ? .128 : .118), kx = how === 2 ? -R * .17 : 0, ky = H * .07; KAI.forEach(([P, a, b, c], i) => { const L = [brush(sq(P, kx, ky, Kk), a * 1.0, b * 1.0, c * 1.0, Kk, i * 3.1)]; if (how === 2 && (i === 5 || i === 6 || i === 2)) { const m = P.length - 1, q = sq([P[m - 1], P[m]], kx, ky, Kk), d = [mix(q[0][0], q[1][0], .30), mix(q[0][1], q[1][1], .30)], e = [mix(q[0][0], q[1][0], .78), mix(q[0][1], q[1][1], .78)]; if (i === 6) L.push(ribbon([d, e], t => R * .0085 * sin(PI * clamp(.08 + t * .84, 0, 1)), 14)); } g.cut(L, { z: .002 * i, c: ink }); });
    if (how === 2) {
      const small = (S, x, y, s, w, c) => S.forEach((P, i) => g.cut([ribbon(sq(P, x, y, s), t => w * s * (1.12 - .45 * t), 26)], { z: .003 + .0006 * i, c: c || ink }));
      SMALL.forEach((S, i) => small(S, R * .82, H * (.585 - i * .235), R * .0245, .62));
      { let x = -R * .86; for (const c of 'KAIZEN') { const w = { K: 6.4, A: 6.8, I: 0, Z: 6.2, E: 5.2, N: 6.2 }[c], s = R * .0195; ROMAN[c].forEach((P, i) => g.cut([ribbon(P.map(p => [x + p[0] * s, -H * .57 - p[1] * s]), () => s * 1.0, 16)], { z: .003 + .0006 * i, c: ink })); x += (w + 3.3) * s; } }
      { const X = R * .74, Yy = -H * .60, s = R * .015, b = R * .090; g.cut([rrect(b, b, b * .16).map(p => [p[0] + X, p[1] + Yy])], { z: .003, c: tag(hex(0xC22A1C), MATTE) }); small(ZEN, X, Yy, s, .50, tag(hex(0xFFF1DC), GLOW)); }
    }
    g.W = null;
  }
  function chochin(g) {
    g.set(1, MATTE, () => g.at([T(-.12, -.18, 0)], () => { lantern(g, .62, .90, 2, 42); for (const s of [-1, 1]) g.tube(t => [s * .24 * cos(t * PI / 2), 1.05 + .20 * sin(t * PI / 2), 0], .010, { col: INK, seg: 16, KV: 16 }); g.tube(t => [0, mix(1.24, 1.30, t), 0], .010, { col: INK, seg: 4, KV: 4 }); }));
    g.set(0, MATTE, () => { const wd = (s, t) => fract(t * 3 + .3 * sin(s * 6)) < .16 ? hex(0x2E1C11) : hex(0x4A2D1B); g.box(.86, -.02, 0, .058, 1.28, .058, (a, b) => wd(b * 5, a), {}); g.box(.24, 1.20, 0, .82, .050, .050, (a, b) => wd(a * 4, b), {}); g.bar([.84, .80], [.48, 1.16], .034, .034, hex(0x3E2617), {}); g.box(.86, -1.26, 0, .20, .045, .20, hex(0x6E6B68), {}); g.at([T(-.12, 1.13, .055)], () => g.ring(0, 0, 0, .030, .009, { col: mGOLD, seg: 24, KV: 24 })); });
  }

  /* =====================================================================
     15 · The name, cut from a high-resolution raster row by row. aux = place along the word, 255 the accent
     ===================================================================== */
  function wordmark(g, m) {
    const w = m.word, k = 2 / w.w, Dp = .052, q = mosaic(w.d.slice(), w.w, w.h, g.d / k), acc = (x, y) => x > w.box[0] && x < w.box[2] && y < w.box[3], rows = max(1, round(2 * Dp / g.d));
    for (let i = 0; i < q.n; i++) { const x = q.xy[i * 2], y = q.xy[i * 2 + 1], r = acc(x, y), c = tag(r ? [.86, .09, .10] : [1, 1, 1], LACQ), ax = r ? 255 : clamp(x / w.w * 250, 0, 250), X = (x - w.w / 2) * k, Y = (w.h / 2 - y) * k; g.put([X, Y, Dp], [0, 0, 1], c, ax); if (i < q.e) { const nx = q.nr[i * 2], ny = -q.nr[i * 2 + 1]; for (let z = 1; z <= rows; z++) g.put([X + nx * g.d * .4, Y + ny * g.d * .4, Dp - 2 * Dp * z / rows], [nx, ny, 0], c, ax); } }
  }

  /* 16 · Rice and one red plum, grain beside grain in golden-angle order. aux = radius */
  function hinomaru(g) { const n = round(PI / (g.d * g.d * .87)), ga = PI * (3 - sqrt(5)); for (let i = 0; i < n; i++) { const r = sqrt((i + .5) / n), t = i * ga; g.put([r * cos(t), r * sin(t), 0], [0, 0, 1], r > .955 ? INK : r > .925 ? GOLD : r < .335 ? [.82, .08, .10] : RICE, r * 250, MATTE); } }

  /* =====================================================================
     Beside the road, and across it. aux 1 = the part that turns · 2 = cloth
     ===================================================================== */
  function lamp(g) { // a red lantern on a black stand
    g.box(0, .04, 0, .24, .04, .24, INK, {}); g.box(0, .42, 0, .032, .36, .032, INK, { no: 'ud' }); g.box(0, .80, 0, .20, .025, .20, INK, {}); g.at([T(0, 1.42, 0)], () => lantern(g, .34, .50, 1, 26));
  }
  // dishes on the belt. The plate is 1 wide
  const dish = (g, c, c2) => { g.mat = LACQ; g.turn([[.52, 0], [.60, .05], [.90, .13], [1.0, .19]], { k: 10, K: 80, col: (u, v, p) => p[1] > .165 ? c2 : c }); lay(g, [], () => g.cut([circ(0, 0, .975, 140)], { z: .165, c: (x, y) => { const r = hyp(x, y); return r > .90 ? c2 : r > .80 && r < .835 ? c2 : c; } })); };
  function plate1(g) { dish(g, CRIM, GOLD); for (const s of [-1, 1]) sized(g, 1.55, [T(s * .27, .168, 0), RY(1.35)], () => nigiri1(g, 0)); }
  function plate2(g) { dish(g, IND, WHITE); [[-.32, -.24], [.32, -.24], [0, .30]].forEach(([x, z], i) => sized(g, 1.55, [T(x, .168, z)], () => roll1(g, i))); }
  function plate3(g) { dish(g, INK, GOLD); for (const [s, k] of [[-1, 2], [1, 1]]) sized(g, 1.55, [T(s * .27, .168, 0), RY(1.35)], () => nigiri1(g, k)); }
  function plate4(g) { dish(g, WHITE, IND); for (const s of [-1, 1]) g.at([T(s * .32, .168, 0)], () => { const o = [...Array(60)].map((_, i) => [.25 * cos(i / 60 * TAU), .36 * sin(i / 60 * TAU)]); lay(g, [], () => g.cut([o], { z: .36, h: .36, c: rice, side: NORI })); for (let i = 0; i < 20; i++) { const a = i * 2.39996, q = sqrt((i + .5) / 20); roe(g, .20 * q * cos(a), .42 - .06 * q * q, .30 * q * sin(a), .068); } }); }
  function barrel(g) { // three casks of sake in their straw, tied with rope
    const cask = () => { g.mat = MATTE; g.turn([[.40, .02], [.475, .14], [.50, .45], [.475, .76], [.42, .88]], { k: 24, K: 70, col: (u, v, p) => { const y = p[1], t = fract(u * 90); return y < .16 || y > .74 ? (t < .3 ? hex(0xC9A25A) : hex(0xE6C684)) : WHITE; } }); g.lathe([[.42, .88], [0, .885]], { col: (u, v, p) => fract(p[0] * 5) < .10 ? HINO2 : HINO, K: 50 });
      for (const y of [.15, .75, .45]) if (y !== .45) g.at([T(0, y, 0), RX(PI / 2)], () => g.ring(0, 0, 0, .478, .020, { col: (u, v) => fract(v * 46 + u) < .24 ? hex(0x9A7434) : hex(0xE2BE7E), seg: 60, KV: 60 }));
      g.W = p => { const r = .497 - abs(p[1] - .45) * .06 + p[2], t = PI / 2 - p[0] / .5; return [r * cos(t), p[1], r * sin(t)]; }; g.cut([circ(0, .45, .215, 70), ...mark(0).map(l => moved(l, 0, .455, 0, 1.0))], { z: .010, c: CRIM }); g.W = null; };
    for (const [x, y, z] of [[-.51, 0, 0], [.51, 0, 0], [0, .89, 0]]) g.at([T(x, y, z)], cask);
  }
  function cat(g) { // the one that calls guests in
    const W = WHITE; g.mat = LACQ; g.box(0, .06, 0, .56, .06, .46, CRIM, { edge: GOLD, no: 'd' });
    g.turn([[.30, .12], [.47, .20], [.50, .42], [.40, .72], [.27, .92]], { k: 20, K: 60, col: W }); g.ball(0, 1.16, .02, .44, .37, .39, { col: W });
    for (const s of [-1, 1]) { g.cone([s * .25, 1.40, 0], [s * .33, 1.66, .02], .135, .012, { col: W }); g.at([T(s * .270, 1.44, .105), RX(-.12), RZ(-s * .28)], () => g.cut([[[-.055, 0], [.055, 0], [.008, .15]]], { z: .012, c: hex(0xE8564A) })); g.ball(s * .27, .20, .36, .13, .085, .15, { col: W }); }
    const F = (p) => { const x = p[0], y = p[1], k = sqrt(max(.02, 1 - x * x / .1936 - y * y / .1369)); return [x, 1.16 + y, .02 + .39 * k + p[2]]; }; g.W = F;
    for (const s of [-1, 1]) { g.pen(arc(s * .165, .02, .070, .35, PI - .35, 16), .026, INK, { raw: 1, z: .012 }); for (const q of [-.06, .0]) g.pen([[s * .25, -.09 + q], [s * .36, -.075 + q * 1.5]], .013, INK, { raw: 1, z: .012 }); g.pen(arc(s * .036, -.118, .036, PI, TAU, 12), .015, INK, { raw: 1, z: .012 }); g.cut([circ(s * .245, -.075, .042, 24)], { z: .008, c: hex(0xF7A59C) }); } g.cut([[[-.030, -.070], [.030, -.070], [0, -.105]]], { z: .014, c: CRIM }); g.W = null;
    g.at([T(0, .885, .03), RX(PI / 2 + .12)], () => g.ring(0, 0, 0, .300, .042, { col: CRIM, seg: 50, KV: 50 })); g.ball(0, .80, .345, .070, .070, .070, { col: mGOLD });
    g.tube(t => spline([[-.38, .62, .08], [-.56, .86, .14], [-.55, 1.20, .16], [-.52, 1.36, .20]], t), v => .115 - .012 * v, { col: W, seg: 24, KV: 24 }); g.ball(-.52, 1.42, .21, .118, .125, .112, { col: W });
    g.tube(t => spline([[.36, .60, .16], [.42, .46, .30], [.24, .40, .44]], t), .100, { col: W, seg: 20, KV: 20 }); g.at([T(.04, .42, .50), RY(-.05), RX(-.10)], () => { const o = [...Array(60)].map((_, i) => [.165 * cos(i / 60 * TAU), .235 * sin(i / 60 * TAU)]); g.cut([o], { z: .02, h: .04, c: (x, y) => abs(hyp(x / .165, y / .235) - .86) < .05 ? hex(0xA66A12) : (abs(x) < .016 && abs(y) < .13) || (abs(abs(y) - .06) < .016 && abs(x) < .07) ? hex(0xA66A12) : mGOLD, side: hex(0xC98A1E) }); });
  }
  function wagasa(g) { // an oiled-paper umbrella, turning. Handle at 0,0
    const n = 28; g.set(1, LACQ, () => { g.surf((u, v) => { const t = u * TAU, f = abs(fract(u * n) - .5) * 2, r = mix(.05, 1, v); return [r * cos(t), .92 - .40 * pow(max(0, v), 1.12) - .020 * (1 - f) * v, r * sin(t)]; }, { wrap: true, K: 160, KV: 14, two: 1, th: .012, back: hex(0xE58A74), col: (u, v) => { const f = fract(u * n); if (f < .07 || f > .93) return INK; return v > .56 && v < .74 ? WHITE : v > .965 ? INK : v < .13 ? INK : CRIM; } }); g.ball(0, .95, 0, .05, .06, .05, { col: INK }); for (let i = 0; i < n; i += 2) { const t = i / n * TAU; g.line([.03 * cos(t), .56, .03 * sin(t)], [.50 * cos(t), .715, .50 * sin(t)], hex(0xC9A05A), { n: [0, -1, 0] }); } });
    g.set(0, LACQ, () => { g.cone([0, -.62, 0], [0, .92, 0], .024, .020, { col: INK }); g.cone([0, -.66, 0], [0, -.30, 0], .034, .034, { col: (u, v) => fract(v * 14 + u) < .3 ? GOLD : CRIM }); });
  }
  function gate(g) { // the shop front you pass under: two posts, a tiled roof, a short curtain
    g.mat = MATTE; const H = 1.38, wood = (s, t) => fract(t * 3 + .3 * sin(s * 6)) < .16 ? hex(0x38220F) : hex(0x5E3A22);
    for (const s of [-1, 1]) { g.box(s * 1.04, H / 2, 0, .058, H / 2, .058, (a, b) => wood(b * 5, a), { no: 'u' }); g.box(s * 1.04, .05, 0, .085, .05, .085, hex(0x7E7B78), { no: 'd' }); }
    g.box(0, H - .02, 0, 1.22, .045, .060, (a, b) => wood(a * 6, b), {}); g.box(0, H - .20, 0, .98, .020, .030, hex(0x4A2E1A), { no: 'lr' });
    for (const s of [-1, 1]) g.surf((u, v) => [u * 1.36, H + .27 - .20 * v - .03 * v * v + .05 * pow(abs(u), 3) * v, s * .34 * v], { u: [-1, 1], K: 40, KV: 8, flip: s > 0, mat: LACQ, n: (u, v) => norm([0, .8, s * .55]), col: (u, v, p) => v > .93 ? hex(0x7C828C) : abs(fract(p[0] / .085) - .5) < .13 ? hex(0x6A707A) : hex(0x2D3138) });
    for (const s of [-1, 1]) g.surf((u, v) => [u * 1.34, H + .245 - .20 * v - .03 * v * v + .05 * pow(abs(u), 3) * v, s * .33 * v], { u: [-1, 1], K: 40, KV: 6, n: () => norm([0, -.8, s * .4]), col: (u, v, p) => abs(fract(p[0] / .12) - .5) < .16 ? hex(0x38220F) : hex(0x7A5232) }); g.box(0, H + .285, 0, 1.38, .035, .045, hex(0x2D3138), { edge: hex(0x7C828C) });
    g.set(2, MATTE, () => { for (let k = 0; k < 5; k++) { const x = -.744 + k * .372; g.cut([rect(x - .176, H - .50, x + .176, H - .215)], { z: .045, h: .010, c: (u, v) => v < H - .455 && v > H - .472 ? WHITE : IND, side: DIND, back: DIND }); if (k === 1 || k === 2 || k === 3) g.cut([circ(x, H - .345, .092, 50), ...mark(k === 2 ? 0 : k === 1 ? 1 : 2).map(l => moved(l, x, H - .345, 0, .46))], { z: .045 + g.d * .6, c: WHITE }); } });
    for (const s of [-1, 1]) sized(g, .30, [T(s * 1.20, H - .33, .02)], () => { lantern(g, .56, .80, 1, 26); });
  }

  const recipes = { ramen, noren, nabe, nigiri, maki, tempura, yakitori, sake, knife, jubako, matcha, chochin, wordmark, sun: hinomaru }, props = { lamp, gate, plate1, plate2, plate3, plate4, barrel, cat, wagasa };
  const KNOWN = { ramen: 44.5, noren: 12.4, nabe: 26, nigiri: 7.8, maki: 7.8, tempura: 15, yakitori: 17.4, sake: 7.1, knife: 9.8, jubako: 33.4, matcha: 13.3, chochin: 13.4, sun: 3.8, lamp: 4.6, gate: 12.4, plate1: 10.6, plate2: 9.9, plate3: 11, plate4: 11.9, barrel: 16.4, cat: 10.3, wagasa: 9.2, wordmark: 4 };
  // figures and roadside pieces are only ever seen from the front and from above, so nobody lays beads underneath or behind
  const SEEN = [[0, 0, 1], [0, .65, .76], [0, 1, 0], [.42, .1, .9], [-.42, .1, .9]], WHOLE = { wordmark: 1, sun: 1, wagasa: 1 }, ROUND = { plate1: 1, plate2: 1, plate3: 1, plate4: 1 }; // round things turn, but nobody sees them from below

  /* lay a form with the spacing d. Each form has exactly as many beads as it needs: the spacing is what they all share */
  function build(name, d, masks) {
    if (name === 'wall') return wall(masks.wall, d); const make = recipes[name] || props[name]; let cap = KNOWN[name] ? Math.ceil(KNOWN[name] / (d * d)) + 4000 : 400000, g;
    for (let k = 0; k < 3; k++) { reseed(5); g = Kit(cap, d); make(g, masks || {}); if (g.total <= cap) break; cap = g.total + 64; }
    const id = []; for (let i = 0; i < g.n; i++) if (WHOLE[name] || ROUND[name] && (g.Q[i * 3 + 1] > -.10 || g.P[i * 3 + 1] > .115) || !ROUND[name] && SEEN.some(s => g.Q[i * 3] * s[0] + g.Q[i * 3 + 1] * s[1] + g.Q[i * 3 + 2] * s[2] > -.12)) id.push(i);
    const r = pack(id, d, (j, k, pos, nrm, col) => { const a = j * 3; for (let q = 0; q < 3; q++) { pos[k + q] = g.P[a + q]; nrm[k + q] = clamp(round(g.Q[a + q] * 127 + 128), 0, 255); col[k + q] = clamp(g.C[a + q], 0, 1) * 255; } nrm[k + 3] = g.X[j * 2]; col[k + 3] = g.X[j * 2 + 1]; }); r.raw = g.total; return r;
  }
  function pack(id, d, set) { const n = id.length, pos = new Float32Array(n * 4), nrm = new Uint8Array(n * 4), col = new Uint8Array(n * 4); reseed(3); for (let i = n - 1; i > 0; i--) { const j = R() * (i + 1) | 0, t = id[i]; id[i] = id[j]; id[j] = t; } // any first part is a fair sample, for shadows and reflections
    for (let i = 0; i < n; i++) { set(id[i], i * 4, pos, nrm, col); pos[i * 4 + 3] = 1; } return { pos, nrm, col, d, m: n }; }
  /* the wall of words. m: a raster of the text, Q pixels to one unit, and which part of it is the red line */
  function wall(m, d) { const q = mosaic(m.d, m.w, m.h, d * m.Q); return pack(Array.from({ length: q.n }, (_, i) => i), d, (j, k, pos, nrm, col) => { const x = q.xy[j * 2], y = q.xy[j * 2 + 1], hi = m.hi[(y | 0) * m.w + (x | 0)]; pos[k] = (x - m.w / 2) / m.Q; pos[k + 1] = (m.h / 2 - y) / m.Q; nrm[k] = nrm[k + 1] = nrm[k + 2] = 128; nrm[k + 3] = hi ? 255 : m.rank[(y | 0) * m.w + (x | 0)]; const c = hi ? [232, 57, 29] : [60, 60, 60]; for (let i = 0; i < 3; i++) col[k + i] = c[i]; }); }
  return { build, mosaic, names: Object.keys(recipes), props: Object.keys(props) };
}
