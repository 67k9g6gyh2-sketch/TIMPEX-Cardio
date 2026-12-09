import { useState } from 'react';
import { LEADS, type Ecg, type Lead, type LeadObs, type LeadTag } from '../engine/types.ts';
import { ecgsByTime, newEcg } from '../engine/encounter.ts';
import { ecgQtc, lvhVoltage, stAnalysis, tachyNote } from '../engine/ecg.ts';
import { DX } from '../engine/diagnosis.ts';
import { parseField } from '../engine/measures.ts';
import { ecgText, tm } from '../engine/reports.ts';
import { Bullets, Card, Icon, Num, Sec, Seg, Text, When } from './bits.tsx';
import { confirmThen, go, update, useStore } from './store.ts';
import { Need } from './assess.tsx';

const TAGS: [LeadTag, string][] = [['STE', 'ST ↑'], ['STD', 'ST ↓'], ['TWI', 'T inverted'], ['HYP', 'Hyperacute T'], ['Q', 'Q wave'], ['OTH', 'Other'], ['NONE', 'No abnormality']];
/** Schematic complex drawn from the tags. It is an illustration of the entry, not a tracing. */
function wave(lead: Lead, o?: LeadObs): string {
  const t = o?.tags ?? []; const st = t.includes('STE') ? -Math.min(13, 3 + (o?.st ?? 1.5) * 2.6) : t.includes('STD') ? Math.min(9, 2.5 + Math.abs(o?.st ?? 1) * 2.4) : 0;
  const neg = lead === 'aVR' || lead === 'V1' || lead === 'V3R' || lead === 'V4R'; const r = neg ? -4 : lead === 'V2' ? -7 : -15, s = neg ? 13 : lead === 'V2' ? 11 : 4; const q = t.includes('Q') ? 9 : 1.5;
  const T = t.includes('TWI') ? 7 : t.includes('HYP') ? -15 : neg && !t.includes('STE') ? 3 : -6; const y = 25;
  return `M2 ${y}h7q3 -4 6 0h4l2 ${q}l3 ${r - q}l3 ${s - r}l2 ${st - s}q4 ${t.includes('STE') ? -1 : 0.5} 7 ${0}q4 ${T} 9 ${T}q4 0 7 ${-T - st}h9`.replace(/--/g, '-');
}
const ORDER: Lead[][] = [['I', 'aVR', 'V1', 'V4'], ['II', 'aVL', 'V2', 'V5'], ['III', 'aVF', 'V3', 'V6']];
const EXTRA: Lead[] = ['V3R', 'V4R', 'V7', 'V8', 'V9'];

export function LeadMap({ g, onChange }: { g: Ecg; onChange: (l: Lead, o: LeadObs | undefined) => void }) {
  const [sel, setSel] = useState<Lead | null>(null); const o = sel ? g.leads[sel] : undefined;
  const toggle = (t: LeadTag) => { if (!sel) return; const cur = o?.tags ?? []; let n: LeadTag[]; if (t === 'NONE') n = cur.includes('NONE') ? [] : ['NONE']; else { n = cur.includes(t) ? cur.filter((x) => x !== t) : [...cur.filter((x) => x !== 'NONE' && !(t === 'STE' && x === 'STD') && !(t === 'STD' && x === 'STE')), t]; } const keep = n.includes('STE') || n.includes('STD'); const st = keep && o?.st !== undefined ? (n.includes('STE') ? Math.abs(o.st) : -Math.abs(o.st)) : undefined; onChange(sel, n.length ? { tags: n, ...(st !== undefined ? { st } : {}) } : undefined); };
  const bump = (d: number) => { if (!sel || !o) return; const sign = o.tags.includes('STD') ? -1 : 1; const v = Math.max(0.5, Math.min(15, Math.abs(o.st ?? 0) + d)); onChange(sel, { ...o, st: sign * v }); };
  const Cell = (l: Lead) => { const x = g.leads[l]; const ab = x && !x.tags.includes('NONE'); return <button key={l} type="button" className={`lead ${sel === l ? 'sel' : ''} ${ab ? 'ab' : x ? 'ok' : ''}`} aria-pressed={sel === l} aria-label={`Lead ${l}: ${x ? x.tags.map((t) => TAGS.find((y) => y[0] === t)![1]).join(', ') + (x.st !== undefined ? ` ${x.st} mm` : '') : 'not assessed'}`} onClick={() => setSel(sel === l ? null : l)}><span>{l}</span>{x ? <svg viewBox="0 0 64 50" aria-hidden="true"><path d={wave(l, x)} /></svg> : <small>not read</small>}{x?.st !== undefined && <em>{x.st > 0 ? '+' : ''}{x.st}</em>}</button>; };
  return <div><div className="paper">{ORDER.flat().map(Cell)}</div><div className="paper five">{EXTRA.map(Cell)}</div><p className="cap">Schematic of what you entered, not a tracing. Tap a lead.</p>
    {sel && <div className="leadpop"><b>Lead {sel}</b><div className="chips">{TAGS.map(([t, n]) => <button key={t} type="button" className={'chip ' + (o?.tags.includes(t) ? 'on' : '')} aria-pressed={!!o?.tags.includes(t)} onClick={() => toggle(t)}>{n}</button>)}</div>
      {o && (o.tags.includes('STE') || o.tags.includes('STD')) && <div className="step"><span>ST {o.tags.includes('STE') ? 'elevation' : 'depression'} at J point</span><button type="button" aria-label="Less" onClick={() => bump(-0.5)}>−</button><output>{o.st === undefined ? '? mm' : Math.abs(o.st) + ' mm'}</output><button type="button" aria-label="More" onClick={() => bump(0.5)}>+</button></div>}</div>}
    <button type="button" className="lnk" onClick={() => { const un = LEADS.slice(0, 12).filter((l) => !g.leads[l]); if (un.length) confirmThen(`Mark ${un.length} leads as having no abnormality?`, 'Only if you have read them: ' + un.join(', ') + '.', 'I read these', () => un.forEach((l) => onChange(l, { tags: ['NONE'] }))); }}>Mark unread standard leads as no abnormality</button></div>;
}
const R = (min: number, max: number, l: string, u: string) => (raw: string) => parseField(raw, { min, max }, l, u);
const RHY = DX.filter((d) => d.comp === 'rhythm');

