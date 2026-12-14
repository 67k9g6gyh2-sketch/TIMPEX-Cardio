export { PX, NROWS, type Img, type Pt, type Quad, type Layout, type Grid } from './image.ts';
export { ROWS, STD12, type EcgRead, type L12, type LeadRead } from './measure.ts';
import { extract, findGrid, flatten, type Grid, type Img, type Layout, type Lines, type Quad } from './image.ts';
import { measure, type EcgRead } from './measure.ts';
export interface ReadOpts { layout: Layout; speed: 25 | 50; gain: 5 | 10 | 20; wmm?: number }
export function readEcg(img: Img, quad: Quad, o: ReadOpts): { read: EcgRead; flat: Img; lines: Lines } {
  // The printed page is about 250 mm wide whatever the paper speed; speed changes only how many seconds it holds.
  const g0 = findGrid(img, quad, 250); const g: Grid = o.wmm ? { wmm: o.wmm, hmm: (g0.hmm * o.wmm) / g0.wmm, conf: 99 } : g0; const flat = flatten(img, quad, g); const lines = extract(flat, o.layout); return { read: measure(lines, o.layout, o.speed, o.gain, g), flat, lines };
}
export { autoRead, findPaper, AUTO_EIN, type AutoInfo, type AutoResult } from './auto.ts';
