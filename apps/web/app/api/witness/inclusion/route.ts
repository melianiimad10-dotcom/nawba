import { collectionGet } from '@/lib/proxy';

export const GET = collectionGet(
  '/api/witness/inclusion',
  (messages) => messages.errors.generic,
);
