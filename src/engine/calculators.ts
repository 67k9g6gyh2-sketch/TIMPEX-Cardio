/**
 * Calculator engine. Pure functions, no UI.
 * A score with any missing component returns `incomplete` and carries NO total.
 */
import type { Encounter, Settings } from './types.ts';
import { bestMap, checkRange, creatinineMgDl, fmt, parseNumber, round, val } from './measures.ts';
import { is, lastEcg, not } from './encounter.ts';
import { series } from './measures.ts';
import { stAnalysis } from './ecg.ts';
import { shock } from './assess.ts';

export type CalcResult =
  | { status: 'complete'; value: number | string; display: string; interp: string; parts: { label: string; value: string }[]; formula?: string; warn?: string[] }
  | { status: 'incomplete'; missing: string[] }
  | { status: 'invalid'; reason: string };
export interface Opt { v: string; label: string; pts?: number }
export interface CalcInput { id: string; label: string; kind: 'num' | 'choice'; unit?: string; opts?: Opt[]; range?: [number, number]; inherit?: (e: Encounter) => string | undefined; help?: string }
export interface CalcDef {
  id: string; name: string; cat: string; indication: string; applies: string; limits: string[]; refs: string[];
  inputs: CalcInput[]; status: 'active' | 'disabled'; why?: string;
  run: (v: Record<string, string>, s: Settings) => CalcResult;
}

const YN: Opt[] = [{ v: 'yes', label: 'Yes' }, { v: 'no', label: 'No' }];
const num = (id: string, label: string, unit: string, range: [number, number], inherit?: CalcInput['inherit']): CalcInput => ({ id, label, kind: 'num', unit, range, inherit });
const yn = (id: string, label: string, inherit?: CalcInput['inherit'], help?: string): CalcInput => ({ id, label, kind: 'choice', opts: YN, inherit, help });
const tri = (...ids: string[]) => (e: Encounter): string | undefined => ids.some((i) => is(e, i)) ? 'yes' : ids.every((i) => not(e, i)) ? 'no' : undefined;
const S = (n: number | undefined, dp = 2): string | undefined => n === undefined ? undefined : String(round(n, dp));
const age = (e: Encounter) => S(e.age);
const sexI: CalcInput = { id: 'sex', label: 'Sex', kind: 'choice', opts: [{ v: 'male', label: 'Male' }, { v: 'female', label: 'Female' }], inherit: (e) => e.sex };
const ageI = num('age', 'Age', 'years', [18, 120], age);
const m = (code: string) => (e: Encounter): string | undefined => S(val(e, code), 3);
const mapI = num('map', 'MAP', 'mmHg', [10, 280], (e) => S(bestMap(e)?.value, 0));

const std12 = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'] as const;
/** ST deviation from the latest ECG: 'yes' if documented, 'no' only when all 12 leads were read. */
const stDev = (e: Encounter): string | undefined => { const g = lastEcg(e); if (!g) return undefined; const a = stAnalysis(g, e.sex, e.age); if (a.steMet || a.stdLeads.length) return 'yes'; return std12.every((l) => g.leads[l]) && !Object.values(g.leads).some((o) => o!.tags.includes('STE') || o!.tags.includes('STD')) ? 'no' : undefined; };
/** Troponin relative to its own 99th percentile; undefined when the limit was not recorded. */
const tropRatio = (e: Encounter, which: 'first' | 'max'): number | undefined => { const t = series(e, 'trop'); if (!t.length || t.some((x) => x.url99 === undefined)) return undefined; return which === 'first' ? t[t.length - 1]!.value / t[t.length - 1]!.url99! : Math.max(...t.map((x) => x.value / x.url99!)); };
const above = (code: string, f: (v: number) => boolean) => (e: Encounter): string | undefined => { const x = val(e, code); return x === undefined ? undefined : f(x) ? 'yes' : 'no'; };
const bmi = (e: Encounter): number | undefined => e.heightCm && e.weightKg ? e.weightKg / (e.heightCm / 100) ** 2 : undefined;
const any1 = (e: Encounter, ids: string[]): string | undefined => ids.some((i) => is(e, i)) ? 'yes' : ids.every((i) => not(e, i)) ? 'no' : undefined;
/** Validates every input first, so run() functions never see a missing or impossible value. */
export function evaluate(def: CalcDef, v: Record<string, string | undefined>, s: Settings): CalcResult {
  if (def.status === 'disabled') return { status: 'invalid', reason: def.why ?? 'Disabled.' };
  const missing: string[] = [];
  const clean: Record<string, string> = {};
  for (const i of def.inputs) {
    const raw = (v[i.id] ?? '').trim();
    if (raw === '') { missing.push(i.label); continue; }
    if (i.kind === 'num') {
      const n = parseNumber(raw);
      if (n === null) return { status: 'invalid', reason: `${i.label}: enter a plain number.` };
      if (i.range) { const c = checkRange(n, { min: i.range[0], max: i.range[1] }, i.label, i.unit ?? ''); if (!c.ok) return { status: 'invalid', reason: c.msg }; }
    } else if (!i.opts?.some((o) => o.v === raw)) return { status: 'invalid', reason: `${i.label}: invalid option.` };
    clean[i.id] = raw;
  }
  if (missing.length) return { status: 'incomplete', missing };
  return def.run(clean, s);
}
export function inheritedInputs(def: CalcDef, e: Encounter | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (e) for (const i of def.inputs) { const x = i.inherit?.(e); if (x !== undefined && x !== '') out[i.id] = x; }
  return out;
}
const N = (v: Record<string, string>, k: string): number => Number(v[k]);
const Y = (v: Record<string, string>, k: string): number => v[k] === 'yes' ? 1 : 0;
const part = (label: string, value: number | string) => ({ label, value: String(value) });
const ptsOf = (def: { inputs: CalcInput[] }, v: Record<string, string>) => def.inputs.map((i) => ({ i, o: i.opts?.find((o) => o.v === v[i.id]) })).map(({ i, o }) => ({ label: `${i.label}: ${o?.label ?? v[i.id]}`, pts: o?.pts ?? 0 }));
const formula = (display: string, value: number, f: string, interp: string, parts: { label: string; value: string }[], warn: string[] = []): CalcResult => ({ status: 'complete', value, display, interp, parts, formula: f, warn });

const list: CalcDef[] = [];
const def = (d: CalcDef): CalcDef => { list.push(d); return d; };

