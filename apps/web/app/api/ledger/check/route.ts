import { ledgerReceiptSchema } from '@nawba/shared';
import { proxyMutation } from '@/lib/proxy';

export async function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/ledger/check',
    'POST',
    ledgerReceiptSchema,
    (messages) => messages.errors.generic,
  );
}
