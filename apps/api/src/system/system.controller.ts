import { Get } from '@nestjs/common';
import { ProtectedController, Roles } from '../common/auth';
import { SystemService } from './system.service';

@ProtectedController('system')
export class SystemController {
  constructor(private readonly system: SystemService) {}

  /** The servers are shared by every company: platform owner only. GET /api/system/status */
  @Get('status')
  @Roles('super_admin')
  status() {
    return this.system.status();
  }
}
