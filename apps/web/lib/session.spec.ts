import { cookies } from 'next/headers';
import { apiFetch, ApiError } from './api';
import { hasActiveSession } from './session';

jest.mock('next/headers', () => ({ cookies: jest.fn() }));
jest.mock('./api', () => ({
  ...jest.requireActual('./api'),
  apiFetch: jest.fn(),
}));

const mockCookie = (value?: string) =>
  jest.mocked(cookies).mockResolvedValue({
    get: () => (value ? { value } : undefined),
  } as unknown as Awaited<ReturnType<typeof cookies>>);

describe('hasActiveSession', () => {
  beforeEach(() => jest.mocked(apiFetch).mockReset());

  it('does not call the API without a cookie', async () => {
    mockCookie();
    await expect(hasActiveSession()).resolves.toBe(false);
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('accepts a session the API still recognizes', async () => {
    mockCookie('stored');
    jest.mocked(apiFetch).mockResolvedValue({});
    await expect(hasActiveSession()).resolves.toBe(true);
  });

  it.each([new ApiError(401, 'revoked'), new Error('API unreachable')])(
    'shows the sign-in form after: %s',
    async (error) => {
      mockCookie('stored');
      jest.mocked(apiFetch).mockRejectedValue(error);
      await expect(hasActiveSession()).resolves.toBe(false);
    },
  );
});
