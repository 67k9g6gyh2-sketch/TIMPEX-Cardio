/** ECG lead analysis. It describes thresholds and territories; it never diagnoses coronary occlusion by itself. */
import { qtcAll } from './calculators.ts';
import { fmt } from './measures.ts';
import type { Ecg, Lead, Sex } from './types.ts';

export const CONTIGUOUS: Lead[][] = [['aVL', 'I'], ['II', 'aVF'], ['aVF', 'III'], ['II', 'III'], ['V1', 'V2'], ['V2', 'V3'], ['V3', 'V4'], ['V4', 'V5'], ['V5', 'V6'], ['V7', 'V8'], ['V8', 'V9'], ['V3R', 'V4R'], ['I', 'V6'], ['V6', 'V7']];
export const TERRITORY: { name: string; leads: Lead[] }[] = [
  { name: 'inferior', leads: ['II', 'III', 'aVF'] }, { name: 'septal', leads: ['V1', 'V2'] }, { name: 'anterior', leads: ['V3', 'V4'] },
  { name: 'lateral', leads: ['I', 'aVL', 'V5', 'V6'] }, { name: 'posterior', leads: ['V7', 'V8', 'V9'] }, { name: 'right ventricular', leads: ['V3R', 'V4R'] },
];
const RECIP: Record<string, Lead[]> = { inferior: ['I', 'aVL'], lateral: ['II', 'III', 'aVF'], anterior: ['II', 'III', 'aVF'], septal: ['II', 'III', 'aVF'], posterior: ['V1', 'V2', 'V3'], 'right ventricular': [] };