/* ---------- Acute coronary syndrome ---------- */
const heart: CalcDef = def({
  id: 'heart', name: 'HEART score', cat: 'Acute coronary syndrome', status: 'active',
  indication: 'Adults with undifferentiated chest pain in the ER, to estimate 6-week major adverse cardiac events.',
  applies: 'Not for ST-elevation, hemodynamic instability, a clear non-cardiac cause, or when the first troponin is unavailable.',
  limits: ['History is subjective; score it as a clinician, not from a checklist.', 'A low score does not exclude aortic syndrome or pulmonary embolism.', 'Do not discharge on the score alone.'],
  refs: ['heart', 'cp21'],
  inputs: [
    { id: 'h', label: 'History', kind: 'choice', opts: [{ v: '0', label: 'Slightly suspicious', pts: 0 }, { v: '1', label: 'Moderately suspicious', pts: 1 }, { v: '2', label: 'Highly suspicious', pts: 2 }] },
    { id: 'e', label: 'ECG', kind: 'choice', opts: [{ v: '0', label: 'Normal', pts: 0 }, { v: '1', label: 'Nonspecific repolarization change, LBBB or paced', pts: 1 }, { v: '2', label: 'Significant ST deviation', pts: 2 }], inherit: (e) => { const g = lastEcg(e); if (!g) return undefined; if (g.conduction === 'LBBB' || g.conduction === 'paced') return '1'; const s = stDev(e); if (s === 'yes') return '2'; return s === 'no' && Object.values(g.leads).every((o) => o!.tags.includes('NONE')) && ['nsr', 'st', 'sb'].includes(g.rhythm ?? '') ? '0' : undefined; } },
    { id: 'a', label: 'Age', kind: 'choice', opts: [{ v: '0', label: '<45', pts: 0 }, { v: '1', label: '45–64', pts: 1 }, { v: '2', label: '≥65', pts: 2 }], inherit: (e) => e.age === undefined ? undefined : e.age < 45 ? '0' : e.age < 65 ? '1' : '2' },
    { id: 'r', label: 'Risk factors', kind: 'choice', help: 'HTN, dyslipidemia, DM, obesity (BMI >30), smoking (current or ≤3 months), family history. Known atherosclerotic disease scores 2.', opts: [{ v: '0', label: 'None known', pts: 0 }, { v: '1', label: '1–2', pts: 1 }, { v: '2', label: '≥3 or atherosclerotic disease', pts: 2 }], inherit: (e) => { if (['hxCAD', 'hxMI', 'hxPCI', 'hxCABG', 'hxPAD', 'hxStroke'].some((x) => is(e, x))) return '2'; const ids = ['hxHTN', 'hxDM', 'hxDyslip', 'hxSmoke', 'hxObesity', 'fhCVD']; const n = ids.filter((x) => is(e, x)).length; if (n >= 3) return '2'; return ids.every((x) => is(e, x) || not(e, x)) ? (n ? '1' : '0') : undefined; } },
    { id: 't', label: 'Initial troponin', kind: 'choice', opts: [{ v: '0', label: '≤ normal limit', pts: 0 }, { v: '1', label: '1–3× limit', pts: 1 }, { v: '2', label: '>3× limit', pts: 2 }], inherit: (e) => { const r = tropRatio(e, 'first'); return r === undefined ? undefined : r <= 1 ? '0' : r <= 3 ? '1' : '2'; } },
  ],
  run: (v) => {
    const p = ptsOf(heart, v); const t = p.reduce((a, x) => a + x.pts, 0);
    const i = t <= 3 ? 'Low (0–3). Reported 6-week MACE about 1.7%.' : t <= 6 ? 'Moderate (4–6). Reported 6-week MACE about 17%.' : 'High (7–10). Reported 6-week MACE about 50%.';
    return { status: 'complete', value: t, display: `${t} / 10`, interp: i, parts: p.map((x) => part(x.label, x.pts)) };
  },
});
def({
  id: 'timi', name: 'TIMI score, UA/NSTEMI', cat: 'Acute coronary syndrome', status: 'active',
  indication: 'Unstable angina or NSTEMI: 14-day risk of death, MI or urgent revascularization.',
  applies: 'Only after NSTE-ACS is the working diagnosis. Not for STEMI or undifferentiated chest pain.',
  limits: ['Derived in 1990s trial patients, before high-sensitivity troponin.', 'A low score does not rule out ACS.'], refs: ['timi', 'acs25'],
  inputs: [
    yn('age65', 'Age ≥65', (e) => e.age === undefined ? undefined : e.age >= 65 ? 'yes' : 'no'),
    yn('rf3', '≥3 CAD risk factors', (e) => { const ids = ['hxHTN', 'hxDM', 'hxDyslip', 'hxSmoke', 'fhCVD']; const n = ids.filter((x) => is(e, x)).length; return n >= 3 ? 'yes' : ids.every((x) => is(e, x) || not(e, x)) ? 'no' : undefined; }, 'HTN, DM, dyslipidemia, current smoking, family history of CAD.'),
    yn('cad50', 'Known coronary stenosis ≥50%', (e) => is(e, 'hxPCI') || is(e, 'hxCABG') ? 'yes' : undefined), yn('asa', 'Aspirin use in the last 7 days'), yn('angina2', '≥2 anginal episodes in 24 h'), yn('st', 'ST deviation ≥0.5 mm', stDev), yn('mk', 'Elevated cardiac marker', (e) => { const r = tropRatio(e, 'max'); return r === undefined ? undefined : r > 1 ? 'yes' : 'no'; }),
  ],
  run: (v) => {
    const ks = ['age65', 'rf3', 'cad50', 'asa', 'angina2', 'st', 'mk']; const t = ks.reduce((a, k) => a + Y(v, k), 0);
    const risk = ['4.7%', '4.7%', '8.3%', '13.2%', '19.9%', '26.2%', '40.9%', '40.9%'][t];
    return { status: 'complete', value: t, display: `${t} / 7`, interp: `${t <= 2 ? 'Low' : t <= 4 ? 'Intermediate' : 'High'}. Reported 14-day event rate ${risk}.`, parts: ks.map((k) => part(list.find((x) => x.id === 'timi')!.inputs.find((i) => i.id === k)!.label, Y(v, k))) };
  },
});
def({ id: 'grace', name: 'GRACE 2.0', cat: 'Acute coronary syndrome', status: 'disabled', why: 'Disabled: GRACE 2.0 uses non-linear functions whose exact published coefficients and licence were not verified. No approximation is substituted. Use the official GRACE calculator.', indication: 'ACS mortality and MI risk.', applies: '', limits: [], refs: ['acs25'], inputs: [], run: () => ({ status: 'invalid', reason: 'Disabled.' }) });
const killip: CalcDef = def({
  id: 'killip', name: 'Killip class', cat: 'Acute coronary syndrome', status: 'active', indication: 'Bedside heart failure severity in acute myocardial infarction.', applies: 'Acute MI only.', limits: ['Not for heart failure without acute MI.'], refs: ['killip'],
  inputs: [{ id: 'k', label: 'Findings', kind: 'choice', opts: [{ v: 'I', label: 'I: no signs of heart failure' }, { v: 'II', label: 'II: rales in lower half of lungs, S3 or raised JVP' }, { v: 'III', label: 'III: frank acute pulmonary edema' }, { v: 'IV', label: 'IV: cardiogenic shock' }], inherit: (e) => { if (['cardiogenic suspected', 'mixed suspected'].includes(shock(e).state)) return 'IV'; if (is(e, 'apeNow') || is(e, 'crackDiffuse')) return 'III'; if (['crackBasal', 's3', 'jvp'].some((x) => is(e, x))) return 'II'; return ['crackBasal', 'crackDiffuse', 's3', 'jvp'].every((x) => not(e, x)) ? 'I' : undefined; } }],
  run: (v) => ({ status: 'complete', value: v['k']!, display: 'Killip ' + v['k'], interp: killip.inputs[0]!.opts!.find((o) => o.v === v['k'])!.label, parts: [] }),
});

