/**
 * Proposed management. The physician ticks what to use; nothing is pre-ticked and nothing is ordered.
 * Every item is checked against this patient: 'stop' = documented contraindication, 'care' = caution, 'need' = information missing.
 * No flag is NOT clearance. Doses come only from sources read for this build and stay hidden until the physician turns them on.
 */
import { any, is, lastEcg, lvefNow } from './encounter.ts';
import { profile, shock } from './assess.ts';
import { stAnalysis, tachyNote } from './ecg.ts';
import { lysisReview } from './emergency.ts';
import { bestMap, creatinineMgDl, fmt, latest, val } from './measures.ts';
import { suggest, type Suggestion } from './reasoning.ts';
import { calcDef, ckdEpi2021, evaluate, inheritedInputs } from './calculators.ts';
import { scoreFor } from './scores.ts';
import type { Encounter, Settings } from './types.ts';

export type Phase = 'now' | 'next' | 'later';
export type Kind = 'Refer' | 'Test' | 'Treat' | 'Watch';
export interface Flag { lvl: 'stop' | 'care' | 'need'; msg: string }
export interface PlanItem { id: string; phase: Phase; kind: Kind; text: string; dose?: string; flags: Flag[] }
export interface Problem { id: string; title: string; status: 'working' | 'consider'; basis: string; goal?: string; items: PlanItem[]; avoid: string[]; worse: string[]; refs: string[] }
export const PHASES: { id: Phase; label: string }[] = [{ id: 'now', label: 'Now' }, { id: 'next', label: 'Next 24–48 hours' }, { id: 'later', label: 'Before discharge and follow-up' }];

type F = Flag | false | undefined | null | '';
const stop = (c: unknown, msg: string): F => (c ? { lvl: 'stop', msg } : false);
const care = (c: unknown, msg: string): F => (c ? { lvl: 'care', msg } : false);
const need = (c: unknown, msg: string): F => (c ? { lvl: 'need', msg } : false);

function facts(e: Encounter, s: Settings) {
  const g = lastEcg(e); const a = g ? stAnalysis(g, e.sex, e.age) : undefined; const cr = creatinineMgDl(e);
  const cg = evaluate(calcDef('cg'), inheritedInputs(calcDef('cg'), e), s); const t = `${e.meds} ; ${e.mgmt}`.toLowerCase(), al = e.allergies.toLowerCase();
  const med = (re: RegExp) => re.exec(t)?.[0];
  return {
    g, a, sbp: val(e, 'sbp'), map: bestMap(e)?.value, hr: g?.rate ?? val(e, 'hr'), rr: val(e, 'rr'), spo2: val(e, 'spo2'), k: val(e, 'k'), hb: hbG(e), plt: val(e, 'plt'), inr: val(e, 'inr'), lac: val(e, 'lactate'), ef: lvefNow(e)?.value, cr,
    crcl: cg.status === 'complete' ? Number(cg.value) : undefined, egfr: cr !== undefined && e.age !== undefined && e.sex ? ckdEpi2021(cr, e.age, e.sex === 'female') : undefined,
    asthma: is(e, 'wheeze'), prof: e.dx.profile && e.dx.profile !== 'undetermined' ? e.dx.profile : profile(e).result, sh: shock(e),
    aortic: any(e, ['susAAS', 'cpTearing', 'pulseAsym', 'bpAsym']).length > 0 || e.dx.items.some((x) => x.code === 'aas' && x.certainty !== 'excluded'),
    bleed: is(e, 'ly6') || is(e, 'shkBleed') || is(e, 'lr6'), inferior: !!a && a.steLeads.some((l) => ['II', 'III', 'aVF'].includes(l)), rvDone: !!g?.leads.V4R, rvSte: !!a && a.steLeads.some((l) => ['V3R', 'V4R'].includes(l)),
    pde5: med(/sildenafil|tadalafil|vardenafil/), oac: med(/warfarin|apixaban|rivaroxaban|dabigatran|edoxaban/), loop: med(/furosemide|bumetanide|torsemide|torasemide/), bb: med(/\w+olol|carvedilol/), acei: med(/\w+pril\b/), arb: med(/\w+sartan\b/), mra: med(/spironolactone|eplerenone|finerenone/), dig: med(/digoxin/), ccb: med(/verapamil|diltiazem/),
    alAsa: /aspirin|asa\b|nsaid/.test(al), alUnknown: !e.allergies.trim(), avb: ['avb2a', 'avb2b', 'chb'].includes(g?.rhythm ?? ''), hfSigns: any(e, ['apeNow', 'jvp', 'crackBasal', 'crackDiffuse', 's3']).length > 0,
    severeAS: e.dx.items.some((x) => x.code === 'as' && /severe|critical/i.test(x.severity ?? '') && x.certainty !== 'excluded'), onsetH: e.onsetAt ? (Date.now() - Date.parse(e.onsetAt)) / 36e5 : undefined,
    preexc: !!g && tachyNote(g)?.text.startsWith('Irregular wide') === true,
  };
}
function hbG(e: Encounter): number | undefined { const m = latest(e, 'hb'); return m ? (m.unit === 'g/L' ? m.value / 10 : m.value) : undefined; }
type X = ReturnType<typeof facts>;

