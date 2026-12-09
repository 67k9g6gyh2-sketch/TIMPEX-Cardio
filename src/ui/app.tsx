import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { EMERGENCY } from '../engine/emergency.ts';
import { CALCS } from '../engine/calculators.ts';
import { criticalFlags } from '../engine/safety.ts';
import { Icon } from './bits.tsx';
import { PREVIEW, current, go, patch, setSettings, useStore } from './store.ts';
import { EchoScreen, Full, Labs, Rapid, Trends } from './assess.tsx';
import { DxScreen } from './dx.tsx';
import { EcgScreen } from './ecgscreen.tsx';
import { EcgPhoto } from './ecgphoto.tsx';
import { PlanScreen } from './plan.tsx';
import { FLOW } from '../engine/next.ts';
import { Assess, Calc, Calcs, EmPath, Emergency, Hemo, Home, Patients, Prefs, Refs, Reports } from './more.tsx';

const TITLES: Record<string, string> = { home: 'TIMPEX Cardio', assess: 'Assess', rapid: 'Rapid ER', full: 'Full assessment', ecg: 'ECG', ecgphoto: 'ECG photo', calc: 'Calculators', reports: 'Reports', dx: 'Diagnosis', plan: 'Plan', labs: 'Labs', echo: 'Echocardiogram', hemo: 'Critical care', trends: 'Serial trends', emergency: 'Cardiac emergency', refs: 'References', prefs: 'Settings', patients: 'Encounters' };
const TABS: [string, string, string][] = [['home', 'Home', 'home'], ['assess', 'Assess', 'assess'], ['ecg', 'ECG', 'ecg'], ['calc', 'Calculators', 'calc'], ['reports', 'Reports', 'report']];
const tabOf = (r: string) => r.startsWith('calc') ? 'calc' : ['rapid', 'full', 'dx', 'plan', 'labs', 'echo', 'hemo', 'trends', 'assess'].includes(r) ? 'assess' : r === 'ecg' || r === 'ecgphoto' ? 'ecg' : r === 'reports' ? 'reports' : 'home';

