import { useState } from 'react';
import type { Encounter } from '../engine/types.ts';
import { autoScores } from '../engine/scores.ts';
import { ScorePanel } from './plan.tsx';
import { GROUPS, PATHWAYS, pathwayDef } from '../engine/findings.ts';
import { AGE, HEIGHT, LVEF, MEASURES, WEIGHT, fmt, latest, measDef, parseField, series, trend } from '../engine/measures.ts';
import { echosByTime, newEcho, newEncounter } from '../engine/encounter.ts';
import { rapidSummary, tm, vitalsText } from '../engine/reports.ts';
import { missingFor } from '../engine/reasoning.ts';
import { Alerts, Bullets, Card, FindChips, Icon, Legend, Num, Sec, Seg, Text, TriGroup, When } from './bits.tsx';
import { commit, confirmThen, draft, go, setSettings, start, update, useStore } from './store.ts';
import { SuggestionCard } from './dx.tsx';

const num = (r: Parameters<typeof parseField>[1], label: string, unit: string) => (raw: string) => parseField(raw, r, label, unit);
export function Need({ what, children }: { what: string; children?: unknown }) { void children; return <Card><p>Start a patient encounter to {what}.</p><button className="btn pri" onClick={() => start(newEncounter(''))}>New encounter</button></Card>; }

export function Who({ e, full }: { e: Encounter; full?: boolean }) {
  return <Card title="Patient">
    <div className="g2"><Text id="alias" label="Alias (no name)" ph="e.g. Bed 4" value={e.alias} onChange={(v) => update((x) => ({ ...x, alias: v.slice(0, 40) }))} /><Num id="age" label="Age" unit="yr" value={e.age} parse={num(AGE, 'Age', 'years')} onValue={(n) => update((x) => ({ ...x, age: n }))} /></div>
    <Seg label="Sex" value={e.sex} opts={[['male', 'Male'], ['female', 'Female']]} onChange={(v) => update((x) => ({ ...x, sex: v as Encounter['sex'] }))} />
    {full && <><div className="g2"><Num id="ht" label="Height" unit="cm" value={e.heightCm} parse={num(HEIGHT, 'Height', 'cm')} onValue={(n) => update((x) => ({ ...x, heightCm: n }))} /><Num id="wt" label="Weight" unit="kg" value={e.weightKg} parse={num(WEIGHT, 'Weight', 'kg')} onValue={(n) => update((x) => ({ ...x, weightKg: n }))} /></div>
      <Text id="loc" label="Location" ph="ER, ward, ICU" value={e.location} onChange={(v) => update((x) => ({ ...x, location: v }))} /></>}
  </Card>;
}
const QUICKNAME: Record<string, string> = { shock: 'Shock', hypertension: 'High BP', edema: 'Edema' };
export function Complaints({ e, quick }: { e: Encounter; quick?: boolean }) {
  return <Card title="Presenting problem"><div className="chips">{PATHWAYS.map((p) => { const on = e.complaints.includes(p.id); return <button key={p.id} type="button" className={'chip ' + (on ? 'on' : '')} aria-pressed={on} onClick={() => update((x) => ({ ...x, complaints: on ? x.complaints.filter((c) => c !== p.id) : [...x.complaints, p.id] }))}>{quick ? QUICKNAME[p.id] ?? p.label : p.label}</button>; })}</div>
    {!quick && <Text id="cc" label="Chief complaint in your words" value={e.cc} onChange={(v) => update((x) => ({ ...x, cc: v }))} />}</Card>;
}

