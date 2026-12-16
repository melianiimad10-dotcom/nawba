import { qrScanSchema } from '@nawba/shared';
import { proxyMutation } from '@/lib/proxy';

export async function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/attendance/qr/scan',
    'POST',
    qrScanSchema,
    (messages) => messages.qr.scanError,
    201,
  );
}
