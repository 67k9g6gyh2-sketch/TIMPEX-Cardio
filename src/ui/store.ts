/** Application state. The ONLY file that touches browser storage. */
import { useSyncExternalStore } from 'react';
import { DEFAULT_SETTINGS, SCHEMA_VERSION, type Encounter, type Settings } from '../engine/types.ts';
import { newEncounter } from '../engine/encounter.ts';

const KEY = 'timpex-cardio:v1';
/** The preview build never writes patient data to storage. */
export const PREVIEW = typeof __PREVIEW__ !== 'undefined' && __PREVIEW__;
export interface State { encs: Encounter[]; cur: string | null; set: Settings; toast: string | null; drafts: Record<string, string>; ask: { title: string; text: string; yes: string; danger?: boolean; go: () => void } | null; route: string; storageError: boolean }

function load(): Pick<State, 'encs' | 'cur' | 'set' | 'storageError'> {
  const blank = { encs: [] as Encounter[], cur: null, set: { ...DEFAULT_SETTINGS, persist: !PREVIEW }, storageError: false };
  if (PREVIEW) return blank;
  try {
    const raw = localStorage.getItem(KEY); if (!raw) return blank;
    const j = JSON.parse(raw) as { schema: number; encs: Encounter[]; cur: string | null; set: Settings };
    const set = { ...DEFAULT_SETTINGS, ...j.set };
    if (j.schema !== SCHEMA_VERSION) return { ...blank, set };
    const base = newEncounter();
    const keep = (j.encs ?? []).filter((e) => e && e.schema === SCHEMA_VERSION && Date.now() - Date.parse(e.updatedAt) < set.retentionH * 36e5).map((e) => ({ ...base, ...e, dx: { ...base.dx, ...e.dx } }));
    return { encs: keep, cur: keep.some((e) => e.id === j.cur) ? j.cur : null, set, storageError: false };
  } catch { return { ...blank, storageError: true }; }
}
const routeNow = () => (typeof location !== 'undefined' && /^#[a-z0-9-]+$/i.test(location.hash) ? location.hash.slice(1) : 'home');
let state: State = { ...load(), toast: null, drafts: {}, ask: null, route: routeNow() };
const subs = new Set<() => void>(); let timer: ReturnType<typeof setTimeout> | undefined;
function save(): void {
  if (PREVIEW) return;
  try { localStorage.setItem(KEY, JSON.stringify({ schema: SCHEMA_VERSION, encs: state.set.persist ? state.encs : [], cur: state.set.persist ? state.cur : null, set: state.set })); if (state.storageError) patch({ storageError: false }); }
  catch { if (!state.storageError) patch({ storageError: true }); }
}
export function patch(p: Partial<State>): void { state = { ...state, ...p }; subs.forEach((f) => f()); if ('encs' in p || 'cur' in p || 'set' in p) { clearTimeout(timer); timer = setTimeout(save, 250); } }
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
let tt: ReturnType<typeof setTimeout> | undefined;
export function toast(t: string): void { patch({ toast: t }); clearTimeout(tt); tt = setTimeout(() => patch({ toast: null }), 2600); }
export function go(route: string): void { if (location.hash === '#' + route) return; location.hash = route; }
export function confirmThen(title: string, text: string, yes: string, fn: () => void, danger = false): void { patch({ ask: { title, text, yes, danger, go: fn } }); }
export function ensure(): Encounter { let c = current(); if (!c) { c = newEncounter(''); start(c); } return c; }
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => { patch({ route: routeNow(), ask: null }); window.scrollTo(0, 0); });
  window.addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
}
