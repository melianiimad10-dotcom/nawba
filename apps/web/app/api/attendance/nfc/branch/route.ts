import { nfcBranchSchema } from '@nawba/shared';
import { proxyMutation } from '@/lib/proxy';

export async function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/attendance/nfc/branch',
    'POST',
    nfcBranchSchema,
    (m) => m.qr.scanError,
    201,
  );
}
