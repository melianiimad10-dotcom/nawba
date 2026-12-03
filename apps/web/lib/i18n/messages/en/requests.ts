import type { Messages } from '../ar';

/** requests messages kept together so translations can be reviewed by domain. */
export const requests: Messages['requests'] = {
  eyebrow: 'Approvals',
  title: 'Requests',
  subtitle: 'Review attendance corrections, leave, and overtime.',
  corrections: 'Attendance corrections',
  leave: 'Leave',
  overtime: 'Overtime',
  empty: 'No pending requests.',
  approve: 'Approve',
  reject: 'Reject',
  note: 'Note (optional)',
  approved: 'Request approved.',
  rejected: 'Request rejected.',
  error: 'Could not complete the decision.',
  employee: 'Employee',
  date: 'Date',
  reason: 'Reason',
  status: 'Status',
  type: 'Type',
  minutes: 'Minutes',
  days: 'Days',
  from: 'From',
  to: 'To',
};