/* ---------- Atrial fibrillation ---------- */
const afInputs = (withSex: boolean): CalcInput[] => [
  { id: 'valve', label: 'Mechanical valve or moderate–severe mitral stenosis', kind: 'choice', opts: YN, inherit: tri('hxMechValve', 'hxMS'), help: 'If yes, the score does not apply.' },
  ageI, ...(withSex ? [sexI] : []),
  yn('chf', 'Heart failure or LV dysfunction', tri('hxHF')), yn('htn', 'Hypertension', tri('hxHTN')), yn('dm', 'Diabetes mellitus', tri('hxDM')),
  yn('str', 'Prior stroke, TIA or systemic embolism', tri('hxStroke')), yn('vasc', 'Vascular disease', tri('hxMI', 'hxPAD'), 'Prior MI, peripheral arterial disease or aortic plaque.'),
];
const VALVE_MSG = 'Score not applicable: anticoagulation decisions in AF with a mechanical valve or moderate–severe mitral stenosis do not depend on this score. Refer.';
const afPts = (v: Record<string, string>) => [
  part('Heart failure / LV dysfunction', Y(v, 'chf')), part('Hypertension', Y(v, 'htn')), part('Age', N(v, 'age') >= 75 ? 2 : N(v, 'age') >= 65 ? 1 : 0), part('Diabetes', Y(v, 'dm')), part('Stroke / TIA / embolism', 2 * Y(v, 'str')), part('Vascular disease', Y(v, 'vasc')),
];
const sum = (p: { value: string }[]) => p.reduce((a, x) => a + Number(x.value), 0);
def({
  id: 'cha2ds2vasc', name: 'CHA₂DS₂-VASc', cat: 'Atrial fibrillation', status: 'active', indication: 'Stroke risk in AF. Framework: 2023 ACC/AHA/ACCP/HRS.', applies: 'AF or flutter without a mechanical valve or moderate–severe mitral stenosis.',
  limits: ['Does not apply to AF with hypertrophic cardiomyopathy or cardiac amyloidosis (anticoagulate irrespective of score).', 'Thresholds differ from the ESC CHA₂DS₂-VA; do not mix them.', 'Not an order: review bleeding risk and contraindications.'], refs: ['chads', 'af23'], inputs: afInputs(true),
  run: (v) => {
    if (v['valve'] === 'yes') return { status: 'invalid', reason: VALVE_MSG };
    const f = v['sex'] === 'female'; const p = [...afPts(v), part('Female sex', f ? 1 : 0)]; const t = sum(p); const hi = f ? 3 : 2;
    return { status: 'complete', value: t, display: `${t} / 9`, parts: p, interp: t >= hi ? `ACC/AHA 2023: anticoagulation recommended range (${f ? 'women ≥3' : 'men ≥2'}), subject to contraindications.` : t === hi - 1 ? `ACC/AHA 2023: intermediate (${f ? 'women 2' : 'men 1'}); anticoagulation is reasonable after shared decision.` : 'ACC/AHA 2023: low range; anticoagulation generally not indicated for stroke prevention alone.' };
  },
});
def({
  id: 'cha2ds2va', name: 'CHA₂DS₂-VA', cat: 'Atrial fibrillation', status: 'active', indication: 'Stroke risk in AF without the sex term. Framework: 2024 ESC (also used in 2026 ESC HF).', applies: 'AF or flutter without a mechanical valve or moderate–severe mitral stenosis.',
  limits: ['Does not apply to AF with hypertrophic cardiomyopathy or cardiac amyloidosis (anticoagulate irrespective of score).', 'Thresholds differ from CHA₂DS₂-VASc; do not mix them.'], refs: ['af24', 'eschf26'], inputs: afInputs(false),
  run: (v) => {
    if (v['valve'] === 'yes') return { status: 'invalid', reason: VALVE_MSG };
    const p = afPts(v); const t = sum(p);
    return { status: 'complete', value: t, display: `${t} / 8`, parts: p, interp: t >= 2 ? 'ESC 2024: anticoagulation recommended range (≥2), subject to contraindications.' : t === 1 ? 'ESC 2024: anticoagulation should be considered (1).' : 'ESC 2024: low range (0).' };
  },
});
def({
  id: 'hasbled', name: 'HAS-BLED', cat: 'Atrial fibrillation', status: 'active', indication: 'Finds modifiable bleeding risks in AF patients on, or considered for, anticoagulation.', applies: 'AF. Use to correct risk factors and plan follow-up.',
  limits: ['Never use HAS-BLED alone to withhold anticoagulation.', 'ESC 2024 advises against bleeding scores to decide on starting anticoagulation.'], refs: ['hasbled', 'af23', 'af24'],
  inputs: [yn('h', 'Uncontrolled hypertension (SBP >160)', (e) => { const s = val(e, 'sbp'); return s === undefined ? undefined : s > 160 ? 'yes' : 'no'; }), yn('ar', 'Abnormal renal function', (e) => { const c = creatinineMgDl(e); return c === undefined ? undefined : c > 2.26 ? 'yes' : not(e, 'hxCKD') ? 'no' : undefined; }, 'Dialysis, transplant or creatinine >2.26 mg/dL (200 µmol/L).'), yn('al', 'Abnormal liver function', undefined, 'Cirrhosis, or bilirubin >2× with AST/ALT/ALP >3× upper limit.'), yn('s', 'Prior stroke', (e) => not(e, 'hxStroke') ? 'no' : undefined), yn('b', 'Prior major bleeding or predisposition'), yn('l', 'Labile INR', undefined, 'TTR <60%. Choose No if not on warfarin.'), yn('e', 'Age >65', (e) => e.age === undefined ? undefined : e.age > 65 ? 'yes' : 'no'), yn('dd', 'Antiplatelet or NSAID use'), yn('da', 'Alcohol ≥8 drinks per week')],
  run: (v) => { const p = list.find((x) => x.id === 'hasbled')!.inputs.map((i) => part(i.label, Y(v, i.id))); const t = sum(p); return { status: 'complete', value: t, display: `${t} / 9`, parts: p, interp: t >= 3 ? 'High bleeding risk (≥3): correct modifiable factors and follow closely. Not a reason by itself to withhold anticoagulation.' : 'Below 3: still address any modifiable factor.' }; },
});

