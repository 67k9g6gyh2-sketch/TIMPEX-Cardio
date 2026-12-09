import { useState } from 'react';
import type { CalcDef, CalcInput } from '../engine/calculators.ts';
import { autoScores, type AutoScore } from '../engine/scores.ts';
import { PHASES, planLines, proposePlan, type PlanItem, type Problem } from '../engine/plan.ts';
import { ref } from '../engine/references.ts';
import type { Encounter } from '../engine/types.ts';
import { Bullets, Card, Icon, Seg, Text, copyText } from './bits.tsx';
import { confirmThen, go, setSettings, toast, update, useStore } from './store.ts';
import { Need } from './assess.tsx';

const setCalc = (id: string, k: string, v: string) => update((y) => ({ ...y, calc: { ...y.calc, [id]: { ...(y.calc[id] ?? {}), [k]: v } } }));
function Ask({ c, i, e }: { c: CalcDef; i: CalcInput; e: Encounter }) {
  const v = e.calc[c.id]?.[i.id] ?? ''; const id = `a-${c.id}-${i.id}`;
  if (i.kind === 'num') return <div className="fld num"><label htmlFor={id}>{i.label}</label><div className="inp"><input id={id} inputMode="decimal" value={v} onChange={(ev: any) => setCalc(c.id, i.id, ev.target.value)} /><span>{i.unit}</span></div></div>;
  return <div className="fld"><label>{i.label}</label><div className={'seg ' + (i.opts!.some((o) => o.label.length > 14) ? 'stack' : '')} role="group" aria-label={i.label}>{i.opts!.map((o) => <button key={o.v} type="button" aria-pressed={v === o.v} className={v === o.v ? 'on' : ''} onClick={() => setCalc(c.id, i.id, v === o.v ? '' : o.v)}>{o.label}</button>)}</div>{i.help && <p className="hint">{i.help}</p>}</div>;
}
const Ready = ({ x }: { x: AutoScore }) => x.result.status !== 'complete' ? null : <button className="sc" onClick={() => go('calc-' + x.def.id)}><span><b>{x.def.name}</b><small>{x.result.interp}</small></span><strong>{x.result.display}</strong></button>;
/** Only scores whose data were entered. "Almost ready" lists the ones missing an answer, with the question right there. */
export function ScorePanel({ e, compact }: { e: Encounter; compact?: boolean }) {
  const st = useStore(); const a = autoScores(e, st.set); const near = a.near.filter((x) => x.missing.length <= 4); const none = !a.ready.length && !a.numbers.length && !near.length;
  if (none) return <p className="mut">{compact ? 'None yet. Scores appear as you enter data.' : 'Scores appear here by themselves as soon as you enter the data they need.'}</p>;
  return <div className="scores">
    {a.ready.map((x) => <Ready key={x.def.id} x={x} />)}
    {a.notApplicable.map((x) => <p key={x.name} className="hint warn"><b>{x.name}:</b> {x.why}</p>)}
    {near.map((x) => <details key={x.def.id} className="sec"><summary><b>{x.def.name}</b><span className="cnt">{x.missing.length} answer{x.missing.length > 1 ? 's' : ''} needed</span></summary><div className="body">{x.missing.map((i) => <Ask key={i.id} c={x.def} i={i} e={e} />)}</div></details>)}
    {a.numbers.length > 0 && <div className="nums">{a.numbers.map((x) => x.result.status === 'complete' && <button key={x.def.id} onClick={() => go('calc-' + x.def.id)}><small>{x.def.name.replace(/ \(.*/, '').replace(' and modified shock index', '')}</small><b>{x.result.display}</b></button>)}</div>}
  </div>;
}

const FLAG = { stop: 'Stop', care: 'Caution', need: 'Check first' };
function Line({ i, e, doses }: { i: PlanItem; e: Encounter; doses: boolean }) {
  const on = e.planSel.includes(i.id); const stops = i.flags.filter((f) => f.lvl === 'stop');
  const flip = () => update((x) => ({ ...x, planSel: on ? x.planSel.filter((y) => y !== i.id) : [...x.planSel, i.id] }));
  return <div className={'pl ' + (stops.length ? 'stopped' : '')}><button type="button" role="checkbox" aria-checked={on} className="plb" onClick={() => !on && stops.length ? confirmThen('Contraindication documented', `${stops.map((f) => f.msg).join('; ')}. Include "${i.text}" anyway? The report will show the contraindication.`, 'Include anyway', flip, true) : flip()}><span className={'box ' + (on ? 'on' : '')}>{on && <Icon n="check" s={18} />}</span><span><em className={i.kind}>{i.kind}</em>{i.text}</span></button>
    {doses && i.dose && <p className="dose">{i.dose}</p>}{i.flags.map((f) => <p key={f.lvl + f.msg} className={'pf ' + f.lvl}><b>{FLAG[f.lvl]}:</b> {f.msg}</p>)}</div>;
}
function ProblemCard({ p, e, doses }: { p: Problem; e: Encounter; doses: boolean }) {
  const easy = p.items.filter((i) => (i.kind === 'Test' || i.kind === 'Watch') && i.phase !== 'later' && !e.planSel.includes(i.id)); const n = p.items.filter((i) => e.planSel.includes(i.id)).length;
  return <section className={'prob ' + p.status}><div className="ph"><h2>{p.title}</h2><small>{p.status === 'working' ? p.basis : `${p.basis}. Not yet a working diagnosis, so treatment is not listed.`}</small>{p.goal && <p className="goal"><b>Goal:</b> {p.goal}</p>}</div>
    {p.status === 'consider' && <button className="btn" onClick={() => go('dx')}>Review the diagnosis</button>}
    {PHASES.map((ph) => { const xs = p.items.filter((i) => i.phase === ph.id); if (!xs.length) return null; return <details key={ph.id} className="pph" open={ph.id === 'now'}><summary><b>{ph.label}</b><span>{xs.filter((i) => e.planSel.includes(i.id)).length} of {xs.length}</span></summary>{xs.map((i) => <Line key={i.id} i={i} e={e} doses={doses} />)}</details>; })}
    {easy.length > 1 && <button className="lnk" onClick={() => { update((x) => ({ ...x, planSel: [...x.planSel, ...easy.map((i) => i.id)] })); toast(`${easy.length} tests and checks ticked`); }}>Tick all tests and monitoring ({easy.length})</button>}
    <Bullets t="If it gets worse" xs={p.worse} cls="crit" /><Bullets t="Avoid" xs={p.avoid} cls="con" />{p.refs.length > 0 && <p className="src">Source: {p.refs.map((r) => ref(r).title).join('; ')}</p>}{n > 0 && <p className="added"><Icon n="check" s={16} /> {n} in your plan</p>}</section>;
}
export function PlanScreen() {
  const st = useStore(); const e = st.encs.find((x) => x.id === st.cur); const [copied, setCopied] = useState(false); if (!e) return <Need what="see a proposed plan" />;
  const ps = proposePlan(e, st.set); const doses = st.set.doses; const lines = planLines(e, st.set); const hasDose = ps.some((p) => p.items.some((i) => i.dose));
  return <><p className="lead">Tick what you want; only ticked lines are endorsed. An item without a warning is not cleared: check it yourself.</p>
    {ps.some((p) => p.id === 'stemi') && <Card><Seg label="Can PCI be reached within 120 minutes of first contact?" value={e.pci} opts={[['yes', 'Yes'], ['no', 'No']]} onChange={(v) => update((x) => ({ ...x, pci: v as Encounter['pci'] }))} /></Card>}
    {!ps.length && <Card><p>No plan yet. Add a diagnosis, or enter findings that suggest one.</p><button className="btn pri" onClick={() => go('dx')}>Build the diagnosis</button></Card>}
    {hasDose && <button className="lnk" onClick={() => doses ? setSettings({ doses: false }) : confirmThen('Show guideline doses?', 'These were read from the cited guidelines on 9 December 2026 and have not been reviewed by a clinician. Check every dose against your hospital protocol before ordering.', 'Show doses', () => setSettings({ doses: true }))}>{doses ? 'Hide guideline doses' : 'Show guideline doses'}</button>}
    {ps.map((p) => <ProblemCard key={p.id} p={p} e={e} doses={doses} />)}
    <Card title="Your plan" cls="sum">{lines.length ? <pre className="plp">{lines.join('\n')}</pre> : <p className="mut">Nothing ticked yet.</p>}<Text id="pl" label="Add your own" rows={3} value={e.plan} onChange={(v) => update((x) => ({ ...x, plan: v }))} /><Text id="mg" label="Current management (already given)" rows={2} value={e.mgmt} onChange={(v) => update((x) => ({ ...x, mgmt: v }))} /><Text id="pd" label="Pending diagnostics" rows={2} value={e.pending} onChange={(v) => update((x) => ({ ...x, pending: v }))} />
      {lines.length > 0 && <div className="btns"><button className="btn" onClick={async () => { setCopied(await copyText(lines.join('\n'))); toast('Plan copied'); }}>{copied ? 'Copied' : 'Copy plan'}</button><button className="btn ghost" onClick={() => confirmThen('Clear all ticks?', 'Your typed text stays.', 'Clear', () => update((x) => ({ ...x, planSel: [] })))}>Clear ticks</button></div>}</Card></>;
}
