import { collectionGet } from '@/lib/proxy';

export const GET = collectionGet(
  '/api/cameras/accesses/my-branch',
  (messages) => messages.errors.generic,
);