/* ---------- Heart failure ---------- */
const nyha: CalcDef = def({ id: 'nyha', name: 'NYHA class', cat: 'Heart failure', status: 'active', indication: 'Functional limitation from heart failure.', applies: 'Record baseline class separately from the current acute state.', limits: ['Subjective; varies between observers.'], refs: ['hf22'],
  inputs: [{ id: 'n', label: 'Limitation', kind: 'choice', opts: [{ v: 'I', label: 'I: ordinary activity causes no symptoms' }, { v: 'II', label: 'II: comfortable at rest; ordinary activity causes symptoms' }, { v: 'III', label: 'III: comfortable at rest; less-than-ordinary activity causes symptoms' }, { v: 'IV', label: 'IV: symptoms at rest or with any activity' }] }],
  run: (v) => ({ status: 'complete', value: v['n']!, display: 'NYHA ' + v['n'], interp: nyha.inputs[0]!.opts!.find((o) => o.v === v['n'])!.label, parts: [] }) });
const stage: CalcDef = def({ id: 'hfstage', name: 'ACC/AHA stage of HF', cat: 'Heart failure', status: 'active', indication: 'Stage A–D; kept in the 2026 Second Universal Definition and adopted by ESC 2026.', applies: 'All adults.', limits: ['Stage C includes prior symptoms; a patient does not return to stage B.'], refs: ['udhf2', 'hf22'],
  inputs: [{ id: 's', label: 'Stage', kind: 'choice', opts: [{ v: 'A', label: 'A: at risk; no symptoms, structural change or raised biomarkers' }, { v: 'B', label: 'B: pre-HF; no symptoms, but structural/functional abnormality or raised NP/troponin' }, { v: 'C', label: 'C: current or prior symptoms or signs from a cardiac abnormality' }, { v: 'D', label: 'D: advanced; severe symptoms, recurrent admissions despite GDMT, or advanced therapy needed' }] }],
  run: (v) => ({ status: 'complete', value: v['s']!, display: 'Stage ' + v['s'], interp: stage.inputs[0]!.opts!.find((o) => o.v === v['s'])!.label, parts: [] }) });

/* ---------- Hemodynamics ---------- */
const hd = (d: Omit<CalcDef, 'cat' | 'status' | 'indication' | 'applies'> & { indication?: string; applies?: string }): CalcDef => def({ cat: 'Hemodynamics', status: 'active', indication: 'Bedside hemodynamic assessment.', applies: 'Use values measured at about the same time.', ...d });
hd({ id: 'map', name: 'MAP (estimated)', limits: ['Estimate; assumes a normal heart rate. An arterial-line MAP is preferred.'], refs: ['hemo'], inputs: [num('sbp', 'SBP', 'mmHg', [20, 350], m('sbp')), num('dbp', 'DBP', 'mmHg', [5, 250], m('dbp'))],
  run: (v) => { const s = N(v, 'sbp'), d = N(v, 'dbp'); if (d >= s) return { status: 'invalid', reason: 'Diastolic must be lower than systolic.' }; const x = (s + 2 * d) / 3; return formula(`${fmt(x, 0)} mmHg`, round(x, 1), '(SBP + 2 × DBP) ÷ 3', 'Estimated, not measured.', []); } });
hd({ id: 'pp', name: 'Pulse pressure', limits: ['Proportional pulse pressure <25% suggests a low cardiac index in advanced HFrEF; unreliable elsewhere.'], refs: ['hemo'], inputs: [num('sbp', 'SBP', 'mmHg', [20, 350], m('sbp')), num('dbp', 'DBP', 'mmHg', [5, 250], m('dbp'))],
  run: (v) => { const s = N(v, 'sbp'), d = N(v, 'dbp'); if (d >= s) return { status: 'invalid', reason: 'Diastolic must be lower than systolic.' }; const x = s - d; return formula(`${fmt(x, 0)} mmHg`, x, 'SBP − DBP', `Proportional pulse pressure ${fmt((x / s) * 100, 0)}%.`, []); } });
hd({ id: 'si', name: 'Shock index and modified shock index', limits: ['Misleading with beta-blockers, pacing, AF or chronic hypertension.'], refs: ['hemo'], inputs: [num('hr', 'Heart rate', '/min', [5, 400], m('hr')), num('sbp', 'SBP', 'mmHg', [20, 350], m('sbp')), num('dbp', 'DBP', 'mmHg', [5, 250], m('dbp'))],
  run: (v) => { const s = N(v, 'sbp'), d = N(v, 'dbp'); if (d >= s) return { status: 'invalid', reason: 'Diastolic must be lower than systolic.' }; const x = N(v, 'hr') / s, y = N(v, 'hr') / ((s + 2 * d) / 3); return formula(`SI ${fmt(x, 2)} · MSI ${fmt(y, 2)}`, round(x, 3), 'SI = HR ÷ SBP; MSI = HR ÷ MAP', x >= 0.9 ? 'Shock index ≥0.9: associated with worse outcome. Interpret clinically.' : 'Shock index <0.9. Does not exclude shock.', []); } });
hd({ id: 'bsa', name: 'Body surface area (Mosteller)', limits: ['Extrapolates poorly in extreme obesity.'], refs: ['most'], inputs: [num('h', 'Height', 'cm', [90, 250], (e) => S(e.heightCm)), num('w', 'Weight', 'kg', [20, 400], (e) => S(e.weightKg))],
  run: (v) => { const x = Math.sqrt((N(v, 'h') * N(v, 'w')) / 3600); return formula(`${fmt(x, 2)} m²`, round(x, 3), '√(height cm × weight kg ÷ 3600)', '', []); } });
