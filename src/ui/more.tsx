import { useEffect, useState } from 'react';
import { CALCS, calcDef, evaluate, inheritedInputs } from '../engine/calculators.ts';
import { EMERGENCY, LYSIS_ABS, LYSIS_REL, emPath, lysisReview } from '../engine/emergency.ts';
import { CHECK_LABEL, REFS, ref } from '../engine/references.ts';
import { RULES } from '../engine/registry.ts';
import { REPORTS, report, tm, vitalsText, type ReportType } from '../engine/reports.ts';
import { buildDiagnosis } from '../engine/diagnosis.ts';
import { criticalFlags } from '../engine/safety.ts';
import { shock } from '../engine/assess.ts';
import { DEMOS } from '../engine/demo.ts';
import { newEncounter } from '../engine/encounter.ts';
import { APP_VERSION, CONTENT_VERSION, type Encounter, type Settings } from '../engine/types.ts';
import { Alerts, Bullets, Card, Icon, Row, Sec, Seg, Text, TriRow, copyText } from './bits.tsx';
import { PREVIEW, confirmThen, current, ensure, go, remove, setSettings, start, switchTo, toast, update, useStore, wipe } from './store.ts';
import { Vitals } from './assess.tsx';
import { Matrix, Scai } from './dx.tsx';

const who = (e: Encounter) => [e.alias || 'Unnamed encounter', [e.age, e.sex?.[0]?.toUpperCase()].filter(Boolean).join('')].filter(Boolean).join(', ');

export function Home() {
  const st = useStore(); const e = current(st); const dx = e ? buildDiagnosis(e, st.set) : null; const flags = e ? criticalFlags(e).length : 0;
  return <>
    {e ? <section className="hero"><div className="hh"><span>{e.demo ? 'Simulated case' : 'Current encounter'}</span><button className="lnk inv" onClick={() => go('patients')}>Switch</button></div><h1>{who(e)}</h1><p>{vitalsText(e) || 'No vital signs recorded'}</p><button className="dxhome" onClick={() => go('dx')}><small>Complete cardiac diagnosis</small><span>{e.dx.edited || dx?.sentence || 'Not yet built. Tap to start.'}</span></button></section>
      : <section className="hero"><h1>Start with the patient in front of you.</h1><p>No name needed. Nothing leaves this device.</p><button className="btn inv" onClick={() => { start(newEncounter('')); go('rapid'); }}>New encounter</button></section>}
    <div className="two"><button className="big" onClick={() => { ensure(); go('rapid'); }}><Icon n="bolt" s={28} /><b>Rapid ER</b><small>Red flags, vitals, first impression</small></button><button className="big" onClick={() => { ensure(); go('full'); }}><Icon n="assess" s={28} /><b>Full assessment</b><small>History, examination, pathways</small></button></div>
    <button className="emg" onClick={() => go('emergency')}><Icon n="alert" s={22} /><span><b>Cardiac emergency</b><small>13 pathways, no data entry needed</small></span>{flags > 0 && <em>{flags} critical</em>}</button>
    <div className="rows"><Row icon="heart" t="Diagnosis builder" s="Etiologic, anatomic, physiologic, rhythm, functional" to="dx" /><Row icon="lab" t="Labs" s="Troponin, NT-proBNP, creatinine" to="labs" /><Row icon="echo" t="Echocardiogram" s="Formal and bedside" to="echo" /><Row icon="gauge" t="Critical care and hemodynamics" s="Perfusion, shock, invasive values" to="hemo" /><Row icon="trend" t="Serial trends" to="trends" /><Row icon="book" t="References and rule status" to="refs" /><Row icon="gear" t="Settings and simulated cases" to="prefs" /></div>
    <p className="foot">V{APP_VERSION}, clinical content {CONTENT_VERSION}. Decision support for physicians. Not clinically validated.</p></>;
}
export function Patients() {
  const st = useStore();
  return <><button className="btn pri" onClick={() => { start(newEncounter('')); go('rapid'); }}><Icon n="plus" s={18} /> New encounter</button>
    <div className="rows">{st.encs.map((e) => <div key={e.id} className={'pt ' + (e.id === st.cur ? 'on' : '')}><button onClick={() => { switchTo(e.id); go('home'); }}><b>{who(e)}</b><small>{e.demo ? 'Simulated. ' : ''}Updated {tm(e.updatedAt)}</small></button><button className="mini" aria-label="Delete encounter" onClick={() => confirmThen('Delete this encounter?', `${who(e)}. All its data will be erased from this device.`, 'Delete', () => remove(e.id), true)}><Icon n="x" s={18} /></button></div>)}</div>{st.encs.length ? <p className="mut">{PREVIEW ? 'Preview: erased when you close the page.' : `Encounters not edited for ${st.set.retentionH / 24} day${st.set.retentionH > 24 ? 's' : ''} are erased automatically. Change this in Settings.`}</p> : <p className="mut">No encounters on this device.</p>}</>;
}
export function Assess() {
  return <><div className="two"><button className="big" onClick={() => { ensure(); go('rapid'); }}><Icon n="bolt" s={28} /><b>Rapid ER</b><small>Focused first look</small></button><button className="big" onClick={() => { ensure(); go('full'); }}><Icon n="assess" s={28} /><b>Full assessment</b><small>Complete history and exam</small></button></div>
    <div className="rows"><Row icon="gauge" t="Critical care and hemodynamics" to="hemo" /><Row icon="heart" t="Diagnosis builder" to="dx" /><Row icon="lab" t="Labs" to="labs" /><Row icon="echo" t="Echocardiogram" to="echo" /><Row icon="trend" t="Serial trends" to="trends" /></div></>;
}

