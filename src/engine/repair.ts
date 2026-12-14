/** Loading saved data: structural repair, then drop any code this build does not know, so an old or damaged record cannot break a screen. */
import { repair as shape } from './encounter.ts';
import { FINDINGS, PATHWAYS } from './findings.ts';
import { MEASURES } from './measures.ts';
import { DX } from './diagnosis.ts';
import { LEADS, type Encounter } from './types.ts';

export function repair(raw: unknown): Encounter | null {
  const e = shape(raw); if (!e) return null;
  const f = new Set(FINDINGS.map((x) => x.id)), p = new Set(PATHWAYS.map((x) => x.id)), d = new Map(DX.map((x) => [x.code, x])), m = new Map(MEASURES.map((x) => [x.code, x])), ld = new Set<string>(LEADS);
  e.findings = Object.fromEntries(Object.entries(e.findings).filter(([k]) => f.has(k))) as Encounter['findings'];
  e.complaints = e.complaints.filter((c) => p.has(c));
  e.measurements = e.measurements.filter((x) => m.get(x.code)?.units.includes(x.unit));
  e.dx.items = e.dx.items.filter((x) => d.has(x.code));
  e.ecgs = e.ecgs.map((g) => { const h = { ...g, leads: Object.fromEntries(Object.entries(g.leads).filter(([l]) => ld.has(l))) }; if (h.rhythm && d.get(h.rhythm)?.comp !== 'rhythm') delete h.rhythm; return h; });
  return e;
}