hd({ id: 'ci', name: 'Cardiac index and stroke volume', limits: ['Needs a measured cardiac output.'], refs: ['hemo', 'most'], inputs: [num('co', 'Cardiac output', 'L/min', [0.3, 30], m('co')), num('hr', 'Heart rate', '/min', [5, 400], m('hr')), num('h', 'Height', 'cm', [90, 250], (e) => S(e.heightCm)), num('w', 'Weight', 'kg', [20, 400], (e) => S(e.weightKg))],
  run: (v) => { const b = Math.sqrt((N(v, 'h') * N(v, 'w')) / 3600), ci = N(v, 'co') / b, sv = (N(v, 'co') * 1000) / N(v, 'hr'); return formula(`CI ${fmt(ci, 2)} L/min/m²`, round(ci, 3), 'CI = CO ÷ BSA; SV = CO × 1000 ÷ HR', 'CI <2.2 L/min/m² supports low output in the right clinical context.', [part('BSA', fmt(b, 2) + ' m²'), part('Stroke volume', fmt(sv, 0) + ' mL'), part('SV index', fmt(sv / b, 1) + ' mL/m²')]); } });
hd({ id: 'svr', name: 'SVR and SVRI', limits: ['Derived value; inherits error from CO and CVP.'], refs: ['hemo'], inputs: [mapI, num('cvp', 'CVP', 'mmHg', [-10, 60], m('cvp')), num('co', 'Cardiac output', 'L/min', [0.3, 30], m('co'))],
  run: (v) => { const x = (80 * (N(v, 'map') - N(v, 'cvp'))) / N(v, 'co'); if (N(v, 'map') <= N(v, 'cvp')) return { status: 'invalid', reason: 'MAP must be higher than CVP.' }; return formula(`${fmt(x, 0)} dyn·s·cm⁻⁵`, round(x, 1), '80 × (MAP − CVP) ÷ CO', 'Typical adult range about 800–1200 dyn·s·cm⁻⁵.', []); } });
hd({ id: 'pvr', name: 'PVR', limits: ['Needs right heart catheter values.'], refs: ['hemo'], inputs: [num('mpap', 'Mean PA pressure', 'mmHg', [4, 150], m('mpap')), num('pawp', 'PA wedge pressure', 'mmHg', [0, 70], m('pawp')), num('co', 'Cardiac output', 'L/min', [0.3, 30], m('co'))],
  run: (v) => { const x = (N(v, 'mpap') - N(v, 'pawp')) / N(v, 'co'); if (x < 0) return { status: 'invalid', reason: 'Wedge is higher than mean PA pressure: recheck the measurements.' }; return formula(`${fmt(x, 1)} WU`, round(x, 2), '(mPAP − PAWP) ÷ CO', `${fmt(x * 80, 0)} dyn·s·cm⁻⁵.`, []); } });
hd({ id: 'cpo', name: 'Cardiac power output', limits: ['Validated mainly in AMI-related cardiogenic shock.'], refs: ['hemo'], inputs: [mapI, num('co', 'Cardiac output', 'L/min', [0.3, 30], m('co'))],
  run: (v) => { const x = (N(v, 'map') * N(v, 'co')) / 451; return formula(`${fmt(x, 2)} W`, round(x, 3), 'MAP × CO ÷ 451', x < 0.6 ? 'Below 0.6 W: associated with higher mortality in cardiogenic shock.' : '≥0.6 W.', []); } });
hd({ id: 'papi', name: 'PA pulsatility index (PAPi)', limits: ['Cut-offs vary by condition (about 0.9–1.0 in inferior MI; 1.85 before LVAD).', 'Cannot be calculated when CVP is 0 or below.'], refs: ['hemo'], inputs: [num('pasp', 'PA systolic', 'mmHg', [5, 200], m('pasp')), num('padp', 'PA diastolic', 'mmHg', [0, 120], m('padp')), num('cvp', 'CVP / RA pressure', 'mmHg', [-10, 60], m('cvp'))],
  run: (v) => { if (N(v, 'cvp') <= 0) return { status: 'invalid', reason: 'Unable to calculate: CVP must be above 0.' }; if (N(v, 'padp') >= N(v, 'pasp')) return { status: 'invalid', reason: 'PA diastolic must be lower than PA systolic.' }; const x = (N(v, 'pasp') - N(v, 'padp')) / N(v, 'cvp'); return formula(fmt(x, 2), round(x, 3), '(PASP − PADP) ÷ CVP', x < 1 ? 'Below 1.0: suggests RV dysfunction in inferior MI.' : 'Interpret with the clinical setting.', []); } });
hd({ id: 'uo', name: 'Urine output, mL/kg/h', limits: ['Affected by diuretics and obstruction.'], refs: ['hemo'], inputs: [num('vol', 'Volume', 'mL', [0, 30000]), num('hrs', 'Over', 'hours', [0.25, 48]), num('w', 'Weight', 'kg', [20, 400], (e) => S(e.weightKg))],
  run: (v) => { const x = N(v, 'vol') / N(v, 'hrs') / N(v, 'w'); return formula(`${fmt(x, 2)} mL/kg/h`, round(x, 3), 'volume ÷ hours ÷ weight', x < 0.5 ? 'Below 0.5 mL/kg/h: oliguria if sustained.' : '≥0.5 mL/kg/h.', []); } });

/* ---------- Pulmonary embolism ---------- */
def({ id: 'wells', name: 'Wells score for PE', cat: 'Pulmonary embolism', status: 'active', indication: 'Pretest probability when PE is suspected.', applies: 'Hemodynamically stable adults with suspected PE.', limits: ['"PE most likely" is a judgement and carries 3 points.', 'Not for unstable patients.'], refs: ['wells', 'pe26'],
  inputs: [yn('dvt', 'Clinical signs of DVT', tri('unilatLeg')), yn('alt', 'PE is the most likely diagnosis', undefined, 'Your judgement.'), yn('hr', 'Heart rate >100', above('hr', (v) => v > 100)), yn('imm', 'Immobilization or surgery in 4 weeks', tri('immob')), yn('prev', 'Previous DVT or PE', tri('hxVTE')), yn('hem', 'Hemoptysis', tri('hemoptysis')), yn('ca', 'Active cancer', tri('cancer'))],
  run: (v) => { const p = [part('Signs of DVT', 3 * Y(v, 'dvt')), part('PE most likely', 3 * Y(v, 'alt')), part('HR >100', 1.5 * Y(v, 'hr')), part('Immobilization/surgery', 1.5 * Y(v, 'imm')), part('Previous VTE', 1.5 * Y(v, 'prev')), part('Hemoptysis', Y(v, 'hem')), part('Cancer', Y(v, 'ca'))]; const t = sum(p); return { status: 'complete', value: t, display: `${t}`, parts: p, interp: t > 4 ? 'PE likely (>4): go to CTPA; D-dimer does not exclude PE here.' : 'PE unlikely (≤4): a negative D-dimer can exclude PE.' }; } });