export function Calcs() {
  const [q, setQ] = useState(''); const xs = CALCS.filter((c) => (c.name + c.cat + c.indication).toLowerCase().includes(q.toLowerCase())); const cats = [...new Set(xs.map((c) => c.cat))];
  return <><div className="fld"><label htmlFor="cq">Find a calculator</label><input id="cq" type="search" value={q} placeholder="e.g. QTc, stroke, creatinine" onChange={(ev: any) => setQ(ev.target.value)} /></div>{cats.map((c) => <section key={c}><h2 className="h">{c}</h2><div className="rows">{xs.filter((x) => x.cat === c).map((x) => <Row key={x.id} icon={x.cat === 'ECG' ? 'ecg' : x.cat === 'Hemodynamics' ? 'gauge' : 'calc'} t={x.name} s={x.status === 'disabled' ? 'Disabled: not verified' : undefined} to={'calc-' + x.id} />)}</div></section>)}{!xs.length && <p className="mut">Nothing matches.</p>}</>;
}
export function Calc({ id }: { id: string }) {
  const st = useStore(); const e = current(st); const c = calcDef(id); const [loc, setLoc] = useState<Record<string, string>>({});
  const mine = e ? (e.calc[id] ?? {}) : loc; const inh = inheritedInputs(c, e); const v: Record<string, string> = { ...inh, ...mine };
  const set = (k: string, x: string | undefined) => { if (e) update((y) => ({ ...y, calc: { ...y.calc, [id]: { ...(y.calc[id] ?? {}), [k]: x ?? '' } } })); else setLoc({ ...loc, [k]: x ?? '' }); };
  const r = evaluate(c, v, st.set); const filled = c.inputs.filter((i) => (v[i.id] ?? '') !== '').length;
  if (c.status === 'disabled') return <Card title={c.name}><div className="alert warning"><Icon n="alert" s={18} /><div>{c.why}</div></div></Card>;
  return <><section className={'res ' + r.status} aria-live="polite">{r.status === 'complete' ? <><strong>{r.display}</strong><p>{r.interp}</p>{r.warn?.map((w) => <p key={w} className="rw">{w}</p>)}</> : r.status === 'incomplete' ? <><strong>Incomplete</strong><p>{filled} of {c.inputs.length} entered. Needs: {r.missing.join(', ')}</p></> : <><strong>Unable to calculate</strong><p>{r.reason}</p></>}</section>
    <Card>{c.inputs.map((i) => { const from = inh[i.id] !== undefined && mine[i.id] === undefined; return <div key={i.id} className="ci">{i.kind === 'num' ? <div className="fld num"><label htmlFor={'c-' + i.id}>{i.label}{from && <em>from encounter</em>}</label><div className="inp"><input id={'c-' + i.id} inputMode="decimal" autoComplete="off" value={v[i.id] ?? ''} onChange={(ev: any) => set(i.id, ev.target.value)} /><span>{i.unit}</span></div></div> : <div className="fld"><label>{i.label}{from && <em>from encounter</em>}</label><div className={'seg ' + (i.opts!.some((o) => o.label.length > 14) ? 'stack' : '')} role="group" aria-label={i.label}>{i.opts!.map((o) => <button key={o.v} type="button" aria-pressed={v[i.id] === o.v} className={v[i.id] === o.v ? 'on' : ''} onClick={() => set(i.id, v[i.id] === o.v ? '' : o.v)}>{o.label}{o.pts !== undefined && <i>+{o.pts}</i>}</button>)}</div></div>}{i.help && <p className="hint">{i.help}</p>}</div>; })}
      <div className="btns">{e && <button className="btn pri" disabled={r.status !== 'complete'} onClick={() => { if (r.status !== 'complete') return; const text = `${c.name}: ${r.display}. ${r.interp}`; update((x) => ({ ...x, scores: [...x.scores.filter((s) => s.calcId !== id), { calcId: id, text, at: new Date().toISOString() }] })); toast('Added to the report'); }}>Add to report</button>}<button className="btn ghost" onClick={() => { if (e) update((x) => { const k = { ...x.calc }; delete k[id]; return { ...x, calc: k }; }); else setLoc({}); }}>Clear</button></div></Card>
    {r.status === 'complete' && (r.parts.length > 0 || r.formula) && <Card title="How it was calculated">{r.formula && <p className="fml">{r.formula}</p>}<table><tbody>{r.parts.map((p) => <tr key={p.label}><td>{p.label}</td><td>{p.value}</td></tr>)}</tbody></table></Card>}
    <Sec title="When to use it, limits and source"><Bullets t="Use for" xs={[c.indication]} /><Bullets t="Applies to" xs={[c.applies]} /><Bullets t="Limits" xs={c.limits} />{c.refs.map((x) => <p key={x} className="src">{ref(x).title} ({CHECK_LABEL[ref(x).check].toLowerCase()})</p>)}<p className="src">Status: technically tested; clinical review pending.</p></Sec></>;
}

