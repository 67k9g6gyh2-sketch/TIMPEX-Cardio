/**
 * Automatic scores. A score appears only when (1) it applies to this patient and (2) the data it needs were entered.
 * Nothing is assumed: one missing item keeps a score out of the "ready" list.
 */
import { CALCS, calcDef, evaluate, inheritedInputs, type CalcDef, type CalcInput, type CalcResult } from './calculators.ts';
import { any, lastEcg, lvefNow } from './encounter.ts';
import { stAnalysis } from './ecg.ts';
import { suggest } from './reasoning.ts';
import { val } from './measures.ts';
import type { Encounter, Settings } from './types.ts';

const live = (e: Encounter, ...codes: string[]) => e.dx.items.some((x) => codes.includes(x.code) && x.certainty !== 'excluded');
const firm = (e: Encounter, ...codes: string[]) => e.dx.items.some((x) => codes.includes(x.code) && (x.certainty === 'confirmed' || x.certainty === 'probable'));
const af = (e: Encounter) => ['af', 'afl'].includes(lastEcg(e)?.rhythm ?? '') || live(e, 'af', 'afl');
/** When each risk score applies. Scores that are not listed are offered only in the calculator library. */
const WHEN: Record<string, (e: Encounter, s: Settings, sg: string[]) => boolean> = {
  heart: (e) => { const g = lastEcg(e); const sbp = val(e, 'sbp'); return (e.complaints.includes('chestpain') || any(e, ['chestPain', 'chestHeaviness']).length > 0) && !(g && stAnalysis(g, e.sex, e.age).steMet) && e.stability !== 'unstable' && !(sbp !== undefined && sbp < 90) && !live(e, 'stemi') && !firm(e, 'nstemi'); },
  timi: (e) => live(e, 'nstemi', 'ua', 'acs') && !live(e, 'stemi'),
  killip: (e) => live(e, 'stemi', 'nstemi'),
  cha2ds2vasc: (e, s) => af(e) && s.af === 'acc2023', cha2ds2va: (e, s) => af(e) && s.af === 'esc2024', hasbled: (e) => af(e),
  wells: (e, _s, sg) => (sg.includes('pe') || live(e, 'pe')) && !firm(e, 'pe') && !((val(e, 'sbp') ?? 120) < 90), perc: (e, _s, sg) => (sg.includes('pe') || live(e, 'pe')) && !firm(e, 'pe') && !((val(e, 'sbp') ?? 120) < 90),
  spesi: (e) => firm(e, 'pe'), pecat: (e) => firm(e, 'pe'),
  addrs: (e, _s, sg) => sg.includes('aas') || live(e, 'aas') || (e.complaints.includes('chestpain') && any(e, ['cpTearing', 'backPain', 'pulseAsym', 'bpAsym', 'aoCTD', 'aoKnown']).length > 0),
  h2fpef: (e) => (lvefNow(e)?.value ?? 0) >= 50 && any(e, ['doe', 'dyspneaRest', 'exerciseIntol']).length > 0,
  csrs: (e) => e.complaints.includes('syncope') || any(e, ['syncope']).length > 0,
  sgarbossa: (e) => ['LBBB', 'paced'].includes(lastEcg(e)?.conduction ?? ''),
};
/** Straight calculations: shown whenever every input was entered. */
const NUMBERS = ['map', 'pp', 'si', 'qtc', 'cg', 'ckdepi', 'bsa', 'ci', 'svr', 'pvr', 'cpo', 'papi'];

export interface AutoScore { def: CalcDef; result: CalcResult; missing: CalcInput[]; from: number }
export interface AutoScores { ready: AutoScore[]; near: AutoScore[]; numbers: AutoScore[]; notApplicable: { name: string; why: string }[] }
const inputsOf = (c: CalcDef, e: Encounter): Record<string, string> => { const typed = Object.fromEntries(Object.entries(e.calc[c.id] ?? {}).filter(([, v]) => v !== '')); return { ...inheritedInputs(c, e), ...typed }; };
export function scoreFor(id: string, e: Encounter, s: Settings): AutoScore { const def = calcDef(id); const v = inputsOf(def, e); return { def, result: evaluate(def, v, s), missing: def.inputs.filter((i) => (v[i.id] ?? '') === ''), from: def.inputs.length }; }

export function autoScores(e: Encounter, s: Settings): AutoScores {
  const sg = suggest({ ...e, dismissed: [] }, s).map((x) => x.id); const out: AutoScores = { ready: [], near: [], numbers: [], notApplicable: [] };
  for (const [id, when] of Object.entries(WHEN)) {
    if (!when(e, s, sg)) continue; const x = scoreFor(id, e, s);
    if (x.result.status === 'complete') out.ready.push(x);
    else if (x.result.status === 'incomplete') { if (x.missing.length < x.from) out.near.push(x); }
    else out.notApplicable.push({ name: x.def.name, why: x.result.reason });
  }
  out.near.sort((a, b) => a.missing.length - b.missing.length);
  for (const id of NUMBERS) { const x = scoreFor(id, e, s); if (x.result.status === 'complete') out.numbers.push(x); }
  return out;
}
const line = (x: AutoScore): string => x.result.status === 'complete' ? `${x.def.name}: ${x.result.display}${x.result.interp ? `. ${x.result.interp}` : ''}` : '';
/** Lines for the report: recalculated every time, so they can never be out of date. */
export function reportScores(e: Encounter, s: Settings): { id: string; text: string }[] {
  const a = autoScores(e, s); const ids = [...new Set([...a.ready.map((x) => x.def.id), ...a.numbers.filter((x) => x.def.id === 'cg').map((x) => x.def.id), ...e.scores.map((x) => x.calcId)])];
  return ids.filter((id) => !e.scoreOff.includes(id) && CALCS.some((c) => c.id === id)).map((id) => ({ id, text: line(scoreFor(id, e, s)) })).filter((x) => x.text);
}
