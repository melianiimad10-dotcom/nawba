import { collectionGet } from '@/lib/proxy';

export const GET = collectionGet(
  '/api/cameras/accesses',
  (messages) => messages.errors.generic,
);