const SHOCK: Record<string, string> = { 'not assessed': 'Not assessed yet', 'no evidence': 'No sign of shock has been recorded. This does not exclude it.', 'low BP only': 'Low blood pressure; hypoperfusion not shown', undifferentiated: 'Shock, cause not established', 'cardiogenic suspected': 'Possible cardiogenic shock', 'mixed suspected': 'Possible mixed shock', 'obstructive suspected': 'Possible obstructive shock' };
const HEMO: [string, string][] = [['map', 'mmHg'], ['cvp', 'mmHg'], ['pasp', 'mmHg'], ['padp', 'mmHg'], ['mpap', 'mmHg'], ['pawp', 'mmHg'], ['co', 'L/min'], ['uo', 'mL/h'], ['lactate', 'mmol/L'], ['fio2', '%']];
export function Hemo() {
  const st = useStore(); const e = current(st); if (!e) return <Card><p>Start an encounter to record hemodynamics.</p><button className="btn pri" onClick={() => start(newEncounter(''))}>New encounter</button></Card>;
  const s = shock(e); const cs = CALCS.filter((c) => c.cat === 'Hemodynamics' && c.id !== 'uo');
  return <><Card title="Shock assessment" cls="sum"><p><b>{SHOCK[s.state]}</b></p><Bullets t="Evidence" xs={s.support} /><Bullets t="Cardiac contribution" xs={s.cardiac} /><Bullets t="Other causes" xs={s.other} /><Bullets t="Missing" xs={s.missing} /></Card>
    <Vitals e={e} extra={HEMO} />
    <Card title="Derived values"><div className="hemo">{cs.map((c) => { const r = evaluate(c, inheritedInputs(c, e), st.set); return <button key={c.id} onClick={() => go('calc-' + c.id)}><span>{c.name}</span>{r.status === 'complete' ? <b>{r.display}</b> : <small>{r.status === 'incomplete' ? 'Needs ' + r.missing.join(', ') : r.reason}</small>}</button>; })}</div></Card>
    <Card title="Classification"><Matrix e={e} /><Scai e={e} /></Card><Row icon="trend" t="Serial trends" to="trends" /></>;
}

