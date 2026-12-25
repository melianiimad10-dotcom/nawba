import { Get } from '@nestjs/common';
import { auditLogQuerySchema, type AuditLogQuery } from '@nawba/shared';
import { ADMIN_ROLES, CurrentUser, ProtectedController, Roles, type AuthUser } from '../common/auth';
import { ValidQuery } from '../common/pipes/request-params';
import { AuditService } from './audit.service';

@ProtectedController('audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  /**
   * Who changed what in the caller's own organization, newest first.
   * GET /api/audit-logs
   * Route policy accepts ADMIN_ROLES. Nothing can be changed or deleted here.
   */
  @Get()
  @Roles(...ADMIN_ROLES)
  list(@ValidQuery(auditLogQuerySchema) query: AuditLogQuery, @CurrentUser() user: AuthUser) {
    return this.audit.list(query, user);
  }
}
