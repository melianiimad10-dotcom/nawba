import type { PrismaService } from '../src/prisma/prisma.service';
type Auth = { Authorization: string };
type Account = { id: string; email: string; auth: Auth };
type Company = { organizationId: string; branchId: string; manager: Account };
type Side = { employee: { id: string }; user: Account; mark: string };

/** One row in each table about a person; their texts contain `mark`. */
export async function fill(prisma: PrismaService, ours: Company, { employee, user, mark }: Side) {
  const scope = { organizationId: ours.organizationId, branchId: ours.branchId };
  const base = { ...scope, employeeId: employee.id };
  const decided = {
    status: 'approved' as const,
    requestedByUserId: user.id,
    decidedByUserId: ours.manager.id,
    decisionNote: `note ${mark}`,
    decidedAt: new Date(),
  };
  const date = new Date('2026-11-02');
  await prisma.attendanceEvent.create({
    data: {
      ...base,
      type: 'check_in',
      occurredAt: new Date('2026-11-02T08:00:00Z'),
      reason: `event ${mark}`,
      createdByUserId: ours.manager.id,
    },
  });
  await prisma.attendanceSession.create({ data: { ...base, date, status: 'present' } });
  await prisma.attendanceQrScan.create({
    data: { ...base, result: 'expired', clientRequestId: `request-${mark}` },
  });
  await prisma.attendanceAdjustment.create({
    data: { ...base, ...decided, type: 'check_out', occurredAt: date, reason: `fix ${mark}` },
  });
  const leaveType = await prisma.leaveType.create({
    data: { organizationId: ours.organizationId, code: mark.slice(0, 30), name: 'Annual' },
  });
  const balance = { organizationId: ours.organizationId, employeeId: employee.id };
  await prisma.leaveBalance.create({
    data: { ...balance, leaveTypeId: leaveType.id, year: 2026 },
  });
  const leave = await prisma.leaveRequest.create({
    data: {
      ...base,
      ...decided,
      leaveTypeId: leaveType.id,
      startDate: date,
      endDate: date,
      days: 1,
      reason: `leave ${mark}`,
    },
  });
  await prisma.overtimeRequest.create({
    data: { ...base, ...decided, date, minutes: 60, reason: `extra ${mark}` },
  });
  const shift = await prisma.shift.create({
    data: { ...scope, name: `Shift ${mark}`, startMinute: 480, endMinute: 960, effectiveFrom: date },
  });
  await prisma.shiftAssignment.create({
    data: { ...base, shiftId: shift.id, effectiveFrom: date },
  });
  await fillRecords(prisma, ours, { employee, user, mark }, leave.id);
}

async function fillRecords(
  prisma: PrismaService,
  ours: Company,
  { employee, user, mark }: Side,
  leaveId: string,
) {
  const { organizationId, branchId, manager } = ours;
  const mine = { organizationId, employeeId: employee.id };
  const snapshot = { name: `Slip ${mark}`, gross: 6_000_000, net: 4_500_000 };
  const slip = { ...mine, snapshot, preparedBy: manager.id };
  const issued = await prisma.payrollSlip.create({ data: { ...slip, month: '2026-10' } });
  await prisma.payrollSlip.update({
    where: { id: issued.id },
    data: { status: 'approved', revision: 2, approvedBy: manager.id, approvedAt: new Date() },
  });
  const hidden = { name: `Draft ${mark}`, gross: 7_777_777, net: 7_777_777 };
  await prisma.payrollSlip.create({ data: { ...slip, snapshot: hidden, month: '2026-11' } });
  await prisma.hrRecord.create({
    data: {
      ...mine,
      kind: 'review',
      title: `hidden-title ${mark}`,
      detail: `hidden-detail ${mark}`,
      notes: `hidden-notes ${mark}`,
      steps: [{ text: `hidden-step ${mark}`, done: false }],
      stage: 'planned',
      start: new Date('2026-06-01'),
    },
  });
  await prisma.notification.create({
    data: {
      organizationId,
      userId: user.id,
      kind: 'leave.approved',
      data: { note: `note ${mark}`, employeeName: `Someone ${mark}` },
    },
  });
  await prisma.passwordResetToken.create({
    data: { userId: user.id, tokenHash: `token-hash ${mark}`, expiresAt: new Date() },
  });
  await prisma.employeeFileView.create({
    data: { ...mine, userId: manager.id, viewerRole: 'hr_manager', section: 'hr' },
  });
  const camera = await prisma.camera.create({
    data: {
      organizationId,
      branchId,
      name: `Door ${mark}`,
      zone: 'entrance',
      source: 'rtsp',
      encryptedUrl: 'sealed-url',
    },
  });
  await prisma.cameraAccess.create({
    data: { organizationId, branchId, cameraId: camera.id, userId: user.id, purpose: 'security' },
  });
  const by = { organizationId, actorUserId: manager.id, actorRole: 'hr_manager' };
  await prisma.auditLog.createMany({
    data: [
      {
        ...by,
        action: 'employee.status.changed',
        entityType: 'employee',
        entityId: employee.id,
        reason: `hidden-reason ${mark}`,
        after: { status: 'active' },
      },
      {
        ...by,
        action: 'leave.approved',
        entityType: 'leave_request',
        entityId: leaveId,
        reason: `leave ${mark}`,
        after: { status: 'approved', note: `note ${mark}` },
      },
    ],
  });
}

const PROTECTED = [
  'employee_file_views',
  'audit_logs',
  'payroll_revisions',
  'payroll_slips',
  'attendance_events',
  'attendance_ledger',
  'camera_accesses',
];
export async function removeFixtures(prisma: PrismaService, organizationIds: string[]) {
  const where = { organizationId: { in: organizationIds } };

  // These registers refuse deletions: one transaction restores the protections.
  await prisma.$transaction(async (tx) => {
    const triggers = async (state: 'DISABLE' | 'ENABLE') => {
      for (const table of PROTECTED) await tx.$executeRawUnsafe(`ALTER TABLE ${table} ${state} TRIGGER USER`);
    };
    await triggers('DISABLE');
    await tx.employeeFileView.deleteMany({ where });
    await tx.cameraAccess.deleteMany({ where });
    await tx.auditLog.deleteMany({ where });
    await tx.payrollRevision.deleteMany({ where });
    await tx.payrollSlip.deleteMany({ where });
    await tx.attendanceLedger.deleteMany({ where });
    await tx.attendanceEvent.deleteMany({ where });
    await triggers('ENABLE');
  });
  await prisma.camera.deleteMany({ where });
  await prisma.attendanceQrScan.deleteMany({ where });
  await prisma.attendanceSession.deleteMany({ where });
  await prisma.attendanceAdjustment.deleteMany({ where });
  await prisma.leaveRequest.deleteMany({ where });
  await prisma.leaveBalance.deleteMany({ where });
  await prisma.leaveType.deleteMany({ where });
  await prisma.overtimeRequest.deleteMany({ where });
  await prisma.shiftSwap.deleteMany({ where });
  await prisma.absenceNote.deleteMany({ where });
  await prisma.shiftAssignment.deleteMany({ where });
  await prisma.shift.deleteMany({ where });
  await prisma.hrRecord.deleteMany({ where });
  await prisma.user.deleteMany({ where });
  await prisma.role.deleteMany({ where });
  await prisma.employee.deleteMany({ where });
  await prisma.branch.deleteMany({ where });
  await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
}
