/** Checklist catalogue and symptom pathways. `pos`/`neg` are the words used in reports. */
export interface FindingDef { id: string; label: string; pos: string; neg: string; kind: 'sx' | 'hx' | 'pe' | 'rf' }
const defs: FindingDef[] = [];
const add = (kind: FindingDef['kind'], rows: [string, string, string?, string?][]): string[] => rows.map(([id, label, pos, neg]) => {
  if (!defs.some((x) => x.id === id)) { const p = pos ?? lc(label); defs.push({ id, label, pos: p, neg: neg ?? 'no ' + p, kind }); }
  return id;
});
function lc(s: string): string { return /^[A-Z][a-z]/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s; }

const symptoms = add('sx', [
  ['chestPain', 'Chest pain'], ['chestHeaviness', 'Chest heaviness'], ['exertionalChest', 'Exertional chest discomfort'],
  ['doe', 'Dyspnea on exertion'], ['dyspneaRest', 'Dyspnea at rest'], ['orthopnea', 'Orthopnea'], ['pnd', 'Paroxysmal nocturnal dyspnea', 'PND'],
  ['bipedalEdema', 'Bipedal edema'], ['palpitations', 'Palpitations'], ['syncope', 'Syncope'], ['presyncope', 'Presyncope'], ['fatigue', 'Fatigue'],
  ['diaphoresis', 'Diaphoresis'], ['exerciseIntol', 'Exercise intolerance'], ['hemoptysis', 'Hemoptysis'], ['backPain', 'Sudden severe back pain'],
]);
const history = add('hx', [
  ['hxHTN', 'Hypertension'], ['hxDM', 'Diabetes mellitus'], ['hxDyslip', 'Dyslipidemia'], ['hxSmoke', 'Smoking, current', 'current smoker', 'non-smoker'], ['hxVape', 'Vaping'], ['hxObesity', 'Obesity'],
  ['hxCKD', 'Chronic kidney disease', 'CKD'], ['hxCAD', 'Coronary artery disease', 'CAD'], ['hxMI', 'Previous MI'], ['hxPCI', 'Previous PCI'], ['hxCABG', 'Previous CABG'],
  ['hxHF', 'Previous heart failure'], ['hxRHD', 'Rheumatic heart disease', 'RHD'], ['hxValve', 'Known valvular disease'], ['hxMechValve', 'Mechanical prosthetic valve'], ['hxMS', 'Moderate–severe mitral stenosis', 'moderate–severe mitral stenosis'],
  ['hxArr', 'Previous arrhythmia'], ['hxCMP', 'Cardiomyopathy'], ['hxPPM', 'Pacemaker'], ['hxICD', 'ICD', 'ICD in place', 'no ICD'], ['hxVTE', 'Previous venous thromboembolism', 'previous VTE'], ['chronicLung', 'Chronic lung disease (COPD, asthma)', 'chronic lung disease'],
  ['hxStroke', 'Previous stroke or TIA', 'previous stroke/TIA'], ['hxPAD', 'Peripheral arterial disease', 'PAD'], ['fhCVD', 'Family history, premature CVD', 'family history of premature CVD'], ['fhSCD', 'Family history, sudden cardiac death', 'family history of sudden cardiac death'],
]);
const redflags = add('rf', [
  ['pulseless', 'Pulselessness', 'pulseless', 'with pulse'], ['arrest', 'Suspected cardiac arrest'], ['hypotension', 'Hypotension'], ['hypoperfusion', 'Signs of tissue hypoperfusion'],
  ['alteredSensorium', 'Altered sensorium'], ['ongoingPain', 'Ongoing ischemic chest discomfort'], ['severeRD', 'Severe respiratory distress'], ['apeNow', 'Acute pulmonary edema'],
  ['hypoxemia', 'Significant hypoxemia'], ['unstableTachy', 'Unstable tachyarrhythmia'], ['unstableBrady', 'Unstable bradyarrhythmia'], ['susAAS', 'Suspected acute aortic syndrome'],
  ['susPE', 'Suspected high-risk pulmonary embolism'], ['susTamponade', 'Suspected cardiac tamponade'], ['susMech', 'Suspected mechanical complication of MI'],
]);
const general = add('pe', [['awake', 'Awake and coherent', 'awake and coherent', 'not awake and coherent'], ['respDistress', 'Respiratory distress'], ['diaphoresis', 'Diaphoresis'], ['pallor', 'Pallor'], ['cyanosis', 'Cyanosis'], ['alteredSensorium', 'Altered sensorium']]);
const perfusion = add('pe', [['warmExt', 'Warm extremities', 'warm extremities', 'extremities not warm'], ['coldExt', 'Cold extremities'], ['crt', 'Delayed capillary refill'], ['weakPulses', 'Weak peripheral pulses'], ['oliguria', 'Oliguria'], ['mottling', 'Mottling']]);
const congestion = add('pe', [['jvp', 'Elevated JVP', 'elevated JVP'], ['hjr', 'Hepatojugular reflux', 'hepatojugular reflux'], ['crackBasal', 'Bibasal crackles'], ['crackDiffuse', 'Diffuse crackles'], ['edema', 'Peripheral edema'], ['ascites', 'Ascites'], ['hepatomegaly', 'Hepatomegaly'], ['bLines', 'Pulmonary B-lines', 'B-lines on lung ultrasound', 'no B-lines'], ['cxrCong', 'Congestion on chest X-ray', 'pulmonary congestion on CXR', 'no pulmonary congestion on CXR']]);
const cardiac = add('pe', [['regRhythm', 'Regular rhythm', 'regular rhythm', 'rhythm not regular'], ['irregRhythm', 'Irregular rhythm', 'irregular rhythm'], ['apex', 'Displaced apex beat'], ['heave', 'Parasternal heave'], ['thrill', 'Palpable thrill'], ['s3', 'S3 gallop', 'S3 gallop'], ['s4', 'S4 gallop', 'S4 gallop'], ['murmur', 'Murmur'], ['rub', 'Pericardial friction rub']]);
const vascular = add('pe', [['pulseAsym', 'Pulse asymmetry'], ['bpAsym', 'BP asymmetry between arms', 'inter-arm BP asymmetry'], ['pulseDeficit', 'Pulse deficit'], ['unilatLeg', 'Unilateral leg swelling'], ['padSigns', 'Signs of peripheral arterial insufficiency']]);

