/** Clinical classification engines: hemodynamic profile, EF phenotype, myocardial injury, shock. All return "undetermined" when evidence is missing. */
import { any, echosByTime, is, lvefNow, lvefPriorLowest, not } from './encounter.ts';
import { bestMap, comparable, fmt, series, val } from './measures.ts';
import type { Encounter, HfFramework } from './types.ts';
import { findingDef } from './findings.ts';

const names = (ids: string[]) => ids.map((i) => findingDef(i).pos);

/* ---------- Congestion / perfusion profile (Nohria) ---------- */
export interface Profile { result: 'warm and dry' | 'warm and wet' | 'cold and dry' | 'cold and wet' | 'undetermined'; wet: 'wet' | 'dry' | 'undetermined'; cold: 'warm' | 'cold' | 'undetermined'; why: string[]; missing: string[]; conflicts: string[] }
export function profile(enc: Encounter): Profile {
  const why: string[] = [], missing: string[] = [], conflicts: string[] = [];
  const strong = any(enc, ['jvp', 'hjr', 'orthopnea', 'pnd', 'bLines', 'cxrCong', 'apeNow', 's3']);
  const weak = any(enc, ['crackBasal', 'crackDiffuse', 'edema', 'bipedalEdema', 'ascites', 'hepatomegaly']);
  const dryNeeds = ['jvp', 'orthopnea', 'crackBasal', 'edema'];
  let wet: Profile['wet'] = 'undetermined';
  if (strong.length >= 1 || weak.length >= 2) { wet = 'wet'; why.push('Congestion: ' + names([...strong, ...weak]).join(', ')); }
  else if (weak.length === 0 && dryNeeds.every((i) => not(enc, i))) { wet = 'dry'; why.push('No congestion: JVP, orthopnea, crackles and edema all documented absent'); }
  else { const u = dryNeeds.filter((i) => !is(enc, i) && !not(enc, i)); if (u.length) missing.push('Congestion: ' + names(u).join(', ')); if (weak.length === 1) missing.push(`One nonspecific sign only (${names(weak)[0]})`); }

  const coldStrong = any(enc, ['coldExt', 'mottling', 'crt', 'hypoperfusion']);
  const coldWeak = any(enc, ['weakPulses', 'oliguria', 'alteredSensorium']);
  const lac = val(enc, 'lactate'); const s = val(enc, 'sbp'), d = val(enc, 'dbp');
  const lacHigh = lac !== undefined && lac > 2; const ppp = s && d && s > d ? ((s - d) / s) * 100 : undefined;
  const soft = [...names(coldWeak), ...(lacHigh ? [`lactate ${fmt(lac!)} mmol/L`] : []), ...(ppp !== undefined && ppp < 25 ? [`proportional pulse pressure ${fmt(ppp, 0)}%`] : [])];
  const warm = is(enc, 'warmExt');
  let cold: Profile['cold'] = 'undetermined';
  if (warm && coldStrong.length) conflicts.push(`Warm extremities recorded together with ${names(coldStrong).join(', ')}`);
  else if (coldStrong.length || soft.length >= 2) {
    if (warm) conflicts.push('Warm extremities, but ' + soft.join(', '));
    else { cold = 'cold'; why.push('Low perfusion: ' + [...names(coldStrong), ...soft].join(', ')); }
  } else if (warm) {
    if (lacHigh) conflicts.push(`Warm extremities, but lactate ${fmt(lac!)} mmol/L`);
    else { cold = 'warm'; why.push('Perfusion: warm extremities, no sign of hypoperfusion recorded'); }
  } else missing.push('Perfusion: extremity temperature, capillary refill');
  const result = wet === 'undetermined' || cold === 'undetermined' ? 'undetermined' : (`${cold} and ${wet}` as Profile['result']);
  return { result, wet, cold, why, missing, conflicts };
}

