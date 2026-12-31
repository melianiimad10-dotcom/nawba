import { fakeMedia } from './fake-peer';
import { sessionAddress } from './negotiate';
import { openWhep } from './whep';
import { openWhip } from './whip';

const video = { kind: 'video', stop: jest.fn() } as unknown as MediaStreamTrack;
const audio = { kind: 'audio', stop: jest.fn() } as unknown as MediaStreamTrack;

afterEach(() => jest.useRealTimers());

describe('WHEP viewer', () => {
  it('offers one received video and no sound', async () => {
    const { peer, request, target, tools } = fakeMedia();
    await openWhep(target, { onLost: jest.fn() }, tools);

    expect(peer.transceivers).toEqual([
      { media: 'video', init: { direction: 'recvonly' } },
    ]);
    const [url, init] = request.mock.calls[0];
    expect(url).toBe('/media/cam/whep');
    expect(init.body).toBe('m=video 9');
    expect(init.headers).toEqual({
      'Content-Type': 'application/sdp',
      Authorization: 'Bearer issued-for-this-test',
    });
    expect(peer.remote).toBe('answer');
  });

  it('hands over the video stream and stops any sound track', async () => {
    const { peer, target, tools } = fakeMedia();
    const onStream = jest.fn();
    await openWhep(target, { onStream, onLost: jest.fn() }, tools);
    peer.receive(audio, ['sound']);
    peer.receive(video, ['picture']);

    expect(audio.stop).toHaveBeenCalled();
    expect(onStream.mock.calls).toEqual([['picture']]);
  });

  it.each([
    [401, 'expired'],
    [403, 'refused'],
    [404, 'offline'],
    [502, 'unavailable'],
  ])('explains status %i as %s and closes the peer', async (status, code) => {
    const { peer, target, tools } = fakeMedia(status);
    await expect(openWhep(target, { onLost: jest.fn() }, tools)).rejects.toMatchObject({
      code,
    });
    expect(peer.closed).toBe(true);
  });

  it('ends the server session with the same permission', async () => {
    const { peer, request, target, tools } = fakeMedia();
    const connection = await openWhep(target, { onLost: jest.fn() }, tools);
    connection.close();
    connection.close();

    expect(peer.closed).toBe(true);
    expect(request).toHaveBeenCalledTimes(2);
    const [url, init] = request.mock.calls[1];
    expect(url).toBe('/media/cam/whep/abc');
    expect(init).toMatchObject({
      method: 'DELETE',
      keepalive: true,
      headers: { Authorization: 'Bearer issued-for-this-test' },
    });
  });

  it('ends a session answered after the viewer left', async () => {
    const { request, target, tools, abort } = fakeMedia();
    const opening = openWhep(target, { onLost: jest.fn() }, tools);
    abort.abort();
    await expect(opening).rejects.toThrow();
    expect(request.mock.calls[1][1].method).toBe('DELETE');
  });

  it('reports a failure at once and an interruption only if it lasts', async () => {
    jest.useFakeTimers();
    const { peer, target, tools } = fakeMedia();
    const onLost = jest.fn();
    await openWhep(target, { onLost }, tools);
    peer.become('disconnected');
    jest.advanceTimersByTime(3000);
    peer.become('connected');
    jest.advanceTimersByTime(10_000);
    expect(onLost).not.toHaveBeenCalled();
    peer.become('disconnected');
    jest.advanceTimersByTime(4000);
    expect(onLost).toHaveBeenCalledTimes(1);
    peer.become('failed');
    expect(onLost).toHaveBeenCalledTimes(2);
  });
});

describe('session address', () => {
  it('never sends the permission to another address', () => {
    expect(
      sessionAddress('/media/cam/whep', 'https://elsewhere.test/x/whep/abc?a=1'),
    ).toBe('/media/cam/whep/abc');
    expect(sessionAddress('/media/cam/whep', '/cam/whep')).toBeNull();
    expect(sessionAddress('/media/cam/whep', null)).toBeNull();
  });
});

describe('WHIP publisher', () => {
  it('sends one video track and swaps it without a new exchange', async () => {
    const { peer, request, target, tools } = fakeMedia();
    const connection = await openWhip(target, video, { onLost: jest.fn() }, tools);
    expect(peer.transceivers).toHaveLength(1);
    expect(peer.transceivers[0]).toMatchObject({
      media: video,
      init: { direction: 'sendonly' },
    });
    await connection.replaceTrack(video);
    expect(peer.replaceTrack).toHaveBeenCalledWith(video);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('refuses a sound track before any connection', async () => {
    const { request, target, tools } = fakeMedia();
    await expect(openWhip(target, audio, { onLost: jest.fn() }, tools)).rejects.toThrow(
      'Only video',
    );
    expect(request).not.toHaveBeenCalled();
  });

  it('measures what is sent, not what is received', async () => {
    const { peer, target, tools } = fakeMedia();
    const connection = await openWhip(target, video, { onLost: jest.fn() }, tools);
    peer.counters = { type: 'inbound-rtp' };
    expect(await connection.sample()).toBeNull();
    peer.counters = {
      type: 'outbound-rtp',
      framesSent: 50,
      frameWidth: 1280,
      frameHeight: 720,
    } as never;
    expect(await connection.sample()).toMatchObject({
      frames: 50,
      width: 1280,
      height: 720,
    });
  });
});
