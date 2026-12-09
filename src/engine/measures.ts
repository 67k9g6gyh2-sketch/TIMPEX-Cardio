/** Measurement definitions, strict parsing and range checks. Impossible values are refused; uncommon values are accepted and marked. */
import type { Encounter, Measurement, Source } from './types.ts';

interface Range { min: number; max: number; lo?: number; hi?: number }
export interface MeasDef { code: string; label: string; short: string; units: string[]; range: Record<string, Range>; group: 'vital' | 'lab' | 'hemo' | 'other' }
const d = (code: string, label: string, short: string, group: MeasDef['group'], ranges: Record<string, [number, number, number?, number?]>): MeasDef => ({
  code, label, short, group, units: Object.keys(ranges),
  range: Object.fromEntries(Object.entries(ranges).map(([u, [min, max, lo, hi]]) => [u, { min, max, lo, hi }])),
});

export const MEASURES: MeasDef[] = [
  d('sbp', 'Systolic BP', 'SBP', 'vital', { mmHg: [20, 350, 60, 240] }),
  d('dbp', 'Diastolic BP', 'DBP', 'vital', { mmHg: [5, 250, 30, 140] }),
  d('map', 'MAP, measured (arterial line/monitor)', 'MAP', 'vital', { mmHg: [10, 280, 40, 160] }),
  d('hr', 'Heart rate', 'HR', 'vital', { '/min': [5, 400, 30, 220] }),
  d('rr', 'Respiratory rate', 'RR', 'vital', { '/min': [1, 100, 6, 50] }),
  d('spo2', 'SpO₂', 'SpO₂', 'vital', { '%': [20, 100, 70] }),
  d('temp', 'Temperature', 'T', 'vital', { '°C': [20, 46, 33, 42] }),
  d('fio2', 'FiO₂', 'FiO₂', 'vital', { '%': [21, 100] }),
  d('uo', 'Urine output', 'UO', 'vital', { 'mL/h': [0, 3000, 0, 1000] }),
  d('trop', 'Cardiac troponin', 'Troponin', 'lab', { 'ng/L': [0, 1000000], 'pg/mL': [0, 1000000], 'ng/mL': [0, 1000] }),
  d('ntprobnp', 'NT-proBNP', 'NT-proBNP', 'lab', { 'pg/mL': [0, 500000] }),
  d('bnp', 'BNP', 'BNP', 'lab', { 'pg/mL': [0, 100000] }),
  d('cr', 'Creatinine', 'Crea', 'lab', { 'mg/dL': [0.1, 40, 0.3, 15], 'µmol/L': [9, 3500, 27, 1300] }),
  d('bun', 'BUN', 'BUN', 'lab', { 'mg/dL': [1, 350, 3, 200], 'mmol/L': [0.3, 125, 1, 70] }),
  d('na', 'Sodium', 'Na', 'lab', { 'mmol/L': [80, 210, 110, 170] }),
  d('k', 'Potassium', 'K', 'lab', { 'mmol/L': [1, 13, 2, 8] }),
  d('mg', 'Magnesium', 'Mg', 'lab', { 'mmol/L': [0.1, 8, 0.3, 3], 'mg/dL': [0.2, 20, 0.7, 7] }),
  d('ca', 'Calcium, total', 'Ca', 'lab', { 'mmol/L': [0.5, 6, 1.5, 4], 'mg/dL': [2, 24, 6, 16] }),
  d('lactate', 'Lactate', 'Lactate', 'lab', { 'mmol/L': [0.1, 45, 0.3, 20] }),
  d('hb', 'Hemoglobin', 'Hb', 'lab', { 'g/dL': [1, 28, 4, 20], 'g/L': [10, 280, 40, 200] }),
  d('hct', 'Hematocrit', 'Hct', 'lab', { '%': [4, 80, 12, 60] }),
  d('plt', 'Platelets', 'Plt', 'lab', { '×10⁹/L': [1, 3000, 10, 1000] }),
  d('inr', 'INR', 'INR', 'lab', { '': [0.5, 30, 0.8, 10] }),
  d('aptt', 'aPTT', 'aPTT', 'lab', { s: [10, 400, 18, 180] }),
  d('ddimer', 'D-dimer', 'D-dimer', 'lab', { 'ng/mL FEU': [0, 200000], 'mg/L FEU': [0, 200], 'ng/mL DDU': [0, 100000] }),
  d('cvp', 'CVP / RA pressure', 'CVP', 'hemo', { mmHg: [-10, 60, 0, 35] }),
  d('pasp', 'PA systolic', 'PASP', 'hemo', { mmHg: [5, 200, 10, 120] }),
  d('padp', 'PA diastolic', 'PADP', 'hemo', { mmHg: [0, 120, 2, 60] }),
  d('mpap', 'PA mean', 'mPAP', 'hemo', { mmHg: [4, 150, 8, 80] }),
  d('pawp', 'PA wedge pressure', 'PAWP', 'hemo', { mmHg: [0, 70, 2, 45] }),
  d('co', 'Cardiac output, measured', 'CO', 'hemo', { 'L/min': [0.3, 30, 1.5, 15] }),
  d('weight', 'Daily weight', 'Wt', 'other', { kg: [20, 400, 30, 200] }),
  d('fluidin', 'Fluid intake (shift or 24 h)', 'Intake', 'other', { mL: [0, 30000, 0, 10000] }),
  d('fluidout', 'Fluid output (shift or 24 h)', 'Output', 'other', { mL: [0, 30000, 0, 10000] }),
];
const byCode = new Map(MEASURES.map((m) => [m.code, m]));
export const measDef = (code: string): MeasDef => { const m = byCode.get(code); if (!m) throw new Error('Unknown measurement ' + code); return m; };

