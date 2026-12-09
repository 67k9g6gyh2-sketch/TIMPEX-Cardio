/**
 * COMPLETE CARDIAC DIAGNOSIS ENGINE.
 * Deterministic: the same inputs always give the same sentence. It only writes what the physician selected;
 * it never adds a diagnosis and never raises certainty.
 */
import type { Certainty, Component, DxItem, Encounter, Settings } from './types.ts';
import { lastEcg, lvefNow } from './encounter.ts';
import { PHENO } from './assess.ts';

export interface DxDef { code: string; label: string; phrase: string; comp: Component; note?: string }
const C = (comp: Component, rows: [string, string, string?, string?][]): DxDef[] => rows.map(([code, label, phrase, note]) => ({ code, label, comp, phrase: phrase ?? label[0]!.toLowerCase() + label.slice(1), note }));
export const DX: DxDef[] = [
  ...C('etiologic', [['hhd', 'Hypertensive heart disease'], ['cad', 'Atherosclerotic coronary artery disease'], ['icmp', 'Ischemic cardiomyopathy'], ['rhd', 'Rheumatic heart disease'], ['dvhd', 'Degenerative valvular heart disease'], ['chd', 'Congenital heart disease'], ['dcm', 'Dilated cardiomyopathy'], ['hcm', 'Hypertrophic cardiomyopathy'], ['rcm', 'Restrictive cardiomyopathy'], ['infil', 'Infiltrative cardiomyopathy'], ['tcm', 'Tachycardia-mediated cardiomyopathy'], ['stress', 'Stress (Takotsubo) cardiomyopathy', 'stress (Takotsubo) cardiomyopathy'], ['myo', 'Myocarditis'], ['peri', 'Pericardial disease'], ['toxic', 'Toxic cardiomyopathy'], ['ppcm', 'Peripartum cardiomyopathy'], ['thyro', 'Thyrotoxic heart disease'], ['corp', 'Cor pulmonale', 'cor pulmonale'], ['etioOther', 'Other specified cause', ''], ['etioUnk', 'Etiology undetermined', 'heart disease of undetermined etiology']]),
  ...C('anatomic', [['lvh', 'Left ventricular hypertrophy'], ['crem', 'Concentric remodeling', 'concentric LV remodeling'], ['lvd', 'Left ventricular dilatation'], ['rvd', 'Right ventricular dilatation'], ['lae', 'Left atrial enlargement'], ['rae', 'Right atrial enlargement'], ['bae', 'Biatrial enlargement'], ['rwma', 'Regional wall motion abnormality'], ['ghk', 'Global hypokinesia'], ['aneu', 'Ventricular aneurysm'], ['ms', 'Mitral stenosis'], ['mr', 'Mitral regurgitation'], ['as', 'Aortic stenosis'], ['ar', 'Aortic regurgitation'], ['ts', 'Tricuspid stenosis'], ['tr', 'Tricuspid regurgitation'], ['pv', 'Pulmonic valve disease'], ['peff', 'Pericardial effusion'], ['thromb', 'Intracardiac thrombus'], ['anatOther', 'Other structural abnormality', '']]),
  ...C('physiologic', [['acs', 'Acute coronary syndrome'], ['stemi', 'STEMI', 'ST-elevation myocardial infarction'], ['nstemi', 'NSTEMI', 'non-ST-elevation myocardial infarction'], ['ua', 'Unstable angina'], ['ami', 'Acute myocardial injury'], ['cmi', 'Chronic myocardial injury'], ['ccs', 'Chronic coronary syndrome'], ['ahf', 'Acute heart failure, de novo', 'acute de novo heart failure', 'ESC 2026 replaces "acute HF" with "decompensated HF".'], ['adchf', 'Acute decompensated chronic heart failure'], ['cchf', 'Compensated chronic heart failure', 'chronic heart failure, compensated'], ['lvsd', 'LV systolic dysfunction', 'left ventricular systolic dysfunction'], ['lvdd', 'LV diastolic dysfunction', 'left ventricular diastolic dysfunction'], ['rvdys', 'RV dysfunction', 'right ventricular dysfunction'], ['ph', 'Pulmonary hypertension'], ['ape', 'Acute pulmonary edema'], ['cs', 'Cardiogenic shock'], ['tamp', 'Cardiac tamponade'], ['pe', 'Acute pulmonary embolism'], ['aas', 'Acute aortic syndrome'], ['htnE', 'Hypertensive emergency'], ['htnS', 'Severe hypertension without acute organ damage', 'severe hypertension without acute organ damage'], ['periAc', 'Acute pericarditis'], ['physOther', 'Other cardiovascular dysfunction', '']]),
  ...C('rhythm', [['nsr', 'Normal sinus rhythm'], ['st', 'Sinus tachycardia'], ['sb', 'Sinus bradycardia'], ['af', 'Atrial fibrillation'], ['afl', 'Atrial flutter'], ['svt', 'Supraventricular tachycardia'], ['jr', 'Junctional rhythm'], ['pac', 'Premature atrial complexes'], ['pvc', 'Premature ventricular complexes'], ['vt', 'Ventricular tachycardia'], ['vf', 'Ventricular fibrillation'], ['avb1', 'First-degree AV block', 'first-degree AV block'], ['avb2a', 'Second-degree AV block, Mobitz I', 'second-degree AV block, Mobitz type I'], ['avb2b', 'Second-degree AV block, Mobitz II', 'second-degree AV block, Mobitz type II'], ['chb', 'Complete heart block'], ['paced', 'Paced rhythm'], ['wct', 'Wide-complex tachycardia, undifferentiated', 'undifferentiated wide-complex tachycardia'], ['rhyUnk', 'Undetermined rhythm']]),
  ...C('precipitant', [['pACS', 'Acute coronary syndrome'], ['pArr', 'Arrhythmia'], ['pHTN', 'Uncontrolled hypertension'], ['pInf', 'Infection'], ['pAne', 'Anemia'], ['pRen', 'Renal dysfunction'], ['pMed', 'Medication nonadherence'], ['pDiet', 'Dietary indiscretion'], ['pFluid', 'Fluid overload'], ['pThy', 'Thyroid dysfunction'], ['pPE', 'Pulmonary embolism'], ['pValve', 'Acute valvular disease'], ['pMech', 'Mechanical complication'], ['pDrug', 'Medication-related decompensation'], ['pUnk', 'Unknown precipitant', 'precipitant not identified']]),
  ...C('complication', [['cResp', 'Acute respiratory failure'], ['cShock', 'Cardiogenic shock'], ['cAKI', 'Acute kidney injury'], ['cCRS', 'Cardiorenal syndrome'], ['cArr', 'Arrhythmia'], ['cTE', 'Thromboembolism'], ['cMech', 'Mechanical complication'], ['cMOD', 'Multiorgan dysfunction']]),
];
const byCode = new Map(DX.map((x) => [x.code, x]));
export const dxDef = (code: string): DxDef => { const x = byCode.get(code); if (!x) throw new Error('Unknown diagnosis ' + code); return x; };
export const CERTAINTY: { v: Certainty; label: string }[] = [{ v: 'confirmed', label: 'Confirmed' }, { v: 'probable', label: 'Probable' }, { v: 'suspected', label: 'Suspected' }, { v: 'pending', label: 'Pending' }, { v: 'differential', label: 'Differential' }, { v: 'excluded', label: 'Excluded' }];
export const HF_CODES = ['ahf', 'adchf', 'cchf'];
export const MI_CODES = ['stemi', 'nstemi'];
export const MI_CLASS: Record<string, string> = { primary: 'primary MI', secondary: 'secondary MI', procedure: 'procedure-related MI', undetermined: 'MI class undetermined' };
export const MI_LEGACY: Record<string, string> = { primary: 'Was type 1 (and coronary dissection, embolism, spasm; stent/graft failure >30 days after the procedure)', secondary: 'Was type 2 (supply–demand mismatch)', procedure: 'Was types 4a, 4b, 4c and 5 (within 30 days of the procedure)', undetermined: 'Use while awaiting angiography or serial data' };
const SRC: Record<string, string> = { echo: 'by echocardiography', pocus: 'on bedside ultrasound', ecg: 'by ECG', imaging: 'on imaging', prior: 'on a previous report', clinical: 'clinically' };