class B {
  items: PlanItem[] = []; pid: string; consider: boolean;
  constructor(pid: string, consider: boolean) { this.pid = pid; this.consider = consider; }
  /** In a "consider" problem, treatment stays out until the physician makes it a working diagnosis. */
  add(phase: Phase, kind: Kind, key: string, text: string, flags: F[] = [], dose?: string): this { if (!(this.consider && (kind === 'Treat' || phase === 'later'))) this.items.push({ id: `${this.pid}.${key}`, phase, kind, text, dose, flags: flags.filter(Boolean) as Flag[] }); return this; }
}
const BLEED = (x: X): F[] => [stop(x.aortic, 'Aortic syndrome features documented: exclude dissection first'), stop(x.bleed, 'Active or recent bleeding documented'), care(x.plt !== undefined && x.plt < 100, `Platelets ${x.plt}`), care(x.hb !== undefined && x.hb < 8, `Hemoglobin ${fmt(x.hb!)} g/dL`)];
const ANTICO = (x: X): F[] => [...BLEED(x), care(x.oac, `Medication list mentions ${x.oac}`), care(x.crcl !== undefined && x.crcl < 30, `CrCl ${fmt(x.crcl ?? 0, 0)} mL/min: adjust`), need(x.cr === undefined, 'Creatinine')];
const NITRATE = (x: X): F[] => [stop(x.sbp !== undefined && x.sbp < 90, `SBP ${x.sbp}`), stop(x.rvSte, 'RV infarction pattern'), stop(x.pde5, `Medication list mentions ${x.pde5}`), care(x.severeAS, 'Severe aortic stenosis'), need(x.inferior && !x.rvDone, 'Right-sided ECG first (inferior ST elevation)'), need(x.sbp === undefined, 'Blood pressure'), need(!x.pde5, 'Ask about PDE-5 inhibitor use')];
const RAAS = (x: X): F[] => [stop(x.k !== undefined && x.k >= 5.5, `Potassium ${x.k}`), care(x.k !== undefined && x.k > 5 && x.k < 5.5, `Potassium ${x.k}`), care(x.sbp !== undefined && x.sbp < 100, `SBP ${x.sbp}`), care(x.cr !== undefined && x.cr > 2.5, `Creatinine ${fmt(x.cr ?? 0, 2)} mg/dL`), need(x.k === undefined || x.cr === undefined, 'Potassium and creatinine')];
const MRA = (x: X): F[] => [stop(x.k !== undefined && x.k > 5, `Potassium ${x.k}`), stop(x.egfr !== undefined && x.egfr <= 30, `eGFR ${fmt(x.egfr ?? 0, 0)}`), need(x.k === undefined || x.egfr === undefined, 'Potassium and eGFR')];
const BBLOCK = (x: X): F[] => [stop(x.prof.startsWith('cold') || ['cardiogenic suspected', 'mixed suspected'].includes(x.sh.state), 'Low output or shock'), stop(x.avb, 'AV block on ECG'), stop(x.hr !== undefined && x.hr < 50, `Heart rate ${x.hr}`), stop(x.g?.pr !== undefined && x.g.pr > 240, `PR ${x.g?.pr} ms`), care(x.hfSigns, 'Heart failure signs: hold until compensated'), care(x.asthma, 'Wheeze or airway disease'), care(x.sbp !== undefined && x.sbp < 100, `SBP ${x.sbp}`), need(!x.g, 'ECG')];
const O2 = (x: X): string => x.spo2 === undefined ? 'Oxygen only if SpO₂ is below 90%' : x.spo2 < 90 ? `Give oxygen: SpO₂ ${x.spo2}%` : `No routine oxygen: SpO₂ ${x.spo2}%`;
const STATIN = 'Atorvastatin 40–80 mg or rosuvastatin 20–40 mg daily';
const ASA = 'Aspirin 162–325 mg once (chewed, non-enteric), then 75–100 mg daily';
const UFH = 'UFH 60 IU/kg bolus (max 4,000 IU), then 12 IU/kg/h (max 1,000 IU/h)';

function gdmt(b: B, x: X, pheno: string | undefined): void {
  const red = pheno === 'HFrEF' || (x.ef !== undefined && x.ef <= 40);
  b.add('next', 'Treat', 'sglt2', 'SGLT2 inhibitor once stable, in hospital', [care(x.egfr !== undefined && x.egfr < 20, `eGFR ${fmt(x.egfr ?? 0, 0)}`), need(true, 'Ask about type 1 diabetes, ketoacidosis, fasting or genital infection')]);
  if (red) b.add('next', 'Treat', 'raas', x.acei ? 'Review RAAS inhibitor: on an ACE inhibitor; wait 36 hours before any switch to ARNI' : 'ARNI, or ACE inhibitor/ARB, when hemodynamically stable', RAAS(x)).add('next', 'Treat', 'bb', x.bb ? `Continue beta-blocker (${x.bb}) unless in shock; reduce if poorly perfused` : 'Start beta-blocker at low dose when euvolemic, not while decompensated', BBLOCK(x));
  if (red || pheno === 'HFpEF') b.add('next', 'Treat', 'mra', 'Mineralocorticoid receptor antagonist', MRA(x));
}

