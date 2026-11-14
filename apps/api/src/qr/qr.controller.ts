import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  qrScanQuerySchema,
  qrScanSchema,
  type QrScanInput,
  type QrScanQuery,
} from '@workforce/shared';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { QrService } from './qr.service';

export const QR_ADMIN_ROLES = [
  'branch_manager',
  'hr_manager',
  'company_admin',
  'super_admin',
] as const;

export const QR_SCAN_ROLES = [
  'employee',
  'branch_manager',
  'hr_manager',
  'company_admin',
  'super_admin',
] as const;

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class QrController {
  constructor(private readonly qrService: QrService) {}

  @Get('qr-codes')
  @Roles(...QR_ADMIN_ROLES)
  listCodes(@CurrentUser() user: AuthUser) {
    return this.qrService.listCodes(user);
  }

  @Post('qr-codes/:branchId/refresh')
  @Roles(...QR_ADMIN_ROLES)
  refresh(
    @Param('branchId', new ParseUUIDPipe()) branchId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.qrService.refresh(branchId, user);
  }

  @Post('qr-codes/:branchId/disable')
  @Roles(...QR_ADMIN_ROLES)
  disable(
    @Param('branchId', new ParseUUIDPipe()) branchId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.qrService.disable(branchId, user);
  }

  @Get('qr-scans')
  @Roles(...QR_ADMIN_ROLES)
  listScans(
    @Query(new ZodValidationPipe(qrScanQuerySchema))
    query: QrScanQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.qrService.listScans(query, user);
  }

  @Post('attendance/qr/scan')
  @Roles(...QR_SCAN_ROLES)
  scan(
    @Body(new ZodValidationPipe(qrScanSchema))
    input: QrScanInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.qrService.scan(input, user);
  }
}