/* ---------- EF phenotype ---------- */
export interface Phenotype { result: string; ef?: number; why: string; caution: string[] }
export const PHENO: Record<string, string> = { HFrEF: 'reduced', HFmrEF: 'mildly reduced', HFpEF: 'preserved', HFimpEF: 'improved' };
export function efPhenotype(enc: Encounter, fw: HfFramework): Phenotype {
  const now = lvefNow(enc); const prior = lvefPriorLowest(enc); const caution: string[] = [];
  if (!now) return { result: 'undetermined', why: 'No LVEF recorded.', caution };
  const ef = now.value;
  if (now.echo.kind === 'pocus') caution.push('LVEF is from bedside ultrasound; confirm with a formal echocardiogram.');
  if (prior !== undefined && prior <= 40 && ef > 40) {
    if (ef - prior >= 10) return { result: 'HFimpEF', ef, why: `LVEF rose from ${prior}% to ${ef}% (baseline ≤40%, rise ≥10 points, now >40%).`, caution };
    if (fw === 'aha2022') { caution.push('Rise is under 10 points: the 2026 Universal Definition and ESC 2026 would not call this improved EF.'); return { result: 'HFimpEF', ef, why: `LVEF rose from ${prior}% to ${ef}% (AHA/ACC/HFSA 2022: prior ≤40%, now >40%).`, caution }; }
    caution.push('Rise is under 10 points, so it is not classed as improved EF.');
  }
  if (fw === 'esc2026') {
    if (ef < 50) { if (ef > 40) caution.push(`LVEF ${ef}%: ESC 2026 calls this HFrEF; AHA/ACC/HFSA 2022 calls it HFmrEF.`); return { result: 'HFrEF', ef, why: `LVEF ${ef}% (<50%, ESC 2026).`, caution }; }
  } else {
    if (ef <= 40) return { result: 'HFrEF', ef, why: `LVEF ${ef}% (≤40%, AHA/ACC/HFSA 2022).`, caution };
    if (ef < 50) { caution.push(`LVEF ${ef}%: AHA/ACC/HFSA 2022 calls this HFmrEF; ESC 2026 removed HFmrEF and calls it HFrEF.`); return { result: 'HFmrEF', ef, why: `LVEF ${ef}% (41–49%, AHA/ACC/HFSA 2022).`, caution }; }
  }
  const np = npSupport(enc); const hf = hfEvidence(enc);
  if (hf.symptoms.length && (np === 'raised' || hf.signs.length >= 2)) { caution.push('HFpEF still needs evidence of structural/functional abnormality and exclusion of mimics (valve, pericardial, infiltrative, lung, anemia).'); return { result: 'HFpEF', ef, why: `LVEF ${ef}% with symptoms and ${np === 'raised' ? 'raised natriuretic peptide' : 'congestion'}. Possible HFpEF, not confirmed.`, caution }; }
  caution.push('LVEF ≥50% alone does not establish HFpEF.');
  return { result: 'undetermined', ef, why: `LVEF ${ef}% is preserved, but evidence for the heart failure syndrome is incomplete.`, caution };
}
export function npSupport(enc: Encounter): 'raised' | 'low' | 'unknown' | 'grey' {
  const b = val(enc, 'bnp'), n = val(enc, 'ntprobnp');
  if (b === undefined && n === undefined) return 'unknown';
  if ((b === undefined || b < 100) && (n === undefined || n < 300)) return 'low';
  const a = enc.age; const cut = a === undefined ? 1800 : a < 50 ? 450 : a <= 75 ? 900 : 1800;
  if ((n !== undefined && n >= cut) || (b !== undefined && b >= 400)) return 'raised';
  return 'grey';
}
export function hfEvidence(enc: Encounter) {
  const symptoms = any(enc, ['doe', 'dyspneaRest', 'orthopnea', 'pnd', 'exerciseIntol']);
  const signs = any(enc, ['jvp', 'hjr', 'crackBasal', 'crackDiffuse', 's3', 'bLines', 'cxrCong', 'edema', 'bipedalEdema', 'ascites', 'apeNow', 'apex']);
  return { symptoms, signs };
}

