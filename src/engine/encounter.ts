import { SCHEMA_VERSION, type Echo, type Ecg, type Encounter, type Tri } from './types.ts';
import { uid } from './measures.ts';

export function newEncounter(alias = '', demo = false): Encounter {
  const now = new Date().toISOString();
  return {
    schema: SCHEMA_VERSION, id: uid('e'), alias, demo, createdAt: now, updatedAt: now, location: '',
    complaints: [], cc: '', hpi: '', opqrst: {}, allergies: '', meds: '', o2: '',
    findings: {}, otherFindings: '', measurements: [], ecgs: [], echos: [],
    dx: { items: [], other: '' }, dismissed: [], calc: {}, scores: [], mgmt: '', pending: '', plan: '', events: [], overrides: {}, planSel: [], scoreOff: [],
  };
}
/** Choosing the state that is already selected clears it back to "not assessed". */
export function setFinding(enc: Encounter, id: string, s: Tri | null): Encounter {
  const findings = { ...enc.findings };
  if (s === null || findings[id]?.s === s) delete findings[id];
  else findings[id] = { s, at: new Date().toISOString() };
  return { ...enc, findings };
}
export const newEcg = (): Ecg => ({ id: uid('g'), at: new Date().toISOString(), speed: 25, calib: '', quality: '', leads: {} });
export const newEcho = (): Echo => ({ id: uid('h'), at: new Date().toISOString(), kind: 'formal' });
export const is = (enc: Encounter, id: string): boolean => enc.findings[id]?.s === 'present';
export const not = (enc: Encounter, id: string): boolean => enc.findings[id]?.s === 'absent';
export const any = (enc: Encounter, ids: string[]): string[] => ids.filter((i) => is(enc, i));
const byTime = <T extends { at: string }>(xs: T[]): T[] => [...xs].reverse().sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
export const lastEcg = (enc: Encounter): Ecg | undefined => byTime(enc.ecgs)[0];
export const lastEcho = (enc: Encounter): Echo | undefined => byTime(enc.echos)[0];
export const echosByTime = (enc: Encounter): Echo[] => byTime(enc.echos);
export const ecgsByTime = (enc: Encounter): Ecg[] => byTime(enc.ecgs);
export function lvefNow(enc: Encounter): { value: number; echo: Echo } | undefined {
  const e = byTime(enc.echos).find((x) => x.lvef !== undefined);
  return e ? { value: e.lvef as number, echo: e } : undefined;
}
/** Lowest LVEF recorded on an echo that is OLDER than the current one. */
export function lvefPriorLowest(enc: Encounter): number | undefined {
  const xs = byTime(enc.echos).filter((x) => x.lvef !== undefined);
  const older = xs.slice(1).map((x) => x.lvef as number);
  return older.length ? Math.min(...older) : undefined;
}