def({ id: 'perc', name: 'PERC rule', cat: 'Pulmonary embolism', status: 'active', indication: 'Avoid D-dimer when clinical suspicion is already low.', applies: 'Only if your own estimate of PE is low (<15%).', limits: ['Never use in moderate or high suspicion.', 'SpO₂ must be on room air.'], refs: ['wells'],
  inputs: [yn('low', 'My clinical suspicion of PE is low (<15%)'), yn('age', 'Age ≥50', (e) => e.age === undefined ? undefined : e.age >= 50 ? 'yes' : 'no'), yn('hr', 'Heart rate ≥100', above('hr', (v) => v >= 100)), yn('o2', 'SpO₂ <95% on room air', above('spo2', (v) => v < 95)), yn('hem', 'Hemoptysis', tri('hemoptysis')), yn('est', 'Estrogen use', tri('estrogen')), yn('prev', 'Previous DVT or PE', tri('hxVTE')), yn('imm', 'Surgery or trauma in 4 weeks', tri('immob')), yn('leg', 'Unilateral leg swelling', tri('unilatLeg'))],
  run: (v) => { if (v['low'] === 'no') return { status: 'invalid', reason: 'PERC does not apply unless suspicion is low.' }; const ks = ['age', 'hr', 'o2', 'hem', 'est', 'prev', 'imm', 'leg']; const t = ks.reduce((a, k) => a + Y(v, k), 0); return { status: 'complete', value: t, display: t ? `${t} positive` : 'Negative (0 of 8)', parts: [], interp: t ? 'PERC positive: cannot exclude PE this way. Use D-dimer or imaging.' : 'PERC negative with low suspicion: PE testing can usually be withheld.' }; } });
def({ id: 'spesi', name: 'Simplified PESI', cat: 'Pulmonary embolism', status: 'active', indication: '30-day risk in confirmed PE.', applies: 'Confirmed PE only.', limits: ['Not a diagnostic tool.', 'Do not discharge on the score alone.'], refs: ['wells', 'pe26'],
  inputs: [yn('age', 'Age >80', (e) => e.age === undefined ? undefined : e.age > 80 ? 'yes' : 'no'), yn('ca', 'Cancer', tri('cancer')), yn('cp', 'Chronic heart failure or lung disease', (e) => is(e, 'hxHF') || is(e, 'chronicLung') ? 'yes' : not(e, 'hxHF') && not(e, 'chronicLung') ? 'no' : undefined), yn('hr', 'Heart rate ≥110', above('hr', (v) => v >= 110)), yn('bp', 'SBP <100', above('sbp', (v) => v < 100)), yn('o2', 'SpO₂ <90%', above('spo2', (v) => v < 90))],
  run: (v) => { const t = ['age', 'ca', 'cp', 'hr', 'bp', 'o2'].reduce((a, k) => a + Y(v, k), 0); return { status: 'complete', value: t, display: `${t}`, parts: [], interp: t === 0 ? 'Low risk (0): AHA/ACC 2026 Category B if symptomatic.' : 'Elevated (≥1): at least AHA/ACC 2026 Category C. Assess RV, troponin and BNP.' }; } });
def({ id: 'pecat', name: 'AHA/ACC 2026 PE category', cat: 'Pulmonary embolism', status: 'active', indication: 'Severity of confirmed acute PE (A–E).', applies: 'Confirmed PE only.', limits: ['Definitions read in published summaries, not the guideline itself.', 'E2 needs refractory shock or arrest: your judgement.'], refs: ['pe26'],
  inputs: [yn('sx', 'Symptomatic'), yn('sev', 'sPESI ≥1 (or PESI >85)', (e) => { const r = evaluate(calcDef('spesi'), inheritedInputs(calcDef('spesi'), e), { } as Settings); return r.status === 'complete' ? (Number(r.value) >= 1 ? 'yes' : 'no') : undefined; }), yn('rv', 'RV dysfunction on echo or CT', tri('shkRV')), yn('bio', 'Raised troponin or BNP', (e) => { const r = tropRatio(e, 'max'); return r !== undefined && r > 1 ? 'yes' : undefined; }), { id: 'bp', label: 'Circulation', kind: 'choice', opts: [{ v: 'ok', label: 'Normal BP and perfusion' }, { v: 'trans', label: 'Brief low BP (<15 min), recovered' }, { v: 'norm', label: 'Normal BP but hypoperfused (lactate >2, oliguria, altered)' }, { v: 'low', label: 'Persistent or recurrent low BP, shock' }, { v: 'ref', label: 'Refractory shock or arrest' }] }, yn('resp', 'SpO₂ <90%, RR ≥30 or needs oxygen', (e) => { const o = val(e, 'spo2'), r = val(e, 'rr'); return (o !== undefined && o < 90) || (r !== undefined && r >= 30) ? 'yes' : undefined; })],
  run: (v) => { const b = v['bp']; let c = b === 'ref' ? 'E2' : b === 'low' ? 'E1' : b === 'norm' ? 'D2' : b === 'trans' ? 'D1' : v['sx'] === 'no' ? 'A' : v['sev'] === 'no' ? 'B' : 'C' + (1 + Y(v, 'rv') + Y(v, 'bio')); if (v['resp'] === 'yes' && 'CDE'.includes(c[0]!)) c += 'R'; const T: Record<string, string> = { A: 'Subclinical, incidental.', B: 'Symptomatic, low severity. Often outpatient on oral anticoagulation.', C: 'Elevated severity. Admit; LMWH preferred over UFH if parenteral.', D: 'Incipient cardiopulmonary failure. ICU-level care and PE team; advanced therapy may be considered.', E: 'Cardiopulmonary failure. Urgent reperfusion is reasonable; resuscitate and call now.' }; return { status: 'complete', value: c, display: 'Category ' + c, parts: [], interp: T[c[0]!]! }; } });
