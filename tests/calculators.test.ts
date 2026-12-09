/** Expected values were worked out independently (by hand or in Python), not with the functions under test. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CALCS, calcDef, ckdEpi2021, evaluate, inheritedInputs, qtcAll } from '../src/engine/calculators.ts';
import { DEFAULT_SETTINGS as S } from '../src/engine/types.ts';
import { parseMeasure, parseNumber, trend } from '../src/engine/measures.ts';
import { newEncounter } from '../src/engine/encounter.ts';
import { mark, put } from '../src/engine/demo.ts';

const run = (id: string, v: Record<string, string>) => evaluate(calcDef(id), v, S);
const value = (id: string, v: Record<string, string>): number => { const r = run(id, v); assert.equal(r.status, 'complete', JSON.stringify(r)); return Number((r as { value: number }).value); };
const near = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test('hemodynamic formulas', () => {
  near(value('map', { sbp: '120', dbp: '80' }), 93.3, 0.1);
  assert.equal(value('pp', { sbp: '120', dbp: '80' }), 40);
  near(value('si', { hr: '110', sbp: '88', dbp: '50' }), 1.25);
  near(value('bsa', { h: '170', w: '70' }), 1.818, 0.001);
  near(value('ci', { co: '4', hr: '80', h: '170', w: '70' }), 2.2, 0.01);
  assert.equal(value('svr', { map: '75', cvp: '10', co: '4' }), 1300);
  assert.equal(value('pvr', { mpap: '30', pawp: '15', co: '5' }), 3);
  near(value('cpo', { map: '75', co: '4' }), 0.665, 0.001);
  assert.equal(value('papi', { pasp: '40', padp: '20', cvp: '10' }), 2);
  assert.equal(value('uo', { vol: '210', hrs: '6', w: '70' }), 0.5);
});
test('invalid hemodynamic inputs give no number', () => {
  for (const [id, v] of [['map', { sbp: '80', dbp: '120' }], ['papi', { pasp: '40', padp: '20', cvp: '0' }], ['pvr', { mpap: '10', pawp: '20', co: '5' }], ['svr', { map: '10', cvp: '20', co: '4' }], ['svr', { map: '75', cvp: '10', co: '0' }], ['map', { sbp: '12O', dbp: '80' }]] as const) assert.equal(run(id, v as unknown as Record<string, string>).status, 'invalid', id);
});
test('renal function', () => {
  near(value('cg', { age: '65', sex: 'male', w: '70', cr: '1.2' }), 60.76);
  near(value('cg', { age: '65', sex: 'female', w: '70', cr: '1.2' }), 51.65);
  near(ckdEpi2021(1.0, 50, true), 68.6, 0.1); near(ckdEpi2021(0.6, 30, true), 123.7, 0.3); near(ckdEpi2021(1.8, 70, false), 39.9, 0.3);
});
test('QTc methods', () => {
  const a = qtcAll(400, 60); for (const x of Object.values(a)) near(x, 400, 0.001);
  const b = qtcAll(360, 100); near(b.bazett, 464.8, 0.1); near(b.fridericia, 426.8, 0.1); near(b.framingham, 421.6, 0.1); near(b.hodges, 430, 0.1);
});
test('ECG rate by paper speed', () => { assert.equal(value('ecgrate', { mode: 'sq25', n: '20' }), 75); assert.equal(value('ecgrate', { mode: 'sq50', n: '40' }), 75); assert.equal(value('ecgrate', { mode: 'ten', n: '14' }), 84); });
test('HEART totals and bands', () => {
  assert.equal(value('heart', { h: '0', e: '0', a: '1', r: '1', t: '0' }), 2);
  assert.equal(value('heart', { h: '2', e: '2', a: '2', r: '2', t: '2' }), 10);
  const r = run('heart', { h: '1', e: '1', a: '1', r: '1', t: '0' }); assert.match((r as { interp: string }).interp, /Moderate/);
});
test('TIMI UA/NSTEMI', () => { const all = { age65: 'yes', rf3: 'yes', cad50: 'yes', asa: 'yes', angina2: 'yes', st: 'yes', mk: 'yes' }; assert.equal(value('timi', all), 7); const z = Object.fromEntries(Object.keys(all).map((k) => [k, 'no'])); assert.equal(value('timi', z), 0); assert.match((run('timi', { ...z, st: 'yes', mk: 'yes', age65: 'yes' }) as { interp: string }).interp, /13\.2%/); });
const af = { valve: 'no', age: '76', chf: 'yes', htn: 'yes', dm: 'no', str: 'no', vasc: 'no' };
test('CHA2DS2-VASc and CHA2DS2-VA are kept apart', () => {
  assert.equal(value('cha2ds2vasc', { ...af, sex: 'female' }), 5); assert.equal(value('cha2ds2vasc', { ...af, sex: 'male' }), 4); assert.equal(value('cha2ds2va', af), 4);
  assert.equal(value('cha2ds2vasc', { ...af, age: '64', sex: 'male', chf: 'no', htn: 'no' }), 0); assert.equal(value('cha2ds2vasc', { ...af, age: '65', sex: 'male', chf: 'no', htn: 'no' }), 1);
  const f2 = run('cha2ds2vasc', { ...af, age: '60', sex: 'female', chf: 'no' }); assert.match((f2 as { interp: string }).interp, /intermediate/);
});
test('AF scores refuse to score a mechanical valve or significant MS', () => { assert.equal(run('cha2ds2vasc', { ...af, valve: 'yes', sex: 'male' }).status, 'invalid'); assert.equal(run('cha2ds2va', { ...af, valve: 'yes' }).status, 'invalid'); });
test('HAS-BLED never tells the user to withhold anticoagulation', () => { const v = Object.fromEntries(calcDef('hasbled').inputs.map((i) => [i.id, 'yes'])); assert.equal(value('hasbled', v), 9); assert.match((run('hasbled', v) as { interp: string }).interp, /Not a reason by itself/); });
test('Sgarbossa: original needs 3 points; modified needs any one', () => { const n = { cste: 'no', cstd: 'no', dste: 'yes', ratio: 'no' }; assert.equal(value('sgarbossa', n), 2); assert.match((run('sgarbossa', n) as { interp: string }).interp, /not excluded/); assert.match((run('sgarbossa', { ...n, dste: 'no', ratio: 'yes' }) as { interp: string }).interp, /Modified criteria met/); });
test('every calculator with one input missing is incomplete and carries no value', () => {
  for (const c of CALCS.filter((x) => x.status === 'active')) for (const drop of c.inputs) {
    const v: Record<string, string> = {}; for (const i of c.inputs) if (i.id !== drop.id) v[i.id] = i.kind === 'choice' ? i.opts![0]!.v : String(i.range![0] + (i.range![1] - i.range![0]) / 4);
    const r = evaluate(c, v, S); assert.equal(r.status, 'incomplete', `${c.id} without ${drop.id}`); assert.ok(!('value' in r));
  }
});
test('GRACE is disabled', () => { const r = run('grace', {}); assert.equal(r.status, 'invalid'); });
test('unknown and unassessed findings are never inherited as "no"', () => {
  let e = newEncounter(); assert.deepEqual(inheritedInputs(calcDef('cha2ds2vasc'), e), {});
  e = mark(e, 'unknown', 'hxDM', 'hxHTN'); e = mark(e, 'absent', 'hxHF'); e = mark(e, 'present', 'hxStroke'); const v = inheritedInputs(calcDef('cha2ds2vasc'), e); assert.equal(v['dm'], undefined); assert.equal(v['chf'], 'no'); assert.equal(v['str'], 'yes');
  assert.equal(inheritedInputs(calcDef('timi'), mark(newEncounter(), 'absent', 'hxHTN', 'hxDM'))['rf3'], undefined);
});
test('number parsing refuses anything ambiguous', () => { for (const x of ['', ' ', '1,5', '12abc', '1e3', 'NaN', '--2', '1.2.3']) assert.equal(parseNumber(x), null, x); assert.equal(parseNumber('1.5'), 1.5); });
test('impossible values refused; severe but real values accepted and marked', () => {
  assert.equal(parseMeasure('spo2', '104', '%').ok, false); assert.equal(parseMeasure('cr', '120', 'mg/dL').ok, false); assert.equal(parseMeasure('k', '4.1', 'furlong').ok, false);
  const s = parseMeasure('sbp', '52', 'mmHg'); assert.ok(s.ok && s.level === 'uncommon'); assert.ok(parseMeasure('hr', '24', '/min').ok); assert.ok(parseMeasure('k', '8.9', 'mmol/L').ok);
});
test('creatinine in µmol/L is converted before use', () => { const e = put(newEncounter(), 'cr', 88.4, 'µmol/L'); assert.equal(inheritedInputs(calcDef('cg'), e)['cr'], '1'); });
test('trends: no percent from zero, no mixing of units or assays', () => {
  let e = put(put(newEncounter(), 'trop', 0, 'ng/L', 3, { assay: 'A', url99: 16 }), 'trop', 20, 'ng/L', 0, { assay: 'A', url99: 16 }); let t = trend(e, 'trop')!; assert.equal(t.abs, 20); assert.equal(t.pct, undefined); assert.equal(t.hours, 3);
  e = put(put(newEncounter(), 'trop', 10, 'ng/L', 3, { assay: 'A' }), 'trop', 20, 'ng/L', 0, { assay: 'B' }); t = trend(e, 'trop')!; assert.equal(t.abs, undefined); assert.match(t.warning!, /Different/);
  e = put(put(newEncounter(), 'cr', 1, 'mg/dL', 3), 'cr', 120, 'µmol/L', 0); assert.match(trend(e, 'cr')!.warning!, /Units differ/);
});
