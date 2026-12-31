import { collectionGet } from '@/lib/proxy';

/** Polled by the presence timeline; the API applies the caller's scope. */
export const GET = collectionGet(
  '/api/attendance/presence',
  (m) => m.dashboard.error,
);