/* ---------- Myocardial injury (5th UDMI) ---------- */
export interface Injury { status: 'not assessed' | 'none demonstrated' | 'elevated, undetermined' | 'acute injury' | 'chronic injury' | 'suspected MI' | 'not interpretable'; text: string; missing: string[]; ischemia: string[] }
export function ischemiaEvidence(enc: Encounter, ecgIschemia: string[]): string[] {
  const sx = any(enc, ['ongoingPain', 'chestHeaviness', 'exertionalChest', 'cpRest']);
  const out = [...names(sx), ...ecgIschemia];
  if (echosByTime(enc)[0]?.wallMotion === 'regional') out.push('regional wall motion abnormality');
  return out;
}
export function injury(enc: Encounter, ecgIschemia: string[]): Injury {
  const t = series(enc, 'trop'); const ischemia = ischemiaEvidence(enc, ecgIschemia);
  const r = (status: Injury['status'], text: string, missing: string[] = []): Injury => ({ status, text, missing, ischemia });
  if (!t.length) return r('not assessed', 'No troponin has been entered. This is not a negative troponin.', ['Troponin with assay and 99th percentile']);
  const noUrl = t.filter((x) => x.url99 === undefined);
  if (noUrl.length) return r('not interpretable', 'Troponin entered without the assay\'s 99th-percentile limit, so it cannot be called normal or elevated.', ['99th-percentile upper reference limit']);
  const bad = t.slice(1).map((x) => comparable(t[0]!, x)).find(Boolean);
  if (bad) return r('not interpretable', bad, ['Serial samples on the same assay']);
  const high = t.filter((x) => x.value > (x.url99 as number));
  if (!high.length) return r('none demonstrated', `${t.length === 1 ? 'One value' : 'All ' + t.length + ' values'} at or below the 99th percentile. ${t.length === 1 ? 'A single early value may not exclude MI.' : ''}`.trim(), t.length === 1 ? ['Serial troponin'] : []);
  if (t.length === 1) return r('elevated, undetermined', 'Troponin is above the 99th percentile. One value cannot separate acute from chronic injury, and is not MI by itself.', ['Serial troponin, same assay']);
  const dyn = enc.dx.troponinDynamic;
  const ch = t.length > 1 && t[t.length - 1]!.value !== 0 ? Math.round(((t[0]!.value - t[t.length - 1]!.value) / t[t.length - 1]!.value) * 100) : null;
  const note = ch === null ? '' : ` Change from first sample ${ch > 0 ? '+' : ''}${ch}%.`;
  if (dyn === 'present') {
    if (ischemia.length) return r('suspected MI', `Rise and/or fall (physician-judged) with a value above the 99th percentile and evidence of ischemia (${ischemia.join('; ')}). 5th UDMI elements for MI are documented; confirm and classify.${note}`);
    return r('acute injury', `Acute myocardial injury (physician-judged rise/fall). No evidence of ischemia documented, so MI criteria are not met.${note}`, ['Ischemic symptoms, ECG change or imaging evidence']);
  }
  if (dyn === 'absent') return r('chronic injury', `Stable elevation (physician-judged): chronic myocardial injury pattern.${note}`, ['Condition explaining chronic injury (CKD, LVH, HF)']);
  return r('elevated, undetermined', `Serial values are elevated.${note} Decide whether this is a significant rise/fall for this assay; no universal cut-off is applied.`, ['Physician judgement of rise/fall']);
}

