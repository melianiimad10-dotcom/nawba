import type { Prisma } from '@prisma/client';
import {
  ALERT_RULES,
  type AlertDto,
  type AlertPunch,
  type AlertRecordDto,
  type AlertRefusal,
  type AlertReviewDto,
  type FoundAlert,
  type MyAlertDto,
} from '@nawba/shared';
import type { AuthUser } from '../common/auth/auth-user';
import { reviewBlock } from './alerts.access';

/** Records listed under one alert. The count is always given in full. */
const MAX_LISTED_RECORDS = 40;

export type ReviewRow = Prisma.AlertReviewGetPayload<{
  include: { user: { select: { fullName: true } } };
}>;
/** A computed alert with its digest and its conclusion, if any. */
export interface KeyedAlert extends FoundAlert {
  key: string;
  review?: ReviewRow;
}
export interface Names {
  branches: Map<string, string>;
  people: Map<string, string>;
  accounts: Map<string, string>;
}

type AnyRecord = AlertPunch | AlertRefusal;
const isPunch = (record: AnyRecord): record is AlertPunch => 'type' in record;
export const recordsOf = (alert: FoundAlert): AnyRecord[] =>
  [...alert.punches, ...alert.refusals].sort((a, b) => a.at - b.at);

/** Without `names.people`, the record carries nobody's name. */
function toRecord(record: AnyRecord, names: Partial<Names>): AlertRecordDto {
  const punch = isPunch(record);
  const typedBy = punch ? record.typedBy : null;
  return {
    id: record.id,
    kind: punch ? 'punch' : 'refused',
    what: punch ? record.type : record.result,
    source: punch ? record.source : null,
    at: new Date(record.at).toISOString(),
    personName: names.people?.get(record.employeeId) ?? null,
    branchName: record.branchId ? (names.branches?.get(record.branchId) ?? null) : null,
    typed: typedBy !== null,
    typedByName: typedBy ? (names.accounts?.get(typedBy) ?? null) : null,
  };
}

function toReview(alert: KeyedAlert, named: boolean): AlertReviewDto | null {
  const { review } = alert;
  if (!review) return null;
  const since = review.createdAt.getTime();
  return {
    verdict: review.verdict,
    note: review.note,
    at: review.createdAt.toISOString(),
    byName: named ? review.user.fullName : null,
    newRecords: recordsOf(alert).filter(({ recordedAt }) => recordedAt > since).length,
  };
}

function base(alert: KeyedAlert, records: AnyRecord[], names: Partial<Names>) {
  return {
    key: alert.key,
    rule: alert.rule,
    severity: ALERT_RULES[alert.rule],
    facts: alert.facts,
    lastAt: new Date(records[records.length - 1].at).toISOString(),
    records: records.slice(-MAX_LISTED_RECORDS).map((record) => toRecord(record, names)),
    recordCount: records.length,
  };
}

/** What a manager reads. */
export function toAlertDto(alert: KeyedAlert, names: Names, user: AuthUser): AlertDto {
  return {
    ...base(alert, recordsOf(alert), names),
    review: toReview(alert, true),
    people: alert.people.map((id) => names.people.get(id) ?? '').sort(),
    blocked: reviewBlock(alert, user),
  };
}

/** What the person concerned reads: their own records, and nobody's name. */
export function toMyAlertDto(
  alert: KeyedAlert,
  branches: Names['branches'],
  employeeId: string,
): MyAlertDto {
  const own = recordsOf(alert).filter((record) => record.employeeId === employeeId);
  return {
    ...base(alert, own, { branches }),
    review: toReview(alert, false),
    others: alert.people.length - 1,
  };
}
