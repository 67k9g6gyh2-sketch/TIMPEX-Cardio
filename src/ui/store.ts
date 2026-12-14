/** Application state. The ONLY file that touches browser storage. */
import { useSyncExternalStore } from 'react';
import { DEFAULT_SETTINGS, SCHEMA_VERSION, type Encounter, type Settings } from '../engine/types.ts';
import { newEncounter } from '../engine/encounter.ts';
import { repair } from '../engine/repair.ts';
import { makeMeasurement, measDef } from '../engine/measures.ts';

const KEY = 'timpex-cardio:v1';
/** The preview build never writes patient data to storage. */
export const PREVIEW = typeof __PREVIEW__ !== 'undefined' && __PREVIEW__;
export interface State { damaged?: boolean; encs: Encounter[]; cur: string | null; set: Settings; toast: string | null; drafts: Record<string, string>; ask: { title: string; text: string; yes: string; danger?: boolean; go: () => void } | null; route: string; storageError: boolean }

function load(): Pick<State, 'encs' | 'cur' | 'set' | 'storageError' | 'damaged'> {
  const blank = { encs: [] as Encounter[], cur: null, set: { ...DEFAULT_SETTINGS, persist: !PREVIEW }, storageError: false };
  if (PREVIEW) return blank;
  try {
    const raw = localStorage.getItem(KEY); if (!raw) return blank;
    const j = JSON.parse(raw) as { schema: number; encs: Encounter[]; cur: string | null; set: Settings };
    const set = { ...DEFAULT_SETTINGS, ...j.set };
    if (j.schema !== SCHEMA_VERSION) return { ...blank, set };
    const base = newEncounter();
    void base; const all = Array.isArray(j.encs) ? j.encs : []; const fixed = all.filter((e) => e && e.schema === SCHEMA_VERSION).map(repair); const keep = fixed.filter((e): e is Encounter => !!e && Date.now() - Date.parse(e.updatedAt) < set.retentionH * 36e5);
    return { encs: keep, cur: keep.some((e) => e.id === j.cur) ? j.cur : null, set, storageError: false, damaged: fixed.some((e) => !e) || !Array.isArray(j.encs) };
  } catch {
    // Keep the unreadable copy instead of overwriting it on the next save.
    try { const raw = localStorage.getItem(KEY); if (raw && !localStorage.getItem(KEY + ':damaged')) localStorage.setItem(KEY + ':damaged', raw); } catch { /* storage unavailable */ }
    return { ...blank, damaged: true };
  }
}
const routeNow = () => (typeof location !== 'undefined' && /^#[a-z0-9-]+$/i.test(location.hash) ? location.hash.slice(1) : 'home');
let state: State = { ...load(), toast: null, drafts: {}, ask: null, route: routeNow() };
const subs = new Set<() => void>(); let timer: ReturnType<typeof setTimeout> | undefined;
/** Only a tab that changed something writes, and an idle tab picks up what another tab saved, so two open tabs cannot erase each other's patients. */
let dirty = false;
function save(): void {
  if (PREVIEW || !dirty) return; dirty = false;
  try { localStorage.setItem(KEY, JSON.stringify({ schema: SCHEMA_VERSION, encs: state.set.persist ? state.encs : [], cur: state.set.persist ? state.cur : null, set: state.set })); if (state.storageError) patch({ storageError: false }); }
  catch { if (!state.storageError) patch({ storageError: true }); }
}
export function patch(p: Partial<State>): void { state = { ...state, ...p }; subs.forEach((f) => f()); if ('encs' in p || 'cur' in p || 'set' in p) { dirty = true; clearTimeout(timer); timer = setTimeout(save, 250); } }
export const get = (): State => state;
export function useStore(): State { return useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, get); }
export const current = (s: State = state): Encounter | undefined => s.encs.find((e) => e.id === s.cur);
export function update(fn: (e: Encounter) => Encounter): void { const c = current(); if (!c) return; const n = { ...fn(c), updatedAt: new Date().toISOString() }; patch({ encs: state.encs.map((e) => (e.id === c.id ? n : e)) }); }
export function start(e: Encounter): void { patch({ encs: [e, ...state.encs], cur: e.id, drafts: {} }); }
export function switchTo(id: string): void { patch({ cur: id, drafts: {} }); }
export function remove(id: string): void { patch({ encs: state.encs.filter((e) => e.id !== id), cur: state.cur === id ? null : state.cur, drafts: {} }); }
export function wipe(): void { try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ } patch({ encs: [], cur: null, drafts: {} }); }
export function setSettings(p: Partial<Settings>): void { patch({ set: { ...state.set, ...p } }); }
export const draft = (k: string, v: string): void => patch({ drafts: { ...state.drafts, [k]: v } });
/** Saves every valid typed value (v: vital sign, l: lab). Invalid text stays in its box with the reason. Returns messages to show. */
export function commit(kind: 'v' | 'l'): string[] {
  const c = current(); if (!c) return []; const pre = `${kind}:${c.id}:`; const at = state.drafts[`${kind}at:${c.id}`] || new Date().toISOString(); const dr = { ...state.drafts }, ok: Encounter['measurements'] = [], msgs: string[] = [];
  for (const [k, raw] of Object.entries(state.drafts)) {
    if (!k.startsWith(pre) || !raw.trim()) continue; const code = k.slice(pre.length); const us = measDef(code).units; const unit = us.length === 1 ? us[0]! : state.set.units[code];
    if (unit === undefined) { msgs.push(`${measDef(code).short}: choose the unit.`); continue; }
    const url = (state.drafts[`lurl:${c.id}`] ?? '').trim(); const u = url ? Number(url) : undefined;
    if (code === 'trop' && u !== undefined && !(u > 0)) { msgs.push('99th percentile must be a number above 0.'); continue; }
    const r = makeMeasurement(code, raw, unit, at, 'measured', code === 'trop' ? { assay: (state.drafts[`lassay:${c.id}`] ?? '').trim() || undefined, url99: u } : {});
    if (r.m) { ok.push(r.m); delete dr[k]; if (r.note) msgs.push(r.note); } else msgs.push(r.error!);
  }
  if (ok.length) { delete dr[`${kind}at:${c.id}`]; patch({ drafts: dr }); update((x) => ({ ...x, measurements: [...x.measurements, ...ok] })); toast(`${ok.length} value${ok.length > 1 ? 's' : ''} saved`); }
  return msgs;
}
let tt: ReturnType<typeof setTimeout> | undefined;
export function toast(t: string): void { patch({ toast: t }); clearTimeout(tt); tt = setTimeout(() => patch({ toast: null }), 2600); }
export function go(route: string): void { if (location.hash === '#' + route) return; location.hash = route; }
export function confirmThen(title: string, text: string, yes: string, fn: () => void, danger = false): void { patch({ ask: { title, text, yes, danger, go: fn } }); }
export function ensure(): Encounter { let c = current(); if (!c) { c = newEncounter(''); start(c); } return c; }
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => { commit('v'); commit('l'); patch({ route: routeNow(), ask: null }); window.scrollTo(0, 0); });
  window.addEventListener('storage', (ev) => { if (ev.key !== KEY || PREVIEW || dirty) return; const n = load(); if (n.storageError) return; state = { ...state, encs: n.encs, set: n.set, cur: n.encs.some((e) => e.id === state.cur) ? state.cur : n.cur }; subs.forEach((f) => f()); });
  window.addEventListener('pagehide', () => { commit('v'); commit('l'); save(); }); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
}
