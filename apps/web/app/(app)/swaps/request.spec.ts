import { swapRequest, type SwapFailure } from './request';

type FakeAnswer = {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
};

type FetchCall = { url: string; init: RequestInit | undefined };

const originalFetch = globalThis.fetch;
let calls: FetchCall[];
let reply: () => Promise<FakeAnswer>;

function answer(status: number, json: () => Promise<unknown>): FakeAnswer {
  return { ok: status >= 200 && status < 300, status, json };
}

function answerWith(status: number, payload: unknown): FakeAnswer {
  return answer(status, () => Promise.resolve(payload));
}

function answerWithoutJson(status: number): FakeAnswer {
  return answer(status, () => Promise.reject(new SyntaxError('Unexpected end of JSON input')));
}

function respondWith(fake: FakeAnswer): void {
  reply = () => Promise.resolve(fake);
}

function onlyCall(): FetchCall {
  expect(calls).toHaveLength(1);
  const [call] = calls;
  if (!call) throw new Error('fetch was not called');
  return call;
}

beforeEach(() => {
  calls = [];
  reply = () => Promise.reject(new Error('no fake answer configured'));
  const fakeFetch = (url: string, init?: RequestInit): Promise<FakeAnswer> => {
    calls.push({ url, init });
    return reply();
  };
  globalThis.fetch = fakeFetch as unknown as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('swapRequest — request shape', () => {
  it('sends a GET without a body when no body is given', async () => {
    respondWith(answerWith(200, { items: [] }));

    await swapRequest('/mine');

    const { url, init } = onlyCall();
    expect(url).toBe('/api/swaps/mine');
    expect(init?.method).toBe('GET');
    expect(init?.body).toBeUndefined();
  });

  it('sends a POST with a JSON body when a body is given', async () => {
    respondWith(answerWith(201, { id: 'swap-1' }));

    await swapRequest('/', { shiftId: 'shift-a', targetId: 'shift-b' });

    const { url, init } = onlyCall();
    expect(url).toBe('/api/swaps/');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(init?.body).toBe(JSON.stringify({ shiftId: 'shift-a', targetId: 'shift-b' }));
  });
});

describe('swapRequest — success', () => {
  it('returns the parsed data on 200', async () => {
    respondWith(answerWith(200, { id: 'swap-1', status: 'pending' }));

    await expect(swapRequest<{ id: string; status: string }>('/swap-1')).resolves.toEqual({
      data: { id: 'swap-1', status: 'pending' },
    });
  });

  it('returns the parsed data on 201', async () => {
    respondWith(answerWith(201, { id: 'swap-2' }));

    await expect(swapRequest('/', { shiftId: 'shift-a' })).resolves.toEqual({
      data: { id: 'swap-2' },
    });
  });

  it('keeps falsy but real JSON values such as an empty list', async () => {
    respondWith(answerWith(200, []));

    await expect(swapRequest('/mine')).resolves.toEqual({ data: [] });
  });
});

describe('swapRequest — a success without content confirms nothing', () => {
  it('returns failed on 2xx with JSON null', async () => {
    respondWith(answerWith(200, null));

    await expect(swapRequest('/swap-1')).resolves.toEqual({ failure: 'failed' });
  });

  it('returns failed on 204 without a body', async () => {
    respondWith(answerWithoutJson(204));

    await expect(swapRequest('/swap-1/accept', {})).resolves.toEqual({ failure: 'failed' });
  });

  it('returns failed on 200 with a body that is not JSON', async () => {
    respondWith(answerWithoutJson(200));

    await expect(swapRequest('/swap-1')).resolves.toEqual({ failure: 'failed' });
  });
});

describe('swapRequest — HTTP failures', () => {
  const cases: ReadonlyArray<[number, SwapFailure]> = [
    [400, 'invalid'],
    [401, 'session'],
    [403, 'forbidden'],
    [404, 'missing'],
    [409, 'conflict'],
    [422, 'invalid'],
    [429, 'limited'],
    [302, 'failed'],
    [405, 'failed'],
    [418, 'failed'],
    [500, 'failed'],
    [502, 'failed'],
    [503, 'failed'],
  ];

  it.each(cases)('maps status %i to %s', async (status, failure) => {
    respondWith(answerWith(status, { message: 'ignored' }));

    await expect(swapRequest('/swap-1')).resolves.toEqual({ failure });
  });

  it('does not read the body of a failed answer', async () => {
    let bodyReads = 0;
    respondWith(
      answer(401, () => {
        bodyReads += 1;
        return Promise.resolve({ date: 'not-a-date' });
      }),
    );

    await expect(swapRequest('/swap-1')).resolves.toEqual({ failure: 'session' });
    expect(bodyReads).toBe(0);
  });
});

describe('swapRequest — network failure', () => {
  it('returns failed when fetch rejects', async () => {
    reply = () => Promise.reject(new TypeError('Failed to fetch'));

    await expect(swapRequest('/mine')).resolves.toEqual({ failure: 'failed' });
  });
});