const VITALS = ['hr', 'rr', 'spo2', 'temp'];
export function Vitals({ e, extra = [], title = 'Vital signs' }: { e: Encounter; extra?: string[]; title?: string }) {
  const st = useStore(); const [err, setErr] = useState<string[]>([]); const k = (c: string) => `v:${e.id}:${c}`; const at = st.drafts[`vat:${e.id}`];
  const dirty = ['sbp', 'dbp', ...VITALS, ...extra].some((c) => (st.drafts[k(c)] ?? '').trim()); const now = vitalsText(e);
  const box = (c: string, l = measDef(c).short) => <div key={c} className="fld num"><label htmlFor={'v-' + c}>{l}</label><div className="inp"><input id={'v-' + c} inputMode="decimal" enterKeyHint="next" autoComplete="off" value={st.drafts[k(c)] ?? ''} onChange={(ev: any) => draft(k(c), ev.target.value)} /><span>{measDef(c).units[0]}</span></div></div>;
  return <Card title={title}><div className="bp">{box('sbp', 'Systolic')}{box('dbp', 'Diastolic')}</div><div className="vit">{[...VITALS, ...extra].map((c) => box(c))}</div>
    {dirty && <details className="tm"><summary>Taken {at ? tm(at) : 'now'}. Change time</summary><When id="v-at" label="Time taken" value={at} onChange={(v) => draft(`vat:${e.id}`, v ?? '')} /></details>}
    {err.map((x) => <p key={x} className="hint warn" role="status">{x}</p>)}
    {dirty && <button type="button" className="btn pri" onClick={() => setErr(commit('v'))}>Save vital signs</button>}
    {now && <p className="now"><b>Latest:</b> {now}</p>}</Card>;
}

export function Rapid() {
  const st = useStore(); const e = st.encs.find((x) => x.id === st.cur); if (!e) return <Need what="use Rapid ER mode" />;
  const r = rapidSummary(e, st.set); const sc = autoScores(e, st.set);
  return <><Complaints e={e} quick />
    <Card cls="who"><div className="g3w"><Text id="alias" label="Alias (no name)" ph="Bed 4" value={e.alias} onChange={(v) => update((x) => ({ ...x, alias: v.slice(0, 40) }))} /><Num id="age" label="Age" unit="yr" value={e.age} parse={num(AGE, 'Age', 'years')} onValue={(n) => update((x) => ({ ...x, age: n }))} /><Seg label="Sex" value={e.sex} opts={[['male', 'M'], ['female', 'F']]} onChange={(v) => update((x) => ({ ...x, sex: v as Encounter['sex'] }))} /></div></Card>
    <Vitals e={e} />
    <Card title="Red flags"><Legend /><FindChips ids={GROUPS.redflags} e={e} /></Card>
    <Card title="Quick exam"><FindChips ids={['warmExt', 'coldExt', 'crt', 'mottling', 'oliguria', 'jvp', 'crackBasal', 'crackDiffuse', 'orthopnea', 'edema']} e={e} /></Card>
    <TriGroup title="Key history" ids={['hxCAD', 'hxMI', 'hxHF', 'hxHTN', 'hxDM', 'hxValve', 'hxMechValve', 'hxArr', 'hxVTE', 'hxStroke']} e={e} />
    <Card title="Summary" cls="sum">
      <Alerts items={r.critical} />{!r.critical.length && <p className="mut">No critical finding recorded. This does not mean the patient is stable.</p>}
      <Seg label="Your judgement" value={e.stability} opts={[['stable', 'Stable'], ['unstable', 'Unstable']]} onChange={(v) => update((x) => ({ ...x, stability: v as Encounter['stability'] }))} />
      {r.suggestions.slice(0, 4).map((s) => <SuggestionCard key={s.id} s={s} e={e} />)}
      {(sc.ready.length > 0 || sc.numbers.length > 0) && <ScorePanel e={e} compact />}
      <Bullets t="Still missing" xs={r.missing} />
    </Card><button className="lnk" onClick={() => go('full')}>Open the full assessment</button></>;
}

