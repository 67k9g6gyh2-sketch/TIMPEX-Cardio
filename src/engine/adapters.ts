/**
 * Integration adapters for TIMPEX One. INTERFACES ONLY: no integration has been implemented or tested.
 * Shapes follow the TIMPEX One contract (measured time kept apart from entry time; no identifiers cross modules).
 */
import type { Encounter, Measurement } from './types.ts';
import { latest } from './measures.ts';

export type SourceModule = 'timpex-cardio' | 'timpex-gas-vent' | 'timpex-drips';
export interface SharedValue { code: string; value: number; unit: string; measuredAt: string; sourceModule: SourceModule; verification: 'unverified' | 'verified'; encounterId: string }
export interface GasVentIn { sharedValues: SharedValue[] }
export interface DripIn { drug: string; concentration: string; rateMlPerH: number; dose: number; doseUnit: string; running: boolean; at: string; encounterId: string }

/** Values older than this are never offered to another module. */
export const MAX_AGE_MIN = 60;
/** Cardio -> Gas & Vent: only fresh, unit-labelled values; each must be re-confirmed by the receiving module. */
export function exportForGasVent(enc: Encounter, nowMs = Date.now()): SharedValue[] {
  return ['spo2', 'fio2', 'rr', 'sbp', 'dbp'].map((c) => latest(enc, c)).filter((m): m is Measurement => !!m && nowMs - Date.parse(m.at) <= MAX_AGE_MIN * 60e3)
    .map((m) => ({ code: m.code, value: m.value, unit: m.unit, measuredAt: m.at, sourceModule: 'timpex-cardio', verification: 'unverified', encounterId: enc.id }));
}
/** Refuses values from another encounter, so data can never cross patients. */
export function acceptShared(enc: Encounter, v: SharedValue, nowMs = Date.now()): { ok: true } | { ok: false; reason: string } {
  if (v.encounterId !== enc.id) return { ok: false, reason: 'Value belongs to a different encounter.' };
  const age = nowMs - Date.parse(v.measuredAt);
  if (!Number.isFinite(age) || age < -300e3) return { ok: false, reason: 'Value has no valid time.' };
  if (age > MAX_AGE_MIN * 60e3) return { ok: false, reason: `Value is older than ${MAX_AGE_MIN} minutes.` };
  return { ok: true };
}
