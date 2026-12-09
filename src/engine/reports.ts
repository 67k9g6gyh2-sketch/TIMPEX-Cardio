/** Deterministic report generator. Writes only what is documented. */
import type { Encounter, Settings } from './types.ts';
import { ecgsByTime, echosByTime, lastEcg } from './encounter.ts';
import { GROUPS, findingDef, pathwayDef } from './findings.ts';
import { MEASURES, bestMap, comparable, fmt, latest, measDef, series, trend } from './measures.ts';
import { buildDiagnosis, dxDef } from './diagnosis.ts';
import { ecgQtc, lvhVoltage, stAnalysis } from './ecg.ts';
import { interpText } from './ecginterp.ts';
import { criticalFlags } from './safety.ts';
import { missingFor, suggest } from './reasoning.ts';
import { planLines } from './plan.ts';
import { reportScores } from './scores.ts';

export type ReportType = 'er' | 'full' | 'dx' | 'admit' | 'cardio' | 'icu' | 'progress' | 'ecg';
export const REPORTS: { id: ReportType; label: string }[] = [
  { id: 'er', label: 'ER endorsement' }, { id: 'cardio', label: 'Cardiology referral' }, { id: 'icu', label: 'ICU endorsement' }, { id: 'admit', label: 'Admission impression' },
  { id: 'dx', label: 'Cardiac diagnosis' }, { id: 'full', label: 'Complete assessment' }, { id: 'progress', label: 'Progress update' }, { id: 'ecg', label: 'ECG report' },
];
export const tm = (iso: string): string => { const d = new Date(iso); if (Number.isNaN(d.getTime())) return ''; const p = (n: number) => String(n).padStart(2, '0'); return `${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
export function greeting(set: Settings, now = new Date()): string { if (set.greeting.trim()) return set.greeting.trim(); const h = now.getHours(); return `Good ${h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'}, Doctors!`; }
const cap = (s: string) => s ? s[0]!.toUpperCase() + s.slice(1) : s;
/** Absent findings worded 'no X' go in the (−) list; ones worded as a statement ('extremities not warm') are written as statements. */
function signs(enc: Encounter, ids: string[]): string[] { const y = list(enc, ids, 'present'), n = list(enc, ids, 'absent'); const pos = [...y, ...n.filter((x) => !x.startsWith('no '))], neg = n.filter((x) => x.startsWith('no ')).map((x) => x.slice(3)); return [...(pos.length ? [`(+) ${pos.join(', ')}`] : []), ...(neg.length ? [`(−) ${neg.join(', ')}`] : [])]; }
const list = (enc: Encounter, ids: string[], s: 'present' | 'absent') => [...new Set(ids)].filter((i) => enc.findings[i]?.s === s).map((i) => s === 'present' ? findingDef(i).pos : findingDef(i).neg);

export function vitalsText(enc: Encounter): string {
  const p: string[] = []; const s = latest(enc, 'sbp'), d = latest(enc, 'dbp');
  if (s) p.push(`BP ${fmt(s.value, 0)}/${d ? fmt(d.value, 0) : '?'}`);
  const mp = bestMap(enc); if (mp && !mp.estimated) p.push(`MAP ${fmt(mp.value, 0)} (measured)`);
  for (const [c, dp] of [['hr', 0], ['rr', 0], ['spo2', 0], ['temp', 1]] as const) { const m = latest(enc, c); if (m) p.push(`${measDef(c).short} ${fmt(m.value, dp)}${c === 'spo2' ? '%' : c === 'temp' ? '°C' : ''}${c === 'spo2' && enc.o2 ? ` on ${enc.o2}` : ''}`); }
  const u = latest(enc, 'uo'); if (u) p.push(`UO ${fmt(u.value, 0)} mL/h`);
  const ts = [s, latest(enc, 'hr'), latest(enc, 'spo2')].filter(Boolean).map((x) => Date.parse(x!.at)); const t = ts.length ? ` (${tm(new Date(Math.max(...ts)).toISOString())})` : '';
  return p.length ? p.join(', ') + t : '';
}
export function ecgText(enc: Encounter, g = lastEcg(enc)): string {
  if (!g) return ''; const p: string[] = [];
  if (g.rhythm) p.push(cap(dxDef(g.rhythm).phrase)); if (g.rate !== undefined) p.push(`rate ${g.rate}/min`); if (g.regular) p.push(g.regular); if (g.axis) p.push(`${g.axis} axis`);
  if (g.pr !== undefined) p.push(`PR ${g.pr} ms`); if (g.qrs !== undefined) p.push(`QRS ${g.qrs} ms`); const q = ecgQtc(g); if (q) p.push(q.text);
  if (g.conduction && g.conduction !== 'none') p.push(g.conduction === 'paced' ? 'paced' : g.conduction); if (g.conduction === 'none') p.push('no bundle branch block');
  if (g.lvh === 'present') p.push('LVH by voltage'); p.push(...lvhVoltage(g, enc.sex).filter((x) => x.includes(': meets')));
  const tag = (k: string) => Object.entries(g.leads).filter(([, o]) => o!.tags.includes(k as never)).map(([l, o]) => l + (k === 'STE' || k === 'STD' ? (o!.st !== undefined ? ` ${Math.abs(o!.st)} mm` : '') : ''));
  for (const [k, n] of [['STE', 'ST elevation'], ['STD', 'ST depression'], ['TWI', 'T-wave inversion'], ['HYP', 'hyperacute T waves'], ['Q', 'pathologic Q waves'], ['OTH', 'other abnormality']] as const) { const l = tag(k); if (l.length) p.push(`${n} in ${l.join(', ')}`); }
  const a = stAnalysis(g, enc.sex, enc.age); if (a.steMet) p.push(`possible territory: ${a.territories.join(', ')}`); if (g.note?.trim()) p.push(g.note.trim());
  return p.length ? `${p.join(', ')} (${tm(g.at)})` : '';
}
export function labsText(enc: Encounter): string[] {
  const out: string[] = [];
  for (const m of MEASURES.filter((x) => x.group === 'lab')) {
    const s = series(enc, m.code); if (!s.length) continue; const l = s[0]!;
    if (m.code === 'trop') { const ok = s.slice(1).every((x) => comparable(l, x) === null); const show = ok ? [...s].reverse() : [l]; out.push(`${m.short} ${show.map((x) => `${fmt(x.value, 3)} ${x.unit} (${tm(x.at)})`).join(' → ')}${l.url99 !== undefined ? `, 99th percentile ${l.url99}` : ', 99th percentile not recorded'}${l.assay ? `, ${l.assay}` : ''}`); continue; }
    const t = trend(enc, m.code); out.push(`${m.short} ${fmt(l.value, 2)}${l.unit ? ' ' + l.unit : ''}${t?.prev && !t.warning ? ` (previous ${fmt(t.prev.value, 2)})` : ''}`);
  }
  return out;
}
export function echoText(enc: Encounter): string[] {
  return echosByTime(enc).map((e, i) => { const p: string[] = []; if (e.lvef !== undefined) p.push(`LVEF ${e.lvef}%${e.lvefEstimated ? ' (visual estimate)' : e.lvefMethod ? ` (${e.lvefMethod})` : ''}`); if (e.wallMotion) p.push({ normal: 'normal wall motion', regional: 'regional wall motion abnormality', global: 'global hypokinesia' }[e.wallMotion] ?? e.wallMotion); if (e.rvFunction) p.push(`RV function ${e.rvFunction}`); if (e.chambers?.trim()) p.push(e.chambers.trim()); if (e.valves?.trim()) p.push(e.valves.trim()); if (e.effusion) p.push(e.effusion === 'none' ? 'no pericardial effusion' : `${e.effusion} pericardial effusion`); if (e.raCollapse === 'present') p.push('RA collapse'); if (e.rvCollapse === 'present') p.push('RV collapse'); if (e.note?.trim()) p.push(e.note.trim()); return p.length ? `${e.kind === 'pocus' ? 'Bedside ultrasound' : '2D echo'}${i > 0 ? ' (previous)' : ''} ${tm(e.at)}: ${p.join(', ')}` : ''; }).filter(Boolean);
}
export function historyText(enc: Encounter): string[] {
  const o: string[] = []; if (enc.hpi.trim()) o.push(enc.hpi.trim());
  if (enc.onsetAt) o.push(`Onset: ${tm(enc.onsetAt)}`);
  const q = Object.entries(enc.opqrst).filter(([, v]) => v.trim()).map(([k, v]) => `${k}: ${v.trim()}`); if (q.length) o.push(q.join('; '));
  const sx = [...GROUPS.symptoms, ...GROUPS.cp, ...GROUPS.dys, ...GROUPS.palp, ...GROUPS.syn, ...GROUPS.ede, 'ongoingPain']; o.push(...signs(enc, sx));
  const hx = [...GROUPS.history, ...GROUPS.vte, ...GROUPS.aor]; const h = list(enc, hx, 'present'); if (h.length) o.push(`Known: ${h.join(', ')}`);
  if (enc.meds.trim()) o.push(`Medications: ${enc.meds.trim()}`); if (enc.allergies.trim()) o.push(`Allergies: ${enc.allergies.trim()}`);
  return o;
}
export function peText(enc: Encounter): string[] {
  const ids = [...GROUPS.redflags.filter((x) => x !== 'ongoingPain'), ...GROUPS.general, ...GROUPS.perfusion, ...GROUPS.congestion, ...GROUPS.cardiac, ...GROUPS.vascular, ...GROUPS.shk, ...GROUPS.tod]; const o = signs(enc, ids); if (enc.otherFindings.trim()) o.push(enc.otherFindings.trim()); return o;
}
export function rapidSummary(enc: Encounter, set: Settings) {
  const crit = criticalFlags(enc); const sg = suggest(enc, set); const miss = [...new Set(enc.complaints.flatMap((c) => missingFor(enc, pathwayDef(c).needs)))];
  if (enc.age === undefined) miss.unshift('Age'); if (!enc.complaints.length && !enc.cc.trim()) miss.unshift('Chief complaint');
  return { critical: crit, suggestions: sg, missing: miss };
}
const demoTag = '*** SIMULATED CASE – NOT A REAL PATIENT ***';

export function report(type: ReportType, enc: Encounter, set: Settings, opts: { comprehensive?: boolean; style?: 'sentence' | 'parts' } = {}, now = new Date()): string {
  const B = (s: string) => set.viberBold ? `*${s}*` : s;
  const out: string[] = []; const full = !!opts.comprehensive || type === 'full';
  const sec = (title: string, lines: string[]) => { const l = lines.map((x) => x.trim()).filter(Boolean); if (l.length) out.push('', B(title), ...l); else if (full) out.push('', B(title), 'Not documented'); };
  const dx = buildDiagnosis(enc, set);
  const imp = (): string[] => {
    const l: string[] = [];
    if (enc.dx.edited?.trim()) l.push(enc.dx.edited.trim()); else if (opts.style === 'parts') l.push(...dx.parts.map((p) => `${p.title}: ${p.lines.join('; ')}`)); else if (dx.sentence) l.push(dx.sentence);
    if (enc.dx.other.trim()) l.push(...enc.dx.other.trim().split('\n'));
    if (dx.differentials.length) l.push(`To consider: ${dx.differentials.join(', ')}`);
    if (dx.excluded.length) l.push(`Excluded: ${dx.excluded.join(', ')}`);
    if (l.length && dx.unconfirmed) l.push('(Working impression; not all items are confirmed.)');
    return l;
  };
  const risk = reportScores(enc, set).map((x) => x.text); const plan = planLines(enc, set);
  const ageSex = [enc.age !== undefined ? `${enc.age}` : '', enc.sex ? (enc.sex === 'male' ? 'M' : 'F') : ''].filter(Boolean).join('/');
  const head = (lead: string) => { out.push(greeting(set, now), '', lead, '', `Patient: ${enc.alias || '(not stated)'}`); if (ageSex) out.push(`Age/Sex: ${ageSex}`); if (enc.location.trim()) out.push(`Location: ${enc.location.trim()}`); };
  const foot = () => { out.push('', set.closing || 'Thank you, Doctors.'); if (set.signature.trim()) out.push('', set.signature.trim()); if (set.institution.trim()) out.push(set.institution.trim()); };
  if (enc.demo) out.push(demoTag, '');
  const cc = enc.cc.trim() || enc.complaints.map((c) => pathwayDef(c).label).join(', ');
  const pend = [enc.pending]; const ser = ['trop', 'lactate', 'cr', 'k', 'hb'].map((c) => trend(enc, c)).filter((t) => t?.prev && !t.warning).map((t) => `${measDef(t!.code).short}: ${fmt(t!.prev!.value, 2)} → ${fmt(t!.last.value, 2)} ${t!.unit} over ${t!.hours} h`);
  if (type === 'dx') { out.push(B('COMPLETE CARDIAC DIAGNOSIS'), ...(imp().length ? imp() : ['No diagnosis entered'])); if (enc.demo) out.push('', demoTag); return out.join('\n'); }
  if (type === 'ecg') { out.push(B('ECG INTERPRETATION (physician-read)')); const gs = ecgsByTime(enc); if (!gs.length) out.push('No ECG documented'); gs.forEach((g, i) => { const t = interpText(g, { sex: enc.sex, age: enc.age, k: i === 0 ? latest(enc, 'k')?.value : undefined, prev: gs[i + 1] }, true); if (t.length) out.push('', B(tm(g.at) + (g.src === 'photo' ? ' (read from a photo, confirmed by the physician)' : '')), ...t); }); return out.join('\n'); }
  if (type === 'progress') {
    head('Respectfully updating on the following patient:'); sec('LATEST VITAL SIGNS', [vitalsText(enc)]); sec('SERIAL CHANGES', ser); sec('LATEST ECG', [ecgText(enc)]); sec('IMPRESSION', imp()); sec('CURRENT MANAGEMENT', [enc.mgmt]); sec('PENDING', pend); sec('PLAN', plan);
  } else if (type === 'admit') {
    out.push(B('ADMISSION IMPRESSION'), ...(imp().length ? imp() : ['No diagnosis entered'])); sec('RISK STRATIFICATION', risk); sec('PLAN', plan); if (enc.demo) out.push('', demoTag); return out.join('\n');
  } else {
    head(type === 'cardio' ? 'Respectfully referring the following patient for cardiology evaluation:' : type === 'icu' ? 'Respectfully endorsing the following patient for ICU care:' : 'Respectfully endorsing the following patient:');
    sec('CHIEF COMPLAINT', [cc]); sec('PERTINENT HISTORY', historyText(enc)); sec('LATEST VITAL SIGNS', [vitalsText(enc)]); sec('PERTINENT PHYSICAL EXAMINATION', peText(enc)); sec('ECG FINDINGS', [ecgText(enc)]); sec('PERTINENT LABORATORY RESULTS', labsText(enc).length ? [labsText(enc).join('; ')] : []); sec('ECHOCARDIOGRAPHIC FINDINGS', echoText(enc));
    if (type === 'icu' || type === 'full') { sec('SERIAL CHANGES', ser); const ev = enc.events.map((e) => `${tm(e.at)} ${e.label}`); if (ev.length) sec('TIMELINE', ev); }
    sec('COMPLETE CARDIAC IMPRESSION', imp()); sec('RISK STRATIFICATION', risk); sec('CURRENT MANAGEMENT', [enc.mgmt]); sec('PENDING DIAGNOSTICS', pend); sec('PLAN AND RECOMMENDATIONS', plan);
  }
  foot(); if (enc.demo) out.push('', demoTag);
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}