const cp = add('sx', [['cpRest', 'Pain at rest >20 min', 'rest pain >20 min', 'no prolonged rest pain'], ['cpArm', 'Radiates to arm, jaw or neck', 'radiation to arm/jaw/neck'], ['cpBack', 'Radiates to back', 'radiation to the back'], ['cpTearing', 'Abrupt, tearing or ripping', 'abrupt tearing pain'], ['cpPleuritic', 'Pleuritic', 'pleuritic pain'], ['cpPositional', 'Positional (better sitting forward)', 'positional pain'], ['cpRepro', 'Reproducible by palpation', 'pain reproducible on palpation'], ['cpVomit', 'After forceful vomiting', 'onset after forceful vomiting']]);
const dys = add('sx', [['dysAcute', 'Acute onset (hours–days)', 'acute onset of dyspnea'], ['fever', 'Fever or productive cough', 'fever/productive cough'], ['wheeze', 'Wheeze or known airway disease', 'wheeze/known airway disease']]);
const palp = add('sx', [['palpSudden', 'Sudden onset and offset', 'sudden-onset palpitations'], ['palpIrreg', 'Felt irregular', 'irregular palpitations'], ['palpStim', 'Stimulant, caffeine or drug exposure', 'stimulant exposure'], ['palpThyroid', 'Thyrotoxic symptoms']]);
const syn = add('sx', [['synExert', 'During exertion', 'exertional syncope'], ['synSupine', 'While supine', 'syncope while supine'], ['synNoPro', 'No prodrome', 'syncope without prodrome', 'with prodrome'], ['synPalp', 'Palpitations just before', 'palpitations before syncope'], ['synOrtho', 'Orthostatic drop documented', 'orthostatic hypotension'], ['synInjury', 'Injury from the fall', 'injury from syncope']]);
const shk = add('pe', [['shkInfect', 'Suspected infection or sepsis', 'suspected infection', 'no evident infection'], ['shkBleed', 'Bleeding or volume loss', 'bleeding/volume loss'], ['shkLV', 'Poor LV function on ultrasound', 'poor LV function on bedside ultrasound', 'no gross LV dysfunction on bedside ultrasound'], ['shkRV', 'Dilated or poor RV on ultrasound', 'dilated/poor RV on bedside ultrasound', 'no RV dilatation on bedside ultrasound'], ['shkVaso', 'On vasopressor or inotrope', 'on vasopressor/inotrope', 'not on vasopressor/inotrope']]);
const tod = add('pe', [['todNeuro', 'Encephalopathy or new neurologic deficit', 'encephalopathy/new neurologic deficit', 'no encephalopathy or new neurologic deficit'], ['todACS', 'Acute coronary ischemia', 'acute coronary ischemia'], ['todAPE', 'Acute pulmonary edema or LV failure', 'acute pulmonary edema/LV failure'], ['todAo', 'Acute aortic syndrome', 'acute aortic syndrome'], ['todRet', 'Papilledema, retinal hemorrhage or exudate', 'acute hypertensive retinopathy'], ['todAKI', 'Acute kidney injury or microangiopathy', 'AKI/microangiopathy', 'no AKI or microangiopathy'], ['todEcl', 'Pregnancy or postpartum: pre-eclampsia/eclampsia', 'pre-eclampsia/eclampsia']]);
const ede = add('sx', [['edLiver', 'Known liver disease', 'liver disease'], ['edNeph', 'Proteinuria or hypoalbuminemia', 'proteinuria/hypoalbuminemia'], ['edVen', 'Chronic venous disease', 'chronic venous disease'], ['edDrug', 'Edema-causing drug (CCB, NSAID, steroid, glitazone)', 'edema-causing drug']]);
const vte = add('hx', [['immob', 'Immobility, recent surgery or trauma (4 wk)', 'recent immobility/surgery/trauma'], ['cancer', 'Active cancer'], ['estrogen', 'Estrogen use, pregnancy or postpartum', 'estrogen/pregnancy/postpartum state']]);
const aor = add('hx', [['aoCTD', 'Marfan or connective tissue disease, or family aortic disease', 'connective tissue/family aortic disease'], ['aoKnown', 'Known thoracic aneurysm, aortic valve disease or recent aortic manipulation', 'known aortic disease']]);

