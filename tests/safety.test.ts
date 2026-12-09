/** Section 33 clinical safety acceptance tests. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS as S } from '../src/engine/types.ts';
import { newEcho, newEncounter, setFinding } from '../src/engine/encounter.ts';
import { DEMOS, mark, put } from '../src/engine/demo.ts';
import { suggest, injuryOf } from '../src/engine/reasoning.ts';
import { allAlerts, criticalFlags, FLAG_PATH } from '../src/engine/safety.ts';
import { profile, shock } from '../src/engine/assess.ts';
import { report, REPORTS } from '../src/engine/reports.ts';
import { EMERGENCY, LYSIS_ABS, LYSIS_REL, emPath, lysisReview } from '../src/engine/emergency.ts';
import { RULES } from '../src/engine/registry.ts';
import { REFS, ref } from '../src/engine/references.ts';
import { acceptShared, exportForGasVent } from '../src/engine/adapters.ts';
import { GROUPS, PATHWAYS, findingDef } from '../src/engine/findings.ts';

test('an empty assessment generates nothing: no findings, suggestions, alerts or normal statements', () => { const e = newEncounter(); assert.deepEqual(suggest(e, S), []); assert.deepEqual(allAlerts(e, S), []); for (const r of REPORTS) assert.doesNotMatch(report(r.id, e, S), /normal|stable|negative|unremarkable|absent|\(−\)/i, r.id); });
test('missing perfusion data never gives a warm profile', () => { assert.equal(profile(newEncounter()).result, 'undetermined'); assert.equal(profile(mark(newEncounter(), 'present', 'jvp', 'orthopnea')).result, 'undetermined'); assert.equal(profile(mark(newEncounter(), 'absent', 'coldExt', 'mottling')).cold, 'undetermined'); assert.equal(profile(mark(newEncounter(), 'unknown', 'jvp', 'orthopnea', 'crackBasal', 'edema')).wet, 'undetermined'); });
test('contradictory perfusion gives undetermined, not a guess', () => { const p = profile(mark(newEncounter(), 'present', 'warmExt', 'coldExt', 'jvp')); assert.equal(p.result, 'undetermined'); assert.equal(p.conflicts.length, 1); assert.equal(profile(put(mark(newEncounter(), 'present', 'warmExt', 'jvp'), 'lactate', 4, 'mmol/L')).cold, 'undetermined'); });
test('troponin without its 99th percentile is not called normal or elevated', () => { assert.equal(injuryOf(put(newEncounter(), 'trop', 900, 'ng/L')).status, 'not interpretable'); });
test('one raised troponin, however high, never becomes MI', () => { const e = put(mark(newEncounter(), 'present', 'chestHeaviness'), 'trop', 50000, 'ng/L', 0, { assay: 'A', url99: 16 }); assert.equal(injuryOf(e).status, 'elevated, undetermined'); assert.ok(suggest(e, S).every((x) => x.dx !== 'nstemi')); });
test('preserved EF alone is never HFpEF', () => { const e = { ...newEncounter(), echos: [{ ...newEcho(), lvef: 62 }] }; assert.ok(!suggest(e, S).some((x) => x.id === 'hf')); });
test('undifferentiated shock is never called cardiogenic', () => { assert.notEqual(shock(put(mark(newEncounter(), 'present', 'hypotension', 'mottling'), 'lactate', 6, 'mmol/L')).state, 'cardiogenic suspected'); });
test('edema alone is not heart failure', () => { const s = suggest(mark(newEncounter(), 'present', 'edema', 'bipedalEdema'), S); assert.ok(!s.some((x) => x.id === 'hf')); assert.ok(s.some((x) => x.id === 'edema')); });
test('suggestions never edit the diagnosis by themselves', () => { for (const d of DEMOS) { const e = d.make(); const before = JSON.stringify(e); suggest(e, S); allAlerts(e, S); assert.equal(JSON.stringify(e), before); } });
test('every red flag leads to an existing emergency pathway, with no other field filled in', () => { for (const id of GROUPS.redflags) { const a = criticalFlags(mark(newEncounter(), 'present', id)); assert.equal(a.length, 1, id); assert.equal(a[0]!.sev, 'critical'); assert.ok(FLAG_PATH[id] === 'list' || emPath(FLAG_PATH[id]!)); } for (const id of ['hypoxemia', 'severeRD', 'alteredSensorium']) assert.equal(FLAG_PATH[id], 'list', 'nonspecific signs must not anchor on one cause'); });
test('regression: no double negative in reports', () => { const r = report('er', mark(newEncounter('A'), 'absent', 'awake', 'warmExt', 'jvp'), S); assert.match(r, /\(\+\) .*not awake and coherent/); assert.match(r, /\(−\) elevated JVP/); assert.doesNotMatch(r, /\(−\)[^\n]*\bnot\b/); });
test('regression: red flags marked present reach the endorsement', () => { assert.match(report('er', mark(newEncounter('A'), 'present', 'susTamponade'), S), /suspected cardiac tamponade/); });
test('regression: diffuse crackles in sepsis are not a cardiac cause of shock', () => { assert.equal(shock(put(mark(newEncounter(), 'present', 'hypotension', 'mottling', 'shkInfect', 'crackDiffuse'), 'lactate', 5, 'mmol/L')).state, 'undifferentiated'); });
test('a stable label with critical findings is challenged', () => { const e = { ...mark(newEncounter(), 'present', 'hypotension'), stability: 'stable' as const }; assert.ok(allAlerts(e, S).some((x) => x.id === 'c-stable' && x.sev === 'critical')); });
test('tapping the same answer twice returns a finding to "not assessed"', () => { let e = setFinding(newEncounter(), 'jvp', 'present'); assert.equal(e.findings['jvp']!.s, 'present'); e = setFinding(e, 'jvp', 'present'); assert.equal(e.findings['jvp'], undefined); });
test('lysis: unreviewed contraindications are never clearance, and the text never says eligible', () => { assert.equal(lysisReview({}).level, 'incomplete'); const all = Object.fromEntries([...LYSIS_ABS, ...LYSIS_REL].map(([i]) => [i, { s: 'absent' }])); assert.equal(lysisReview({ ...all, ly3: { s: 'unknown' } }).level, 'incomplete'); assert.equal(lysisReview({ ...all, ly5: { s: 'present' } }).level, 'stop'); for (const f of [{}, all]) assert.doesNotMatch(lysisReview(f).text, /eligible|cleared|safe to/i); });
test('no emergency pathway contains a drug dose', () => { for (const p of EMERGENCY) assert.doesNotMatch(JSON.stringify(p), /\d\s?(mg|mcg|µg|units|mL\/h|mg\/kg)\b/i, p.id); });
test('simulated cases are marked at the top and bottom of every patient report', () => { for (const d of DEMOS) { const e = d.make(); assert.equal(e.demo, true); for (const t of ['er', 'cardio', 'icu', 'full', 'progress'] as const) { const r = report(t, e, S); assert.ok(r.startsWith('*** SIMULATED'), t); assert.ok(r.trimEnd().endsWith('***'), t); } } });
test('reports contain no finding that was not entered', () => { const e = mark({ ...newEncounter('A'), age: 50 }, 'present', 'orthopnea'); const r = report('er', e, S); assert.match(r, /orthopnea/); for (const w of ['JVP', 'crackles', 'edema', 'chest pain', 'BP', 'ECG', 'troponin']) assert.ok(!r.includes(w), w); });
test('unassessed findings never appear as pertinent negatives; "unknown" does not either', () => { const r = report('er', mark(mark(newEncounter('A'), 'absent', 'chestPain'), 'unknown', 'syncope'), S); assert.match(r, /\(−\) chest pain/); assert.doesNotMatch(r, /syncope/); });
test('unconfirmed impressions are labelled', () => { const e = newEncounter('A'); assert.match(report('er', { ...e, dx: { ...e.dx, items: [{ code: 'stemi', certainty: 'suspected' }] } }, S), /Working impression/); });
test('nothing in the registry claims clinical approval, and every reference resolves', () => { for (const r of RULES) { assert.equal(r.approval, 'Not approved'); assert.ok(!['Clinically reviewed', 'Approved for specified use'].includes(r.status)); r.refs.forEach(ref); } for (const p of EMERGENCY) p.refs.forEach(ref); assert.equal(new Set(REFS.map((x) => x.id)).size, REFS.length); assert.equal(new Set(RULES.map((x) => x.id)).size, RULES.length); });
test('rules whose source could not be verified are disabled', () => { assert.equal(RULES.find((r) => r.id === 'SHOCK-002')!.status, 'Disabled'); assert.equal(RULES.find((r) => r.id === 'CALC-GRACE')!.status, 'Disabled'); });
test('cross-module data: refused from another encounter or when stale', () => { const e = put(put(newEncounter(), 'spo2', 95, '%', 0), 'rr', 20, '/min', 5); const x = exportForGasVent(e); assert.deepEqual(x.map((v) => v.code), ['spo2']); assert.equal(acceptShared(e, x[0]!).ok, true); assert.equal(acceptShared(newEncounter(), x[0]!).ok, false); });
test('catalogue integrity: every finding used by a pathway exists', () => { for (const p of PATHWAYS) for (const s of p.sets) s.ids.forEach(findingDef); for (const g of Object.values(GROUPS)) g.forEach(findingDef); });
test('one troponin stays undetermined even if rise/fall was marked earlier and a sample then deleted', () => { const e = put(mark(newEncounter(), 'present', 'chestHeaviness'), 'trop', 500, 'ng/L', 0, { assay: 'A', url99: 16 }); assert.equal(injuryOf({ ...e, dx: { ...e.dx, troponinDynamic: 'present' } }).status, 'elevated, undetermined'); });
test('critical vital thresholds, at and just inside each limit', () => {
  const f = (c: string, v: number, u: string) => criticalFlags(put(newEncounter(), c, v, u)).some((x) => x.sev === 'critical');
  for (const [c, bad, ok, u] of [['sbp', 89, 90, 'mmHg'], ['map', 64, 65, 'mmHg'], ['spo2', 89, 90, '%'], ['hr', 150, 149, '/min'], ['hr', 39, 40, '/min'], ['lactate', 4, 3.9, 'mmol/L'], ['k', 6.5, 6.4, 'mmol/L'], ['k', 2.4, 2.5, 'mmol/L']] as const) { assert.equal(f(c, bad, u), true, `${c} ${bad}`); assert.equal(f(c, ok, u), false, `${c} ${ok}`); }
});
