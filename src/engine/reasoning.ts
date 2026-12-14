/**
 * Explainable suggestions. Each rule states why it fired, what argues against it and what is missing.
 * There are no probabilities and no hidden score. Nothing is added to the diagnosis without the physician.
 */
import { any, is, lastEcg, lastEcho, lvefNow, not } from './encounter.ts';
import { efPhenotype, hfEvidence, injury, npSupport, shock } from './assess.ts';
import { findingDef } from './findings.ts';
import { bestMap, fmt, latest, val } from './measures.ts';
import { stAnalysis, tachyNote } from './ecg.ts';
import { interpret } from './ecginterp.ts';
import type { Encounter, Settings } from './types.ts';

export interface Suggestion { id: string; title: string; dx?: string; urgency: 'emergency' | 'urgent' | 'routine'; path?: string; support: string[]; conflict: string[]; missing: string[]; criteria: string; tests: string[]; refs: string[]; canAdd: boolean }
const nm = (ids: string[]) => ids.map((i) => findingDef(i).pos);
const up = (xs: (string | false | undefined)[]) => xs.filter(Boolean) as string[];

export function ecgIschemia(enc: Encounter): string[] {
  const g = lastEcg(enc); if (!g) return [];
  const a = stAnalysis(g, enc.sex, enc.age); if (a.caveat) return [];
  return up([a.steMet && `ST elevation in ${a.steLeads.join(', ')}`, a.stdLeads.length > 0 && `ST depression in ${a.stdLeads.join(', ')}`, a.twiLeads.length >= 2 && `T-wave inversion in ${a.twiLeads.join(', ')}`]);
}
/** A dismissal covers only this title at this urgency: if the patient changes, the suggestion returns. */
export const dismissKey = (s: Pick<Suggestion, 'id' | 'urgency' | 'title'>): string => `${s.id}|${s.urgency}|${s.title}`;
export const injuryOf = (enc: Encounter) => injury(enc, ecgIschemia(enc));

