import type { HrRecord } from '@prisma/client';
import type { MyDataPayslip, PayslipRecord } from '@nawba/shared';
import { readSnapshot } from '../payroll/payroll.common';
import {
  day,
  iso,
  readRows,
  type Db,
  type Owner,
  type PartRows,
  type People,
} from './my-data.reader';

type Row = Record<string, unknown>;

/**
 * Payslips with every version. Nawba does not show a draft to the employee:
 * it is listed here, but its amounts are withheld.
 */
export function readPayslips(
  db: Db,
  { organizationId, employeeId }: Owner,
  people: People,
): Promise<PartRows<MyDataPayslip>> {
  const where = { organizationId, employeeId };
  return readRows(
    () => db.payrollSlip.count({ where }),
    (batch) =>
      db.payrollSlip.findMany({
        where,
        ...batch,
        orderBy: [{ month: 'desc' }, { id: 'desc' }],
        include: { revisions: { orderBy: { revision: 'asc' } } },
      }),
    async (rows) => {
      const who = await people.load(
        rows.flatMap((row) => [
          row.preparedBy,
          row.approvedBy,
          row.paidBy,
          ...row.revisions.map(({ actorUserId }) => actorUserId),
        ]),
      );
      return rows.map((row) => {
        const draft = row.status === 'draft';
        return {
          month: row.month,
          status: row.status as PayslipRecord['status'],
          version: row.revision,
          reference: row.reference,
          preparedBy: who(row.preparedBy),
          approvedBy: who(row.approvedBy),
          approvedAt: iso(row.approvedAt),
          paidBy: who(row.paidBy),
          paidAt: iso(row.paidAt),
          versions: draft
            ? []
            : row.revisions.map((version) => ({
                version: version.revision,
                status: version.status as PayslipRecord['status'],
                recordedAt: version.createdAt.toISOString(),
                recordedBy: who(version.actorUserId),
                content: readSnapshot(version.snapshot),
              })),
          withheld: draft ? ['versions'] : [],
        };
      });
    },
  );
}

const HR_TEXTS = ['title', 'detail', 'notes', 'steps'] as const;

/** Texts that are filled in: the employee learns that they exist. */
function hiddenTexts(record: HrRecord): string[] {
  return HR_TEXTS.filter((field) => {
    const value = record[field];
    return Array.isArray(value) || typeof value === 'string' ? value.length > 0 : true;
  });
}

/**
 * Only HR and administrators can open the HR file in Nawba. The copy does not
 * change that: it says what exists and which texts are not shown.
 */
export function readHrRecords(
  db: Db,
  { organizationId, employeeId }: Owner,
): Promise<PartRows<Row>> {
  const where = { organizationId, employeeId };
  return readRows(
    () => db.hrRecord.count({ where }),
    (batch) =>
      db.hrRecord.findMany({
        where,
        ...batch,
        orderBy: [{ start: 'desc' }, { id: 'desc' }],
      }),
    (rows) =>
      rows.map((row) => ({
        kind: row.kind,
        stage: row.stage,
        start: day(row.start),
        due: day(row.due),
        archived: row.archived,
        version: row.revision,
        updatedAt: iso(row.updatedAt),
        withheld: hiddenTexts(row),
      })),
  );
}
