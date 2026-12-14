import { SCHEMA_VERSION, type Echo, type Ecg, type Encounter, type Tri } from './types.ts';
import { uid } from './measures.ts';

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
/** Saved data may be damaged or come from an older build. Keep what is well-formed, drop what is not, never crash. */
export function repair(raw: unknown): Encounter | null {
  if (!isObj(raw) || typeof raw['id'] !== 'string') return null; const base = newEncounter(); const e: Record<string, unknown> = { ...base };
  const OPT: Record<string, 'number' | 'string'> = { age: 'number', heightCm: 'number', weightKg: 'number', sex: 'string', weightSource: 'string', stability: 'string', onsetAt: 'string', pci: 'string' };
  for (const [k, v] of Object.entries(raw)) { const b = (base as unknown as Record<string, unknown>)[k]; if (b === undefined || v === null || v === undefined) { const t = OPT[k]; if (b === undefined && t && typeof v === t && (t === 'string' || Number.isFinite(v))) e[k] = v; continue; } if (Array.isArray(b) ? Array.isArray(v) : isObj(b) ? isObj(v) : typeof b === typeof v) e[k] = v; }
  const r = e as unknown as Encounter; const ok = (x: unknown, ...keys: string[]) => isObj(x) && keys.every((k) => typeof x[k] === 'string');
  r.measurements = r.measurements.filter((m) => ok(m, 'id', 'code', 'at', 'unit') && typeof m.value === 'number' && Number.isFinite(m.value));
  r.ecgs = r.ecgs.filter((g) => ok(g, 'id', 'at')).map((g) => ({ ...newEcg(), ...g, leads: isObj(g.leads) ? Object.fromEntries(Object.entries(g.leads).filter(([, o]) => isObj(o) && Array.isArray(o['tags']))) : {} }));
  r.echos = r.echos.filter((x) => ok(x, 'id', 'at')); r.findings = Object.fromEntries(Object.entries(r.findings).filter(([, f]) => ok(f, 's'))) as Encounter['findings'];
  r.dx = isObj(r.dx) ? { ...base.dx, ...r.dx } : base.dx; if (!Array.isArray(r.dx.items)) r.dx.items = []; r.dx.items = r.dx.items.filter((x) => ok(x, 'code', 'certainty'));
  for (const k of ['complaints', 'planSel', 'scoreOff'] as const) if (Array.isArray(r[k])) (r as unknown as Record<string, unknown[]>)[k] = (r[k] as unknown[]).filter((x) => typeof x === 'string');
  if (typeof r.updatedAt !== 'string' || Number.isNaN(Date.parse(r.updatedAt))) r.updatedAt = base.updatedAt; return r;
}
export function newEncounter(alias = '', demo = false): Encounter {
  const now = new Date().toISOString();
  return {
    schema: SCHEMA_VERSION, id: uid('e'), alias, demo, createdAt: now, updatedAt: now, location: '',
    complaints: [], cc: '', hpi: '', opqrst: {}, allergies: '', meds: '', o2: '',
    findings: {}, otherFindings: '', measurements: [], ecgs: [], echos: [],
    dx: { items: [], other: '' }, dismissed: [], calc: {}, scores: [], mgmt: '', pending: '', plan: '', events: [], overrides: {}, planSel: [], scoreOff: [],
  };
}
/** Choosing the state that is already selected clears it back to "not assessed". */
export function setFinding(enc: Encounter, id: string, s: Tri | null): Encounter {
  const findings = { ...enc.findings };
  if (s === null || findings[id]?.s === s) delete findings[id];
  else findings[id] = { s, at: new Date().toISOString() };
  return { ...enc, findings };
}
export const newEcg = (): Ecg => ({ id: uid('g'), at: new Date().toISOString(), speed: 25, calib: '', quality: '', leads: {} });
export const newEcho = (): Echo => ({ id: uid('h'), at: new Date().toISOString(), kind: 'formal' });
export const is = (enc: Encounter, id: string): boolean => enc.findings[id]?.s === 'present';
export const not = (enc: Encounter, id: string): boolean => enc.findings[id]?.s === 'absent';
export const any = (enc: Encounter, ids: string[]): string[] => ids.filter((i) => is(enc, i));
const byTime = <T extends { at: string }>(xs: T[]): T[] => [...xs].reverse().sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
export const lastEcg = (enc: Encounter): Ecg | undefined => byTime(enc.ecgs)[0];
export const lastEcho = (enc: Encounter): Echo | undefined => byTime(enc.echos)[0];
export const echosByTime = (enc: Encounter): Echo[] => byTime(enc.echos);
export const ecgsByTime = (enc: Encounter): Ecg[] => byTime(enc.ecgs);
export function lvefNow(enc: Encounter): { value: number; echo: Echo } | undefined {
  const e = byTime(enc.echos).find((x) => x.lvef !== undefined);
  return e ? { value: e.lvef as number, echo: e } : undefined;
}
/** Lowest LVEF recorded on an echo that is OLDER than the current one. */
export function lvefPriorLowest(enc: Encounter): number | undefined {
  const xs = byTime(enc.echos).filter((x) => x.lvef !== undefined);
  const older = xs.slice(1).map((x) => x.lvef as number);
  return older.length ? Math.min(...older) : undefined;
}