const cw = (c: Certainty) => (c === 'probable' ? 'probable ' : c === 'suspected' ? 'suspected ' : '');
const pend = (c: Certainty) => (c === 'pending' ? ' (pending confirmation)' : '');
const inMain = (x: DxItem) => x.certainty !== 'differential' && x.certainty !== 'excluded';
const joinAnd = (xs: string[]): string => xs.length <= 1 ? (xs[0] ?? '') : xs.length === 2 ? xs.join(' and ') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];
const cap = (s: string) => s ? s[0]!.toUpperCase() + s.slice(1) : s;

function base(x: DxItem): string {
  const dd = dxDef(x.code);
  const core = (dd.phrase || x.text || '').trim();
  if (!core) return '';
  const sev = x.severity ? x.severity + ' ' : '';
  const extra = dd.phrase && x.text ? ` (${x.text})` : '';
  const loc = x.location ? `, ${x.location}` : '';
  const me = x.measure ? ` (${x.measure})` : '';
  const src = x.source ? ' ' + SRC[x.source] : '';
  return `${cw(x.certainty)}${sev}${core}${loc}${extra}${me}${src}${pend(x.certainty)}`;
}
function hfPhrase(x: DxItem, enc: Encounter, set: Settings): string {
  const dx = enc.dx; let s = base(x);
  const ph = dx.phenotype;
  const ef = lvefNow(enc)?.value;
  if (ph && PHENO[ph]) s += ` with ${PHENO[ph]} ejection fraction`;
  if (ef !== undefined) s += ` (LVEF ${ef}%)`;
  if (ph === 'undetermined') s += ', EF phenotype undetermined';
  s += functional(enc); if (dx.profile && dx.profile !== 'undetermined') s += `, ${dx.profile} profile`;
  void set; return s;
}
function functional(enc: Encounter): string {
  const dx = enc.dx; const p: string[] = [];
  if (dx.nyhaBaseline) p.push(`baseline NYHA ${dx.nyhaBaseline}`);
  if (dx.nyhaCurrent) p.push(`currently NYHA ${dx.nyhaCurrent}`);
  if (dx.stage) p.push(`ACC/AHA Stage ${dx.stage}`);
  return p.length ? ', ' + p.join(', ') : '';
}
function rhythmPhrase(x: DxItem, enc: Encounter): string {
  let s = base(x); const rate = lastEcg(enc)?.rate;
  if (x.code === 'af' || x.code === 'afl') { if (rate !== undefined) s += rate > 100 ? ` with rapid ventricular response (${rate}/min)` : rate < 60 ? ` with slow ventricular response (${rate}/min)` : ` with controlled ventricular response (${rate}/min)`; }
  else if (rate !== undefined && lastEcg(enc)?.rhythm === x.code) s += ` (${rate}/min)`;
  return s;
}
export interface DxOutput {
  sentence: string; parts: { title: string; lines: string[] }[]; differentials: string[]; excluded: string[]; severity: string[]; unconfirmed: boolean; empty: boolean;
}
export function buildDiagnosis(enc: Encounter, set: Settings): DxOutput {
  const dx = enc.dx; const seen = new Set<string>();
  const items = dx.items.filter((x) => { if (seen.has(x.code)) return false; seen.add(x.code); return byCode.has(x.code); });
  const of = (c: Component) => items.filter((x) => dxDef(x.code).comp === c && inMain(x));
  // A shock selected as both physiologic state and complication is written once.
  const comps = of('complication').filter((x) => !(x.code === 'cShock' && items.some((y) => y.code === 'cs' && inMain(y))));
  const etio = of('etiologic').map(base).filter(Boolean), anat = of('anatomic').map(base).filter(Boolean);
  const phys = of('physiologic'); const hasHF = phys.some((x) => HF_CODES.includes(x.code)), hasMI = phys.some((x) => MI_CODES.includes(x.code)), hasCS = phys.some((x) => x.code === 'cs');
  const physText = phys.map((x) => {
    if (HF_CODES.includes(x.code)) return hfPhrase(x, enc, set);
    let s = base(x);
    if (MI_CODES.includes(x.code)) { if (x.miClass) s += `, ${MI_CLASS[x.miClass]} (5th UDMI)`; if (dx.killip) s += `, Killip ${dx.killip}`; }
    if (x.code === 'cs' && dx.scai) s += `, SCAI stage ${dx.scai}`;
    return s;
  }).filter(Boolean);
  const rhy = of('rhythm').map((x) => rhythmPhrase(x, enc)).filter(Boolean);
  const segs: string[] = [];
  if (etio.length) segs.push(joinAnd(etio) + (anat.length ? ' with ' + joinAnd(anat) : '')); else if (anat.length) segs.push(joinAnd(anat));
  segs.push(...physText, ...rhy);
  const func: string[] = []; const hemo: string[] = [];
  if (!hasHF) { const f = functional(enc).replace(/^, /, ''); if (f) func.push(f); if (dx.phenotype && PHENO[dx.phenotype]) func.push(`${PHENO[dx.phenotype]} ejection fraction phenotype`); if (dx.profile && dx.profile !== 'undetermined') hemo.push(`${dx.profile} hemodynamic profile`); }
  if (!hasMI && dx.killip) hemo.push(`Killip ${dx.killip}`);
  if (!hasCS && dx.scai) hemo.push(`SCAI stage ${dx.scai}`);
  segs.push(...func, ...hemo);
  const prec = of('precipitant');
  const pc = prec.filter((x) => x.certainty === 'confirmed').map((x) => dxDef(x.code)).map((x) => x.phrase);
  const pu = prec.filter((x) => x.certainty !== 'confirmed' && x.code !== 'pUnk').map((x) => dxDef(x.code).phrase + pend(x.certainty));
  const tail: string[] = [];
  if (pc.includes('precipitant not identified')) tail.push('precipitant not identified'); else if (pc.length) tail.push('precipitated by ' + joinAnd(pc));
  if (pu.length) tail.push('suspected precipitant: ' + joinAnd(pu));
  if (comps.length) tail.push('complicated by ' + joinAnd(comps.map(base)));
  const sentence = segs.length ? cap([...segs, ...tail].join('; ')) + '.' : tail.length ? cap(tail.join('; ')) + '.' : '';

  const parts: DxOutput['parts'] = []; const pushP = (title: string, lines: string[]) => { if (lines.length) parts.push({ title, lines: lines.map(cap) }); };
  pushP('Etiologic', etio); pushP('Anatomic', anat); pushP('Physiologic', phys.map((x) => { let s = base(x); if (HF_CODES.includes(x.code) && dx.phenotype && PHENO[dx.phenotype]) { const ef = lvefNow(enc)?.value; s += ` with ${PHENO[dx.phenotype]} ejection fraction${ef !== undefined ? ` (LVEF ${ef}%)` : ''}`; } if (MI_CODES.includes(x.code) && x.miClass) s += `, ${MI_CLASS[x.miClass]} (5th UDMI)`; return s; }).filter(Boolean));
  pushP('Rhythm', rhy); pushP('Functional', functional(enc) ? [functional(enc).replace(/^, /, '')] : []);
  pushP('Hemodynamic', [...(dx.profile && dx.profile !== 'undetermined' ? [dx.profile] : []), ...(dx.killip ? [`Killip ${dx.killip}`] : []), ...(dx.scai ? [`SCAI stage ${dx.scai}`] : [])]);
  pushP('Precipitant', [...pc, ...pu.map((x) => 'suspected ' + x)]); pushP('Complications', comps.map(base));
  const nameOf = (x: DxItem) => cap(dxDef(x.code).phrase || x.text || dxDef(x.code).label);
  return {
    sentence, parts, differentials: items.filter((x) => x.certainty === 'differential').map(nameOf), excluded: items.filter((x) => x.certainty === 'excluded').map(nameOf),
    severity: [...(dx.nyhaBaseline ? [`NYHA ${dx.nyhaBaseline} (baseline)`] : []), ...(dx.stage ? [`ACC/AHA Stage ${dx.stage}`] : []), ...(dx.killip ? [`Killip ${dx.killip}`] : []), ...(dx.scai ? [`SCAI ${dx.scai}`] : [])],
    unconfirmed: items.some((x) => inMain(x) && x.certainty !== 'confirmed'), empty: !segs.length && !tail.length,
  };
}
