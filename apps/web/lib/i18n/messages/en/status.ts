import type { Messages } from '../ar';

/** status messages kept together so translations can be reviewed by domain. */
export const status: Messages['status'] = {
  present: 'Present',
  late: 'Late',
  absent: 'Absent',
  missing_checkout: 'Missing checkout',
  incomplete: 'Incomplete record',
  off: 'Off',
};
