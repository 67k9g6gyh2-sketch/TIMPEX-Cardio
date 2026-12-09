import { useState } from 'react';
import type { Certainty, Component, DxItem, Encounter } from '../engine/types.ts';
import { CERTAINTY, DX, HF_CODES, MI_CODES, MI_CLASS, MI_LEGACY, buildDiagnosis, dxDef } from '../engine/diagnosis.ts';
import { dismissKey, injuryOf, suggest, type Suggestion } from '../engine/reasoning.ts';
import { efPhenotype, profile, scaiAid, shock } from '../engine/assess.ts';
import { contradictions } from '../engine/safety.ts';
import { series } from '../engine/measures.ts';
import { ref } from '../engine/references.ts';
import { Alerts, Bullets, Card, Icon, Sec, Seg, Text, copyText } from './bits.tsx';
import { go, toast, update, useStore } from './store.ts';
import { Need } from './assess.tsx';
import { ScorePanel } from './plan.tsx';

const addDx = (code: string, certainty: Certainty) => update((x) => ({ ...x, dx: { ...x.dx, edited: undefined, items: [...x.dx.items.filter((i) => i.code !== code), { code, certainty }] } }));
const URG = { emergency: 'Emergency', urgent: 'Urgent', routine: 'Consider' };

export function SuggestionCard({ s, e }: { s: Suggestion; e: Encounter }) {
  const has = s.dx ? e.dx.items.find((i) => i.code === s.dx) : undefined;
  return <details className={'sug ' + s.urgency}><summary><em>{URG[s.urgency]}</em><b>{s.title}</b></summary><div className="body">
    <Bullets t="Supports" xs={s.support} cls="pro" /><Bullets t="Against, or other explanation" xs={s.conflict} cls="con" /><Bullets t="Missing" xs={s.missing} cls="mis" />
    <p className="crit-t">{s.criteria}</p><Bullets t="Next tests" xs={s.tests} />{s.refs.length > 0 && <p className="src">Source: {s.refs.map((r) => ref(r).title).join('; ')}</p>}
    <div className="btns">{s.path && <button className="btn crit" onClick={() => go('em-' + s.path)}>Open pathway</button>}
      {s.canAdd && s.dx && (has ? <span className="added"><Icon n="check" s={16} /> In the diagnosis as {has.certainty}</span> : <><button className="btn" onClick={() => { addDx(s.dx!, 'suspected'); toast('Added as suspected'); }}>Add as suspected</button><button className="btn" onClick={() => { addDx(s.dx!, 'differential'); toast('Added as differential'); }}>Differential</button></>)}
      <button className="btn ghost" onClick={() => { update((x) => ({ ...x, dismissed: [...x.dismissed, dismissKey(s)] })); toast('Dismissed'); }}>Dismiss</button></div></div></details>;
}

const COMP: { c: Component; t: string }[] = [{ c: 'etiologic', t: 'Etiologic' }, { c: 'anatomic', t: 'Anatomic' }, { c: 'physiologic', t: 'Physiologic' }, { c: 'rhythm', t: 'Rhythm' }, { c: 'precipitant', t: 'Precipitating factors' }, { c: 'complication', t: 'Complications' }];
const SRC: [string, string][] = [['echo', 'Echo'], ['pocus', 'POCUS'], ['ecg', 'ECG'], ['imaging', 'Imaging'], ['prior', 'Old report'], ['clinical', 'Clinical']];

