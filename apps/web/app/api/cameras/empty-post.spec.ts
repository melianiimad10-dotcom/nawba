import { getMessages } from '@/lib/i18n/messages';
import { getProxyContext } from '@/lib/proxy';
import { emptyPost } from './empty-post';

jest.mock('@/lib/proxy', () => ({
  ...jest.requireActual('@/lib/proxy'),
  getProxyContext: jest.fn(),
}));

const post = emptyPost((id) => `/api/cameras/accesses/${id}/keep-alive`);
const request = new Request('http://localhost/api', { method: 'POST' });
const context = { params: Promise.resolve({ id: 'a/b' }) };

function answer(status: number) {
  jest.mocked(getProxyContext).mockResolvedValue({
    token: 'session-of-this-test',
    messages: getMessages('fr'),
  });
  return jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(null, { status }));
}

afterEach(() => jest.restoreAllMocks());

describe('camera actions without an answer body', () => {
  it('forwards a 204 as a success', async () => {
    const upstream = answer(204);
    expect((await post(request, context)).status).toBe(204);
    const [url, init] = upstream.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/cameras\/accesses\/a%2Fb\/keep-alive$/);
    expect(init?.headers).toEqual({ Authorization: 'Bearer session-of-this-test' });
  });

  it('keeps the status that tells a closed viewing from a failure', async () => {
    answer(410);
    expect((await post(request, context)).status).toBe(410);
  });
});
