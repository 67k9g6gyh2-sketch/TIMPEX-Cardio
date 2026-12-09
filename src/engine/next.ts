/** The single most useful next step, from what is still missing. */
import { criticalFlags } from './safety.ts';
import { latest } from './measures.ts';
import type { Encounter } from './types.ts';
export interface Step { label: string; route: string; why: string }
export const FLOW: { id: string; label: string; done: (e: Encounter) => boolean }[] = [
  { id: 'rapid', label: 'Assess', done: (e) => e.complaints.length > 0 && !!latest(e, 'sbp') },
  { id: 'ecg', label: 'ECG', done: (e) => e.ecgs.length > 0 },
  { id: 'labs', label: 'Labs', done: (e) => ['trop', 'cr', 'k', 'hb', 'ntprobnp', 'bnp', 'lactate'].some((c) => latest(e, c)) },
  { id: 'echo', label: 'Echo', done: (e) => e.echos.length > 0 },
  { id: 'dx', label: 'Diagnosis', done: (e) => e.dx.items.length > 0 },
  { id: 'plan', label: 'Plan', done: (e) => e.planSel.length > 0 || !!e.plan.trim() },
  { id: 'reports', label: 'Endorse', done: () => false },
];
export function nextStep(e: Encounter): Step {
  const f = criticalFlags(e).find((x) => x.sev === 'critical'); const seen = e.events.length > 0;
  if (f && !seen && !e.dx.items.length) return { label: 'Open the emergency pathway', route: f.go && f.go !== 'list' ? 'em-' + f.go : 'emergency', why: f.msg };
  if (!e.complaints.length && !e.cc.trim()) return { label: 'Choose the presenting problem', route: 'rapid', why: 'Opens the right questions' };
  if (!latest(e, 'sbp')) return { label: 'Enter vital signs', route: 'rapid', why: 'No blood pressure yet' };
  if (!e.ecgs.length) return { label: 'Record the ECG', route: 'ecg', why: 'No ECG yet' };
  if (e.complaints.includes('chestpain') && !latest(e, 'trop')) return { label: 'Add troponin', route: 'labs', why: 'Chest pain without a troponin' };
  if (!e.dx.items.length) return { label: 'Build the diagnosis', route: 'dx', why: 'Suggestions are ready to review' };
  if (!e.planSel.length && !e.plan.trim()) return { label: 'Review the plan', route: 'plan', why: 'Proposed management is ready' };
  return { label: 'Endorse', route: 'reports', why: 'Copy the message' };
}
