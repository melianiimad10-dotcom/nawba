import { updateMyProfileSchema } from '@nawba/shared';
import { proxyMutation } from '@/lib/proxy';

export async function PATCH(request: Request) {
  return proxyMutation(
    request,
    '/api/me/profile',
    'PATCH',
    updateMyProfileSchema,
    (messages) => messages.me.profileError,
  );
}