function Screen({ r }: { r: string }) {
  if (r.startsWith('calc-') && CALCS.some((c) => c.id === r.slice(5))) return <Calc key={r} id={r.slice(5)} />;
  if (r.startsWith('em-') && EMERGENCY.some((p) => p.id === r.slice(3))) return <EmPath key={r} id={r.slice(3)} />;
  switch (r) { case 'assess': return <Assess />; case 'rapid': return <Rapid />; case 'full': return <Full />; case 'ecg': return <EcgScreen />; case 'ecgphoto': return <EcgPhoto />; case 'calc': return <Calcs />; case 'reports': return <Reports />; case 'dx': return <DxScreen />; case 'plan': return <PlanScreen />; case 'labs': return <Labs />; case 'echo': return <EchoScreen />; case 'hemo': return <Hemo />; case 'trends': return <Trends />; case 'emergency': return <Emergency />; case 'refs': return <Refs />; case 'prefs': return <Prefs />; case 'patients': return <Patients />; default: return <Home />; }
}
/** Where you are in this patient's work-up. Ticks show what has been entered; every step can be opened in any order. */
function Steps({ r }: { r: string }) {
  const e = current(useStore()); const cur = r === 'full' ? 'rapid' : r; if (!e || !FLOW.some((f) => f.id === cur)) return null;
  return <nav className="steps" aria-label="Steps">{FLOW.map((f) => <button key={f.id} ref={(el: HTMLElement | null) => { if (el && cur === f.id && el.parentElement) el.parentElement.scrollLeft = el.offsetLeft - 60; }} className={cur === f.id ? 'on' : ''} aria-current={cur === f.id ? 'step' : undefined} onClick={() => go(f.id)}>{f.done(e) && <Icon n="check" s={15} />}{f.label}</button>)}</nav>;
}
function NextBtn({ r }: { r: string }) {
  const e = current(useStore()); const cur = r === 'full' ? 'rapid' : r; const i = FLOW.findIndex((f) => f.id === cur); const n = FLOW[i + 1]; if (!e || i < 0 || !n) return null;
  return <button className="btn pri wide nextb" onClick={() => go(n.id)}>Next: {n.label} <Icon n="next" s={18} /></button>;
}
function Update() {
  const [w, setW] = useState<ServiceWorker | null>(null);
  useEffect(() => {
    if (PREVIEW || !('serviceWorker' in navigator) || location.protocol === 'file:') return;
    let reloading = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading && sessionStorage.getItem('tc-upd')) { reloading = true; sessionStorage.removeItem('tc-upd'); location.reload(); } });
    navigator.serviceWorker.register('./sw.js').then((reg) => { if (reg.waiting && navigator.serviceWorker.controller) setW(reg.waiting); reg.addEventListener('updatefound', () => { const n = reg.installing; n?.addEventListener('statechange', () => { if (n.state === 'installed' && navigator.serviceWorker.controller) setW(n); }); }); }).catch(() => undefined);
  }, []);
  return w ? <div className="upd"><span>A new version is ready. Your encounters are kept.</span><button onClick={() => { sessionStorage.setItem('tc-upd', '1'); w.postMessage({ type: 'SKIP_WAITING' }); }}>Update</button></div> : null;
}
function App() {
  const st = useStore(); const r = st.route; const e = current(st); const tab = tabOf(r); const root = TABS.some((t) => t[0] === r);
  const flags = e ? criticalFlags(e).filter((f) => f.sev === 'critical') : [];
  const title = r.startsWith('calc-') ? CALCS.find((c) => c.id === r.slice(5))?.name ?? 'Calculator' : r.startsWith('em-') ? EMERGENCY.find((p) => p.id === r.slice(3))?.name ?? 'Emergency' : TITLES[r] ?? 'TIMPEX Cardio';
  useEffect(() => { const d = document.documentElement; if (st.set.theme === 'auto') { if (d.dataset['own']) { delete d.dataset['theme']; delete d.dataset['own']; } } else { d.dataset['theme'] = st.set.theme; d.dataset['own'] = '1'; } }, [st.set.theme]);
  useEffect(() => { document.title = title === 'TIMPEX Cardio' ? title : `${title} · TIMPEX Cardio`; }, [title]);
  if (!st.set.acknowledged) return <main className="ack"><svg viewBox="0 0 320 60" aria-hidden="true"><path d="M0 34h70q8-9 16 0h18l5 5 9-35 9 50 6-20h22q12-16 28 0h137" /></svg><h1>TIMPEX Cardio</h1><p className="tagl">Assess. Interpret. Diagnose. Stratify. Reassess.</p><ul><li>For qualified healthcare professionals, adults 18 and above.</li><li>Supports your judgement. It does not diagnose, prescribe or order.</li><li>Not clinically validated. Rules are awaiting physician review.</li><li>Use an alias, never a name. {PREVIEW ? 'This preview saves nothing; use simulated cases only.' : 'Data stays on this device.'}</li></ul><button className="btn inv wide" onClick={() => setSettings({ acknowledged: true })}>I understand</button><button className="btn inv ghost wide" onClick={() => { setSettings({ acknowledged: true }); go('emergency'); }}>Emergency pathways</button></main>;
  return <>
    <header>{!root && <button className="ib" aria-label="Back" onClick={() => (history.length > 1 ? history.back() : go('home'))}><Icon n="back" /></button>}<div className="ttl"><b>{title}</b><button className="enc" onClick={() => go('patients')} aria-label="Change encounter">{e ? `${e.demo ? 'SIMULATED ' : ''}${e.alias || 'Unnamed'}${e.age ? ', ' + e.age : ''}${e.sex ? e.sex[0]!.toUpperCase() : ''}` : 'No encounter'}</button></div><button className={'sos ' + (flags.length ? 'hot' : '')} onClick={() => go('emergency')}><Icon n="alert" s={18} />{flags.length ? `${flags.length} critical` : 'Emergency'}</button></header>
    {e?.demo && <div className="sim">SIMULATED CASE, NOT A PATIENT</div>}
    {flags.length > 0 && !r.startsWith('em') && <button className="strip" onClick={() => go(flags.length === 1 && flags[0]!.go && flags[0]!.go !== 'list' ? 'em-' + flags[0]!.go : 'emergency')}><b>Critical</b><span>{flags.map((f) => f.msg).join('; ')}</span></button>}
    {st.storageError && <div className="strip warn"><span>This browser is not saving data. Copy your report before closing.</span></div>}<Update /><Steps r={r} />
    <main key={r}><Screen r={r} /><NextBtn r={r} /></main>
    <nav aria-label="Main">{TABS.map(([id, t, ic]) => <button key={id} className={tab === id ? 'on' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => { if (r === id) window.scrollTo({ top: 0, behavior: 'smooth' }); go(id); }}><Icon n={ic} /><span>{t}</span></button>)}</nav>
    {st.toast && <div className="toast" role="status">{st.toast}</div>}
    {st.ask && <div className="veil" onClick={(ev: any) => { if (ev.target === ev.currentTarget) patch({ ask: null }); }}><div className="dlg" role="alertdialog" aria-modal="true" aria-label={st.ask.title}><h2>{st.ask.title}</h2><p>{st.ask.text}</p><div className="btns"><button className="btn" autoFocus onClick={() => patch({ ask: null })}>Cancel</button><button className={'btn ' + (st.ask.danger ? 'crit' : 'pri')} onClick={() => { const f = st.ask!.go; patch({ ask: null }); f(); }}>{st.ask.yes}</button></div></div></div>}
  </>;
}
createRoot(document.getElementById('app')!).render(<App />);
