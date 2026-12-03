import type { Messages } from '../ar';

/** offline messages kept together so translations can be reviewed by domain. */
export const offline: Messages['offline'] = {
  pending: '{count} attendance action(s) waiting to sync',
  queued: 'Saved offline. It will sync when the connection returns.',
  synced: 'Offline attendance synced.',
  error: 'Offline attendance could not sync yet.',
  pageTitle: 'You are offline',
  pageHint:
    'Reconnect to continue. Saved attendance actions will sync automatically.',
  retry: 'Retry',
};
