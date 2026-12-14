/**
 * ECG photo to lines. Pure arithmetic on pixels: nothing here stores, sends or logs anything.
 * Steps: straighten the boxed area, find the printed grid (the ruler), flatten residual curl, separate ink from grid, follow each row.
 */
export interface Img { w: number; h: number; data: Uint8ClampedArray | Uint8Array }
export type Pt = [number, number];
/** Top-left, top-right, bottom-right, bottom-left, in image pixels. */
export type Quad = [Pt, Pt, Pt, Pt];
/** Working resolution: 8 pixels per millimetre, so 1 pixel is 5 ms at 25 mm/s and 0.0125 mV at 10 mm/mV. */
export const PX = 8;

export function homography(s: Quad, d: Quad): Float64Array {
  const A: number[][] = []; for (let i = 0; i < 4; i++) { const [x, y] = s[i]!, [u, v] = d[i]!; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); }
  for (let c = 0; c < 8; c++) { let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r]![c]!) > Math.abs(A[p]![c]!)) p = r; [A[c], A[p]] = [A[p]!, A[c]!]; const pv = A[c]![c]! || 1e-12; for (let k = c; k < 9; k++) A[c]![k]! /= pv; for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r]![c]!; if (f) for (let k = c; k < 9; k++) A[r]![k]! -= f * A[c]![k]!; } }
  return Float64Array.from([...A.map((r) => r[8]!), 1]);
}
export function apply(H: Float64Array, x: number, y: number): Pt { const w = H[6]! * x + H[7]! * y + 1; return [(H[0]! * x + H[1]! * y + H[2]!) / w, (H[3]! * x + H[4]! * y + H[5]!) / w]; }

