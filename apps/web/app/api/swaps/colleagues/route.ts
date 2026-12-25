import { collectionGet } from '@/lib/proxy';

export const GET = collectionGet(
  '/api/swaps/colleagues',
  (messages) => messages.requests.error,
);
