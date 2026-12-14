/** Clinical safety engine: critical flags and contradiction detection. Flags inform; they do not block the physician. */
import { any, ecgsByTime, is, lastEcg, lvefNow, lvefPriorLowest } from './encounter.ts';
import { hfEvidence, npSupport, shock } from './assess.ts';
import { findingDef } from './findings.ts';
import { bestMap, fmt, latest, series, trend, val } from './measures.ts';
import { ecgQtc, stAnalysis, tachyNote } from './ecg.ts';
import { interpret } from './ecginterp.ts';
import { HF_CODES } from './diagnosis.ts';
import { injuryOf } from './reasoning.ts';
import type { Alert, Encounter, Settings } from './types.ts';

/** Red flag -> emergency pathway. 'list' = open all pathways, because the sign does not point to one cause. */
export const FLAG_PATH: Record<string, string> = { pulseless: 'arrest', arrest: 'arrest', hypotension: 'shock', hypoperfusion: 'shock', alteredSensorium: 'list', ongoingPain: 'nsteacs', severeRD: 'list', apeNow: 'ape', hypoxemia: 'list', unstableTachy: 'tachy', unstableBrady: 'brady', susAAS: 'aas', susPE: 'pe', susTamponade: 'tamponade', susMech: 'mech' };

export function criticalFlags(enc: Encounter): Alert[] {
  const out: Alert[] = [];
  const add = (id: string, sev: Alert['sev'], msg: string, go?: string, why?: string) => out.push({ id, sev, msg, go, why });
  for (const id of Object.keys(FLAG_PATH)) if (is(enc, id)) add('rf-' + id, 'critical', findingDef(id).label, FLAG_PATH[id]);
  const s = val(enc, 'sbp'), mp = bestMap(enc);
  if (!is(enc, 'hypotension')) { if (s !== undefined && s < 90) add('v-sbp', 'critical', `SBP ${s} mmHg`, 'shock'); else if (mp && mp.value < 65) add('v-map', 'critical', `MAP ${fmt(mp.value, 0)} mmHg${mp.estimated ? ' (estimated)' : ''}`, 'shock'); }
  const o = val(enc, 'spo2'); if (o !== undefined && o < 90 && !is(enc, 'hypoxemia')) add('v-spo2', 'critical', `SpO₂ ${o}%`, 'list');
  const hr = val(enc, 'hr'); if (hr !== undefined) { if (hr >= 150 && !is(enc, 'unstableTachy')) add('v-hr', 'critical', `HR ${hr}/min: check stability and rhythm`, 'tachy'); if (hr < 40 && !is(enc, 'unstableBrady')) add('v-hrl', 'critical', `HR ${hr}/min: check perfusion and rhythm`, 'brady'); }
  const l = val(enc, 'lactate'); if (l !== undefined && l >= 4) add('v-lac', 'critical', `Lactate ${fmt(l)} mmol/L`, 'shock');
  const k = val(enc, 'k'); if (k !== undefined && (k >= 6.5 || k < 2.5)) add('v-k', 'critical', `Potassium ${fmt(k)} mmol/L`, undefined, 'Arrhythmia risk: repeat and review the ECG now.');
  const g = lastEcg(enc);
  if (g) {
    const a = stAnalysis(g, enc.sex, enc.age); const bbb = g.conduction === 'LBBB' || g.conduction === 'paced'; if (a.steMet && !bbb) add('e-ste', 'critical', `ST elevation meets threshold: ${a.steLeads.join(', ')}`, 'stemi', a.caveat ? `${a.caveat} Do not dismiss it on that basis alone.` : 'Do not wait for troponin.');
    // Patterns named by the interpretation that the checks here do not already cover (STEMI equivalents, unreadable neighbor, rate with unnamed rhythm, wide QRS read as another rhythm).
    for (const x of interpret(g, { sex: enc.sex, age: enc.age, k: val(enc, 'k') }).impression) if (x.lvl === 'critical' && x.id && !['ste', 'rhy'].includes(x.id) && !(x.id === 'wct' && tachyNote(g)?.level === 'critical')) add('e-' + x.id, 'critical', x.t.replace(/\.$/, '').split(':')[0]!.slice(0, 90), x.go, x.t);
    { const r = interpret(g, { sex: enc.sex, age: enc.age }).impression.find((x) => x.id === 'rhy' && x.lvl === 'critical'); if (r && !tachyNote(g) && !['vf', 'vt', 'chb', 'avb2b'].includes(g.rhythm ?? '')) add('e-rhy', 'critical', r.t.replace(/\.$/, '').split(':')[0]!, r.go, r.t); }
    const t = tachyNote(g); if (t?.level === 'critical') add('e-wct', 'critical', 'Wide-complex tachycardia', 'tachy', t.text);
    if (g.rhythm === 'vf' || g.rhythm === 'vt') add('e-v', 'critical', g.rhythm === 'vf' ? 'Ventricular fibrillation recorded' : 'Ventricular tachycardia recorded', g.rhythm === 'vf' ? 'arrest' : 'tachy');
    if (g.rhythm === 'chb' || g.rhythm === 'avb2b') add('e-avb', 'critical', g.rhythm === 'chb' ? 'Complete heart block recorded' : 'Mobitz II block recorded', 'brady');
    const q = ecgQtc(g); if (q && q.fridericia >= 500 && !q.wide) add('e-qt', 'warning', `QTc ${fmt(q.fridericia, 0)} ms (Fridericia)`, undefined, 'Torsades risk: review QT-prolonging drugs, K and Mg.');
  }
  return out;
}

