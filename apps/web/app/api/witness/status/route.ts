import { collectionGet } from '@/lib/proxy';

export const GET = collectionGet(
  '/api/witness/status',
  (messages) => messages.errors.generic,
);
