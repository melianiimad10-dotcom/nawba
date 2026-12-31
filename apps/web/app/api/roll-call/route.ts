import { collectionGet } from '@/lib/proxy';

/** Read again and again by the page; the API applies the caller's scope. */
export const GET = collectionGet('/api/roll-call', (m) => m.errors.generic);