type Shift = { dx: (x: number, y: number) => number; dy: (x: number, y: number) => number } | null;
export function warp(img: Img, quad: Quad, W: number, H: number, shift: Shift = null): Img {
  const M = homography([[0, 0], [W, 0], [W, H], [0, H]], quad); const out = new Uint8ClampedArray(W * H * 4); const { w, h, data: S } = img;
  for (let y = 0; y < H; y++) { let sx = 0, sy = 0, sx1 = 0, sy1 = 0;
    for (let x = 0; x < W; x++) {
      if (shift) { const r = x % 16; if (r === 0) { sx = x ? sx1 : shift.dx(x, y); sy = x ? sy1 : shift.dy(x, y); sx1 = shift.dx(x + 16, y); sy1 = shift.dy(x + 16, y); } }
      const f16 = shift ? (x % 16) / 16 : 0; const X = x + (shift ? sx + (sx1 - sx) * f16 : 0), Y = y + (shift ? sy + (sy1 - sy) * f16 : 0);
      const q = M[6]! * X + M[7]! * Y + 1; let u = (M[0]! * X + M[1]! * Y + M[2]!) / q - 0.5, v = (M[3]! * X + M[4]! * Y + M[5]!) / q - 0.5; u = u < 0 ? 0 : u > w - 1.001 ? w - 1.001 : u; v = v < 0 ? 0 : v > h - 1.001 ? h - 1.001 : v;
      const iu = u | 0, iv = v | 0, fu = u - iu, fv = v - iv, a = (iv * w + iu) * 4, b = a + w * 4, o = (y * W + x) * 4; const w00 = (1 - fu) * (1 - fv), w10 = fu * (1 - fv), w01 = (1 - fu) * fv, w11 = fu * fv;
      out[o] = S[a]! * w00 + S[a + 4]! * w10 + S[b]! * w01 + S[b + 4]! * w11; out[o + 1] = S[a + 1]! * w00 + S[a + 5]! * w10 + S[b + 1]! * w01 + S[b + 5]! * w11; out[o + 2] = S[a + 2]! * w00 + S[a + 6]! * w10 + S[b + 2]! * w01 + S[b + 6]! * w11; out[o + 3] = 255;
    } }
  return { w: W, h: H, data: out };
}
/** 0 = paper, 1 = black. 'ink' uses the brightest colour channel, where a coloured grid vanishes; 'grid' uses the darkest, where it stands out. Local paper brightness is divided out, which removes shadows. */
export function darkness(img: Img, mode: 'ink' | 'grid', block: number): Float32Array {
  const { w, h, data } = img, N = w * h; const v = new Float32Array(N); for (let i = 0, o = 0; i < N; i++, o += 4) { const r = data[o]!, g = data[o + 1]!, b = data[o + 2]!; v[i] = mode === 'ink' ? Math.max(r, g, b) : Math.min(r, g, b); }
  const bw = Math.ceil(w / block), bh = Math.ceil(h / block); let bg = new Float32Array(bw * bh); const hist = new Uint32Array(256); const pct = mode === 'ink' ? 0.8 : 0.85;
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) { hist.fill(0); let n = 0; for (let y = by * block; y < Math.min(h, (by + 1) * block); y += 2) for (let x = bx * block; x < Math.min(w, (bx + 1) * block); x++) { const k = v[y * w + x]! | 0; hist[k] = hist[k]! + 1; n++; } let c = 0, k = 0; for (; k < 255; k++) { c += hist[k]!; if (c >= n * pct) break; } bg[by * bw + bx] = k; }
  for (let pass = 0; pass < 2; pass++) { const t = new Float32Array(bg.length); for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { let s = 0, n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < bw && Y < bh) { s += bg[Y * bw + X]!; n++; } } t[y * bw + x] = s / n; } bg = t; }
  const out = new Float32Array(N); for (let y = 0; y < h; y++) { const gy = Math.max(0, Math.min(bh - 1.001, (y + 0.5) / block - 0.5)), y0 = gy | 0, fy = gy - y0, y1 = Math.min(bh - 1, y0 + 1); for (let x = 0; x < w; x++) { const gx = Math.max(0, Math.min(bw - 1.001, (x + 0.5) / block - 0.5)), x0 = gx | 0, fx = gx - x0, x1 = Math.min(bw - 1, x0 + 1); const B = (bg[y0 * bw + x0]! * (1 - fx) + bg[y0 * bw + x1]! * fx) * (1 - fy) + (bg[y1 * bw + x0]! * (1 - fx) + bg[y1 * bw + x1]! * fx) * fy; const d = 1 - v[y * w + x]! / Math.max(24, B); out[y * w + x] = d < 0 ? 0 : d; } }
  return out;
}
/** Grid spacing along one axis. Scores every plausible box length in mm by the strength of the 1 mm and 5 mm line pattern. */
function gridAxis(d: Float32Array, w: number, h: number, axis: 'x' | 'y', lo: number, hi: number, prior: number, sd: number): { mm: number; conf: number } {
  const L = axis === 'x' ? w : h, O = axis === 'x' ? h : w, K = 8; const kMax = Math.min(L * 0.46, hi * 1.02), kMin = 2, dk = 0.5; const nk = Math.floor((kMax - kMin) / dk) + 1; const A = new Float64Array(nk);
  for (let s = 0; s < K; s++) {
    const o0 = Math.floor((O * s) / K), o1 = Math.floor((O * (s + 1)) / K); const p = new Float64Array(L); for (let o = o0; o < o1; o++) for (let l = 0; l < L; l++) { const v = axis === 'x' ? d[o * w + l]! : d[l * w + o]!; p[l] = p[l]! + (v > 0.4 ? 0.1 : v); }
    const hp = new Float64Array(L), R = Math.max(6, Math.round(L / lo * 6)); let sum = 0; const cs = new Float64Array(L + 1); for (let l = 0; l < L; l++) { sum += p[l]!; cs[l + 1] = sum; } for (let l = 0; l < L; l++) { const a = Math.max(0, l - R), b = Math.min(L, l + R + 1); hp[l] = (p[l]! / (o1 - o0) - (cs[b]! - cs[a]!) / (b - a) / (o1 - o0)) * (0.5 - 0.5 * Math.cos((2 * Math.PI * (l + 0.5)) / L)); }
    for (let i = 0; i < nk; i++) { const om = (2 * Math.PI * (kMin + i * dk)) / L; const c1 = Math.cos(om), s1 = Math.sin(om); let c = 1, sn = 0, re = 0, im = 0; for (let l = 0; l < L; l++) { re += hp[l]! * c; im += hp[l]! * sn; const t = c * c1 - sn * s1; sn = sn * c1 + c * s1; c = t; } A[i] = A[i]! + Math.hypot(re, im) / L; }
  }
  const at = (k: number) => { const i = (k - kMin) / dk; if (i < 0 || i >= nk - 1) return 0; const j = i | 0, f = i - j; return A[j]! * (1 - f) + A[j + 1]! * f; };
  let best = 0, bs = -1e9; const all: number[] = [];
  for (let m = lo; m <= hi; m += 0.1) { const f = m / 5; const s = at(f) + at(2 * f) + at(3 * f) + at(4 * f) + 2 * at(5 * f) - 0.6 * (at(1.5 * f) + at(2.5 * f) + at(3.5 * f) + at(4.5 * f)); all.push(s); const sc = s * Math.exp(-0.5 * (Math.log(m / prior) / sd) ** 2); if (sc > bs) { bs = sc; best = m; } }
  // Refine on the raw line strength, without the prior.
  let rb = best, rs = -1; for (let m = best * 0.985; m <= best * 1.015; m += best * 0.0004) { const f = m / 5; const s = at(f) ** 2 + at(2 * f) ** 2 + at(3 * f) ** 2 + at(4 * f) ** 2 + 3 * at(5 * f) ** 2; if (s > rs) { rs = s; rb = m; } }
  const sorted = [...all].sort((a, b) => a - b); const mad = sorted[Math.floor(sorted.length * 0.84)]! - sorted[Math.floor(sorted.length * 0.5)]!; const top = all[Math.round((best - lo) / 0.1)]!; return { mm: rb, conf: (top - sorted[Math.floor(sorted.length * 0.5)]!) / (mad || 1e-9) };
}
export interface Grid { wmm: number; hmm: number; conf: number }
/** How many millimetres wide and tall the boxed area is, read from the printed grid. */
export function findGrid(img: Img, quad: Quad, expectW = 250): Grid {
  const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]); const qw = (dist(quad[0], quad[1]) + dist(quad[3], quad[2])) / 2, qh = (dist(quad[0], quad[3]) + dist(quad[1], quad[2])) / 2; const W = Math.round(Math.min(2000, Math.max(1200, qw))), H = Math.max(120, Math.round((W * qh) / qw));
  const im = warp(img, quad, W, H), d = darkness(im, 'grid', Math.round(W / 60)); const x = gridAxis(d, W, H, 'x', expectW * 0.5, expectW * 1.5, expectW, 0.18); const yp = (x.mm * H) / W; const y = gridAxis(d, W, H, 'y', yp * 0.8, yp * 1.25, yp, 0.08);
  return { wmm: x.mm, hmm: y.mm, conf: Math.min(x.conf, y.conf) };
}
/** Straightens what four corners cannot: curl and small corner errors, using the grid's own lines as the reference. */
function gridShift(im: Img): Shift {
  const { w, h } = im; const g = darkness(im, 'grid', PX * 5), k = darkness(im, 'ink', PX * 3); const T = PX * 20, ST = PX * 10, P = PX * 5; const pts: { x: number; y: number; px: number; py: number; wx: number; wy: number; ix: number; iy: number }[] = [];
  for (let y0 = 0, iy = 0; y0 + T <= h; y0 += ST, iy++) for (let x0 = 0, ix = 0; x0 + T <= w; x0 += ST, ix++) {
    const cx = new Float64Array(P), cy = new Float64Array(P), nx = new Float64Array(P), ny = new Float64Array(P); for (let y = y0; y < y0 + T; y++) for (let x = x0; x < x0 + T; x++) { const i = y * w + x; if (k[i]! > 0.35) continue; const v = Math.min(0.4, g[i]!); const a = x % P, b = y % P; cx[a] = cx[a]! + v; nx[a] = nx[a]! + 1; cy[b] = cy[b]! + v; ny[b] = ny[b]! + 1; }
    const ph = (c: Float64Array, n: Float64Array) => { let re = 0, im2 = 0; for (let i = 0; i < P; i++) { const v = c[i]! / Math.max(1, n[i]!); re += v * Math.cos((2 * Math.PI * i) / P); im2 += v * Math.sin((2 * Math.PI * i) / P); } return [Math.atan2(im2, re), Math.hypot(re, im2)] as const; }; const a = ph(cx, nx), b = ph(cy, ny); pts.push({ x: (x0 + T / 2) / w - 0.5, y: (y0 + T / 2) / h - 0.5, px: a[0], py: b[0], wx: a[1], wy: b[1], ix, iy });
  }
  if (pts.length < 20) return null;
  /** Unwrap the phase from tile to tile, strongest tiles first, so a tilt of several grid boxes is followed rather than folded back. */
  const unwrap = (key: 'px' | 'py', wk: 'wx' | 'wy'): Float64Array | null => {
    const nxT = Math.max(...pts.map((p) => p.ix)) + 1, nyT = Math.max(...pts.map((p) => p.iy)) + 1; const at = new Int32Array(nxT * nyT).fill(-1); pts.forEach((p, i) => { at[p.iy * nxT + p.ix] = i; });
    const ws = pts.map((p) => p[wk]).sort((a, b) => a - b); const floor = ws[Math.floor(ws.length * 0.5)]! * 0.35; const U = new Float64Array(pts.length).fill(NaN); let start = 0; pts.forEach((p, i) => { if (p[wk] > pts[start]![wk]) start = i; });
    U[start] = pts[start]![key]; const heap: [number, number][] = [[pts[start]![wk], start]]; const wrap = (d: number) => Math.atan2(Math.sin(d), Math.cos(d));
    while (heap.length) { heap.sort((a, b) => a[0] - b[0]); const [, c] = heap.pop()!; const pc = pts[c]!; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = pc.ix + dx!, Y = pc.iy + dy!; if (X < 0 || Y < 0 || X >= nxT || Y >= nyT) continue; const n = at[Y * nxT + X]!; if (n < 0 || !Number.isNaN(U[n]!) || pts[n]![wk] < floor) continue; U[n] = U[c]! + wrap(pts[n]![key] - pc[key]); heap.push([Math.min(pts[n]![wk], pc[wk]), n]); } }
    return U;
  };
  const fit = (key: 'px' | 'py', wk: 'wx' | 'wy') => {
    const U = unwrap(key, wk)!; const idx = pts.map((_, i) => i).filter((i) => !Number.isNaN(U[i]!)); if (idx.length < 12) return (_x: number, _y: number) => 0; const mean = idx.reduce((a, i) => a + U[i]!, 0) / idx.length; const B = (x: number, y: number) => [1, x, y, x * x, x * y, y * y, x * x * x, x * x * y]; const n = 8; let co = new Array<number>(n).fill(0); let wt = idx.map((i) => pts[i]![wk]);
    for (let it = 0; it < 3; it++) { const M: number[][] = Array.from({ length: n }, () => new Array<number>(n + 1).fill(0)); idx.forEach((i, j) => { const p = pts[i]!; const b = B(p.x, p.y); const d = U[i]! - mean; for (let r = 0; r < n; r++) { for (let q = 0; q < n; q++) M[r]![q]! += wt[j]! * b[r]! * b[q]!; M[r]![n]! += wt[j]! * b[r]! * d; } }); for (let r = 0; r < n; r++) M[r]![r]! += 1e-6; for (let q = 0; q < n; q++) { const pv = M[q]![q]!; for (let z = q; z <= n; z++) M[q]![z]! /= pv; for (let r = 0; r < n; r++) if (r !== q) { const f = M[r]![q]!; for (let z = q; z <= n; z++) M[r]![z]! -= f * M[q]![z]!; } } co = M.map((r) => r[n]!); wt = idx.map((i) => { const p = pts[i]!; const b = B(p.x, p.y); const e = U[i]! - mean - b.reduce((a, v, q) => a + v * co[q]!, 0); return p[wk] / (1 + (e / 0.25) ** 2); }); }
    return (x: number, y: number) => { const b = B(x / w - 0.5, y / h - 0.5); let v = 0; for (let i = 0; i < n; i++) v += b[i]! * co[i]!; const lim = 2 * Math.PI * 6; return (Math.max(-lim, Math.min(lim, v)) * P) / (2 * Math.PI); };
  };
  return { dx: fit('px', 'wx'), dy: fit('py', 'wy') };
}
export function flatten(img: Img, quad: Quad, g: Grid): Img {
  const W = Math.round(g.wmm * PX), H = Math.round(g.hmm * PX); let im = warp(img, quad, W, H); const s1 = gridShift(im); if (!s1) return im; im = warp(img, quad, W, H, s1); const s2 = gridShift(im); if (!s2) return im;
  return warp(img, quad, W, H, { dx: (x, y) => s1.dx(x, y) + s2.dx(x, y), dy: (x, y) => s1.dy(x, y) + s2.dy(x, y) });
}
export type Layout = '3x4+1' | '3x4' | '6x2' | '6x2+1' | '3x4+3' | '12x1';
export const NROWS: Record<Layout, number> = { '3x4': 3, '3x4+1': 4, '6x2': 6, '6x2+1': 7, '3x4+3': 6, '12x1': 12 };
export interface Trace { base: number; /** height of the line above `base`, in mm; NaN where no line was found */ y: Float32Array; /** vertical extent of ink in the column, mm */ run: Float32Array; cover: number }
export interface Lines { w: number; h: number; rows: Trace[]; spacing: number; inkOk: number; thick: number }