export function contradictions(enc: Encounter, set: Settings): Alert[] {
  const out: Alert[] = [];
  const add = (id: string, sev: Alert['sev'], msg: string, why?: string, go?: string) => out.push({ id, sev, msg, why, go });
  const dx = enc.dx; const live = (c: string) => dx.items.find((x) => x.code === c && x.certainty !== 'excluded' && x.certainty !== 'differential');
  const asserted = (c: string) => { const x = live(c); return x && (x.certainty === 'confirmed' || x.certainty === 'probable'); };
  const inj = injuryOf(enc); const ef = lvefNow(enc)?.value, prior = lvefPriorLowest(enc);
  const hfDx = HF_CODES.some((c) => live(c));
  // Heart failure
  if (dx.phenotype === 'HFpEF') { if (ef !== undefined && ef < 50) add('c-hfpef-ef', 'warning', `HFpEF selected but LVEF is ${ef}%`); const h = hfEvidence(enc); if (!h.symptoms.length || (npSupport(enc) !== 'raised' && h.signs.length < 2)) add('c-hfpef', 'warning', 'HFpEF selected without enough supporting evidence', 'Needs symptoms plus raised natriuretic peptide or congestion, and a structural or functional abnormality. Preserved LVEF alone is not enough.'); }
  if (dx.phenotype === 'HFimpEF' && (prior === undefined || prior > 40)) add('c-hfimp', 'warning', 'HFimpEF selected without an earlier LVEF of 40% or less', 'Add the previous echocardiogram.');
  if (dx.phenotype === 'HFrEF' && ef !== undefined && ef > (set.hf === 'esc2026' ? 49 : 40)) add('c-hfref', 'warning', `HFrEF selected but LVEF is ${ef}%`);
  if (dx.phenotype === 'HFmrEF') { if (set.hf === 'esc2026') add('c-mref-fw', 'warning', 'HFmrEF selected, but the ESC 2026 framework in Settings removed it'); else if (ef !== undefined && (ef <= 40 || ef >= 50)) add('c-hfmref', 'warning', `HFmrEF selected but LVEF is ${ef}%`); }
  if (dx.phenotype && dx.phenotype !== 'undetermined' && ef === undefined) add('c-ph-noef', 'warning', 'EF phenotype selected but no LVEF is recorded');
  if (HF_CODES.filter((c) => live(c)).length > 1) add('c-hf2', 'warning', 'More than one heart failure state selected');
  if (hfDx && dx.stage && ['A', 'B'].includes(dx.stage)) add('c-stage', 'warning', `Heart failure diagnosed but ACC/AHA Stage ${dx.stage} selected`, 'Symptomatic heart failure is stage C or D.');
  if (live('lvsd') && ef !== undefined && ef >= 55) add('c-lvsd', 'warning', `LV systolic dysfunction selected but LVEF is ${ef}%`);
  // MI
  if (live('stemi') && live('nstemi')) add('c-mi2', 'warning', 'STEMI and NSTEMI both selected', 'If these are separate events, say so in the text.');
  const mi = (['stemi', 'nstemi'] as const).find((c) => asserted(c));
  if (mi && inj.status !== 'suspected MI') { const ste = lastEcg(enc) && stAnalysis(lastEcg(enc)!, enc.sex, enc.age).steMet; if (mi === 'nstemi' || !ste) add('c-mi', 'warning', `${mi.toUpperCase()} marked ${live(mi)!.certainty}, but the MI criteria are not documented`, `Troponin assessment: ${inj.status}. The 5th UDMI needs acute injury plus evidence of ischemia.`); }
  if (live('stemi') && lastEcg(enc)) { const a = stAnalysis(lastEcg(enc)!, enc.sex, enc.age); if (!a.steMet && !a.caveat && a.assessed > 0) add('c-ste', 'advisory', 'STEMI selected, but the ST elevation threshold is not documented on the latest ECG', 'It may be documented as a STEMI equivalent.'); }
  if (live('ua') && ['acute injury', 'suspected MI'].includes(inj.status)) add('c-ua', 'warning', 'Unstable angina selected, but troponin shows acute injury');
  if (dx.killip && !live('stemi') && !live('nstemi') && !live('acs')) add('c-killip', 'advisory', 'Killip class recorded without an MI/ACS diagnosis', 'Killip applies to acute MI.');
  // Shock and profile
  if (live('cs')) { const s = shock(enc); if (!s.cardiac.length) add('c-cs-card', 'warning', 'Cardiogenic shock selected without a documented cardiac contribution'); if (s.state === 'not assessed' || s.state === 'no evidence' || s.state === 'low BP only') add('c-cs-perf', 'warning', 'Cardiogenic shock selected without documented hypoperfusion', 'Record the perfusion exam, lactate and urine output.'); }
  if (is(enc, 'warmExt') && any(enc, ['coldExt', 'mottling']).length) add('c-warmcold', 'warning', 'Warm and cold extremities are both recorded');
  if (dx.profile?.startsWith('warm') && any(enc, ['coldExt', 'mottling']).length) add('c-prof', 'warning', `Profile "${dx.profile}" conflicts with cold or mottled extremities`);
  if (dx.profile?.startsWith('cold') && is(enc, 'warmExt') && !is(enc, 'coldExt')) add('c-prof2', 'advisory', `Profile "${dx.profile}" conflicts with warm extremities`);
  if (is(enc, 'awake') && is(enc, 'alteredSensorium')) add('c-mental', 'warning', '"Awake and coherent" and "altered sensorium" are both recorded');
  if (enc.stability === 'stable' && criticalFlags(enc).some((x) => x.sev === 'critical')) add('c-stable', 'critical', 'Marked hemodynamically stable while critical findings are present');
  // Rhythm
  const rh = dx.items.filter((x) => ['nsr', 'af', 'afl', 'svt', 'vt', 'vf', 'chb', 'jr', 'st', 'sb'].includes(x.code) && x.certainty !== 'excluded' && x.certainty !== 'differential').map((x) => x.code);
  if (rh.length > 1) add('c-rhy', 'warning', rh.includes('nsr') && rh.includes('chb') ? 'Normal sinus rhythm and complete heart block are both selected' : 'More than one primary rhythm is selected', 'If the rhythm changed over time, record it on separate ECGs.');
  if (is(enc, 'regRhythm') && is(enc, 'irregRhythm')) add('c-reg', 'warning', 'Regular and irregular rhythm are both recorded on examination');
  for (const g of ecgsByTime(enc)) { if (g.rhythm === 'nsr' && g.rate !== undefined && (g.rate > 100 || g.rate < 60)) add('c-nsr' + g.id, 'warning', `ECG read as normal sinus rhythm at ${g.rate}/min`); if (g.rhythm === 'af' && g.regular === 'regular') add('c-afreg' + g.id, 'advisory', 'ECG read as AF but marked regular', 'Consider AF with complete heart block, flutter, or a paced rhythm.'); if (g.qt !== undefined && g.qrs !== undefined && g.qrs >= g.qt) add('c-qt' + g.id, 'warning', 'QRS duration is not shorter than the QT interval'); if (Date.parse(g.at) > Date.now() + 300e3) add('c-fut' + g.id, 'warning', 'An ECG is dated in the future'); }
  // Vitals and chronology
  const s = latest(enc, 'sbp'), d = latest(enc, 'dbp'); if (s && d && s.at === d.at && d.value >= s.value) add('c-bp', 'warning', `Diastolic (${d.value}) is not lower than systolic (${s.value})`);
  if (enc.measurements.some((m) => Date.parse(m.at) > Date.now() + 300e3)) add('c-fut', 'warning', 'A measurement is dated in the future');
  if (enc.onsetAt && Date.parse(enc.onsetAt) > Date.now() + 300e3) add('c-onset', 'warning', 'Symptom onset is in the future');
  for (const c of ['trop', 'cr', 'hb', 'mg', 'ca', 'bun', 'ddimer']) { const t = trend(enc, c); if (t?.warning) add('c-u-' + c, 'warning', t.warning); }
  if (series(enc, 'trop').some((m) => m.url99 === undefined)) add('c-url', 'advisory', 'Troponin has no 99th-percentile limit recorded', 'It cannot be called normal or elevated without it.');
  // Antithrombotic safety in undifferentiated chest pain
  if ((live('acs') || live('stemi') || live('nstemi')) && any(enc, ['susAAS', 'cpTearing', 'pulseAsym', 'bpAsym']).length) add('c-aas', 'critical', 'Aortic syndrome features with a working ACS diagnosis', 'Exclude dissection before antithrombotic or fibrinolytic therapy.', 'aas');
  return out;
}
const RANK = { critical: 0, warning: 1, advisory: 2 };
export function allAlerts(enc: Encounter, set: Settings): Alert[] { return [...criticalFlags(enc), ...contradictions(enc, set)].sort((a, b) => RANK[a.sev] - RANK[b.sev]); }
