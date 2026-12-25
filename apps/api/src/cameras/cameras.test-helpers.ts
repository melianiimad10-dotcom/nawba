import type { ConfigService } from '@nestjs/config';
import { randomBytes } from 'node:crypto';
import type { AuthUser } from '../common/auth';
import { CameraSecrets } from './camera.secrets';

export const ORG_ID = '10000000-0000-4000-8000-000000000001';
export const BRANCH_ID = '10000000-0000-4000-8000-000000000002';
export const CAMERA_ID = '10000000-0000-4000-8000-000000000003';
export const ACCESS_ID = '10000000-0000-4000-8000-000000000004';

export const randomSecret = () => randomBytes(24).toString('hex');

/** Settings read from a plain object instead of the environment. */
export function configOf(values: Record<string, string>): ConfigService {
  return { get: (name: string) => values[name] } as unknown as ConfigService;
}

/** Freshly generated secrets, and the shared one for the media server. */
export function testSecrets() {
  const internal = randomSecret();
  const secrets = new CameraSecrets(
    configOf({
      CAMERA_SECRET_KEY: randomSecret(),
      MEDIA_INTERNAL_SECRET: internal,
    }),
  );
  return { secrets, internal };
}

export function actor(role: string, branchId?: string): AuthUser {
  return {
    userId: `user-${role}`,
    organizationId: ORG_ID,
    branchId,
    roles: [role],
  };
}
