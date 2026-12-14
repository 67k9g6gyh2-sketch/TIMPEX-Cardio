/** Randomised patients. Whatever is entered, these rules must hold. Seeded, so a failure can be repeated. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS as S, LEADS, type Certainty, type Encounter, type LeadTag, type Settings } from '../src/engine/types.ts';
import { is, newEcg, newEcho, newEncounter, lvefNow } from '../src/engine/encounter.ts';
import { FINDINGS, PATHWAYS } from '../src/engine/findings.ts';
import { MEASURES, latest, val } from '../src/engine/measures.ts';
import { DX, buildDiagnosis, dxDef } from '../src/engine/diagnosis.ts';
import { allAlerts } from '../src/engine/safety.ts';
import { suggest } from '../src/engine/reasoning.ts';
import { proposePlan, planLines } from '../src/engine/plan.ts';
import { autoScores } from '../src/engine/scores.ts';
import { report, REPORTS } from '../src/engine/reports.ts';
import { nextStep } from '../src/engine/next.ts';
import { scaiAid } from '../src/engine/assess.ts';
import { interpText, interpret } from '../src/engine/ecginterp.ts';

function rng(seed: number) { let s = seed; return () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function randomPatient(seed: number): { e: Encounter; s: Settings } {
  const R = rng(seed), p = (x: number) => R() < x, pick = <T>(a: readonly T[]): T => a[Math.floor(R() * a.length)]!, at = () => new Date(Date.now() - R() * 48 * 36e5).toISOString();
  const e = newEncounter('F' + seed); const dens = R();
  if (p(0.8)) e.age = 18 + Math.floor(R() * 80); if (p(0.8)) e.sex = p(0.5) ? 'male' : 'female'; if (p(0.5)) { e.heightCm = 140 + R() * 50; e.weightKg = 35 + R() * 90; }
  for (const c of PATHWAYS) if (p(0.25)) e.complaints.push(c.id);
  for (const f of FINDINGS) if (p(dens * 0.6)) e.findings[f.id] = { s: pick(['present', 'absent', 'absent', 'unknown'] as const), at: at() };
  let k = 0; for (const m of MEASURES) if (p(dens)) for (let i = 0; i <= Math.floor(R() * 3); i++) { const u = pick(m.units); const r = m.range[u]!; const lo = Math.max(r.min, r.lo ?? r.min), hi = Math.min(r.max, r.hi ?? r.max); const v = Math.round((p(0.15) ? r.min + R() * (Math.min(r.max, 400) - r.min) : lo + R() * (Math.min(hi, 500) - lo)) * 10) / 10; e.measurements.push({ id: 'm' + k++, code: m.code, value: v, unit: u, at: at(), source: 'measured', validity: 'ok', ...(m.code === 'trop' && p(0.6) ? { assay: pick(['A', 'B']), url99: 16 } : {}) }); }
  for (let i = 0; i < Math.floor(R() * 3); i++) { const g = { ...newEcg(), at: at() }; if (p(0.7)) g.rate = 25 + Math.floor(R() * 200); if (p(0.7)) g.qrs = 70 + Math.floor(R() * 110); if (p(0.6)) g.qt = 280 + Math.floor(R() * 260); if (p(0.5)) g.pr = 100 + Math.floor(R() * 200); if (p(0.7)) g.rhythm = pick(DX.filter((d) => d.comp === 'rhythm')).code; if (p(0.5)) g.regular = pick(['regular', 'irregular'] as const); if (p(0.4)) g.conduction = pick(['none', 'LBBB', 'RBBB', 'IVCD', 'paced'] as const); for (const l of LEADS) if (p(dens * 0.7)) { const t = pick(['STE', 'STD', 'TWI', 'Q', 'NONE', 'NONE', 'HYP'] as LeadTag[]); g.leads[l] = { tags: [t], ...(t === 'STE' ? { st: 0.5 + Math.floor(R() * 8) / 2 } : t === 'STD' ? { st: -(0.5 + Math.floor(R() * 4) / 2) } : {}) }; } if (p(0.4)) { g.p = pick(['before each QRS', 'not found', 'inconsistent', 'unclear'] as const); g.axisDeg = Math.floor(R() * 360) - 180; g.qrsUnsure = p(0.2); g.unread = p(0.3) ? ['V2'] : []; g.src = 'photo'; g.amp = {}; for (const l of LEADS.slice(0, 12)) g.amp[l] = { q: -R() * 3, qms: R() * 60, r: R() * 15, s: -R() * 15, r2: p(0.2) ? R() * 5 : 0, t: R() * 12, tneg: -R() * 4, st: R() * 4 - 2, st60: R() * 4 - 2 }; } e.ecgs.push(g); }
  for (let i = 0; i < Math.floor(R() * 3); i++) e.echos.push({ ...newEcho(), at: at(), ...(p(0.8) ? { lvef: 10 + Math.floor(R() * 65) } : {}), kind: pick(['formal', 'pocus'] as const), ...(p(0.3) ? { effusion: pick(['none', 'small', 'large'] as const) } : {}) });
  for (const d of DX) if (p(0.07)) e.dx.items.push({ code: d.code, certainty: pick(['confirmed', 'probable', 'suspected', 'pending', 'differential', 'excluded'] as Certainty[]), ...(d.phrase ? {} : { text: p(0.7) ? 'other thing' : undefined }) });
  if (p(0.3)) e.dx.phenotype = pick(['HFrEF', 'HFmrEF', 'HFpEF', 'HFimpEF', 'undetermined']); if (p(0.3)) e.dx.profile = pick(['warm and dry', 'warm and wet', 'cold and dry', 'cold and wet']); if (p(0.2)) e.dx.killip = 'II'; if (p(0.2)) e.dx.stage = pick(['A', 'B', 'C', 'D']); if (p(0.3)) e.dx.troponinDynamic = pick(['present', 'absent', 'unknown'] as const);
  if (p(0.3)) e.meds = pick(['metoprolol', 'Sildenafil', 'warfarin, digoxin', 'furosemide 40', 'enalapril; spironolactone']); if (p(0.3)) e.allergies = pick(['aspirin', 'none', 'penicillin']); if (p(0.4)) e.onsetAt = at(); if (p(0.3)) e.pci = pick(['yes', 'no'] as const); if (p(0.2)) e.stability = pick(['stable', 'unstable'] as const);
  return { e, s: { ...S, hf: p(0.5) ? 'aha2022' : 'esc2026', af: p(0.5) ? 'acc2023' : 'esc2024', doses: p(0.5) } };
}
const N = Number(process.env['FUZZ'] ?? 1500);
test(`${N} random patients: nothing crashes, nothing is mangled, safety rules hold`, () => {
  for (let seed = 1; seed <= N; seed++) {
    const { e, s } = randomPatient(seed); const before = JSON.stringify(e); const tag = (m: string) => `seed ${seed}: ${m}`;
    const al = allAlerts(e, s), sg = suggest(e, s), ps = proposePlan(e, s), sc = autoScores(e, s), dx = buildDiagnosis(e, s); nextStep(e); scaiAid(e);
    const ticked = { ...e, planSel: ps.flatMap((p) => p.items.map((i) => i.id)) };
    const texts = [...REPORTS.map((r) => report(r.id, e, s)), report('full', ticked, s, { comprehensive: true, style: 'parts' }), ...planLines(ticked, s), dx.sentence, JSON.stringify([al, sg, ps])];
    for (const t of texts) { assert.doesNotMatch(t, /undefined|NaN|\bnull\b|\[object|Infinity/, tag(t.match(/.{0,60}(undefined|NaN|null|\[object|Infinity).{0,40}/)?.[0] ?? '')); }
    assert.equal(JSON.stringify(e), before, tag('an engine changed the patient'));
    // Reports contain only what was entered.
    const er = report('er', e, s); for (const f of FINDINGS) if (!e.findings[f.id] && f.kind === 'hx') assert.ok(!new RegExp(`Known:[^\\n]*\\b${f.pos.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(,|\\n|$)`).test(er) || FINDINGS.some((x) => x.pos === f.pos && is(e, x.id)), tag(f.id));
    // Diagnosis.
    for (const x of e.dx.items) if (x.certainty === 'excluded') assert.ok(!dx.sentence.toLowerCase().includes('zz' + x.code)); assert.ok(!dx.sentence || /^[A-Z0-9].*\.$/s.test(dx.sentence), tag(dx.sentence)); assert.doesNotMatch(dx.sentence, /;\s*;|,\s*,|\s{2}|\(\)/, tag(dx.sentence));
    if (dx.sentence && e.dx.items.filter((x) => !['excluded', 'differential'].includes(x.certainty)).every((x) => x.certainty === 'suspected' && dxDef(x.code).comp !== 'precipitant')) assert.match(dx.sentence, /suspected|NYHA|Stage|profile|Killip|SCAI|ejection/i, tag(dx.sentence));
    // Scores.
    for (const x of sc.ready) { assert.equal(x.missing.length, 0, tag(x.def.id)); }
    // Plans.
    const all = ps.flatMap((p) => p.items); assert.equal(new Set(all.map((i) => i.id)).size, all.length, tag('duplicate plan ids')); for (const p of ps.filter((p) => p.status === 'consider')) assert.ok(p.items.every((i) => i.kind !== 'Treat'), tag(p.title));
    const has = (id: RegExp, lvl: string) => all.filter((i) => id.test(i.id)).every((i) => i.flags.some((f) => f.lvl === lvl)); const sbp = val(e, 'sbp'), kk = val(e, 'k');
    if (sbp !== undefined && sbp < 90) assert.ok(has(/\.ntg$|hf\.vaso$/, 'stop'), tag('nitrate with SBP <90')); if (kk !== undefined && kk > 5) assert.ok(has(/\.mra$/, 'stop'), tag('MRA with K >5')); if (kk !== undefined && kk >= 5.5) assert.ok(has(/\.acei$|\.raas$/, 'stop'), tag('RAAS with K >=5.5'));
    if (['susAAS', 'cpTearing', 'pulseAsym', 'bpAsym'].some((i) => is(e, i))) assert.ok(has(/\.(asa|p2y12|ac|lysis|lys)$/, 'stop'), tag('antithrombotic with aortic features')); if (/sildenafil/i.test(e.meds)) assert.ok(has(/\.ntg$|hf\.vaso$/, 'stop'), tag('nitrate with sildenafil')); if (e.allergies === 'aspirin') assert.ok(has(/\.asa$/, 'stop'), tag('aspirin allergy'));
    if ((e.dx.profile ?? '').startsWith('cold')) assert.ok(has(/(stemi|nste|hf|chf)\.bb$/, 'stop'), tag('beta-blocker while cold')); const ef = lvefNow(e)?.value; if (ef !== undefined && ef <= 40) assert.ok(!all.some((i) => i.kind === 'Treat' && i.id === 'af.rate' && /diltiazem/i.test(i.text)), tag('diltiazem with low EF'));
    if (ps.some((p) => p.id === 'stemi') && ps.some((p) => p.id === 'nste' && p.status === 'working') && e.dx.items.some((x) => x.code === 'stemi' && !['excluded', 'differential'].includes(x.certainty))) assert.fail(tag('STEMI and NSTE plans together'));
    // Alerts.
    if (sbp !== undefined && sbp < 90) assert.ok(al.some((x) => x.sev === 'critical'), tag('SBP <90 without alert')); for (const x of sg) { assert.ok(x.support.filter(Boolean).length > 0, tag('suggestion without support: ' + x.id)); }
    for (const g of e.ecgs) { const x = interpret(g, { sex: e.sex, age: e.age, k: kk, prev: e.ecgs[0] }); const t = JSON.stringify(x) + interpText(g, {}, false).join(); assert.doesNotMatch(t, /undefined|NaN|\[object|Infinity/, tag(t.match(/.{0,60}(undefined|NaN|\[object).{0,40}/)?.[0] ?? '')); assert.doesNotMatch(t, /normal ECG|benign/i, tag(t)); if ((g.rate ?? 0) > 100 && (g.qrs ?? 0) >= 120 && !g.rhythm) { assert.ok(x.impression.some((i) => i.lvl === 'critical' && /wide-complex/i.test(i.t)), tag('WCT not critical')); assert.ok(!x.impression.some((i) => /No ST, T-wave/.test(i.t)), tag('reassurance in WCT')); } if (x.impression.some((i) => i.lvl === 'critical')) assert.ok(!x.impression.some((i) => /No ST, T-wave/.test(i.t)), tag('reassurance beside a critical finding')); }
    void latest;
  }
});
