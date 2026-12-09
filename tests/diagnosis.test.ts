import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDiagnosis, DX } from '../src/engine/diagnosis.ts';
import { DEMOS } from '../src/engine/demo.ts';
import { newEcg, newEncounter } from '../src/engine/encounter.ts';
import { stAnalysis, steThreshold, tachyNote } from '../src/engine/ecg.ts';
import { ste } from '../src/engine/demo.ts';
import { DEFAULT_SETTINGS as S, type DxItem, type Encounter } from '../src/engine/types.ts';

const withDx = (items: DxItem[], extra: Partial<Encounter['dx']> = {}): Encounter => { const e = newEncounter(); return { ...e, dx: { ...e.dx, items, ...extra } }; };
test('the worked example in the directive is reproduced component by component', () => {
  const s = buildDiagnosis(DEMOS[0]!.make(), S).sentence;
  assert.equal(s, 'Hypertensive heart disease with concentric left ventricular hypertrophy by echocardiography; acute decompensated chronic heart failure with reduced ejection fraction (LVEF 35%), baseline NYHA III, ACC/AHA Stage C, warm and wet profile; atrial fibrillation with rapid ventricular response (138/min); suspected precipitant: arrhythmia and medication nonadherence.');
});
test('deterministic: the same input gives the same sentence', () => { const e = DEMOS[0]!.make(); assert.equal(buildDiagnosis(e, S).sentence, buildDiagnosis(structuredClone(e), S).sentence); });
test('an empty diagnosis writes nothing', () => { const d = buildDiagnosis(newEncounter(), S); assert.equal(d.sentence, ''); assert.equal(d.empty, true); assert.equal(d.parts.length, 0); });
test('certainty is always written and never upgraded', () => {
  assert.match(buildDiagnosis(withDx([{ code: 'stemi', certainty: 'suspected' }]), S).sentence, /^Suspected ST-elevation/); assert.match(buildDiagnosis(withDx([{ code: 'cad', certainty: 'probable' }]), S).sentence, /^Probable athero/); assert.match(buildDiagnosis(withDx([{ code: 'pe', certainty: 'pending' }]), S).sentence, /pending confirmation/);
  for (const c of ['suspected', 'probable', 'pending'] as const) assert.equal(buildDiagnosis(withDx([{ code: 'cad', certainty: c }]), S).unconfirmed, true);
});
test('differential and excluded items stay out of the diagnosis sentence', () => { const d = buildDiagnosis(withDx([{ code: 'cad', certainty: 'confirmed' }, { code: 'pe', certainty: 'differential' }, { code: 'aas', certainty: 'excluded' }]), S); assert.equal(d.sentence, 'Atherosclerotic coronary artery disease.'); assert.deepEqual(d.differentials, ['Acute pulmonary embolism']); assert.deepEqual(d.excluded, ['Acute aortic syndrome']); });
test('no repeats: duplicate codes and shock entered twice are written once', () => { const d = buildDiagnosis(withDx([{ code: 'cs', certainty: 'confirmed' }, { code: 'cs', certainty: 'confirmed' }, { code: 'cShock', certainty: 'confirmed' }], { scai: 'C' }), S); assert.equal(d.sentence, 'Cardiogenic shock, SCAI stage C.'); });
test('MI is written with its 5th UDMI class and Killip', () => { assert.equal(buildDiagnosis(withDx([{ code: 'nstemi', certainty: 'confirmed', miClass: 'secondary' }], { killip: 'II' }), S).sentence, 'Non-ST-elevation myocardial infarction, secondary MI (5th UDMI), Killip II.'); });
test('valve lesion keeps severity, measurement and source', () => { assert.equal(buildDiagnosis(withDx([{ code: 'rhd', certainty: 'confirmed' }, { code: 'ms', certainty: 'confirmed', severity: 'severe', measure: 'MVA 0.9 cm²', source: 'echo' }]), S).sentence, 'Rheumatic heart disease with severe mitral stenosis (MVA 0.9 cm²) by echocardiography.'); });
test('every catalogue entry can be written alone without breaking the sentence', () => { for (const x of DX) { const d = buildDiagnosis(withDx([{ code: x.code, certainty: 'confirmed', text: x.phrase ? undefined : 'custom text' }]), S); assert.match(d.sentence, /^[A-Z].*\.$/, x.code); assert.doesNotMatch(d.sentence, /undefined|null|\s{2}|;\s*;/, x.code); } });
test('ST thresholds by lead, age and sex (5th UDMI Table 5)', () => { assert.equal(steThreshold('V2', 'male', 35), 2.5); assert.equal(steThreshold('V3', 'male', 40), 2); assert.equal(steThreshold('V2', 'female', 70), 1.5); assert.equal(steThreshold('V2'), null); assert.equal(steThreshold('II'), 1); assert.equal(steThreshold('V8'), 0.5); });
const g = (leads: object, extra = {}) => ({ ...newEcg(), leads, ...extra });
test('ST elevation needs two contiguous leads and a measured amount', () => {
  assert.equal(stAnalysis(g(ste([['II', 2]])), 'male', 60).steMet, false); assert.equal(stAnalysis(g(ste([['II', 2], ['V5', 2]])), 'male', 60).steMet, false); assert.equal(stAnalysis(g(ste([['II', 1], ['aVF', 1]])), 'male', 60).steMet, true);
  const t = stAnalysis(g({ II: { tags: ['STE'] }, aVF: { tags: ['STE'] } }), 'male', 60); assert.equal(t.steMet, false); assert.equal(t.notes.length, 2);
  assert.equal(stAnalysis(g(ste([['V2', 1.5], ['V3', 1.5]])), 'male', 60).steMet, false); assert.equal(stAnalysis(g(ste([['V2', 1.5], ['V3', 1.5]])), 'female', 60).steMet, true); assert.equal(stAnalysis(g(ste([['V2', 1.5], ['V3', 1.5]])), undefined, undefined).steMet, false);
});
test('inferior ST elevation asks for right-sided leads; LBBB and paced switch the threshold off', () => { const a = stAnalysis(g(ste([['II', 2], ['III', 3], ['aVF', 2]])), 'male', 60); assert.ok(a.prompts.some((p) => /right-sided/.test(p))); assert.deepEqual(a.territories, ['inferior']); assert.match(stAnalysis(g(ste([['V2', 4], ['V3', 4]]), { conduction: 'LBBB' }), 'male', 60).caveat!, /LBBB/); });
test('wide-complex tachycardia is never reassuring', () => { for (const regular of ['regular', 'irregular', undefined] as const) assert.equal(tachyNote(g({}, { rate: 160, qrs: 150, regular }))!.level, 'critical'); assert.equal(tachyNote(g({}, { rate: 160 })), null); });