const OP: [string, string][] = [['O', 'Onset'], ['P', 'Provokes / relieves'], ['Q', 'Quality'], ['R', 'Region / radiation'], ['S', 'Severity (0–10)'], ['T', 'Timing']];
export function Full() {
  const st = useStore(); const e = st.encs.find((x) => x.id === st.cur); if (!e) return <Need what="begin a full assessment" />;
  return <><Who e={e} full /><Complaints e={e} />
    <Sec title="History of present illness" open><When id="onset" label="Symptom onset" value={e.onsetAt} onChange={(v) => update((x) => ({ ...x, onsetAt: v }))} /><Text id="hpi" label="Narrative" rows={4} value={e.hpi} onChange={(v) => update((x) => ({ ...x, hpi: v }))} />
      <div className="g2"><Text id="meds" label="Medications" rows={2} value={e.meds} onChange={(v) => update((x) => ({ ...x, meds: v }))} /><Text id="allg" label="Allergies" rows={2} value={e.allergies} onChange={(v) => update((x) => ({ ...x, allergies: v }))} /></div></Sec>
    {e.complaints.map((c) => { const p = pathwayDef(c); const miss = missingFor(e, p.needs); return <section key={c} className="path"><h2>{p.label}</h2>
      {c === 'chestpain' && <Sec title="OPQRST"><div className="g2">{OP.map(([k, l]) => <Text key={k} id={'op' + k} label={l} value={e.opqrst[l] ?? ''} onChange={(v) => update((x) => ({ ...x, opqrst: { ...x.opqrst, [l]: v } }))} />)}</div></Sec>}
      {p.sets.map((s, i) => <TriGroup key={s.title} title={s.title} ids={s.ids} e={e} open={i === 0} />)}
      <Sec title="Consider" sub={miss.length ? `${miss.length} data missing` : undefined}><Bullets t="Life-threatening, think of first" xs={p.critical} cls="crit" /><Bullets t="Other causes" xs={p.other} /><Bullets t="Still missing" xs={miss} /></Sec></section>; })}
    <h2 className="h">Checklist</h2><Legend />
    <TriGroup title="Red flags" ids={GROUPS.redflags} e={e} /><TriGroup title="Symptoms" ids={GROUPS.symptoms} e={e} /><TriGroup title="Cardiovascular history" ids={GROUPS.history} e={e} />
    <h2 className="h">Examination</h2><Vitals e={e} /><Text id="o2" label="Oxygen support" ph="e.g. room air, 2 L/min nasal cannula" value={e.o2} onChange={(v) => update((x) => ({ ...x, o2: v }))} />
    <TriGroup title="General" ids={GROUPS.general} e={e} /><TriGroup title="Perfusion" ids={GROUPS.perfusion} e={e} /><TriGroup title="Congestion" ids={GROUPS.congestion} e={e} /><TriGroup title="Heart" ids={GROUPS.cardiac} e={e} /><TriGroup title="Vascular" ids={GROUPS.vascular} e={e} />
    <Text id="othf" label="Other findings" rows={2} value={e.otherFindings} onChange={(v) => update((x) => ({ ...x, otherFindings: v }))} /></>;
}

