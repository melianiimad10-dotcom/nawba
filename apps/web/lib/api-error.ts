import type { Messages } from './i18n/messages';

/** Maps HTTP error status codes from web BFF endpoints to localized messages. */
export function resolveApiErrorMessage(
  status: number,
  errors: Messages['errors'],
  fallback: string,
): string {
  if (status === 401) return errors.unauthorized;
  if (status === 403) return errors.forbidden;
  if (status === 400) return errors.validation;
  return fallback;
}
