import test from 'node:test';
import assert from 'node:assert/strict';
import { repair } from '../src/engine/repair.ts';
import { allAlerts } from '../src/engine/safety.ts';
import { proposePlan } from '../src/engine/plan.ts';
import { report, REPORTS } from '../src/engine/reports.ts';
import { DEFAULT_SETTINGS as S } from '../src/engine/types.ts';
const now = new Date().toISOString();
test('BUG v1.2: a damaged or older saved record could break a screen; repair keeps what is valid and drops the rest', () => {
  assert.equal(repair(null), null); assert.equal(repair('x'), null); assert.equal(repair({ alias: 'no id' }), null);
  const e = repair({ id: 'e1', schema: 1, updatedAt: 'not a date', findings: { chestPain: { s: 'present', at: now }, made_up: { s: 'present' }, jvp: 5 }, measurements: [{ id: 'a', code: 'hr', value: 80, unit: '/min', at: now }, { id: 'b', code: 'hr', value: 'x', unit: '/min', at: now }, { id: 'c', code: 'zz', value: 1, unit: 'u', at: now }, { id: 'd', code: 'hr', value: 80, unit: 'mmHg', at: now }], ecgs: [{ id: 'g', at: now, rhythm: 'stemi', leads: { II: { tags: ['STE'], st: 2 }, ZZ: { tags: [] }, III: null } }, 7], echos: null, dx: { items: [{ code: 'stemi', certainty: 'probable' }, { code: 'nope', certainty: 'probable' }, 'x'] }, complaints: ['chest', 1, 'cp'], age: '60' })!;
  assert.deepEqual(Object.keys(e.findings), ['chestPain']); assert.deepEqual(e.measurements.map((m) => m.id), ['a']); assert.equal(e.ecgs.length, 1); assert.deepEqual(Object.keys(e.ecgs[0]!.leads), ['II']); assert.equal(e.ecgs[0]!.rhythm, undefined); assert.deepEqual(e.dx.items.map((x) => x.code), ['stemi']); assert.ok(e.complaints.every((c) => typeof c === 'string' && c !== 'cp')); assert.ok(Array.isArray(e.echos)); assert.ok(!Number.isNaN(Date.parse(e.updatedAt))); assert.equal(e.age, undefined);
  allAlerts(e, S); proposePlan(e, S); for (const r of REPORTS) report(r.id, e, S);
});