export function Emergency() { const e = current(useStore()); return <><p className="lead bad">Treat the patient first. Nothing needs to be filled in.</p>{e && <Alerts items={criticalFlags(e)} />}<div className="emgrid">{EMERGENCY.map((p) => <button key={p.id} onClick={() => go('em-' + p.id)}>{p.name}</button>)}</div></>; }
const hms = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export function EmPath({ id }: { id: string }) {
  const st = useStore(); const e = current(st); const p = emPath(id); const ev = (e?.events ?? []).filter((x) => x.path === id); const [now, setNow] = useState(Date.now());
  const run = id === 'arrest'; const t0 = run ? ev.find((x) => x.label === 'CPR started') : undefined; const ended = run && ev.some((x) => x.label === 'ROSC' || x.label === 'Code ended');
  useEffect(() => { if (!t0 || ended) return; const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, [t0?.at, ended]);
  const log = (label: string) => { ensure(); update((x) => ({ ...x, events: [...x.events, { path: id, label, at: new Date().toISOString() }] })); toast(`${label}: time saved`); };
  const lastOf = (l: string) => [...ev].reverse().find((x) => x.label === l); const cyc = t0 ? lastOf('Rhythm check') ?? t0 : undefined; const lys = e ? lysisReview(e.findings) : null;
  return <>{run && t0 && !ended && <section className="code"><div><small>Arrest</small><b>{hms(now - Date.parse(t0.at))}</b></div><div className={now - Date.parse(cyc!.at) > 120000 ? 'due' : ''}><small>Rhythm check</small><b>{hms(now - Date.parse(cyc!.at))}</b></div><div><small>Epinephrine</small><b>{lastOf('Epinephrine given') ? hms(now - Date.parse(lastOf('Epinephrine given')!.at)) : 'none'}</b></div></section>}
    <Card cls="em"><Bullets t="Do now" xs={p.now} cls="crit" /><Bullets t="Recognize" xs={p.recognise} /><Bullets t="Take care" xs={p.caution} cls="con" /></Card>
    <Card title="Tap to log the time"><div className="evs">{p.events.map((x) => <button key={x} onClick={() => log(x)}>{x}</button>)}</div>{ev.length > 0 && <ul className="plain evl">{ev.map((x, i) => <li key={i}><b>{tm(x.at)}</b> {x.label}<button className="mini" aria-label="Remove" onClick={() => confirmThen('Remove this time?', `${x.label}, ${tm(x.at)}`, 'Remove', () => update((y) => ({ ...y, events: y.events.filter((z) => z !== x) })))}><Icon n="x" s={14} /></button></li>)}</ul>}</Card>
    {p.checklist === 'lysis' && (e ? <Sec title="Fibrinolysis contraindication review" sub={lys!.level === 'stop' ? 'Contraindication' : lys!.level === 'incomplete' ? 'Not complete' : 'Reviewed'}><p className={'hint ' + (lys!.level === 'stop' ? 'bad' : 'warn')}>{lys!.text}</p><h3>Absolute</h3>{LYSIS_ABS.map(([i, l]) => <TriRow key={i} id={i} label={l} e={e} />)}<h3>Relative</h3>{LYSIS_REL.map(([i, l]) => <TriRow key={i} id={i} label={l} e={e} />)}</Sec> : <button className="btn" onClick={() => ensure()}>Start an encounter to review fibrinolysis contraindications</button>)}
    <Card><Bullets t="Reassess" xs={p.recheck} /><button className="btn" onClick={() => go('reports')}>Endorse or refer</button></Card>
    <p className="foot">Doses are not shown: treatment content is awaiting clinical review. {p.refs.length ? 'Source: ' + p.refs.map((r) => ref(r).title).join('; ') + '.' : 'No source verified for this pathway yet.'}</p></>;
}

export function Reports() {
  const st = useStore(); const e = current(st); const [type, setType] = useState<ReportType>('er'); const [full, setFull] = useState(false); const [parts, setParts] = useState(false); const [text, setText] = useState<string | null>(null);
  if (!e) return <Card><p>Start an encounter to write a report.</p><button className="btn pri" onClick={() => start(newEncounter(''))}>New encounter</button></Card>;
  const gen = report(type, e, st.set, { comprehensive: full, style: parts ? 'parts' : 'sentence' }); const body = text ?? gen; const pick = (f: () => void) => { if (text !== null && text !== gen) confirmThen('Discard your edits?', 'The report will be written again from the encounter.', 'Discard', () => { setText(null); f(); }); else { setText(null); f(); } };
  return <><div className="chips">{REPORTS.map((r) => <button key={r.id} className={'chip ' + (type === r.id ? 'on' : '')} aria-pressed={type === r.id} onClick={() => pick(() => setType(r.id))}>{r.label}</button>)}</div>
    <Card title="Preview"><textarea id="rep" className="rep" aria-label="Report preview" rows={Math.min(26, body.split('\n').length + 3)} value={body} onChange={(ev: any) => setText(ev.target.value)} />{text !== null && text !== gen ? <p className="hint">Edited here only. <button className="lnk in" onClick={() => setText(null)}>Undo edits</button></p> : <p className="hint">You can edit before copying. Add the patient's name here if you need it; it is not stored.</p>}
      <button className="btn pri wide" onClick={async () => toast((await copyText(body)) ? 'Copied. Paste into Viber.' : 'Copy failed. Select the text instead.')}>Copy report</button>
      <div className="g2"><label className="ck"><input type="checkbox" checked={full} onChange={(ev: any) => pick(() => setFull(ev.target.checked))} /> Show empty sections</label><label className="ck"><input type="checkbox" checked={parts} onChange={(ev: any) => pick(() => setParts(ev.target.checked))} /> Diagnosis by part</label></div></Card>
    <Card title="Management and plan"><Text id="mg" label="Current management" rows={2} value={e.mgmt} onChange={(v) => update((x) => ({ ...x, mgmt: v }))} /><Text id="pd" label="Pending diagnostics" rows={2} value={e.pending} onChange={(v) => update((x) => ({ ...x, pending: v }))} /><Text id="pl" label="Plan and recommendations" rows={3} value={e.plan} onChange={(v) => update((x) => ({ ...x, plan: v }))} /></Card>
    {e.scores.length > 0 && <Card title="Scores in this report"><ul className="plain">{e.scores.map((s) => <li key={s.calcId}>{s.text} <small>{tm(s.at)}</small><button className="mini" aria-label="Remove score" onClick={() => update((x) => ({ ...x, scores: x.scores.filter((y) => y.calcId !== s.calcId) }))}><Icon n="x" s={14} /></button></li>)}</ul></Card>}</>;
}
export function Refs() {
  const [q, setQ] = useState('');
  return <><p className="lead">Nothing here is clinically approved. Each rule waits for your review.</p><h2 className="h">References</h2>{REFS.map((r) => <div key={r.id} className="refi"><b>{r.url ? <a href={r.url} target="_blank" rel="noreferrer">{r.title}</a> : r.title}</b><span className={'tag ' + r.check}>{CHECK_LABEL[r.check]}</span>{r.note && <small>{r.note}</small>}</div>)}
    <h2 className="h">Clinical rules</h2><input type="search" aria-label="Search rules" placeholder="Search rules" value={q} onChange={(ev: any) => setQ(ev.target.value)} />{RULES.filter((r) => (r.id + r.name + r.domain).toLowerCase().includes(q.toLowerCase())).map((r) => <details key={r.id} className="sec"><summary><b>{r.name}</b><span className="cnt">{r.status}</span></summary><div className="body"><p className="hint">{r.id}. {r.purpose}</p><Bullets t="Inputs" xs={[r.inputs]} /><Bullets t="Logic" xs={[r.logic]} /><Bullets t="Limits" xs={[r.limits]} /><Bullets t="Tests" xs={[r.tests]} /></div></details>)}</>;
}
export function Prefs() {
  const st = useStore(); const s = st.set; const T = (k: keyof Settings, l: string, rows = 1, ph = '') => <Text id={'s-' + k} label={l} rows={rows} ph={ph} value={String(s[k])} onChange={(v) => setSettings({ [k]: v } as Partial<Settings>)} />;
  return <><Card title="Try a simulated case"><p className="mut">Clearly labelled on every screen and report.</p><div className="rows">{DEMOS.map((d) => <Row key={d.id} icon="user" t={d.name} onClick={() => { start(d.make()); go('home'); }} />)}</div></Card>
    <Card title="Clinical framework"><Seg label="Heart failure EF classes" value={s.hf} opts={[['aha2022', 'AHA 2022'], ['esc2026', 'ESC 2026']]} onChange={(v) => v && setSettings({ hf: v as Settings['hf'] })} /><p className="hint">AHA 2022 keeps HFmrEF (41–49%). ESC 2026 removed it and calls anything below 50% HFrEF.</p><Seg label="Atrial fibrillation" value={s.af} opts={[['acc2023', 'ACC/AHA 2023'], ['esc2024', 'ESC 2024']]} onChange={(v) => v && setSettings({ af: v as Settings['af'] })} /></Card>
    <Card title="Report wording">{T('greeting', 'Greeting', 1, 'Automatic: Good morning, Doctors!')}{T('closing', 'Closing')}{T('signature', 'Signature', 2)}{T('institution', 'Institution')}<label className="ck"><input type="checkbox" checked={s.viberBold} onChange={(ev: any) => setSettings({ viberBold: ev.target.checked })} /> Bold headings for Viber (*text*)</label></Card>
    <Card title="Appearance"><Seg label="Theme" value={s.theme} opts={[['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']]} onChange={(v) => setSettings({ theme: (v ?? 'auto') as Settings['theme'] })} /></Card>
    <Card title="Privacy and data">{PREVIEW ? <p className="hint warn">Preview build: nothing is saved. Closing the page erases everything. Do not enter real patients here.</p> : <><label className="ck"><input type="checkbox" checked={s.persist} onChange={(ev: any) => setSettings({ persist: ev.target.checked })} /> Keep encounters on this device</label><Seg label="Erase encounters not edited for" value={String(s.retentionH)} opts={[['24', '1 day'], ['72', '3 days'], ['168', '7 days']]} onChange={(v) => v && setSettings({ retentionH: Number(v) })} /><p className="hint">Stored unencrypted in this browser. Anyone who can unlock this phone can read it. Use aliases, not names.</p></>}<button className="btn crit" onClick={() => confirmThen('Erase all encounters?', 'Every encounter on this device will be deleted. This cannot be undone.', 'Erase all', () => { wipe(); toast('All encounters erased'); }, true)}>Erase all encounters</button></Card>
    <p className="foot">TIMPEX Cardio V{APP_VERSION}. Clinical content {CONTENT_VERSION}. Not validated, not approved by any hospital or regulator.</p></>;
}
