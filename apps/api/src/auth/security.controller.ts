import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  mfaDisableSchema,
  mfaEnableSchema,
  mfaSetupSchema,
  type MfaDisableInput,
  type MfaEnableInput,
  type MfaSetupInput,
} from '@nawba/shared';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { ValidBody } from '../common/pipes/request-params';
import { LoginRateLimitGuard } from './login-rate-limit.guard';
import { MfaService } from './mfa.service';
import { SessionsService } from './sessions.service';

/** Second factor and signed-in devices of the current account. */
@Controller('auth/security')
@UseGuards(JwtAuthGuard)
export class SecurityController {
  constructor(
    private readonly mfa: MfaService,
    private readonly sessions: SessionsService,
  ) {}

  /** GET /api/auth/security */
  @Get()
  overview(@CurrentUser() user: AuthUser) {
    return this.sessions.overview(user);
  }

  /** POST /api/auth/security/mfa/setup */
  @Post('mfa/setup')
  @UseGuards(LoginRateLimitGuard)
  setup(
    @ValidBody(mfaSetupSchema) input: MfaSetupInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.mfa.setup(user, input.password);
  }

  /** POST /api/auth/security/mfa/enable */
  @Post('mfa/enable')
  @UseGuards(LoginRateLimitGuard)
  enable(
    @ValidBody(mfaEnableSchema) input: MfaEnableInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.mfa.enable(user, input.code);
  }

  /** POST /api/auth/security/mfa/disable */
  @Post('mfa/disable')
  @UseGuards(LoginRateLimitGuard)
  disable(
    @ValidBody(mfaDisableSchema) input: MfaDisableInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.mfa.disable(user, input.password, input.code);
  }

  /** DELETE /api/auth/security/sessions: every device but this one. */
  @Delete('sessions')
  revokeOthers(@CurrentUser() user: AuthUser) {
    return this.sessions.revokeOthers(user);
  }

  /** DELETE /api/auth/security/sessions/:id */
  @Delete('sessions/:id')
  revoke(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.sessions.revoke(user, id);
  }
}
