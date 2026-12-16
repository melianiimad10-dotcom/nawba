import { nfcScanSchema } from '@nawba/shared';
import { proxyMutation } from '@/lib/proxy';

export async function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/attendance/nfc/scan',
    'POST',
    nfcScanSchema,
    (m) => m.qr.scanError,
    201,
  );
}
