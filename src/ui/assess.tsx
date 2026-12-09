import { useState } from 'react';
import type { Encounter, Source } from '../engine/types.ts';
import { GROUPS, PATHWAYS, pathwayDef } from '../engine/findings.ts';
import { AGE, HEIGHT, LVEF, MEASURES, WEIGHT, fmt, latest, makeMeasurement, measDef, parseField, series, trend } from '../engine/measures.ts';
import { echosByTime, newEcho, newEncounter } from '../engine/encounter.ts';
import { rapidSummary, tm, vitalsText } from '../engine/reports.ts';
import { missingFor } from '../engine/reasoning.ts';
import { Alerts, Bullets, Card, Icon, Num, Row, Sec, Seg, Text, TriGroup, TriRow, When } from './bits.tsx';
import { confirmThen, draft, go, patch, start, toast, update, useStore } from './store.ts';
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
export function Complaints({ e }: { e: Encounter }) {
  return <Card title="Presenting problem"><div className="chips">{PATHWAYS.map((p) => { const on = e.complaints.includes(p.id); return <button key={p.id} type="button" className={'chip ' + (on ? 'on' : '')} aria-pressed={on} onClick={() => update((x) => ({ ...x, complaints: on ? x.complaints.filter((c) => c !== p.id) : [...x.complaints, p.id] }))}>{p.label}</button>; })}</div>
    <Text id="cc" label="Chief complaint" value={e.cc} onChange={(v) => update((x) => ({ ...x, cc: v }))} /></Card>;
}

const VITALS: [string, string][] = [['sbp', 'mmHg'], ['dbp', 'mmHg'], ['hr', '/min'], ['rr', '/min'], ['spo2', '%'], ['temp', '°C']];
export function Vitals({ e, extra = [] }: { e: Encounter; extra?: [string, string][] }) {
  const st = useStore(); const [err, setErr] = useState<string[]>([]); const [at, setAt] = useState<string | undefined>(undefined);
  const F = [...VITALS, ...extra]; const k = (c: string) => `v:${e.id}:${c}`; const dirty = F.some(([c]) => (st.drafts[k(c)] ?? '').trim());
  const save = () => {
    const when = at ?? new Date().toISOString(); const ok: Encounter['measurements'] = [], bad: string[] = [], dr = { ...st.drafts };
    for (const [c, u] of F) { const raw = (st.drafts[k(c)] ?? '').trim(); if (!raw) continue; const r = makeMeasurement(c, raw, u, when, 'measured'); if (r.m) { ok.push(r.m); delete dr[k(c)]; if (r.note) bad.push(r.note); } else bad.push(r.error!); }
    patch({ drafts: dr }); if (ok.length) { update((x) => ({ ...x, measurements: [...x.measurements, ...ok] })); toast(`${ok.length} value${ok.length > 1 ? 's' : ''} saved`); setAt(undefined); } setErr(bad);
  };
  const now = vitalsText(e);
  return <Card title="Vital signs"><div className="vit">{F.map(([c, u]) => <div key={c} className="fld num"><label htmlFor={'v-' + c}>{measDef(c).short}</label><div className="inp"><input id={'v-' + c} inputMode="decimal" autoComplete="off" value={st.drafts[k(c)] ?? ''} onChange={(ev: any) => draft(k(c), ev.target.value)} /><span>{u}</span></div></div>)}</div>
    <When id="v-at" label="Time taken (blank = now)" value={at} onChange={setAt} />
    {err.map((x) => <p key={x} className="hint warn" role="status">{x}</p>)}
    <button type="button" className={'btn ' + (dirty ? 'pri' : '')} disabled={!dirty} onClick={save}>{dirty ? 'Save vital signs' : 'Enter values to save'}</button>
    {now && <p className="now"><b>Latest:</b> {now}</p>}</Card>;
}