function build(id: string, e: Encounter, x: X, s: Settings, consider: boolean): Omit<Problem, 'status' | 'basis'> | null {
  const b = new B(id, consider); let title = '', goal: string | undefined, avoid: string[] = [], worse: string[] = [], refs: string[] = [];
  const done = () => ({ id, title, goal, items: b.items, avoid, worse, refs });
  switch (id) {
    case 'stemi': {
      title = 'STEMI'; goal = 'Open the artery: device within 90 min of first contact (120 min with transfer)'; refs = ['acs25', 'udmi5'];
      b.add('now', 'Refer', 'act', 'Activate cardiology or the PCI-capable center; attach defibrillator and monitor');
      const csh = ['cardiogenic suspected', 'mixed suspected'].includes(x.sh.state);
      if (csh) b.add('now', 'Treat', 'rev', 'Emergency revascularization for cardiogenic shock, whatever the time from onset');
      else if (e.pci === 'yes') b.add('now', 'Treat', 'ppci', 'Primary PCI', [care(x.onsetH !== undefined && x.onsetH > 24, 'Onset more than 24 h: only if ongoing ischemia or arrhythmia')]);
      else if (e.pci === 'no') {
        const ly = lysisReview(e.findings);
        if (x.onsetH !== undefined && x.onsetH > 12) b.add('now', 'Refer', 'xfer', 'Transfer for PCI: onset is beyond the 12-hour fibrinolysis window');
        else b.add('now', 'Treat', 'lysis', 'Fibrinolysis, decided with the consultant (onset <12 h, PCI not reachable in 120 min)', [stop(ly.level === 'stop', ly.text), need(ly.level === 'incomplete', 'Finish the contraindication checklist'), care(ly.level === 'caution', ly.text), stop(x.aortic, 'Aortic syndrome features documented'), need(x.onsetH === undefined, 'Symptom onset time'), stop(!!x.a && !x.a.steMet && x.a.stdLeads.length > 0, 'ST depression only: harmful unless true posterior MI'), care((e.age ?? 0) >= 75, 'Age 75 or above: higher bleeding risk; ask about reduced-dose tenecteplase')], 'Tenecteplase single bolus: <60 kg 30 mg; 60–69 kg 35 mg; 70–79 kg 40 mg; 80–89 kg 45 mg; ≥90 kg 50 mg. Streptokinase: local protocol.')
          .add('next', 'Refer', 'post', 'After fibrinolysis: transfer at once; angiography at 2–24 h; rescue PCI if ST resolution <50% (inferior <70%), pain or instability');
      } else b.add('now', 'Treat', 'reperf', 'Choose reperfusion: answer "Can PCI be reached within 120 minutes?"', [need(true, 'PCI access')]);
      b.add('now', 'Treat', 'asa', 'Aspirin loading dose', [stop(x.alAsa, 'Aspirin/NSAID allergy recorded'), ...BLEED(x), need(x.alUnknown, 'Allergies')], ASA)
        .add('now', 'Treat', 'p2y12', 'P2Y12 inhibitor: ticagrelor or prasugrel for PCI; clopidogrel with fibrinolysis', [...BLEED(x), care(is(e, 'hxStroke'), 'Previous stroke/TIA: no prasugrel'), need(!e.findings['hxStroke'], 'Ask about stroke/TIA before prasugrel')], 'PCI: ticagrelor 180 mg, or prasugrel 60 mg, or clopidogrel 600 mg. With fibrinolysis: clopidogrel 300 mg (75 mg if over 75 years)')
        .add('now', 'Treat', 'ac', 'Parenteral anticoagulant', ANTICO(x), `Primary PCI: UFH 70–100 IU/kg IV bolus at the cath lab, as the interventionalist directs. With fibrinolysis: ${UFH}; or enoxaparin <75 y 30 mg IV, then 1 mg/kg SC q12h (max 100 mg for each of the first 2 doses); ≥75 y 0.75 mg/kg SC q12h, no bolus (max 75 mg for each of the first 2 doses); CrCl <30: 1 mg/kg SC q24h`)
        .add('now', 'Treat', 'ntg', 'Nitrate for ongoing pain or hypertension', NITRATE(x)).add('now', 'Treat', 'o2', O2(x))
        .add('now', 'Test', 'labs', 'CBC, creatinine, K, Mg, PT/aPTT, glucose, troponin (do not wait for it)');
      if (x.inferior && !x.rvDone) b.add('now', 'Test', 'rv', 'Right-sided ECG (V3R–V4R)');
      b.add('now', 'Watch', 'mon', 'ECG every 15–30 min until reperfusion; BP, rhythm, pain')
        .add('next', 'Test', 'echo', 'Echo: LVEF, wall motion, RV, thrombus, mechanical complication').add('next', 'Treat', 'statin', 'High-intensity statin', [], STATIN).add('next', 'Treat', 'bb', 'Oral beta-blocker within 24 hours', BBLOCK(x)).add('next', 'Treat', 'acei', 'ACE inhibitor or ARB (LVEF ≤40%, anterior MI, hypertension or diabetes)', RAAS(x)).add('next', 'Watch', 'ccu', 'CCU/telemetry; watch for new murmur, shock, AV block')
        .add('later', 'Treat', 'dapt', 'DAPT for at least 12 months unless high bleeding risk; PPI if GI-bleed risk').add('later', 'Treat', 'mra', 'MRA if LVEF ≤40% with HF or diabetes', MRA(x)).add('later', 'Test', 'ldl', 'Lipids 4–8 weeks; add a non-statin if LDL ≥70 mg/dL').add('later', 'Refer', 'rehab', 'Cardiac rehabilitation, smoking cessation, follow-up');
      avoid = ['NSAIDs (other than aspirin)', 'Waiting for troponin', 'IV beta-blocker if any HF, low output or block']; worse = ['Pain or ST elevation returns: call for rescue PCI', 'Sudden hypotension or murmur: echo for rupture, VSD, acute MR', 'VF/VT: defibrillate or cardiovert']; return done();
    }
    case 'nste': {
      title = 'NSTE-ACS (NSTEMI / unstable angina)'; goal = 'Find who needs the cath lab now, and prevent progression'; refs = ['acs25', 'udmi5'];
      const unst = is(e, 'ongoingPain') || ['cardiogenic suspected', 'mixed suspected', 'low BP only'].includes(x.sh.state) || is(e, 'unstableTachy') || is(e, 'apeNow');
      b.add('now', 'Refer', 'inv', unst ? 'Immediate invasive strategy (<2 h): call cardiology. Ongoing pain or instability is documented' : 'Cardiology: invasive strategy within 24 h if high risk (dynamic ST change, rising troponin); otherwise before discharge')
        .add('now', 'Test', 'ecg', 'Repeat ECG every 15–30 min in the first hour and with any pain; add V7–V9').add('now', 'Test', 'trop', 'Serial troponin, same assay').add('now', 'Test', 'labs', 'CBC, creatinine, K, Mg, glucose, PT/aPTT')
        .add('now', 'Treat', 'asa', 'Aspirin loading dose', [stop(x.alAsa, 'Aspirin/NSAID allergy recorded'), ...BLEED(x), need(x.alUnknown, 'Allergies')], ASA)
        .add('now', 'Treat', 'ac', 'Parenteral anticoagulant', ANTICO(x), `${UFH}. Or enoxaparin 1 mg/kg SC q12h (q24h if CrCl <30). Or fondaparinux 2.5 mg SC daily (not if CrCl <30)`)
        .add('now', 'Treat', 'p2y12', 'P2Y12 inhibitor: timing with cardiology; upstream if angiography will be after 24 h', [...BLEED(x), care(is(e, 'hxStroke'), 'Previous stroke/TIA: no prasugrel')], 'Ticagrelor 180 mg, or clopidogrel 300–600 mg')
        .add('now', 'Treat', 'ntg', 'Nitrate for ongoing pain or hypertension', NITRATE(x)).add('now', 'Treat', 'o2', O2(x)).add('now', 'Watch', 'mon', 'Telemetry; pain, BP, rhythm')
        .add('next', 'Test', 'echo', 'Echo: LVEF and wall motion').add('next', 'Treat', 'statin', 'High-intensity statin', [], STATIN).add('next', 'Treat', 'bb', 'Oral beta-blocker within 24 hours', BBLOCK(x)).add('next', 'Treat', 'acei', 'ACE inhibitor or ARB (LVEF ≤40%, hypertension, diabetes)', RAAS(x))
        .add('later', 'Treat', 'dapt', 'DAPT for at least 12 months unless high bleeding risk; PPI if GI-bleed risk').add('later', 'Test', 'ldl', 'Lipids 4–8 weeks; add a non-statin if LDL ≥70 mg/dL').add('later', 'Refer', 'rehab', 'Cardiac rehabilitation, smoking cessation, follow-up');
      avoid = ['Fibrinolysis (harmful in ST depression alone)', 'NSAIDs (other than aspirin)']; worse = ['ST elevation appears: STEMI pathway', 'Refractory pain, shock, VT or pulmonary edema: cath lab within 2 hours']; return done();
    }
    case 'injury': title = 'Myocardial injury without proven MI'; goal = 'Find and treat the cause'; refs = ['udmi5'];
      b.add('now', 'Test', 'trop', 'Serial troponin, same assay; repeat ECG').add('now', 'Test', 'cause', 'Look for sepsis, hypoxemia, anemia, tachyarrhythmia, PE, heart failure, kidney disease').add('now', 'Treat', 'treat', 'Treat the underlying cause').add('next', 'Test', 'echo', 'Echo for new regional wall motion abnormality').add('next', 'Refer', 'card', 'Cardiology if ischemia appears or the cause is unclear').add('later', 'Test', 'cad', 'Assess coronary risk after recovery');
      avoid = ['Routine ACS antithrombotics for injury alone']; worse = ['Ischemic symptoms or ECG change: reassess as MI']; return done();
    case 'hf': {
      title = 'Acute decompensated heart failure'; goal = 'Relieve congestion, keep perfusion, remove the trigger'; refs = ['hf22', 'eschf26']; const cold = x.prof.startsWith('cold'), dry = x.prof.endsWith('dry');
      b.add('now', 'Treat', 'o2', O2(x) + '; sit upright');
      if (x.rr !== undefined && x.spo2 !== undefined ? x.rr > 25 && x.spo2 < 90 : is(e, 'severeRD')) b.add('now', 'Treat', 'niv', 'Start non-invasive ventilation early', [stop(is(e, 'alteredSensorium'), 'Altered sensorium: airway first'), care(x.sbp !== undefined && x.sbp < 90, `SBP ${x.sbp}`)]);
      b.add('now', 'Treat', 'loop', 'IV loop diuretic', [stop(dry, `Profile ${x.prof}: not congested`), care(cold, `Profile ${x.prof}: support perfusion first`), care(x.sbp !== undefined && x.sbp < 90, `SBP ${x.sbp}`), care(x.k !== undefined && x.k < 3.5, `Potassium ${x.k}: replace`), need(x.prof === 'undetermined', 'Perfusion and congestion profile')], x.loop ? `On ${x.loop}: give about twice the usual daily oral dose IV` : 'Furosemide 40 mg IV if not on a loop diuretic; about twice the daily oral dose if already on one');
      if (x.sbp === undefined || x.sbp > 110) b.add('now', 'Treat', 'vaso', 'IV vasodilator may be considered (SBP above 110)', NITRATE(x));
      if (cold) b.add('now', 'Refer', 'icu', 'Cold profile: ICU and cardiology; treat as possible cardiogenic shock');
      b.add('now', 'Test', 'labs', 'ECG, troponin, NT-proBNP or BNP, CBC, creatinine, Na, K, Mg, glucose, TSH; chest X-ray').add('now', 'Test', 'trig', 'Find the trigger: ischemia, arrhythmia, BP, infection, anemia, kidney, nonadherence, drugs')
        .add('now', 'Watch', 'resp', 'Check response: urine output ≥100 mL/h over 6 h, or spot urine Na ≥70 mEq/L at 2 h. If not met, double the dose or add a thiazide or acetazolamide')
        .add('next', 'Test', 'echo', 'Echo: LVEF, valves, RV, effusion').add('next', 'Watch', 'daily', 'Daily weight, intake/output, creatinine, Na, K, Mg').add('next', 'Treat', 'vte', 'VTE prophylaxis if not anticoagulated', BLEED(x)); gdmt(b, x, e.dx.phenotype);
      b.add('later', 'Watch', 'dry', 'Before discharge: no residual congestion; record dry weight').add('later', 'Treat', 'titr', 'Start all tolerated HF drugs before discharge; titrate over the first 6 weeks').add('later', 'Refer', 'fu', 'Clinic visit within 7–14 days with K and creatinine').add('later', 'Refer', 'dev', 'If LVEF ≤35% after 3 months of therapy: ICD/CRT evaluation');
      avoid = ['NSAIDs', 'Diltiazem or verapamil if LVEF is reduced', 'Routine opioids', 'Starting a beta-blocker while decompensated']; worse = ['SBP <90, cold or lactate rising: shock pathway', 'RR or work of breathing rising: NIV, then intubate', 'Poor urine output after escalation: nephrology, ultrafiltration']; return done();
    }
    case 'chf': title = 'Chronic heart failure'; goal = 'Complete disease-modifying therapy'; refs = ['hf22', 'hfpef26']; gdmt(b, x, e.dx.phenotype); b.add('next', 'Test', 'labs', 'Creatinine, K, CBC, ferritin and TSAT').add('later', 'Refer', 'fu', 'Titrate every 1–2 weeks with BP, K and creatinine').add('later', 'Refer', 'dev', 'If LVEF ≤35% after 3 months of therapy: ICD/CRT evaluation'); avoid = ['NSAIDs', 'Diltiazem or verapamil if LVEF is reduced']; worse = ['Weight up 2 kg in 3 days or orthopnea: early review']; return done();
    case 'shock': {
      title = x.sh.state === 'mixed suspected' ? 'Mixed shock' : x.sh.state === 'obstructive suspected' ? 'Obstructive shock' : x.sh.state === 'undifferentiated' ? 'Undifferentiated shock' : 'Cardiogenic shock'; goal = 'Restore perfusion (MAP ≥65, lactate falling, urine output) and fix the cause'; refs = ['scai26', 'acs25', 'eschf26'];
      b.add('now', 'Refer', 'team', 'Call ICU and cardiology; start transfer talks early if no cath lab').add('now', 'Test', 'echo', 'Bedside echo and 12-lead ECG now').add('now', 'Test', 'lac', 'Lactate, ABG, CBC, creatinine, K, troponin, liver tests; repeat lactate every 2–4 h')
        .add('now', 'Treat', 'ne', 'Norepinephrine if MAP stays below 65 (use TIMPEX Drips for the rate)', [need(x.map === undefined, 'MAP')]).add('now', 'Treat', 'ino', 'Inotrope if output stays low despite adequate pressure', [care(x.hr !== undefined && x.hr > 130, `Heart rate ${x.hr}`), need(x.ef === undefined && !e.findings['shkLV'], 'Echo: LV function')])
        .add('now', 'Treat', 'fluid', 'Small fluid challenge only if not congested', [stop(x.prof.endsWith('wet') || is(e, 'apeNow'), 'Congestion documented'), care(is(e, 'shkRV'), 'RV dysfunction: fluid can worsen it'), need(x.prof === 'undetermined', 'Volume status')]);
      if (e.dx.items.some((i) => ['stemi', 'nstemi', 'acs'].includes(i.code) && !['excluded', 'differential'].includes(i.certainty)) || x.a?.steMet) b.add('now', 'Treat', 'rev', 'MI-related: emergency culprit revascularization, whatever the time from onset');
      if (is(e, 'shkInfect')) b.add('now', 'Treat', 'abx', 'Infection suspected: cultures, then antibiotics without delay', [need(x.alUnknown, 'Allergies')]);
      if (is(e, 'shkBleed')) b.add('now', 'Treat', 'blood', 'Bleeding suspected: control the source, cross-match, transfuse'); if (is(e, 'susTamponade')) b.add('now', 'Refer', 'drain', 'Tamponade suspected: urgent drainage');
      b.add('now', 'Watch', 'mon', 'Arterial line, urinary catheter, hourly urine output, extremities and sensorium').add('next', 'Watch', 'scai', 'Restage SCAI and record the trend every few hours').add('next', 'Refer', 'mcs', 'If stage C–E and not improving: shock center, selected mechanical support').add('later', 'Treat', 'gdmt', 'Restart HF therapy only after weaning support');
      avoid = ['Beta-blockers, diltiazem, verapamil', 'Vasodilators while hypotensive', 'Routine IABP']; worse = ['Lactate rising or a second drug needed: SCAI D, escalate now', 'Arrest: CPR, ask about reversible cause']; return done();
    }
    case 'af': {
      title = 'Atrial fibrillation / flutter'; goal = 'Stable rate (usually below 110), stroke prevention, remove the trigger'; refs = [s.af === 'acc2023' ? 'af23' : 'af24', 'als25']; const bad = (x.ef !== undefined && x.ef <= 40) || x.hfSigns; const valve = is(e, 'hxMechValve') || is(e, 'hxMS') || e.dx.items.some((i) => i.code === 'ms' && i.certainty !== 'excluded');
      const unst = is(e, 'unstableTachy') || (x.sbp !== undefined && x.sbp < 90 && (x.hr ?? 0) > 110);
      if (unst) b.add('now', 'Treat', 'dccv', 'Unstable: synchronized cardioversion, initial ≥200 J biphasic', [care(x.hr !== undefined && x.hr < 130, 'Rate below 130: is AF the cause or the result?'), care(is(e, 'shkInfect'), 'Infection documented: AF may be secondary; treat sepsis too')]);
      if ((x.hr ?? 0) > 110 && !unst) { if (x.preexc) b.add('now', 'Treat', 'wpw', 'Irregular wide-complex: possible pre-excitation. Cardiovert or procainamide; no AV-nodal blocker'); else if (bad) b.add('now', 'Treat', 'rate', 'Rate control with IV amiodarone or digoxin (heart failure or LVEF ≤40%)', [care(x.dig, 'Already on digoxin'), care(x.k !== undefined && x.k < 3.5, `Potassium ${x.k}`), need(x.k === undefined, 'Potassium'), care(!e.onsetAt, 'Amiodarone may cardiovert: unknown AF duration')]); else b.add('now', 'Treat', 'rate', 'Rate control: IV beta-blocker, or diltiazem/verapamil', [...BBLOCK(x).filter((f) => f && !/Heart failure/.test(f.msg)), need(x.ef === undefined, 'LVEF: avoid diltiazem/verapamil if ≤40%')]).add('now', 'Treat', 'mgso4', 'IV magnesium as an adjunct', [care(x.cr !== undefined && x.cr > 2.5, 'Reduced kidney function')]); }
      b.add('now', 'Test', 'labs', 'K, Mg, TSH, CBC, creatinine; look for infection, PE, ischemia, alcohol, hypoxemia');
      const sc = scoreFor(s.af === 'acc2023' ? 'cha2ds2vasc' : 'cha2ds2va', e, s); const r = sc.result;
      b.add('now', 'Treat', 'oac', valve ? 'Anticoagulate with warfarin (mechanical valve or significant mitral stenosis); DOAC not suitable' : r.status === 'complete' ? `Oral anticoagulation decision: ${sc.def.name} ${r.display}. ${r.interp} DOAC preferred` : 'Oral anticoagulation decision', [...BLEED(x), care(x.crcl !== undefined && x.crcl < 30, `CrCl ${fmt(x.crcl ?? 0, 0)} mL/min`), need(!valve && r.status !== 'complete', `${sc.def.name} (needs ${sc.missing.map((m) => m.label.toLowerCase()).join(', ')})`), need(x.cr === undefined, 'Creatinine')]);
      b.add('next', 'Test', 'echo', 'Echo: LVEF, LA size, mitral valve').add('next', 'Treat', 'cv', 'Elective cardioversion: if AF ≥48 h or unknown duration (ESC 2024: ≥24 h), 3 weeks of anticoagulation or TEE first; 4 weeks after', [need(!e.onsetAt, 'AF onset')]).add('next', 'Refer', 'card', 'Cardiology: early rhythm control or ablation candidacy').add('later', 'Treat', 'risk', 'BP, weight, alcohol, sleep apnea, diabetes').add('later', 'Watch', 'fu', 'Rate, bleeding and creatinine at follow-up');
      avoid = [...(bad ? ['Diltiazem, verapamil or IV beta-blocker with decompensated or reduced-EF heart failure'] : []), 'AV-nodal blockers if pre-excited']; worse = ['Hypotension, chest pain, pulmonary edema: cardiovert']; return done();
    }
    case 'svt': title = 'Supraventricular tachycardia'; refs = ['als25', 'pha21']; b.add('now', 'Treat', 'vag', 'Vagal maneuvers (modified Valsalva)').add('now', 'Treat', 'ado', 'Adenosine, rapid IV push', [stop(x.asthma, 'Wheeze or asthma'), stop(x.preexc, 'Irregular wide-complex rhythm')], '6 mg rapid IV push with flush, then 12 mg').add('now', 'Treat', 'dccv', 'Synchronized cardioversion if unstable or drugs fail').add('next', 'Refer', 'ep', 'Cardiology/EP if recurrent or pre-excited').add('next', 'Test', 'labs', 'K, Mg, TSH; ECG in sinus rhythm for a delta wave'); worse = ['Hypotension or chest pain: cardiovert']; return done();
    case 'vt': title = 'Wide-complex / ventricular tachycardia'; goal = 'Treat as VT until proven otherwise'; refs = ['als25', 'pha21']; b.add('now', 'Treat', 'dccv', 'Unstable: synchronized cardioversion now. Pulseless or polymorphic: defibrillate').add('now', 'Treat', 'aad', 'Stable monomorphic: amiodarone or procainamide (not both); cardiovert if it persists', [care(x.sbp !== undefined && x.sbp < 90, `SBP ${x.sbp}: cardiovert instead`)], 'Amiodarone 150 mg IV over 10 min').add('now', 'Treat', 'lytes', 'Correct K and Mg', [need(x.k === undefined, 'Potassium')]).add('now', 'Test', 'cause', 'Troponin, old ECG, QT-prolonging drugs, echo').add('now', 'Refer', 'card', 'Cardiology; ICU').add('next', 'Refer', 'icd', 'ICD evaluation once reversible causes are excluded'); avoid = ['Verapamil or diltiazem (harm)', 'Adenosine if irregular, polymorphic or unstable']; worse = ['Loss of pulse: defibrillate and start CPR']; return done();
    case 'brady': title = 'High-grade AV block / symptomatic bradycardia'; refs = ['pha21']; b.add('now', 'Treat', 'atr', 'Atropine if symptomatic (may fail in Mobitz II or wide-QRS block)', [], '1 mg IV, may repeat to a total of 3 mg').add('now', 'Treat', 'tcp', 'Pads on; transcutaneous pacing if poorly perfused').add('now', 'Treat', 'inf', 'Dopamine or epinephrine infusion as a bridge (use TIMPEX Drips)').add('now', 'Treat', 'hold', `Stop AV-nodal drugs${x.bb || x.ccb || x.dig ? ` (list mentions ${[x.bb, x.ccb, x.dig].filter(Boolean).join(', ')})` : ''}`).add('now', 'Test', 'labs', 'K, creatinine, troponin, digoxin level, TSH').add('now', 'Refer', 'tvp', 'Cardiology: temporary wire and permanent pacemaker decision').add('next', 'Watch', 'mon', 'Continuous monitoring'); worse = ['Pauses, syncope or hypotension: pace now']; return done();
    case 'pe': title = 'Pulmonary embolism'; goal = 'Confirm, anticoagulate, rescue the RV if failing'; refs = ['pe26']; {
      const bad = ['undifferentiated', 'obstructive suspected', 'cardiogenic suspected'].includes(x.sh.state) || is(e, 'susPE') || (x.sbp !== undefined && x.sbp < 90);
      b.add('now', 'Test', 'dx', bad ? 'Too unstable for CT? Bedside echo for RV strain and leg ultrasound' : 'Pretest probability (Wells), then D-dimer or CTPA', [need(!bad && x.cr === undefined, 'Creatinine before contrast')]).add('now', 'Treat', 'ac', 'Anticoagulate: LMWH preferred over UFH if parenteral; DOAC if low risk. Start before imaging if probability is high', ANTICO(x));
      if (bad) b.add('now', 'Refer', 'pert', 'Call ICU/cardiology now (PE team): reperfusion decision').add('now', 'Treat', 'lys', 'Systemic thrombolysis or catheter therapy for persistent hypotension (Category E)', [...BLEED(x), need(lysisReview(e.findings).level === 'incomplete', 'Finish the contraindication checklist')]).add('now', 'Treat', 'ne', 'Norepinephrine for hypotension; fluids sparingly');
      b.add('now', 'Test', 'risk', 'Troponin, BNP, echo, lactate for the A–E category').add('next', 'Watch', 'mon', 'Category C–E: admit with monitoring; BP, SpO₂, lactate').add('later', 'Treat', 'dur', 'Anticoagulate at least 3 months; longer if no strong transient trigger').add('later', 'Refer', 'fu', 'Contact at 1 week; visit by 3 months; screen for CTEPD if still breathless'); }
      avoid = ['Large fluid boluses', 'Intubation without vasopressor ready']; worse = ['Hypotension or syncope: Category D–E, reperfusion decision']; return done();
    case 'aas': title = 'Acute aortic syndrome'; goal = 'SBP <120 and heart rate 60–80, if perfusion allows; image now'; refs = ['ao22']; b.add('now', 'Test', 'ct', 'CT aortography now; bedside echo for AR and effusion', [need(x.cr === undefined, 'Creatinine (do not delay imaging)')]).add('now', 'Refer', 'cts', 'Call CTVS and cardiology; type A needs emergency surgery').add('now', 'Treat', 'bb', 'IV beta-blocker first', [stop(x.sbp !== undefined && x.sbp < 100, `SBP ${x.sbp}: look for rupture or tamponade`), stop(x.avb || (x.hr !== undefined && x.hr < 60), 'Bradycardia or AV block'), care(x.asthma, 'Airway disease: consider diltiazem')]).add('now', 'Treat', 'vaso', 'Add an IV vasodilator only after rate control', [stop(x.sbp !== undefined && x.sbp < 120, `SBP ${x.sbp}`)]).add('now', 'Treat', 'pain', 'IV opioid analgesia').add('now', 'Test', 'labs', 'Cross-match, CBC, creatinine, lactate, troponin').add('now', 'Watch', 'art', 'Arterial line in the higher-pressure arm; pulses, neurologic status, urine output').add('next', 'Treat', 'b', 'Uncomplicated type B: medical therapy in ICU; endovascular repair if complicated').add('later', 'Refer', 'img', 'Lifelong BP control and serial imaging; screen family'); avoid = ['Antiplatelets, anticoagulants, fibrinolytics', 'Vasodilator before beta-blocker']; worse = ['Hypotension, syncope, new deficit: rupture, tamponade or malperfusion; surgery now']; return done();
    case 'htnE': { title = 'Hypertensive emergency'; refs = ['hbp25'];
      const t = is(e, 'todAo') || is(e, 'susAAS') ? 'Aortic: SBP below 120 quickly' : is(e, 'todEcl') ? 'Pre-eclampsia: SBP target 160; magnesium and OB now' : is(e, 'todNeuro') ? 'Encephalopathy: MAP down 20–25%. Stroke has its own targets: image first' : is(e, 'todAPE') || is(e, 'apeNow') || is(e, 'todACS') ? 'Pulmonary edema or ACS: SBP below 140' : is(e, 'todAKI') ? 'Kidney: MAP down 20–25% over several hours' : is(e, 'todRet') ? 'Retinal: MAP down about 15%' : 'MAP down by no more than about 25% in the first hour'; goal = t;
      b.add('now', 'Treat', 'iv', `Titratable IV drug in a monitored bed. ${t}`, [care(is(e, 'todAPE') || is(e, 'apeNow'), 'Pulmonary edema: nitrate and diuretic; avoid beta-blocker'), need(!any(e, ['todNeuro', 'todACS', 'todAPE', 'todAo', 'todRet', 'todAKI', 'todEcl', 'apeNow']).length, 'Organ damage')]).add('now', 'Test', 'w', 'ECG, troponin, creatinine, urinalysis, CBC with smear, chest X-ray, fundoscopy; CT head if neurologic').add('now', 'Watch', 'bp', 'BP every 5–15 min').add('now', 'Refer', 'icu', 'ICU-level care').add('next', 'Treat', 'po', 'Start oral drugs and wean the infusion over 24–48 h').add('later', 'Test', 'sec', 'Look for secondary causes and nonadherence'); avoid = ['Sublingual nifedipine', 'Dropping BP too fast']; worse = ['New deficit while lowering BP: raise the target, image']; return done(); }
    case 'htnS': title = 'Severe hypertension, no acute organ damage'; goal = 'Controlled over days, not minutes'; refs = ['hbp25']; b.add('now', 'Watch', 're', 'Rest 20–30 min, right cuff, repeat BP; treat pain, anxiety, full bladder').add('now', 'Treat', 'po', 'Restart or adjust oral medication').add('now', 'Test', 'w', 'Creatinine, urinalysis, ECG if not recent').add('later', 'Refer', 'fu', 'Clinic review within days; home BP'); avoid = ['IV drugs or rapid lowering', 'Sublingual nifedipine']; worse = ['Any organ-damage symptom: treat as an emergency']; return done();
    case 'tamp': title = 'Cardiac tamponade'; goal = 'Drain'; b.add('now', 'Refer', 'drain', 'Cardiology/CTVS: urgent pericardiocentesis or surgery (surgery if dissection or rupture)').add('now', 'Test', 'echo', 'Echo; coagulation, cross-match').add('now', 'Treat', 'fl', 'Small fluid bolus if hypovolemic, as a bridge').add('next', 'Test', 'fluid', 'Send fluid: cells, culture, cytology, TB (AFB, GeneXpert, ADA)').add('next', 'Watch', 'w', 'Drain output, repeat echo'); avoid = ['Diuretics and vasodilators', 'Positive-pressure ventilation before drainage if avoidable']; worse = ['Arrest: drain during resuscitation']; return done();
    case 'eff': title = 'Pericardial effusion'; b.add('now', 'Watch', 'w', 'BP, JVP, pulsus paradoxus; repeat echo').add('next', 'Test', 'cause', 'TB work-up, creatinine/BUN, TSH, ANA, malignancy screen').add('next', 'Refer', 'c', 'Cardiology if moderate to large'); worse = ['Hypotension or rising JVP: tamponade']; return done();
    case 'peri': title = 'Acute pericarditis'; refs = ['esc25m']; b.add('now', 'Test', 'w', 'ECG, troponin, CRP, CBC, creatinine, echo').add('now', 'Treat', 'nsaid', 'Aspirin or NSAID with colchicine', [stop(x.alAsa, 'Aspirin/NSAID allergy recorded'), care(x.cr !== undefined && x.cr > 1.5, `Creatinine ${fmt(x.cr ?? 0, 2)}`), care(x.oac, `On ${x.oac}`), care(is(e, 'hxCAD') || is(e, 'hxMI'), 'Coronary disease: prefer aspirin'), need(x.cr === undefined, 'Creatinine')]).add('now', 'Watch', 'hr', 'Admit if fever, large effusion, tamponade, raised troponin, anticoagulated or immunosuppressed').add('later', 'Watch', 'ex', 'Exercise restriction; taper with CRP; echo at follow-up'); worse = ['Hypotension or rising JVP: tamponade']; return done();
    case 'valve': title = 'Significant valve disease'; b.add('next', 'Test', 'echo', 'Formal echo with full valve quantification').add('next', 'Refer', 'c', 'Cardiology/CTVS: timing of intervention');
      if (e.dx.items.some((i) => i.code === 'as')) b.add('now', 'Watch', 'as', 'Aortic stenosis: protect preload; nitrates, vasodilators and diuretics with great care');
      if (e.dx.items.some((i) => i.code === 'ms')) b.add('now', 'Watch', 'ms', 'Mitral stenosis: control heart rate; warfarin if AF').add('later', 'Treat', 'rf', 'Rheumatic: secondary prophylaxis, balloon valvotomy assessment', [need(x.alUnknown, 'Penicillin allergy')]); worse = ['Syncope, angina or heart failure: urgent intervention review']; return done();
    case 'syncope': title = 'Syncope'; refs = ['csrs']; b.add('now', 'Test', 'w', 'ECG, orthostatic BP, glucose, hemoglobin; troponin if cardiac features').add('now', 'Watch', 'tele', 'Monitor if exertional, supine, no prodrome, heart disease or abnormal ECG', [care(any(e, ['synExert', 'synSupine', 'synNoPro', 'fhSCD', 'hxCMP', 'hxHF']).length > 0, 'High-risk feature documented: admit and monitor')]).add('next', 'Test', 'echo', 'Echo if murmur, heart disease or abnormal ECG').add('later', 'Refer', 'fu', 'Driving and work advice; follow-up'); worse = ['Recurrence or arrhythmia on monitor: cardiology']; return done();
    default: return null;
  }
}
const MAP: [string, string[], string[]][] = [['stemi', ['stemi'], ['stemi', 'lbbb']], ['nste', ['nstemi', 'ua', 'acs'], ['nste']], ['shock', ['cs', 'cShock'], ['shock']], ['aas', ['aas'], ['aas']], ['tamp', ['tamp'], ['tamp']], ['vt', ['vt', 'wct'], ['wct']], ['brady', ['chb', 'avb2b'], ['avb']], ['pe', ['pe'], ['pe']], ['hf', ['ahf', 'adchf', 'ape'], ['hf']], ['htnE', ['htnE'], ['htn']], ['af', ['af', 'afl'], ['af']], ['svt', ['svt'], []], ['injury', ['ami', 'cmi'], ['injury']], ['peri', ['periAc', 'peri'], ['peri']], ['eff', ['peff'], ['eff']], ['htnS', ['htnS'], []], ['chf', ['cchf'], []], ['valve', ['ms', 'as', 'mr', 'ar', 'ts', 'tr', 'rhd'], []]];

