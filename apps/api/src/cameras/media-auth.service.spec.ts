import type { PrismaService } from '../prisma/prisma.service';
import type { MediaGrant } from './camera.secrets';
import { ACCESS_ID, CAMERA_ID, testSecrets } from './cameras.test-helpers';
import { MediaAuthService } from './media-auth.service';

const OTHER_CAMERA = '10000000-0000-4000-8000-000000000009';

describe('MediaAuthService', () => {
  const { secrets, internal } = testSecrets();
  const findAccess = jest.fn();
  const findCamera = jest.fn();
  const service = new MediaAuthService(
    {
      cameraAccess: { findFirst: findAccess },
      camera: { findFirst: findCamera },
    } as unknown as PrismaService,
    secrets,
  );
  const path = secrets.pathFor(CAMERA_ID);
  const reading: MediaGrant = { action: 'read', path, subject: ACCESS_ID };
  const publishing: MediaGrant = {
    action: 'publish',
    path,
    subject: CAMERA_ID,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    findAccess.mockResolvedValue({ cameraId: CAMERA_ID });
    findCamera.mockResolvedValue({ id: CAMERA_ID });
  });

  /** What the media server sends when a client presents this token. */
  function attempt(grant: MediaGrant, changes: object = {}, ttl = 60_000) {
    const token = secrets.signToken(grant, new Date(Date.now() + ttl));
    const [user, password] = token.split(':');
    const { action } = grant;
    return service.authorize({
      action,
      path: grant.path,
      protocol: 'webrtc',
      user,
      password,
      ip: '192.168.1.9',
      ...changes,
    });
  }

  it('allows a registered viewing and a phone that films', async () => {
    for (const grant of [reading, publishing]) {
      const answer = await attempt(grant);
      expect(Date.parse(answer!.expireAt!)).toBeGreaterThan(Date.now());
    }
    expect(findCamera).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          enabled: true,
          noticePosted: true,
          archivedAt: null,
          source: 'device',
        }),
      }),
    );
  });

  it('allows the fixed ids of the demo cameras', async () => {
    const demoId = '00000000-0000-0000-0000-000000000601';
    const grant: MediaGrant = {
      action: 'publish',
      path: secrets.pathFor(demoId),
      subject: demoId,
    };
    expect(await attempt(grant)).not.toBeNull();
  });

  it.each([
    ['a viewing token used to publish', reading, { action: 'publish' }],
    ['a publishing token used to watch', publishing, { action: 'read' }],
    ['another path', reading, { path: secrets.pathFor(OTHER_CAMERA) }],
    ['a longer path', reading, { path: `${path}/x` }],
    ['another viewing', reading, { user: CAMERA_ID }],
    ['no token', reading, { user: '', password: '' }],
    [
      'an altered expiry',
      reading,
      { password: `9999999999.${'A'.repeat(43)}` },
    ],
    ['another protocol', reading, { protocol: 'rtsp' }],
    ['another action', reading, { action: 'playback' }],
    ['a missing field', reading, { path: undefined }],
  ])('refuses %s', async (_name, grant, changes) => {
    expect(await attempt(grant, changes)).toBeNull();
    expect(findCamera).not.toHaveBeenCalled();
  });

  it('refuses an expired token', async () => {
    expect(await attempt(reading, {}, -1_000)).toBeNull();
  });

  it('refuses a viewing that ended or belongs to another camera', async () => {
    findAccess.mockResolvedValue(null);
    expect(await attempt(reading)).toBeNull();
    findAccess.mockResolvedValue({ cameraId: OTHER_CAMERA });
    expect(await attempt(reading)).toBeNull();
  });

  it('refuses a camera that is disabled or archived', async () => {
    findCamera.mockResolvedValue(null);
    expect(await attempt(reading)).toBeNull();
    expect(await attempt(publishing)).toBeNull();
  });

  it('opens the control API to the API itself only', async () => {
    const control = { action: 'api', path: '', protocol: '', user: 'nawba' };
    expect(await service.authorize({ ...control, password: internal })).toEqual(
      {},
    );
    expect(await service.authorize({ ...control, password: '' })).toBeNull();
    expect(await service.authorize('nonsense')).toBeNull();
  });
});