export function Rapid() {
  const st = useStore(); const e = st.encs.find((x) => x.id === st.cur); if (!e) return <Need what="use Rapid ER mode" />;
  const r = rapidSummary(e, st.set);
  return <><p className="lead">Do not delay stabilization to fill this in. Nothing here is required.</p>
    <Complaints e={e} /><Who e={e} />
    <Card title="Red flags">{GROUPS.redflags.map((i) => <TriRow key={i} id={i} e={e} />)}</Card>
    <Vitals e={e} />
    <Seg label="Your judgement of hemodynamics" value={e.stability} opts={[['stable', 'Stable'], ['unstable', 'Unstable']]} onChange={(v) => update((x) => ({ ...x, stability: v as Encounter['stability'] }))} />
    <TriGroup title="Perfusion" ids={['warmExt', 'coldExt', 'crt', 'mottling', 'oliguria']} e={e} /><TriGroup title="Congestion" ids={['jvp', 'crackBasal', 'crackDiffuse', 'orthopnea', 'edema']} e={e} />
    <TriGroup title="Key history" ids={['hxCAD', 'hxMI', 'hxHF', 'hxHTN', 'hxDM', 'hxValve', 'hxMechValve', 'hxArr', 'hxVTE']} e={e} />
    <Row icon="ecg" t="Record the ECG" s={e.ecgs.length ? `${e.ecgs.length} recorded` : 'Physician-read findings and lead map'} to="ecg" />
    <Card title="Rapid summary" cls="sum">
      <Alerts items={r.critical} />{!r.critical.length && <p className="mut">No critical finding has been recorded. This does not mean the patient is stable.</p>}
      {r.suggestions.slice(0, 4).map((s) => <SuggestionCard key={s.id} s={s} e={e} />)}
      <Bullets t="Still missing" xs={r.missing} />
      <div className="btns"><button className="btn pri" onClick={() => go('dx')}>Build diagnosis</button><button className="btn" onClick={() => go('reports')}>Endorse</button></div>
    </Card></>;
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
    <h2 className="h">Checklist</h2>
    <TriGroup title="Red flags" ids={GROUPS.redflags} e={e} /><TriGroup title="Symptoms" ids={GROUPS.symptoms} e={e} /><TriGroup title="Cardiovascular history" ids={GROUPS.history} e={e} />
    <h2 className="h">Examination</h2><Vitals e={e} /><Text id="o2" label="Oxygen support" ph="e.g. room air, 2 L/min nasal cannula" value={e.o2} onChange={(v) => update((x) => ({ ...x, o2: v }))} />
    <TriGroup title="General" ids={GROUPS.general} e={e} /><TriGroup title="Perfusion" ids={GROUPS.perfusion} e={e} /><TriGroup title="Congestion" ids={GROUPS.congestion} e={e} /><TriGroup title="Heart" ids={GROUPS.cardiac} e={e} /><TriGroup title="Vascular" ids={GROUPS.vascular} e={e} />
    <Text id="othf" label="Other findings" rows={2} value={e.otherFindings} onChange={(v) => update((x) => ({ ...x, otherFindings: v }))} />
    <h2 className="h">Next</h2><div className="rows"><Row icon="ecg" t="ECG" s={`${e.ecgs.length} recorded`} to="ecg" /><Row icon="lab" t="Laboratory results" s={`${e.measurements.filter((m) => measDef(m.code).group === 'lab').length} values`} to="labs" /><Row icon="echo" t="Echocardiogram" s={`${e.echos.length} recorded`} to="echo" /><Row icon="heart" t="Complete cardiac diagnosis" to="dx" /></div></>;
}

