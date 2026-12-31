import { witnessReportSchema } from '@nawba/shared';
import { proxyMutation } from '@/lib/proxy';

export async function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/witness/report',
    'POST',
    witnessReportSchema,
    (messages) => messages.errors.generic,
  );
}