export function EcgScreen() {
  const st = useStore(); const e = st.encs.find((x) => x.id === st.cur); const [open, setOpen] = useState<string | null>(null);
  if (!e) return <Need what="record an ECG" />;
  const gs = ecgsByTime(e); const g = gs.find((x) => x.id === (open ?? gs[0]?.id));
  const set = (p: Partial<Ecg>) => g && update((x) => ({ ...x, ecgs: x.ecgs.map((y) => (y.id === g.id ? { ...y, ...p } : y)) }));
  const add = () => { const n = newEcg(); update((x) => ({ ...x, ecgs: [...x.ecgs, n] })); setOpen(n.id); };
  if (!g) return <Card><p>You read the ECG; the app organizes your reading. It does not read images.</p><button className="btn pri" onClick={add}>Record an ECG</button></Card>;
  const a = stAnalysis(g, e.sex, e.age), t = tachyNote(g), q = ecgQtc(g), v = lvhVoltage(g, e.sex);
  return <><div className="tabs">{gs.map((x) => <button key={x.id} className={x.id === g.id ? 'on' : ''} onClick={() => setOpen(x.id)}>{tm(x.at)}</button>)}<button onClick={add}><Icon n="plus" s={16} /> New</button></div>
    <Card title="Lead map"><LeadMap g={g} onChange={(l, o) => update((x) => ({ ...x, ecgs: x.ecgs.map((y) => { if (y.id !== g.id) return y; const leads = { ...y.leads }; if (o) leads[l] = o; else delete leads[l]; return { ...y, leads }; }) }))} /></Card>
    <Card title="What this entry means" cls="sum">
      {a.steMet ? <div className={'alert ' + (a.caveat ? 'warning' : 'critical')}><Icon n="alert" s={18} /><div><b>{a.caveat ? 'ST elevation present, threshold not valid here' : 'ST elevation meets the threshold'}</b><small>{a.steLeads.join(', ')}. Possible territory: {a.territories.join(', ')}.{a.reciprocal.length ? ` Reciprocal depression: ${a.reciprocal.join(', ')}.` : ''} Not a diagnosis of occlusion by itself.</small></div><button onClick={() => go('em-stemi')}>Pathway</button></div> : <p className="mut">{a.assessed ? 'ST elevation threshold not met in the leads entered. This does not exclude occlusion.' : 'No lead has been entered.'}</p>}
      {a.caveat && <p className="hint warn">{a.caveat} <button className="lnk in" onClick={() => go('calc-sgarbossa')}>Open Sgarbossa</button></p>}
      {t && <p className={'hint ' + (t.level === 'critical' ? 'bad' : '')}>{t.text}</p>}{q && <p className="hint">{q.text}</p>}{v.map((x) => <p key={x} className="hint">{x}</p>)}
      <Bullets t="Do next" xs={a.prompts} /><Bullets t="Incomplete" xs={a.notes} /></Card>
    <Card title="Rhythm and intervals"><When id="gat" label="ECG time" value={g.at} onChange={(x) => x && set({ at: x })} />
      <div className="g3"><Num id={'gr' + g.id} label="Rate" unit="/min" value={g.rate} parse={R(10, 350, 'Rate', '/min')} onValue={(n) => set({ rate: n })} /><Num id={'gp' + g.id} label="PR" unit="ms" value={g.pr} parse={R(40, 800, 'PR', 'ms')} onValue={(n) => set({ pr: n })} /><Num id={'gq' + g.id} label="QRS" unit="ms" value={g.qrs} parse={R(40, 300, 'QRS', 'ms')} onValue={(n) => set({ qrs: n })} /><Num id={'gt' + g.id} label="QT" unit="ms" value={g.qt} parse={R(150, 900, 'QT', 'ms')} onValue={(n) => set({ qt: n })} /></div>
      <Seg label="Regularity" value={g.regular} opts={[['regular', 'Regular'], ['irregular', 'Irregular']]} onChange={(x) => set({ regular: x as Ecg['regular'] })} />
      <div className="fld"><label htmlFor="grh">Rhythm (your reading)</label><select id="grh" value={g.rhythm ?? ''} onChange={(ev: any) => set({ rhythm: ev.target.value || undefined })}><option value="">Not read</option>{RHY.map((x) => <option key={x.code} value={x.code}>{x.label}</option>)}</select></div>
      <Seg label="Conduction" value={g.conduction} opts={[['none', 'None'], ['RBBB', 'RBBB'], ['LBBB', 'LBBB'], ['IVCD', 'IVCD'], ['paced', 'Paced']]} onChange={(x) => set({ conduction: x as Ecg['conduction'] })} /><Seg label="Axis" value={g.axis} opts={[['normal', 'Normal'], ['left', 'Left'], ['right', 'Right'], ['extreme', 'Extreme']]} onChange={(x) => set({ axis: x })} /><Seg label="LVH (your reading)" value={g.lvh} opts={[['present', 'Yes'], ['absent', 'No']]} onChange={(x) => set({ lvh: x as Ecg['lvh'] })} />
      <Text id="gn" label="Other ECG notes" rows={2} value={g.note ?? ''} onChange={(x) => set({ note: x })} /></Card>
    <Sec title="LVH voltage and technical details"><div className="g2"><Num id={'a1' + g.id} label="S in V1" unit="mm" value={g.sv1} parse={R(0, 80, 'S V1', 'mm')} onValue={(n) => set({ sv1: n })} /><Num id={'a2' + g.id} label="R in V5 or V6" unit="mm" value={g.rv56} parse={R(0, 80, 'R V5/6', 'mm')} onValue={(n) => set({ rv56: n })} /><Num id={'a3' + g.id} label="R in aVL" unit="mm" value={g.ravl} parse={R(0, 80, 'R aVL', 'mm')} onValue={(n) => set({ ravl: n })} /><Num id={'a4' + g.id} label="S in V3" unit="mm" value={g.sv3} parse={R(0, 80, 'S V3', 'mm')} onValue={(n) => set({ sv3: n })} /></div><Seg label="Paper speed" value={String(g.speed)} opts={[['25', '25 mm/s'], ['50', '50 mm/s']]} onChange={(x) => set({ speed: x === '50' ? 50 : 25 })} /><Seg label="Calibration" value={g.calib} opts={[['5', '5 mm/mV'], ['10', '10 mm/mV'], ['20', '20 mm/mV']]} onChange={(x) => set({ calib: (x ?? '') as Ecg['calib'] })} /><Seg label="Quality" value={g.quality} opts={[['good', 'Good'], ['limited', 'Limited']]} onChange={(x) => set({ quality: (x ?? '') as Ecg['quality'] })} /></Sec>
    {gs.length > 1 && <Card title="Serial comparison"><ul className="plain">{gs.map((x) => <li key={x.id}>{ecgText(e, x) || `${tm(x.at)}: nothing entered`}</li>)}</ul></Card>}
    <div className="btns"><button className="btn" onClick={() => go('calc-qtc')}>QTc calculator</button><button className="btn" onClick={() => go('dx')}>Build diagnosis</button><button className="lnk bad" onClick={() => confirmThen('Delete this ECG?', tm(g.at), 'Delete', () => { update((x) => ({ ...x, ecgs: x.ecgs.filter((y) => y.id !== g.id) })); setOpen(null); }, true)}>Delete ECG</button></div></>;
}