const QUICK = ['trop', 'ntprobnp', 'cr', 'k', 'na', 'mg', 'hb', 'plt', 'inr', 'lactate'];
export function Labs() {
  const st = useStore(); const e = st.encs.find((x) => x.id === st.cur); const [more, setMore] = useState(false); const [err, setErr] = useState<string[]>([]);
  if (!e) return <Need what="record results" />;
  const all = MEASURES.filter((m) => m.group === 'lab' || m.group === 'other').map((m) => m.code); const codes = more ? [...QUICK, ...all.filter((c) => !QUICK.includes(c))] : QUICK; const k = (c: string) => `l:${e.id}:${c}`; const dirty = all.some((c) => (st.drafts[k(c)] ?? '').trim()); const at = st.drafts[`lat:${e.id}`];
  const lastT = latest(e, 'trop'); const assay = st.drafts[`lassay:${e.id}`] ?? lastT?.assay ?? '', url = st.drafts[`lurl:${e.id}`] ?? (lastT?.url99 !== undefined ? String(lastT.url99) : '');
  const save = () => { if ((st.drafts[k('trop')] ?? '').trim()) { draft(`lassay:${e.id}`, assay); draft(`lurl:${e.id}`, url); } setErr(commit('l')); };
  return <><Card title="Results"><p className="mut">Fill in what you have, then save once.</p>
    <div className="labs">{codes.map((c) => { const d = measDef(c); const unit = d.units.length === 1 ? d.units[0]! : st.set.units[c]; const prev = latest(e, c); const has = (st.drafts[k(c)] ?? '').trim() !== ''; return <div key={c} className="lab"><label htmlFor={'l-' + c}>{d.short}{prev && <small>last {fmt(prev.value, 2)}</small>}</label><input id={'l-' + c} inputMode="decimal" enterKeyHint="next" autoComplete="off" value={st.drafts[k(c)] ?? ''} onChange={(ev: any) => draft(k(c), ev.target.value)} />{d.units.length === 1 ? <span className="un">{d.units[0]}</span> : <select aria-label={`${d.short} unit`} className={has && unit === undefined ? 'ask' : ''} value={unit ?? ''} onChange={(ev: any) => setSettings({ units: { ...st.set.units, [c]: ev.target.value } })}><option value="" disabled>unit?</option>{d.units.map((u) => <option key={u} value={u}>{u}</option>)}</select>}
      {c === 'trop' && (has || lastT) && <div className="tropx"><Text id="assay" label="Assay" ph="e.g. hs-TnI" value={assay} onChange={(v) => draft(`lassay:${e.id}`, v)} /><div className="fld"><label htmlFor="url">99th percentile</label><input id="url" inputMode="decimal" value={url} onChange={(ev: any) => draft(`lurl:${e.id}`, ev.target.value)} /></div></div>}</div>; })}</div>
    <button className="lnk" onClick={() => setMore(!more)}>{more ? 'Show fewer tests' : 'More tests'}</button>
    {dirty && <details className="tm"><summary>Collected {at ? tm(at) : 'now'}. Change time</summary><When id="lat" label="Time collected" value={at} onChange={(v) => draft(`lat:${e.id}`, v ?? '')} /></details>}
    {err.map((x) => <p key={x} className="hint warn" role="status">{x}</p>)}<button className="btn pri" disabled={!dirty} onClick={save}>Save results</button></Card>
    {e.measurements.length > 0 && <Card title="Recorded values"><TrendTable e={e} /></Card>}<h2 className="h">Scores from this data</h2><ScorePanel e={e} compact /></>;
}
export function TrendTable({ e }: { e: Encounter }) {
  const have = MEASURES.filter((m) => series(e, m.code).length);
  return <div className="trends">{have.map((m) => { const t = trend(e, m.code)!; const s = series(e, m.code); return <details key={m.code}><summary><b>{m.short}</b><span className="tv">{fmt(t.last.value, 2)} <small>{t.unit}</small></span><span className={'td ' + (t.dir ?? '')}>{t.warning ? 'not comparable' : t.abs === undefined ? '' : `${t.dir === 'up' ? '▲' : t.dir === 'down' ? '▼' : '='} ${fmt(Math.abs(t.abs), 2)}${t.pct !== undefined ? ` (${t.pct > 0 ? '+' : ''}${fmt(t.pct, 0)}%)` : ''} in ${t.hours} h`}</span></summary>
    {t.warning && <p className="hint warn">{t.warning}</p>}<ul>{s.map((x) => <li key={x.id}><span>{tm(x.at)}</span><b>{fmt(x.value, 3)} {x.unit}</b><small>{x.source}{x.validity === 'uncommon' ? ', uncommon value' : ''}{x.assay ? `, ${x.assay}` : ''}{x.url99 !== undefined ? `, 99th ${x.url99}` : ''}</small><button className="mini" aria-label="Delete value" onClick={() => confirmThen('Delete this value?', `${m.short} ${x.value} ${x.unit}, ${tm(x.at)}`, 'Delete', () => update((y) => ({ ...y, measurements: y.measurements.filter((z) => z.id !== x.id) })), true)}><Icon n="x" s={16} /></button></li>)}</ul></details>; })}</div>;
}
export function Trends() { const st = useStore(); const e = st.encs.find((x) => x.id === st.cur); if (!e) return <Need what="see trends" />; return <><Vitals e={e} extra={['uo', 'weight']} /><Card title="Serial values">{e.measurements.length ? <TrendTable e={e} /> : <p className="mut">Nothing recorded yet.</p>}</Card></>; }