export const GROUPS = { redflags, symptoms, history, general, perfusion, congestion, cardiac, vascular, cp, dys, palp, syn, shk, tod, ede, vte, aor };
export const FINDINGS = defs;
const map = new Map(defs.map((x) => [x.id, x]));
export const findingDef = (id: string): FindingDef => { const f = map.get(id); if (!f) throw new Error('Unknown finding ' + id); return f; };

export interface Pathway { id: string; label: string; sets: { title: string; ids: string[] }[]; needs: { code: string; label: string }[]; critical: string[]; other: string[] }
export const PATHWAYS: Pathway[] = [
  { id: 'chestpain', label: 'Chest pain', sets: [{ title: 'Character of the pain', ids: ['ongoingPain', 'chestPain', 'chestHeaviness', 'exertionalChest', ...cp, 'diaphoresis', 'backPain'] }, { title: 'Aortic and VTE risk', ids: [...aor, 'pulseAsym', 'bpAsym', 'unilatLeg', ...vte] }],
    needs: [{ code: 'onset', label: 'Symptom onset time' }, { code: 'ecg', label: '12-lead ECG' }, { code: 'trop', label: 'Troponin (serial, with assay and 99th percentile)' }, { code: 'sbp', label: 'Blood pressure (both arms)' }],
    critical: ['Acute coronary syndrome', 'Acute aortic syndrome', 'Pulmonary embolism', 'Tension pneumothorax', 'Cardiac tamponade', 'Esophageal rupture'], other: ['Pericarditis', 'Myocarditis', 'Takotsubo (stress) cardiomyopathy', 'Pneumonia or pleurisy', 'GERD or esophageal spasm', 'Musculoskeletal pain', 'Herpes zoster'] },
  { id: 'dyspnea', label: 'Dyspnea', sets: [{ title: 'Breathlessness', ids: [...dys, 'doe', 'dyspneaRest', 'orthopnea', 'pnd', 'bipedalEdema', 'hemoptysis', 'cpPleuritic'] }, { title: 'VTE risk', ids: ['hxVTE', 'unilatLeg', ...vte] }],
    needs: [{ code: 'spo2', label: 'SpO₂' }, { code: 'rr', label: 'Respiratory rate' }, { code: 'ecg', label: '12-lead ECG' }, { code: 'np', label: 'BNP or NT-proBNP' }, { code: 'lvef', label: 'Echocardiogram / LVEF' }],
    critical: ['Acute pulmonary edema', 'Acute coronary syndrome', 'Pulmonary embolism', 'Cardiac tamponade', 'Tension pneumothorax', 'Severe asthma/COPD exacerbation', 'Severe pneumonia'], other: ['Decompensated heart failure', 'Valvular heart disease', 'Pleural effusion', 'Anemia', 'Metabolic acidosis', 'Deconditioning or anxiety'] },
  { id: 'palpitations', label: 'Palpitations', sets: [{ title: 'Episode', ids: ['palpitations', ...palp, 'syncope', 'presyncope', 'chestPain', 'dyspneaRest'] }],
    needs: [{ code: 'ecg', label: '12-lead ECG during symptoms' }, { code: 'sbp', label: 'Blood pressure' }, { code: 'k', label: 'Potassium' }, { code: 'mg', label: 'Magnesium' }],
    critical: ['Ventricular tachycardia', 'Pre-excited atrial fibrillation', 'High-grade AV block with pauses', 'Arrhythmia from ACS or electrolyte disorder'], other: ['Atrial fibrillation or flutter', 'Supraventricular tachycardia', 'Ectopy (PACs/PVCs)', 'Sinus tachycardia (fever, anemia, thyroid, drugs)', 'Anxiety'] },
  { id: 'syncope', label: 'Syncope', sets: [{ title: 'Event', ids: ['syncope', 'presyncope', ...syn, 'chestPain', 'dyspneaRest'] }, { title: 'Cardiac risk', ids: ['hxHF', 'hxCMP', 'hxValve', 'hxArr', 'fhSCD'] }],
    needs: [{ code: 'ecg', label: '12-lead ECG' }, { code: 'sbp', label: 'BP (include orthostatic)' }, { code: 'hb', label: 'Hemoglobin' }],
    critical: ['Ventricular arrhythmia', 'High-grade AV block', 'Severe aortic stenosis or HCM', 'Pulmonary embolism', 'Acute aortic syndrome', 'Cardiac tamponade', 'Occult hemorrhage'], other: ['Reflex (vasovagal) syncope', 'Orthostatic hypotension', 'Medication-related', 'Seizure'] },
  { id: 'shock', label: 'Shock / hypotension', sets: [{ title: 'Perfusion', ids: ['hypotension', 'hypoperfusion', ...perfusion, 'alteredSensorium'] }, { title: 'Cause', ids: [...shk, 'ongoingPain', 'jvp', 'crackDiffuse', 'susTamponade', 'susPE'] }],
    needs: [{ code: 'sbp', label: 'Blood pressure / MAP' }, { code: 'lactate', label: 'Lactate' }, { code: 'uo', label: 'Urine output' }, { code: 'ecg', label: '12-lead ECG' }, { code: 'lvef', label: 'Bedside or formal echo' }],
    critical: ['Cardiogenic shock', 'Obstructive shock (tamponade, PE, tension pneumothorax)', 'Septic/distributive shock', 'Hemorrhagic/hypovolemic shock', 'Mixed shock'], other: ['Anaphylaxis', 'Adrenal crisis', 'Drug or toxin effect'] },
  { id: 'hypertension', label: 'Severe hypertension', sets: [{ title: 'Acute organ damage', ids: tod }],
    needs: [{ code: 'sbp', label: 'Repeat BP, correct cuff' }, { code: 'cr', label: 'Creatinine' }, { code: 'ecg', label: '12-lead ECG' }, { code: 'fundus', label: 'Fundoscopy and neurologic exam' }],
    critical: ['Hypertensive emergency (needs acute organ damage)', 'Acute aortic syndrome', 'Acute pulmonary edema', 'Eclampsia'], other: ['Severe hypertension without acute organ damage', 'Medication nonadherence', 'Pain, anxiety or urinary retention', 'Drug-related (NSAID, decongestant, stimulant)', 'Secondary hypertension'] },
  { id: 'edema', label: 'Peripheral edema', sets: [{ title: 'Edema', ids: ['bipedalEdema', 'edema', 'unilatLeg', ...ede, 'orthopnea', 'jvp', 'ascites', ...vte] }],
    needs: [{ code: 'cr', label: 'Creatinine' }, { code: 'np', label: 'BNP or NT-proBNP' }, { code: 'lvef', label: 'Echocardiogram / LVEF' }],
    critical: ['Deep vein thrombosis (unilateral)', 'Decompensated heart failure', 'Constrictive pericarditis or tamponade'], other: ['Nephrotic syndrome or CKD', 'Liver cirrhosis', 'Venous insufficiency', 'Drug-related edema', 'Hypoalbuminemia', 'Lymphedema'] },
];
export const pathwayDef = (id: string): Pathway => { const p = PATHWAYS.find((x) => x.id === id); if (!p) throw new Error('Unknown pathway ' + id); return p; };

