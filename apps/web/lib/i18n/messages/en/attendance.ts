import type { Messages } from '../ar';

/** attendance messages kept together so translations can be reviewed by domain. */
export const attendance: Messages['attendance'] = {
  eyebrow: 'Attendance',
  title: 'Record attendance',
  subtitle: '{date} — record check-ins, check-outs, and daily events.',
  today: 'Today',
  newEvent: 'New event',
  newEventHint:
    'Choose the employee and event type; the day is recalculated automatically.',
  employee: 'Employee',
  eventType: 'Event type',
  checkIn: 'Check in',
  checkOut: 'Check out',
  breakStart: 'Start break',
  breakEnd: 'End break',
  submit: 'Record',
  submitting: 'Recording…',
  success: 'Event recorded and the day updated.',
  error: 'Could not record the event.',
  connection: 'Cannot reach the service.',
  todayLog: "Today's log",
  todayLogHint: 'Updated after each record.',
  errorLoad: 'Could not load attendance.',
  noEmployees: 'No employees.',
  noEmployeesHint: 'Add an employee first from the Employees page.',
};
