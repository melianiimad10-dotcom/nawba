import type { AlertRule } from './limits';

export interface AlertPunch {
  id: string;
  employeeId: string;
  branchId: string;
  type: string;
  source: string;
  /** Milliseconds since 1970. */
  at: number;
  recordedAt: number;
  /** Account that typed it by hand, and that account's employee. */
  typedBy: string | null;
  typedByEmployee: string | null;
  /** Keyed digest of the browser's mark, when there is one. */
  device: string | null;
}

export interface AlertRefusal {
  id: string;
  employeeId: string;
  /** Branch of the code scanned, when the code was readable. */
  branchId: string | null;
  homeBranchId: string;
  result: string;
  at: number;
  recordedAt: number;
}

export interface AlertPlace {
  latitude: number | null;
  longitude: number | null;
}

export interface AlertInput {
  timezone: string;
  punches: AlertPunch[];
  refusals: AlertRefusal[];
  places: Map<string, AlertPlace>;
}

/** The figures a sentence is built from. */
export interface AlertFacts {
  people?: number;
  count?: number;
  days?: number;
  times?: number;
  hours?: number;
  km?: number;
  minutes?: number;
  /** Instants, in milliseconds. */
  from?: number;
  to?: number;
  /** Local clock times, HH:MM. */
  entry?: string;
  exit?: string;
}

export interface FoundAlert {
  /**
   * Same facts, same identity, whatever period is displayed. Monthly rules use
   * the month; the others use the records they point at.
   */
  identity: string;
  rule: AlertRule;
  facts: AlertFacts;
  /** The people the question is about. */
  people: string[];
  branchIds: string[];
  punches: AlertPunch[];
  refusals: AlertRefusal[];
  /** Identity of a broader alert that already says it. */
  coveredBy?: string;
}
