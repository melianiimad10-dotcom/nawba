import { createCorrectionSchema } from '@nawba/shared';
import { proxyMutation } from '@/lib/proxy';

export async function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/attendance/corrections',
    'POST',
    createCorrectionSchema,
    (messages) => messages.me.correctionError,
    201,
  );
}
