import { collectionGet } from '@/lib/proxy';

export const GET = collectionGet(
  '/api/witness/consistency',
  (messages) => messages.errors.generic,
);