export function EchoScreen() {
  const st = useStore(); const e = st.encs.find((x) => x.id === st.cur); if (!e) return <Need what="record an echocardiogram" />;
  const set = (id: string, p: object) => update((x) => ({ ...x, echos: x.echos.map((h) => (h.id === id ? { ...h, ...p } : h)) }));
  return <><button className="btn pri" onClick={() => update((x) => ({ ...x, echos: [...x.echos, newEcho()] }))}><Icon n="plus" s={18} /> Add echo</button><p className="mut">Add old echoes too, with their own dates: an earlier LVEF is needed for HFimpEF.</p>
    {echosByTime(e).map((h, i) => <Card key={h.id} title={i === 0 ? 'Latest echo' : 'Previous echo'}><When id={'ea' + h.id} label="Date and time" value={h.at} onChange={(v) => v && set(h.id, { at: v })} /><Seg label="Type" value={h.kind} opts={[['formal', 'Formal echo'], ['pocus', 'Bedside POCUS']]} onChange={(v) => set(h.id, { kind: v ?? h.kind })} />
      <div className="g2"><Num id={'ef' + h.id} label="LVEF" unit="%" value={h.lvef} parse={num(LVEF, 'LVEF', '%')} onValue={(n) => set(h.id, { lvef: n })} /><Text id={'em' + h.id} label="Method" ph="Simpson's, visual" value={h.lvefMethod ?? ''} onChange={(v) => set(h.id, { lvefMethod: v })} /></div>
      <Seg label="Wall motion" value={h.wallMotion} opts={[['normal', 'Normal'], ['regional', 'Regional'], ['global', 'Global']]} onChange={(v) => set(h.id, { wallMotion: v })} /><Seg label="RV function" value={h.rvFunction} opts={[['normal', 'Normal'], ['reduced', 'Reduced']]} onChange={(v) => set(h.id, { rvFunction: v })} />
      <Seg label="Pericardial effusion" value={h.effusion} opts={[['none', 'None'], ['small', 'Small'], ['moderate', 'Mod'], ['large', 'Large']]} onChange={(v) => set(h.id, { effusion: v })} />
      {h.effusion && h.effusion !== 'none' && <><Seg label="RA collapse" value={h.raCollapse} opts={[['present', 'Yes'], ['absent', 'No']]} onChange={(v) => set(h.id, { raCollapse: v })} /><Seg label="RV collapse" value={h.rvCollapse} opts={[['present', 'Yes'], ['absent', 'No']]} onChange={(v) => set(h.id, { rvCollapse: v })} /></>}
      <Text id={'ech' + h.id} label="Chambers and walls" value={h.chambers ?? ''} onChange={(v) => set(h.id, { chambers: v })} /><Text id={'ev' + h.id} label="Valves" rows={2} value={h.valves ?? ''} onChange={(v) => set(h.id, { valves: v })} /><Text id={'en' + h.id} label="Other" value={h.note ?? ''} onChange={(v) => set(h.id, { note: v })} />
      <button className="lnk bad" onClick={() => confirmThen('Delete this echo?', 'This cannot be undone.', 'Delete', () => update((x) => ({ ...x, echos: x.echos.filter((y) => y.id !== h.id) })), true)}>Delete echo</button></Card>)}</>;
}
