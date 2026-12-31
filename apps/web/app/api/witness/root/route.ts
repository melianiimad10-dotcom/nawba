import { collectionGet } from '@/lib/proxy';

export const GET = collectionGet(
  '/api/witness/root',
  (messages) => messages.errors.generic,
);