/** Short chip labels. Reports always use the full wording. */
const SHORT: Record<string, string> = {
  pulseless: 'Pulseless', arrest: 'Cardiac arrest', hypoperfusion: 'Hypoperfusion', ongoingPain: 'Ongoing ischemic pain', severeRD: 'Severe distress', apeNow: 'Pulmonary edema', hypoxemia: 'Hypoxemia', unstableTachy: 'Unstable tachy', unstableBrady: 'Unstable brady', susAAS: 'Suspect dissection', susPE: 'Suspect big PE', susTamponade: 'Suspect tamponade', susMech: 'Suspect MI rupture/VSD/MR',
  exertionalChest: 'Exertional discomfort', doe: 'Exertional dyspnea', dyspneaRest: 'Rest dyspnea', pnd: 'PND', exerciseIntol: 'Exercise intolerance', backPain: 'Sudden severe back pain', hxSmoke: 'Current smoker', hxDM: 'Diabetes', hxCKD: 'CKD', hxCAD: 'CAD', hxHF: 'Heart failure', hxRHD: 'RHD', hxValve: 'Valve disease', hxMechValve: 'Mechanical valve', hxMS: 'Mod–severe MS', hxArr: 'Arrhythmia', hxVTE: 'Previous VTE', chronicLung: 'COPD/asthma', hxStroke: 'Stroke/TIA', hxPAD: 'PAD', fhCVD: 'FHx early CVD', fhSCD: 'FHx sudden death',
  crt: 'Slow cap refill', warmExt: 'Warm extremities', hjr: 'HJR', bLines: 'B-lines', cxrCong: 'CXR congestion', regRhythm: 'Regular', irregRhythm: 'Irregular', rub: 'Friction rub', bpAsym: 'Arm BP difference', padSigns: 'Limb ischemia', cpRest: 'At rest >20 min', cpArm: 'To arm/jaw/neck', cpBack: 'To back', cpTearing: 'Abrupt, tearing', cpPositional: 'Positional', cpRepro: 'Reproducible', cpVomit: 'After vomiting', dysAcute: 'Acute onset', fever: 'Fever/sputum', wheeze: 'Wheeze', palpSudden: 'Sudden on/off', palpIrreg: 'Irregular', palpStim: 'Stimulant/drug', synNoPro: 'No prodrome', synPalp: 'Palpitations first', synOrtho: 'Orthostatic drop', synInjury: 'Injured',
  shkInfect: 'Infection/sepsis', shkBleed: 'Bleeding/volume loss', shkLV: 'Poor LV on echo', shkRV: 'Big/poor RV on echo', shkVaso: 'On pressor/inotrope', todNeuro: 'Encephalopathy/new deficit', todACS: 'Coronary ischemia', todAPE: 'Pulmonary edema', todRet: 'Papilledema/hemorrhage', todAKI: 'AKI/microangiopathy', todEcl: 'Pre-eclampsia', edNeph: 'Proteinuria/low albumin', edVen: 'Venous disease', edDrug: 'Edema-causing drug', immob: 'Immobile/surgery/trauma 4 wk', estrogen: 'Estrogen/pregnant', aoCTD: 'Marfan/family aortic', aoKnown: 'Known aortic/valve disease',
};
export const shortLabel = (id: string): string => SHORT[id] ?? findingDef(id).label;
for (const id of Object.keys(SHORT)) findingDef(id);
