/** Simulated cases. Always created with demo = true; every screen and report labels them. */
import type { Encounter, Lead, Tri } from './types.ts';
import { newEcg, newEcho, newEncounter } from './encounter.ts';
import { makeMeasurement } from './measures.ts';

const ago = (h: number) => new Date(Date.now() - h * 36e5).toISOString();
export function put(e: Encounter, code: string, v: number | string, unit: string, h = 0, extra = {}): Encounter { const r = makeMeasurement(code, String(v), unit, ago(h), 'measured', extra); if (!r.m) throw new Error(r.error); return { ...e, measurements: [...e.measurements, r.m] }; }
export function mark(e: Encounter, s: Tri, ...ids: string[]): Encounter { const findings = { ...e.findings }; for (const i of ids) findings[i] = { s, at: ago(0) }; return { ...e, findings }; }
export function vit(e: Encounter, bp: [number, number], hr: number, rr: number, spo2: number, h = 0): Encounter { for (const [c, v, u] of [['sbp', bp[0], 'mmHg'], ['dbp', bp[1], 'mmHg'], ['hr', hr, '/min'], ['rr', rr, '/min'], ['spo2', spo2, '%']] as const) e = put(e, c, v, u, h); return e; }
export const ste = (leads: [Lead, number][], tag: 'STE' | 'STD' = 'STE') => Object.fromEntries(leads.map(([l, v]) => [l, { tags: [tag], st: v }]));

export const DEMOS: { id: string; name: string; make: () => Encounter }[] = [
  { id: 'adhf', name: 'Breathless with a fast irregular pulse', make: () => {
    let e = newEncounter('SIM-01', true); e = { ...e, age: 64, sex: 'male', location: 'ER', heightCm: 165, weightKg: 70, complaints: ['dyspnea', 'palpitations'], cc: 'Difficulty of breathing', hpi: 'Three-day history of progressive dyspnea with palpitations; ran out of medications two weeks ago.', o2: '2 L/min nasal cannula' };
    e = vit(e, [142, 88], 138, 26, 93); e = mark(e, 'present', 'doe', 'dyspneaRest', 'orthopnea', 'pnd', 'palpitations', 'hxHTN', 'hxHF', 'jvp', 'crackBasal', 'edema', 'irregRhythm', 'warmExt', 'awake'); e = mark(e, 'absent', 'chestPain', 'coldExt', 'mottling', 'crt', 'hxMechValve', 'hxMS', 'hxDM', 'hxStroke', 'alteredSensorium');
    e = put(e, 'ntprobnp', 4200, 'pg/mL', 1); e = put(e, 'cr', 1.4, 'mg/dL', 1); e = put(e, 'k', 4.1, 'mmol/L', 1); e = put(e, 'lactate', 1.4, 'mmol/L', 1);
    e.ecgs = [{ ...newEcg(), rate: 138, rhythm: 'af', regular: 'irregular', qrs: 92, qt: 300, conduction: 'none', axis: 'left' }];
    e.echos = [{ ...newEcho(), lvef: 35, lvefMethod: "Simpson's", wallMotion: 'global', chambers: 'concentric LVH, dilated LA', effusion: 'none', at: ago(2) }];
    e.dx = { ...e.dx, items: [{ code: 'hhd', certainty: 'confirmed' }, { code: 'lvh', certainty: 'confirmed', severity: 'concentric', source: 'echo' }, { code: 'adchf', certainty: 'confirmed' }, { code: 'af', certainty: 'confirmed' }, { code: 'pArr', certainty: 'suspected' }, { code: 'pMed', certainty: 'suspected' }], phenotype: 'HFrEF', nyhaBaseline: 'III', stage: 'C', profile: 'warm and wet' };
    return e; } },
  { id: 'stemi', name: 'Crushing chest pain, 2 hours', make: () => {
    let e = newEncounter('SIM-02', true); e = { ...e, age: 58, sex: 'male', location: 'ER', complaints: ['chestpain'], cc: 'Chest heaviness', onsetAt: ago(2) };
    e = vit(e, [128, 80], 96, 22, 96); e = mark(e, 'present', 'ongoingPain', 'chestHeaviness', 'diaphoresis', 'cpArm', 'hxHTN', 'hxSmoke', 'awake'); e = mark(e, 'absent', 'cpTearing', 'pulseAsym', 'bpAsym', 'jvp', 'crackBasal');
    e.ecgs = [{ ...newEcg(), rate: 96, rhythm: 'nsr', regular: 'regular', qrs: 88, qt: 360, conduction: 'none', leads: { ...ste([['V2', 3], ['V3', 4], ['V4', 3]]), ...ste([['III', -1], ['aVF', -1]], 'STD') } }];
    return e; } },
  { id: 'sepsis', name: 'Fever, low BP and a raised troponin', make: () => {
    let e = newEncounter('SIM-03', true); e = { ...e, age: 71, sex: 'female', location: 'ICU', complaints: ['shock'], cc: 'Fever and weakness' };
    e = vit(e, [84, 48], 122, 28, 92); e = mark(e, 'present', 'shkInfect', 'fever', 'hypotension', 'alteredSensorium', 'oliguria', 'warmExt'); e = mark(e, 'absent', 'chestPain', 'chestHeaviness', 'ongoingPain', 'shkLV', 'shkRV');
    e = put(e, 'lactate', 4.6, 'mmol/L'); e = put(e, 'trop', 88, 'ng/L', 4, { assay: 'hs-TnI (simulated)', url99: 16 }); e = put(e, 'trop', 142, 'ng/L', 1, { assay: 'hs-TnI (simulated)', url99: 16 }); e.dx = { ...e.dx, troponinDynamic: 'present' };
    return e; } },
];