/* ---------- Shock ---------- */
export interface Shock { state: 'not assessed' | 'no evidence' | 'low BP only' | 'undifferentiated' | 'cardiogenic suspected' | 'mixed suspected' | 'obstructive suspected'; support: string[]; cardiac: string[]; other: string[]; missing: string[] }
export function shock(enc: Encounter): Shock {
  const sbp = val(enc, 'sbp'), mp = bestMap(enc)?.value, lac = val(enc, 'lactate'); const ef = lvefNow(enc)?.value;
  const low = is(enc, 'hypotension') || (sbp !== undefined && sbp < 90) || (mp !== undefined && mp < 65);
  const perf = any(enc, ['hypoperfusion', 'coldExt', 'mottling', 'crt', 'alteredSensorium', 'oliguria', 'weakPulses']);
  const hypo = perf.some((x) => ['hypoperfusion', 'coldExt', 'mottling', 'crt'].includes(x)) || perf.length >= 2 || (lac !== undefined && lac > 2 && perf.length >= 1) || (lac !== undefined && lac >= 4) || (low && lac !== undefined && lac > 2);
  const support = [...(low ? [sbp !== undefined ? `SBP ${sbp} mmHg` : 'low blood pressure'] : []), ...names(perf), ...(lac !== undefined && lac > 2 ? [`lactate ${fmt(lac)} mmol/L`] : [])];
  const cardiac = [...(ef !== undefined && ef <= 40 ? [`LVEF ${ef}%`] : []), ...names(any(enc, ['shkLV', 'apeNow', 'susMech', 'unstableTachy', 'unstableBrady', 's3'])), ...enc.dx.items.filter((x) => ['stemi', 'nstemi', 'acs'].includes(x.code) && x.certainty !== 'excluded' && x.certainty !== 'differential').map((x) => x.code === 'acs' ? 'acute coronary syndrome' : x.code.toUpperCase())];
  const obstr = any(enc, ['susTamponade', 'susPE', 'shkRV']); const distr = any(enc, ['shkInfect', 'shkBleed']);
  const missing: string[] = [];
  if (lac === undefined) missing.push('Lactate'); if (sbp === undefined && mp === undefined) missing.push('Blood pressure');
  if (!perf.length && !['coldExt', 'warmExt', 'crt', 'hypoperfusion'].some((i) => enc.findings[i])) missing.push('Perfusion exam');
  if (ef === undefined && !enc.findings['shkLV']) missing.push('Cardiac ultrasound / LVEF');
  const base = { support, cardiac, other: [...names(obstr), ...names(distr)], missing };
  if (!low && !hypo) return { ...base, state: sbp === undefined && !perf.length && !enc.findings['hypoperfusion'] ? 'not assessed' : 'no evidence' };
  if (!hypo) return { ...base, state: 'low BP only' };
  if (cardiac.length && distr.length) return { ...base, state: 'mixed suspected' };
  if (cardiac.length) return { ...base, state: 'cardiogenic suspected' };
  if (obstr.length) return { ...base, state: 'obstructive suspected' };
  return { ...base, state: 'undifferentiated' };
}

/* ---------- SCAI stage aid (2026 bedside checklist). Suggestion only. ---------- */
export interface ScaiAid { stage: 'A' | 'B' | 'C' | 'D' | 'E' | null; why: string }
export function scaiAid(enc: Encounter): ScaiAid {
  const sh = shock(enc); const lac = series(enc, 'lactate'); const ef = lvefNow(enc)?.value;
  const cardiacCtx = sh.cardiac.length > 0 || (ef !== undefined && ef <= 40) || is(enc, 'hxHF') || enc.dx.items.some((x) => ['stemi', 'nstemi', 'acs', 'ahf', 'adchf', 'ape', 'cs'].includes(x.code) && !['excluded', 'differential'].includes(x.certainty));
  if (!cardiacCtx) return { stage: null, why: 'No cardiac cause documented: SCAI staging applies to cardiogenic shock.' };
  if (is(enc, 'arrest') || is(enc, 'pulseless')) return { stage: 'E', why: 'Cardiac arrest or pulselessness documented.' };
  if (lac[0] && lac[0].value > 8) return { stage: 'E', why: `Lactate ${fmt(lac[0].value)} mmol/L (above 8).` };
  const hypo = ['cardiogenic suspected', 'mixed suspected', 'undifferentiated', 'obstructive suspected'].includes(sh.state);
  if (hypo) {
    if (is(enc, 'shkVaso') && lac.length > 1 && lac[0]!.value > 2 && lac[0]!.value >= lac[1]!.value) return { stage: 'D', why: `Hypoperfusion on support, lactate not falling (${fmt(lac[1]!.value)} to ${fmt(lac[0]!.value)}).` };
    return { stage: 'C', why: 'Hypoperfusion documented' + (sh.support.length ? `: ${sh.support.join(', ')}.` : '.') };
  }
  const assessed = is(enc, 'warmExt') || not(enc, 'hypoperfusion') || (not(enc, 'coldExt') && not(enc, 'mottling')) || (lac[0] !== undefined && lac[0].value <= 2);
  if (!assessed) return { stage: null, why: 'Perfusion has not been assessed.' };
  const hr = val(enc, 'hr'), s = val(enc, 'sbp'); if (sh.state === 'low BP only') return { stage: 'B', why: 'Low blood pressure without documented hypoperfusion.' };
  if (hr !== undefined && hr > 100 && s !== undefined) return { stage: 'B', why: `Heart rate ${hr}/min without documented hypoperfusion (not counted if it is a primary arrhythmia).` };
  return { stage: 'A', why: 'At risk; no instability or hypoperfusion documented.' };
}