function Item({ x, e }: { x: DxItem; e: Encounter }) {
  const dd = dxDef(x.code); const set = (p: Partial<DxItem>) => update((y) => ({ ...y, dx: { ...y.dx, edited: undefined, items: y.dx.items.map((i) => (i.code === x.code ? { ...i, ...p } : i)) } })); const anat = dd.comp === 'anatomic'; void e;
  return <div className={'dxi ' + x.certainty}><div className="dxh"><b>{dd.label}</b><select aria-label={`Certainty of ${dd.label}`} value={x.certainty} onChange={(ev: any) => set({ certainty: ev.target.value })}>{CERTAINTY.map((c) => <option key={c.v} value={c.v}>{c.label}</option>)}</select><button className="mini" aria-label={`Remove ${dd.label}`} onClick={() => update((y) => ({ ...y, dx: { ...y.dx, edited: undefined, items: y.dx.items.filter((i) => i.code !== x.code) } }))}><Icon n="x" s={16} /></button></div>
    {dd.note && <p className="hint">{dd.note}</p>}
    {!dd.phrase && <Text id={'t' + x.code} label="Specify" value={x.text ?? ''} onChange={(v) => set({ text: v })} />}
    {MI_CODES.includes(x.code) && <><Seg label="MI class (5th Universal Definition)" value={x.miClass} opts={[['primary', 'Primary'], ['secondary', 'Secondary'], ['procedure', 'Procedure'], ['undetermined', 'Undetermined']]} onChange={(v) => set({ miClass: v as DxItem['miClass'] })} />{x.miClass && <p className="hint">{MI_CLASS[x.miClass]}. {MI_LEGACY[x.miClass]}.</p>}<Text id={'l' + x.code} label="Wall or territory" ph="e.g. anterior wall" value={x.location ?? ''} onChange={(v) => set({ location: v || undefined })} /></>}
    {anat && <><div className="g2"><Text id={'s' + x.code} label="Severity or type" ph="mild, severe, concentric" value={x.severity ?? ''} onChange={(v) => set({ severity: v || undefined })} /><Text id={'m' + x.code} label="Measurement" ph="e.g. MVA 0.9 cm²" value={x.measure ?? ''} onChange={(v) => set({ measure: v || undefined })} /></div><Seg label="Confirmed by" value={x.source} opts={SRC} onChange={(v) => set({ source: v as DxItem['source'] })} />{!x.source && x.certainty === 'confirmed' && <p className="hint warn">Structural disease marked confirmed without a source.</p>}</>}
  </div>;
}
export function Matrix({ e }: { e: Encounter }) {
  const p = profile(e); const set = (v: string) => update((x) => ({ ...x, dx: { ...x.dx, edited: undefined, profile: x.dx.profile === v ? undefined : v } }));
  const C = (v: string, d: string) => <button key={v} type="button" className={`cell ${v.replace(/ and /, '-')} ${e.dx.profile === v ? 'on' : ''}`} aria-pressed={e.dx.profile === v} onClick={() => set(v)}><b>{v[0]!.toUpperCase() + v.slice(1)}</b><small>{d}</small>{p.result === v && <em>Findings suggest</em>}</button>;
  return <div className="fld"><label>Hemodynamic profile</label><div className="mtx">{C('warm and dry', 'Perfused, not congested')}{C('warm and wet', 'Perfused, congested')}{C('cold and dry', 'Low perfusion, not congested')}{C('cold and wet', 'Low perfusion, congested')}</div>
    {p.why.map((x) => <p key={x} className="hint">{x}</p>)}{p.conflicts.map((x) => <p key={x} className="hint warn">Conflict: {x}</p>)}{p.result === 'undetermined' && p.missing.length > 0 && <p className="hint">Undetermined. Needs: {p.missing.join('; ')}</p>}</div>;
}
export function Scai({ e }: { e: Encounter }) {
  const aid = scaiAid(e);
  return <><Seg label="SCAI stage (you decide)" value={e.dx.scai} opts={['A', 'B', 'C', 'D', 'E'].map((x) => [x, x])} onChange={(v) => update((x) => ({ ...x, dx: { ...x.dx, edited: undefined, scai: v } }))} /><p className="hint"><b>{aid.stage ? `Findings fit stage ${aid.stage}. ` : 'No stage suggested. '}</b>{aid.why}</p><p className="hint">A at risk, B beginning, C classic, D deteriorating, E extremis. SCAI 2026: hypoperfusion separates C from B, even with normal BP. Drug or device intensity does not set the stage. Restage and note the trend.</p></>;
}

