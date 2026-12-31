/**
 * Every threshold of the alert rules, in one place. A rule fires when the
 * figure is reached. Nothing else decides: no learning, no hidden score.
 */
export const ALERT_LIMITS = {
  /** One device, this many people, within this many minutes. */
  burstPeople: 3,
  burstMinutes: 10,
  /** One device, two people or more, on this many days each in a month. */
  regularPeople: 2,
  regularDays: 3,
  /** Faster than this in a straight line between two branches is not a trip. */
  travelKmPerHour: 110,
  /** Closer branches are never compared: a position is only approximate. */
  travelMinKm: 3,
  /** Punches typed by one manager for one person, on this many days in a month. */
  typedDays: 5,
  /** A manager typing their own punches is always shown. */
  typedOwnPunches: 1,
  /** Two entries, or two exits, closer than this cannot both be right. */
  repeatHours: 8,
  /** An exit is matched with an entry at most this old. */
  presenceSearchHours: 36,
  /** A longer presence is shown. */
  longPresenceHours: 16,
  /** Same entry minute and same exit minute, on this many days in a month. */
  sameMinuteDays: 8,
  /** Refused scans of one person in one day. */
  refusedScans: 5,
} as const;

/** Refusals that say something. A double tap or a scan out of hours does not. */
export const ALERT_REFUSALS = [
  'expired',
  'replayed',
  'disabled',
  'wrong_branch',
  'invalid_token',
  'employee_inactive',
] as const;

export const ALERT_SEVERITIES = ['first', 'check', 'info'] as const;
export type AlertSeverity = (typeof ALERT_SEVERITIES)[number];

/** The order of reading depends on the rule only, never on the person. */
export const ALERT_RULES = {
  device_burst: 'first',
  two_branches: 'first',
  typed_own: 'first',
  device_regular: 'check',
  typed_many: 'check',
  impossible_order: 'check',
  long_presence: 'check',
  same_minute: 'info',
  refused_scans: 'info',
} as const satisfies Record<string, AlertSeverity>;
export type AlertRule = keyof typeof ALERT_RULES;
