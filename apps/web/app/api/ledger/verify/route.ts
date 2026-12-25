import { collectionGet } from '@/lib/proxy';

export const GET = collectionGet(
  '/api/ledger/verify',
  (messages) => messages.errors.generic,
);