export function Labs() {
  const st = useStore(); const e = st.encs.find((x) => x.id === st.cur);
  const [code, setCode] = useState('trop'); const [raw, setRaw] = useState(''); const [unit, setUnit] = useState('ng/L'); const [at, setAt] = useState<string | undefined>(undefined); const [assay, setAssay] = useState(''); const [url, setUrl] = useState(''); const [src, setSrc] = useState<Source>('measured'); const [err, setErr] = useState('');
  if (!e) return <Need what="record results" />;
  const def = measDef(code);
  const pick = (c: string) => { setCode(c); setUnit(measDef(c).units[0]!); setRaw(''); setErr(''); const last = latest(e, c); if (last) setUnit(last.unit); if (c === 'trop' && last) { setAssay(last.assay ?? ''); setUrl(last.url99 === undefined ? '' : String(last.url99)); } };
  const add = () => {
    let extra = {}; if (code === 'trop') { const u = url.trim() === '' ? undefined : Number(url); if (u !== undefined && (!Number.isFinite(u) || u <= 0)) return setErr('99th percentile must be a number above 0.'); extra = { assay: assay.trim() || undefined, url99: u }; }
    const r = makeMeasurement(code, raw, unit, at ?? new Date().toISOString(), src, extra); if (!r.m) return setErr(r.error!);
    update((x) => ({ ...x, measurements: [...x.measurements, r.m!] })); setRaw(''); setErr(r.note ?? ''); toast(`${def.short} saved`);
  };
  const labs = MEASURES.filter((m) => m.group === 'lab' || m.group === 'other'); const have = MEASURES.filter((m) => series(e, m.code).length);
  return <><Card title="Add a result"><div className="chips">{labs.map((m) => <button key={m.code} type="button" className={'chip ' + (code === m.code ? 'on' : '')} aria-pressed={code === m.code} onClick={() => pick(m.code)}>{m.short}</button>)}</div>
    <div className="g2"><div className="fld num"><label htmlFor="lv">{def.label}</label><div className="inp"><input id="lv" inputMode="decimal" autoComplete="off" value={raw} onChange={(ev: any) => setRaw(ev.target.value)} /></div></div><div className="fld"><label htmlFor="lu">Unit</label><select id="lu" value={unit} onChange={(ev: any) => setUnit(ev.target.value)}>{def.units.map((u) => <option key={u} value={u}>{u || '(ratio)'}</option>)}</select></div></div>
    {code === 'trop' && <div className="g2"><Text id="assay" label="Assay" ph="e.g. hs-TnI Abbott" value={assay} onChange={setAssay} /><div className="fld num"><label htmlFor="url">99th percentile</label><div className="inp"><input id="url" inputMode="decimal" value={url} onChange={(ev: any) => setUrl(ev.target.value)} /><span>{unit}</span></div></div></div>}
    <When id="lat" label="Time collected (blank = now)" value={at} onChange={setAt} /><Seg label="Source" value={src} opts={[['measured', 'Measured'], ['estimated', 'Estimated'], ['reported', 'Outside report']]} onChange={(v) => setSrc((v as Source) ?? 'measured')} />
    {err && <p className="hint warn" role="status">{err}</p>}<button className="btn pri" disabled={!raw.trim()} onClick={add}>Save result</button></Card>
    {have.length > 0 && <Card title="Recorded values"><TrendTable e={e} /></Card>}</>;
}
export function TrendTable({ e }: { e: Encounter }) {
  const have = MEASURES.filter((m) => series(e, m.code).length);
  return <div className="trends">{have.map((m) => { const t = trend(e, m.code)!; const s = series(e, m.code); return <details key={m.code}><summary><b>{m.short}</b><span className="tv">{fmt(t.last.value, 2)} <small>{t.unit}</small></span><span className={'td ' + (t.dir ?? '')}>{t.warning ? 'not comparable' : t.abs === undefined ? '' : `${t.dir === 'up' ? '▲' : t.dir === 'down' ? '▼' : '='} ${fmt(Math.abs(t.abs), 2)}${t.pct !== undefined ? ` (${t.pct > 0 ? '+' : ''}${fmt(t.pct, 0)}%)` : ''} in ${t.hours} h`}</span></summary>
    {t.warning && <p className="hint warn">{t.warning}</p>}<ul>{s.map((x) => <li key={x.id}><span>{tm(x.at)}</span><b>{fmt(x.value, 3)} {x.unit}</b><small>{x.source}{x.validity === 'uncommon' ? ', uncommon value' : ''}{x.assay ? `, ${x.assay}` : ''}{x.url99 !== undefined ? `, 99th ${x.url99}` : ''}</small><button className="mini" aria-label="Delete value" onClick={() => confirmThen('Delete this value?', `${m.short} ${x.value} ${x.unit}, ${tm(x.at)}`, 'Delete', () => update((y) => ({ ...y, measurements: y.measurements.filter((z) => z.id !== x.id) })), true)}><Icon n="x" s={16} /></button></li>)}</ul></details>; })}</div>;
}
export function Trends() { const st = useStore(); const e = st.encs.find((x) => x.id === st.cur); if (!e) return <Need what="see trends" />; return <><Vitals e={e} extra={[['uo', 'mL/h'], ['weight', 'kg']]} /><Card title="Serial values">{e.measurements.length ? <TrendTable e={e} /> : <p className="mut">Nothing recorded yet.</p>}</Card><Row icon="lab" t="Add a laboratory result" to="labs" /></>; }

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