/* ---------- Aorta, HFpEF, syncope ---------- */
def({ id: 'addrs', name: 'ADD-RS (aortic dissection)', cat: 'Aorta, HFpEF, syncope', status: 'active', indication: 'Risk of acute aortic syndrome.', applies: 'Suspected acute aortic syndrome.', limits: ['A low score does not exclude dissection if you remain concerned.'], refs: ['addrs', 'ao22'],
  inputs: [yn('c', 'High-risk condition', (e) => any1(e, ['aoCTD', 'aoKnown']), 'Marfan or connective tissue disease, family aortic disease, known valve disease or aneurysm, recent aortic manipulation.'), yn('p', 'High-risk pain', (e) => is(e, 'cpTearing') || is(e, 'backPain') ? 'yes' : not(e, 'cpTearing') && not(e, 'backPain') ? 'no' : undefined, 'Abrupt, severe, or ripping/tearing.'), yn('x', 'High-risk examination', (e) => ['pulseAsym', 'bpAsym', 'pulseDeficit'].some((i) => is(e, i)) ? 'yes' : undefined, 'Pulse or BP difference, focal deficit with pain, new AR murmur with pain, or shock.')],
  run: (v) => { const t = Y(v, 'c') + Y(v, 'p') + Y(v, 'x'); return { status: 'complete', value: t, display: `${t} / 3`, parts: [], interp: t >= 2 ? 'High (≥2): immediate aortic imaging.' : t === 1 ? 'Intermediate (1): imaging unless another diagnosis is clear; D-dimer may help.' : 'Low (0): D-dimer may help. Image if still concerned.' }; } });
def({ id: 'h2fpef', name: 'H₂FPEF score', cat: 'Aorta, HFpEF, syncope', status: 'active', indication: 'Likelihood of HFpEF in unexplained exertional dyspnea.', applies: 'LVEF ≥50%, dyspnea, no other clear cause.', limits: ['Not for acutely decompensated patients.', 'Exclude valve, pericardial and infiltrative disease first.'], refs: ['h2', 'hfpef26'],
  inputs: [yn('bmi', 'BMI >30', (e) => { const b = bmi(e); return b === undefined ? undefined : b > 30 ? 'yes' : 'no'; }), yn('htn', '≥2 antihypertensive drugs', (e) => not(e, 'hxHTN') ? 'no' : undefined), yn('af', 'Atrial fibrillation, any history', (e) => ['af', 'afl'].includes(lastEcg(e)?.rhythm ?? '') ? 'yes' : undefined), yn('ph', 'Estimated PASP >35 mmHg on echo'), yn('age', 'Age >60', (e) => e.age === undefined ? undefined : e.age > 60 ? 'yes' : 'no'), yn('ee', 'E/e′ >9 on echo')],
  run: (v) => { const p = [part('BMI >30', 2 * Y(v, 'bmi')), part('≥2 antihypertensives', Y(v, 'htn')), part('Atrial fibrillation', 3 * Y(v, 'af')), part('PASP >35', Y(v, 'ph')), part('Age >60', Y(v, 'age')), part('E/e′ >9', Y(v, 'ee'))]; const t = sum(p); return { status: 'complete', value: t, display: `${t} / 9`, parts: p, interp: t >= 6 ? 'High (6–9): HFpEF likely.' : t >= 2 ? 'Intermediate (2–5): needs further testing.' : 'Low (0–1): HFpEF unlikely; look for another cause.' }; } });
def({ id: 'csrs', name: 'Canadian Syncope Risk Score', cat: 'Aorta, HFpEF, syncope', status: 'active', indication: '30-day serious events after ER evaluation for syncope.', applies: 'Syncope with return to baseline and no serious cause found yet.', limits: ['Apply after the ER work-up.', 'Not for presyncope, seizure or prolonged unconsciousness.'], refs: ['csrs'],
  inputs: [yn('vv', 'Vasovagal predisposition (warm place, standing, fear, pain)'), yn('hd', 'History of heart disease', (e) => ['hxCAD', 'hxMI', 'hxHF', 'hxArr', 'hxValve', 'hxCMP'].some((x) => is(e, x)) ? 'yes' : ['hxCAD', 'hxMI', 'hxHF', 'hxArr', 'hxValve', 'hxCMP'].every((x) => not(e, x)) ? 'no' : undefined), yn('bp', 'Any SBP <90 or >180', (e) => { const s = series(e, 'sbp'); return s.length ? (s.some((x) => x.value < 90 || x.value > 180) ? 'yes' : 'no') : undefined; }), yn('tn', 'Troponin above the 99th percentile', (e) => { const r = tropRatio(e, 'max'); return r === undefined ? undefined : r > 1 ? 'yes' : 'no'; }), yn('ax', 'Abnormal QRS axis (<−30° or >100°)', (e) => { const a = lastEcg(e)?.axis; return a === 'normal' ? 'no' : a ? 'yes' : undefined; }), yn('qrs', 'QRS >130 ms', (e) => { const q = lastEcg(e)?.qrs; return q === undefined ? undefined : q > 130 ? 'yes' : 'no'; }), yn('qt', 'QTc >480 ms', (e) => { const g = lastEcg(e); return g?.qt === undefined || g.rate === undefined ? undefined : qtcAll(g.qt, g.rate).bazett > 480 ? 'yes' : 'no'; }), { id: 'dx', label: 'Your ER diagnosis', kind: 'choice', opts: [{ v: 'vv', label: 'Vasovagal' }, { v: 'card', label: 'Cardiac syncope' }, { v: 'none', label: 'Neither' }] }],
  run: (v) => { const p = [part('Vasovagal predisposition', -Y(v, 'vv')), part('Heart disease', Y(v, 'hd')), part('SBP <90 or >180', 2 * Y(v, 'bp')), part('Troponin', 2 * Y(v, 'tn')), part('QRS axis', Y(v, 'ax')), part('QRS >130', Y(v, 'qrs')), part('QTc >480', 2 * Y(v, 'qt')), part('ER diagnosis', v['dx'] === 'vv' ? -2 : v['dx'] === 'card' ? 2 : 0)]; const t = sum(p); return { status: 'complete', value: t, display: `${t}`, parts: p, interp: t <= -2 ? 'Very low risk.' : t <= 0 ? 'Low risk.' : t <= 3 ? 'Medium risk: consider observation and monitoring.' : t <= 5 ? 'High risk: admit and monitor.' : 'Very high risk: admit and monitor.' }; } });

/* ---------- Renal ---------- */
const crI = num('cr', 'Creatinine', 'mg/dL', [0.1, 40], (e) => S(creatinineMgDl(e), 2));
def({ id: 'cg', name: 'Creatinine clearance (Cockcroft–Gault)', cat: 'Renal function', status: 'active', indication: 'Renal function for drug dosing (the method used in most anticoagulant labels).', applies: 'Adults with stable creatinine.', limits: ['Invalid in AKI or changing creatinine.', 'Uses the weight you enter (actual body weight); overestimates in obesity and edema.'], refs: ['cg'], inputs: [ageI, sexI, num('w', 'Weight', 'kg', [20, 400], (e) => S(e.weightKg)), crI],
  run: (v) => { const f = v['sex'] === 'female' ? 0.85 : 1, x = (((140 - N(v, 'age')) * N(v, 'w')) / (72 * N(v, 'cr'))) * f; return formula(`${fmt(x, 0)} mL/min`, round(x, 2), '(140 − age) × weight ÷ (72 × Cr)' + (f < 1 ? ' × 0.85' : ''), 'Use for dosing only if creatinine is stable.', []); } });
