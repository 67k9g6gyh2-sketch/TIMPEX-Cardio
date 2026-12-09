import { useState } from 'react';
import { findingDef, shortLabel } from '../engine/findings.ts';
import { setFinding } from '../engine/encounter.ts';
import type { Alert, Encounter, Tri } from '../engine/types.ts';
import { confirmThen, draft, go, useStore, update } from './store.ts';

const P: Record<string, string> = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', assess: 'M8 4h8v3H8zM6 5H5v16h14V5h-1M8 12l2 2 4-4M8 18h8', ecg: 'M2 12h4l2-3 2 3h1l1.5-9 2 16 1.5-7h2l1.5-2 1.5 2h1', calc: 'M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01', report: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7',
  alert: 'M12 3l10 18H2zM12 10v5M12 18h.01', back: 'M15 5l-7 7 7 7', heart: 'M12 20S4 15 4 9a4 4 0 018-1 4 4 0 018 1c0 6-8 11-8 11z', lab: 'M9 3h6M10 3v6l-5 10a1.5 1.5 0 001.4 2h11.2a1.5 1.5 0 001.4-2L14 9V3M8 15h8', echo: 'M12 3L3.5 17a13 13 0 0017 0zM8.5 14q3.5 2.5 7 0M10 10.5q2 1.3 4 0', trend: 'M3 18l6-6 4 4 8-9M15 7h6v6', book: 'M5 4h9a3 3 0 013 3v14H8a3 3 0 01-3-3zM17 7h2v14h-2', gear: 'M12 9a3 3 0 100 6 3 3 0 000-6zM4 12h2M18 12h2M12 4v2M12 18v2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4', user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6', bolt: 'M13 2L5 14h6l-1 8 8-12h-6z', gauge: 'M4 18a9 9 0 1116 0M12 14l4-5', plus: 'M12 5v14M5 12h14', next: 'M9 5l7 7-7 7', x: 'M6 6l12 12M18 6L6 18', check: 'M5 13l5 5L19 7',
};
export const Icon = ({ n, s = 22 }: { n: string; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>;

export function TriRow({ id, e, label }: { id: string; e: Encounter; label?: string }) {
  const s = e.findings[id]?.s; const name = label ?? findingDef(id).label;
  const B = (v: Tri, t: string) => <button key={v} type="button" className={`tri ${v} ${s === v ? 'on' : ''}`} aria-pressed={s === v} aria-label={`${name}: ${v}`} onClick={() => update((x) => setFinding(x, id, v))}>{t}</button>;
  return <div className={`trow ${s ?? ''}`}><span>{name}</span><div className="tris" role="group" aria-label={name}>{B('present', 'Yes')}{B('absent', 'No')}{B('unknown', '?')}</div></div>;
}
export function TriGroup({ title, ids, e, open = false }: { title: string; ids: string[]; e: Encounter; open?: boolean }) {
  const list = [...new Set(ids)]; const yes = list.filter((i) => e.findings[i]?.s === 'present').length; const un = list.filter((i) => !e.findings[i]);
  return <details className="sec" open={open}><summary><b>{title}</b><span className="cnt">{yes > 0 && <em>{yes} yes</em>}{un.length === list.length ? 'not assessed' : un.length ? `${un.length} not assessed` : 'complete'}</span></summary>
    <div className="body"><FindChips ids={list} e={e} /></div></details>;
}
const CYCLE: (Tri | null)[] = ['present', 'absent', 'unknown', null]; const SAY = { present: 'yes', absent: 'no', unknown: 'unknown' };
/** One-tap findings: tap = yes, tap again = no, then unknown, then cleared. The state is shown by a symbol and a word as well as colour. */
export function FindChips({ ids, e }: { ids: string[]; e: Encounter }) {
  const list = [...new Set(ids)]; const un = list.filter((i) => !e.findings[i]);
  return <div className="fc"><div className="chips">{list.map((i) => { const s = e.findings[i]?.s; const nx = CYCLE[(s ? CYCLE.indexOf(s) : -1) + 1] ?? null; return <button key={i} type="button" className={'fchip ' + (s ?? '')} aria-label={`${findingDef(i).label}: ${s ? SAY[s] : 'not assessed'}`} onClick={() => update((x) => { const f = { ...x.findings }; if (nx === null) delete f[i]; else f[i] = { s: nx, at: new Date().toISOString() }; return { ...x, findings: f }; })}>{s && <i aria-hidden="true">{s === 'present' ? '✓' : s === 'absent' ? '✕' : '?'}</i>}{shortLabel(i)}</button>; })}</div>
    {un.length > 0 && un.length < list.length + 1 && <button type="button" className="rest" onClick={() => confirmThen(`Mark ${un.length} as "No"?`, `Only if you actually checked them: ${un.map((i) => findingDef(i).label).join(', ')}.`, 'I checked these', () => update((x) => un.reduce((a, i) => setFinding(a, i, 'absent'), x)))}>The other {un.length}: No</button>}</div>;
}
export const Legend = () => <p className="legend"><span className="fchip present"><i>✓</i>Yes: 1 tap</span><span className="fchip absent"><i>✕</i>No: 2 taps</span><span className="fchip unknown"><i>?</i>Unsure: 3 taps</span></p>;
export const Sec = ({ title, sub, open, children }: { title: string; sub?: string; open?: boolean; children?: unknown }) => <details className="sec" open={open}><summary><b>{title}</b>{sub && <span className="cnt">{sub}</span>}</summary><div className="body">{children}</div></details>;
export const Card = ({ title, children, cls = '' }: { title?: string; children?: unknown; cls?: string }) => <section className={'card ' + cls}>{title && <h2>{title}</h2>}{children}</section>;

export function Seg({ value, opts, onChange, label }: { value?: string; opts: [string, string][]; onChange: (v: string | undefined) => void; label: string }) {
  return <div className="fld"><label>{label}</label><div className="seg" role="group" aria-label={label}>{opts.map(([v, t]) => <button type="button" key={v} aria-pressed={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(value === v ? undefined : v)}>{t}</button>)}</div></div>;
}
export function Text({ label, value, onChange, rows = 1, ph = '', id }: { label: string; value: string; onChange: (v: string) => void; rows?: number; ph?: string; id: string }) {
  return <div className="fld"><label htmlFor={id}>{label}</label>{rows > 1 ? <textarea id={id} rows={rows} value={value} placeholder={ph} onChange={(ev: any) => onChange(ev.target.value)} /> : <input id={id} value={value} placeholder={ph} autoComplete="off" onChange={(ev: any) => onChange(ev.target.value)} />}</div>;
}
/** Numeric field that keeps exactly what was typed and only passes a valid number upward. */
export function Num({ id, label, unit, value, parse, onValue }: { id: string; label: string; unit: string; value?: number; parse: (raw: string) => { ok: boolean; value?: number; msg?: string }; onValue: (n: number | undefined) => void }) {
  const st = useStore(); const key = 'n:' + st.cur + ':' + id; const raw = st.drafts[key] ?? (value === undefined ? '' : String(value)); const r = raw.trim() === '' ? null : parse(raw);
  return <div className="fld num"><label htmlFor={id}>{label}</label><div className="inp"><input id={id} inputMode="decimal" autoComplete="off" value={raw} aria-invalid={!!r && !r.ok} onChange={(ev: any) => { const t = ev.target.value as string; draft(key, t); if (t.trim() === '') onValue(undefined); else { const p = parse(t); onValue(p.ok ? p.value : undefined); } }} /><span>{unit}</span></div>{r?.msg && <p className={r.ok ? 'hint warn' : 'hint bad'} role="status">{r.msg}</p>}</div>;
}
export const toLocal = (iso: string): string => { const d = new Date(iso); if (Number.isNaN(d.getTime())) return ''; const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
export const When = ({ id, label, value, onChange }: { id: string; label: string; value?: string; onChange: (iso: string | undefined) => void }) => <div className="fld"><label htmlFor={id}>{label}</label><div className="when"><input id={id} type="datetime-local" value={value ? toLocal(value) : ''} onChange={(ev: any) => { const v = ev.target.value; onChange(v ? new Date(v).toISOString() : undefined); }} /><button type="button" className="mini" onClick={() => onChange(new Date().toISOString())}>Now</button></div></div>;

const WORD = { critical: 'Critical', warning: 'Warning', advisory: 'Note' };
export function Alerts({ items, max = 6 }: { items: Alert[]; max?: number }) {
  const [all, setAll] = useState(false); const xs = all ? items : items.slice(0, max); if (!items.length) return null;
  return <div className="alerts" role="status">{xs.map((a) => <div key={a.id} className={'alert ' + a.sev}><Icon n="alert" s={18} /><div><b>{WORD[a.sev]}:</b> {a.msg}{a.why && <small>{a.why}</small>}</div>{a.go && <button type="button" onClick={() => go(a.go === 'list' ? 'emergency' : 'em-' + a.go)}>{a.go === 'list' ? 'Pathways' : 'Pathway'}</button>}</div>)}{items.length > max && <button type="button" className="lnk" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show ${items.length - max} more`}</button>}</div>;
}
export const Bullets = ({ t, xs, cls = '' }: { t: string; xs: string[]; cls?: string }) => xs.filter(Boolean).length ? <div className={'bul ' + cls}><b>{t}</b><ul>{xs.filter(Boolean).map((x, i) => <li key={i}>{x}</li>)}</ul></div> : null;
export const Row = ({ icon, t, s, to, onClick }: { icon: string; t: string; s?: string; to?: string; onClick?: () => void }) => <button type="button" className="row" onClick={onClick ?? (() => go(to!))}><i><Icon n={icon} /></i><span><b>{t}</b>{s && <small>{s}</small>}</span><Icon n="next" s={18} /></button>;
export async function copyText(t: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* fall through */ }
  try { const a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.focus(); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } catch { return false; }
}
