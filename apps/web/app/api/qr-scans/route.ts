import { collectionGet } from '@/lib/proxy';

export const GET = collectionGet('/api/qr-scans', (messages) => messages.qr.loadError);