export type Parsed = { ok: true; value: number; level: 'ok' | 'uncommon'; msg?: string } | { ok: false; msg: string };

/** Plain decimal numbers only: "1,5", "12abc", "1e3", "" and "NaN" are refused, never guessed. */
export function parseNumber(raw: string): number | null {
  const t = raw.trim();
  if (!/^-?\d{1,7}(\.\d{1,4})?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
export function checkRange(v: number, r: Range, label: string, unit: string): Parsed {
  if (v < r.min || v > r.max) return { ok: false, msg: `${label} ${v} ${unit} is not physiologically possible. Check the value and unit.` };
  if ((r.lo !== undefined && v < r.lo) || (r.hi !== undefined && v > r.hi)) return { ok: true, value: v, level: 'uncommon', msg: `${label} ${v} ${unit} is uncommon. Accepted; please confirm it.` };
  return { ok: true, value: v, level: 'ok' };
}
export function parseMeasure(code: string, raw: string, unit: string): Parsed {
  const def = measDef(code);
  const r = def.range[unit];
  if (!r) return { ok: false, msg: `${def.label}: unit "${unit}" is not supported.` };
  const v = parseNumber(raw);
  if (v === null) return { ok: false, msg: `${def.label}: enter a plain number (for example 1.5).` };
  return checkRange(v, r, def.label, unit);
}
export const AGE: Range = { min: 18, max: 120, hi: 105 };
export const HEIGHT: Range = { min: 90, max: 250, lo: 130, hi: 210 };
export const WEIGHT: Range = { min: 20, max: 400, lo: 30, hi: 200 };
export const LVEF: Range = { min: 5, max: 90, lo: 10, hi: 80 };

export function parseField(raw: string, r: Range, label: string, unit: string): Parsed {
  const v = parseNumber(raw);
  if (v === null) return { ok: false, msg: `${label}: enter a plain number.` };
  if (label === 'Age' && v < 18) return { ok: false, msg: 'TIMPEX Cardio is for adults aged 18 and above.' };
  return checkRange(v, r, label, unit);
}

let seq = 0;
export const uid = (p: string): string => `${p}${Date.now().toString(36)}${(seq++).toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

export function makeMeasurement(code: string, raw: string, unit: string, at: string, source: Source, extra: Partial<Measurement> = {}): { m?: Measurement; error?: string; note?: string } {
  const p = parseMeasure(code, raw, unit);
  if (!p.ok) return { error: p.msg };
  if (Number.isNaN(Date.parse(at))) return { error: 'The time is not valid.' };
  return { m: { id: uid('m'), code, value: p.value, unit, at, source, validity: p.level, ...extra }, note: p.msg };
}

/** Newest first by clinical time. When two carry the same time, the one entered last wins, so a corrected value replaces the typo. */
export function series(enc: Encounter, code: string): Measurement[] {
  return enc.measurements.filter((m) => m.code === code).reverse().sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
export const latest = (enc: Encounter, code: string): Measurement | undefined => series(enc, code)[0];
export const val = (enc: Encounter, code: string): number | undefined => latest(enc, code)?.value;

/** Creatinine in mg/dL, converted from µmol/L when needed (88.4 µmol/L = 1 mg/dL). */
export function creatinineMgDl(enc: Encounter): number | undefined {
  const m = latest(enc, 'cr');
  if (!m) return undefined;
  return m.unit === 'µmol/L' ? m.value / 88.4 : m.value;
}

export interface Trend { code: string; unit: string; last: Measurement; prev?: Measurement; abs?: number; pct?: number; hours?: number; dir?: 'up' | 'down' | 'same'; warning?: string }
const sameUnit = (a: string, b: string) => a === b || (['ng/L', 'pg/mL'].includes(a) && ['ng/L', 'pg/mL'].includes(b));
export function comparable(a: Measurement, b: Measurement): string | null {
  if (!sameUnit(a.unit, b.unit)) return `Units differ (${b.unit} then ${a.unit}); values are not compared.`;
  if (a.code === 'trop') {
    const x = (a.assay ?? '').trim().toLowerCase(), y = (b.assay ?? '').trim().toLowerCase();
    if (!x || !y) return 'Troponin assay is not recorded for both samples; values are not compared.';
    if (x !== y) return 'Different troponin assays; values are not compared.';
  }
  return null;
}
export function trend(enc: Encounter, code: string): Trend | null {
  const s = series(enc, code);
  const last = s[0];
  if (!last) return null;
  const prev = s[1];
  const t: Trend = { code, unit: last.unit, last };
  if (!prev) return t;
  t.prev = prev;
  const w = comparable(last, prev);
  if (w) { t.warning = w; return t; }
  t.abs = round(last.value - prev.value, 3);
  if (prev.value !== 0) t.pct = round(((last.value - prev.value) / Math.abs(prev.value)) * 100, 1);
  t.hours = round((Date.parse(last.at) - Date.parse(prev.at)) / 36e5, 1);
  t.dir = t.abs > 0 ? 'up' : t.abs < 0 ? 'down' : 'same';
  return t;
}
export const round = (n: number, dp: number): number => { const f = 10 ** dp; return Math.round((n + Number.EPSILON) * f) / f; };
export const fmt = (n: number, dp = 1): string => String(round(n, dp));
export const estMap = (sbp: number, dbp: number): number => (sbp + 2 * dbp) / 3;

/** Measured MAP wins only if it is at least as recent as the cuff pressure; otherwise the estimate is used and labelled. */
export function bestMap(enc: Encounter): { value: number; estimated: boolean; at: string } | undefined {
  const m = latest(enc, 'map'), s = latest(enc, 'sbp'), dd = latest(enc, 'dbp');
  const cuffAt = s && dd ? Math.min(Date.parse(s.at), Date.parse(dd.at)) : -Infinity;
  if (m && Date.parse(m.at) >= cuffAt) return { value: m.value, estimated: false, at: m.at };
  if (s && dd && s.value > dd.value) return { value: estMap(s.value, dd.value), estimated: true, at: s.at };
  return m ? { value: m.value, estimated: false, at: m.at } : undefined;
}