/** CKD-EPI 2021 creatinine equation, race-free. */
export function ckdEpi2021(crMgDl: number, ageY: number, female: boolean): number {
  const k = female ? 0.7 : 0.9, a = female ? -0.241 : -0.302, r = crMgDl / k;
  return 142 * Math.min(r, 1) ** a * Math.max(r, 1) ** -1.2 * 0.9938 ** ageY * (female ? 1.012 : 1);
}
def({ id: 'ckdepi', name: 'eGFR (CKD-EPI 2021)', cat: 'Renal function', status: 'active', indication: 'Staging of chronic kidney disease.', applies: 'Adults with stable creatinine.', limits: ['Invalid in AKI.', 'Indexed to 1.73 m²; not the method for most drug labels.'], refs: ['ckdepi'], inputs: [ageI, sexI, crI],
  run: (v) => { const x = ckdEpi2021(N(v, 'cr'), N(v, 'age'), v['sex'] === 'female'); const g = x >= 90 ? 'G1' : x >= 60 ? 'G2' : x >= 45 ? 'G3a' : x >= 30 ? 'G3b' : x >= 15 ? 'G4' : 'G5'; return formula(`${fmt(x, 0)} mL/min/1.73 m²`, round(x, 2), '142 × min(Cr/κ,1)^α × max(Cr/κ,1)^−1.2 × 0.9938^age (× 1.012 if female)', `GFR category ${g} if present for more than 3 months.`, []); } });

/* ---------- ECG ---------- */
export function qtcAll(qt: number, hr: number): { bazett: number; fridericia: number; framingham: number; hodges: number } {
  const rr = 60 / hr;
  return { bazett: qt / Math.sqrt(rr), fridericia: qt / Math.cbrt(rr), framingham: qt + 154 * (1 - rr), hodges: qt + 1.75 * (hr - 60) };
}
def({ id: 'qtc', name: 'QTc (Bazett, Fridericia, Framingham, Hodges)', cat: 'ECG', status: 'active', indication: 'Rate-corrected QT interval.', applies: 'Sinus or regular rhythm; average several beats in AF.', limits: ['Bazett overcorrects at fast rates and undercorrects at slow rates; prefer Fridericia or Framingham outside 60–100/min.', 'QRS ≥120 ms prolongs the QT by itself; these values then overestimate.'], refs: ['qtc'], inputs: [num('qt', 'QT interval', 'ms', [150, 900], (e) => S(lastEcg(e)?.qt)), num('hr', 'Heart rate on ECG', '/min', [20, 300], (e) => S(lastEcg(e)?.rate))],
  run: (v) => { const q = qtcAll(N(v, 'qt'), N(v, 'hr')); const f = q.fridericia; const w = N(v, 'hr') > 100 || N(v, 'hr') < 60 ? ['Heart rate is outside 60–100/min: Bazett is unreliable here.'] : []; return formula(`Fridericia ${fmt(f, 0)} ms`, round(f, 1), 'Bazett QT/√RR; Fridericia QT/∛RR; Framingham QT+154(1−RR); Hodges QT+1.75(HR−60)', f >= 500 ? '≥500 ms: high risk of torsades. Review drugs, K and Mg now.' : 'Interpret against sex-specific limits (about 450 ms men, 460 ms women).', [part('Bazett', fmt(q.bazett, 0) + ' ms'), part('Fridericia', fmt(q.fridericia, 0) + ' ms'), part('Framingham', fmt(q.framingham, 0) + ' ms'), part('Hodges', fmt(q.hodges, 0) + ' ms')], w); } });
def({ id: 'ecgrate', name: 'ECG rate', cat: 'ECG', status: 'active', indication: 'Rate from the tracing.', applies: 'Regular rhythm: small squares. Irregular: count QRS in 10 s.', limits: ['Confirm the paper speed.'], refs: [], inputs: [{ id: 'mode', label: 'Method', kind: 'choice', opts: [{ v: 'sq25', label: 'Small squares, 25 mm/s' }, { v: 'sq50', label: 'Small squares, 50 mm/s' }, { v: 'ten', label: 'QRS in 10 seconds' }] }, num('n', 'Count', '', [1, 150])],
  run: (v) => { const n = N(v, 'n'), x = v['mode'] === 'ten' ? n * 6 : (v['mode'] === 'sq50' ? 3000 : 1500) / n; return formula(`${fmt(x, 0)} /min`, round(x, 1), v['mode'] === 'ten' ? 'QRS count × 6' : (v['mode'] === 'sq50' ? '3000' : '1500') + ' ÷ small squares', '', []); } });
def({ id: 'sgarbossa', name: 'Sgarbossa and modified (Smith) criteria', cat: 'ECG', status: 'active', indication: 'Suspected acute coronary occlusion with LBBB or ventricular paced rhythm.', applies: 'LBBB or paced rhythm with ischemic symptoms.', limits: ['Specific, not sensitive: negative criteria do not exclude occlusion.', 'Validated mainly in LBBB.'], refs: ['sgar', 'udmi5'],
  inputs: [yn('cste', 'Concordant ST elevation ≥1 mm in any lead'), yn('cstd', 'Concordant ST depression ≥1 mm in V1, V2 or V3'), yn('dste', 'Discordant ST elevation ≥5 mm'), yn('ratio', 'Discordant ST elevation ≥1 mm AND ≥25% of the preceding S wave (ST/S ≤ −0.25)')],
  run: (v) => { const o = 5 * Y(v, 'cste') + 3 * Y(v, 'cstd') + 2 * Y(v, 'dste'); const mod = Y(v, 'cste') || Y(v, 'cstd') || Y(v, 'ratio'); return { status: 'complete', value: o, display: `Original ${o}/10 · Modified ${mod ? 'positive' : 'negative'}`, parts: [part('Concordant STE', 5 * Y(v, 'cste')), part('Concordant STD V1–V3', 3 * Y(v, 'cstd')), part('Discordant STE ≥5 mm', 2 * Y(v, 'dste'))], interp: o >= 3 || mod ? `${o >= 3 ? 'Original score ≥3. ' : ''}${mod ? 'Modified criteria met. ' : ''}Supports acute coronary occlusion: urgent cardiology review.` : 'Criteria not met. Occlusion is not excluded.' }; } });

export const CALCS: CalcDef[] = list;
export const calcDef = (id: string): CalcDef => { const c = CALCS.find((x) => x.id === id); if (!c) throw new Error('Unknown calculator ' + id); return c; };
