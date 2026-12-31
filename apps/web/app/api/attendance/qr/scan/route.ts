import { qrScanSchema } from '@nawba/shared';
import { proxyPunch } from '../../punch';

export async function POST(request: Request) {
  return proxyPunch(request, '/api/attendance/qr/scan', qrScanSchema, (messages) => messages.qr.scanError);
}
