import { Get, Post } from '@nestjs/common';
import {
  qrScanQuerySchema,
  qrScanSchema,
  type QrScanInput,
  type QrScanQuery,
} from '@nawba/shared';
import { CurrentUser, MANAGER_ROLES, ProtectedController, REQUESTER_ROLES, Roles, type AuthUser } from '../common/auth';
import { UuidParam, ValidBody, ValidQuery } from '../common/pipes/request-params';
import { QrScanListService } from './qr-scan-list.service';
import { QrScanService } from './qr-scan.service';
import { QrService } from './qr.service';

@ProtectedController()
export class QrController {
  constructor(
    private readonly qrService: QrService,
    private readonly scanService: QrScanService,
    private readonly listService: QrScanListService,
  ) {}

  /**
   * List branch codes available to the current manager.
   * GET /api/qr-codes
   * Route policy accepts MANAGER_ROLES.
   */
  @Get('qr-codes')
  @Roles(...MANAGER_ROLES)
  listCodes(@CurrentUser() user: AuthUser) {
    return this.qrService.listCodes(user);
  }

  /**
   * Issue a replacement code for the branch identified in the URL.
   * POST /api/qr-codes/:branchId/refresh
   * Route policy accepts MANAGER_ROLES.
   */
  @Post('qr-codes/:branchId/refresh')
  @Roles(...MANAGER_ROLES)
  refresh(
    @UuidParam('branchId') branchId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.qrService.refresh(branchId, user);
  }

  /**
   * Stop accepting a branch code without removing scan history.
   * POST /api/qr-codes/:branchId/disable
   * Route policy accepts MANAGER_ROLES.
   */
  @Post('qr-codes/:branchId/disable')
  @Roles(...MANAGER_ROLES)
  disable(
    @UuidParam('branchId') branchId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.qrService.disable(branchId, user);
  }

  /**
   * Inspect scan history using the validated filters.
   * GET /api/qr-scans
   * Route policy accepts MANAGER_ROLES.
   * @see qrScanQuerySchema for query parameter validation.
   */
  @Get('qr-scans')
  @Roles(...MANAGER_ROLES)
  listScans(
    @ValidQuery(qrScanQuerySchema)
    query: QrScanQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.listService.listScans(query, user);
  }

  /**
   * Resolve the attendance action server-side from the submitted scan.
   * POST /api/attendance/qr/scan
   * Route policy accepts REQUESTER_ROLES.
   * @see qrScanSchema for request body validation.
   */
  @Post('attendance/qr/scan')
  @Roles(...REQUESTER_ROLES)
  scan(
    @ValidBody(qrScanSchema)
    input: QrScanInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.scanService.scan(input, user);
  }
}