/** J-point ST elevation threshold in mm (5th UDMI Table 5; V7–V9 and right-sided leads ≥0.5 mm as in the 4th UDMI). null = cannot be decided without age and sex. */
export function steThreshold(lead: Lead, sex?: Sex, age?: number): number | null {
  if (lead === 'V2' || lead === 'V3') {
    if (sex === 'female') return 1.5;
    if (sex === 'male' && age !== undefined) return age < 40 ? 2.5 : 2;
    return null;
  }
  if (lead === 'V3R' || lead === 'V4R') return sex === 'male' && age !== undefined && age < 30 ? 1 : 0.5;
  if (lead === 'V7' || lead === 'V8' || lead === 'V9') return 0.5;
  return 1;
}
export interface StAnalysis {
  steMet: boolean; steLeads: Lead[]; territories: string[]; reciprocal: Lead[];
  stdLeads: Lead[]; twiLeads: Lead[]; notes: string[]; prompts: string[]; caveat?: string; assessed: number;
}
export function stAnalysis(ecg: Ecg, sex?: Sex, age?: number): StAnalysis {
  const L = Object.entries(ecg.leads) as [Lead, NonNullable<Ecg['leads'][Lead]>][];
  const notes: string[] = [], prompts: string[] = [];
  const meets: Lead[] = [];
  for (const [lead, o] of L) {
    if (!o.tags.includes('STE')) continue;
    if (lead === 'aVR') continue;
    const th = steThreshold(lead, sex, age);
    if (o.st === undefined) { notes.push(`${lead}: ST elevation tagged but not measured.`); continue; }
    if (th === null) { if (o.st >= 2.5) meets.push(lead); else notes.push(`${lead}: threshold needs age and sex.`); continue; }
    if (o.st >= th) meets.push(lead);
  }
  const pairs = CONTIGUOUS.filter(([a, b]) => meets.includes(a!) && meets.includes(b!));
  const steLeads = [...new Set(pairs.flat())];
  const territories = TERRITORY.filter((t) => t.leads.some((l) => steLeads.includes(l))).map((t) => t.name);
  const tagged = (k: 'STD' | 'TWI') => L.filter(([, o]) => o.tags.includes(k)).map(([l]) => l);
  const std = L.filter(([, o]) => o.tags.includes('STD') && (o.st === undefined || o.st <= -0.5)).map(([l]) => l);
  const stdLeads = [...new Set(CONTIGUOUS.filter(([a, b]) => std.includes(a!) && std.includes(b!)).flat())];
  const reciprocal = territories.flatMap((t) => RECIP[t] ?? []).filter((l) => std.includes(l));
  const steAny = L.filter(([, o]) => o.tags.includes('STE')).map(([l]) => l);
  if (steAny.some((l) => ['II', 'III', 'aVF'].includes(l)) && !ecg.leads.V4R) prompts.push('Inferior ST elevation: record right-sided leads (V3R–V4R) for RV infarction.');
  if (['V1', 'V2', 'V3', 'V4'].filter((l) => std.includes(l as Lead)).length >= 2 && !ecg.leads.V8) prompts.push('Anterior ST depression: record V7–V9 for posterior infarction.');
  if (steAny.includes('aVR') && std.length >= 5) prompts.push('aVR elevation with widespread ST depression: consider left main or multivessel ischemia, or global supply–demand mismatch.');
  if (L.some(([, o]) => o.tags.includes('HYP'))) prompts.push('Hyperacute T waves: repeat the ECG in 10–15 minutes; check potassium.');
  let caveat: string | undefined;
  if (ecg.conduction === 'LBBB' || ecg.conduction === 'paced') caveat = `${ecg.conduction === 'paced' ? 'Paced rhythm' : 'LBBB'}: standard ST thresholds do not apply. Use the Sgarbossa and modified criteria.`;
  else if (ecg.lvh === 'present') caveat = 'LVH: standard ST thresholds are unreliable.';
  if (['V3R', 'V4R'].some((l) => steLeads.includes(l as Lead))) prompts.push('Right-sided ST elevation: possible RV involvement. Preload-dependent; review nitrates and diuretics.');
  return { steMet: steLeads.length > 0, steLeads, territories, reciprocal: [...new Set(reciprocal)], stdLeads, twiLeads: tagged('TWI'), notes, prompts, caveat, assessed: L.length };
}
export function tachyNote(ecg: Ecg): { level: 'critical' | 'info'; text: string } | null {
  if (ecg.rate === undefined || ecg.rate <= 100 || ecg.qrs === undefined) return null;
  const wide = ecg.qrs >= 120, reg = ecg.regular;
  if (wide && reg === 'regular') return { level: 'critical', text: 'Regular wide-complex tachycardia: manage as ventricular tachycardia until proven otherwise.' };
  if (wide && reg === 'irregular') return { level: 'critical', text: 'Irregular wide-complex tachycardia: consider pre-excited AF, polymorphic VT or AF with aberrancy. AV-nodal blockers may be dangerous.' };
  if (wide) return { level: 'critical', text: 'Wide-complex tachycardia: regularity not recorded. Manage as ventricular tachycardia until proven otherwise.' };
  if (reg === 'regular') return { level: 'info', text: 'Regular narrow-complex tachycardia: sinus tachycardia, AVNRT/AVRT, atrial flutter with fixed block, atrial tachycardia.' };
  if (reg === 'irregular') return { level: 'info', text: 'Irregular narrow-complex tachycardia: atrial fibrillation, flutter with variable block, multifocal atrial tachycardia.' };
  return null;
}
export function ecgQtc(ecg: Ecg): { text: string; fridericia: number; wide: boolean } | null {
  if (ecg.qt === undefined || ecg.rate === undefined || ecg.rate <= 0) return null;
  const q = qtcAll(ecg.qt, ecg.rate); const wide = (ecg.qrs ?? 0) >= 120;
  return { text: `QTc ${fmt(q.fridericia, 0)} ms (Fridericia), ${fmt(q.bazett, 0)} ms (Bazett)${wide ? '; QRS wide, overestimates' : ''}`, fridericia: q.fridericia, wide };
}
export function lvhVoltage(ecg: Ecg, sex?: Sex): string[] {
  const out: string[] = [];
  if (ecg.sv1 !== undefined && ecg.rv56 !== undefined) { const t = ecg.sv1 + ecg.rv56; out.push(`Sokolow–Lyon ${fmt(t, 1)} mm: ${t >= 35 ? 'meets' : 'does not meet'} LVH voltage (≥35)`); }
  if (ecg.ravl !== undefined && ecg.sv3 !== undefined) { const t = ecg.ravl + ecg.sv3; out.push(sex ? `Cornell ${fmt(t, 1)} mm: ${t > (sex === 'female' ? 20 : 28) ? 'meets' : 'does not meet'} LVH voltage (>${sex === 'female' ? 20 : 28})` : `Cornell ${fmt(t, 1)} mm: enter sex to interpret`); }
  return out;
}
