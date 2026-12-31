import { collectionGet } from '@/lib/proxy';

export const GET = collectionGet(
  '/api/ledger/checkpoint',
  (messages) => messages.errors.generic,
);