export function DxScreen() {
  const st = useStore(); const e = st.encs.find((x) => x.id === st.cur); const [parts, setParts] = useState(false); const [edit, setEdit] = useState(false); const [q, setQ] = useState('');
  if (!e) return <Need what="build a diagnosis" />;
  const out = buildDiagnosis(e, st.set); const sg = suggest(e, st.set); const con = contradictions(e, st.set); const inj = injuryOf(e); const ph = efPhenotype(e, st.set.hf); const sh = shock(e);
  const set = (p: Partial<Encounter['dx']>) => update((x) => ({ ...x, dx: { ...x.dx, edited: undefined, ...p } }));
  const text = e.dx.edited?.trim() ? e.dx.edited : edit && e.dx.edited !== undefined ? e.dx.edited : (parts ? out.parts.map((p) => `${p.title}: ${p.lines.join('; ')}`).join('\n') : out.sentence);
  const hf = e.dx.items.some((i) => HF_CODES.includes(i.code)); const items = (c: Component) => e.dx.items.filter((i) => dxDef(i.code).comp === c);
  return <>
    <section className="dxout"><div className="dxbar"><h2>Complete cardiac diagnosis</h2><div className="seg sm"><button className={!parts ? 'on' : ''} aria-pressed={!parts} onClick={() => setParts(false)}>Sentence</button><button className={parts ? 'on' : ''} aria-pressed={parts} onClick={() => setParts(true)}>By part</button></div></div>
      {edit ? <textarea id="dxedit" aria-label="Edit diagnosis" rows={6} value={text} onChange={(ev: any) => update((x) => ({ ...x, dx: { ...x.dx, edited: ev.target.value } }))} /> : text ? <p className="dxtext">{text}</p> : <p className="dxtext empty">Choose components below. Only what you select is written here.</p>}
      {e.dx.edited?.trim() && <p className="hint">Edited by you. Changing a component rewrites it.</p>}
      {out.differentials.length > 0 && <p className="dxsub">To consider: {out.differentials.join(', ')}</p>}{out.excluded.length > 0 && <p className="dxsub">Excluded: {out.excluded.join(', ')}</p>}
      {(text || edit) && <div className="btns"><button className="btn inv" onClick={async () => toast((await copyText(text)) ? 'Copied' : 'Copy failed. Select the text instead.')}>Copy</button><button className="btn inv ghost" onClick={() => { if (edit && !e.dx.edited?.trim()) update((x) => ({ ...x, dx: { ...x.dx, edited: undefined } })); setEdit(!edit); }}>{edit ? 'Done' : 'Edit'}</button><button className="btn inv ghost" onClick={() => go('plan')}>Plan</button></div>}</section>
    <Alerts items={con} max={4} />
    {sg.length > 0 && <><h2 className="h">Suggested by the findings</h2>{sg.map((s) => <SuggestionCard key={s.id} s={s} e={e} />)}{e.dismissed.length > 0 && <button className="lnk" onClick={() => update((x) => ({ ...x, dismissed: [] }))}>Show {e.dismissed.length} dismissed</button>}</>}
    <h2 className="h">Components</h2>
    <input id="dxq" type="search" aria-label="Find a diagnosis" placeholder="Find a diagnosis, e.g. mitral, failure" value={q} onChange={(ev: any) => setQ(ev.target.value)} />{q.trim().length > 1 && <div className="chips">{DX.filter((x) => x.label.toLowerCase().includes(q.trim().toLowerCase())).map((x) => { const on = e.dx.items.some((i) => i.code === x.code); return <button key={x.code} type="button" className={'chip ' + (on ? 'on' : '')} aria-pressed={on} onClick={() => { if (!on) { addDx(x.code, 'suspected'); toast('Added as suspected'); } else set({ items: e.dx.items.filter((i) => i.code !== x.code) }); }}>{x.label}<small>{COMP.find((c) => c.c === x.comp)!.t}</small></button>; })}</div>}
    {COMP.map(({ c, t }) => { const its = items(c); return <Sec key={c} title={t} sub={its.length ? its.map((i) => dxDef(i.code).label).join(', ') : undefined}><div className="chips">{DX.filter((x) => x.comp === c).map((x) => { const on = its.some((i) => i.code === x.code); return <button key={x.code} type="button" className={'chip ' + (on ? 'on' : '')} aria-pressed={on} onClick={() => on ? set({ items: e.dx.items.filter((i) => i.code !== x.code) }) : addDx(x.code, 'suspected')}>{x.label}</button>; })}</div>{its.map((i) => <Item key={i.code} x={i} e={e} />)}</Sec>; })}
    <Sec title="Functional and EF phenotype" sub={[e.dx.nyhaBaseline && 'NYHA ' + e.dx.nyhaBaseline, e.dx.stage && 'Stage ' + e.dx.stage, e.dx.phenotype].filter(Boolean).join(', ')}>
      <Seg label="NYHA, baseline (before this illness)" value={e.dx.nyhaBaseline} opts={['I', 'II', 'III', 'IV'].map((x) => [x, x])} onChange={(v) => set({ nyhaBaseline: v })} /><Seg label="NYHA, now" value={e.dx.nyhaCurrent} opts={['I', 'II', 'III', 'IV'].map((x) => [x, x])} onChange={(v) => set({ nyhaCurrent: v })} />
      <Seg label="ACC/AHA stage" value={e.dx.stage} opts={['A', 'B', 'C', 'D'].map((x) => [x, x])} onChange={(v) => set({ stage: v })} />
      <Seg label="EF phenotype" value={e.dx.phenotype} opts={[['HFrEF', 'HFrEF'], ...(st.set.hf === 'aha2022' ? [['HFmrEF', 'HFmrEF'] as [string, string]] : []), ['HFpEF', 'HFpEF'], ['HFimpEF', 'HFimpEF'], ['undetermined', 'Undetermined']]} onChange={(v) => set({ phenotype: v })} />
      <p className="hint"><b>Recorded data suggest: {ph.result}.</b> {ph.why}</p>{ph.caution.map((x) => <p key={x} className="hint warn">{x}</p>)}<p className="hint">Framework: {st.set.hf === 'aha2022' ? 'AHA/ACC/HFSA 2022' : 'ESC 2026'} (change in Settings).</p>{e.dx.phenotype && !hf && <p className="hint warn">A phenotype is selected but no heart failure diagnosis is in Physiologic.</p>}</Sec>
    <Sec title="Hemodynamic" sub={[e.dx.profile, e.dx.killip && 'Killip ' + e.dx.killip, e.dx.scai && 'SCAI ' + e.dx.scai].filter(Boolean).join(', ')}><Matrix e={e} /><Seg label="Killip class (acute MI only)" value={e.dx.killip} opts={['I', 'II', 'III', 'IV'].map((x) => [x, x])} onChange={(v) => set({ killip: v })} /><p className="hint"><b>Shock assessment: {sh.state}.</b>{sh.support.length ? ' ' + sh.support.join(', ') + '.' : ''}{sh.missing.length ? ' Missing: ' + sh.missing.join(', ') + '.' : ''}</p><Scai e={e} /></Sec>
    <Sec title="Troponin and MI criteria" sub={inj.status}><p className="hint">{inj.text}</p>{inj.ischemia.length > 0 && <p className="hint">Ischemia documented: {inj.ischemia.join('; ')}</p>}{series(e, 'trop').length > 1 && <Seg label="Significant rise or fall for this assay?" value={e.dx.troponinDynamic} opts={[['present', 'Yes'], ['absent', 'No, stable'], ['unknown', 'Unsure']]} onChange={(v) => update((x) => ({ ...x, dx: { ...x.dx, troponinDynamic: v as never } }))} />}<button className="btn" onClick={() => go('labs')}>Add troponin</button></Sec>
    <h2 className="h">Scores</h2><ScorePanel e={e} compact />
    <Card title="Other diagnoses"><Text id="odx" label="One per line" rows={3} ph={'e.g. CKD stage 3b\nType 2 diabetes mellitus'} value={e.dx.other} onChange={(v) => update((x) => ({ ...x, dx: { ...x.dx, other: v } }))} /></Card></>;
}
