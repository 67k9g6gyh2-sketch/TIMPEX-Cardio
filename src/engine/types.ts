/** TIMPEX Cardio shared data model. No UI, storage or network imports are allowed in src/engine. */
export const SCHEMA_VERSION = 1;
export const APP_VERSION = '1.2.0';
export const CONTENT_VERSION = '2026-12-09';

/** A finding that has no entry in `Encounter.findings` is NOT ASSESSED. It is never treated as absent. */
export type Tri = 'present' | 'absent' | 'unknown';
export type Sex = 'male' | 'female';
export type Source = 'measured' | 'estimated' | 'calculated' | 'imported' | 'reported';

export interface Finding { s: Tri; at: string }

export interface Measurement {
  id: string; code: string; value: number; unit: string;
  /** Time the value applies to (not the time it was typed). */
  at: string;
  source: Source;
  validity: 'ok' | 'uncommon';
  /** Troponin only. */
  assay?: string; url99?: number;
  note?: string;
}

export const LEADS = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V3R', 'V4R', 'V7', 'V8', 'V9'] as const;
export type Lead = (typeof LEADS)[number];
export type LeadTag = 'STE' | 'STD' | 'TWI' | 'HYP' | 'Q' | 'OTH' | 'NONE';
export interface LeadObs { tags: LeadTag[]; /** ST deviation in mm at the J point: + elevation, - depression */ st?: number }

export interface Ecg {
  id: string; at: string;
  speed: 25 | 50; calib: '5' | '10' | '20' | ''; quality: '' | 'good' | 'limited';
  rate?: number; regular?: 'regular' | 'irregular'; rhythm?: string; axis?: string;
  pr?: number; qrs?: number; qt?: number;
  conduction?: 'none' | 'LBBB' | 'RBBB' | 'IVCD' | 'paced'; lvh?: Tri;
  pwave?: string; rwp?: string; sv1?: number; rv56?: number; ravl?: number; sv3?: number;
  leads: Partial<Record<Lead, LeadObs>>; note?: string;
  /** 'photo' = values proposed by the photo reader and then confirmed by the physician. The photo itself is never kept. */
  src?: 'photo'; axisDeg?: number; unread?: Lead[]; amp?: Partial<Record<Lead, Amp>>;
  p?: 'before each QRS' | 'not found' | 'inconsistent' | 'unclear'; pNeg?: boolean; premature?: number; pause?: boolean; qrsUnsure?: boolean;
}
/** Wave heights in mm (1 mm = 0.1 mV); negative is below the baseline. */
export interface Amp { q: number; qms: number; r: number; s: number; r2: number; t: number; tneg: number; st: number; st60: number }

export interface Echo {
  id: string; at: string; kind: 'formal' | 'pocus';
  lvef?: number; lvefMethod?: string; lvefEstimated?: boolean;
  wallMotion?: string; rvFunction?: '' | 'normal' | 'reduced'; chambers?: string; valves?: string;
  effusion?: '' | 'none' | 'small' | 'moderate' | 'large'; raCollapse?: Tri; rvCollapse?: Tri; note?: string;
}

export type Certainty = 'confirmed' | 'probable' | 'suspected' | 'pending' | 'differential' | 'excluded';
export type Component = 'etiologic' | 'anatomic' | 'physiologic' | 'rhythm' | 'precipitant' | 'complication';

export interface DxItem {
  code: string; certainty: Certainty;
  severity?: string; location?: string; measure?: string;
  source?: 'echo' | 'pocus' | 'ecg' | 'imaging' | 'prior' | 'clinical';
  miClass?: 'primary' | 'secondary' | 'procedure' | 'undetermined';
  text?: string;
}
export interface DxState {
  items: DxItem[];
  nyhaBaseline?: string; nyhaCurrent?: string; stage?: string; phenotype?: string;
  profile?: string; killip?: string; scai?: string; temporal?: string;
  troponinDynamic?: Tri;
  other: string;
  edited?: string;
}

export interface SavedScore { calcId: string; text: string; at: string }
export interface PathEvent { path: string; label: string; at: string }

export interface Encounter {
  schema: number; id: string; alias: string; demo: boolean;
  createdAt: string; updatedAt: string;
  age?: number; sex?: Sex; heightCm?: number; weightKg?: number; weightSource?: Source; location: string;
  stability?: 'stable' | 'unstable';
  complaints: string[]; cc: string; hpi: string; onsetAt?: string; opqrst: Record<string, string>;
  allergies: string; meds: string; o2: string;
  findings: Record<string, Finding>; otherFindings: string;
  measurements: Measurement[]; ecgs: Ecg[]; echos: Echo[];
  dx: DxState; dismissed: string[];
  calc: Record<string, Record<string, string>>; scores: SavedScore[];
  mgmt: string; pending: string; plan: string;
  events: PathEvent[];
  overrides: Record<string, string>;
  /** Ticked plan items, scores left out of reports, and whether PCI can be reached within 120 minutes. */
  planSel: string[]; scoreOff: string[]; pci?: 'yes' | 'no';
}

export type HfFramework = 'aha2022' | 'esc2026';
export type AfFramework = 'acc2023' | 'esc2024';
export interface Settings {
  theme: 'auto' | 'light' | 'dark'; hf: HfFramework; af: AfFramework;
  greeting: string; closing: string; signature: string; institution: string; viberBold: boolean;
  persist: boolean; retentionH: number; acknowledged: boolean; doses: boolean; units: Record<string, string>; hintOff: boolean;
}
export const DEFAULT_SETTINGS: Settings = {
  theme: 'auto', hf: 'aha2022', af: 'acc2023', greeting: '', closing: 'Thank you, Doctors.', signature: '', institution: '',
  viberBold: true, persist: true, retentionH: 72, acknowledged: false, doses: false, units: {}, hintOff: false,
};

export type Severity = 'critical' | 'warning' | 'advisory';
export interface Alert { id: string; sev: Severity; msg: string; why?: string; go?: string; ref?: string }
