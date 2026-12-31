import { collectionGet } from '@/lib/proxy';

export const GET = collectionGet(
  '/api/witness/head',
  (messages) => messages.errors.generic,
);
