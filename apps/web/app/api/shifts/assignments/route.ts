import { assignShiftSchema } from '@nawba/shared';
import { collectionGet, proxyMutation } from '@/lib/proxy';

export const GET = collectionGet('/api/shifts/assignments', (messages) => messages.shifts.loadError);

export async function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/shifts/assignments',
    'POST',
    assignShiftSchema,
    (messages) => messages.shifts.assignError,
    201,
  );
}
