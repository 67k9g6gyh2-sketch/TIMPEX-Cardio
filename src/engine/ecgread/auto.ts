/**
 * Hands-free reading: find the printed grid in the photo, work out which way up it is, straighten it,
 * find the rows, the calibration pulse (speed and gain), the lead area and the layout, then measure.
 * Every guess is checked: lead II must equal I + III, or the next guess is tried. Pixels only; nothing leaves the device.
 */
import { PX, darkness, extract, findGrid, flatten, follow, homography, apply, inkMap, type Img, type Layout, type Lines, type Pt, type Quad } from './image.ts';
import { measure, type EcgRead } from './measure.ts';

const med = (a: number[]) => { const b = a.filter((x) => Number.isFinite(x)).sort((x, y) => x - y); return b.length ? b[b.length >> 1]! : NaN; };
export interface AutoInfo { found: 'grid' | 'whole'; turn: 0 | 90 | 180 | 270; layout: Layout; speed: 25 | 50; gain: 5 | 10 | 20; pulse: boolean; rows: number; tried: number }
export interface AutoResult { read: EcgRead; flat: Img; lines: Lines; quad: Quad; box: Quad; info: AutoInfo }

function shrink(img: Img, maxD: number): { im: Img; f: number } {
  const f = Math.max(1, Math.ceil(Math.max(img.w, img.h) / maxD)); const w = Math.floor(img.w / f), h = Math.floor(img.h / f); const o = new Uint8ClampedArray(w * h * 4); const S = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let r = 0, g = 0, b = 0; for (let j = 0; j < f; j++) { let q = ((y * f + j) * img.w + x * f) * 4; for (let i = 0; i < f; i++, q += 4) { r += S[q]!; g += S[q + 1]!; b += S[q + 2]!; } } const n = f * f, k = (y * w + x) * 4; o[k] = r / n; o[k + 1] = g / n; o[k + 2] = b / n; o[k + 3] = 255; }
  return { im: { w, h, data: o }, f };
}
/** Is this tile printed grid? Grid repeats in both directions with about the same spacing; text, traces and backgrounds do not. */
function tileGrid(d: Float32Array, w: number, x0: number, y0: number, T: number): boolean {
  const px = new Float64Array(T), py = new Float64Array(T); let s = 0, s2 = 0;
  for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { let v = d[(y0 + j) * w + x0 + i]!; if (v > 0.35) v = 0.08; px[i] = px[i]! + v; py[j] = py[j]! + v; s += v; s2 += v * v; }
  const n = T * T, vr = s2 / n - (s / n) ** 2; if (vr < 2e-4) return false;
  const per = (p: Float64Array) => { const m = p.reduce((a, b) => a + b, 0) / T; const q = Array.from(p, (v) => v - m); const z = q.reduce((a, v) => a + v * v, 0) || 1e-9; let best = 0, bl = 0; const r = (l: number) => { let a = 0; for (let i = 0; i + l < T; i++) a += q[i]! * q[i + l]!; return (a / z) * (T / (T - l)); }; const rs = Array.from({ length: (T >> 1) + 2 }, (_, l) => (l < 2 ? 1 : r(l))); for (let l = 3; l <= T >> 1; l++) if (rs[l]! > rs[l - 1]! && rs[l]! >= rs[l + 1]! && rs[l]! > best) { best = rs[l]!; bl = l; } return { best, bl }; };
  const a = per(px), b = per(py); if (a.best < 0.22 || b.best < 0.22 || !a.bl || !b.bl) return false; const k = a.bl / b.bl; return (k > 0.7 && k < 1.43) || (k > 3.5 && k < 7) || (k > 1 / 7 && k < 1 / 3.5);
}
/** Corners of the gridded area, in full-size pixels. Null if no clear grid. */
export function findPaper(img: Img): Quad | null {
  const { im, f } = shrink(img, 800); const d = darkness(im, 'grid', 24); const T = 40; const cw = Math.floor(im.w / T), ch = Math.floor(im.h / T); if (cw < 4 || ch < 3) return null;
  let m = new Uint8Array(cw * ch); for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) m[j * cw + i] = tileGrid(d, im.w, i * T, j * T, T) ? 1 : 0;
  for (let it = 0; it < 2; it++) { const n2 = m.slice(); for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) { if (m[j * cw + i]) continue; let c = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a!, y = j + b!; if (x >= 0 && y >= 0 && x < cw && y < ch && m[y * cw + x]) c++; } if (c >= 3) n2[j * cw + i] = 1; } m = n2; }
  const lab = new Int32Array(cw * ch).fill(-1); let best: number[] = []; for (let s = 0; s < cw * ch; s++) { if (!m[s] || lab[s]! >= 0) continue; const st = [s], comp: number[] = []; lab[s] = s; while (st.length) { const q = st.pop()!; comp.push(q); const x = q % cw, y = (q / cw) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a!, Y = y + b!; if (X < 0 || Y < 0 || X >= cw || Y >= ch) continue; const k = Y * cw + X; if (m[k] && lab[k]! < 0) { lab[k] = s; st.push(k); } } } if (comp.length > best.length) best = comp; }
  if (best.length < Math.max(12, cw * ch * 0.08)) return null;
  // Fit a straight line to each edge of the gridded area (outermost tile per row or column), ignoring tiles that were missed, then intersect.
  const inC = new Uint8Array(cw * ch); for (const q of best) inC[q] = 1; const top: Pt[] = [], bot: Pt[] = [], lef: Pt[] = [], rig: Pt[] = [];
  for (let i = 0; i < cw; i++) { let a = -1, z = -1; for (let j = 0; j < ch; j++) if (inC[j * cw + i]) { if (a < 0) a = j; z = j; } if (a >= 0) { top.push([(i + 0.5) * T, a * T]); bot.push([(i + 0.5) * T, (z + 1) * T]); } }
  for (let j = 0; j < ch; j++) { let a = -1, z = -1; for (let i = 0; i < cw; i++) if (inC[j * cw + i]) { if (a < 0) a = i; z = i; } if (a >= 0) { lef.push([a * T, (j + 0.5) * T]); rig.push([(z + 1) * T, (j + 0.5) * T]); } }
  /** Line v = m*u + c through points (u, v), trimming points that fall inward (missed tiles). out = +1 if outward is larger v. */
  const fit = (P: [number, number][], out: number): [number, number] | null => { let use = P.slice(); let m = 0, c = 0; for (let it = 0; it < 4; it++) { if (use.length < 3) return null; const n = use.length; let su = 0, sv = 0, suu = 0, suv = 0; for (const [u, v] of use) { su += u; sv += v; suu += u * u; suv += u * v; } const d = n * suu - su * su; m = d ? (n * suv - su * sv) / d : 0; c = (sv - m * su) / n; use = P.filter(([u, v]) => (v - (m * u + c)) * out > -T * 0.9); } return [m, c]; };
  const ft = fit(top.map(([x, y]) => [x, y]), -1), fb = fit(bot.map(([x, y]) => [x, y]), 1), fl = fit(lef.map(([x, y]) => [y, x]), -1), fr = fit(rig.map(([x, y]) => [y, x]), 1); if (!ft || !fb || !fl || !fr) return null;
  // Edges sit inside the outermost tiles; move each line outward by most of a tile so the whole tracing is inside.
  const pad = T * 0.7; ft[1] -= pad; fb[1] += pad; fl[1] -= pad; fr[1] += pad;
  // y = mt x + ct (top/bottom); x = ml y + cl (left/right)
  const meet = (h: [number, number], v: [number, number]): Pt => { const y = (h[0] * v[1] + h[1]) / (1 - h[0] * v[0]); return [(v[0] * y + v[1]) * f, y * f]; };
  const quad: Quad = [meet(ft, fl), meet(ft, fr), meet(fb, fr), meet(fb, fl)]; const ok = quad.every(([x, y]) => x > -img.w * 0.1 && y > -img.h * 0.1 && x < img.w * 1.1 && y < img.h * 1.1); if (!ok) return null;
  return quad.map(([x, y]) => [Math.max(0, Math.min(img.w - 1, x)), Math.max(0, Math.min(img.h - 1, y))]) as Quad;
}
/** Baselines of the trace rows in a straightened image: rows of long, thin, flat line. */
function rowLines(s: Float32Array, w: number, h: number): number[] {
  const hist = new Float64Array(h), maxRun = PX * 1.1; for (let x = 0; x < w; x++) { let t = -1; for (let y = 0; y <= h; y++) { const on = y < h && s[y * w + x]! > 0.5; if (on && t < 0) t = y; if (!on && t >= 0) { if (y - t <= maxRun && y - t >= 2) { const c = (t + y - 1) >> 1; hist[c] = hist[c]! + 1; } t = -1; } } }
  const sm = new Float64Array(h), sg = PX * 1.2, R = Math.ceil(sg * 3); for (let y = 0; y < h; y++) { let a = 0; for (let k = -R; k <= R; k++) { const Y = y + k; if (Y >= 0 && Y < h) a += hist[Y]! * Math.exp(-0.5 * (k / sg) ** 2); } sm[y] = a / w; }
  const top = Math.max(...sm); const pk: number[] = []; const D = PX * 9; for (let y = 1; y < h - 1; y++) { if (sm[y]! < 0.3 * top) continue; let ok = true; for (let z = Math.max(0, y - D); z <= Math.min(h - 1, y + D); z++) if (sm[z]! > sm[y]! || (sm[z] === sm[y] && z < y)) { ok = false; break; } if (ok) pk.push(y); }
  return pk;
}
interface Row { base: number; a: number; b: number; pulse?: { fall: number; h: number; wmm: number } }
function rowInfo(s: Float32Array, w: number, h: number, bases: number[]): Row[] {
  return bases.map((b, i) => { const up = Math.min(PX * 26, i ? (b - bases[i - 1]!) * 0.92 : PX * 26), dn = i < bases.length - 1 ? (bases[i + 1]! - b) * 0.5 : PX * 14; const t = follow(s, w, h, b, up, dn); const W = PX * 5; const on = new Float64Array(w + 1); for (let x = 0; x < w; x++) on[x + 1] = on[x]! + (Number.isNaN(t.y[x]!) ? 0 : 1);
    let a = -1, z = -1; for (let x = 0; x + W <= w; x++) if (on[x + W]! - on[x]! > W * 0.7) { if (a < 0) a = x; z = x + W; } const row: Row = { base: t.base, a, b: z }; if (a < 0) return row;
    // Calibration pulse: a flat-topped step near the start of the row.
    // Try each rise near the start: a real pulse leaves a flat baseline, steps up 3.5–25 mm, stays flat 3.5–12 mm, and steps back down.
    const y = t.y; const flatBefore = (x: number) => { for (let z = x - PX; z < x - 1; z++) if (z >= 0 && !Number.isNaN(y[z]!) && Math.abs(y[z]!) >= 1.5) return false; return true; };
    for (let xr = Math.max(1, a - PX * 3); xr < Math.min(w, a + PX * 28) && !row.pulse; xr++) { if (!(y[xr]! > 2.5) || y[xr - 1]! > 2.5 || !flatBefore(xr)) continue; let xf = -1; for (let x = xr + PX; x < Math.min(w, xr + PX * 14); x++) if (!(y[x]! > 1.5)) { xf = x; break; } if (xf < 0) continue;
      const top: number[] = []; for (let x = xr + 4; x < xf - 4; x++) top.push(y[x]!); const hh = med(top), wmm = (xf - xr) / PX; const flat = top.filter((v) => Math.abs(v - hh) < 0.8).length / Math.max(1, top.length); if (hh >= 3.5 && hh <= 25 && wmm >= 3.5 && wmm <= 12 && flat > 0.75) row.pulse = { fall: xf, h: hh, wmm }; }
    return row; });
}
export const AUTO_EIN = 0.35;
/** Columns and rows that carry printed grid, in a straightened image: [x0, y0, x1, y1]. */
function gridBounds(im: Img): [number, number, number, number] | null {
  const { w, h } = im; const g = darkness(im, 'grid', PX * 5), k = darkness(im, 'ink', PX * 3); const col = new Float64Array(w), row = new Float64Array(h), cn = new Float64Array(w), rn = new Float64Array(h);
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const i = y * w + x; if (k[i]! > 0.3) continue; const v = Math.min(0.3, g[i]!); col[x] = col[x]! + v; cn[x] = cn[x]! + 1; row[y] = row[y]! + v; rn[y] = rn[y]! + 1; }
  const span = (a: Float64Array, n: Float64Array, L: number): [number, number] | null => { const v: number[] = []; const R = PX * 3; for (let i = 0; i < L; i++) { let s = 0, c = 0; for (let j = Math.max(0, i - R); j <= Math.min(L - 1, i + R); j++) { s += a[j]!; c += n[j]!; } v.push(c ? s / c : 0); } const ref = med(v.slice(Math.floor(L * 0.3), Math.ceil(L * 0.7))); if (!(ref > 0.01)) return null; let lo = Math.floor(L / 2), hi = lo; while (lo > 0 && v[lo - 1]! > ref * 0.35) lo--; while (hi < L - 1 && v[hi + 1]! > ref * 0.35) hi++; return [Math.max(0, lo - PX), Math.min(L, hi + PX)]; };
  const cx = span(col, cn, w), cy = span(row, rn, h); if (!cx || !cy || cx[1] - cx[0] < PX * 100 || cy[1] - cy[0] < PX * 40) return null; return [cx[0], cy[0], cx[1], cy[1]];
}
const LAYOUTS: Record<number, Layout[]> = { 3: ['3x4'], 4: ['3x4+1'], 6: ['6x2', '3x4+3'], 7: ['6x2+1'], 12: ['12x1'] };
function crop(im: Img, x0: number, y0: number, x1: number, y1: number): Img { const w = x1 - x0, h = y1 - y0, o = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) o.set(im.data.subarray(((y + y0) * im.w + x0) * 4, ((y + y0) * im.w + x1) * 4), y * w * 4); return { w, h, data: o }; }
/** One way up: straighten, find rows, pulse and lead area, try the layouts that fit the row count. */
function attempt(img: Img, q: Quad, force?: { layout?: Layout; speed?: 25 | 50; gain?: 5 | 10 | 20 }): (AutoResult & { score: number }) | null {
  const g = findGrid(img, q, 275); const flat0 = flatten(img, q, g);
  // Trim to where the printed grid really is: a loose outline lets the table or the paper's edge in, and an edge looks like a row of tracing.
  const gb = gridBounds(flat0); if (!gb) return null; const flat = crop(flat0, gb[0], gb[1], gb[2], gb[3]); const { s } = inkMap(flat); const { w, h } = flat;
  let rows = rowInfo(s, w, h, rowLines(s, w, h)).filter((r) => r.a >= 0 && r.b - r.a > PX * 40); if (rows.length < 3) return null;
  const longest = Math.max(...rows.map((r) => r.b - r.a)); rows = rows.filter((r) => r.b - r.a > longest * 0.6); const n = rows.length; const lays = force?.layout ? [force.layout] : LAYOUTS[n]; if (!lays) return null;
  const ps = rows.map((r) => r.pulse).filter((p): p is NonNullable<Row['pulse']> => !!p); const pulse = ps.length >= Math.min(2, n) ? { fall: med(ps.map((p) => p.fall)), h: med(ps.map((p) => p.h)), wmm: med(ps.map((p) => p.wmm)) } : null;
  const gain: 5 | 10 | 20 = force?.gain ?? (pulse ? (pulse.h < 7.5 ? 5 : pulse.h > 15 ? 20 : 10) : 10); const speed: 25 | 50 = force?.speed ?? (pulse && pulse.wmm > 7.5 ? 50 : 25);
  const right = med(rows.map((r) => r.b)), start = med(rows.map((r) => r.a)), page = PX * 250; let left: number;
  if (pulse) left = right - page >= pulse.fall - PX && right - page <= pulse.fall + PX * 6 ? right - page : pulse.fall; else left = Math.abs(right - start - page) <= PX * 8 || right - start > page ? right - page : start;
  left = Math.max(0, Math.round(left)); const R = Math.min(w, Math.round(right)); const bs = rows.map((r) => r.base).sort((a, b) => a - b); const sp = n > 1 ? med(bs.slice(1).map((v, i) => v - bs[i]!)) : PX * 25; const top = Math.max(0, Math.round(bs[0]! - 0.75 * sp)), bot = Math.min(h, Math.round(bs[n - 1]! + 0.75 * sp));
  if (R - left < PX * 100) return null; const c = crop(flat, left, top, R, bot);
  let best: (AutoResult & { score: number }) | null = null; const H = homography([[0, 0], [flat0.w, 0], [flat0.w, flat0.h], [0, flat0.h]], q); const box = [[left, top], [R, top], [R, bot], [left, bot]].map(([x, y]) => apply(H, x! + gb[0], y! + gb[1])) as Quad;
  for (const layout of lays) { const lines = extract(c, layout); const read = measure(lines, layout, speed, gain, { wmm: (R - left) / PX, hmm: (bot - top) / PX, conf: g.conf }); if (!pulse) read.warn.unshift(`No calibration pulse found: read at ${speed} mm/s and ${gain} mm/mV. Check the paper.`); if (R - left < page - PX * 10) read.warn.unshift('Part of the tracing may be outside the photo.');
    // Hands-free needs a tighter check than a box the physician placed: the limb leads must add up closely.
    if (read.ok && (read.einthoven ?? 1) > AUTO_EIN) { read.ok = false; read.why.push('The automatic reading did not pass its own check (lead II should equal I + III).'); }
    // Without a calibration pulse the scale is unconfirmed, and a wrong scale stretches every lead alike, which the limb-lead check cannot see.
    if (read.ok && !pulse && ((read.qrs ?? 0) > 200 && (read.rate ?? 0) <= 100 || (read.rate ?? 60) < 30)) { read.ok = false; read.why.push('No calibration pulse to confirm the scale, and the timing came out implausible.'); }
    const score = (read.ok ? 2 - (read.einthoven ?? 1) - 0.04 * read.unread.length : -1 - (read.einthoven ?? 1)) + (pulse ? 0.3 : 0); if (!best || score > best.score) best = { read, flat: c, lines, quad: q, box, score, info: { found: 'grid', turn: 0, layout, speed, gain, pulse: !!pulse, rows: n, tried: 0 } }; }
  return best;
}
/** The whole hands-free reading. Returns the best reading found, or null when nothing ECG-like was found. */
export function autoRead(img: Img, force?: { layout?: Layout; speed?: 25 | 50; gain?: 5 | 10 | 20 }): AutoResult | null {
  const paper = findPaper(img); const inset = Math.round(Math.min(img.w, img.h) * 0.01); const whole: Quad = [[inset, inset], [img.w - inset, inset], [img.w - inset, img.h - inset], [inset, img.h - inset]]; const q = paper ?? whole;
  const L = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]); const sideways = L(q[0], q[3]) + L(q[1], q[2]) > L(q[0], q[1]) + L(q[3], q[2]);
  const all: Record<number, Quad> = { 0: q, 90: [q[3], q[0], q[1], q[2]], 180: [q[2], q[3], q[0], q[1]], 270: [q[1], q[2], q[3], q[0]] };
  const ratio = Math.max(L(q[0], q[1]) + L(q[3], q[2]), L(q[0], q[3]) + L(q[1], q[2])) / Math.max(1, Math.min(L(q[0], q[1]) + L(q[3], q[2]), L(q[0], q[3]) + L(q[1], q[2])));
  // Try the likely ways up first; a nearly square page, or a poor first result, tries all four.
  const order: (0 | 90 | 180 | 270)[] = sideways ? [90, 270, 0, 180] : [0, 180, 90, 270]; const turns: [0 | 90 | 180 | 270, Quad][] = order.map((t) => [t, all[t]!]); const firstTwo = ratio < 1.2 ? 4 : 2;
  let best: (AutoResult & { score: number }) | null = null; let tried = 0;
  for (const [turn, qq] of turns) { if (tried >= firstTwo && best && best.score > 1.4) break; tried++; const r = attempt(img, qq, force); if (r) { r.info.turn = turn; r.info.found = paper ? 'grid' : 'whole'; if (!best || r.score > best.score) best = r; } if (best && best.score > 1.75) break; }
  if (!best && paper) { const r = attempt(img, whole, force); tried++; if (r) { r.info.found = 'whole'; best = r; } }
  if (!best) return null; best.info.tried = tried; const { score: _s, ...out } = best; void _s; return out;
}
