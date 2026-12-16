import { resolveApiErrorMessage } from './api-error';
import { en } from './i18n/messages/en';

describe('Localized API failures', () => {
  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [400, 'validation'],
  ] as const)(
    'maps HTTP %s to the matching user-facing explanation',
    (status, key) => {
      expect(resolveApiErrorMessage(status, en.errors, 'Operation failed')).toBe(
        en.errors[key],
      );
    },
  );

  it('keeps the operation-specific fallback for unexpected responses', () => {
    expect(resolveApiErrorMessage(503, en.errors, 'Save failed')).toBe('Save failed');
  });
});
