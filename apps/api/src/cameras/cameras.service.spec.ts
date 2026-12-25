import type { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth';
import type { PrismaService } from '../prisma/prisma.service';
import { cameraScope } from './camera.access';
import { CameraMedia } from './camera.media';
import { CamerasService } from './cameras.service';
import {
  actor,
  BRANCH_ID,
  CAMERA_ID,
  configOf,
  ORG_ID,
  testSecrets,
} from './cameras.test-helpers';
import { MediaClient } from './media.client';

const PASSWORD_MARK = 'markedword';
const ADDRESS = `rtsp://viewer:${PASSWORD_MARK}@192.168.1.20/live`;

describe('camera access', () => {
  it.each(['hr_manager', 'accountant', 'employee'])(
    'shows no camera to the role %s',
    (role) => {
      expect(() => cameraScope(actor(role, BRANCH_ID))).toThrow('denied');
    },
  );

  it('keeps every other role in its organization, or its branch', () => {
    const everywhere = { organizationId: ORG_ID };
    expect(cameraScope(actor('super_admin'))).toEqual(everywhere);
    expect(cameraScope(actor('company_admin', BRANCH_ID))).toEqual(everywhere);
    expect(cameraScope(actor('branch_manager', BRANCH_ID))).toEqual({
      organizationId: ORG_ID,
      branchId: BRANCH_ID,
    });
    expect(() => cameraScope(actor('branch_manager'))).toThrow('denied');
  });
});

describe('CamerasService', () => {
  const { secrets } = testSecrets();
  const admin: AuthUser = actor('company_admin');
  const row = {
    id: CAMERA_ID,
    organizationId: ORG_ID,
    branchId: BRANCH_ID,
    name: 'Shop',
    zone: 'shop',
    source: 'rtsp',
    encryptedUrl: secrets.encryptUrl(CAMERA_ID, ADDRESS),
    noticePosted: true,
    enabled: true,
    archivedAt: null,
  };
  const camera = {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  };
  const endAll = jest.fn();
  const record = jest.fn();
  const prisma = {
    camera,
    cameraAccess: { updateMany: endAll },
    branch: {
      findUnique: async () => ({ id: BRANCH_ID, organizationId: ORG_ID }),
      findMany: async () => [{ id: BRANCH_ID, name: 'Algiers' }],
    },
  } as unknown as PrismaService;
  // No media server: this is an installation without cameras configured.
  const client = new MediaClient(configOf({}), secrets);
  const media = new CameraMedia(client, secrets);
  const close = jest.spyOn(media, 'close');
  const service = new CamerasService(
    configOf({}),
    prisma,
    { record } as unknown as AuditService,
    secrets,
    client,
    media,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    camera.findFirst.mockResolvedValue(row);
    camera.findMany.mockResolvedValue([row]);
    camera.create.mockImplementation(async ({ data }) => ({ ...row, ...data }));
    camera.update.mockImplementation(async ({ data }) => ({ ...row, ...data }));
  });

  it('lists cameras as unavailable, and never their address', async () => {
    const list = await service.list(admin);
    expect(list).toEqual([
      {
        id: CAMERA_ID,
        branchId: BRANCH_ID,
        branchName: 'Algiers',
        name: 'Shop',
        zone: 'shop',
        source: 'rtsp',
        noticePosted: true,
        enabled: true,
        status: 'unavailable',
        viewers: 0,
      },
    ]);
  });

  it('encrypts the address and keeps it out of the answer and the audit', async () => {
    const created = await service.create(
      {
        branchId: BRANCH_ID,
        name: 'Shop',
        zone: 'shop',
        source: 'rtsp',
        url: ADDRESS,
        noticePosted: true,
        enabled: true,
      },
      admin,
    );
    const { data } = camera.create.mock.calls[0][0];
    expect(secrets.decryptUrl(data.id, data.encryptedUrl)).toBe(ADDRESS);
    const visible = JSON.stringify([created, record.mock.calls]);
    expect(visible).not.toContain(PASSWORD_MARK);
    expect(visible).not.toContain(data.encryptedUrl);
  });

  it('refuses to enable a camera nobody was told about', async () => {
    camera.findFirst.mockResolvedValue({ ...row, noticePosted: false });
    await expect(
      service.update(CAMERA_ID, { enabled: true }, admin),
    ).rejects.toThrow('informed');
    expect(camera.update).not.toHaveBeenCalled();
  });

  it.each([
    ['disabled', { enabled: false }],
    ['given another address', { url: 'rtsp://192.168.1.21/live' }],
  ])('cuts everyone off when a camera is %s', async (_name, change) => {
    await service.update(CAMERA_ID, change, admin);
    expect(endAll).toHaveBeenCalledWith({
      where: { cameraId: CAMERA_ID, endedAt: null },
      data: { endedAt: expect.any(Date) },
    });
    expect(close).toHaveBeenCalledWith(CAMERA_ID);
  });

  it('cuts everyone off when a camera is archived', async () => {
    await service.archive(CAMERA_ID, admin);
    expect(endAll).toHaveBeenCalled();
    expect(close).toHaveBeenCalledWith(CAMERA_ID);
  });

  it('leaves viewers alone when only the name changes', async () => {
    await service.update(CAMERA_ID, { name: 'Front shop' }, admin);
    expect(endAll).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });

  it('answers clearly when a camera cannot be used', async () => {
    await expect(service.requireUsable(CAMERA_ID, admin)).rejects.toThrow(
      'not configured',
    );
    camera.findFirst.mockResolvedValue({ ...row, enabled: false });
    await expect(service.publish(CAMERA_ID, admin)).rejects.toThrow('disabled');
    camera.findFirst.mockResolvedValue(null);
    await expect(service.publish(CAMERA_ID, admin)).rejects.toThrow(
      'not found',
    );
  });
});