/** STEMI-equivalent pattern on the latest ECG, if the interpretation names one. */
const eqOf = (enc: Encounter) => { const g = lastEcg(enc); return g ? interpret(g, { sex: enc.sex, age: enc.age }).impression.find((x) => x.lvl === 'critical' && ['posterior', 'dewinter', 'avr', 'sgb', 'ste-unread'].includes(x.id ?? '')) : undefined; };
export function suggest(enc: Encounter, set: Settings): Suggestion[] {
  const out: Suggestion[] = []; const g = lastEcg(enc); const a = g ? stAnalysis(g, enc.sex, enc.age) : undefined;
  const isch = any(enc, ['ongoingPain', 'chestHeaviness', 'exertionalChest', 'cpRest', 'cpArm']); const pain = [...isch, ...any(enc, ['chestPain', 'diaphoresis'])];
  const aorta = any(enc, ['susAAS', 'cpTearing', 'backPain', 'pulseAsym', 'bpAsym', 'aoCTD', 'aoKnown']);
  const inj = injuryOf(enc); const sbp = val(enc, 'sbp'), dbp = val(enc, 'dbp');
  const aortaConflict = up([aorta.length > 0 && `Aortic features documented: ${nm(aorta).join(', ')}. Exclude dissection before antithrombotics.`]);

  if (a?.steMet) out.push({ id: 'stemi', title: 'ST elevation meeting STEMI threshold', dx: 'stemi', urgency: 'emergency', path: 'stemi', canAdd: true,
    support: up([`ST elevation in ${a.steLeads.join(', ')} (${a.territories.join(', ')})`, a.reciprocal.length > 0 && `Reciprocal depression in ${a.reciprocal.join(', ')}`, pain.length > 0 && nm(pain).join(', ')]),
    conflict: up([a.caveat, pain.length === 0 && 'No ischemic symptom documented', any(enc, ['cpPleuritic', 'cpPositional', 'rub']).length > 0 && 'Pericarditis features documented', ...aortaConflict]),
    missing: up([!enc.onsetAt && 'Symptom onset time', ...a.prompts]), criteria: '5th UDMI Table 5: new J-point elevation in two contiguous leads, ≥1 mm (V2–V3: ≥2.5 mm men <40, ≥2 mm men ≥40, ≥1.5 mm women).', tests: ['Repeat ECG every 10–15 min', 'Compare with an old ECG', 'Bedside echo'], refs: ['udmi5', 'acs25'] });
  else if (g && eqOf(enc)) { const q = eqOf(enc)!; out.push({ id: 'stemieq', title: 'STEMI-equivalent ECG pattern', dx: 'acs', urgency: 'emergency', path: q.go ?? 'stemi', canAdd: true,
    support: up([q.t, pain.length > 0 && nm(pain).join(', ')]), conflict: up([pain.length === 0 && 'No ischemic symptom documented', ...aortaConflict]), missing: up([!enc.onsetAt && 'Symptom onset time', q.id === 'posterior' && 'V7–V9']), criteria: '2022 ACC chest pain pathway: posterior STEMI, LBBB or paced rhythm with Sgarbossa criteria, de Winter and hyperacute T waves call for the same urgency as STEMI. aVR elevation with widespread depression suggests left main or multivessel ischemia.', tests: ['Repeat ECG every 10–15 min', 'Compare with an old ECG', 'Bedside echo'], refs: ['cp22', 'udmi5', 'acs25'] }); }
  else if ((g?.conduction === 'LBBB' || g?.conduction === 'paced') && isch.length) out.push({ id: 'lbbb', title: 'Ischemic symptoms with LBBB or paced rhythm', dx: 'acs', urgency: 'emergency', path: 'stemi', canAdd: true, support: [nm(isch).join(', '), a?.caveat ?? ''], conflict: aortaConflict, missing: ['Sgarbossa and modified criteria'], criteria: 'Standard ST thresholds do not apply; Sgarbossa or modified criteria support occlusion.', tests: ['Sgarbossa calculator', 'Old ECG', 'Bedside echo'], refs: ['sgar', 'udmi5'] });
  else if (isch.length || (a && !a.caveat && a.stdLeads.length > 0)) out.push({ id: 'nste', title: 'Possible acute coronary syndrome', dx: 'acs', urgency: 'urgent', path: 'nsteacs', canAdd: true,
    support: up([nm(isch).join(', '), ...ecgIschemia(enc), any(enc, ['hxCAD', 'hxMI', 'hxPCI', 'hxCABG']).length > 0 && 'Known coronary disease', inj.status === 'suspected MI' && 'Troponin pattern with ischemia']),
    conflict: up([any(enc, ['cpRepro']).length > 0 && 'Pain reproducible by palpation (does not exclude ACS)', any(enc, ['cpPleuritic', 'cpPositional']).length > 0 && 'Pleuritic or positional pain', inj.status === 'none demonstrated' && inj.text, ...aortaConflict]),
    missing: up([!g && '12-lead ECG', !enc.onsetAt && 'Symptom onset time', ...inj.missing]), criteria: 'Unstable angina is diagnosed only after MI is excluded with serial troponin (5th UDMI).', tests: ['Serial ECG', 'Serial troponin, same assay'], refs: ['acs25', 'udmi5'] });

  if (['acute injury', 'elevated, undetermined', 'chronic injury', 'suspected MI'].includes(inj.status)) {
    const mi = inj.status === 'suspected MI';
    out.push({ id: 'injury', title: mi ? 'Acute injury with ischemia: MI criteria elements documented' : inj.status === 'acute injury' ? 'Acute myocardial injury' : inj.status === 'chronic injury' ? 'Chronic myocardial injury' : 'Elevated troponin, not yet classified', dx: mi ? (a?.steMet ? 'stemi' : 'nstemi') : inj.status === 'chronic injury' ? 'cmi' : inj.status === 'acute injury' ? 'ami' : undefined, urgency: mi ? 'urgent' : 'routine', canAdd: inj.status !== 'elevated, undetermined',
      support: [inj.text], conflict: up([is(enc, 'shkInfect') && 'Infection documented: consider injury or secondary MI from supply–demand mismatch', is(enc, 'hxCKD') && 'CKD can cause chronic elevation', inj.ischemia.length === 0 && 'No evidence of ischemia documented']), missing: inj.missing, criteria: '5th UDMI: MI needs acute injury (rise/fall, ≥1 value above the sex-specific 99th percentile) PLUS evidence of ischemia. Then classify as primary, secondary or procedure-related.', tests: ['Serial troponin', 'Echo for new regional wall motion abnormality'], refs: ['udmi5'] });
  }

  const hf = hfEvidence(enc); const np = npSupport(enc);
  if ((hf.symptoms.length && hf.signs.length) || is(enc, 'apeNow') || (is(enc, 'hxHF') && (hf.symptoms.length || hf.signs.length))) {
    const ph = efPhenotype(enc, set.hf); const known = is(enc, 'hxHF');
    out.push({ id: 'hf', title: known ? 'Possible decompensated heart failure' : 'Possible new heart failure', dx: known ? 'adchf' : 'ahf', urgency: is(enc, 'apeNow') || is(enc, 'severeRD') ? 'emergency' : 'urgent', path: is(enc, 'apeNow') ? 'ape' : undefined, canAdd: true,
      support: up([hf.symptoms.length > 0 && nm(hf.symptoms).join(', '), hf.signs.length > 0 && nm(hf.signs).join(', '), known && 'Previous heart failure', np === 'raised' && 'Natriuretic peptide in the rule-in range', ph.result !== 'undetermined' && ph.why]),
      conflict: up([np === 'low' && 'Natriuretic peptide is low: acute HF is less likely (can be low in obesity, HFpEF)', is(enc, 'fever') && 'Fever or productive cough', is(enc, 'wheeze') && 'Wheeze or airway disease', ...ph.caution]), missing: up([np === 'unknown' && 'BNP or NT-proBNP', lvefNow(enc) === undefined && 'Echocardiogram / LVEF', !enc.findings['jvp'] && 'JVP', !lastEcg(enc) && '12-lead ECG']),
      criteria: '2026 Universal Definition: symptoms and signs plus laboratory or imaging evidence of congestion or low output, from a structural or functional cardiac abnormality. No single test is enough.', tests: ['NT-proBNP/BNP', 'Echo', 'Chest X-ray or lung ultrasound', 'Creatinine, Na, K'], refs: ['udhf2', 'hf22', 'eschf26'] });
  } else if (any(enc, ['edema', 'bipedalEdema']).length && !hf.symptoms.length) out.push({ id: 'edema', title: 'Edema without other evidence of heart failure', urgency: 'routine', canAdd: false, support: nm(any(enc, ['edema', 'bipedalEdema', 'edLiver', 'edNeph', 'edVen', 'edDrug'])), conflict: ['Edema alone does not establish heart failure'], missing: up([!enc.findings['jvp'] && 'JVP', np === 'unknown' && 'BNP or NT-proBNP', !latest(enc, 'cr') && 'Creatinine']), criteria: 'Look for renal, hepatic, venous and drug causes.', tests: ['Urinalysis, albumin, creatinine, liver tests'], refs: ['udhf2'] });

  const sh = shock(enc);
  if (['undifferentiated', 'cardiogenic suspected', 'mixed suspected', 'obstructive suspected', 'low BP only'].includes(sh.state)) {
    const T: Record<string, string> = { undifferentiated: 'Shock, cause not yet established', 'cardiogenic suspected': 'Possible cardiogenic shock', 'mixed suspected': 'Possible mixed shock (cardiac plus another cause)', 'obstructive suspected': 'Possible obstructive shock', 'low BP only': 'Low blood pressure, perfusion not shown to be impaired' };
    out.push({ id: 'shock', title: T[sh.state]!, dx: sh.state === 'cardiogenic suspected' || sh.state === 'mixed suspected' ? 'cs' : undefined, canAdd: sh.state === 'cardiogenic suspected' || sh.state === 'mixed suspected', urgency: sh.state === 'low BP only' ? 'urgent' : 'emergency', path: 'shock',
      support: up([...sh.support, sh.cardiac.length > 0 && 'Cardiac contribution: ' + sh.cardiac.join(', ')]), conflict: up([sh.other.length > 0 && 'Other cause documented: ' + sh.other.join(', '), sh.cardiac.length === 0 && 'No cardiac contribution documented', sh.state === 'low BP only' && 'Hypotension alone is not cardiogenic shock']), missing: sh.missing, criteria: 'SCAI 2026: stage by perfusion, not pressure alone. Hypoperfusion with normal BP is still stage C; treatment intensity does not set the stage.', tests: ['Lactate', 'Bedside echo', 'ECG', 'Urine output'], refs: ['scai26'] });
  }

  const peRisk = any(enc, ['hxVTE', 'immob', 'cancer', 'estrogen', 'unilatLeg', 'hemoptysis']); const peSx = any(enc, ['dysAcute', 'dyspneaRest', 'cpPleuritic', 'syncope', 'chestPain']);
  if (is(enc, 'susPE') || (peRisk.length && peSx.length)) out.push({ id: 'pe', title: 'Consider pulmonary embolism', dx: 'pe', urgency: is(enc, 'susPE') ? 'emergency' : 'urgent', path: 'pe', canAdd: true, support: nm([...any(enc, ['susPE']), ...peRisk, ...peSx]), conflict: up([hf.signs.length >= 2 && 'Signs of heart failure could explain the dyspnea', is(enc, 'fever') && 'Fever or productive cough']), missing: up([!latest(enc, 'ddimer') && 'Pretest probability, then D-dimer or CTPA', !lastEcho(enc) && 'RV assessment']), criteria: 'Assess pretest probability first. Severity (AHA/ACC 2026 Categories A–E) is a separate step once PE is diagnosed.', tests: ['Pretest probability score', 'D-dimer if not high probability', 'CTPA', 'Bedside echo if unstable'], refs: ['pe26'] });

  if (is(enc, 'susAAS') || aorta.filter((x) => x !== 'susAAS').length >= 2 || is(enc, 'cpTearing')) out.push({ id: 'aas', title: 'Consider acute aortic syndrome', dx: 'aas', urgency: 'emergency', path: 'aas', canAdd: true, support: nm(aorta), conflict: up([not(enc, 'pulseAsym') && not(enc, 'bpAsym') && 'No pulse or BP asymmetry (does not exclude dissection)']), missing: up([!enc.findings['bpAsym'] && 'BP in both arms', !enc.findings['pulseAsym'] && 'Pulse comparison', 'CT aortography']), criteria: 'High-risk condition, pain or examination features. A low score does not exclude it if concern remains.', tests: ['CT aortography', 'Bedside echo: root, AR, effusion'], refs: ['ao22'] });

  const ec = lastEcho(enc); const eff = ec?.effusion && ec.effusion !== 'none';
  const tamp = up([is(enc, 'susTamponade') && 'clinical suspicion', ec?.raCollapse === 'present' && 'RA collapse', ec?.rvCollapse === 'present' && 'RV collapse', eff && is(enc, 'jvp') && 'elevated JVP', eff && (is(enc, 'hypotension') || (sbp !== undefined && sbp < 90)) && 'hypotension']);
  if (tamp.length && (eff || is(enc, 'susTamponade'))) out.push({ id: 'tamp', title: 'Possible cardiac tamponade', dx: 'tamp', urgency: 'emergency', path: 'tamponade', canAdd: true, support: up([eff && `${ec!.effusion} pericardial effusion`, ...tamp]), conflict: up([ec?.effusion === 'none' && 'No effusion on echo']), missing: up([!ec && 'Bedside echo', 'Pulsus paradoxus']), criteria: 'Tamponade is a clinical diagnosis supported by echo; size of the effusion does not define it.', tests: ['Urgent echo', 'Cardiology/CTVS referral'], refs: [] });
  else if (eff) out.push({ id: 'eff', title: 'Pericardial effusion, tamponade not shown', dx: 'peff', urgency: 'routine', canAdd: true, support: [`${ec!.effusion} pericardial effusion`], conflict: ['No hemodynamic evidence of tamponade recorded'], missing: up([!enc.findings['jvp'] && 'JVP', ec?.raCollapse === undefined && 'RA/RV collapse on echo', sbp === undefined && 'Blood pressure']), criteria: 'An effusion alone is not tamponade.', tests: ['Serial echo'], refs: [] });

  if (is(enc, 'rub') || (is(enc, 'cpPleuritic') && is(enc, 'cpPositional'))) out.push({ id: 'peri', title: 'Consider acute pericarditis', dx: 'periAc', urgency: 'urgent', canAdd: true, support: nm(any(enc, ['rub', 'cpPleuritic', 'cpPositional'])), conflict: up([a && a.reciprocal.length > 0 && 'Reciprocal ST depression favours occlusion']), missing: up([!g && '12-lead ECG', !ec && 'Echo for effusion']), criteria: 'Differential diagnosis prompt only; the 2025 ESC criteria were not verified for this build.', tests: ['CRP, troponin', 'Echo'], refs: ['esc25m'] });

  const tn = g ? tachyNote(g) : null;
  if (tn?.level === 'critical') out.push({ id: 'wct', title: 'Wide-complex tachycardia', dx: g?.rhythm === 'vt' ? 'vt' : 'wct', urgency: 'emergency', path: 'tachy', canAdd: true, support: [`Rate ${g!.rate}/min, QRS ${g!.qrs} ms`, tn.text], conflict: [], missing: up([!g!.regular && 'Regularity', 'Old ECG', !latest(enc, 'k') && 'Potassium']), criteria: 'Treat as ventricular tachycardia until proven otherwise.', tests: ['12-lead ECG', 'K, Mg', 'Troponin'], refs: ['als25'] });
  if (g?.rhythm === 'af' || g?.rhythm === 'afl') out.push({ id: 'af', title: g.rhythm === 'af' ? 'Atrial fibrillation on ECG' : 'Atrial flutter on ECG', dx: g.rhythm, urgency: is(enc, 'unstableTachy') ? 'emergency' : 'urgent', path: is(enc, 'unstableTachy') ? 'tachy' : undefined, canAdd: true, support: [`Physician-read rhythm${g.rate ? `, ${g.rate}/min` : ''}`], conflict: [], missing: up([!enc.onsetAt && 'Onset/duration (unknown duration is not recent onset)', !enc.findings['hxMechValve'] && 'Mechanical valve?', !enc.findings['hxMS'] && 'Moderate–severe mitral stenosis?', 'Anticoagulant and last dose']), criteria: is(enc, 'hxMechValve') || is(enc, 'hxMS') ? 'Mechanical valve or significant MS: stroke scores do not apply.' : 'Do not plan cardioversion without duration, anticoagulation and stability.', tests: ['Stroke risk score', 'TSH, K, Mg', 'Echo'], refs: [set.af === 'acc2023' ? 'af23' : 'af24'] });
  if (g && ['chb', 'avb2b'].includes(g.rhythm ?? '')) out.push({ id: 'avb', title: g.rhythm === 'chb' ? 'Complete heart block on ECG' : 'Mobitz II AV block on ECG', dx: g.rhythm, urgency: 'emergency', path: 'brady', canAdd: true, support: [`Physician-read rhythm${g.rate ? `, ${g.rate}/min` : ''}`, ...nm(any(enc, ['syncope', 'hypotension', 'alteredSensorium']))], conflict: [], missing: up([!latest(enc, 'k') && 'Potassium', 'AV-nodal drugs (beta-blocker, CCB, digoxin)']), criteria: 'High-grade AV block can progress without warning.', tests: ['K', 'Troponin', 'Pacing readiness'], refs: ['als25'] });

  if ((sbp !== undefined && sbp >= 180) || (dbp !== undefined && dbp >= 110)) {
    const T = ['todNeuro', 'todACS', 'todAPE', 'todAo', 'todRet', 'todAKI', 'todEcl']; const dmg = any(enc, [...T, 'apeNow', 'susAAS']); const bp = `BP ${sbp ?? '?'}/${dbp ?? '?'} mmHg`; const clear = T.slice(0, 6).every((x) => not(enc, x));
    out.push({ id: 'htn', title: dmg.length ? 'Possible hypertensive emergency' : clear ? 'Severe hypertension without acute organ damage' : 'Severe hypertension, organ damage not fully assessed', dx: dmg.length ? 'htnE' : clear ? 'htnS' : undefined, urgency: dmg.length ? 'emergency' : 'urgent', path: dmg.length ? 'htn' : undefined, canAdd: dmg.length > 0 || clear, support: [bp, ...nm(dmg)], conflict: up([dmg.length === 0 && 'No acute organ damage documented']), missing: T.slice(0, 6).filter((x) => !enc.findings[x]).map((x) => findingDef(x).label), criteria: 'A hypertensive emergency needs new or worsening organ damage, not a number alone. Current AHA wording avoids "urgency".', tests: ['Repeat BP', 'Creatinine, urinalysis', 'ECG, troponin if symptoms', 'Fundoscopy'], refs: ['hbp25'] });
  }
  const rank = { emergency: 0, urgent: 1, routine: 2 };
  return out.filter((x) => !enc.dismissed.includes(dismissKey(x))).sort((x, y) => rank[x.urgency] - rank[y.urgency]);
}

/** Essential data still missing for the selected presentations. */
export function missingFor(enc: Encounter, needs: { code: string; label: string }[]): string[] {
  return needs.filter((n) => {
    switch (n.code) {
      case 'onset': return !enc.onsetAt;
      case 'ecg': return !enc.ecgs.length;
      case 'np': return npSupport(enc) === 'unknown';
      case 'lvef': return lvefNow(enc) === undefined;
      case 'fundus': return !enc.findings['todRet'] || !enc.findings['todNeuro'];
      case 'sbp': return bestMap(enc) === undefined && latest(enc, 'sbp') === undefined;
      default: return !latest(enc, n.code);
    }
  }).map((n) => n.label);
}
export const bpText = (enc: Encounter): string | undefined => { const s = val(enc, 'sbp'), d = val(enc, 'dbp'); return s === undefined ? undefined : `${fmt(s, 0)}/${d === undefined ? '?' : fmt(d, 0)}`; };