export function proposePlan(e: Encounter, s: Settings): Problem[] {
  const x = facts(e, s); const sg = suggest(e, s); const out: Problem[] = [];
  for (const [id, codes, sids] of MAP) {
    const its = e.dx.items.filter((i) => codes.includes(i.code)); const work = its.find((i) => !['differential', 'excluded'].includes(i.certainty)); const diff = its.find((i) => i.certainty === 'differential'); const ruled = its.length > 0 && its.every((i) => i.certainty === 'excluded');
    if (ruled) continue;
    let sug: Suggestion | undefined = sg.find((y) => sids.includes(y.id));
    if (id === 'htnE' && sug && !work && sug.dx !== 'htnE') { if (sug.dx === 'htnS' && !e.dx.items.some((i) => i.code === 'htnS')) { const p = build('htnS', e, x, s, true); if (p) out.push({ ...p, status: 'consider', basis: sug.title }); } sug = undefined; }
    if (id === 'shock' && sug && sug.title.startsWith('Low blood') && !work) sug = undefined;
    if (id === 'nste' && (e.dx.items.some((i) => i.code === 'stemi' && i.certainty !== 'excluded' && i.certainty !== 'differential'))) continue;
    if (id === 'chf' && e.dx.items.some((i) => ['ahf', 'adchf'].includes(i.code))) continue;
    if (!work && !diff && !sug) continue;
    // Hypoperfusion recorded by the physician is acted on as shock even before a cause is named.
    const act = !!work || (id === 'shock' && !!sug);
    const p = build(id, e, x, s, !act); if (!p || (!p.items.length)) continue;
    out.push({ ...p, status: act ? 'working' : 'consider', basis: !work && act ? 'Hypoperfusion recorded' : work ? `Working diagnosis (${work.certainty})` : diff ? 'Differential diagnosis' : `Suggested: ${sug!.title}` });
  }
  if (e.complaints.includes('syncope') || is(e, 'syncope')) { const p = build('syncope', e, x, s, false); if (p) out.push({ ...p, status: 'working', basis: 'Presenting problem' }); }
  return out.sort((a, b) => Number(a.status === 'consider') - Number(b.status === 'consider'));
}
/** Text for the report: only what the physician ticked, plus the free-text plan. Anything with a documented contraindication says so. */
export function planLines(e: Encounter, s: Settings): string[] {
  const ps = proposePlan(e, s); const out: string[] = []; const seen = new Set<string>();
  for (const ph of PHASES) {
    const xs = ps.flatMap((p) => p.items).filter((i) => i.phase === ph.id && e.planSel.includes(i.id) && !seen.has(i.text) && (seen.add(i.text), true));
    if (xs.length) { out.push(`${ph.label}:`); for (const i of xs) { const st = i.flags.filter((f) => f.lvl === 'stop'); out.push(`- ${i.text}${s.doses && i.dose ? ` (${i.dose})` : ''}${st.length ? ` [noted: ${st.map((f) => f.msg).join('; ')}]` : ''}`); } }
  }
  if (e.plan.trim()) out.push(...e.plan.trim().split('\n'));
  return out;
}
export const pciMatters = (e: Encounter, s: Settings): boolean => proposePlan(e, s).some((p) => p.id === 'stemi');