/** Ink score per pixel, 0 to 1. */
export function inkMap(im: Img): { s: Float32Array; contrast: number } {
  const d = darkness(im, 'ink', PX * 3); const hist = new Uint32Array(512); for (let i = 0; i < d.length; i++) { const k = Math.min(511, (d[i]! * 512) | 0); hist[k] = hist[k]! + 1; }
  const q = (f: number) => { let c = 0; for (let k = 511; k >= 0; k--) { c += hist[k]!; if (c >= d.length * f) return k / 512; } return 0; }; const hi = q(0.006), mid = q(0.2); const thr = Math.max(0.12, mid + (hi - mid) * 0.5); const half = Math.max(0.04, (hi - mid) * 0.22);
  const s = new Float32Array(d.length); for (let i = 0; i < d.length; i++) { const v = (d[i]! - thr + half) / (2 * half); s[i] = v < 0 ? 0 : v > 1 ? 1 : v; } return { s, contrast: hi - mid };
}
/** Finds the baseline of each row from the long flat stretches of thin line. */
export function findRows(s: Float32Array, w: number, h: number, n: number): { base: number[]; spacing: number; score: number } {
  const hist = new Float64Array(h), maxRun = PX * 1.1; for (let x = 0; x < w; x++) { let t = -1; for (let y = 0; y <= h; y++) { const on = y < h && s[y * w + x]! > 0.5; if (on && t < 0) t = y; if (!on && t >= 0) { if (y - t <= maxRun && y - t >= 2) { const c = (t + y - 1) >> 1; hist[c] = hist[c]! + 1; } t = -1; } } }
  const sm = new Float64Array(h), sg = PX * 0.9, R = Math.ceil(sg * 3); for (let y = 0; y < h; y++) { let a = 0; for (let k = -R; k <= R; k++) { const Y = y + k; if (Y >= 0 && Y < h) a += hist[Y]! * Math.exp(-0.5 * (k / sg) ** 2); } sm[y] = a / w; }
  let best = { base: [] as number[], spacing: h / n, score: -1 }; for (let d = (h / n) * 0.72; d <= (h / n) * 1.16; d += PX * 0.5) for (let y0 = d * 0.15; y0 + d * (n - 1) < h - d * 0.08; y0 += PX * 0.5) { const b: number[] = []; let sum = 0, mn = 1e9; for (let i = 0; i < n; i++) { const c = y0 + i * d; let m = -1, my = c; for (let y = Math.max(0, Math.floor(c - d * 0.2)); y <= Math.min(h - 1, c + d * 0.2); y++) { const v = sm[y]! * (1 - 0.35 * (Math.abs(y - c) / (d * 0.2)) ** 2); if (v > m) { m = v; my = y; } } b.push(my); sum += m; mn = Math.min(mn, m); } const sc = sum / n + mn; if (sc > best.score) best = { base: b, spacing: d, score: sc }; }
  return best;
}
/** Follows one row from left to right along the darkest continuous path, then measures the ink column by column. */
export function follow(s: Float32Array, w: number, h: number, base: number, up: number, down: number): Trace {
  const y0 = Math.max(0, Math.round(base - up)), y1 = Math.min(h - 1, Math.round(base + down)), n = y1 - y0 + 1; const lam = 0.006; let cost = new Float32Array(n), nx = new Float32Array(n); const bp = new Int16Array(n * w); const idx = new Int16Array(n); const pull = Float32Array.from({ length: n }, (_, i) => { const z = y0 + i - base; return 0.22 * (z / (z < 0 ? up : down)) ** 2; });
  for (let x = 0; x < w; x++) { for (let i = 0; i < n; i++) idx[i] = i; for (let i = 1; i < n; i++) if (cost[i - 1]! + lam < cost[i]!) { cost[i] = cost[i - 1]! + lam; idx[i] = idx[i - 1]!; } for (let i = n - 2; i >= 0; i--) if (cost[i + 1]! + lam < cost[i]!) { cost[i] = cost[i + 1]! + lam; idx[i] = idx[i + 1]!; } for (let i = 0; i < n; i++) { nx[i] = cost[i]! + (1 - s[(y0 + i) * w + x]!) + pull[i]!; bp[x * n + i] = idx[i]!; } [cost, nx] = [nx, cost]; }
  let bi = 0; for (let i = 1; i < n; i++) if (cost[i]! < cost[bi]!) bi = i; const path = new Int16Array(w); for (let x = w - 1; x >= 0; x--) { path[x] = bi; bi = bp[x * n + bi]!; }
  const top = new Float32Array(w).fill(NaN), bot = new Float32Array(w).fill(NaN); let pt = NaN, pb = NaN; const on = (x: number, y: number) => y >= y0 && y <= y1 && s[y * w + x]! > 0.42;
  for (let x = 0; x < w; x++) { let y = y0 + path[x]!; if (!on(x, y)) { let f = -1; for (let k = 1; k <= 3 && f < 0; k++) { if (on(x, y - k)) f = y - k; else if (on(x, y + k)) f = y + k; } if (f < 0 && !Number.isNaN(pt)) { for (let z = Math.max(y0, Math.floor(pt) - 2); z <= Math.min(y1, pb + 2); z++) if (on(x, z)) { f = z; break; } } if (f < 0) { pt = pb = NaN; continue; } y = f; } let t = y, b = y; while (on(x, t - 1)) t--; while (on(x, b + 1)) b++; top[x] = t; bot[x] = b + 1; pt = t; pb = b; }
  const runs: number[] = []; let seen = 0; for (let x = 0; x < w; x++) if (!Number.isNaN(top[x]!)) { seen++; runs.push(bot[x]! - top[x]!); } runs.sort((a, b) => a - b); const th = runs.length ? runs[Math.floor(runs.length * 0.3)]! : 3;
  const y = new Float32Array(w).fill(NaN), run = new Float32Array(w); const mids: number[] = []; for (let x = 0; x < w; x++) if (bot[x]! - top[x]! <= th * 1.6) mids.push((top[x]! + bot[x]!) / 2); mids.sort((a, b) => a - b); const B = mids.length ? mids[mids.length >> 1]! : base;
  // Local baseline: the running median of the thin stretches, about 1 s wide.
  const loc = new Float32Array(w); const HW = PX * 14; let last = B; for (let x = 0; x < w; x += 8) { const a: number[] = []; for (let z = Math.max(0, x - HW); z < Math.min(w, x + HW); z += 2) if (bot[z]! - top[z]! <= th * 1.6) a.push((top[z]! + bot[z]!) / 2); if (a.length > 10) { a.sort((p, q) => p - q); last = a[a.length >> 1]!; } for (let z = x; z < Math.min(w, x + 8); z++) loc[z] = last; }
  for (let x = 0; x < w; x++) { if (Number.isNaN(top[x]!)) continue; const t = top[x]!, b = bot[x]!; run[x] = (b - t) / PX; const L = b - t; let v: number; if (L <= th * 1.6) v = (t + b) / 2; else v = loc[x]! - t >= b - loc[x]! ? t + th / 2 : b - th / 2; y[x] = (B - v) / PX; }
  return { base: B, y, run, cover: seen / w };
}
export function extract(im: Img, layout: Layout): Lines {
  const { s, contrast } = inkMap(im); const { w, h } = im; const n = NROWS[layout]; const r = findRows(s, w, h, n); const rows = r.base.map((b, i) => follow(s, w, h, b, i ? (b - r.base[i - 1]!) * 0.92 : Math.max(b, r.spacing), i < n - 1 ? (r.base[i + 1]! - b) * 0.92 : Math.max(h - b, r.spacing)));
  return { w, h, rows, spacing: r.spacing / PX, inkOk: contrast, thick: 0 };
}
