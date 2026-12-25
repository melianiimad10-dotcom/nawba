import { Controller, Get, Headers, Post, UseGuards } from '@nestjs/common';
import {
  changePasswordSchema,
  confirmPasswordResetSchema,
  loginSchema,
  type ChangePasswordInput,
  type ConfirmPasswordResetInput,
  type LoginInput,
} from '@nawba/shared';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { ValidBody } from '../common/pipes/request-params';
import { AuthService } from './auth.service';
import { LoginRateLimitGuard } from './login-rate-limit.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * Exchange validated credentials for a session after the rate check.
   * POST /api/auth/login
   * @see loginSchema for request body validation.
   */
  @Post('login')
  @UseGuards(LoginRateLimitGuard)
  login(
    @ValidBody(loginSchema) input: LoginInput,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.authService.login(input, userAgent);
  }

  /**
   * Resolve the current account from the authenticated request.
   * GET /api/auth/me
   */
  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthUser) {
    return this.authService.me(user);
  }

  /**
   * Revoke the session of this device.
   * POST /api/auth/logout
   */
  @Post('logout')
  @UseGuards(JwtAuthGuard)
  logout(@CurrentUser() user: AuthUser) {
    return this.authService.logout(user);
  }

  /**
   * Change credentials for the authenticated account and invalidate old tokens.
   * POST /api/auth/change-password
   * @see changePasswordSchema for request body validation.
   */
  @Post('change-password')
  @UseGuards(JwtAuthGuard, LoginRateLimitGuard)
  changePassword(
    @ValidBody(changePasswordSchema)
    input: ChangePasswordInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.authService.changePassword(user, input);
  }

  /**
   * Complete a reset using the supplied reset credential.
   * POST /api/auth/password-reset/confirm
   * @see confirmPasswordResetSchema for request body validation.
   */
  @Post('password-reset/confirm')
  @UseGuards(LoginRateLimitGuard)
  confirmPasswordReset(
    @ValidBody(confirmPasswordResetSchema)
    input: ConfirmPasswordResetInput,
  ) {
    return this.authService.confirmPasswordReset(input);
  }
}
