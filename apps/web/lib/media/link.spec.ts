import { MediaError, type MediaFailure } from './errors';
import {
  MediaLink,
  RESTART_AFTER_MS,
  retryDelay,
  type Confirmation,
  type LinkSnapshot,
} from './link';
import type { ConnectionHandlers } from './whep';

const START = Date.parse('2026-12-22T10:00:00Z');

/** One simulated camera whose frames and answers the test controls. */
function setup() {
  let frames = 0;
  let snapshot = {} as LinkSnapshot;
  let handlers = {} as ConnectionHandlers;
  let serial = 0;
  const camera = {
    fps: 25,
    visible: true,
    failure: null as MediaFailure | null,
    confirmation: 'ok' as Confirmation,
    lifetime: 60_000,
  };
  const close = jest.fn();
  const release = jest.fn();
  const authorize = jest.fn(async () => ({
    url: '/media/cam/whep',
    token: 'issued-for-this-test',
    expiresAt: new Date(Date.now() + camera.lifetime).toISOString(),
    accessId: `access-${(serial += 1)}`,
    keepAliveSeconds: 15,
  }));
  const connect = jest.fn(async (_target: unknown, next: ConnectionHandlers) => {
    if (camera.failure) throw new MediaError(camera.failure);
    handlers = next;
    frames = 0;
    return {
      close,
      sample: async () => {
        frames += camera.fps;
        return { frames, width: 1280, height: 720, at: Date.now() };
      },
    };
  });
  const link = new MediaLink(
    {
      authorize,
      connect,
      release,
      confirm: async () => camera.confirmation,
      isVisible: () => camera.visible,
    },
    (next) => {
      snapshot = next;
    },
  );
  return {
    link,
    camera,
    close,
    release,
    authorize,
    connect,
    state: () => snapshot.state,
    snapshot: () => snapshot,
    lose: () => handlers.onLost(),
  };
}

const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(START);
});
afterEach(() => jest.useRealTimers());

describe('MediaLink', () => {
  it('is live only once frames arrive, with measured values', async () => {
    const { link, camera, state, snapshot } = setup();
    camera.fps = 0;
    link.start();
    await pass(3000);
    expect(state()).toBe('connecting');
    camera.fps = 25;
    await pass(3000);
    expect(snapshot()).toMatchObject({
      state: 'live',
      width: 1280,
      height: 720,
      fps: 25,
    });
    link.stop();
  });

  it('says when the picture stands still, then opens a new connection', async () => {
    const { link, camera, close, connect, state, snapshot } = setup();
    link.start();
    await pass(3000);
    camera.fps = 0;
    await pass(3000);
    expect(snapshot()).toMatchObject({ state: 'frozen', fps: null });
    camera.fps = 25;
    await pass(1000);
    expect(state()).toBe('live');
    camera.fps = 0;
    await pass(RESTART_AFTER_MS);
    expect(state()).toBe('reconnecting');
    expect(snapshot().stream).toBeNull();
    expect(close).toHaveBeenCalledTimes(1);
    await pass(retryDelay(1));
    expect(connect).toHaveBeenCalledTimes(2);
    link.stop();
  });

  it('does not call a hidden tab frozen, nor a stopped picture live after it', async () => {
    const { link, camera, state } = setup();
    link.start();
    await pass(3000);
    camera.visible = false;
    camera.fps = 0;
    await pass(60_000);
    expect(state()).toBe('live');
    camera.visible = true;
    await pass(3000);
    expect(state()).toBe('frozen');
    link.stop();
  });

  it('reuses a valid permission after a loss and renews an old one', async () => {
    const { link, camera, authorize, release, connect, lose } = setup();
    camera.lifetime = 20_000;
    link.start();
    await pass(2000);
    lose();
    await pass(1000);
    expect(connect).toHaveBeenCalledTimes(2);
    expect(authorize).toHaveBeenCalledTimes(1);
    await pass(20_000);
    lose();
    await pass(1000);
    expect(authorize).toHaveBeenCalledTimes(2);
    expect(release).toHaveBeenCalledWith('access-1');
    link.stop();
  });

  it('waits longer after each failure and closes the register entry', async () => {
    const { link, camera, release, connect, snapshot } = setup();
    camera.failure = 'offline';
    link.start();
    await pass(0);
    expect(snapshot()).toMatchObject({ state: 'offline', attempt: 1 });
    expect(release).toHaveBeenCalledWith('access-1');
    await pass(1000);
    expect(snapshot()).toMatchObject({ attempt: 2, retryAt: Date.now() + 2000 });
    await pass(1999);
    expect(connect).toHaveBeenCalledTimes(2);
    await pass(1);
    expect(connect).toHaveBeenCalledTimes(3);
    expect([1, 2, 3, 4, 5, 6, 40].map(retryDelay)).toEqual([
      1000, 2000, 4000, 8000, 15_000, 30_000, 30_000,
    ]);
    link.stop();
  });

  it('stops for good when access is refused', async () => {
    const { link, camera, connect, state } = setup();
    camera.failure = 'refused';
    link.start();
    await pass(120_000);
    expect(state()).toBe('refused');
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it('never shows video that the register no longer covers', async () => {
    const { link, camera, close, authorize, state } = setup();
    link.start();
    await pass(2000);
    camera.confirmation = 'failed';
    await pass(15_000);
    expect(state()).toBe('live');
    await pass(14_000);
    expect(state()).toBe('unavailable');
    expect(close).toHaveBeenCalledTimes(1);
    camera.confirmation = 'ok';
    await pass(3000);
    expect(authorize).toHaveBeenCalledTimes(2);
    camera.confirmation = 'ended';
    await pass(16_500);
    expect(authorize).toHaveBeenCalledTimes(3);
    link.stop();
  });

  it('cleans up on stop, also while the permission is on its way', async () => {
    const { link, close, release, connect, state } = setup();
    link.start();
    link.stop();
    await pass(0);
    expect(connect).not.toHaveBeenCalled();
    expect(release).toHaveBeenCalledWith('access-1');
    link.start();
    await pass(2000);
    link.stop();
    expect(close).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenLastCalledWith('access-2');
    expect(state()).toBe('idle');
    expect(jest.getTimerCount()).toBe(0);
  });
});
