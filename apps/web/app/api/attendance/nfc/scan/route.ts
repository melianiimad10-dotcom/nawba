import { nfcScanSchema } from '@nawba/shared';
import { proxyPunch } from '../../punch';

export async function POST(request: Request) {
  return proxyPunch(request, '/api/attendance/nfc/scan', nfcScanSchema, (messages) => messages.qr.scanError);
}
