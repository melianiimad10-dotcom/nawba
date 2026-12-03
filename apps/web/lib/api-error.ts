import type { Messages } from './i18n/messages';

/** Translate HTTP failures consistently without displaying raw server errors. */
export function apiErrorMessage(
  status: number,
  errors: Messages['errors'],
  fallback: string,
): string {
  if (status === 401) return errors.unauthorized;
  if (status === 403) return errors.forbidden;
  if (status === 400) return errors.validation;
  return fallback;
}
