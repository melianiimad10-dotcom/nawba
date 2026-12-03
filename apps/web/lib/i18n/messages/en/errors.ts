import type { Messages } from '../ar';

/** errors messages kept together so translations can be reviewed by domain. */
export const errors: Messages['errors'] = {
  generic: 'Could not complete the request. Try again.',
  unauthorized: 'Session expired. Please sign in again.',
  forbidden: 'You do not have permission for this action.',
  notFound: 'The requested resource was not found.',
  validation: 'Please check the entered data.',
  network: 'Cannot reach the service.',
};
