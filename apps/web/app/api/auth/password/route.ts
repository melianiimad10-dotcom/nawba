import { changePasswordSchema } from '@nawba/shared';
import { proxyMutation } from '@/lib/proxy';

export function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/auth/change-password',
    'POST',
    changePasswordSchema,
    (messages) => messages.errors.validation,
  );
}
