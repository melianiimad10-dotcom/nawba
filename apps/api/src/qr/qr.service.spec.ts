import { ForbiddenException } from '@nestjs/common';
import {
  BRANCH_ID,
  branchManager,
  createQrHarness,
  employeeUser,
  ORG_ID,
} from './qr.test-helpers';

const harness = createQrHarness();

describe('QrService — administration scope', () => {
  beforeEach(() => harness.reset());

  it('denies QR administration to employee accounts', async () => {
    await expect(
      harness.service.listCodes(employeeUser),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(harness.mocks.branchFindMany).not.toHaveBeenCalled();
  });

  it('denies QR administration to a branch manager without a branch', async () => {
    await expect(
      harness.service.listCodes({
        userId: 'user-manager',
        organizationId: ORG_ID,
        roles: ['branch_manager'],
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('denies refreshing a QR code for another branch', async () => {
    harness.mocks.branchFindUnique.mockResolvedValue({
      id: 'branch-2',
      organizationId: ORG_ID,
    });
    await expect(
      harness.service.refresh('branch-2', branchManager),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('QrScanListService — history scope', () => {
  beforeEach(() => harness.reset());

  it('denies scan history to employee accounts', async () => {
    await expect(
      harness.listService.listScans({ page: 1, pageSize: 20 }, employeeUser),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('scopes scan history for a branch manager', async () => {
    await harness.listService.listScans(
      { page: 1, pageSize: 20 },
      branchManager,
    );
    expect(harness.mocks.qrScanFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ branchId: BRANCH_ID }),
      }),
    );
  });
});
