/* KaiŹen — sculptures.
   Every form is modelled here as a precise solid, then covered with one kind of bead laid in an even
   lattice: rows start and end exactly on the edges, so outlines stay sharp. Nothing is scattered.
   The whole function is stringified into a Worker, so it must not reference anything outside itself.

   Encoding (three texels per bead, see engine.js):
     pos  x y z on             float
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

  /* ---------- the bead layer ---------- */
  function Kit(cap, d) {
    const P = new Float32Array(cap * 3), Q = new Float32Array(cap * 3), C = new Float32Array(cap * 3), X = new Uint8Array(cap * 2); let n = 0, over = 0, M = ID;
    const val = (c, a, b, p, q) => typeof c === 'function' ? c(a, b, p, q) : c;
    const g = {
      d, aux: 0, mat: MATTE, P, Q, C, X, get n() { return n; }, get total() { return n + over; },
      put(p, q, c, aux, mat) {
        if (!c) return; if (n >= cap) { over++; return; } const i = n * 3;
        P[i] = M[0] * p[0] + M[1] * p[1] + M[2] * p[2] + M[3]; P[i + 1] = M[4] * p[0] + M[5] * p[1] + M[6] * p[2] + M[7]; P[i + 2] = M[8] * p[0] + M[9] * p[1] + M[10] * p[2] + M[11];
        Q[i] = M[0] * q[0] + M[1] * q[1] + M[2] * q[2]; Q[i + 1] = M[4] * q[0] + M[5] * q[1] + M[6] * q[2]; Q[i + 2] = M[8] * q[0] + M[9] * q[1] + M[10] * q[2];
        C[i] = c[0]; C[i + 1] = c[1]; C[i + 2] = c[2]; X[n * 2] = clamp(round(aux === undefined ? g.aux : aux), 0, 255); X[n * 2 + 1] = c.m !== undefined ? c.m : mat === undefined ? g.mat : mat; n++;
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

  /* =====================================================================
     1 · Kabuto. aux = part number, the engine pulls the parts away from each other
     ===================================================================== */
  function kabuto(g) {
    // bowl: 32 plates, each ridge gilded
    g.set(1, LACQ, () => g.surf((u, v) => { const t = u * TAU, e = v * PI / 2, k = 1 + .022 * pow(abs(cos(t * 16)), 10) * cos(e); return [.56 * cos(e) * sin(t) * k, .17 + .53 * pow(sin(e), .92), .64 * cos(e) * cos(t) * k]; }, { wrap: true, K: 128, v: [0, .985], col: (u, v) => { const f = abs(fract(u * 32) - .5); return f > .43 - .25 * v * v || v < .05 ? mGOLD : f < .035 && fract(v * 11) < .34 && v < .8 ? mPG : lIRON; } }));
    g.at([T(0, .69, 0)], () => g.set(2, METAL, () => { g.lathe([[0, 0], [.13, 0], [.13, .018], [.085, .03], [.085, .055], [.055, .065], [.05, .10], [.02, .10]], { col: GOLD, aux: 2 }); g.lathe([[.045, .1, SHU, LACQ], [.03, .13, SHU, LACQ], [0, .135]], { aux: 2 }); }));
    // visor
    g.set(3, LACQ, () => g.surf((u, v) => { const t = u, w = cos(t * .92); return [(.575 + .16 * v * w) * sin(t), .175 - .10 * v - .05 * v * v + .02 * w, (.655 + .25 * v * w) * cos(t)]; }, { u: [-1.12, 1.12], two: true, th: .014, flip: true, col: (u, v) => v > .90 || v < .06 ? mGOLD : lSUMI, back: (u, v) => v > .90 ? mGOLD : lSHU }));
    // neck guard: five laced lames
    for (let k = 0; k < 5; k++) { const y0 = .155 - .112 * k, r0 = .585 + .068 * k, r1 = r0 + .115;
      g.set(4 + k, MATTE, () => g.surf((u, v) => { const r = mix(r0, r1, v), t = u; return [r * sin(t), y0 - .125 * v, (r + .05) * cos(t)]; }, { u: [1.02 + .03 * k, TAU - 1.02 - .03 * k], K: 60, KV: 3, flip: true, two: true, th: .012, col: (u, v) => { if (v > .93) return mGOLD; if (v > .74) return lSUMI; const f = fract(u * 11.2); if (f < .10) return lSUMI; if (v < .13) return lSUMI; const zig = abs(fract(v * 2.6 + f) - .5) < .12; return k === 4 ? (zig ? PAPER : lift(PAPER, .2)) : zig ? DSHU : SHU; }, back: () => lSUMI })); }
    // turned-back wings
    for (const s of [-1, 1]) g.set(s < 0 ? 9 : 10, LACQ, () => g.surf((u, v) => { const a = u * 1.75; return [s * (.545 + .235 * sin(a)), .165 - .235 * v * (1 - .16 * u), .40 + .20 * (1 - cos(a)) * -1 + .12 * sin(a) - .02 * u]; }, { two: true, th: .012, flip: s > 0, col: (u, v) => { if (u < .07 || u > .93 || v < .08 || v > .92) return mGOLD; const d = hyp((u - .56) * 1.45, v - .5); return d < .22 && d > .165 || d < .09 ? mGOLD : lSHU; }, back: () => lSUMI }));
    // horns
    for (const s of [1, -1]) g.at(s < 0 ? [MX] : [], () => {
      const C = [[.055, .34], [.20, .32], [.40, .42], [.545, .66], [.575, .94], [.50, 1.20]], L = [], Rr = [], n = 40;
      for (let i = 0; i <= n; i++) { const t = i / n, p = spline(C, t), q = spline(C, min(1, t + .01)), o = spline(C, max(0, t - .01)), dx = q[0] - o[0], dy = q[1] - o[1], l = hyp(dx, dy) || 1, w = .034 + .062 * ss(0, .75, t); L.push([p[0] - dy / l * w, p[1] + dx / l * w]); Rr.push([p[0] + dy / l * w, p[1] - dx / l * w]); }
      const a = L[n], b = Rr[n], tip = [[a[0] - .035, a[1] + .16], [(a[0] + b[0]) / 2 - .004, a[1] + .045], [b[0] + .02, b[1] + .21]];
      g.plate([[...Rr, tip[2], tip[1], tip[0], ...L.reverse()]], -.014, .014, { col: GOLD, mat: METAL, aux: s > 0 ? 11 : 12, edge: PGOLD, warp: p => [p[0], p[1], p[2] + .70 - .20 * pow(p[1] - .3, 2) - .10 * p[0]] }); });
    // crest
    g.at([T(0, .43, .735), RX(-.16)], () => g.set(13, METAL, () => { g.plate([arc(0, 0, .155, 0, TAU, 60).slice(0, -1)], -.016, .016, { col: (x, y) => { const r = hyp(x, y); return r > .118 ? GOLD : lSHU; }, edge: PGOLD }); g.plate([[[-.11, -.13], [.11, -.13], [.06, -.23], [-.06, -.23]]], -.02, .03, { col: GOLD, edge: PGOLD }); }));
    // the mask hangs a hand's breadth lower, so something can look out between it and the visor
    g.at([T(0, -.115, .02)], () => {
    const face = (u, y) => { const w = 1 - .30 * pow(clamp((-y - .16) / .42, 0, 1), 1.7), x0 = sin(u) * .40 * w; let z = .16 + cos(u) * .415 * (1 - .10 * pow(clamp((-y - .2) / .36, 0, 1), 2)); z += .155 * g2(x0, y + .115 - .0, .052, .075) + .06 * g2(x0, y + .02, .035, .08); z += .05 * (g2(x0 - .21, y + .15, .08, .07) + g2(x0 + .21, y + .15, .08, .07)); z -= .10 * ss(.012, -.016, mouth(x0, y)); z += .045 * g2(x0, y + .455, .10, .045); return [x0, y, z]; };
    const mouth = (x, y) => { const h = .040 + .012 * cos(x * 9); return hyp(x / 1, (y + .30 - x * x * -.35) / h * .165) - .165; };
    g.set(14, LACQ, () => g.surf((u, v) => face(u, v), { u: [-1.38, 1.38], v: [-.52, .055], K: 70, KV: 60, col: (u, y) => { const x = sin(u) * .40, m = mouth(x, y); if (m < -.004) { const tw = fract(x * 17 + .5); return abs(y + .272) < .016 || abs(y + .328) < .014 ? (tw < .13 ? SUMI : mPG) : SUMI; } if (m < .017) return mGOLD; const st = abs(abs(x) - .02 - clamp((-.18 - y) * 1.6, 0, .4)); if (y < -.175 && y > -.262 + abs(x) * .22 && abs(x) < .285 && y < -.185 + .02 * cos(x * 6) - abs(x) * .10) return fract(x * 34 + y * 14) < .2 ? dark(PAPER, .72) : PAPER; const wr = sin((y + .13) * 62 - abs(x) * 26); if (abs(x) > .10 && abs(x) < .33 && y > -.17 && y < -.01 && wr > .86) return lDSHU; if (abs(u) > 1.31 || y < -.505 || y > .043) return mGOLD; return st < 0 ? SHU : lSHU; } }));
    // darkness behind the visor, and what looks out of it
    g.set(15, MATTE, () => { g.ball(0, .08, .10, .45, .36, .40, { col: [.03, .03, .035] }); for (const s of [-1, 1]) g.plate([[[s * .070, .085], [s * .15, .150], [s * .255, .168], [s * .175, .092]]], .505, .52, { col: tag([1, .80, .42], GLOW), open: true, aux: 16 }); });
    });
    // throat guard
    for (let k = 0; k < 3; k++) g.set(17, MATTE, () => g.surf((u, v) => { const r = .33 + .045 * k + .06 * v; return [r * sin(u) * 1.12, -.485 - .10 * k - .105 * v, .15 + r * cos(u)]; }, { u: [-1.25, 1.25], K: 40, KV: 3, flip: true, two: true, col: (u, v) => v > .90 ? mGOLD : v > .72 || fract(u * 12) < .11 ? lSUMI : abs(fract(v * 2.6 + fract(u * 12)) - .5) < .12 ? DSHU : SHU, back: () => lSUMI }));
    // stand
    g.set(0, LACQ, () => { g.box(0, -.80, .02, .075, .22, .075, lSUMI, { edge: dark(GOLD, .8), no: 'u' }); g.box(0, -1.03, .06, .52, .035, .36, lSUMI, { edge: mGOLD }); g.box(0, -.975, .06, .30, .022, .22, lDSHU, { edge: mGOLD, no: 'd' }); });
  }

  /* =====================================================================
     2 · Kumiko panel: pieces of hinoki, no nails. aux = when the piece slides in
     ===================================================================== */
  function kumiko(g) {
    const n = 3, a = 1 / n, H = sqrt(3) / 2, inHex = (x, y) => abs(y) <= H + 1e-6 && abs(x) * H + abs(y) * .5 <= H + 1e-6, V = (i, j) => [i * a + j * a / 2, j * a * H];
    const ord = (x, y) => 14 + 205 * clamp(hyp(x, y), 0, 1), E = lift(HINOKI, .30);
    const piece = (p, q, w, h, c) => { const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; g.set(ord(mx, my) + (g.n % 3), MATTE, () => g.bar([p[0], p[1], 0], q, w, h, c, { edge: E, no: 'lr' })); };
    for (let j = -n; j <= n; j++) for (let i = -2 * n; i <= 2 * n; i++) {
      const p = V(i, j); if (!inHex(p[0], p[1])) continue;
      for (const [di, dj] of [[1, 0], [0, 1], [-1, 1]]) { const q = V(i + di, j + dj); if (inHex(q[0], q[1]) && !(abs(abs((p[1] + q[1]) / 2) - H) < 1e-3) && abs((p[0] + q[0]) / 2) * H + abs((p[1] + q[1]) / 2) * .5 < H - 1e-3) piece(p, q, .0125, .040, HINOKI); }
      for (const t of [[p, V(i + 1, j), V(i, j + 1)], [V(i + 1, j), V(i + 1, j - 1 + 1), V(i, j + 1)]]) { const A = t === undefined ? 0 : t, c = [(A[0][0] + A[1][0] + A[2][0]) / 3, (A[0][1] + A[1][1] + A[2][1]) / 3]; if (!A.every(q => inHex(q[0], q[1]))) continue; if (hyp(A[0][0] - A[1][0], A[0][1] - A[1][1]) < 1e-3) continue; leaf(A, c); }
      { const A = [V(i + 1, j), V(i + 1, j + 1), V(i, j + 1)]; if (A.every(q => inHex(q[0], q[1]))) leaf(A, [(A[0][0] + A[1][0] + A[2][0]) / 3, (A[0][1] + A[1][1] + A[2][1]) / 3]); }
    }
    function leaf(A, c) { const rad = hyp(c[0], c[1]), hot = rad < .22, w = hot ? .010 : .0075, col = hot ? lSHU : rad < .45 ? mixc(HINOKI, GOLD, .35) : dark(HINOKI, .93); for (const q of A) piece(c, [mix(c[0], q[0], .95), mix(c[1], q[1], .95)], w, .024, col); if (rad > .55) for (let k = 0; k < 3; k++) { const m = [(A[k][0] + A[(k + 1) % 3][0]) / 2, (A[k][1] + A[(k + 1) % 3][1]) / 2]; piece([mix(m[0], c[0], .06), mix(m[1], c[1], .06)], [mix(c[0], m[0], .10), mix(c[1], m[1], .10)], .0055, .018, dark(HINOKI, .86)); } }
    // frame in dark lacquer with a gilded inner line
    for (let k = 0; k < 6; k++) { const t = k * PI / 3, p = [cos(t) * 1.045, sin(t) * 1.045], q = [cos(t + PI / 3) * 1.045, sin(t + PI / 3) * 1.045]; g.set(1, LACQ, () => { g.bar([p[0], p[1], 0], q, .045, .085, lSUMI, { edge: mixc(SUMI, GOLD, .75), no: 'lr' }); const s = .945; g.bar([p[0] * s, p[1] * s, 0], [q[0] * s, q[1] * s], .008, .070, mGOLD, { no: 'lr' }); }); g.set(1, METAL, () => g.at([T(p[0], p[1], 0), RZ(t)], () => g.box(0, 0, 0, .030, .062, .092, mGOLD, { edge: mPG }))); }
    g.set(1, LACQ, () => { for (const s of [-1, 1]) g.box(s * .44, -.985, 0, .05, .05, .26, lSUMI, { edge: dark(GOLD, .8) }); });
  }

  /* =====================================================================
     3 · Ōgi: 365 ribs, each 1% longer than the one before, two turns. aux = day
     ===================================================================== */
  function ogi(g) {
    const TH = 4 * PI, A1 = .62, len = d => pow(1.01, d - 364), ang = d => A1 + (364 - d) / 365 * TH, w = TH / 365;
    for (let d = 364; d >= 0; d--) {
      const L = len(d), t0 = ang(d), inner = d > 182 ? len(d - 183) * .90 : 0, up = d % 2, z = -.10 * d / 364, ax = 4 + d / 364 * 250, rows = max(1, round((L - inner) / (g.d * .9)));
      const pl = up ? .010 : -.010, c1 = mixc(DSHU, SHU, d / 364);
      for (let j = 0; j <= rows; j++) { const r = mix(inner, L, j / rows), f = r / L, W = w * r, m = max(1, round(W / g.d) + 1);
        for (let i = 0; i < m; i++) { const s = m === 1 ? .5 : i / (m - 1), t = t0 - w / 2 + w * s, tilt = (up ? 1 : -1) * .55, q = norm([-sin(t) * tilt, cos(t) * tilt, 1]); let c;
          if (f > .955) c = mPG; else if (f > .90) c = lSUMI; else if (f > .885) c = mGOLD; else if (f > .60) { const k = fract(d / 15), h = (f - .60) / .285, moon = hyp((k - .5) * 1.35, h - .5); c = moon < .30 ? mGOLD : moon < .345 ? lSUMI : up ? SHU : c1; } else if (f > .585) c = mGOLD; else c = s < .28 || m < 3 && up ? HINOKI : dark(HINOKI, .42);
          const zz = z + pl * (s - .5) * 2 * ss(0, .3, f); g.put([r * cos(t), r * sin(t), zz], q, c, ax); if (d > 120) g.put([r * cos(t), r * sin(t), zz - .012], [-q[0], -q[1], -1], c, ax); } }
    }
    g.set(0, METAL, () => g.at([T(0, 0, .02), RX(PI / 2)], () => g.lathe([[.052, -.15], [.052, 0], [.034, .02], [0, .024]], { col: GOLD, aux: 0 })));
  }

  /* =====================================================================
     4 · Kitsune mask. aux > 0: painted, in this order
     ===================================================================== */
  function kitsune(g) {
    const half = [[0, .50], [.10, .525], [.20, .565]].concat([[.27, .80], [.37, 1.06]], [[.475, .78], [.555, .47]], loopOf([[.555, .47], [.60, .26], [.585, .04], [.49, -.18], [.35, -.38], [.23, -.58], [.13, -.755], [0, -.82]], 34).slice(1));
    const loop = half.concat(half.slice(1, -1).reverse().map(p => [-p[0], p[1]]));
    const z = (x, y) => { const X = abs(x), q = X * X / .40 + (y + .08) * (y + .08) / .66, dome = .36 * sqrt(max(0, 1 - q * .93)); let h = dome; h += .30 * g2(x, y + .47, .135, .21) + .10 * g2(x, y + .62, .075, .07) + .07 * g2(x, y + .05, .05, .22); h += .055 * g2(X - .24, y - .19, .13, .05) - .075 * g2(X - .245, y - .055, .10, .05) + .06 * g2(X - .36, y + .12, .11, .12); const e = ss(.50, .72, y) * (1 - ss(.0, .16, abs(X - .375 + (y - 1.02) * .10) - .02)); h += .05 * ss(.50, .9, y) - .03 * e; const ie = hyp((X - .385) * 1.6, (y - .70) * .72); h -= .035 * ss(.20, .05, ie) * ss(.5, .6, y); return h; };
    const eye = (x, y) => { const X = abs(x) - .245, Y = y - .05, a = .42, u = X * cos(a) + Y * sin(a), v = -X * sin(a) + Y * cos(a); return [u, v, abs(v) - .062 * (1 - pow(clamp(abs(u) / .155, 0, 1), 1.7))]; };
    const S = [[[[.075, .20], [.20, .245], [.34, .32], [.44, .43]], .030, 20], [[[.34, -.035], [.45, .05], [.525, .19]], .026, 70], [[[.31, -.12], [.43, -.055], [.53, .05]], .024, 90], [[[.26, -.20], [.37, -.155], [.46, -.06]], .020, 110], [[[.05, .33], [.075, .43], [.03, .53]], .024, 140], [[[0, .24], [0, .36], [0, .475]], .030, 155], [[[.05, -.665], [.12, -.60], [.215, -.545], [.27, -.44]], .013, 180]];
    g.set(0, LACQ, () => g.relief(loop, z, { col: (x, y, rim) => { const X = abs(x), e = eye(x, y); if (e[2] < 0 && abs(e[0]) < .155) return hyp(e[0] * 2.4, e[1]) < .046 ? lSUMI : tag(mixc(GOLD, [1, .92, .6], .4), GLOW); if (e[2] < .022 && abs(e[0]) < .185) return lSUMI; if (hyp(x * .8, y + .70) < .046) return lSUMI; if (y > .60 && y < 1.0 && abs(X - .375) < (1.0 - y) * .235) return lSHU; if (rim) return mGOLD; for (const s of S) if (stroke(X, y, s[0], s[1]) < 0) return lSHU; if (abs(stroke(X, y, S[0][0], S[0][1]) - .012) < .006) return mGOLD; return tag(PAPER, LACQ); }, aux: (x, y) => { const X = abs(x); if (y > .60 && y < 1.0 && abs(X - .375) < (1.0 - y) * .235) return 210 + 30 * (1 - y); for (const s of S) if (stroke(X, y, s[0], s[1]) < 0) return s[2] + 18 * clamp((hyp(X - s[0][0][0], y - s[0][0][1])) / .3, 0, 1); return 0; } }));
    // rim, back
    { let left = 0; for (let i = 0; i < loop.length; i++) { const a = loop[i], b = loop[(i + 1) % loop.length], L = hyp(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) continue; const q = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L, 0]; let s = left; for (; s < L; s += g.d) { const x = mix(a[0], b[0], s / L), y = mix(a[1], b[1], s / L), z1 = z(x * .995, y * .995 + .001), m = max(1, round((z1 + .075) / g.d)); for (let k = 0; k <= m; k++) g.put([x, y, mix(-.075, z1, k / m)], q, k > m - 2 ? mGOLD : tag(PAPER, LACQ), 0, LACQ); } left = s - L; } } g.relief(loop, (x, y) => z(x, y) * -.0 + -.075, { col: () => dark(WOOD, .8), aux: () => 0 });
    // cords and bells
    for (const s of [-1, 1]) { const P = [[s * .565, .30, .0], [s * .70, .20, .10], [s * .715, -.10, .16], [s * .66, -.42, .14], [s * .70, -.66, .12]]; for (const k of [-1, 1]) g.tube(t => { const p = spline(P, t), a = t * 34 + (k > 0 ? PI : 0); return [p[0] + .017 * cos(a), p[1], p[2] + .017 * sin(a)]; }, .016, { col: k > 0 ? SHU : lift(SHU, .25), aux: 250, seg: 150, KV: 120 }); g.ball(s * .70, -.73, .12, .068, .068, .068, { col: (u, v) => abs(v - .5) < .05 ? dark(GOLD, .5) : GOLD, mat: METAL, aux: 250 }); g.cone([s * .70, -.80, .12], [s * .70, -1.0, .12], .036, .055, { col: (u, v) => fract(u * 12) < .3 ? DSHU : SHU, aux: 250 }); }
  }

  /* =====================================================================
     5 · Five-storey pagoda. aux = 40 × storey, so each floor can be set down and can sway
     ===================================================================== */
  function pagoda(g) {
    const Y = -1.0, tile = hex(0x39465C), tl = hex(0x5E6F8C), wall = PAPER, G = hex(0x1E6B55);
    g.set(0, MATTE, () => { g.box(0, Y + .03, 0, .66, .03, .66, hex(0x8D8D8C), { edge: hex(0xA9A9A7) }); g.box(0, Y + .085, 0, .54, .025, .54, hex(0xA3A3A0), { edge: hex(0xBDBDBA), no: 'd' }); for (const r of [0, 1, 2]) for (const k of [0, 1, 2, 3]) g.at([RY(k * PI / 2)], () => g.box(0, Y + .018 + r * .03, .70 - r * .035, .13, .018, .035, hex(0xB2B2AE), { edge: hex(0xCACAC6), no: 'bd' })); });
    for (let i = 0; i < 5; i++) { const w = .325 - .032 * i, e = .665 - .062 * i, y = Y + .11 + i * .285, h = .150, nx = i < 4 ? .325 - .032 * (i + 1) + .035 : .05, rise = i < 4 ? .125 : .20, yr = y + h;
      g.set(i * 40 + 20, MATTE, () => {
        for (let k = 0; k < 4; k++) g.at([RY(k * PI / 2)], () => {
          g.quad([-w, y, w], [2 * w, 0, 0], [0, h, 0], [0, 0, 1], (s, t) => { const u = abs(s * 2 - 1); if (u > .90 || abs(u - .34) < .045 || t > .86 || t < .10) return lSHU; if (t > .74 && t < .79) return mGOLD; if (u < .295) return t > .72 ? wall : abs(s - .5) < .012 ? mGOLD : fract(s * 26) < .28 || fract(t * 6) < .16 ? dark(G, .55) : G; return u > .45 && u < .80 && t > .25 && t < .66 ? (fract(s * 34) < .5 ? G : dark(G, .3)) : wall; });
          // balcony
          if (i) { g.quad([-w - .05, y - .003, w + .05], [2 * w + .1, 0, 0], [0, 0, -.05], [0, 1, 0], lSHU); for (const r of [.022, .045]) g.line([-w - .05, y + r, w + .05], [w + .05, y + r, w + .05], lSHU); for (let q = 0; q <= 6; q++) { const x = mix(-w - .05, w + .05, q / 6); g.line([x, y, w + .05], [x, y + .052, w + .05], q % 6 ? lSHU : mGOLD); } }
          // roof: concave slope, corners lifted
          const f = (u, v) => { const W = mix(nx, e, v), k2 = pow(abs(u), 4.5) * v * v; return [u * W, yr + rise * pow(1 - v, 1.7) + .075 * k2 - .004, W + .012 * k2]; };
          g.surf(f, { u: [-1, 1], K: 30, KV: 14, mat: LACQ, flip: false, n: undefined, col: (u, v, p) => { if (v > .965) return mGOLD; if (abs(u) > .972) return tl; const q = abs(fract(p[0] / .047 + .5) - .5); return v > .92 ? (q < .24 ? mPG : tile) : q < .20 ? tl : fract(v * 9) < .10 ? dark(tile, .55) : tile; } });
          // under the eaves: rafters
          g.surf((u, v) => { const W = mix(w, e * .985, v), k2 = pow(abs(u), 4.5) * v * v; return [u * W, yr - .022 + .010 * (1 - v) + .075 * k2, W]; }, { u: [-1, 1], K: 24, KV: 6, flip: true, col: (u, v, p) => fract(p[0] / .038) < .42 ? SHU : dark(DSHU, .45) });
          g.surf((u, v) => { const k2 = pow(abs(u), 4.5); return [u * e, yr - .024 + .022 * v + .075 * k2, e + .012 * k2]; }, { u: [-1, 1], KV: 2, K: 24, mat: METAL, n: () => [0, 0, 1], col: (u, v, p) => fract(p[0] / .038) < .42 ? GOLD : DSHU });
          g.at([RY(PI / 4)], () => g.tube(t => { const v = t, W = mix(nx, e, v) * sqrt(2); return [0, yr + rise * pow(1 - v, 1.7) + .075 * v * v + .008, W + .01]; }, t => .013 + .006 * t, { col: tl, mat: LACQ, seg: 20, KV: 20 }));
          g.at([RY(PI / 4)], () => g.ball(0, yr + .030, e * 1.385, .014, .022, .014, { col: GOLD, mat: METAL }));
        });
      }); }
    const y = Y + .11 + 5 * .285 + .065; // spire with nine rings
    g.set(220, METAL, () => { g.box(0, y, 0, .06, .03, .06, GOLD, { edge: PGOLD }); g.cone([0, y, 0], [0, y + .50, 0], .013, .009, { col: GOLD }); for (let k = 0; k < 9; k++) g.at([T(0, y + .075 + k * .034, 0), RX(PI / 2)], () => g.ring(0, 0, 0, .062 - k * .0036, .0085, { col: GOLD, seg: 24, KV: 24 })); g.ball(0, y + .43, 0, .028, .028, .028, { col: PGOLD }); g.cone([0, y + .45, 0], [0, y + .53, 0], .020, .002, { col: GOLD }); });
  }

  /* =====================================================================
     6 · Karakuri clockwork. aux = wheel number; centres and speeds are mirrored in the engine
     ===================================================================== */
  const WHEELS = (() => { const mod = .0125, W = [{ n: 48, x: 0, y: 0, z: 0, w: 1, ph: 0 }];
    const mesh = (a, n, al, z) => { const A = W[a], r = (A.n + n) * mod, b = { n, x: A.x + r * cos(al), y: A.y + r * sin(al), z, w: -A.w * A.n / n }; const k = (al - A.ph) * A.n / TAU + (al + PI) * n / TAU - .5; b.ph = (k - floor(k)) * TAU / n; W.push(b); }, co = (a, n, z) => { const A = W[a]; W.push({ n, x: A.x, y: A.y, z, w: A.w, ph: 0 }); };
    mesh(0, 16, 3.75, 0); co(1, 36, -.17); mesh(2, 12, 1.75, -.17); mesh(0, 24, .70, 0); co(4, 14, .15); mesh(5, 26, -1.25, .15); mesh(0, 20, -1.05, 0); co(3, 22, -.02); return W; })();
  function karakuri(g) {
    const mod = .0125, cols = [[GOLD, PGOLD], [SHU, lift(SHU, .4)], [STEEL, lift(STEEL, .6)], [GOLD, PGOLD], [SHU, lift(SHU, .4)], [GOLD, PGOLD], [STEEL, lift(STEEL, .6)], [IRON, GOLD], [PAPER, GOLD]];
    WHEELS.forEach((W, i) => { const rp = W.n * mod, ro = rp + mod * .92, ri = rp - mod * 1.1, L = [], [c, e] = cols[i], lac = c === SHU || c === IRON || c === PAPER;
      for (let k = 0; k < W.n; k++) { const s = TAU / W.n, a = W.ph + k * s; for (const [r, q] of [[ri, -.30], [rp, -.235], [ro, -.12], [ro, .12], [rp, .235], [ri, .30]]) L.push([r * cos(a + q * s), r * sin(a + q * s)]); }
      const loops = [L], sp = W.n > 40 ? 8 : W.n > 24 ? 6 : W.n > 17 ? 5 : 0; if (sp) { const r0 = rp * (i ? .30 : .52), r1 = ri * .84; for (let k = 0; k < sp; k++) { const s = TAU / sp, a = k * s, w0 = .030 / r0, w1 = .030 / r1; loops.push([...arc(0, 0, r1, a + w1, a + s - w1, 14), ...arc(0, 0, r0, a + s - w0, a + w0, 8)]); } }
      g.at([T(W.x, W.y, W.z)], () => g.set(i + 1, lac ? LACQ : METAL, () => { g.plate(loops, -.034, .034, { col: c, edge: tag(e, METAL) }); g.at([RX(PI / 2)], () => g.lathe([[.045, -.06], [.045, .06], [.030, .075], [.016, .075], [0, .085]].map(p => [p[0] * (W.n > 24 ? 1.2 : .9), p[1]]), { col: mGOLD })); }));
      if (!i) g.at([T(0, 0, .052)], () => g.set(1, LACQ, () => { g.plate([arc(0, 0, .30, 0, TAU, 80).slice(0, -1)], -.01, .010, { open: true, col: (x, y) => { const r = hyp(x, y), a = atan2(y, x) / TAU * 12, f = abs(fract(a + .5) - .5) * r * TAU / 12; if (r > .278) return mGOLD; if (r > .20 && r < .262 && f < .010) return SUMI; if (r > .176 && r < .186) return SHU; const q = abs(fract(a * 5 + .5) - .5) * r * TAU / 60; if (r > .245 && r < .262 && q < .004) return SUMI; return PAPER; }, side: mGOLD }); })); });
    g.set(30, LACQ, () => { g.at([T(0, 0, .085), RZ(.9)], () => { g.plate([[[-.012, -.05], [.012, -.05], [.006, .25], [0, .275], [-.006, .25]]], -.006, .008, { col: lSHU, edge: lDSHU }); }); });
    // cabinet
    g.set(0, LACQ, () => { const w = 1.13, h = .98; for (const s of [-1, 1]) { g.box(s * w, 0, -.02, .042, h, .16, lSUMI, { edge: dark(GOLD, .85) }); g.box(0, s * h, -.02, w + .10, .042, .20, lSUMI, { edge: dark(GOLD, .85) }); for (const t of [-1, 1]) g.box(s * w, t * (h - .085), .145, .052, .046, .012, mGOLD, { edge: mPG }); } g.box(0, h + .075, -.02, .80, .034, .16, lSUMI, { edge: mGOLD, no: 'd' }); g.box(0, -h - .07, -.02, 1.02, .03, .24, lDSHU, { edge: mGOLD, no: 'u' }); });
  }

  /* =====================================================================
     7 · Ryū. Modelled straight: x = distance behind the head, y up, z sideways; the engine bends it.
         aux: 0 body · 1–100 loose hair, by looseness · 101–140 legs · 255 the pearl
     ===================================================================== */
  function ryu(g) {
    const LEN = 5, rad = a => .148 * pow(ss(-.25, 1.3, a), .55) * pow(clamp(1 - (a - 1.6) / 3.55, .02, 1), .72) + .012, INK = hex(0x12222E), TEAL = hex(0x17495A);
    g.surf((u, a) => { const t = u * TAU, r = rad(a); return [a, r * cos(t), r * .92 * sin(t)]; }, { wrap: true, v: [0, LEN], K: 24, KV: 60, mat: LACQ, flip: true, col: (u, a) => { const back = abs(u - .5) * 2; if (back < .27) return fract(a / .052) < .24 ? dark(GOLD, .62) : tag(mixc(PGOLD, PAPER, .5), LACQ); const sc = .060 * (.55 + 3 * rad(a)), row = a / sc, i = floor(row), n = 18, j = u * n + (i & 1) * .5, fx = fract(j) - .5, fy = fract(row), e = hyp(fx * 1.05, fy * .62); return e > .47 && e < .63 ? mGOLD : e >= .63 ? TEAL : fy < .16 && abs(fx) < .06 ? mPG : INK; } });
    // crest along the spine
    for (let a = .10; a < 4.85; a += .092) { const r = rad(a), h = .035 + r * .72, w = .085; g.plate([[[a - w * .5, r * .90], [a + w * .62, r * .90], [a + w * 1.25, r + h], [a + w * .30, r + h * .42]]], -.007, .007, { col: (x, y) => y > r + h * .55 ? mPG : lSHU, edge: tag(lift(SHU, .3), LACQ), mat: LACQ, aux: 0 }); }
    for (const [h, w, k] of [[.24, .05, 0], [.18, .05, .7], [.18, .05, -.7], [.11, .04, 1.2], [.11, .04, -1.2]]) g.plate([[[4.84, -.012], [4.84, .012], [4.95 + h * .4, h * k + w], [5.02 + h * 1.3, h * k * 1.35], [4.98 + h * .4, h * k - w * .6]]], -.007, .007, { col: lSHU, edge: mPG, aux: 40 });
    // legs
    for (const [a, s, id] of [[1.02, 1, 101], [1.10, -1, 111], [2.78, 1, 121], [2.88, -1, 131]]) { const r = rad(a), P = [[a, -.02, s * r * .6], [a + .10, -.10, s * (r + .10)], [a + .02, -.26, s * (r + .15)], [a - .12, -.33, s * (r + .15)]]; g.tube(t => spline(P, t), t => mix(.062, .026, t), { aux: id, mat: LACQ, seg: 30, KV: 30, col: (u, v) => v > .86 ? mGOLD : fract(v * 15 + (floor(u * 9) & 1) * .5) < .22 ? mGOLD : INK }); g.ball(a - .13, -.335, s * (r + .15), .040, .030, .036, { col: INK, mat: LACQ, aux: id }); for (const q of [-1, 0, 1]) g.tube(t => [a - .14 - .15 * t, -.335 + .045 * sin(t * PI) - .05 * t, s * (r + .15) + q * (.022 + .055 * t)], t => .017 * (1 - t * .85), { aux: id, col: (u, v) => v > .5 ? mPG : INK, mat: LACQ, seg: 10, KV: 10 }); g.tube(t => [a - .10 + .08 * t, -.34 - .035 * t, s * (r + .14)], t => .015 * (1 - t * .8), { aux: id, col: mPG, seg: 6, KV: 6 }); for (const q of [.1, .25, .4]) g.tube(t => [a + .10 + .20 * t + q * .1, -.08 - q * .5 + .06 * t, s * (r + .11)], t => .017 * (1 - t), { aux: 30, col: lSHU, seg: 6, KV: 6 }); }
    // head
    const HW = [[0, .085], [-.08, .118], [-.17, .118], [-.25, .088], [-.34, .070], [-.43, .078], [-.485, .050], [-.505, .004]], HT = [[0, .10], [-.08, .135], [-.17, .128], [-.25, .082], [-.34, .066], [-.43, .080], [-.485, .056], [-.505, .012]], look = (T2, x) => { let i = 0; while (i < T2.length - 2 && T2[i + 1][0] > x) i++; const a = T2[i], b = T2[i + 1], t = clamp((x - a[0]) / (b[0] - a[0]), 0, 1); return mix(a[1], b[1], t * t * (3 - 2 * t)); };
    g.surf((u, x) => { const t = u * PI, w = look(HW, x), h = look(HT, x); return [x, .005 + h * pow(sin(t), .8), w * (cos(t) > 0 ? 1 : -1) * pow(abs(cos(t)), .85)]; }, { v: [0, -.505], u: [0, 1], K: 30, KV: 40, mat: LACQ, flip: false, col: (u, x, p) => { if (p[1] < .024) return mGOLD; if (x < -.27 && abs(u - .5) < .10) return fract(x * 26) < .3 ? mGOLD : TEAL; const f = fract(x * 17 + abs(u - .5) * 9); return x > -.14 && f < .2 ? mGOLD : INK; } });
    g.surf((u, x) => [x, .004, (u * 2 - 1) * look(HW, x) * .97], { v: [0, -.49], K: 6, KV: 20, col: dark(SHU, .7), n: () => [0, -1, 0] });
    const jaw = x => [x, -.03 + (x < 0 ? x * .36 : 0)]; // open mouth
    g.surf((u, x) => { const t = u * PI, w = look(HW, x * 1.10) * .80, j = jaw(x)[1]; return [x, j - .050 * sin(t) * (1 - ss(-.36, -.44, x) * .6), w * cos(t)]; }, { v: [.02, -.44], K: 20, KV: 24, mat: LACQ, flip: true, col: (u) => min(u, 1 - u) < .05 ? mGOLD : abs(u - .5) < .22 ? mPG : INK });
    g.surf((u, x) => [x, jaw(x)[1] + .002, (u * 2 - 1) * look(HW, x * 1.10) * .78], { v: [.02, -.43], K: 6, KV: 20, col: (u, x) => abs(u - .5) < .2 ? lift(SHU, .12) : dark(SHU, .55), n: () => [0, 1, 0] });
    for (const s of [-1, 1]) {
      for (let k = 0; k < 9; k++) { const x = -.17 - k * .036, w = look(HW, x) * .90, big = k === 6 || k === 7; g.cone([x, .012, s * w], [x, .012 - (big ? .075 : .036), s * w * .97], .0125, .001, { col: PAPER, mat: LACQ }); if (k < 8) { const x2 = x + .012, j = jaw(x2)[1]; g.cone([x2, j, s * w * .82], [x2, j + (k === 6 ? .062 : .030), s * w * .82], .011, .001, { col: PAPER, mat: LACQ }); } }
      g.ball(-.205, .092, s * .082, .034, .032, .026, { col: (u, v) => abs(fract(u * 2 + .25) - .5) < .06 ? SUMI : tag([1, .80, .30], GLOW) }); g.tube(t => [-.29 + .20 * t, .118 + .040 * sin(t * PI), s * (.075 + .045 * t)], t => .023 * sin(PI * clamp(t * .8 + .2, 0, 1)) + .003, { col: mGOLD, seg: 12, KV: 14 }); g.ball(-.455, .085, s * .044, .030, .024, .024, { col: (u, v, p) => p[0] < -.468 ? SUMI : INK, mat: LACQ });
      g.tube(t => [-.05 + .52 * t, .13 + .24 * pow(t, .8) - .02 * t, s * (.06 + .10 * sin(t * 2.2))], t => .024 * (1 - .82 * t), { col: (u, v) => fract(v * 14) < .2 ? dark(GOLD, .6) : GOLD, mat: METAL, seg: 24, KV: 30 }); g.tube(t => [.16 + .02 * t, .24 + .16 * t, s * (.13 + .06 * t)], t => .016 * (1 - .9 * t), { col: mGOLD, seg: 8, KV: 10 }); g.tube(t => [.30 + .05 * t, .30 + .13 * t, s * (.145 + .05 * t)], t => .013 * (1 - .9 * t), { col: mGOLD, seg: 8, KV: 8 });
      for (let k = 0; k < 4; k++) g.tube(t => spline([[-.45, .05, s * .06], [-.60 + .05 * k, .06 + .02 * k, s * .22], [-.25 + .1 * k, .02 - .10 * k, s * (.42 + .03 * k)], [.45 - .08 * k, -.04 - .16 * k, s * (.36 + .06 * k)]], t), t => (.0125 - .002 * k) * (1 - .85 * t), { col: k ? mPG : lSHU, aux: (u, v) => 6 + 90 * v, seg: 50, KV: 50 });
      for (let k = 0; k < 13; k++) { const t0 = -.35 + k * .24, l = .30 + .16 * sin(k * 2.1), y0 = .10 * cos(t0), z0 = .10 * sin(t0) + .02; g.tube(t => [.02 + l * t, y0 * (1 + .9 * t) + .05 * sin(t * 3 + k), s * (z0 * (1 + 1.4 * t) + .02 * sin(t * 5 + k * 2))], t => .027 * pow(1 - t, .7) + .002, { flat: .5, col: (u, v) => v > .72 ? mPG : k % 3 === 1 ? lDSHU : lSHU, mat: LACQ, aux: (u, v) => 4 + 60 * v, seg: 14, KV: 16 }); }
      for (let k = 0; k < 4; k++) g.tube(t => [-.33 + .05 * k + .16 * t, -.10 - .012 * k - .16 * t, s * (.030 + .016 * k + .02 * t)], t => .013 * (1 - t) + .001, { col: k % 2 ? mPG : lSHU, aux: (u, v) => 4 + 60 * v, seg: 10, KV: 10 });
    }
    g.ball(0, 0, 0, .125, .125, .125, { col: (u, v) => abs(fract(u * 3 + v * 1.5) - .5) < .05 ? tag(GOLD, GLOW) : tag([1, .93, .78], GLOW), aux: 255 });
  }

  /* =====================================================================
     8 · Katana, drawn from its scabbard. y runs from the scabbard's tip to the pommel.
         aux: 0 scabbard · 1–200 blade, by height · 201 the hilt, which moves with the blade
     ===================================================================== */
  function katana(g) {
    const bow = y => .105 * (1 - pow((y - .10) / 1.25, 2)), wrap = (u, v, n) => { const a = fract(u * 2 + v * n), b = fract(u * 2 - v * n), A = abs(a - .5), B = abs(b - .5); return [A, B]; };
    const oval = (y0, y1, a, b, o) => g.surf((u, y) => { const t = u * TAU, k = o.k ? o.k(y) : 1; return [bow(y) + a * k * cos(t), y, b * k * sin(t)]; }, { wrap: true, v: [y0, y1], K: 28, KV: 24, flip: false, n: u => norm([cos(u * TAU) / a, 0, sin(u * TAU) / b]), ...o });
    // scabbard, -1.25 → .05
    oval(-1.25, .05, .074, .047, { aux: 0, mat: LACQ, k: y => y < -1.17 ? sqrt(max(.02, 1 - pow((-1.17 - y) / .085, 2))) : 1, col: (u, y) => y < -1.13 || y > .015 ? mGOLD : y < -1.105 && y > -1.118 ? mGOLD : abs(y + .28) < .035 ? lSUMI : y > -.02 ? lSUMI : hyp(fract(u * 2 + floor(y * 7) * .37) - .5, (fract(y * 7) - .5) * .9) < .10 && y < -.36 ? mGOLD : lSHU });
    g.set(0, MATTE, () => { for (const k of [0, 1]) g.tube(t => { const y = -.31 + .06 * t + k * .012; return [bow(y) + .086 * cos(t * TAU * 3 + k), y, .060 * sin(t * TAU * 3 + k)]; }, .013, { col: INDIGO, seg: 60, KV: 60 }); for (const k of [0, 1]) g.tube(t => spline([[.17, -.29, .05], [.30, -.42, .10], [.27 + .05 * k, -.70, .10], [.30 + .06 * k, -1.02 - .05 * k, .06]], t), .014, { col: (u, v) => fract(v * 34 + u) < .4 ? lift(INDIGO, .3) : INDIGO, seg: 40, KV: 60 }); });
    // blade, stored sheathed: -1.15 → .06, the engine slides it upwards. Wedge section, tempered edge.
    const top = .06, bot = -1.15, wd = y => { const t = (y - bot) / .17; return t < 1 ? pow(clamp(t, 0, 1), .62) : 1; };
    for (const s of [-1, 1]) g.surf((v, y) => { const w = .110 * wd(y), x0 = bow(y) + .055, q = v; return [x0 - w * q, y, s * (q < .36 ? mix(.010, .016, q / .36) : mix(.016, .0005, (q - .36) / .64))]; }, { v: [bot, top], K: 12, KV: 40, mat: METAL, n: v => v < .36 ? [.08, 0, s] : norm([-.45, 0, s]), aux: (v, y) => 1 + 199 * (y - bot) / (top - bot), col: (v, y) => { const ham = .73 + .055 * sin(y * 34) + .03 * sin(y * 71 + 1), t = (y - bot) / .17; if (abs(t - 1) < .035 && v > .36) return [1, 1, 1]; if (v > ham) return v < ham + .05 ? [1, 1, 1] : lift(STEEL, .62); if (abs(v - .36) < .035) return [1, 1, 1]; return v < .36 ? dark(STEEL, .46) : mixc(dark(STEEL, .58), dark(STEEL, .78), .5 + .5 * sin(y * 90 + v * 14 + 2 * sin(y * 23))); } });
    g.surf((u, y) => [bow(y) + .055, y, mix(-.010, .010, u)], { v: [bot + .03, top], K: 2, KV: 30, n: () => [1, 0, 0], col: STEEL, mat: METAL, aux: (u, y) => 1 + 199 * (y - bot) / (top - bot) });
    g.set(201, METAL, () => {
      oval(.05, .115, .066, .024, { col: (u, y) => fract(y * 90) < .3 ? dark(GOLD, .7) : GOLD }); // collar
      // guard: four-lobed iron, pierced, gold rim
      const L = []; for (let i = 0; i < 96; i++) { const t = i / 96 * TAU, r = .205 + .022 * cos(4 * t); L.push([r * cos(t), r * sin(t) * .94]); } const H = []; for (let k = 0; k < 4; k++) { const t = k * PI / 2 + PI / 4; H.push(arc(cos(t) * .125, sin(t) * .118, .036, 0, TAU, 20).slice(0, -1)); }
      g.at([T(bow(.13), .13, 0), RX(-PI / 2)], () => g.plate([L, ...H], -.017, .017, { col: lIRON, edge: mGOLD }));
      oval(.147, .185, .070, .046, { col: mGOLD });
      oval(.185, .73, .066, .043, { mat: MATTE, col: (u, y) => { const [A, B] = wrap(u, y - .185, 5.5); if (A < .17 || B < .17) return A < .025 || B < .025 ? lift(INDIGO, .22) : INDIGO; return fract(u * 34) < .5 !== fract(y * 60) < .5 ? PAPER : dark(PAPER, .80); }, k: y => 1 - .10 * sin((y - .185) / .545 * PI) });
      oval(.73, .80, .069, .046, { col: mGOLD, k: y => sqrt(max(.03, 1 - pow(max(0, y - .765) / .036, 2))) });
      for (const s of [-1, 1]) g.ball(bow(.42), .42 + s * .03, s * .048, .020, .045, .010, { col: GOLD });
    });
  }

  /* =====================================================================
     9 · Taiko. aux: 1 the front skin · 2 shell · 0 stand · 201/202 sticks
     ===================================================================== */
  function taiko(g) {
    const RH = .60, HZ = .50, tomoe = (x, y) => { const r = hyp(x, y), RR = .40; if (r > RR) return false; for (let k = 0; k < 3; k++) { const a0 = k * TAU / 3 + .5, cx = cos(a0) * RR * .52, cy = sin(a0) * RR * .52; if (hyp(x - cx, y - cy) < RR * .265) return true; let ph = atan2(y, x) - a0; ph = ((ph % TAU) + TAU) % TAU; if (ph < 2.75) { const t = ph / 2.75, ro = RR * mix(.785, .99, ss(0, .45, t)), ri = RR * mix(.30, .985, pow(t, .62)); if (r > ri && r < ro) return true; } } return false; };
    for (const s of [1, -1]) g.set(s > 0 ? 1 : 2, MATTE, () => g.surf((r, v) => { const t = v * TAU; return [r * cos(t) * s, r * sin(t), s * HZ]; }, { u: [0, RH], v: [0, 1], wrapV: true, K: 2, KV: 2, n: () => [0, 0, s], col: () => null }));
    for (const s of [1, -1]) { const rows = round(RH / (g.d * .9)); for (let j = 0; j <= rows; j++) { const r = RH * j / rows, m = max(1, round(TAU * r / g.d)); for (let i = 0; i < m; i++) { const t = (i + (j & 1) * .5) / m * TAU, x = r * cos(t), y = r * sin(t); g.put([x, y, s * HZ], [0, 0, s], s > 0 && tomoe(x, y) ? tag(SUMI, LACQ) : abs(r - .445) < .008 ? tag(SUMI, LACQ) : mixc(hex(0xF6E6C4), hex(0xE2C391), ss(.30, .60, r)), s > 0 ? 1 : 2, MATTE); } } }
    // shell: staves with grain
    const sh = z => RH + .135 * (1 - pow(z / HZ, 2)), RED = hex(0x8E2415), RD2 = hex(0x6A170D);
    g.surf((u, z) => { const t = u * TAU, r = sh(z); return [r * cos(t), r * sin(t), z]; }, { wrap: true, v: [-HZ, HZ], K: 60, KV: 16, mat: LACQ, aux: 2, n: (u, z) => { const t = u * TAU; return norm([cos(t), sin(t), .54 * z / HZ]); }, col: (u, z) => { if (abs(z) > .41) return hex(0xE2C391); const f = fract(u * 24); return f < .035 ? RD2 : sin(z * 22 + 5 * sin(floor(u * 24) * 2.3) + f * 7) > .82 ? RD2 : RED; } });
    g.set(2, METAL, () => { for (const s of [-1, 1]) { for (const [z, k] of [[.445, 0], [.385, .5]]) for (let i = 0; i < 48; i++) { const t = (i + k) / 48 * TAU, r = sh(z) + .004; g.ball(r * cos(t), r * sin(t), s * z, .0185, .0185, .0185, { col: i % 2 ? GOLD : IRON }); } } for (const s of [-1, 1]) { g.at([T(s * (RH + .15), 0, 0)], () => { g.ball(0, 0, 0, .05, .05, .05, { col: GOLD }); g.at([T(s * .03, -.085, 0)], () => g.ring(0, 0, 0, .085, .014, { col: GOLD, seg: 40, KV: 40 })); }); } });
    // stand
    g.set(0, LACQ, () => { for (const z of [-.33, .33]) { for (const s of [-1, 1]) { g.bar([s * .62, -1.04, z], [s * .50, -.40], .045, .045, lSUMI, { edge: dark(GOLD, .85) }); g.at([T(s * .515, -.42, z)], () => g.box(0, 0, 0, .06, .05, .055, mGOLD, { edge: mPG })); } g.box(0, -.80, z, .56, .038, .036, lSUMI, { edge: dark(GOLD, .85), no: 'lr' }); } for (const s of [-1, 1]) g.box(s * .63, -1.05, 0, .055, .038, .50, lSUMI, { edge: mGOLD }); });
    // sticks, resting towards the viewer; the engine swings them about their far end
    for (const s of [-1, 1]) g.set(s < 0 ? 201 : 202, LACQ, () => { const a = [s * .17, .06 * s, HZ + .035], b = [s * .62, -.30 + .05 * s, HZ + .62]; g.cone(a, b, .026, .036, { col: (u, v) => v > .72 ? (fract(v * 30 + u) < .5 ? SHU : lDSHU) : v > .70 ? mGOLD : fract(u * 3 + sin(v * 14) * .1) < .12 ? dark(HINOKI, .8) : HINOKI, KV: 20 }); g.ball(a[0], a[1], a[2], .026, .026, .026, { col: HINOKI }); g.ball(b[0], b[1], b[2], .036, .036, .036, { col: lSHU }); });
  }

  /* =====================================================================
     10 · Shinkansen. z towards the viewer. aux: 0 train · 1 windows, lit in passing · 255 sleepers running under it
     ===================================================================== */
  function shinkansen(g) {
    const Z1 = 1.02, NL = 1.02, ZB = -2.5, GR = hex(0x0E6E63), WT = hex(0xF4F6F5), W = .215, B = -.17;
    const sec = z => { const t = clamp((Z1 - z) / NL, 0, 1), w = W * pow(clamp(t * 1.12, 0, 1), .40) * (t < .9 ? 1 : 1), cab = ss(.50, .90, t), top = -.105 + .115 * pow(t, .55) + .235 * cab * (1 - .0 * t), c = clamp(t * 14, 0, 1); return [max(.004, min(w, W)), mix(-.135, top, pow(c, .5)), mix(-.135, B, pow(c, .5)), t]; };
    const f = (u, z) => { const [w, tp, bt] = sec(z), a = u * TAU, c = cos(a), s = sin(a), e = .62, m = mix(bt, tp, .42), px = w * (c < 0 ? -1 : 1) * pow(abs(c), e), py = s > 0 ? m + (tp - m) * pow(s, .72) : m - (m - bt) * pow(-s, .45); return [px, py, z]; };
    const paint = (z0) => (u, z, p) => { const [w, tp, , t] = sec(z), y = p[1], ln = -.045 + .018 * ss(.2, 1, t) - .03 * (1 - t); if (z < z0 + .012) return SUMI; if (t < 1) { const cy = tp - y; if (t > .575 && t < .80 && cy < .115 && abs(p[0]) < .150 && cy >= 0) return abs(p[0]) < .006 || t > .785 || t < .590 || cy > .105 ? tag(WT, LACQ) : lSUMI; if (t > .30 && t < .44 && abs(p[0]) > w * .62 && y > ln + .012 && y < ln + .046) return tag([1, .97, .85], GLOW); if (t < .035 && y > -.15) return mSTEEL; } if (abs(y - ln) < .0105) return tag(PINK, LACQ); if (y > ln) { if (t >= 1 && y > .040 && y < .108) { const q = fract(-z / .118); const door = fract((-z + .22) / 1.42) < .075; if (door) return fract((-z + .22) / 1.42) > .02 && fract((-z + .22) / 1.42) < .055 && y > .05 ? lSUMI : tag(GR, LACQ); if (q > .22 && q < .78) return q < .27 || q > .73 || y < .048 || y > .100 ? mSTEEL : tag([1, .86, .55], GLOW); } return tag(GR, LACQ); } return y < -.150 ? dark(STEEL, .5) : tag(WT, LACQ); };
    const win = (u, z, p) => p[1] > .048 && p[1] < .100 && z < 0 && fract(-z / .118) > .27 && fract(-z / .118) < .73 ? 1 : 0;
    const cars = [[Z1 - .0005, -.62], [-.655, -2.5]]; for (const [a, b] of cars) g.surf(f, { v: [a, b], wrap: true, K: 48, KV: 70, flip: true, col: paint(b), aux: win, mat: LACQ });
    g.surf((u, z) => { const p = f(u, z); return [p[0] * .86, p[1] * .90, z]; }, { v: [-.60, -.68], wrap: true, K: 24, KV: 3, flip: true, col: SUMI });
    g.set(0, METAL, () => { for (const z of [.30, -.36, -.92, -1.55, -2.2]) { g.box(0, -.205, z, .165, .032, .13, dark(IRON, .8), { edge: dark(STEEL, .6), no: 'u' }); for (const s of [-1, 1]) for (const q of [-.075, .075]) g.at([T(s * .160, -.225, z + q), RZ(PI / 2)], () => g.lathe([[0, -.014], [.047, -.014], [.047, .014], [0, .014]], { col: STEEL, K: 20 })); } });
    g.set(0, METAL, () => { for (const s of [-1, 1]) g.box(s * .150, -.288, -.75, .0125, .014, 2.05, STEEL, { edge: [1, 1, 1], no: 'fb' }); });
    for (let k = 0; k < 24; k++) g.set(255, MATTE, () => g.box(0, -.318, 1.28 - k * .172, .285, .017, .034, hex(0xB9B4A8), { edge: hex(0xE9E5DA), no: 'd' }));
    g.set(0, METAL, () => { for (const s of [-1, 1]) { g.line([0, .245, -1.2], [s * .09, .335, -1.35], mSTEEL); g.line([s * .09, .335, -1.35], [0, .41, -1.2], mSTEEL); } g.box(0, .413, -1.2, .125, .006, .014, mSTEEL); });
  }

  /* =====================================================================
     11 · Karesansui. y up. aux: 1–250 sand, by the angle at which the rake reaches it · 0 stones, rim · 255 rake
     ===================================================================== */
  function garden(g) {
    const RD = 1.20, ST = [[-.34, -.20, .21, .30], [-.10, -.34, .12, .15], [.46, .10, .17, .22], [.62, -.10, .095, .10], [-.42, .52, .11, .09]], K = .062, SAND = hex(0xEFE8D8);
    const hgt = (x, z) => { let m = 9; for (const s of ST) m = min(m, hyp(x - s[0], z - s[1]) - s[2] * 1.12); const near = m < .31, r = hyp(x, z); if (r > RD - .075) return 0; const ph = near ? m / K : (z + .035 * sin(x * 2.1)) / K; return .0165 * (1 - pow(abs(sin(ph * PI)), 1.35) * 1.0) * (near ? ss(-.01, .02, m) : 1); };
    const rows = round(2 * RD / (g.d * .9)); for (let j = 0; j <= rows; j++) { const z = -RD + 2 * RD * j / rows, w = sqrt(max(0, RD * RD - z * z)), m = max(1, round(2 * w / g.d)); for (let i = 0; i <= m; i++) { const x = -w + 2 * w * i / m; let in_ = false; for (const s of ST) if (hyp(x - s[0], z - s[1]) < s[2] * .78) in_ = true; if (in_) continue; const e = .004, h = hgt(x, z), hx = (hgt(x + e, z) - hgt(x - e, z)) / (2 * e), hz = (hgt(x, z + e) - hgt(x, z - e)) / (2 * e); let a = atan2(z, x) / TAU; a -= floor(a); g.put([x, h, z], norm([-hx, 1, -hz]), h < .0045 ? dark(SAND, .80) : SAND, 1 + a * 249, MATTE); } }
    g.set(0, LACQ, () => { g.lathe([[RD - .02, 0, lSUMI], [RD - .02, .045, mGOLD], [RD, .05, lSUMI], [RD + .055, .05, mGOLD], [RD + .07, .045, lSUMI], [RD + .07, -.075, lSUMI]].reverse().map((p, i, A) => [p[0], p[1], A[min(A.length - 1, i + 1)][2]]), { K: 120 }); });
    // cut stones
    reseed(31); const t = (1 + sqrt(5)) / 2, V0 = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm), F0 = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (const s of ST) { const vs = V0.map(v => { const k = rr(.82, 1.22); return [s[0] + v[0] * s[2] * k, max(-.02, v[1] * s[3] * 1.35 * k + s[3] * .35), s[1] + v[2] * s[2] * k]; }), c0 = mixc(hex(0x4A5363), hex(0x6C7788), R()); for (const f of F0) g.facet(vs[f[0]], vs[f[1]], vs[f[2]], (p, e, q) => e ? lift(c0, .42) : mixc(dark(c0, .72), lift(c0, .22), clamp(q[1] * .5 + .5, 0, 1)), { aux: 0, out: [s[0], s[3] * .3, s[1]] });
      g.surf((u, v) => { const a = u * TAU, r = s[2] * (1.02 + .06 * sin(a * 3 + s[0] * 9) + .10 * (1 - v)); return [s[0] + r * cos(a) * mix(1, .80, v), .045 * sin(v * PI / 2), s[1] + r * sin(a) * mix(1, .80, v)]; }, { wrap: true, K: 40, KV: 4, flip: true, aux: 0, col: (u, v) => fract(u * 60 + floor(v * 5) * .5) < .3 ? hex(0x86A83C) : hex(0x5C8130) }); }
    // rake, head at the rim of its sweep
    g.set(255, MATTE, () => { g.at([T(.72, .02, 0)], () => { g.box(0, .055, 0, .30, .018, .020, HINOKI, { edge: lift(HINOKI, .5) }); for (let k = 0; k < 10; k++) g.box(-.28 + k * .0622, .018, 0, .010, .024, .010, WOOD, { edge: HINOKI }); g.cone([0, .06, 0], [.30, .52, -.42], .017, .017, { col: (u, v) => v > .96 ? mGOLD : fract(v * 9) < .03 ? WOOD : HINOKI, KV: 20 }); }); });
  }

  /* =====================================================================
     12 · Mizuhiki, plum-blossom knot: five paper cords, one line. aux = where along the cord
     ===================================================================== */
  function mizuhiki(g) {
    const c = t => { const f = t * TAU, r = .60 + .36 * cos(5 * f + PI); return [r * sin(2 * f), r * cos(2 * f), .085 * sin(5 * f + PI)]; }, cols = [SHU, PAPER, GOLD, PAPER, SHU];
    for (let k = 0; k < 5; k++) { const off = (k - 2) * .041; g.tube(t => { const u = t % 1, p = c(u), a = c(u - .0015), b = c(u + .0015), dx = b[0] - a[0], dy = b[1] - a[1], l = hyp(dx, dy) || 1; return [p[0] - dy / l * off, p[1] + dx / l * off, p[2]]; }, .0205, { seg: 420, KV: 420, up: [0, 0, 1], fix: true, col: (u, v) => { const tw = fract(v * 190 + u); return k === 2 ? (tw < .2 ? dark(GOLD, .75) : mGOLD) : tw < .16 ? dark(cols[k], .74) : cols[k]; }, aux: (u, v) => 1 + v * 253, mat: k === 2 ? METAL : LACQ }); }
  }

  /* =====================================================================
     13 · Kendama. aux: 0 the ken · 1–200 string, from ken to ball · 201 the ball
     ===================================================================== */
  function kendama(g) {
    const W1 = hex(0xE9C48C), W2 = hex(0xC99A5E), gr = (u, v) => sin(v * 26 + 3 * sin(u * TAU * 2)) > .84 ? W2 : W1;
    g.set(0, LACQ, () => {
      g.turn([[.012, .90], [.030, .80], [.052, .62], [.070, .40], [.075, .28]].reverse(), { col: gr, k: 16 }); g.lathe([[0, .895], [.013, .90], [.0, .915]], { col: W1 });
      g.turn([[.200, -.94], [.190, -.90], [.105, -.80], [.078, -.62], [.072, -.40], [.080, -.18], [.085, .04]], { col: (u, v) => gr(u, v), k: 30 }); g.lathe([[0, -.90], [.150, -.915], [.186, -.945], [.200, -.94]], { col: dark(W1, .72) });
      for (const y of [-.60, -.565]) g.lathe([[.0805, y], [.0805, y + .014]], { col: lSHU });
      // cross-piece, axis x: big cup right, small cup left
      g.at([T(0, .16, 0), RZ(-PI / 2)], () => { g.turn([[.255, .44], [.250, .405], [.175, .30], [.115, .16], [.105, 0], [.110, -.16], [.155, -.29], [.205, -.385], [.210, -.41]].reverse(), { col: (u, v) => gr(u, v * 1.7), k: 40 }); g.turn([[0, .325], [.10, .335], [.19, .375], [.240, .435], [.255, .44]].reverse(), { col: lSHU, k: 14 }); g.turn([[.210, -.41], [.198, -.405], [.15, -.355], [.08, -.325], [0, -.318]].reverse().map(p => p), { col: INDIGO, k: 12 }); g.lathe([[.118, -.05], [.118, .05]], { col: mGOLD }); });
    });
    const B = .245; g.set(201, LACQ, () => { g.surf((u, v) => { const t = u * TAU, e = mix(-PI / 2 + .24, PI / 2 - .10, v), k = cos(e); return [B * k * cos(t), B * sin(e), B * k * sin(t)]; }, { wrap: true, K: 48, KV: 24, n: (u, v) => { const t = u * TAU, e = mix(-PI / 2 + .24, PI / 2 - .10, v), k = cos(e); return [k * cos(t), sin(e), k * sin(t)]; }, col: (u, v) => abs(v - .52) < .020 ? mGOLD : abs(v - .52) < .055 ? tag(PAPER, LACQ) : lSHU }); g.lathe([[.030, .10], [.052, -.10], [.058, -.236]].reverse(), { col: [.05, .03, .02] }); });
    for (let i = 0, m = 900; i < m; i++) for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + i * .35; g.put([.0085 * cos(a), i / m, .0085 * sin(a)], [cos(a), 0, sin(a)], (i >> 2) % 3 ? PAPER : SHU, 1 + 199 * i / m, MATTE); }
  }

  /* =====================================================================
     14 · Maneki-neko. aux: 0 body · 1 head · 2 raised paw · 3 bell · 4 coin
     ===================================================================== */
  function maneki(g, m) {
    const WH = tag(hex(0xFBF8F2), LACQ), BK = tag(hex(0x23232A), LACQ), OR = tag(hex(0xE58A2B), LACQ), patch = (x, y, z, s) => s;
    g.at([T(0, -.46, 0)], () => { g.surf((u, v) => { const t = u * TAU, e = (v - .5) * PI, k = cos(e), lo = .47 + .08 * ss(.2, -.6, sin(e)); return [lo * k * cos(t), .52 * sin(e) + .02, .42 * k * sin(t)]; }, { wrap: true, K: 48, KV: 30, v: [.10, .97], flip: true, col: (u, v, p) => p[0] < -.20 && p[1] > -.02 && p[2] < .28 - p[0] * .1 && p[2] > -.5 ? (p[0] < -.33 || p[2] < 0 ? BK : WH) : p[0] > .30 && p[1] < -.10 && p[2] < .15 ? OR : WH }); });
    // feet
    for (const s of [-1, 1]) { g.ball(s * .25, -.875, .30, .145, .105, .20, { col: WH, aux: 0 }); for (const q of [-.045, .045]) g.tube(t => [s * .25 + q, -.90 + .075 * t, .488 - .035 * t * t], .007, { col: SUMI, aux: 0, seg: 4, KV: 4 }); }
    // head
    const HX = .505, HY = .40, HZ = .40, hy = .34; g.set(1, LACQ, () => {
      g.surf((u, v) => { const t = u * TAU, e = (v - .5) * PI, k = cos(e); return [HX * k * cos(t), hy + HY * sin(e), HZ * k * sin(t)]; }, { wrap: true, K: 60, KV: 34, v: [.004, .996], n: (u, v) => { const t = u * TAU, e = (v - .5) * PI, k = cos(e); return norm([k * cos(t) / HX, sin(e) / HY, k * sin(t) / HZ]); }, col: (u, v, p) => { const x = p[0], y = p[1] - hy, X = abs(x), fr = p[2] > 0;
        if (fr) { const ex = X - .185, ey = y - .045, el = hyp(ex, ey * .92); if (el < .078) { if (hyp(ex + .026, ey - .028) < .021) return tag([1, 1, 1], GLOW); return abs(ex) < .020 && abs(ey) < .060 || el < .026 ? lSUMI : tag(mixc(GOLD, [.55, .85, .25], .35), GLOW); } if (el < .094) return lSUMI; if (hyp(x, (y + .055) * 1.35) < .034 && y > -.082) return tag(hex(0xF07A86), LACQ); const ms = abs(hyp(X - .058, y + .092) - .058); if (ms < .0085 && y < -.092) return lSUMI; if (abs(x) < .006 && y < -.075 && y > -.10) return lSUMI; if (hyp(X - .315, (y + .075) * 1.25) < .055) return tag(hex(0xF6A9A0), LACQ); for (const q of [-1, 0, 1]) if (X > .26 && X < .47 && abs(y + .035 - q * .050 - (X - .26) * q * .22) < .0060) return lSUMI; if (y > .16 && X > .10 && X < .27 && abs(y - .185 - .06 * (X - .1)) < .013) return lSUMI; }
        if (x > .13 && y > .16 - .4 * (x - .13) && p[2] > -.25) return OR; if (x < -.20 && y > .10 && p[2] < .30) return BK; return WH; } });
      for (const s of [-1, 1]) { const A = [s * .155, hy + .345, .10], Bq = [s * .455, hy + .165, .06], C = [s * .405, hy + .60, .02], D = [s * .30, hy + .22, -.16], out = [s * .30, hy + .2, -.02]; const c = s > 0 ? OR : BK; g.facet(A, Bq, C, (p, e) => { const u = abs(p[0] - s * .345) * 1.2 + (p[1] - hy - .28) * .42; return e ? c : u < .125 && p[1] < hy + .52 ? tag(hex(0xF07A86), LACQ) : c; }, { out }); g.facet(Bq, D, C, c, { out }); g.facet(D, A, C, c, { out }); }
    });
    // collar, bell
    g.at([T(0, -.035, .02), RX(PI / 2 - .10)], () => g.tube(t => [.385 * cos(t * TAU), .335 * sin(t * TAU), 0], .040, { up: [0, 0, 1], fix: true, col: (u, v) => abs(fract(v * 26) - .5) < .12 ? mGOLD : lSHU, mat: LACQ, aux: 0, KV: 90 }));
    g.set(3, METAL, () => { g.ball(0, -.125, .375, .078, .078, .078, { col: (u, v, p) => abs(p[1] + .125) < .010 ? dark(GOLD, .45) : p[1] < -.15 && abs(p[0]) < .009 ? SUMI : GOLD }); });
    // coin held to the chest
    const w = m && m.fuku; g.at([T(.085, -.50, .455), RX(-.10), RZ(-.14)], () => { const L = []; for (let i = 0; i < 80; i++) { const t = i / 80 * TAU; L.push([.150 * cos(t), .245 * sin(t)]); } g.plate([L], -.022, .022, { mat: METAL, aux: 4, edge: PGOLD, col: (x, y) => { const r = hyp(x / .150, y / .245); if (r > .86 && r < .90) return dark(GOLD, .5); if (w && abs(x) < .092 && abs(y) < .092) { const px = floor((x / .184 + .5) * w.w), py = floor((.5 - y / .184) * w.h); if (w.d[py * w.w + px] > 127) return lDSHU; } if (abs(y) > .12 && fract(y * 30) < .22 && r < .80) return dark(GOLD, .62); return GOLD; } }); });
    const arm = (P, r, a) => g.tube(t => spline(P, t), r, { col: WH, mat: LACQ, aux: a, seg: 24, KV: 24 });
    arm([[.40, -.30, .16], [.42, -.46, .30], [.30, -.55, .44]], t => .098 - .008 * t, 0); g.ball(.265, -.565, .475, .098, .092, .085, { col: WH, aux: 0 });
    // the paw that beckons
    arm([[-.40, -.36, .12], [-.555, -.12, .17], [-.575, .16, .20], [-.545, .36, .22]], t => .112 - .012 * t, 2); g.ball(-.535, .425, .235, .122, .118, .110, { col: (u, v, p) => { const x = p[0] + .535, y = p[1] - .425; if (p[2] > .27) { if (hyp(x, (y + .02) * 1.1) < .040) return tag(hex(0xF07A86), LACQ); for (const q of [-1, 0, 1]) if (hyp(x - q * .050, y - .055 + abs(q) * .016) < .019) return tag(hex(0xF07A86), LACQ); } return WH; }, aux: 2 });
    // tail, cushion
    g.tube(t => spline([[.30, -.80, -.30], [.52, -.78, -.34], [.62, -.60, -.30], [.56, -.45, -.26]], t), t => .070, { col: (u, v) => v > .6 ? OR : WH, mat: LACQ, aux: 0, seg: 24, KV: 24 });
    g.set(0, LACQ, () => { g.at([T(0, -1.03, .02)], () => { g.lathe([[0, -.055], [.66, -.055], [.70, -.03], [.70, .02], [.66, .045], [.40, .06]], { col: (u, v, p) => abs(fract(u * 16) - .5) < .03 ? mGOLD : lSHU, K: 60 }); g.lathe([[.703, -.012], [.703, .002]], { col: mGOLD, K: 60 }); }); });
  }

  /* =====================================================================
     15 · The name, cut from a high-resolution raster row by row. aux = place along the word, 255 the accent
     ===================================================================== */
  function wordmark(g, m) {
    const w = m.word, s = 2 / w.w, Dp = .052, acc = (x, y) => x > w.box[0] && x < w.box[2] && y < w.box[3], on = (x, y) => x >= 0 && y >= 0 && x < w.w && y < w.h && w.d[(y | 0) * w.w + (x | 0)] > 127, col = (x, y, e) => acc(x, y) ? lSHU : tag(e ? [1, 1, 1] : PAPER, LACQ), ax = (x, y) => acc(x, y) ? 255 : clamp(x / w.w * 250, 0, 250);
    const rows = round(w.h * s / (g.d * .9));
    for (let j = 0; j < rows; j++) { const y = (j + .5) / rows * w.h; let x = 0; while (x < w.w) { while (x < w.w && !on(x, y)) x++; if (x >= w.w) break; const a = x; while (x < w.w && on(x, y)) x++; const b = x, k = max(1, round((b - a) * s / g.d)); for (let i = 0; i <= k; i++) { const X = mix(a, b, i / k), xm = (a + b) / 2, P = [(X - w.w / 2) * s, (w.h / 2 - y) * s], e = i === 0 || i === k; g.put([P[0], P[1], Dp], [0, 0, 1], col(xm, y, e), ax(xm, y)); g.put([P[0], P[1], -Dp], [0, 0, -1], col(xm, y), ax(xm, y)); if (e) for (let z = 1, q = round(2 * Dp / g.d); z < q; z++) g.put([P[0], P[1], -Dp + 2 * Dp * z / q], [i ? 1 : -1, 0, 0], col(xm, y), ax(xm, y)); } } }
    const cols = round(2 / g.d); for (let i = 0; i < cols; i++) { const x = (i + .5) / cols * w.w; let y = 0; while (y < w.h) { while (y < w.h && !on(x, y)) y++; if (y >= w.h) break; const a = y; while (y < w.h && on(x, y)) y++; for (const [Y, n] of [[a, 1], [y, -1]]) for (let z = 0, q = round(2 * Dp / g.d); z <= q; z++) { const ym = (a + y) / 2; g.put([(x - w.w / 2) * s, (w.h / 2 - Y) * s, -Dp + 2 * Dp * z / q], [0, n, 0], col(x, ym, z === 0 || z === q), ax(x, ym)); } } }
  }

  /* 16 · One percent, then all of it: a disc in golden-angle order. aux = radius */
  function dot1(g) { const n = round(PI / (g.d * g.d * .87)), ga = PI * (3 - sqrt(5)); for (let i = 0; i < n; i++) { const r = sqrt((i + .5) / n), t = i * ga; g.put([r * cos(t), r * sin(t), 0], [0, 0, 1], SHU, r * 250, MATTE); } }

  /* =====================================================================
     Beside the road. aux 1 = the part that turns
     ===================================================================== */
  function lamp(g) { // andon: paper, lacquer, a flame
    g.box(0, .05, 0, .34, .05, .34, lSUMI, { edge: mGOLD }); g.box(0, 1.72, 0, .36, .045, .36, lSUMI, { edge: mGOLD }); g.box(0, 1.82, 0, .16, .05, .16, lSHU, { edge: mGOLD, no: 'd' });
    for (const x of [-1, 1]) for (const z of [-1, 1]) g.box(x * .27, .88, z * .27, .030, .80, .030, lSUMI, { no: 'ud' });
    for (let k = 0; k < 4; k++) g.at([RY(k * PI / 2)], () => { g.quad([-.235, .42, .255], [.47, 0, 0], [0, 1.24, 0], [0, 0, 1], (s, t) => abs(fract(t * 4 + .5) - .5) < .035 || abs(s - .5) < .03 ? lSUMI : tag(mixc([1, .62, .26], [1, .90, .66], 1 - abs(t - .45) * 1.6), GLOW)); g.box(0, .40, .27, .25, .020, .02, lSUMI, { no: 'lrb' }); });
  }
  function wagasa(g) { // an oil-paper parasol, open
    const n = 32, f = r => .30 * (1 - pow(r, 1.25)); g.set(1, LACQ, () => {
      for (let k = 0; k < 2; k++) g.surf((u, r) => { const t = u * TAU, fold = .012 * r * cos(t * n); return [r * sin(t), f(r) + fold - k * .02, r * cos(t)]; }, { wrap: true, v: [.05, 1], K: 128, KV: 20, flip: !k, col: (u, r) => { const s = abs(fract(u * n) - .5); if (r > .965) return mGOLD; if (s > .43) return k ? HINOKI : lSUMI; if (r < .16) return lSUMI; if (r > .56 && r < .76) return PAPER; if (r > .54 && r < .78) return mGOLD; return lSHU; } });
      g.lathe([[.06, .27], [.055, .36], [.02, .40], [0, .41]], { col: mGOLD }); g.cone([0, .28, 0], [0, -.95, 0], .020, .020, { col: (u, v) => v > .80 ? lSHU : HINOKI }); });
  }
  function wheel(g) { // kazaguruma, a paper windmill on a stick
    g.set(1, LACQ, () => { for (let k = 0; k < 8; k++) g.at([RZ(k * PI / 4)], () => { const c = k % 2 ? tag(PAPER, LACQ) : lSHU, b = k % 2 ? mGOLD : lSUMI; for (const [z, q] of [[0, 1], [-.012, -1]]) for (let j = 0, m = round(.92 / g.d); j <= m; j++) { const r = .06 + .92 * j / m, w = .37 * r * (r < .66 ? 1 : 1 - (r - .66) * 1.5), a = max(1, round(w / g.d)); for (let i = 0; i <= a; i++) { const y = w * i / a; g.put([r, y, z + .20 * y], [0, -.42 * q, q], i === 0 || j === m || i === a ? mGOLD : i / a > .72 ? b : c); } } }); g.ball(0, 0, .04, .07, .07, .05, { col: GOLD, mat: METAL }); });
    g.set(0, LACQ, () => { g.cone([0, .06, -.05], [0, -1.7, -.05], .022, .026, { col: lSUMI }); });
  }
  function gate(g) { // a chinowa: the great twisted ring you walk through to start clean
    const cs = [tag([1, .52, .22], GLOW), tag(PAPER, LACQ), lSHU]; g.aux = 1;
    for (let k = 0; k < 3; k++) g.tube(t => { const a = t * TAU, b = t * TAU * 48 + k * TAU / 3, r = 1 + .0062 * cos(b); return [r * cos(a), r * sin(a), .0062 * sin(b)]; }, .0066, { seg: 620, KV: 620, up: [0, 0, 1], fix: true, col: cs[k] });
    for (let k = 0; k < 12; k++) g.at([RZ(k * TAU / 12)], () => { g.at([T(1, 0, 0), RX(PI / 2)], () => g.lathe([[.014, -.030], [.020, -.026], [.020, .026], [.014, .030]], { col: k % 3 ? mGOLD : lSUMI, K: 20 })); });
  }

  const recipes = { kabuto, kumiko, ogi, kitsune, pagoda, karakuri, ryu, katana, taiko, shinkansen, garden, mizuhiki, kendama, maneki, wordmark, sun: dot1 }, props = { lamp, wagasa, wheel, gate };
  // spacing found for the full field, so a form is laid once instead of searched for
  const KNOWN = { kabuto: .00989, kumiko: .01266, ogi: .00373, kitsune: .00587, pagoda: .01108, karakuri: .0105, ryu: .00685, katana: .00318, taiko: .00796, shinkansen: .00725, garden: .00718, mizuhiki: .00662, kendama: .00464, maneki: .00828, wordmark: .00428, sun: .00432 };

  /* find the lattice spacing that uses exactly the beads we have, then lay them */
  function build(name, n, masks) {
    const make = recipes[name] || props[name], K0 = KNOWN[name]; let d = K0 ? K0 * sqrt(196608 / n) : .016 * sqrt(131072 / n), g;
    for (let k = 0; k < 7; k++) { reseed(5); g = Kit(n, d); make(g, masks || {}); const f = g.total / n; if (f <= 1.0001 && f > .955) break; d *= sqrt(f / .982); }
    const m = g.n, pos = new Float32Array(n * 4), nrm = new Uint8Array(n * 4), col = new Uint8Array(n * 4), id = new Uint32Array(n); reseed(3);
    for (let i = 0; i < n; i++) id[i] = i < m ? i : R() * m | 0; for (let i = n - 1; i > 0; i--) { const j = R() * (i + 1) | 0, t = id[i]; id[i] = id[j]; id[j] = t; } // any prefix is a fair sample
    for (let i = 0; i < n; i++) { const j = id[i], a = j * 3, k = i * 4; pos[k] = g.P[a]; pos[k + 1] = g.P[a + 1]; pos[k + 2] = g.P[a + 2]; pos[k + 3] = 1; for (let q = 0; q < 3; q++) { nrm[k + q] = clamp(round(g.Q[a + q] * 127 + 128), 0, 255); col[k + q] = clamp(g.C[a + q], 0, 1) * 255; } nrm[k + 3] = g.X[j * 2]; col[k + 3] = g.X[j * 2 + 1]; }
    return { pos, nrm, col, d, m };
  }
  return { build, WHEELS, names: Object.keys(recipes), props: Object.keys(props) };
}
